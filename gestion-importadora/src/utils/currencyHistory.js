// ══════════════════════════════════════════════════════════════════════
// HISTORIAL DE TIPOS DE CAMBIO — Gestión Importadora
// Almacena y consulta tipos de cambio históricos USD/CLP por fecha
// Fuente: mindicador.cl API + registros manuales de importaciones
// ══════════════════════════════════════════════════════════════════════

import { storage } from '../storage.js'

const STORAGE_KEY = 'currency_history'

// ─── Obtener historial completo ────────────────────────────────────
export const getCurrencyHistory = () => {
  try {
    const raw = storage.get(STORAGE_KEY)
    if (raw) return JSON.parse(raw.value)
  } catch { /* empty */ }
  return {}
}

// ─── Guardar un tipo de cambio por fecha ───────────────────────────
// fecha: 'YYYY-MM-DD', rate: número, source: 'api' | 'manual' | 'import'
export const saveCurrencyRate = (fecha, rate, source = 'manual') => {
  const history = getCurrencyHistory()
  history[fecha] = { rate: parseFloat(rate), source, savedAt: new Date().toISOString() }
  storage.set(STORAGE_KEY, JSON.stringify(history))
}

// ─── Obtener tipo de cambio de una fecha específica ────────────────
// Si no hay dato exacto, busca la fecha más cercana anterior
export const getRateForDate = (fecha) => {
  const history = getCurrencyHistory()
  if (history[fecha]) return history[fecha].rate

  // Buscar fecha más cercana anterior
  const dates = Object.keys(history).filter(d => d <= fecha).sort().reverse()
  if (dates.length > 0) return history[dates[0]].rate

  return null
}

// ─── Registrar tipo de cambio desde una importación ────────────────
export const saveRateFromImport = (importacion) => {
  if (importacion.moneda === 'USD' && importacion.tipoCambio && importacion.fecha) {
    const fecha = importacion.fecha.substring(0, 10) // YYYY-MM-DD
    saveCurrencyRate(fecha, importacion.tipoCambio, 'import')
  }
}

// ─── Calcular ganancia/pérdida por diferencia de cambio ────────────
// Compara el TC al momento de la compra vs el TC actual
export const calcDiferenciaCambio = (importaciones, currentRate) => {
  if (!currentRate || !importaciones?.length) return { total: 0, detalle: [] }

  const detalle = []
  let total = 0

  for (const imp of importaciones) {
    if (imp.moneda !== 'USD' || !imp.tipoCambio) continue

    const montoUSD = (imp.precioUnitario || 0) * (imp.unidades || 0) +
                     (imp.flete || 0) + (imp.seguro || 0)
    const clpOriginal = Math.round(montoUSD * imp.tipoCambio)
    const clpActual   = Math.round(montoUSD * currentRate)
    const diferencia  = clpActual - clpOriginal

    if (diferencia !== 0) {
      detalle.push({
        id: imp.id,
        producto: imp.producto || imp.descripcion || '—',
        fecha: imp.fecha,
        montoUSD,
        tcOriginal: imp.tipoCambio,
        tcActual: currentRate,
        clpOriginal,
        clpActual,
        diferencia,
      })
      total += diferencia
    }
  }

  return { total, detalle }
}

// ─── Convertir monto CLP ↔ USD con TC dado ────────────────────────
export const convertCurrency = (amount, rate, direction = 'usd_to_clp') => {
  if (!rate || rate <= 0) return 0
  if (direction === 'usd_to_clp') return Math.round(amount * rate)
  return Math.round((amount / rate) * 100) / 100 // 2 decimales para USD
}
