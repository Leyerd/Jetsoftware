// ══════════════════════════════════════════════════════════════════════
// CAPA DE PERSISTENCIA — Gestión Importadora
// API síncrona con cache en memoria + IndexedDB como backend persistente
// Migra automáticamente datos existentes de localStorage a IndexedDB
// Fallback a localStorage si IndexedDB no está disponible
// Incluye: retry con backoff, callbacks de error, verificación post-save
// ══════════════════════════════════════════════════════════════════════

const PREFIX = 'jet::'
const DB_NAME = 'JetManagerDB'
const DB_VERSION = 1
const STORE_NAME = 'keyval'
const MAX_RETRIES = 3
const RETRY_BASE_MS = 200

// ─── Cache en memoria (permite API síncrona) ───────────────────────
const cache = new Map()

// ─── Estado de IndexedDB ───────────────────────────────────────────
let db = null
let idbAvailable = false
let migrationDone = false

// ─── Callbacks de error ───────────────────────────────────────────
const errorListeners = []

function notifyError(error, context) {
  const info = { error, context, timestamp: new Date().toISOString() }
  for (const cb of errorListeners) {
    try { cb(info) } catch { /* ignore listener errors */ }
  }
}

// ─── Inicializar IndexedDB ─────────────────────────────────────────
function openDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('IndexedDB not supported')); return }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = (e) => {
      const database = e.target.result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME)
      }
    }
    req.onsuccess = (e) => resolve(e.target.result)
    req.onerror = (e) => reject(e.target.error)
  })
}

// ─── Operaciones IndexedDB con retry ───────────────────────────────
function idbSet(key, value, retries = MAX_RETRIES) {
  if (!db) return
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(value, key)
    tx.onerror = () => {
      if (retries > 0) {
        setTimeout(() => idbSet(key, value, retries - 1), RETRY_BASE_MS * (MAX_RETRIES - retries + 1))
      } else {
        notifyError(tx.error, `idbSet failed after ${MAX_RETRIES} retries for key: ${key}`)
      }
    }
  } catch (err) {
    if (retries > 0) {
      setTimeout(() => idbSet(key, value, retries - 1), RETRY_BASE_MS * (MAX_RETRIES - retries + 1))
    } else {
      notifyError(err, `idbSet exception for key: ${key}`)
    }
  }
}

function idbDelete(key) {
  if (!db) return
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).delete(key)
  } catch { /* silent */ }
}

function idbGetAll() {
  return new Promise((resolve, reject) => {
    if (!db) { resolve({}); return }
    const tx = db.transaction(STORE_NAME, 'readonly')
    const store = tx.objectStore(STORE_NAME)
    const req = store.openCursor()
    const result = {}
    req.onsuccess = (e) => {
      const cursor = e.target.result
      if (cursor) {
        result[cursor.key] = cursor.value
        cursor.continue()
      } else {
        resolve(result)
      }
    }
    req.onerror = () => reject(req.error)
  })
}

// ─── Migración localStorage → IndexedDB ────────────────────────────
async function migrateFromLocalStorage() {
  if (migrationDone || !db) return
  try {
    const existing = await idbGetAll()
    let migrated = 0
    for (let i = 0; i < localStorage.length; i++) {
      const fullKey = localStorage.key(i)
      if (fullKey && fullKey.startsWith(PREFIX)) {
        const key = fullKey.replace(PREFIX, '')
        // Only migrate if not already in IndexedDB
        if (!(key in existing)) {
          const val = localStorage.getItem(fullKey)
          idbSet(key, val)
          migrated++
        }
      }
    }
    if (migrated > 0) {
      console.log(`[Gestión Importadora] Migrados ${migrated} registros de localStorage a IndexedDB`)
    }
  } catch (err) {
    console.warn('[Gestión Importadora] Error en migración localStorage→IDB:', err)
  }
  migrationDone = true
}

