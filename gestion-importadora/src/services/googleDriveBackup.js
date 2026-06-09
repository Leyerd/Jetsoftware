// ══════════════════════════════════════════════════════════════════════
// BACKUP EN GOOGLE DRIVE — Gestión Importadora
// Usa Google Identity Services (GIS) + Google Drive API v3
// para guardar/restaurar backups en la nube del usuario.
// ══════════════════════════════════════════════════════════════════════

const SCOPES = 'https://www.googleapis.com/auth/drive.file'
const DISCOVERY_DOC = 'https://www.googleapis.com/discovery/v1/apis/drive/v3/rest'
const FOLDER_NAME = 'GestionImportadora-Backups'

let tokenClient = null
let accessToken = null
let gapiLoaded = false
let gisLoaded = false

// ─── Cargar Google API scripts ────────────────────────────────────
function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) { resolve(); return }
    const s = document.createElement('script')
    s.src = src
    s.async = true
    s.defer = true
    s.onload = resolve
    s.onerror = reject
    document.head.appendChild(s)
  })
}

export async function loadGoogleAPIs(clientId) {
  if (!clientId) throw new Error('Se requiere Client ID de Google')

  // Load GAPI
  if (!gapiLoaded) {
    await loadScript('https://apis.google.com/js/api.js')
    await new Promise((resolve, reject) => {
      window.gapi.load('client', { callback: resolve, onerror: reject })
    })
    await window.gapi.client.init({})
    await window.gapi.client.load(DISCOVERY_DOC)
    gapiLoaded = true
  }

  // Load GIS
  if (!gisLoaded) {
    await loadScript('https://accounts.google.com/gsi/client')
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES,
      callback: () => {}, // Set dynamically in authorize()
    })
    gisLoaded = true
  }
}

// ─── Autorizar con Google ─────────────────────────────────────────
export function authorize(clientId) {
  return new Promise(async (resolve, reject) => {
    try {
      await loadGoogleAPIs(clientId)
      tokenClient.callback = (resp) => {
        if (resp.error) { reject(new Error(resp.error)); return }
        accessToken = resp.access_token
        window.gapi.client.setToken({ access_token: accessToken })
        resolve({ accessToken, expiresIn: resp.expires_in })
      }
      tokenClient.error_callback = (err) => reject(new Error(err.message || 'Auth failed'))

      if (accessToken) {
        tokenClient.requestAccessToken({ prompt: '' })
      } else {
        tokenClient.requestAccessToken({ prompt: 'consent' })
      }
    } catch (err) {
      reject(err)
    }
  })
}

// ─── Revocar acceso ───────────────────────────────────────────────
export function revokeAccess() {
  if (accessToken) {
    window.google.accounts.oauth2.revoke(accessToken)
    accessToken = null
    window.gapi?.client?.setToken(null)
  }
}

export function isConnected() {
  return !!accessToken
}

// ─── Buscar o crear carpeta de backups ────────────────────────────
async function getOrCreateFolder() {
  // Buscar carpeta existente
  const searchRes = await window.gapi.client.drive.files.list({
    q: `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: 'files(id,name)',
    spaces: 'drive',
  })

  if (searchRes.result.files?.length > 0) {
    return searchRes.result.files[0].id
  }

  // Crear carpeta
  const createRes = await window.gapi.client.drive.files.create({
    resource: { name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' },
    fields: 'id',
  })
  return createRes.result.id
}

// ─── Subir backup a Drive ─────────────────────────────────────────
export async function uploadBackup(backupData) {
  if (!accessToken) throw new Error('No autorizado con Google Drive')

  const folderId = await getOrCreateFolder()
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const fileName = `gestion-importadora-backup-${timestamp}.json`

  const metadata = {
    name: fileName,
    mimeType: 'application/json',
    parents: [folderId],
  }

  const form = new FormData()
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }))
  form.append('file', new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' }))

  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: form,
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error?.message || `Upload failed: ${res.status}`)
  }

  return await res.json()
}

// ─── Listar backups en Drive ──────────────────────────────────────
export async function listBackups() {
  if (!accessToken) throw new Error('No autorizado con Google Drive')

  const folderId = await getOrCreateFolder()
  const res = await window.gapi.client.drive.files.list({
    q: `'${folderId}' in parents and name contains 'gestion-importadora-backup' and trashed=false`,
    fields: 'files(id,name,size,createdTime,modifiedTime)',
    orderBy: 'createdTime desc',
    pageSize: 50,
  })

  return (res.result.files || []).map(f => ({
    id: f.id,
    name: f.name,
    size: parseInt(f.size || '0'),
    createdTime: f.createdTime,
  }))
}

// ─── Descargar backup desde Drive ─────────────────────────────────
export async function downloadBackup(fileId) {
  if (!accessToken) throw new Error('No autorizado con Google Drive')

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (!res.ok) throw new Error(`Download failed: ${res.status}`)
  return await res.json()
}

// ─── Eliminar backup en Drive ─────────────────────────────────────
export async function deleteBackup(fileId) {
  if (!accessToken) throw new Error('No autorizado con Google Drive')
  await window.gapi.client.drive.files.delete({ fileId })
}

// ─── Limpiar backups antiguos ─────────────────────────────────────
export async function cleanOldBackups(maxBackups = 10) {
  const files = await listBackups()
  if (files.length <= maxBackups) return

  const toDelete = files.slice(maxBackups)
  for (const f of toDelete) {
    try { await deleteBackup(f.id) } catch { /* ignore */ }
  }
}

// ─── Backup completo a Drive ──────────────────────────────────────
export async function performCloudBackup({ allData, years, currentYear, maxBackups = 10 }) {
  const backupData = {
    version: '2.0',
    exportDate: new Date().toISOString(),
    appName: 'Gestión Importadora',
    type: 'cloud-backup',
    years,
    currentYear,
    data: allData,
  }

  const result = await uploadBackup(backupData)
  await cleanOldBackups(maxBackups)
  return { success: true, fileName: result.name, fileId: result.id }
}

// ─── Timer de backup en la nube ───────────────────────────────────
let cloudBackupTimer = null
let cloudBackupCallback = null

export function startCloudBackup(intervalHours, callback) {
  stopCloudBackup()
  if (!intervalHours || intervalHours <= 0) return
  cloudBackupCallback = callback
  const ms = intervalHours * 60 * 60 * 1000
  cloudBackupTimer = setInterval(() => {
    if (cloudBackupCallback) cloudBackupCallback()
  }, ms)
}

export function stopCloudBackup() {
  if (cloudBackupTimer) {
    clearInterval(cloudBackupTimer)
    cloudBackupTimer = null
  }
  cloudBackupCallback = null
}
