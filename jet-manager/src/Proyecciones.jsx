import { useState, useMemo, useCallback } from 'react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import {
  TrendingUp, TrendingDown, Package, Ship, DollarSign,
  BarChart3, ChevronDown, ChevronUp, AlertCircle, AlertTriangle,
  CheckCircle2, ArrowUpRight, ArrowDownRight, Clock, Target,
  Calendar, Truck, Info, ShoppingCart, Layers, Scale, ClipboardList, Edit3,
} from 'lucide-react'
import { formatCLP, MESES, MESES_FULL, calcIGC, TRAMOS_IGC_UTA, tasaIDPC, calcIDPC, tasaPPM, factorCreditoIDPC, REGIMENES } from './constants.js'
import { DARK } from './theme.js'

// ─── Helpers ──────────────────────────────────────────────
const pct = (n) => `${Number(n).toFixed(1)}%`
const mono = { fontFamily: "'JetBrains Mono',monospace" }
const fmtDias = (d) => d >= 999 ? '∞' : d > 365 ? '365+' : Math.round(d)
// calcIGC y TRAMOS_IGC_UTA centralizados en constants.js

// Regresión lineal simple
const linearReg = (points) => {
  const n = points.length
  if (n < 2) return { slope: 0, intercept: points[0]?.y || 0 }
  let sx = 0, sy = 0, sxy = 0, sxx = 0
  points.forEach(p => { sx += p.x; sy += p.y; sxy += p.x * p.y; sxx += p.x * p.x })
  const denom = n * sxx - sx * sx
  if (denom === 0) return { slope: 0, intercept: sy / n }
  const slope = (n * sxy - sx * sy) / denom
  const intercept = (sy - slope * sx) / n
  return { slope, intercept }
}

// ─── Mini bar visualization ────────────────────────────────
function MiniBar({ value, max, color, tc, height = 22 }) {
  const pctVal = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div style={{ width: '100%', height, background: tc.bg, borderRadius: 4, overflow: 'hidden', border: `1px solid ${tc.borderFaint}` }}>
      <div style={{ width: `${pctVal}%`, height: '100%', background: color, borderRadius: 3, transition: 'width 0.4s ease' }} />
    </div>
  )
}

