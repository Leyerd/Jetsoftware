// ══════════════════════════════════════════════════════════════════════
// AUTOGUARDADO LOCAL — Gestión Importadora
// Usa File System Access API (Chrome/Edge) para guardar backups
// en una carpeta del sistema de archivos seleccionada por el usuario.
// Fallback: descarga automática si FSAA no está disponible.
// ══════════════════════════════════════════════════════════════════════

const IDB_HANDLE_KEY = 'jet_autobackup_dir_handle'

// ─── Detectar soporte File System Access API ──────────────────────
export function isFileSystemAccessSupported() {
  return typeof window.showDirectoryPicker === 'function'
}

// ─── Guardar el directoryHandle en IndexedDB ──────────────────────
function openHandleDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('JetManagerHandles', 1)
    req.onupgradeneeded = (e) => {
      e.target.result.createObjectStore('handles')
    }
    req.onsuccess = (e) => resolve(e.target.result)
    req.onerror = (e) => reject(e.target.error)
  })
}

export async function saveDirectoryHandle(handle) {
  const db = await openHandleDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('handles', 'readwrite')
    tx.objectStore('handles').put(handle, IDB_HANDLE_KEY)
    tx.oncomplete = () => resolve()
    tx.onerror = (e) => reject(e.target.error)
  })
}

export async function loadDirectoryHandle() {
  try {
    const db = await openHandleDB()
    return new Promise((resolve) => {
      const tx = db.transaction('handles', 'readonly')
      const req = tx.objectStore('handles').get(IDB_HANDLE_KEY)
      req.onsuccess = () => resolve(req.result || null)
      req.onerror = () => resolve(null)
    })
  } catch {
    return null
  }
}

export async function clearDirectoryHandle() {
  try {
    const db = await openHandleDB()
    const tx = db.transaction('handles', 'readwrite')
    tx.objectStore('handles').delete(IDB_HANDLE_KEY)
  } catch { /* ignore */ }
}

// ─── Solicitar permiso al directorio ──────────────────────────────
export async function requestDirectoryAccess() {
  if (!isFileSystemAccessSupported()) return null
  try {
    const handle = await window.showDirectoryPicker({
      id: 'gestion-importadora-backup',
      mode: 'readwrite',
      startIn: 'documents',
    })
    await saveDirectoryHandle(handle)
    return handle
  } catch (err) {
    if (err.name === 'AbortError') return null // user cancelled
    throw err
  }
}

// ─── Verificar si tenemos permiso vigente ─────────────────────────
export async function verifyPermission(handle) {
  if (!handle) return false
  try {
    const opts = { mode: 'readwrite' }
    if ((await handle.queryPermission(opts)) === 'granted') return true
    if ((await handle.requestPermission(opts)) === 'granted') return true
    return false
  } catch {
    return false
  }
}

// ─── Generar datos de backup ──────────────────────────────────────
export function generateBackupData(allData, years, currentYear) {
  return {
    version: '2.0',
    exportDate: new Date().toISOString(),
    appName: 'Gestión Importadora',
    type: 'autobackup',
    years,
    currentYear,
    data: allData,
  }
}

// ─── Escribir backup al filesystem ────────────────────────────────
export async function writeBackupToDirectory(handle, backupData) {
  if (!handle) throw new Error('No directory handle')
  const hasPermission = await verifyPermission(handle)
  if (!hasPermission) throw new Error('PERMISSION_DENIED')

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const fileName = `gestion-importadora-backup-${timestamp}.json`

  const fileHandle = await handle.getFileHandle(fileName, { create: true })
  const writable = await fileHandle.createWritable()
  await writable.write(JSON.stringify(backupData, null, 2))
  await writable.close()

  return fileName
}

// ─── Listar backups existentes en el directorio ───────────────────
export async function listBackupsInDirectory(handle) {
  if (!handle) return []
  const hasPermission = await verifyPermission(handle)
  if (!hasPermission) return []

  const files = []
  for await (const [name, entry] of handle.entries()) {
    if (entry.kind === 'file' && name.startsWith('gestion-importadora-backup-') && name.endsWith('.json')) {
      const file = await entry.getFile()
      files.push({ name, size: file.size, lastModified: file.lastModified })
    }
  }
  return files.sort((a, b) => b.lastModified - a.lastModified)
}

// ─── Limpiar backups antiguos (retener maxBackups) ────────────────
export async function cleanOldBackups(handle, maxBackups = 10) {
  if (!handle) return
  const files = await listBackupsInDirectory(handle)
  if (files.length <= maxBackups) return

  const toDelete = files.slice(maxBackups)
  for (const f of toDelete) {
    try {
      await handle.removeEntry(f.name)
    } catch { /* ignore individual failures */ }
  }
}

// ─── Fallback: descarga automática ────────────────────────────────
export function downloadBackup(backupData) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const fileName = `gestion-importadora-backup-${timestamp}.json`
  const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
  return fileName
}

// ─── Timer de autoguardado ────────────────────────────────────────
let autoBackupTimer = null
let autoBackupCallback = null

export function startAutoBackup(intervalHours, callback) {
  stopAutoBackup()
  if (!intervalHours || intervalHours <= 0) return
  autoBackupCallback = callback
  const ms = intervalHours * 60 * 60 * 1000
  autoBackupTimer = setInterval(() => {
    if (autoBackupCallback) autoBackupCallback()
  }, ms)
}

export function stopAutoBackup() {
  if (autoBackupTimer) {
    clearInterval(autoBackupTimer)
    autoBackupTimer = null
  }
  autoBackupCallback = null
}

// ─── Ejecutar un backup completo ──────────────────────────────────
export async function performAutoBackup({ allData, years, currentYear, maxBackups = 10 }) {
  const backupData = generateBackupData(allData, years, currentYear)
  const handle = await loadDirectoryHandle()

  if (handle && isFileSystemAccessSupported()) {
    try {
      const hasPermission = await verifyPermission(handle)
      if (hasPermission) {
        const fileName = await writeBackupToDirectory(handle, backupData)
        await cleanOldBackups(handle, maxBackups)
        return { success: true, method: 'filesystem', fileName }
      }
    } catch (err) {
      if (err.message === 'PERMISSION_DENIED') {
        return { success: false, method: 'filesystem', error: 'PERMISSION_DENIED' }
      }
    }
  }

  // Fallback: download
  const fileName = downloadBackup(backupData)
  return { success: true, method: 'download', fileName }
}
