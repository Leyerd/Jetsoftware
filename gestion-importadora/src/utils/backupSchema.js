// ══════════════════════════════════════════════════════════════════════
// VALIDACIÓN DE SCHEMA DE RESPALDO — Gestión Importadora
// Valida la estructura del JSON importado antes de sobreescribir datos
// Incluye sanitización XSS para strings importados
// ══════════════════════════════════════════════════════════════════════

import { sanitizeObject } from './validation.js'

const REGIMES_VALIDOS = ['14d8', '14d3', '14a', 'transparente', 'general']

// ─── Deep entity validators ────────────────────────────────────────
// Each returns { errors: string[], warnings: string[] }

const validateProducto = (p, i, year) => {
  const errors = [], warnings = []
  const pre = `Año ${year}: producto #${i + 1}`
  if (!p.id) errors.push(`${pre} sin "id"`)
  if (!p.nombre) errors.push(`${pre} sin "nombre"`)
  if (!p.sku) errors.push(`${pre} sin "sku"`)
  if (p.costoUSD !== undefined && (typeof p.costoUSD !== 'number' || p.costoUSD < 0))
    warnings.push(`${pre} costoUSD inválido (${p.costoUSD})`)
  if (p.stock !== undefined && (typeof p.stock !== 'number' || !Number.isInteger(p.stock)))
    warnings.push(`${pre} stock no es entero (${p.stock})`)
  return { errors, warnings }
}

const validateVentaReg = (v, i, year) => {
  const errors = [], warnings = []
  const pre = `Año ${year}: venta #${i + 1}`
  if (!v.fecha) errors.push(`${pre} sin "fecha"`)
  if (v.total === undefined && v.monto === undefined) errors.push(`${pre} sin "total" ni "monto"`)
  const monto = v.total ?? v.monto
  if (monto !== undefined && (typeof monto !== 'number' || monto < 0))
    warnings.push(`${pre} monto negativo o no numérico (${monto})`)
  if (!v.canal) warnings.push(`${pre} sin "canal"`)
  return { errors, warnings }
}

const validateImportacion = (imp, i, year) => {
  const errors = [], warnings = []
  const pre = `Año ${year}: importación #${i + 1}`
  if (!imp.id) warnings.push(`${pre} sin "id"`)
  if (!imp.proveedor && !imp.supplier) warnings.push(`${pre} sin proveedor`)
  if (imp.costoUSD !== undefined && (typeof imp.costoUSD !== 'number' || imp.costoUSD < 0))
    warnings.push(`${pre} costoUSD inválido`)
  if (imp.estado && !['pendiente', 'ordenado', 'en_transito', 'en_aduana', 'recibido', 'recibida', 'cancelado', 'cancelada'].includes(imp.estado))
    warnings.push(`${pre} estado desconocido: "${imp.estado}"`)
  return { errors, warnings }
}

const validateGasto = (g, i, year) => {
  const errors = [], warnings = []
  const pre = `Año ${year}: gasto #${i + 1}`
  if (!g.fecha) warnings.push(`${pre} sin fecha`)
  if (g.monto === undefined) errors.push(`${pre} sin monto`)
  else if (typeof g.monto !== 'number' || g.monto < 0) warnings.push(`${pre} monto inválido (${g.monto})`)
  if (!g.categoria && !g.tipo) warnings.push(`${pre} sin categoría/tipo`)
  return { errors, warnings }
}

const validateHonorario = (h, i, year) => {
  const errors = [], warnings = []
  const pre = `Año ${year}: honorario #${i + 1}`
  if (!h.fecha) warnings.push(`${pre} sin fecha`)
  if (h.bruto === undefined && h.monto === undefined) errors.push(`${pre} sin monto bruto`)
  if (!h.rut && !h.prestador) warnings.push(`${pre} sin RUT/prestador`)
  return { errors, warnings }
}

const validateRetiro = (r, i, year) => {
  const errors = [], warnings = []
  const pre = `Año ${year}: retiro #${i + 1}`
  if (!r.fecha) warnings.push(`${pre} sin fecha`)
  if (r.monto === undefined) errors.push(`${pre} sin monto`)
  else if (typeof r.monto !== 'number' || r.monto < 0) warnings.push(`${pre} monto inválido`)
  return { errors, warnings }
}

