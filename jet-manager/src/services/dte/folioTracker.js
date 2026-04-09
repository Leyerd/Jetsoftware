// ══════════════════════════════════════════════════════════════════════
// FOLIO TRACKER — Control de folios DTE emitidos
// Almacena en localStorage el ultimo folio usado por tipo y verifica
// huecos o duplicados para auditoría.
// ══════════════════════════════════════════════════════════════════════

import { storage } from '../../storage.js'
import { DTE_TYPES, DTE_LABELS } from './dteProvider.js'

const STORAGE_KEY = 'jet_dte_folios'

const loadFolios = () => {
  try {
    const raw = storage.get(STORAGE_KEY)
    return raw?.value ? JSON.parse(raw.value) : {}
  } catch {
    return {}
  }
}

const saveFolios = (folios) => {
  storage.set(STORAGE_KEY, JSON.stringify(folios))
}

// Registra un folio emitido
export const registerFolio = (tipoDTE, folio, trackId, fecha) => {
  const folios = loadFolios()
  const key = String(tipoDTE)

  if (!folios[key]) {
    folios[key] = { last: 0, emitted: [] }
  }

  const numFolio = Number(folio)
  if (numFolio > folios[key].last) {
    folios[key].last = numFolio
  }

  folios[key].emitted.push({
    folio: numFolio,
    trackId,
    fecha,
    ts: new Date().toISOString(),
  })

  // Cap at 500 per type
  if (folios[key].emitted.length > 500) {
    folios[key].emitted = folios[key].emitted.slice(-500)
  }

  saveFolios(folios)
  return numFolio
}

// Obtiene el ultimo folio registrado para un tipo
export const getLastFolio = (tipoDTE) => {
  const folios = loadFolios()
  return folios[String(tipoDTE)]?.last || 0
}

// Detecta huecos en la secuencia de folios
export const detectGaps = (tipoDTE) => {
  const folios = loadFolios()
  const entry = folios[String(tipoDTE)]
  if (!entry || !entry.emitted?.length) return []

  const sorted = [...entry.emitted].map(e => e.folio).sort((a, b) => a - b)
  const gaps = []
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - sorted[i - 1] > 1) {
      for (let f = sorted[i - 1] + 1; f < sorted[i]; f++) {
        gaps.push(f)
      }
    }
  }
  return gaps
}

// Resumen de folios por tipo
export const getFolioSummary = () => {
  const folios = loadFolios()
  return Object.entries(folios).map(([tipo, data]) => ({
    tipo:      Number(tipo),
    label:     DTE_LABELS[Number(tipo)] || `DTE ${tipo}`,
    lastFolio: data.last,
    total:     data.emitted?.length || 0,
    gaps:      detectGaps(Number(tipo)),
  }))
}

// Busca un folio específico
export const findFolio = (tipoDTE, folio) => {
  const folios = loadFolios()
  const entry = folios[String(tipoDTE)]
  if (!entry) return null
  return entry.emitted?.find(e => e.folio === Number(folio)) || null
}
