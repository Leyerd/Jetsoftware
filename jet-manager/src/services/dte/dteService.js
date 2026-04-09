// ══════════════════════════════════════════════════════════════════════
// DTE SERVICE — Servicio principal de facturacion electronica
// Orquesta el provider activo, el tracker de folios y la bitacora.
// Uso: import { dteService } from './services/dte/dteService.js'
// ══════════════════════════════════════════════════════════════════════

import { storage } from '../../storage.js'
import { buildDTEPayload, DTE_STATUS, DTE_TYPES, DTE_LABELS, mapTipoDocToDTE } from './dteProvider.js'
import simpleApiProvider from './simpleApiProvider.js'
import libreDteProvider from './libreDteProvider.js'
import { registerFolio, getLastFolio, getFolioSummary } from './folioTracker.js'

const PROVIDERS = {
  simpleapi: simpleApiProvider,
  libredte:  libreDteProvider,
}

const CONFIG_KEY = 'jet_dte_config'
const HISTORY_KEY = 'jet_dte_history'

// ─── Config persistence ─────────────────────────────────────────────

export const loadDTEConfig = () => {
  try {
    const raw = storage.get(CONFIG_KEY)
    return raw?.value ? JSON.parse(raw.value) : null
  } catch {
    return null
  }
}

export const saveDTEConfig = (config) => {
  storage.set(CONFIG_KEY, JSON.stringify(config))
}

// ─── DTE history (emitted documents log) ─────────────────────────────

const loadHistory = () => {
  try {
    const raw = storage.get(HISTORY_KEY)
    return raw?.value ? JSON.parse(raw.value) : []
  } catch {
    return []
  }
}

const appendHistory = (entry) => {
  const history = loadHistory()
  history.push({ ...entry, ts: new Date().toISOString() })
  // Cap at 1000
  if (history.length > 1000) history.splice(0, history.length - 1000)
  storage.set(HISTORY_KEY, JSON.stringify(history))
}

export const getDTEHistory = () => loadHistory()

// ─── Provider management ─────────────────────────────────────────────

let _activeProvider = null

const getProvider = () => {
  if (_activeProvider) return _activeProvider

  const config = loadDTEConfig()
  if (!config?.provider) return null

  const provider = PROVIDERS[config.provider]
  if (!provider) return null

  provider.configure(config)
  _activeProvider = provider
  return provider
}

export const initProvider = (config) => {
  const provider = PROVIDERS[config.provider]
  if (!provider) throw new Error(`Proveedor desconocido: ${config.provider}`)

  provider.configure(config)
  _activeProvider = provider
  saveDTEConfig(config)
  return provider
}

export const getActiveProviderName = () => {
  const config = loadDTEConfig()
  return config?.provider || null
}

export const isConfigured = () => {
  const config = loadDTEConfig()
  return !!(config?.provider && (config.apiKey || config.apiHash || config.apiUser))
}

// ─── Main operations ─────────────────────────────────────────────────

// Emitir DTE desde una venta
export const emitDTE = async (venta, empresa, tipoDTE = null) => {
  const provider = getProvider()
  if (!provider) throw new Error('No hay proveedor DTE configurado. Configura en Ajustes > SII.')

  const payload = buildDTEPayload(venta, empresa, tipoDTE)
  const result = await provider.emit(payload)

  if (result.success && result.folio) {
    registerFolio(payload.tipo, result.folio, result.trackId, venta.fecha)
  }

  appendHistory({
    action:    'emit',
    tipo:      payload.tipo,
    tipoLabel: DTE_LABELS[payload.tipo],
    folio:     result.folio,
    trackId:   result.trackId,
    status:    result.status,
    ventaId:   venta.id,
    total:     payload.montos.total,
  })

  return {
    ...result,
    tipo:      payload.tipo,
    tipoLabel: DTE_LABELS[payload.tipo],
  }
}

// Consultar estado de un DTE emitido
export const checkDTEStatus = async (trackId) => {
  const provider = getProvider()
  if (!provider) throw new Error('No hay proveedor DTE configurado')

  const result = await provider.getStatus(trackId)

  appendHistory({
    action:  'check_status',
    trackId,
    status:  result.status,
    detail:  result.detail,
  })

  return result
}

// Descargar PDF de un DTE
export const downloadDTEPDF = async (trackId, filename) => {
  const provider = getProvider()
  if (!provider) throw new Error('No hay proveedor DTE configurado')

  const blob = await provider.getPDF(trackId)

  // Trigger download
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename || `DTE-${trackId}.pdf`
  a.click()
  URL.revokeObjectURL(url)

  return blob
}

// Anular un DTE
export const cancelDTE = async (trackId, reason) => {
  const provider = getProvider()
  if (!provider) throw new Error('No hay proveedor DTE configurado')

  const result = await provider.cancel(trackId, reason)

  appendHistory({
    action:  'cancel',
    trackId,
    reason,
    success: result.success,
  })

  return result
}

// Verificar conexion con el proveedor
export const testConnection = async () => {
  const provider = getProvider()
  if (!provider) return { valid: false, message: 'No hay proveedor configurado' }
  return provider.testConnection()
}

// ─── Re-exports for convenience ──────────────────────────────────────
export { DTE_TYPES, DTE_STATUS, DTE_LABELS, mapTipoDocToDTE, getFolioSummary, getLastFolio }
