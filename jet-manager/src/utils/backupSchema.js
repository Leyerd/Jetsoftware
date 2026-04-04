// ══════════════════════════════════════════════════════════════════════
// VALIDACIÓN DE SCHEMA DE RESPALDO — Jet Manager
// Valida la estructura del JSON importado antes de sobreescribir datos
// Incluye sanitización XSS para strings importados
// ══════════════════════════════════════════════════════════════════════

import { sanitizeObject } from './validation.js'

const REGIMES_VALIDOS = ['14d8', '14d3', '14a', 'transparente', 'general']

export const validateBackupSchema = (json) => {
  const errors = []

  if (!json || typeof json !== 'object') {
    return { valid: false, errors: ['El archivo no es un JSON válido'] }
  }

  if (!json.data || typeof json.data !== 'object') {
    errors.push('Falta la propiedad "data" (datos por año)')
  }

  if (!json.years || !Array.isArray(json.years) || json.years.length === 0) {
    errors.push('Falta la propiedad "years" o está vacía')
  }

  if (errors.length) return { valid: false, errors }

  // Validar cada año
  for (const year of json.years) {
    const yearData = json.data[year]
    if (!yearData) {
      errors.push(`Año ${year} declarado en "years" pero sin datos en "data"`)
      continue
    }

    // Régimen
    if (yearData.regime && !REGIMES_VALIDOS.includes(yearData.regime)) {
      errors.push(`Año ${year}: régimen "${yearData.regime}" no es válido`)
    }

    // Ventas mensuales (array de 12)
    if (yearData.ventas) {
      if (!Array.isArray(yearData.ventas)) {
        errors.push(`Año ${year}: "ventas" debe ser un array`)
      } else if (yearData.ventas.length !== 12) {
        errors.push(`Año ${year}: "ventas" debe tener 12 elementos (tiene ${yearData.ventas.length})`)
      }
    }

    // Productos
    if (yearData.productos) {
      if (!Array.isArray(yearData.productos)) {
        errors.push(`Año ${year}: "productos" debe ser un array`)
      } else {
        yearData.productos.forEach((p, i) => {
          if (!p.id) errors.push(`Año ${year}: producto #${i + 1} sin "id"`)
          if (!p.nombre) errors.push(`Año ${year}: producto #${i + 1} sin "nombre"`)
          if (!p.sku) errors.push(`Año ${year}: producto #${i + 1} sin "sku"`)
        })
      }
    }

    // Importaciones
    if (yearData.importaciones && !Array.isArray(yearData.importaciones)) {
      errors.push(`Año ${year}: "importaciones" debe ser un array`)
    }

    // Ventas registradas
    if (yearData.ventas_reg && !Array.isArray(yearData.ventas_reg)) {
      errors.push(`Año ${year}: "ventas_reg" debe ser un array`)
    }
  }

  return { valid: errors.length === 0, errors }
}

// Sanitiza todo el backup importado contra XSS antes de guardarlo
export const sanitizeBackup = (json) => {
  if (!json || typeof json !== 'object') return json
  return {
    ...json,
    data: json.data ? sanitizeObject(json.data) : json.data,
  }
}

export const summarizeBackup = (json) => {
  const years = json.years || []
  let totalProductos = 0
  let totalImportaciones = 0
  let totalVentas = 0
  const regimes = new Set()

  for (const year of years) {
    const d = json.data?.[year]
    if (!d) continue
    totalProductos += (d.productos || []).length
    totalImportaciones += (d.importaciones || []).length
    totalVentas += (d.ventas_reg || []).length
    if (d.regime) regimes.add(d.regime)
  }

  return {
    years,
    totalProductos,
    totalImportaciones,
    totalVentas,
    regimes: [...regimes],
  }
}