// ─── KPI card ──────────────────────────────────────────────
function Kpi({ label, valor, color, tc, sub, icon: Icon }) {
  return (
    <div style={{ background: tc.bg, borderRadius: 8, padding: '10px 12px', border: `1px solid ${tc.border}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
        {Icon && <Icon size={11} color={tc.textGhost} />}
        <div style={{ fontSize: 9.5, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.7 }}>{label}</div>
      </div>
      <div style={{ fontSize: 14, fontWeight: 700, color: color || tc.textPrimary, ...mono }}>{valor}</div>
      {sub && <div style={{ fontSize: 10, color: tc.textFaint, marginTop: 2 }}>{sub}</div>}
    </div>
  )
}

// ─── Tab button ────────────────────────────────────────────
function TabBtn({ label, icon: Icon, active, onClick, tc }) {
  return (
    <button onClick={onClick} style={{
      padding: '8px 14px', borderRadius: 8, fontSize: 11.5, fontWeight: 600, cursor: 'pointer',
      display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
      background: active ? tc.accentBg : 'transparent',
      color: active ? tc.accentText : tc.textMuted,
      border: `1px solid ${active ? tc.accentBorder : tc.border}`,
      transition: 'all 0.15s ease',
    }}>
      <Icon size={13} />
      {label}
    </button>
  )
}

// ══════════════════════════════════════════════════════════════
// COMPONENTE PRINCIPAL
// ══════════════════════════════════════════════════════════════
export default function Proyecciones({ data, currentYear, allData, years, utmDic, t, isDark, onDataChange }) {
  const tc = t || DARK
  const regime = data.regime || '14d8'
  const ppmRate = tasaPPM(regime, 0, currentYear)

  const [tab, setTab] = useState(0)

  const ventas_reg    = useMemo(() => (data.ventas_reg || []).filter(v => v.estado === 'completada'), [data.ventas_reg])
  const productos     = data.productos || []
  const importaciones = data.importaciones || []
  const ventas        = data.ventas || []

  // Mes actual: último mes con datos reales o mes calendario
  const mesActual = useMemo(() => {
    if (ventas_reg.length > 0) {
      const meses = ventas_reg.map(v => new Date(v.fecha + 'T12:00:00').getMonth())
      return Math.max(...meses)
    }
    // Fallback: check ventas array for months with ingresos
    const lastWithData = ventas.reduce((last, m, i) => (m.ingresos > 0 ? i : last), -1)
    if (lastWithData >= 0) return lastWithData
    return Math.min(new Date().getMonth(), 11)
  }, [ventas_reg, ventas])

  // ══════════════════════════════════════════════════════════
  // HISTORICAL DATA from allData (multi-year trend)
  // ══════════════════════════════════════════════════════════
  const historicalMonthly = useMemo(() => {
    const result = []
    const sortedYears = (years || [currentYear]).sort((a, b) => a - b)
    sortedYears.forEach(yr => {
      const yd = allData ? allData[yr] : (yr === currentYear ? data : null)
      if (!yd) return
      const vr = (yd.ventas_reg || []).filter(v => v.estado === 'completada')
      const byMonth = Array.from({ length: 12 }, () => ({ ingresos: 0, unidades: 0, costo: 0, count: 0 }))
      vr.forEach(v => {
        const m = new Date(v.fecha + 'T12:00:00').getMonth()
        if (m >= 0 && m < 12) {
          byMonth[m].ingresos += v.ingresoNeto || v.total || 0
          byMonth[m].unidades += v.unidades || 0
          byMonth[m].costo += v.costo || 0
          byMonth[m].count++
        }
      })
      // Also use ventas array if ventas_reg is empty
      if (vr.length === 0 && yd.ventas) {
        yd.ventas.forEach((vm, i) => {
          if (vm.ingresos > 0) {
            byMonth[i].ingresos = vm.ingresos
            byMonth[i].count = 1
          }
        })
      }
      byMonth.forEach((d, i) => {
        if (d.ingresos > 0) {
          result.push({ year: yr, mes: i, ...d })
        }
      })
    })
    return result
  }, [allData, years, currentYear, data])

  // ══════════════════════════════════════════════════════════
  // TAB 1: PROYECCION DE VENTAS
  // ══════════════════════════════════════════════════════════
  const salesProjection = useMemo(() => {
    // Current year data by month
    const byMonth = Array.from({ length: 12 }, () => ({ ingresos: 0, unidades: 0, costo: 0, count: 0 }))
    ventas_reg.forEach(v => {
      const m = new Date(v.fecha + 'T12:00:00').getMonth()
      if (m >= 0 && m < 12) {
        byMonth[m].ingresos += v.ingresoNeto || v.total || 0
        byMonth[m].unidades += v.unidades || 0
        byMonth[m].costo += v.costo || 0
        byMonth[m].count++
      }
    })
    // Fallback to ventas array
    if (ventas_reg.length === 0) {
      ventas.forEach((vm, i) => {
        if (vm.ingresos > 0) { byMonth[i].ingresos = vm.ingresos; byMonth[i].count = 1 }
      })
    }

    const historicos = byMonth.map((d, i) => ({ mes: i, ...d })).filter(d => d.ingresos > 0)
    if (historicos.length < 1) return { meses: [], hayDatos: false, slope: 0, avgIngresos: 0, avgUnidades: 0 }

    // Linear regression on all historical data (multi-year if available)
    const allPoints = historicalMonthly.length > 1
      ? historicalMonthly.map((h, i) => ({ x: i, y: h.ingresos }))
      : historicos.map(h => ({ x: h.mes, y: h.ingresos }))
    const { slope, intercept } = linearReg(allPoints)

    // Average metrics
    const avgIngresos = Math.round(historicos.reduce((s, h) => s + h.ingresos, 0) / historicos.length)
    const avgUnidades = Math.round(historicos.reduce((s, h) => s + h.unidades, 0) / Math.max(1, historicos.filter(h => h.unidades > 0).length))
    const totalIng = historicos.reduce((s, h) => s + h.ingresos, 0)
    const totalCosto = historicos.reduce((s, h) => s + h.costo, 0)
    const margenProm = totalIng > 0 ? ((totalIng - totalCosto) / totalIng * 100) : 0

    // Growth rate (month-over-month average)
    let growthSum = 0, growthCount = 0
    for (let i = 1; i < historicos.length; i++) {
      if (historicos[i - 1].ingresos > 0) {
        growthSum += (historicos[i].ingresos - historicos[i - 1].ingresos) / historicos[i - 1].ingresos
        growthCount++
      }
    }
    const avgGrowth = growthCount > 0 ? growthSum / growthCount : 0

    // Build projection months
    const meses = []
    // Historical months
    for (let i = 0; i <= mesActual && i < 12; i++) {
      meses.push({
        mes: i, label: MESES[i], tipo: 'real',
        ingresos: byMonth[i].ingresos,
        unidades: byMonth[i].unidades,
      })
    }
    // Projected months (up to 6, capped at Dec)
    const proyCount = Math.min(6, 11 - mesActual)
    for (let i = 0; i < proyCount; i++) {
      const mesIdx = mesActual + 1 + i
      if (mesIdx > 11) break
      // Use regression for projection, but floor at 0
      const ingProy = Math.max(0, Math.round(slope * (historicos.length + i) + intercept))
      // Apply growth factor refinement
      const lastReal = meses[meses.length - 1]?.ingresos || avgIngresos
      const growthBased = Math.round(lastReal * Math.pow(1 + avgGrowth, i + 1))
      // Blend regression and growth-based (60/40)
      const blended = Math.max(0, Math.round(ingProy * 0.6 + growthBased * 0.4))
      meses.push({
        mes: mesIdx, label: MESES[mesIdx], tipo: 'proyectado',
        ingresos: blended,
        unidades: avgUnidades,
      })
    }

    return { meses, hayDatos: true, slope, avgIngresos, avgUnidades, margenProm, avgGrowth }
  }, [ventas_reg, ventas, mesActual, historicalMonthly])

  // ══════════════════════════════════════════════════════════
  // TAB 2: PROYECCION DE INVENTARIO
  // ══════════════════════════════════════════════════════════
  const inventoryProjection = useMemo(() => {
    const LEAD_TIME_DAYS = 45
    const LEAD_TIME_MONTHS = LEAD_TIME_DAYS / 30

    return productos.map(prod => {
      // Monthly sales velocity from ventas_reg
      const ventasProd = ventas_reg.filter(v => v.productoId === prod.id)
      const totalUnidVend = ventasProd.reduce((s, v) => s + (v.unidades || 0), 0)
      const mesesConVentas = new Set(ventasProd.map(v => new Date(v.fecha + 'T12:00:00').getMonth())).size
      const velocidadMensual = mesesConVentas > 0 ? totalUnidVend / mesesConVentas : 0
      const velocidadDiaria = velocidadMensual / 30

      // Stock metrics
      const diasHastaAgotamiento = velocidadDiaria > 0 ? Math.round(prod.stock / velocidadDiaria) : (prod.stock > 0 ? 999 : 0)
      const mesesRestantes = velocidadMensual > 0 ? prod.stock / velocidadMensual : (prod.stock > 0 ? 999 : 0)

      // Reorder point = units consumed during lead time + safety stock (20%)
      const consumoDuranteLeadTime = Math.ceil(velocidadMensual * LEAD_TIME_MONTHS)
      const safetyStock = Math.ceil(consumoDuranteLeadTime * 0.2)
      const reorderPoint = consumoDuranteLeadTime + safetyStock

      // Suggested reorder quantity = 3 months of stock
      const suggestedQty = Math.ceil(velocidadMensual * 3)

      const needsReorder = prod.stock <= reorderPoint && velocidadMensual > 0

      // Alert level
      let alerta = 'ok'
      if (velocidadMensual === 0 && prod.stock === 0) alerta = 'sin_stock'
      else if (velocidadMensual === 0) alerta = 'sin_ventas'
      else if (diasHastaAgotamiento <= LEAD_TIME_DAYS) alerta = 'critico'
      else if (diasHastaAgotamiento <= LEAD_TIME_DAYS * 2) alerta = 'advertencia'

      // Estimated import cost
      const costoUnit = prod.costoCPP || prod.ultimoCostoTotal || 0
      const costoReorden = suggestedQty * costoUnit

      return {
        id: prod.id, nombre: prod.nombre, sku: prod.sku,
        stock: prod.stock, costoUnit,
        velocidadMensual: Math.round(velocidadMensual * 10) / 10,
        diasHastaAgotamiento, mesesRestantes: Math.round(mesesRestantes * 10) / 10,
        reorderPoint, suggestedQty, needsReorder,
        alerta, costoReorden,
      }
    }).sort((a, b) => {
      const order = { critico: 0, sin_stock: 0, advertencia: 1, ok: 2, sin_ventas: 3 }
      return (order[a.alerta] ?? 3) - (order[b.alerta] ?? 3)
    })
  }, [productos, ventas_reg])

  // ══════════════════════════════════════════════════════════
  // TAB 3: PROYECCION FLUJO DE CAJA
  // ══════════════════════════════════════════════════════════
  const cashFlowProjection = useMemo(() => {
    const meses = []
    const pendingImports = importaciones.filter(i => i.estado !== 'recibido')

    // Starting balance: sum of current bank/cash (estimated from YTD)
    const ingresosYTD = ventas_reg.reduce((s, v) => s + (v.ingresoNeto || v.total || 0), 0)
    const egresosYTD = importaciones.filter(i => i.estado === 'recibido').reduce((s, i) => s + (i.totalCLP || 0), 0)
    const gastosYTD = (data.gastos_manuales || []).reduce((s, g) => s + (g.monto || 0), 0)
    let saldoAcumulado = Math.max(0, ingresosYTD - egresosYTD - gastosYTD)

    // Reorder needs from inventory tab
    const reorderCosts = inventoryProjection
      .filter(p => p.needsReorder)
      .reduce((s, p) => s + p.costoReorden, 0)

    const proyCount = Math.min(6, 11 - mesActual)
    for (let i = 0; i < proyCount; i++) {
      const mesIdx = mesActual + 1 + i
      if (mesIdx > 11) break

      // Projected income
      const proy = salesProjection.meses?.find(p => p.mes === mesIdx)
      const ingresosNeto = proy?.ingresos || 0

      // IVA debito (19/119 of estimated gross)
      const ingresoBrutoEst = Math.round(ingresosNeto / 0.87)
      const ivaDebito = Math.round(ingresoBrutoEst * 19 / 119)

      // Import costs: spread reorder over first 2 months, plus pending imports
      let egresosImport = 0
      if (i < 2 && reorderCosts > 0) egresosImport += Math.round(reorderCosts / 2)
      pendingImports.forEach(imp => {
        const fechaImp = new Date(imp.fecha + 'T12:00:00')
        const mesImp = fechaImp.getMonth()
        if (imp.estado === 'en_transito' && (mesImp + 1 === mesIdx || mesImp + 2 === mesIdx)) {
          egresosImport += imp.totalCLP || 0
        } else if (imp.estado === 'ordenado' && (mesImp + 2 === mesIdx || mesImp + 3 === mesIdx)) {
          egresosImport += imp.totalCLP || 0
        }
      })

      // IVA credito from imports
      const ivaCredito = Math.round(egresosImport * 0.19 / 1.19)
      const ivaNeto = Math.max(0, ivaDebito - ivaCredito)

      // PPM
      const ppmMes = Math.round(ingresosNeto * ppmRate)

      const totalEgresos = egresosImport + ivaNeto + ppmMes
      const flujoNeto = ingresosNeto - totalEgresos
      saldoAcumulado += flujoNeto

      meses.push({
        mes: MESES[mesIdx], mesIdx,
        ingresos: ingresosNeto, egresosImport,
        ivaDebito, ivaCredito, ivaNeto,
        ppm: ppmMes, totalEgresos, flujoNeto,
        saldoAcumulado,
      })
    }
    return meses
  }, [salesProjection, mesActual, importaciones, ppmRate, ventas_reg, data.gastos_manuales, inventoryProjection])

  // ══════════════════════════════════════════════════════════
  // TAB 4: PROYECCION TRIBUTARIA ANUAL
  // ══════════════════════════════════════════════════════════
  const taxProjection = useMemo(() => {
    // YTD actuals
    const ingresosYTD = ventas_reg.reduce((s, v) => s + (v.ingresoNeto || v.total || 0), 0)
    const costosYTD = ventas_reg.reduce((s, v) => s + (v.costo || 0), 0)
    const gastosYTD = (data.gastos_manuales || []).reduce((s, g) => s + (g.monto || 0), 0)
    const honorariosYTD = (data.honorarios || []).reduce((s, h) => s + (h.monto || 0), 0)

    // Also check ventas array for YTD
    let ventasIngresos = ingresosYTD
    let ventasEgresos = costosYTD
    if (ventas_reg.length === 0 && ventas.length > 0) {
      ventasIngresos = ventas.slice(0, mesActual + 1).reduce((s, v) => s + (v.ingresos || 0), 0)
      ventasEgresos = ventas.slice(0, mesActual + 1).reduce((s, v) => s + (v.egresos || 0), 0)
    }

    const rliYTD = ventasIngresos - ventasEgresos - gastosYTD - honorariosYTD
    const mesesTranscurridos = mesActual + 1
    const mesesRestantes = 12 - mesesTranscurridos

    // PPM accumulated
    const declaraciones = data.declaracionesF29 || []
    const ppmAcumulado = declaraciones
      .filter(d => d.ano === currentYear || d.año === currentYear)
      .filter(d => d.pagada)
      .reduce((s, d) => s + (d.ppm || 0), 0)
    // Fallback: calculate from ventas
    const ppmFromVentas = ventas.slice(0, mesActual + 1).reduce((s, v) => s + (v.ppm || 0), 0)
    const ppmReal = ppmAcumulado || ppmFromVentas

    const tasaMensual = mesesTranscurridos > 0 ? rliYTD / mesesTranscurridos : 0

    // Three scenarios
    const escenarios = [
      { nombre: 'Pesimista', factor: 0.7, color: tc.red },
      { nombre: 'Base', factor: 1.0, color: tc.accentText },
      { nombre: 'Optimista', factor: 1.3, color: tc.green },
    ].map(esc => {
      const rliRestante = tasaMensual * mesesRestantes * esc.factor
      const rliAnual = rliYTD + rliRestante

      // IDPC
      let idpc = 0
      if (regime === '14d3') idpc = Math.round(Math.max(0, rliAnual) * 0.125)
      else if (regime === '14a') idpc = Math.round(Math.max(0, rliAnual) * 0.27)

      // Base IGC (depends on regime)
      let baseIGC = 0
      if (regime === '14d8') baseIGC = Math.max(0, rliAnual) // 100% atribuida
      else if (regime === '14d3') baseIGC = Math.round(Math.max(0, rliAnual) * 0.7) // ~70% retiros est.
      else baseIGC = Math.round(Math.max(0, rliAnual) * 0.5) // 14A: ~50% retiros est.

      const { impuesto: igc, rentaUTA, tramoAplicado } = calcIGC(baseIGC, utmDic)

      // Projected remaining PPM
      const ppmRestante = Math.round(tasaMensual * esc.factor * ppmRate) * mesesRestantes
      const ppmTotal = ppmReal + ppmRestante

      const impuestoTotal = idpc + igc
      const balancePPM = ppmTotal - impuestoTotal

      return {
        ...esc, rliAnual, idpc, baseIGC, igc, ppmTotal,
        impuestoTotal, balancePPM, hayDevolucion: balancePPM > 0,
        rentaUTA, tramoAplicado,
      }
    })

    // IGC bracket breakdown for base scenario
    const baseEsc = escenarios[1]
    const UTA_LOCAL = utmDic ? utmDic * 12 : 1
    const tramosDetalle = TRAMOS_IGC_UTA.map(tr => {
      const rentaUTA = baseEsc.baseIGC / UTA_LOCAL
      if (rentaUTA <= tr.desde) return { ...tr, baseEnTramo: 0, impEnTramo: 0 }
      const topUTA = Math.min(rentaUTA, tr.hasta)
      const baseEnTramo = (topUTA - tr.desde) * UTA_LOCAL
      const impEnTramo = Math.round((topUTA - tr.desde) * tr.tasa * UTA_LOCAL)
      return { ...tr, baseEnTramo, impEnTramo }
    }).filter(tr => tr.baseEnTramo > 0)

    return {
      rliYTD, ventasIngresos, ventasEgresos, gastosYTD, honorariosYTD,
      mesesTranscurridos, ppmReal, escenarios, tramosDetalle,
    }
  }, [ventas_reg, ventas, data.gastos_manuales, data.honorarios, data.declaracionesF29, mesActual, currentYear, regime, tc, ppmRate])

  // ══════════════════════════════════════════════════════════
  // TAB 5: FLUJO DE CAJA PROYECTADO 30/60/90
  // ══════════════════════════════════════════════════════════
  const cashFlow306090 = useMemo(() => {
    // Current cash balance from YTD
    const ingresosYTD = ventas_reg.reduce((s, v) => s + (v.ingresoNeto || v.total || 0), 0)
    const egresosRecibidos = importaciones.filter(i => i.estado === 'recibido').reduce((s, i) => s + (i.totalCLP || 0), 0)
    const gastosYTD = (data.gastos_manuales || []).reduce((s, g) => s + (g.monto || 0), 0)
    const cajaActual = Math.max(0, ingresosYTD - egresosRecibidos - gastosYTD)

    // Monthly income/expense from ventas array or ventas_reg
    const byMonth = Array.from({ length: 12 }, () => ({ ing: 0, egr: 0 }))
    if (ventas_reg.length > 0) {
      ventas_reg.forEach(v => {
        const m = new Date(v.fecha + 'T12:00:00').getMonth()
        if (m >= 0 && m < 12) byMonth[m].ing += v.ingresoNeto || v.total || 0
      })
    } else {
      ventas.forEach((vm, i) => { byMonth[i].ing = vm.ingresos || 0 })
    }
    ventas.forEach((vm, i) => { byMonth[i].egr = vm.egresos || 0 })

    // Linear regression on income & expense trends
    const ingPoints = byMonth.slice(0, mesActual + 1).map((d, i) => ({ x: i, y: d.ing })).filter(p => p.y > 0)
    const egrPoints = byMonth.slice(0, mesActual + 1).map((d, i) => ({ x: i, y: d.egr })).filter(p => p.y > 0)
    const ingTrend = linearReg(ingPoints.length > 1 ? ingPoints : [{ x: 0, y: 0 }])
    const egrTrend = linearReg(egrPoints.length > 1 ? egrPoints : [{ x: 0, y: 0 }])

    // Pending imports total
    const pendingImports = importaciones.filter(i => i.estado !== 'recibido')
    const pendingImportsCLP = pendingImports.reduce((s, i) => s + (i.totalCLP || 0), 0)

    // PPM rate
    const ppmR = tasaPPM(regime, 0, currentYear)

    const rows = []
    let saldo = cajaActual
    const periodos = [30, 60, 90]
    const chartData = [{ dia: 0, saldo: cajaActual, label: 'Hoy' }]

    periodos.forEach((dias, idx) => {
      const mesesProj = dias / 30
      const nextX = (mesActual + 1) + idx
      const ingTrendMes = Math.max(0, ingTrend.slope * nextX + ingTrend.intercept)
      const egrTrendMes = Math.max(0, egrTrend.slope * nextX + egrTrend.intercept)
      const ingPeriodo = Math.round(ingTrendMes * (idx === 0 ? 1 : 1))
      const egrPeriodo = Math.round(egrTrendMes * (idx === 0 ? 1 : 1))

      // IVA estimate: 19/119 of gross income estimate
      const ingBrutoEst = Math.round(ingPeriodo / 0.87)
      const ivaEst = Math.round(ingBrutoEst * 19 / 119)

      // PPM estimate
      const ppmEst = Math.round(ingPeriodo * ppmR)

      // Pending imports: spread across first 2 periods
      const importEst = idx < 2 ? Math.round(pendingImportsCLP / Math.min(2, periodos.length)) : 0

      const flujoNeto = ingPeriodo - egrPeriodo - ivaEst - ppmEst - importEst
      saldo += flujoNeto

      rows.push({
        dias, label: `${dias} dias`,
        ingresosTrend: ingPeriodo, egresosTrend: egrPeriodo,
        ivaEst, ppmEst, importEst, flujoNeto, saldo,
      })
      chartData.push({ dia: dias, saldo, label: `${dias}d` })
    })

    return { cajaActual, rows, chartData, pendingImportsCLP, hayDatos: ingPoints.length > 0 }
  }, [ventas_reg, ventas, importaciones, data.gastos_manuales, mesActual, regime, currentYear])

  // ══════════════════════════════════════════════════════════
  // TAB 6: SIMULADOR DE REGIMENES TRIBUTARIOS
  // ══════════════════════════════════════════════════════════
  const regimeSimulator = useMemo(() => {
    // Total annual income/expenses from current year data
    let ventasTotal = 0, egresosTotal = 0
    if (ventas_reg.length > 0) {
      // Use real data up to mesActual, project the rest
      const ingYTD = ventas_reg.reduce((s, v) => s + (v.ingresoNeto || v.total || 0), 0)
      const mesesTrans = mesActual + 1
      const tasaMensual = mesesTrans > 0 ? ingYTD / mesesTrans : 0
      ventasTotal = ingYTD + tasaMensual * (12 - mesesTrans)
    } else {
      ventasTotal = ventas.reduce((s, v) => s + (v.ingresos || 0), 0)
    }
    const costosYTD = ventas_reg.reduce((s, v) => s + (v.costo || 0), 0)
    const gastosYTD = (data.gastos_manuales || []).reduce((s, g) => s + (g.monto || 0), 0)
    const honorariosYTD = (data.honorarios || []).reduce((s, h) => s + (h.monto || 0), 0)
    egresosTotal = costosYTD + gastosYTD + honorariosYTD
    // Annualize if partial year
    if (mesActual < 11 && (mesActual + 1) > 0) {
      const factor = 12 / (mesActual + 1)
      if (ventas_reg.length === 0) { /* already full year from ventas array */ }
      else { egresosTotal = Math.round(egresosTotal * factor) }
    }

    const rli = Math.max(0, ventasTotal - egresosTotal)
    const regimes = ['14d8', '14d3', '14a']

    const results = regimes.map(reg => {
      const info = REGIMENES[reg]
      const idpc = calcIDPC(reg, rli, currentYear)

      // Annual PPM: sum of monthly ingresos * tasaPPM
      const ppmTasa = tasaPPM(reg, 0, currentYear)
      const ppmAnual = Math.round(ventasTotal * ppmTasa)

      // IGC base depends on regime
      let baseIGC = 0
      if (reg === '14d8') baseIGC = rli // 100% atribuida
      else if (reg === '14d3') baseIGC = Math.round(rli * 0.7) // ~70% retiros estimate
      else baseIGC = Math.round(rli * 0.8) // 14A: ~80% retiros estimate

      const { impuesto: igc } = calcIGC(baseIGC, utmDic)

      // Credit
      const factor = factorCreditoIDPC(reg, currentYear)
      const creditoIDPC = Math.round(idpc * factor)

      // Net tax
      const impuestoNeto = idpc + igc - creditoIDPC - ppmAnual

      return {
        regime: reg, label: info?.label || reg.toUpperCase(), labelCorto: info?.labelCorto || reg,
        rli, idpc, ppmAnual, baseIGC, igc, creditoIDPC, impuestoNeto,
        totalCarga: idpc + igc - creditoIDPC,
      }
    })

    // Find lowest
    const minIdx = results.reduce((min, r, i) => r.totalCarga < results[min].totalCarga ? i : min, 0)

    return { results, minIdx, rli, ventasTotal, egresosTotal, hayDatos: ventasTotal > 0 }
  }, [ventas_reg, ventas, data.gastos_manuales, data.honorarios, mesActual, currentYear, utmDic])

  // ══════════════════════════════════════════════════════════
  // TAB 7: PRESUPUESTO ANUAL VS REAL
  // ══════════════════════════════════════════════════════════
  const presupuesto = data.presupuesto || {}
  const handleBudgetChange = useCallback((mes, field, value) => {
    if (!onDataChange) return
    const numVal = parseInt(value, 10) || 0
    const updated = { ...data.presupuesto || {} }
    if (!updated[mes]) updated[mes] = { ingresosTarget: 0, egresosTarget: 0 }
    updated[mes] = { ...updated[mes], [field]: numVal }
    onDataChange({ presupuesto: updated })
  }, [data.presupuesto, onDataChange])

  const budgetData = useMemo(() => {
    const rows = []
    for (let i = 0; i < 12; i++) {
      const target = presupuesto[i] || { ingresosTarget: 0, egresosTarget: 0 }
      const actual = ventas[i] || { ingresos: 0, egresos: 0 }
      // Also check ventas_reg for real ingresos
      let realIng = actual.ingresos || 0
      let realEgr = actual.egresos || 0
      if (ventas_reg.length > 0 && i <= mesActual) {
        const mesVentas = ventas_reg.filter(v => new Date(v.fecha + 'T12:00:00').getMonth() === i)
        if (mesVentas.length > 0) realIng = mesVentas.reduce((s, v) => s + (v.ingresoNeto || v.total || 0), 0)
      }
      const varIng = target.ingresosTarget > 0 ? ((realIng - target.ingresosTarget) / target.ingresosTarget * 100) : 0
      const varEgr = target.egresosTarget > 0 ? ((realEgr - target.egresosTarget) / target.egresosTarget * 100) : 0
      rows.push({
        mes: i, label: MESES[i],
        ingresosTarget: target.ingresosTarget || 0, realIng,
        egresosTarget: target.egresosTarget || 0, realEgr,
        varIng, varEgr,
        hasPassed: i <= mesActual,
      })
    }
    return rows
  }, [ventas, ventas_reg, presupuesto, mesActual])

  // ── Common styles ──────────────────────────────────────
  const thStyle = {
    padding: '8px 10px', fontSize: 10, fontWeight: 700, color: tc.textGhost,
    textTransform: 'uppercase', letterSpacing: 0.7, textAlign: 'left',
    borderBottom: `1px solid ${tc.border}`,
  }
  const tdStyle = {
    padding: '8px 10px', fontSize: 12, color: tc.textSecond,
    borderBottom: `1px solid ${tc.borderFaint}`, ...mono,
  }
  const cardStyle = { background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: 18, marginBottom: 14 }
  const infoBoxStyle = {
    marginTop: 12, padding: '8px 12px', borderRadius: 8,
    background: isDark ? 'rgba(37,99,235,0.06)' : 'rgba(219,234,254,0.4)',
    border: `1px solid ${isDark ? 'rgba(37,99,235,0.15)' : '#bfdbfe'}`,
    fontSize: 11, color: isDark ? '#93c5fd' : '#1d4ed8',
  }
  const alertaConfig = {
    critico:     { bg: 'rgba(248,113,113,0.1)', border: 'rgba(248,113,113,0.3)', text: tc.red, icon: AlertCircle, label: 'Reponer AHORA' },
    sin_stock:   { bg: 'rgba(248,113,113,0.1)', border: 'rgba(248,113,113,0.3)', text: tc.red, icon: AlertCircle, label: 'Sin stock' },
    advertencia: { bg: 'rgba(251,191,36,0.1)',  border: 'rgba(251,191,36,0.3)',  text: tc.yellow, icon: AlertTriangle, label: 'Pronto' },
    ok:          { bg: 'rgba(52,211,153,0.08)', border: 'rgba(52,211,153,0.2)',  text: tc.green, icon: CheckCircle2, label: 'OK' },
    sin_ventas:  { bg: 'rgba(75,96,128,0.08)',  border: 'rgba(75,96,128,0.2)',   text: tc.textMuted, icon: Info, label: 'Sin datos' },
  }

  // ══════════════════════════════════════════════════════════
  // RENDER
  // ══════════════════════════════════════════════════════════
  const TABS = [
    { label: 'Ventas', icon: TrendingUp },
    { label: 'Inventario', icon: Package },
    { label: 'Flujo de Caja', icon: DollarSign },
    { label: 'Tributaria', icon: Target },
    { label: 'Caja 30/60/90', icon: Layers },
    { label: 'Regimenes', icon: Scale },
    { label: 'Presupuesto', icon: ClipboardList },
  ]

  return (
    <div style={{ maxWidth: 960, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontSize: 18, fontWeight: 800, color: tc.textPrimary, marginBottom: 4, fontFamily: "'Plus Jakarta Sans',sans-serif" }}>
          Proyecciones y Forecasting
        </div>
        <div style={{ fontSize: 12, color: tc.textMuted }}>
          Proyecciones basadas en datos historicos {currentYear} — Regimen {regime.toUpperCase()}
        </div>
      </div>

      {/* Tab bar */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 18, flexWrap: 'wrap' }}>
        {TABS.map((tb, i) => (
          <TabBtn key={i} label={tb.label} icon={tb.icon} active={tab === i} onClick={() => setTab(i)} tc={tc} />
        ))}
      </div>

      {/* ═══════════════════════════════════════════════════════ */}
      {/* TAB 0: Proyeccion de Ventas                           */}
      {/* ═══════════════════════════════════════════════════════ */}
      {tab === 0 && (
        <div>
          {!salesProjection.hayDatos ? (
            <div style={cardStyle}>
              <div style={{ padding: 30, textAlign: 'center', color: tc.textMuted, fontSize: 12 }}>
                <AlertCircle size={24} color={tc.textFaint} style={{ marginBottom: 10 }} />
                <div>No hay ventas registradas para proyectar.</div>
                <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 4 }}>Registra ventas en el modulo de Ventas para generar proyecciones.</div>
              </div>
            </div>
          ) : (
            <>
              {/* KPIs */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 14 }}>
                <Kpi label="Tendencia mensual" valor={formatCLP(Math.round(salesProjection.slope))} color={salesProjection.slope >= 0 ? tc.green : tc.red} tc={tc} sub={salesProjection.slope >= 0 ? 'Crecimiento' : 'Decrecimiento'} icon={salesProjection.slope >= 0 ? TrendingUp : TrendingDown} />
                <Kpi label="Prom. ingresos/mes" valor={formatCLP(salesProjection.avgIngresos)} color={tc.accentText} tc={tc} icon={DollarSign} />
                <Kpi label="Prom. unidades/mes" valor={salesProjection.avgUnidades} color={tc.textPrimary} tc={tc} icon={Package} />
                <Kpi label="Crecimiento m/m" valor={pct(salesProjection.avgGrowth * 100)} color={salesProjection.avgGrowth >= 0 ? tc.green : tc.red} tc={tc} icon={BarChart3} />
              </div>

              {/* Bar chart visualization */}
              <div style={cardStyle}>
                <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary, marginBottom: 12 }}>
                  Ingresos mensuales — real vs. proyectado
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 160, padding: '0 4px' }}>
                  {salesProjection.meses.map((m, i) => {
                    const maxVal = Math.max(...salesProjection.meses.map(x => x.ingresos))
                    const hPct = maxVal > 0 ? (m.ingresos / maxVal) * 100 : 0
                    const isProj = m.tipo === 'proyectado'
                    return (
                      <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                        <div style={{ fontSize: 9, color: tc.textFaint, ...mono, minHeight: 14 }}>
                          {m.ingresos > 0 ? `$${Math.round(m.ingresos / 1000)}k` : ''}
                        </div>
                        <div style={{
                          width: '100%', maxWidth: 42,
                          height: `${Math.max(hPct, 2)}%`,
                          background: isProj
                            ? `repeating-linear-gradient(135deg, ${tc.accentText}33, ${tc.accentText}33 3px, ${tc.accentText}1a 3px, ${tc.accentText}1a 6px)`
                            : tc.green,
                          borderRadius: '4px 4px 0 0',
                          border: isProj ? `1px dashed ${tc.accentText}88` : 'none',
                          transition: 'height 0.3s ease',
                          minHeight: 2,
                        }} />
                        <div style={{ fontSize: 9, color: isProj ? tc.accentText : tc.textMuted, fontWeight: isProj ? 600 : 400 }}>
                          {m.label}
                        </div>
                      </div>
                    )
                  })}
                </div>
                <div style={{ display: 'flex', gap: 16, marginTop: 10, justifyContent: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: tc.textMuted }}>
                    <div style={{ width: 12, height: 8, background: tc.green, borderRadius: 2 }} /> Real
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: tc.textMuted }}>
                    <div style={{ width: 12, height: 8, background: tc.accentText, borderRadius: 2, opacity: 0.5, border: `1px dashed ${tc.accentText}` }} /> Proyectado
                  </div>
                </div>
              </div>

              {/* Projection table */}
              {salesProjection.meses.filter(m => m.tipo === 'proyectado').length > 0 && (
                <div style={cardStyle}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary, marginBottom: 10 }}>
                    Detalle proyeccion proximos meses
                  </div>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th style={thStyle}>Mes</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Ingreso proy.</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Unidades est.</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Var. vs anterior</th>
                      </tr>
                    </thead>
                    <tbody>
                      {salesProjection.meses.filter(m => m.tipo === 'proyectado').map((m, i, arr) => {
                        const prev = i === 0
                          ? salesProjection.meses.filter(x => x.tipo === 'real').slice(-1)[0]
                          : arr[i - 1]
                        const varPct = prev && prev.ingresos > 0
                          ? ((m.ingresos - prev.ingresos) / prev.ingresos * 100)
                          : 0
                        return (
                          <tr key={m.mes} style={{ background: i % 2 === 0 ? 'transparent' : (isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)') }}>
                            <td style={tdStyle}>{MESES_FULL[m.mes]}</td>
                            <td style={{ ...tdStyle, textAlign: 'right', color: tc.green }}>{formatCLP(m.ingresos)}</td>
                            <td style={{ ...tdStyle, textAlign: 'right' }}>{m.unidades}</td>
                            <td style={{ ...tdStyle, textAlign: 'right', color: varPct >= 0 ? tc.green : tc.red }}>
                              {varPct >= 0 ? '+' : ''}{varPct.toFixed(1)}%
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div style={infoBoxStyle}>
                <Info size={12} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                Proyeccion calculada con regresion lineal sobre datos historicos, ponderada con tasa de crecimiento m/m.
                {historicalMonthly.length > 12 && ' Se incluyen datos de anos anteriores para mayor precision.'}
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════ */}
      {/* TAB 1: Proyeccion de Inventario                       */}
      {/* ═══════════════════════════════════════════════════════ */}
      {tab === 1 && (
        <div>
          {productos.length === 0 ? (
            <div style={cardStyle}>
              <div style={{ padding: 30, textAlign: 'center', color: tc.textMuted, fontSize: 12 }}>
                No hay productos registrados.
              </div>
            </div>
          ) : (
            <>
              {/* Summary KPIs */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 14 }}>
                <Kpi label="Productos" valor={productos.length} color={tc.textPrimary} tc={tc} icon={Package} />
                <Kpi label="Criticos" valor={inventoryProjection.filter(p => p.alerta === 'critico' || p.alerta === 'sin_stock').length} color={tc.red} tc={tc} sub="Reponer ahora" icon={AlertCircle} />
                <Kpi label="Advertencia" valor={inventoryProjection.filter(p => p.alerta === 'advertencia').length} color={tc.yellow} tc={tc} sub="Reponer pronto" icon={AlertTriangle} />
                <Kpi label="Costo reorden total" valor={formatCLP(inventoryProjection.filter(p => p.needsReorder).reduce((s, p) => s + p.costoReorden, 0))} color={tc.accentText} tc={tc} sub="Est. 3 meses stock" icon={DollarSign} />
              </div>

              {/* Product cards */}
              {inventoryProjection.map(prod => {
                const al = alertaConfig[prod.alerta]
                const AlertIcon = al.icon
                const stockBarMax = Math.max(prod.stock, prod.reorderPoint * 2, 1)
                return (
                  <div key={prod.id} style={{
                    ...cardStyle,
                    borderColor: prod.alerta === 'critico' ? 'rgba(248,113,113,0.4)' : tc.border,
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary }}>{prod.nombre}</div>
                        {prod.sku && <div style={{ fontSize: 10, color: tc.textFaint, marginTop: 1 }}>{prod.sku}</div>}
                      </div>
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: 4,
                        padding: '3px 10px', borderRadius: 6, fontSize: 10, fontWeight: 600,
                        background: al.bg, border: `1px solid ${al.border}`, color: al.text,
                      }}>
                        <AlertIcon size={11} />
                        {al.label}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 10 }}>
                      <div>
                        <div style={{ fontSize: 9.5, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 3 }}>Stock</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: prod.stock <= (prod.reorderPoint || 5) ? tc.red : tc.textPrimary, ...mono }}>{prod.stock}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 9.5, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 3 }}>Vel. mensual</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: tc.textPrimary, ...mono }}>{prod.velocidadMensual > 0 ? prod.velocidadMensual : '—'}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 9.5, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 3 }}>Dias restantes</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: prod.diasHastaAgotamiento <= 45 ? tc.red : prod.diasHastaAgotamiento <= 90 ? tc.yellow : tc.green, ...mono }}>
                          {prod.velocidadMensual > 0 ? fmtDias(prod.diasHastaAgotamiento) : '—'}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 9.5, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 3 }}>Pto. reorden</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: tc.accentText, ...mono }}>{prod.velocidadMensual > 0 ? prod.reorderPoint : '—'}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 9.5, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 3 }}>Pedir</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: prod.needsReorder ? tc.yellow : tc.textFaint, ...mono }}>
                          {prod.needsReorder ? prod.suggestedQty : '—'}
                        </div>
                      </div>
                    </div>

                    {/* Stock bar vs reorder point */}
                    {prod.velocidadMensual > 0 && (
                      <div style={{ position: 'relative' }}>
                        <MiniBar value={prod.stock} max={stockBarMax} color={prod.stock <= prod.reorderPoint ? tc.red : tc.green} tc={tc} height={16} />
                        {/* Reorder line marker */}
                        <div style={{
                          position: 'absolute', top: 0, bottom: 0,
                          left: `${Math.min(95, (prod.reorderPoint / stockBarMax) * 100)}%`,
                          width: 2, background: tc.yellow,
                        }} />
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 3 }}>
                          <span style={{ fontSize: 9, color: tc.textFaint }}>0</span>
                          <span style={{ fontSize: 9, color: tc.yellow }}>Reorden: {prod.reorderPoint}</span>
                        </div>
                      </div>
                    )}

                    {prod.needsReorder && prod.costoReorden > 0 && (
                      <div style={{ marginTop: 8, padding: '5px 10px', borderRadius: 6, background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.15)', fontSize: 10, color: tc.yellow }}>
                        <Ship size={10} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                        Costo estimado reorden ({prod.suggestedQty} u.): <strong style={mono}>{formatCLP(prod.costoReorden)}</strong>
                      </div>
                    )}
                  </div>
                )
              })}

              <div style={infoBoxStyle}>
                <Info size={12} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                Lead time: 45 dias (importacion China). Punto de reorden = consumo en lead time + 20% stock de seguridad. Cantidad sugerida = 3 meses de stock.
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════ */}
      {/* TAB 2: Proyeccion Flujo de Caja                       */}
      {/* ═══════════════════════════════════════════════════════ */}
      {tab === 2 && (
        <div>
          {cashFlowProjection.length === 0 ? (
            <div style={cardStyle}>
              <div style={{ padding: 30, textAlign: 'center', color: tc.textMuted, fontSize: 12 }}>
                No hay datos suficientes para proyectar flujo de caja.
              </div>
            </div>
          ) : (
            <>
              {/* Summary KPIs */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 14 }}>
                <Kpi label="Ingresos proy." valor={formatCLP(cashFlowProjection.reduce((s, m) => s + m.ingresos, 0))} color={tc.green} tc={tc} sub={`Proximos ${cashFlowProjection.length} meses`} icon={TrendingUp} />
                <Kpi label="Egresos proy." valor={formatCLP(cashFlowProjection.reduce((s, m) => s + m.totalEgresos, 0))} color={tc.red} tc={tc} icon={TrendingDown} />
                <Kpi label="Flujo neto total" valor={formatCLP(cashFlowProjection.reduce((s, m) => s + m.flujoNeto, 0))} color={cashFlowProjection.reduce((s, m) => s + m.flujoNeto, 0) >= 0 ? tc.green : tc.red} tc={tc} icon={DollarSign} />
                <Kpi label="Saldo final est." valor={formatCLP(cashFlowProjection[cashFlowProjection.length - 1]?.saldoAcumulado || 0)} color={tc.accentText} tc={tc} sub="Balance acumulado" icon={Layers} />
              </div>

              {/* Bar chart */}
              <div style={cardStyle}>
                <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary, marginBottom: 12 }}>
                  Flujo de caja mensual proyectado
                </div>
                {/* Dual bar: ingresos vs egresos */}
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 140, padding: '0 4px' }}>
                  {cashFlowProjection.map((m, i) => {
                    const maxVal = Math.max(
                      ...cashFlowProjection.map(x => Math.max(x.ingresos, x.totalEgresos))
                    )
                    const hIng = maxVal > 0 ? (m.ingresos / maxVal) * 100 : 0
                    const hEgr = maxVal > 0 ? (m.totalEgresos / maxVal) * 100 : 0
                    return (
                      <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                        <div style={{ fontSize: 9, color: m.flujoNeto >= 0 ? tc.green : tc.red, ...mono, fontWeight: 600 }}>
                          {m.flujoNeto >= 0 ? '+' : ''}{Math.round(m.flujoNeto / 1000)}k
                        </div>
                        <div style={{ display: 'flex', gap: 2, alignItems: 'flex-end', width: '100%', justifyContent: 'center' }}>
                          <div style={{
                            width: '40%', maxWidth: 22,
                            height: `${Math.max(hIng, 3)}%`,
                            background: tc.green, borderRadius: '3px 3px 0 0', minHeight: 3,
                          }} />
                          <div style={{
                            width: '40%', maxWidth: 22,
                            height: `${Math.max(hEgr, 3)}%`,
                            background: tc.red, borderRadius: '3px 3px 0 0', opacity: 0.7, minHeight: 3,
                          }} />
                        </div>
                        <div style={{ fontSize: 9, color: tc.textMuted }}>{m.mes}</div>
                      </div>
                    )
                  })}
                </div>
                <div style={{ display: 'flex', gap: 16, marginTop: 10, justifyContent: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: tc.textMuted }}>
                    <div style={{ width: 10, height: 8, background: tc.green, borderRadius: 2 }} /> Ingresos
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: tc.textMuted }}>
                    <div style={{ width: 10, height: 8, background: tc.red, borderRadius: 2, opacity: 0.7 }} /> Egresos
                  </div>
                </div>
              </div>

              {/* Running balance line */}
              <div style={cardStyle}>
                <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary, marginBottom: 12 }}>
                  Saldo acumulado proyectado
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 80, padding: '0 4px' }}>
                  {cashFlowProjection.map((m, i) => {
                    const vals = cashFlowProjection.map(x => x.saldoAcumulado)
                    const minVal = Math.min(0, ...vals)
                    const maxVal = Math.max(...vals)
                    const range = maxVal - minVal || 1
                    const hPct = ((m.saldoAcumulado - minVal) / range) * 100
                    return (
                      <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
                        <div style={{ fontSize: 8.5, color: tc.textFaint, ...mono }}>{Math.round(m.saldoAcumulado / 1000)}k</div>
                        <div style={{
                          width: '100%', maxWidth: 42,
                          height: `${Math.max(hPct, 4)}%`,
                          background: m.saldoAcumulado >= 0 ? tc.accentText : tc.red,
                          borderRadius: '4px 4px 0 0', opacity: 0.6, minHeight: 4,
                        }} />
                        <div style={{ fontSize: 9, color: tc.textMuted }}>{m.mes}</div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Detail table */}
              <div style={cardStyle}>
                <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary, marginBottom: 10 }}>
                  Detalle mensual
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th style={thStyle}>Mes</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Ingresos</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Import.</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>IVA neto</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>PPM</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Flujo neto</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Saldo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cashFlowProjection.map((m, i) => (
                        <tr key={i} style={{ background: i % 2 === 0 ? 'transparent' : (isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)') }}>
                          <td style={tdStyle}>{m.mes}</td>
                          <td style={{ ...tdStyle, textAlign: 'right', color: tc.green }}>{formatCLP(m.ingresos)}</td>
                          <td style={{ ...tdStyle, textAlign: 'right', color: tc.red }}>{formatCLP(m.egresosImport)}</td>
                          <td style={{ ...tdStyle, textAlign: 'right', color: tc.yellow }}>{formatCLP(m.ivaNeto)}</td>
                          <td style={{ ...tdStyle, textAlign: 'right', color: tc.textMuted }}>{formatCLP(m.ppm)}</td>
                          <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: m.flujoNeto >= 0 ? tc.green : tc.red }}>
                            {formatCLP(m.flujoNeto)}
                          </td>
                          <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: m.saldoAcumulado >= 0 ? tc.accentText : tc.red }}>
                            {formatCLP(m.saldoAcumulado)}
                          </td>
                        </tr>
                      ))}
                      {/* Totals */}
                      <tr style={{ borderTop: `2px solid ${tc.border}` }}>
                        <td style={{ ...tdStyle, fontWeight: 700, color: tc.textPrimary, borderBottom: 'none' }}>Total</td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: tc.green, borderBottom: 'none' }}>
                          {formatCLP(cashFlowProjection.reduce((s, m) => s + m.ingresos, 0))}
                        </td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: tc.red, borderBottom: 'none' }}>
                          {formatCLP(cashFlowProjection.reduce((s, m) => s + m.egresosImport, 0))}
                        </td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: tc.yellow, borderBottom: 'none' }}>
                          {formatCLP(cashFlowProjection.reduce((s, m) => s + m.ivaNeto, 0))}
                        </td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: tc.textMuted, borderBottom: 'none' }}>
                          {formatCLP(cashFlowProjection.reduce((s, m) => s + m.ppm, 0))}
                        </td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: cashFlowProjection.reduce((s, m) => s + m.flujoNeto, 0) >= 0 ? tc.green : tc.red, borderBottom: 'none' }}>
                          {formatCLP(cashFlowProjection.reduce((s, m) => s + m.flujoNeto, 0))}
                        </td>
                        <td style={{ ...tdStyle, textAlign: 'right', borderBottom: 'none' }} />
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {importaciones.filter(i => i.estado !== 'recibido').length > 0 && (
                <div style={{ padding: '8px 12px', borderRadius: 8, background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.2)', fontSize: 11, color: tc.yellow, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 14 }}>
                  <Truck size={13} />
                  {importaciones.filter(i => i.estado !== 'recibido').length} importacion(es) pendiente(s) incluida(s) en la proyeccion de egresos.
                </div>
              )}

              <div style={infoBoxStyle}>
                <Info size={12} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                Los egresos por importacion incluyen costos de reposicion para productos que necesitan reorden, distribuidos en los primeros 2 meses.
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════ */}
      {/* TAB 3: Proyeccion Tributaria Anual                    */}
      {/* ═══════════════════════════════════════════════════════ */}
      {tab === 3 && (
        <div>
          {/* YTD summary */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 14 }}>
            <Kpi label="Ingresos YTD" valor={formatCLP(taxProjection.ventasIngresos)} color={tc.green} tc={tc} sub={`${taxProjection.mesesTranscurridos} meses`} icon={TrendingUp} />
            <Kpi label="RLI YTD" valor={formatCLP(taxProjection.rliYTD)} color={taxProjection.rliYTD >= 0 ? tc.accentText : tc.red} tc={tc} icon={DollarSign} />
            <Kpi label="PPM acumulado" valor={formatCLP(taxProjection.ppmReal)} color={isDark ? '#06b6d4' : '#0891b2'} tc={tc} sub="Credito a favor" icon={CheckCircle2} />
            <Kpi label="Regimen" valor={regime.toUpperCase()} color={tc.textPrimary} tc={tc} sub={regime === '14d8' ? 'Sin IDPC' : `IDPC ${(tasaIDPC(regime, currentYear) * 100).toFixed(1)}%`} icon={Target} />
          </div>

          {/* Scenarios */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 14 }}>
            {taxProjection.escenarios.map((esc) => (
              <div key={esc.nombre} style={{
                background: tc.bgCard, borderRadius: 12, padding: 14,
                border: `1px solid ${esc.nombre === 'Base' ? tc.accentBorder : tc.border}`,
                position: 'relative',
              }}>
                {esc.nombre === 'Base' && (
                  <div style={{
                    position: 'absolute', top: -1, left: '50%', transform: 'translateX(-50%)',
                    padding: '2px 10px', borderRadius: '0 0 6px 6px', fontSize: 9, fontWeight: 700,
                    background: tc.accentBorder, color: '#fff', letterSpacing: 0.5,
                  }}>
                    PROBABLE
                  </div>
                )}

                <div style={{ fontSize: 12, fontWeight: 700, color: esc.color, marginBottom: 10, textAlign: 'center' }}>
                  {esc.nombre === 'Pesimista' ? 'Pesimista (70%)' : esc.nombre === 'Base' ? 'Base (100%)' : 'Optimista (130%)'}
                </div>

                {[
                  { label: 'RLI anual proy.', val: formatCLP(esc.rliAnual), c: tc.textPrimary },
                  { label: 'IDPC', val: formatCLP(esc.idpc), c: esc.idpc > 0 ? tc.red : tc.green },
                  { label: 'Base IGC', val: formatCLP(esc.baseIGC), c: tc.textSecond },
                  { label: 'IGC dueno', val: formatCLP(esc.igc), c: esc.igc > 0 ? tc.red : tc.green },
                  { label: 'PPM total proy.', val: formatCLP(esc.ppmTotal), c: isDark ? '#06b6d4' : '#0891b2' },
                  { label: 'Balance PPM', val: formatCLP(esc.balancePPM), c: esc.hayDevolucion ? tc.green : tc.red },
                ].map(row => (
                  <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>
                    <span style={{ fontSize: 10.5, color: tc.textMuted }}>{row.label}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: row.c, ...mono }}>{row.val}</span>
                  </div>
                ))}

                {/* Verdict */}
                <div style={{
                  marginTop: 10, padding: '6px 10px', borderRadius: 7, textAlign: 'center',
                  fontSize: 11, fontWeight: 600,
                  background: esc.hayDevolucion ? 'rgba(52,211,153,0.1)' : 'rgba(248,113,113,0.1)',
                  border: `1px solid ${esc.hayDevolucion ? 'rgba(52,211,153,0.3)' : 'rgba(248,113,113,0.3)'}`,
                  color: esc.hayDevolucion ? tc.green : tc.red,
                }}>
                  {esc.hayDevolucion
                    ? <><ArrowUpRight size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />Devolucion: {formatCLP(esc.balancePPM)}</>
                    : <><ArrowDownRight size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />A pagar: {formatCLP(Math.abs(esc.balancePPM))}</>
                  }
                </div>
              </div>
            ))}
          </div>

          {/* IGC bracket breakdown */}
          <div style={cardStyle}>
            <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary, marginBottom: 4 }}>
              Tramos IGC — Escenario base
            </div>
            <div style={{ fontSize: 10, color: tc.textFaint, marginBottom: 12 }}>
              UTA = UTM dic x 12 = {formatCLP(utmDic || 0)} x 12 = {formatCLP((utmDic || 0) * 12)} — Base IGC: {formatCLP(taxProjection.escenarios[1]?.baseIGC || 0)} ({(taxProjection.escenarios[1]?.rentaUTA || 0).toFixed(2)} UTA)
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={thStyle}>Tramo (UTA)</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Tasa</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Base en tramo</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Impuesto</th>
                  <th style={thStyle}>Barra</th>
                </tr>
              </thead>
              <tbody>
                {taxProjection.tramosDetalle.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ ...tdStyle, textAlign: 'center', color: tc.textFaint }}>
                      Renta dentro del tramo exento (0 — 13,5 UTA)
                    </td>
                  </tr>
                ) : (
                  taxProjection.tramosDetalle.map((tr, i) => {
                    const maxImp = Math.max(...taxProjection.tramosDetalle.map(x => x.impEnTramo), 1)
                    return (
                      <tr key={i} style={{ background: i % 2 === 0 ? 'transparent' : (isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)') }}>
                        <td style={tdStyle}>
                          {tr.desde} — {tr.hasta === Infinity ? '+' : tr.hasta}
                        </td>
                        <td style={{ ...tdStyle, textAlign: 'right', color: tr.tasa === 0 ? tc.green : tc.textSecond }}>
                          {(tr.tasa * 100).toFixed(1)}%
                        </td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>{formatCLP(tr.baseEnTramo)}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', color: tr.impEnTramo > 0 ? tc.red : tc.green }}>{formatCLP(tr.impEnTramo)}</td>
                        <td style={{ ...tdStyle, width: '20%' }}>
                          <MiniBar value={tr.impEnTramo} max={maxImp} color={tc.red} tc={tc} height={14} />
                        </td>
                      </tr>
                    )
                  })
                )}
                {taxProjection.tramosDetalle.length > 0 && (
                  <tr style={{ borderTop: `2px solid ${tc.border}` }}>
                    <td colSpan={3} style={{ ...tdStyle, fontWeight: 700, color: tc.textPrimary, borderBottom: 'none' }}>Total IGC estimado</td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: tc.red, borderBottom: 'none' }}>
                      {formatCLP(taxProjection.tramosDetalle.reduce((s, tr) => s + tr.impEnTramo, 0))}
                    </td>
                    <td style={{ ...tdStyle, borderBottom: 'none' }} />
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Regime explanation */}
          <div style={cardStyle}>
            <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary, marginBottom: 8 }}>
              Nota sobre el regimen {regime.toUpperCase()}
            </div>
            <div style={{ fontSize: 11, color: tc.textSecond, lineHeight: 1.6 }}>
              {regime === '14d8' && 'Pro-Pyme Transparente: la empresa NO paga IDPC. El 100% de la RLI se atribuye al dueno y tributa directamente en su IGC. Los PPM pagados durante el ano son credito contra el IGC de abril siguiente.'}
              {regime === '14d3' && `Pro-Pyme General: la empresa paga IDPC ${(tasaIDPC('14d3', currentYear) * 100).toFixed(1)}%. El dueno tributa IGC sobre los retiros efectivos, con credito 100% del IDPC pagado. Se estiman retiros al 70% de la RLI.`}
              {regime === '14a' && 'Semi-Integrado: la empresa paga IDPC 27%. El dueno tributa IGC sobre retiros con credito parcial del 65% del IDPC. Se estiman retiros al 50% de la RLI.'}
            </div>
          </div>

          <div style={{ padding: '12px 16px', borderRadius: 10, background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.5)', border: `1px solid ${isDark ? 'rgba(245,158,11,0.2)' : '#fcd34d'}`, display: 'flex', alignItems: 'flex-start', gap: 8 }}>
            <AlertTriangle size={14} color={isDark ? '#fbbf24' : '#b45309'} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: 11, color: isDark ? '#fbbf24' : '#92400e', lineHeight: 1.65 }}>
              <strong>Aviso legal:</strong> Estas proyecciones son estimaciones para planificacion interna, NO constituyen determinacion tributaria oficial.
              Los calculos de IGC usan tramos UTA {currentYear + 1} (UTM dic {currentYear} = {formatCLP(utmDic || 0)}) y supuestos de retiro simplificados
              (70% para 14D3, 50% para 14A). El resultado real puede variar segun interpretaciones del SII, otros ingresos personales y ajustes normativos.
              Consulta con tu contador antes de tomar decisiones tributarias basadas en estas cifras.
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════ */}
      {/* TAB 4: Flujo de Caja Proyectado 30/60/90              */}
      {/* ═══════════════════════════════════════════════════════ */}
      {tab === 4 && (
        <div>
          {!cashFlow306090.hayDatos ? (
            <div style={cardStyle}>
              <div style={{ padding: 30, textAlign: 'center', color: tc.textMuted, fontSize: 12 }}>
                <AlertCircle size={24} color={tc.textFaint} style={{ marginBottom: 10 }} />
                <div>No hay datos suficientes para proyectar flujo de caja.</div>
                <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 4 }}>Registra ventas para generar la proyeccion a 30/60/90 dias.</div>
              </div>
            </div>
          ) : (
            <>
              {/* KPIs */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 14 }}>
                <Kpi label="Caja actual" valor={formatCLP(cashFlow306090.cajaActual)} color={tc.accentText} tc={tc} sub="Estimada YTD" icon={DollarSign} />
                <Kpi label="Saldo 30d" valor={formatCLP(cashFlow306090.rows[0]?.saldo || 0)} color={(cashFlow306090.rows[0]?.saldo || 0) >= 0 ? tc.green : tc.red} tc={tc} icon={Clock} />
                <Kpi label="Saldo 60d" valor={formatCLP(cashFlow306090.rows[1]?.saldo || 0)} color={(cashFlow306090.rows[1]?.saldo || 0) >= 0 ? tc.green : tc.red} tc={tc} icon={Clock} />
                <Kpi label="Saldo 90d" valor={formatCLP(cashFlow306090.rows[2]?.saldo || 0)} color={(cashFlow306090.rows[2]?.saldo || 0) >= 0 ? tc.green : tc.red} tc={tc} icon={Clock} />
              </div>

              {/* AreaChart visualization */}
              <div style={cardStyle}>
                <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary, marginBottom: 12 }}>
                  Proyeccion de saldo — 30 / 60 / 90 dias
                </div>
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={cashFlow306090.chartData} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="saldoGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={tc.accentText} stopOpacity={0.3} />
                        <stop offset="95%" stopColor={tc.accentText} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={tc.borderFaint} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: tc.textMuted }} stroke={tc.borderFaint} />
                    <YAxis tick={{ fontSize: 9, fill: tc.textFaint }} stroke={tc.borderFaint} tickFormatter={v => `$${Math.round(v / 1000)}k`} />
                    <Tooltip
                      contentStyle={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 8, fontSize: 11 }}
                      labelStyle={{ color: tc.textPrimary, fontWeight: 700 }}
                      formatter={(val) => [formatCLP(val), 'Saldo']}
                    />
                    <Area type="monotone" dataKey="saldo" stroke={tc.accentText} fill="url(#saldoGrad)" strokeWidth={2} dot={{ r: 4, fill: tc.accentText }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Detail table */}
              <div style={cardStyle}>
                <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary, marginBottom: 10 }}>
                  Detalle por periodo
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th style={thStyle}>Periodo</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Ing. trend</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Egr. trend</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>IVA est.</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>PPM est.</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Import. pend.</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Flujo neto</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Saldo</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr style={{ background: isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)' }}>
                        <td style={{ ...tdStyle, fontWeight: 600 }}>Hoy</td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>—</td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>—</td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>—</td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>—</td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>—</td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>—</td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: tc.accentText }}>{formatCLP(cashFlow306090.cajaActual)}</td>
                      </tr>
                      {cashFlow306090.rows.map((r, i) => (
                        <tr key={i} style={{ background: (i + 1) % 2 === 0 ? (isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)') : 'transparent' }}>
                          <td style={{ ...tdStyle, fontWeight: 600 }}>{r.label}</td>
                          <td style={{ ...tdStyle, textAlign: 'right', color: tc.green }}>{formatCLP(r.ingresosTrend)}</td>
                          <td style={{ ...tdStyle, textAlign: 'right', color: tc.red }}>{formatCLP(r.egresosTrend)}</td>
                          <td style={{ ...tdStyle, textAlign: 'right', color: tc.yellow }}>{formatCLP(r.ivaEst)}</td>
                          <td style={{ ...tdStyle, textAlign: 'right', color: tc.textMuted }}>{formatCLP(r.ppmEst)}</td>
                          <td style={{ ...tdStyle, textAlign: 'right', color: tc.red }}>{formatCLP(r.importEst)}</td>
                          <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: r.flujoNeto >= 0 ? tc.green : tc.red }}>
                            {formatCLP(r.flujoNeto)}
                          </td>
                          <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: r.saldo >= 0 ? tc.accentText : tc.red }}>
                            {formatCLP(r.saldo)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {cashFlow306090.pendingImportsCLP > 0 && (
                <div style={{ padding: '8px 12px', borderRadius: 8, background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.2)', fontSize: 11, color: tc.yellow, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 14 }}>
                  <Ship size={13} />
                  Importaciones pendientes: {formatCLP(cashFlow306090.pendingImportsCLP)} — distribuidas en los primeros 2 periodos.
                </div>
              )}

              <div style={infoBoxStyle}>
                <Info size={12} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                Modelo: Caja actual + Ingresos trend - Egresos trend - IVA estimado - PPM estimado - Importaciones pendientes.
                Tendencias calculadas con regresion lineal sobre datos historicos.
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════ */}
      {/* TAB 5: Simulador de Regimenes Tributarios             */}
      {/* ═══════════════════════════════════════════════════════ */}
      {tab === 5 && (
        <div>
          {!regimeSimulator.hayDatos ? (
            <div style={cardStyle}>
              <div style={{ padding: 30, textAlign: 'center', color: tc.textMuted, fontSize: 12 }}>
                <AlertCircle size={24} color={tc.textFaint} style={{ marginBottom: 10 }} />
                <div>No hay datos de ventas para simular regimenes.</div>
              </div>
            </div>
          ) : (
            <>
              {/* Summary */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 14 }}>
                <Kpi label="Ventas anuales est." valor={formatCLP(regimeSimulator.ventasTotal)} color={tc.green} tc={tc} icon={TrendingUp} />
                <Kpi label="Egresos anuales est." valor={formatCLP(regimeSimulator.egresosTotal)} color={tc.red} tc={tc} icon={TrendingDown} />
                <Kpi label="RLI estimada" valor={formatCLP(regimeSimulator.rli)} color={tc.accentText} tc={tc} sub="Base imponible" icon={DollarSign} />
              </div>

              {/* Comparison table */}
              <div style={cardStyle}>
                <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary, marginBottom: 4 }}>
                  Simulador de Regimenes Tributarios
                </div>
                <div style={{ fontSize: 10, color: tc.textFaint, marginBottom: 14 }}>
                  Comparacion de carga tributaria total (empresa + dueno) para el ano {currentYear}
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th style={thStyle}>Concepto</th>
                        {regimeSimulator.results.map((r, i) => (
                          <th key={r.regime} style={{ ...thStyle, textAlign: 'right' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                              {r.labelCorto}
                              {i === regimeSimulator.minIdx && (
                                <span style={{
                                  padding: '1px 6px', borderRadius: 4, fontSize: 8, fontWeight: 700,
                                  background: 'rgba(52,211,153,0.15)', border: '1px solid rgba(52,211,153,0.3)',
                                  color: tc.green, textTransform: 'uppercase', letterSpacing: 0.5,
                                }}>Menor</span>
                              )}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { label: 'RLI', key: 'rli', color: tc.textPrimary },
                        { label: 'IDPC (empresa)', key: 'idpc', color: tc.red },
                        { label: 'PPM anual', key: 'ppmAnual', color: isDark ? '#06b6d4' : '#0891b2' },
                        { label: 'Base IGC (dueno)', key: 'baseIGC', color: tc.textSecond },
                        { label: 'IGC (dueno)', key: 'igc', color: tc.red },
                        { label: 'Credito IDPC', key: 'creditoIDPC', color: tc.green },
                        { label: 'Carga total', key: 'totalCarga', color: tc.textPrimary, bold: true },
                        { label: 'Imp. neto (- PPM)', key: 'impuestoNeto', color: null, bold: true },
                      ].map((row, rowIdx) => (
                        <tr key={row.key} style={{ background: rowIdx % 2 === 0 ? 'transparent' : (isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)') }}>
                          <td style={{ ...tdStyle, fontWeight: row.bold ? 700 : 400, color: row.bold ? tc.textPrimary : tc.textMuted, fontSize: row.bold ? 11.5 : 10.5, ...(row.key === 'totalCarga' ? { borderTop: `2px solid ${tc.border}` } : {}) }}>
                            {row.label}
                          </td>
                          {regimeSimulator.results.map((r, i) => {
                            const val = r[row.key]
                            const isMin = row.key === 'totalCarga' && i === regimeSimulator.minIdx
                            const cellColor = row.color || (val >= 0 ? tc.red : tc.green)
                            return (
                              <td key={r.regime} style={{
                                ...tdStyle, textAlign: 'right',
                                fontWeight: row.bold ? 700 : 600,
                                color: isMin ? tc.green : (row.key === 'creditoIDPC' ? tc.green : cellColor),
                                fontSize: row.bold ? 12 : 11.5,
                                ...(row.key === 'totalCarga' ? { borderTop: `2px solid ${tc.border}` } : {}),
                              }}>
                                {row.key === 'creditoIDPC' ? `-${formatCLP(val)}` : formatCLP(val)}
                                {isMin && ' *'}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Regime descriptions */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 14 }}>
                {regimeSimulator.results.map((r, i) => (
                  <div key={r.regime} style={{
                    ...cardStyle, marginBottom: 0,
                    borderColor: i === regimeSimulator.minIdx ? 'rgba(52,211,153,0.4)' : tc.border,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: tc.textPrimary }}>{r.label}</div>
                      {i === regimeSimulator.minIdx && (
                        <span style={{
                          padding: '2px 8px', borderRadius: 5, fontSize: 9, fontWeight: 700,
                          background: 'rgba(52,211,153,0.12)', color: tc.green,
                          border: '1px solid rgba(52,211,153,0.3)',
                        }}>
                          <CheckCircle2 size={9} style={{ verticalAlign: 'middle', marginRight: 3 }} />
                          OPTIMO
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 10, color: tc.textMuted, lineHeight: 1.5 }}>
                      {REGIMENES[r.regime]?.desc}
                    </div>
                    <div style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: i === regimeSimulator.minIdx ? tc.green : tc.textPrimary, ...mono }}>
                      Carga: {formatCLP(r.totalCarga)}
                    </div>
                  </div>
                ))}
              </div>

              <div style={infoBoxStyle}>
                <Info size={12} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                Simulacion comparativa basada en datos del ano {currentYear}. Los retiros se estiman como porcentaje de la RLI
                (14D8: 100%, 14D3: 70%, 14A: 80%). Consulta con tu contador para un calculo personalizado.
                UTM dic = {formatCLP(utmDic || 0)}.
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════ */}
      {/* TAB 6: Presupuesto Anual vs Real                      */}
      {/* ═══════════════════════════════════════════════════════ */}
      {tab === 6 && (
        <div>
          {/* Summary KPIs */}
          {(() => {
            const totalTargetIng = budgetData.reduce((s, r) => s + r.ingresosTarget, 0)
            const totalRealIng = budgetData.filter(r => r.hasPassed).reduce((s, r) => s + r.realIng, 0)
            const totalTargetEgr = budgetData.reduce((s, r) => s + r.egresosTarget, 0)
            const totalRealEgr = budgetData.filter(r => r.hasPassed).reduce((s, r) => s + r.realEgr, 0)
            const varIngTotal = totalTargetIng > 0 ? ((totalRealIng - totalTargetIng) / totalTargetIng * 100) : 0
            const varEgrTotal = totalTargetEgr > 0 ? ((totalRealEgr - totalTargetEgr) / totalTargetEgr * 100) : 0
            return (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 14 }}>
                <Kpi label="Meta ingresos anual" valor={formatCLP(totalTargetIng)} color={tc.accentText} tc={tc} icon={Target} />
                <Kpi label="Real ingresos YTD" valor={formatCLP(totalRealIng)} color={varIngTotal >= 0 ? tc.green : tc.red} tc={tc} sub={totalTargetIng > 0 ? `${varIngTotal >= 0 ? '+' : ''}${varIngTotal.toFixed(1)}% vs meta` : 'Sin meta'} icon={TrendingUp} />
                <Kpi label="Meta egresos anual" valor={formatCLP(totalTargetEgr)} color={tc.accentText} tc={tc} icon={Target} />
                <Kpi label="Real egresos YTD" valor={formatCLP(totalRealEgr)} color={varEgrTotal <= 0 ? tc.green : tc.red} tc={tc} sub={totalTargetEgr > 0 ? `${varEgrTotal >= 0 ? '+' : ''}${varEgrTotal.toFixed(1)}% vs meta` : 'Sin meta'} icon={TrendingDown} />
              </div>
            )
          })()}

          {/* Budget table */}
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary }}>Presupuesto vs Real</div>
                <div style={{ fontSize: 10, color: tc.textFaint, marginTop: 2 }}>Edita las metas directamente en la tabla</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: tc.textMuted }}>
                <Edit3 size={11} />
                Editable
              </div>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={thStyle}>Mes</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Meta Ing.</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Real Ing.</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Var %</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Meta Egr.</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Real Egr.</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Var %</th>
                  </tr>
                </thead>
                <tbody>
                  {budgetData.map((r, i) => (
                    <tr key={r.mes} style={{
                      background: i % 2 === 0 ? 'transparent' : (isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)'),
                      opacity: r.hasPassed ? 1 : 0.6,
                    }}>
                      <td style={{ ...tdStyle, fontWeight: 600, color: r.hasPassed ? tc.textPrimary : tc.textFaint }}>
                        {r.label}
                        {r.mes === mesActual && <span style={{ marginLeft: 4, fontSize: 8, color: tc.accentText, fontWeight: 700 }}>HOY</span>}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'right', padding: '4px 6px' }}>
                        <input
                          type="number"
                          value={r.ingresosTarget || ''}
                          onChange={e => handleBudgetChange(r.mes, 'ingresosTarget', e.target.value)}
                          placeholder="0"
                          style={{
                            width: '100%', maxWidth: 100, textAlign: 'right',
                            background: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
                            border: `1px solid ${tc.borderFaint}`, borderRadius: 5,
                            color: tc.textSecond, padding: '4px 6px', fontSize: 11,
                            ...mono, outline: 'none',
                          }}
                        />
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'right', color: r.hasPassed ? tc.green : tc.textFaint }}>
                        {r.hasPassed ? formatCLP(r.realIng) : '—'}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: r.hasPassed && r.ingresosTarget > 0 ? (r.varIng >= 0 ? tc.green : tc.red) : tc.textFaint }}>
                        {r.hasPassed && r.ingresosTarget > 0 ? `${r.varIng >= 0 ? '+' : ''}${r.varIng.toFixed(1)}%` : '—'}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'right', padding: '4px 6px' }}>
                        <input
                          type="number"
                          value={r.egresosTarget || ''}
                          onChange={e => handleBudgetChange(r.mes, 'egresosTarget', e.target.value)}
                          placeholder="0"
                          style={{
                            width: '100%', maxWidth: 100, textAlign: 'right',
                            background: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
                            border: `1px solid ${tc.borderFaint}`, borderRadius: 5,
                            color: tc.textSecond, padding: '4px 6px', fontSize: 11,
                            ...mono, outline: 'none',
                          }}
                        />
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'right', color: r.hasPassed ? tc.red : tc.textFaint }}>
                        {r.hasPassed ? formatCLP(r.realEgr) : '—'}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: r.hasPassed && r.egresosTarget > 0 ? (r.varEgr <= 0 ? tc.green : tc.red) : tc.textFaint }}>
                        {r.hasPassed && r.egresosTarget > 0 ? `${r.varEgr >= 0 ? '+' : ''}${r.varEgr.toFixed(1)}%` : '—'}
                      </td>
                    </tr>
                  ))}
                  {/* Totals row */}
                  <tr style={{ borderTop: `2px solid ${tc.border}` }}>
                    <td style={{ ...tdStyle, fontWeight: 700, color: tc.textPrimary, borderBottom: 'none' }}>Total</td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: tc.accentText, borderBottom: 'none' }}>
                      {formatCLP(budgetData.reduce((s, r) => s + r.ingresosTarget, 0))}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: tc.green, borderBottom: 'none' }}>
                      {formatCLP(budgetData.filter(r => r.hasPassed).reduce((s, r) => s + r.realIng, 0))}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right', borderBottom: 'none' }}>
                      {(() => {
                        const t = budgetData.reduce((s, r) => s + r.ingresosTarget, 0)
                        const a = budgetData.filter(r => r.hasPassed).reduce((s, r) => s + r.realIng, 0)
                        const v = t > 0 ? ((a - t) / t * 100) : 0
                        return <span style={{ fontWeight: 700, color: v >= 0 ? tc.green : tc.red }}>{v >= 0 ? '+' : ''}{v.toFixed(1)}%</span>
                      })()}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: tc.accentText, borderBottom: 'none' }}>
                      {formatCLP(budgetData.reduce((s, r) => s + r.egresosTarget, 0))}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: tc.red, borderBottom: 'none' }}>
                      {formatCLP(budgetData.filter(r => r.hasPassed).reduce((s, r) => s + r.realEgr, 0))}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right', borderBottom: 'none' }}>
                      {(() => {
                        const t = budgetData.reduce((s, r) => s + r.egresosTarget, 0)
                        const a = budgetData.filter(r => r.hasPassed).reduce((s, r) => s + r.realEgr, 0)
                        const v = t > 0 ? ((a - t) / t * 100) : 0
                        return <span style={{ fontWeight: 700, color: v <= 0 ? tc.green : tc.red }}>{v >= 0 ? '+' : ''}{v.toFixed(1)}%</span>
                      })()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div style={infoBoxStyle}>
            <Info size={12} style={{ marginRight: 6, verticalAlign: 'middle' }} />
            Ingresa metas mensuales para ingresos y egresos. Los datos reales provienen de las ventas registradas.
            Verde = variacion favorable, Rojo = variacion desfavorable. Las metas se guardan automaticamente.
          </div>
        </div>
      )}
    </div>
  )
}
