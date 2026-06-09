// ══════════════════════════════════════════════════════════════════════
// RECONCILIACION CRUZADA — Validacion de consistencia entre modulos
// Compara datos entre Ventas↔F29↔Libros↔Contabilidad↔F22↔DJ
// ══════════════════════════════════════════════════════════════════════

import { calcGastosOperativos, tasaRetencionHonorarios } from '../constants.js'

const TOLERANCE = 1 // tolerancia de $1 CLP por redondeo

const ok = (label, detail = '') => ({ pass: true, label, detail, severity: 'ok' })
const warn = (label, detail, diff = 0) => ({ pass: false, label, detail, severity: 'warn', diff })
const fail = (label, detail, diff = 0) => ({ pass: false, label, detail, severity: 'fail', diff })

// ─── Check 1: Ventas neto == F29 debito IVA por mes ─────────────────
export const checkVentasVsF29Debito = (data, mes) => {
  const ventas = data.ventas || []
  const mesDatos = ventas.find(v => v.mes === mes)
  if (!mesDatos) return ok('Ventas vs F29 débito', `Mes ${mes}: sin datos`)

  const f29 = (data.declaracionesF29 || []).find(d => d.mes === mes)
  if (!f29) return ok('Ventas vs F29 débito', `Mes ${mes}: sin declaración F29`)

  const ventaIVA = mesDatos.ivaDebito || 0
  const f29IVA = f29.debitoIVA || f29.ivaDebito || 0

  if (Math.abs(ventaIVA - f29IVA) <= TOLERANCE) {
    return ok('Ventas vs F29 débito', `Mes ${mes}: $${ventaIVA} coincide`)
  }
  return warn('Ventas vs F29 débito',
    `Mes ${mes}: Ventas IVA $${ventaIVA} ≠ F29 débito $${f29IVA}`,
    ventaIVA - f29IVA)
}

// ─── Check 2: Importaciones IVA == F29 credito IVA por mes ──────────
export const checkImportacionesVsF29Credito = (data, mes) => {
  const ventas = data.ventas || []
  const mesDatos = ventas.find(v => v.mes === mes)
  if (!mesDatos) return ok('Import IVA vs F29 crédito', `Mes ${mes}: sin datos`)

  const f29 = (data.declaracionesF29 || []).find(d => d.mes === mes)
  if (!f29) return ok('Import IVA vs F29 crédito', `Mes ${mes}: sin declaración F29`)

  const importIVA = (mesDatos.ivaCredImportaciones || 0) + (mesDatos.ivaCredCompras || 0)
  const f29Credito = f29.creditoIVA || f29.ivaCredito || 0

  if (Math.abs(importIVA - f29Credito) <= TOLERANCE) {
    return ok('Import IVA vs F29 crédito', `Mes ${mes}: $${importIVA} coincide`)
  }
  return warn('Import IVA vs F29 crédito',
    `Mes ${mes}: Import IVA $${importIVA} ≠ F29 crédito $${f29Credito}`,
    importIVA - f29Credito)
}

// ─── Check 3: PPM en F29 == PPM calculado desde ventas ──────────────
export const checkPPMConsistency = (data, mes) => {
  const ventas = data.ventas || []
  const mesDatos = ventas.find(v => v.mes === mes)
  if (!mesDatos) return ok('PPM consistencia', `Mes ${mes}: sin datos`)

  const f29 = (data.declaracionesF29 || []).find(d => d.mes === mes)
  if (!f29) return ok('PPM consistencia', `Mes ${mes}: sin declaración F29`)

  const ppmCalc = mesDatos.ppm || 0
  const ppmF29 = f29.ppm || 0

  if (Math.abs(ppmCalc - ppmF29) <= TOLERANCE) {
    return ok('PPM consistencia', `Mes ${mes}: $${ppmCalc} coincide`)
  }
  return warn('PPM consistencia',
    `Mes ${mes}: PPM calculado $${ppmCalc} ≠ F29 PPM $${ppmF29}`,
    ppmCalc - ppmF29)
}