// ─── Inicialización: cargar cache desde localStorage + abrir IDB ───
function initCache() {
  // Cargar inmediatamente desde localStorage (síncrono)
  for (let i = 0; i < localStorage.length; i++) {
    const fullKey = localStorage.key(i)
    if (fullKey && fullKey.startsWith(PREFIX)) {
      cache.set(fullKey.replace(PREFIX, ''), localStorage.getItem(fullKey))
    }
  }
  // Abrir IndexedDB en background y migrar
  openDB()
    .then(async (database) => {
      db = database
      idbAvailable = true
      await migrateFromLocalStorage()
      // Cargar datos de IDB que no estén en cache
      const idbData = await idbGetAll()
      for (const [key, val] of Object.entries(idbData)) {
        if (!cache.has(key)) {
          cache.set(key, val)
        }
      }
    })
    .catch(() => {
      console.warn('[Gestión Importadora] IndexedDB no disponible, usando solo localStorage')
    })
}

initCache()

// ── Verificación post-guardado ─────────────────────────────────────
function verifyPostSave(key, expectedValue) {
  try {
    const stored = localStorage.getItem(`${PREFIX}${key}`)
    if (stored === expectedValue) return true
    // Mismatch — notify
    notifyError(new Error('Post-save verification failed'), `Key: ${key}, stored length: ${stored?.length}, expected length: ${expectedValue?.length}`)
    return false
  } catch {
    return false // Can't verify, but data is in cache + IDB
  }
}

// ══════════════════════════════════════════════════════════════════════
// API PÚBLICA — Compatible con la interfaz anterior
// ══════════════════════════════════════════════════════════════════════
export const storage = {
  get: (key) => {
    try {
      // 1. Buscar en cache (más rápido)
      if (cache.has(key)) {
        return { key, value: cache.get(key) }
      }
      // 2. Fallback a localStorage
      const val = localStorage.getItem(`${PREFIX}${key}`)
      if (val === null) throw new Error('Key not found')
      cache.set(key, val)
      return { key, value: val }
    } catch {
      return null
    }
  },

  set: (key, value) => {
    try {
      // Escribir en cache + localStorage (síncrono)
      cache.set(key, value)
      localStorage.setItem(`${PREFIX}${key}`, value)
      // Escribir en IndexedDB (async, con retry)
      idbSet(key, value)
      // Verificar post-guardado
      verifyPostSave(key, value)
      return { key, value }
    } catch (err) {
      // Capturar QuotaExceededError de localStorage
      if (err?.name === 'QuotaExceededError' || err?.code === 22 || err?.code === 1014) {
        console.error('[Gestión Importadora] localStorage lleno — QuotaExceededError')
        notifyError(err, `QuotaExceeded for key: ${key}`)
        // Aún así guardar en IndexedDB (tiene mucho más espacio)
        cache.set(key, value)
        idbSet(key, value)
        return { error: 'QUOTA_EXCEEDED', key, fallbackIDB: idbAvailable }
      }
      notifyError(err, `set() failed for key: ${key}`)
      return null
    }
  },

  delete: (key) => {
    try {
      cache.delete(key)
      localStorage.removeItem(`${PREFIX}${key}`)
      idbDelete(key)
      return { key, deleted: true }
    } catch {
      return null
    }
  },

  list: (prefix = '') => {
    try {
      const keys = [...cache.keys()].filter(k => k.startsWith(prefix))
      return { keys }
    } catch {
      return { keys: [] }
    }
  },

  // ─── Exportar todos los datos jet:: ──────────────────────
  exportAll: () => {
    try {
      const result = {}
      for (const [key, val] of cache.entries()) {
        result[key] = val
      }
      return result
    } catch {
      return {}
    }
  },

  // ─── Registrar callback de errores ──────────────────────
  onError: (callback) => {
    if (typeof callback === 'function') {
      errorListeners.push(callback)
      return () => {
        const idx = errorListeners.indexOf(callback)
        if (idx >= 0) errorListeners.splice(idx, 1)
      }
    }
  },

  // ─── Monitoreo de uso de almacenamiento ──────────────────
  getUsage: () => {
    try {
      let totalChars = 0
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && key.startsWith(PREFIX)) {
          totalChars += key.length + (localStorage.getItem(key) || '').length
        }
      }
      const usedBytes = totalChars * 2 // UTF-16
      const usedMB = usedBytes / (1024 * 1024)
      const limitMB = 5
      return {
        usedBytes,
        usedMB,
        limitMB,
        percentUsed: (usedMB / limitMB) * 100,
        idbAvailable,
      }
    } catch {
      return { usedBytes: 0, usedMB: 0, limitMB: 5, percentUsed: 0, idbAvailable }
    }
  },
}
