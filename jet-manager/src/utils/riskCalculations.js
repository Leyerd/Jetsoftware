// ══════════════════════════════════════════════════════════════════════
// RISK CALCULATIONS — Evaluacion de riesgos tributarios
// Detecta situaciones que pueden generar problemas con el SII
// ══════════════════════════════════════════════════════════════════════

import { normalizarRegimen, tasaPPM, tasaIDPC } from '../constants.js'
import { getParam } from '../tax/taxParams.js'

export const RISK_LEVEL = { LOW: 'low', MEDIUM: 'medium', HIGH: 'high', CRITICAL: 'critical' }

const RISK_COLORS = {
  [RISK_LEVEL.LOW]:      { bg: 'rgba(16,185,129,0.08)',  border: 'rgba(16,185,129,0.25)',  text: '#34d399' },
  [RISK_LEVEL.MEDIUM]:   { bg: 'rgba(245,158,11,0.08)',  border: 'rgba(245,158,11,0.25)',  text: '#fbbf24' },
  [RISK_LEVEL.HIGH]:     { bg: 'rgba(239,68,68,0.08)',   border: 'rgba(239,68,68,0.25)',   text: '#f87171' },
  [RISK_LEVEL.CRITICAL]: { bg: 'rgba(190,18,60,0.1)',    border: 'rgba(190,18,60,0.3)',    text: '#fb7185' },
}

export const getRiskColor = (level) => RISK_COLORS[level] || RISK_COLORS[RISK_LEVEL.LOW]

// ─── Individual risk checks ──────────────────────────────────────────

// 1. Regimen eligibility — Pro-Pyme income limit 75,000 UF
export const checkRegimeEligibility = (data, year, utmRate) => {
  const regime = normalizarRegimen(data.regime)
  if (regime === '14a') return null // 14A has no income limit

  const ventas = data.ventas_reg || []
  const totalIngresos = ventas
    .filter(v => v.estado === 'completada')
    .reduce((s, v) => s + (v.total || 0), 0)

  // Pro-Pyme limit: 75,000 UF ≈ ~2,800M CLP
  const ufApprox = utmRate ? utmRate * 12 / 0.03 : 37000 // rough UF estimate
  const limitCLP = 75000 * ufApprox
  const pct = totalIngresos / limitCLP

  if (pct > 0.9) return {
    id: 'regime_income_limit',
    level: pct > 1 ? RISK_LEVEL.CRITICAL : RISK_LEVEL.HIGH,
    title: 'Ingreso cerca del limite Pro-Pyme',
    detail: `Ingresos anuales: ${fmt(totalIngresos)} (${(pct * 100).toFixed(0)}% del limite de 75.000 UF). ${pct > 1 ? 'EXCEDE EL LIMITE — debe cambiar a 14A.' : 'Considere revisar proyecciones.'}`,
    recommendation: pct > 1 ? 'Cambie a regimen Semi-Integrado (14A) antes del cierre del año.' : 'Monitoree ingresos mensuales y planifique cambio de regimen si es necesario.',
  }
  return null
}

// 2. Passive income limit (35% for Pro-Pyme)
export const checkPassiveIncome = (data) => {
  const regime = normalizarRegimen(data.regime)
  if (regime === '14a') return null

  const ingresosPasivos = data.ingresos_pasivos || 0
  if (!ingresosPasivos) return null

  const ventas = data.ventas_reg || []
  const totalIngresos = ventas
    .filter(v => v.estado === 'completada')
    .reduce((s, v) => s + (v.total || 0), 0)

  const totalConPasivos = totalIngresos + ingresosPasivos
  if (totalConPasivos === 0) return null

  const ratio = ingresosPasivos / totalConPasivos
  if (ratio > 0.30) return {
    id: 'passive_income',
    level: ratio > 0.35 ? RISK_LEVEL.CRITICAL : RISK_LEVEL.HIGH,
    title: 'Ingresos pasivos exceden limite',
    detail: `Ingresos pasivos: ${fmt(ingresosPasivos)} = ${(ratio * 100).toFixed(1)}% del total. Limite Pro-Pyme: 35%.`,
    recommendation: ratio > 0.35
      ? 'EXCEDE el 35% — riesgo de perder condicion Pro-Pyme. Evalúe cambio a 14A.'
      : 'Muy cerca del limite. Evite incrementar arriendos, dividendos o intereses.',
  }
  return null
}

// 3. PPM vs IDPC balance
export const checkPPMBalance = (data, year) => {
  const regime = normalizarRegimen(data.regime)
  const decl = data.declaracionesF29 || []
  const ppmPagado = decl.reduce((s, d) => s + (d.ppm || 0), 0)

  const ventas = data.ventas_reg || []
  const ingresoAnual = ventas
    .filter(v => v.estado === 'completada')
    .reduce((s, v) => s + (v.neto || v.total / 1.19 || 0), 0)

  const gastosOp = (data.gastos_operativos || []).reduce((s, g) => s + (g.monto || 0), 0)
  const baseImponible = Math.max(0, ingresoAnual - gastosOp)
  const tasaIDPCval = tasaIDPC(regime, year)
  const idpcEstimado = Math.round(baseImponible * tasaIDPCval)

  if (idpcEstimado === 0 && ppmPagado === 0) return null

  const saldo = ppmPagado - idpcEstimado

  if (saldo < 0 && Math.abs(saldo) > 500000) return {
    id: 'ppm_shortfall',
    level: Math.abs(saldo) > 2000000 ? RISK_LEVEL.HIGH : RISK_LEVEL.MEDIUM,
    title: 'PPM insuficiente para cubrir IDPC',
    detail: `PPM pagado: ${fmt(ppmPagado)} vs IDPC estimado: ${fmt(idpcEstimado)}. Deficit: ${fmt(Math.abs(saldo))}.`,
    recommendation: 'Considere PPM voluntario en los meses restantes para evitar saldo a pagar en el F22.',
  }
  return null
}