// ─── Check 4: Honorarios retencion vs tasa vigente ──────────────────
export const checkHonorariosRetencion = (data, year) => {
  const honorarios = data.honorarios || []
  if (honorarios.length === 0) return ok('Honorarios retención', 'Sin honorarios registrados')

  const tasaVigente = tasaRetencionHonorarios(year)
  const incorrectos = honorarios.filter(h => {
    if (!h.monto || !h.retencion) return false
    const expected = Math.round(h.monto * tasaVigente)
    return Math.abs(h.retencion - expected) > TOLERANCE
  })

  if (incorrectos.length === 0) {
    return ok('Honorarios retención', `${honorarios.length} honorarios con retención correcta (${(tasaVigente * 100).toFixed(2)}%)`)
  }
  return warn('Honorarios retención',
    `${incorrectos.length} de ${honorarios.length} honorarios con retención incorrecta (tasa vigente: ${(tasaVigente * 100).toFixed(2)}%)`)
}

// ─── Check 5: Gastos operativos integrados ──────────────────────────
export const checkGastosIntegrados = (data) => {
  const gastos = data.gastos_operativos || []
  if (gastos.length === 0) return ok('Gastos operativos', 'Sin gastos registrados')

  const totalGastos = calcGastosOperativos(data, { soloDeducibles: true })
  if (totalGastos <= 0) return ok('Gastos operativos', 'Sin gastos deducibles')

  return ok('Gastos operativos', `$${totalGastos.toLocaleString('de-DE')} en gastos deducibles integrados al RLI`)
}

// ─── Check 6: Stock no negativo ─────────────────────────────────────
export const checkStockNoNegativo = (data) => {
  const productos = data.productos || []
  const negativos = productos.filter(p => (p.stock || 0) < 0)
  if (negativos.length === 0) {
    return ok('Stock no negativo', `${productos.length} productos con stock válido`)
  }
  return fail('Stock negativo detectado',
    `${negativos.length} producto(s) con stock negativo: ${negativos.map(p => p.sku || p.nombre).join(', ')}`)
}

// ─── Check 7: Importaciones con DIN ─────────────────────────────────
export const checkImportacionesDIN = (data) => {
  const importaciones = (data.importaciones || []).filter(i => i.estado === 'recibido')
  if (importaciones.length === 0) return ok('DIN importaciones', 'Sin importaciones recibidas')

  const sinDIN = importaciones.filter(i => !i.sinDIN && !i.numeroDIN && !i.dinNumber)
  if (sinDIN.length === 0) {
    return ok('DIN importaciones', `${importaciones.length} importaciones recibidas con DIN`)
  }
  return warn('DIN importaciones',
    `${sinDIN.length} de ${importaciones.length} importaciones recibidas sin DIN asignado`)
}

// ─── Ejecutar todas las validaciones para un mes ────────────────────
export const runMonthlyChecks = (data, mes, year) => {
  return [
    checkVentasVsF29Debito(data, mes),
    checkImportacionesVsF29Credito(data, mes),
    checkPPMConsistency(data, mes),
  ]
}

// ─── Ejecutar todas las validaciones anuales ────────────────────────
export const runAnnualChecks = (data, year) => {
  const results = []

  // Checks mensuales para cada mes
  for (let mes = 1; mes <= 12; mes++) {
    const monthly = runMonthlyChecks(data, mes, year)
    const failures = monthly.filter(r => !r.pass)
    if (failures.length > 0) results.push(...failures)
  }

  // Checks anuales
  results.push(checkHonorariosRetencion(data, year))
  results.push(checkGastosIntegrados(data))
  results.push(checkStockNoNegativo(data))
  results.push(checkImportacionesDIN(data))

  return results
}

// ─── Resumen ejecutivo ──────────────────────────────────────────────
export const getReconciliationSummary = (checks) => {
  const total = checks.length
  const passed = checks.filter(c => c.pass).length
  const warnings = checks.filter(c => !c.pass && c.severity === 'warn').length
  const failures = checks.filter(c => !c.pass && c.severity === 'fail').length
  return { total, passed, warnings, failures, score: total > 0 ? Math.round((passed / total) * 100) : 100 }
}