// ─── Main schema validator (enhanced with deep entity checks) ──────
export const validateBackupSchema = (json) => {
  const errors = []
  const warnings = []

  if (!json || typeof json !== 'object') {
    return { valid: false, errors: ['El archivo no es un JSON válido'], warnings: [] }
  }

  if (!json.data || typeof json.data !== 'object') {
    errors.push('Falta la propiedad "data" (datos por año)')
  }

  if (!json.years || !Array.isArray(json.years) || json.years.length === 0) {
    errors.push('Falta la propiedad "years" o está vacía')
  }

  if (errors.length) return { valid: false, errors, warnings }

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

    // Productos (deep)
    if (yearData.productos) {
      if (!Array.isArray(yearData.productos)) {
        errors.push(`Año ${year}: "productos" debe ser un array`)
      } else {
        yearData.productos.forEach((p, i) => {
          const r = validateProducto(p, i, year)
          errors.push(...r.errors)
          warnings.push(...r.warnings)
        })
      }
    }

    // Importaciones (deep)
    if (yearData.importaciones) {
      if (!Array.isArray(yearData.importaciones)) {
        errors.push(`Año ${year}: "importaciones" debe ser un array`)
      } else {
        yearData.importaciones.forEach((imp, i) => {
          const r = validateImportacion(imp, i, year)
          errors.push(...r.errors)
          warnings.push(...r.warnings)
        })
      }
    }

    // Ventas registradas (deep)
    if (yearData.ventas_reg) {
      if (!Array.isArray(yearData.ventas_reg)) {
        errors.push(`Año ${year}: "ventas_reg" debe ser un array`)
      } else {
        yearData.ventas_reg.forEach((v, i) => {
          const r = validateVentaReg(v, i, year)
          errors.push(...r.errors)
          warnings.push(...r.warnings)
        })
      }
    }

    // Gastos operativos (deep)
    if (yearData.gastos_operativos) {
      if (!Array.isArray(yearData.gastos_operativos)) {
        errors.push(`Año ${year}: "gastos_operativos" debe ser un array`)
      } else {
        yearData.gastos_operativos.forEach((g, i) => {
          const r = validateGasto(g, i, year)
          errors.push(...r.errors)
          warnings.push(...r.warnings)
        })
      }
    }

    // Honorarios (deep)
    if (yearData.honorarios) {
      if (!Array.isArray(yearData.honorarios)) {
        errors.push(`Año ${year}: "honorarios" debe ser un array`)
      } else {
        yearData.honorarios.forEach((h, i) => {
          const r = validateHonorario(h, i, year)
          errors.push(...r.errors)
          warnings.push(...r.warnings)
        })
      }
    }

    // Retiros (deep)
    if (yearData.retiros_dueno) {
      if (!Array.isArray(yearData.retiros_dueno)) {
        errors.push(`Año ${year}: "retiros_dueno" debe ser un array`)
      } else {
        yearData.retiros_dueno.forEach((r, i) => {
          const res = validateRetiro(r, i, year)
          errors.push(...res.errors)
          warnings.push(...res.warnings)
        })
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings }
}

// Sanitiza todo el backup importado contra XSS antes de guardarlo
// Normalize legacy estado values to match current UI conventions
const normalizeEstado = (estado) => {
  const map = { recibida: 'recibido', cancelada: 'cancelado' }
  return map[estado] || estado
}

export const sanitizeBackup = (json) => {
  if (!json || typeof json !== 'object') return json
  const sanitized = {
    ...json,
    data: json.data ? sanitizeObject(json.data) : json.data,
  }
  // Normalize importacion estados across all years
  if (sanitized.data) {
    for (const year of Object.keys(sanitized.data)) {
      const yd = sanitized.data[year]
      if (yd?.importaciones) {
        yd.importaciones = yd.importaciones.map(i =>
          i.estado ? { ...i, estado: normalizeEstado(i.estado) } : i
        )
      }
    }
  }
  return sanitized
}

// ─── Diff between current and imported data ───────────────────────
// Returns per-year comparison of entity counts
export const diffBackup = (currentAllData, currentYears, importJson) => {
  const allYears = [...new Set([...currentYears, ...(importJson.years || [])])]
    .sort((a, b) => Number(a) - Number(b))

  const entities = [
    { key: 'productos',        label: 'Productos' },
    { key: 'importaciones',    label: 'Importaciones' },
    { key: 'ventas_reg',       label: 'Ventas' },
    { key: 'gastos_operativos',label: 'Gastos operativos' },
    { key: 'honorarios',       label: 'Honorarios' },
    { key: 'retiros_dueno',    label: 'Retiros' },
    { key: 'declaracionesF29', label: 'Declaraciones F29' },
  ]

  return allYears.map(year => {
    const curr = currentAllData?.[year] || {}
    const imp  = importJson.data?.[year] || {}
    const inCurrent = currentYears.includes(year) || currentYears.includes(Number(year))
    const inImport  = (importJson.years || []).includes(year) || (importJson.years || []).includes(Number(year))

    const diffs = entities.map(({ key, label }) => {
      const currentCount = Array.isArray(curr[key]) ? curr[key].length : 0
      const importCount  = Array.isArray(imp[key])  ? imp[key].length  : 0
      return { key, label, currentCount, importCount, delta: importCount - currentCount }
    })

    return {
      year,
      inCurrent,
      inImport,
      currentRegime: curr.regime || null,
      importRegime:  imp.regime  || null,
      diffs,
    }
  })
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