// 4. F29 compliance — missing declarations
export const checkF29Compliance = (data, year) => {
  const now = new Date()
  const currentMonth = now.getFullYear() === year ? now.getMonth() : 11
  const decl = data.declaracionesF29 || []

  const missing = []
  for (let m = 0; m < currentMonth; m++) {
    const d = decl[m]
    if (!d?.bloqueado) missing.push(m + 1)
  }

  if (missing.length === 0) return null
  return {
    id: 'f29_missing',
    level: missing.length > 3 ? RISK_LEVEL.HIGH : RISK_LEVEL.MEDIUM,
    title: `${missing.length} declaracion(es) F29 pendiente(s)`,
    detail: `Meses sin declarar: ${missing.join(', ')}. El SII puede aplicar multas por atraso.`,
    recommendation: 'Declare y pague los F29 pendientes cuanto antes. Multas: 1 UTM + 10% impuesto por mes de atraso.',
  }
}

// 5. IVA debit-credit mismatch
export const checkIVABalance = (data) => {
  const decl = data.declaracionesF29 || []
  const totalDebito = decl.reduce((s, d) => s + (d.ivaDebito || d.debito || 0), 0)
  const totalCredito = decl.reduce((s, d) => s + (d.ivaCredito || d.credito || 0), 0)

  const ventasTotal = (data.ventas_reg || [])
    .filter(v => v.estado === 'completada')
    .reduce((s, v) => s + (v.ivaDebito || 0), 0)

  if (totalDebito === 0 && ventasTotal === 0) return null

  const diff = Math.abs(totalDebito - ventasTotal)
  const threshold = Math.max(ventasTotal * 0.05, 10000) // 5% tolerance

  if (diff > threshold) return {
    id: 'iva_mismatch',
    level: diff > ventasTotal * 0.15 ? RISK_LEVEL.HIGH : RISK_LEVEL.MEDIUM,
    title: 'Diferencia IVA Debito vs Ventas',
    detail: `IVA en F29: ${fmt(totalDebito)} vs IVA en ventas: ${fmt(ventasTotal)}. Diferencia: ${fmt(diff)}.`,
    recommendation: 'Verifique que todas las ventas se reflejan correctamente en las declaraciones F29.',
  }
  return null
}

// 6. Stock negative risk
export const checkStockRisk = (data) => {
  const productos = data.productos || []
  const negativos = productos.filter(p => (p.stock || 0) < 0)
  if (negativos.length === 0) return null

  return {
    id: 'negative_stock',
    level: RISK_LEVEL.HIGH,
    title: `${negativos.length} producto(s) con stock negativo`,
    detail: `Productos: ${negativos.map(p => p.nombre || p.sku).join(', ')}. Stock negativo indica ventas sin respaldo de inventario.`,
    recommendation: 'Ajuste el inventario o registre las importaciones pendientes.',
  }
}

// 7. Honorarios retention compliance
export const checkHonorariosRetention = (data, year) => {
  const honorarios = data.honorarios || []
  if (honorarios.length === 0) return null

  const tasaEsperada = getParam(year, 'retencion_honorarios')
  const sinRetencion = honorarios.filter(h => {
    if (!h.bruto || !h.retencion) return true
    const tasaReal = h.retencion / h.bruto
    return Math.abs(tasaReal - tasaEsperada) > 0.02 // 2% tolerance
  })

  if (sinRetencion.length === 0) return null
  return {
    id: 'honorarios_retention',
    level: sinRetencion.length > 3 ? RISK_LEVEL.HIGH : RISK_LEVEL.MEDIUM,
    title: `${sinRetencion.length} honorario(s) con retencion incorrecta`,
    detail: `Tasa esperada ${year}: ${(tasaEsperada * 100).toFixed(2)}%. Algunos registros no cumplen.`,
    recommendation: 'Verifique la tasa de retencion aplicada. Ley 21.133 establece tasas progresivas.',
  }
}

// ─── Main risk assessment ────────────────────────────────────────────

export const assessRisks = (data, year, utmRate) => {
  const checks = [
    checkRegimeEligibility(data, year, utmRate),
    checkPassiveIncome(data),
    checkPPMBalance(data, year),
    checkF29Compliance(data, year),
    checkIVABalance(data),
    checkStockRisk(data),
    checkHonorariosRetention(data, year),
  ].filter(Boolean)

  const score = calculateRiskScore(checks)
  return { risks: checks, score }
}

// Overall risk score (0-100, 100 = no risk)
const calculateRiskScore = (risks) => {
  if (risks.length === 0) return 100
  const weights = {
    [RISK_LEVEL.LOW]:      5,
    [RISK_LEVEL.MEDIUM]:   15,
    [RISK_LEVEL.HIGH]:     30,
    [RISK_LEVEL.CRITICAL]: 50,
  }
  const totalDeduction = risks.reduce((s, r) => s + (weights[r.level] || 10), 0)
  return Math.max(0, 100 - totalDeduction)
}

export const getRiskLabel = (score) => {
  if (score >= 90) return { label: 'Excelente', color: '#10b981' }
  if (score >= 70) return { label: 'Bueno',     color: '#34d399' }
  if (score >= 50) return { label: 'Atención',  color: '#fbbf24' }
  if (score >= 30) return { label: 'Riesgoso',  color: '#f59e0b' }
  return              { label: 'Crítico',   color: '#ef4444' }
}

// Format CLP helper
const fmt = (n) => '$' + Math.round(n || 0).toLocaleString('de-DE')
