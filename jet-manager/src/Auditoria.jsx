import { useState, useMemo } from 'react'
import {
  ShieldCheck, CheckCircle2, AlertTriangle, XCircle,
  FileText, BarChart3, Database, Download,
  Package, DollarSign, ClipboardList, Activity,
} from 'lucide-react'
import { formatCLP, MESES, MESES_FULL, normalizarRegimen, labelRegimen, tasaPPM, calcGastosOperativos } from './constants.js'
import { DARK } from './theme.js'
import { EVENT_LABELS, SEVERITY_COLORS, SEVERITY } from './services/bitacora.js'
import { runAnnualChecks, getReconciliationSummary } from './utils/reconciliation.js'

// ─── Tab button ──────────────────────────────────────────
function TabBtn({ label, icon: Icon, active, onClick, tc }) {
  return (
    <button onClick={onClick} style={{
      padding: '8px 14px', borderRadius: 8, fontSize: 11.5, fontWeight: 600, cursor: 'pointer',
      display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
      background: active ? tc.accentBg : 'transparent',
      color: active ? tc.accentText : tc.textMuted,
      border: `1px solid ${active ? tc.accentBorder : tc.border}`,
      transition: 'all 0.15s ease',
      fontFamily: "'Plus Jakarta Sans',sans-serif",
    }}>
      {Icon && <Icon size={13} />} {label}
    </button>
  )
}

// ─── Helpers ─────────────────────────────────────────────
const calcEERR = (data) => {
  const ventas = (data.ventas_reg || []).filter(v => v.estado === 'completada')
  const importaciones = (data.importaciones || []).filter(i => i.estado === 'recibido')
  const gastos = data.gastos_manuales || []
  const honorarios = data.honorarios || []
  const ingresos = ventas.reduce((a, v) => a + (v.ingresoNeto || 0), 0)
  const cmv = ventas.reduce((a, v) => a + (v.costo || 0), 0)
  const comisiones = ventas.reduce((a, v) => a + (v.comision || 0), 0)
  const gastosTotal = gastos.reduce((a, g) => a + (g.monto || 0), 0)
  const gastosOpTotal = calcGastosOperativos(data, { soloDeducibles: true })
  const honTotal = honorarios.reduce((a, h) => a + (h.monto || 0), 0)
  const ivaDebito = ventas.reduce((a, v) => a + (v.ivaDebito || 0), 0)
  const ivaCredito = importaciones.reduce((a, i) => a + (i.aduana?.ivaImp || 0), 0)
  const rli = ingresos - cmv - comisiones - gastosTotal - gastosOpTotal - honTotal
  return { ingresos, cmv, comisiones, gastosTotal, gastosOpTotal, honTotal, ivaDebito, ivaCredito, rli }
}

const calcBalance = (data) => {
  const productos = data.productos || []
  const ventas = (data.ventas_reg || []).filter(v => v.estado === 'completada')
  const importaciones = (data.importaciones || []).filter(i => i.estado === 'recibido')
  const valorInv = productos.reduce((a, p) => a + (p.stock || 0) * (p.costoCPP || p.ultimoCostoTotal || 0), 0)
  const ppmPagado = (data.declaracionesF29 || []).filter(d => d.pagada).reduce((a, d) => a + (d.ppm || 0), 0)
  const ingresosCobrados = ventas.reduce((a, v) => a + (v.ingresoNeto || 0), 0)
  const egresosPagados = importaciones.reduce((a, i) => a + (i.totalCLP || 0), 0)
    + (data.gastos_manuales || []).reduce((a, g) => a + (g.monto || 0), 0)
    + (data.gastos_operativos || []).reduce((a, g) => a + (g.monto || 0), 0)
    + (data.honorarios || []).reduce((a, h) => a + (h.monto || 0), 0)
    + (data.retiros_dueno || []).reduce((a, r) => a + (r.monto || 0), 0)
  const ivaPagado = (data.declaracionesF29 || []).filter(d => d.pagada).reduce((a, d) => a + (d.totalAPagar || 0), 0)
  const caja = Math.max(0, ingresosCobrados - egresosPagados - ivaPagado)
  const ivaDebito = ventas.reduce((a, v) => a + (v.ivaDebito || 0), 0)
  const ivaCredito = importaciones.reduce((a, i) => a + (i.aduana?.ivaImp || 0), 0)
  const ivaAPagar = Math.max(0, ivaDebito - ivaCredito - ivaPagado)
  const cuentasPorPagar = (data.importaciones || []).filter(i => i.estado !== 'recibido' && i.estado !== 'cancelado').reduce((a, i) => a + (i.totalCLP || 0), 0)
  const activos = valorInv + ppmPagado + caja
  const pasivos = ivaAPagar + cuentasPorPagar
  const patrimonio = activos - pasivos
  return { activos, pasivos, patrimonio, valorInv, ppmPagado, caja }
}

const estimateBytes = (data) => {
  try { return new Blob([JSON.stringify(data)]).size } catch { return 0 }
}

// ─── Integrity checks ───────────────────────────────────
const runChecks = (data, currentYear) => {
  const checks = []
  const productos = data.productos || []
  const importaciones = data.importaciones || []
  const ventas = data.ventas_reg || []
  const honorarios = data.honorarios || []
  const empresa = data.empresa || {}
  const regime = normalizarRegimen(data.regime)
  const eerr = calcEERR(data)
  const bal = calcBalance(data)
  const ventasMes = data.ventas || []

  // 1. Balance cuadra
  const diff = Math.abs(bal.activos - bal.pasivos - bal.patrimonio)
  checks.push({
    label: 'Balance cuadra (Activos = Pasivos + Patrimonio)',
    status: diff <= 1 ? 'pass' : 'fail',
    detail: `Diferencia: ${formatCLP(diff)}`,
  })

  // 2. IVA — compara contra F29 bloqueados (no solo pagados), mes a mes
  const f29s = data.declaracionesF29 || []
  const f29Bloqueados = f29s.filter(d => d.bloqueado)
  const mesesConActividad = ventasMes
    .map((m, i) => ({ mes: i + 1, tieneActividad: (m.ivaDebito || 0) > 0 || (m.ivaCredito || 0) > 0 }))
    .filter(m => m.tieneActividad)
  const mesesSinF29 = mesesConActividad.filter(m =>
    !f29s.find(d => d.mes === m.mes && d.bloqueado)
  )
  const ivaDeclarado = f29Bloqueados.reduce((a, d) => a + Math.max(0, d.ivaAPagar || 0), 0)
  const ivaEsperadoDecl = f29Bloqueados.reduce((a, d) => {
    const vm = ventasMes[d.mes - 1] || {}
    return a + (vm.ivaDebito || 0) - (vm.ivaCredito || 0)
  }, 0)
  const ivaDiff = Math.abs(ivaEsperadoDecl - ivaDeclarado)

  let ivaStatus, ivaDetail
  if (f29s.length === 0 && (eerr.ivaDebito > 0 || eerr.ivaCredito > 0)) {
    ivaStatus = 'warn'; ivaDetail = 'Hay ventas/compras pero sin declaraciones F29'
  } else if (mesesSinF29.length > 0) {
    ivaStatus = 'warn'
    ivaDetail = `${mesesSinF29.length} mes(es) con actividad sin F29 bloqueado: ${mesesSinF29.map(m => MESES[m.mes - 1]).join(', ')}`
  } else if (f29Bloqueados.length === 0 && eerr.ivaDebito === 0 && eerr.ivaCredito === 0) {
    ivaStatus = 'pass'; ivaDetail = 'Sin actividad IVA'
  } else if (ivaDiff <= 1) {
    ivaStatus = 'pass'; ivaDetail = 'IVA declarado coincide con ventas/compras'
  } else {
    ivaStatus = 'fail'; ivaDetail = `Diferencia: ${formatCLP(ivaDiff)}`
  }
  checks.push({
    label: 'IVA: Débito - Crédito = Lo declarado en F29',
    status: ivaStatus,
    detail: ivaDetail,
  })

  // 3. Stock coherente
  const negStock = productos.filter(p => (p.stock || 0) < 0)
  checks.push({
    label: 'Stock coherente: stock de productos >= 0',
    status: negStock.length === 0 ? 'pass' : 'fail',
    detail: negStock.length === 0 ? 'Todos los productos OK' : `${negStock.length} producto(s) con stock negativo`,
  })

  // 4. CPP calculado
  const impRecibidas = importaciones.filter(i => i.estado === 'recibido')
  const prodConImp = [...new Set(impRecibidas.map(i => i.productoId))]
  const sinCPP = prodConImp.filter(pid => {
    const prod = productos.find(p => p.id === pid)
    return prod && !prod.costoCPP
  })
  checks.push({
    label: 'CPP calculado: productos con importaciones tienen costoCPP',
    status: sinCPP.length === 0 ? 'pass' : 'warn',
    detail: sinCPP.length === 0 ? 'Todos los CPP asignados' : `${sinCPP.length} producto(s) sin CPP`,
  })

  // 5. Sin ventas fantasma
  const prodIds = new Set(productos.map(p => p.id))
  const ventasFantasma = ventas.filter(v => v.productoId && !prodIds.has(v.productoId))
  checks.push({
    label: 'Sin ventas fantasma: ventas referencian productos existentes',
    status: ventasFantasma.length === 0 ? 'pass' : 'fail',
    detail: ventasFantasma.length === 0 ? 'Todas las ventas OK' : `${ventasFantasma.length} venta(s) sin producto`,
  })

  // 6. Sin importaciones huérfanas
  const impHuerfanas = importaciones.filter(i => i.productoId && !prodIds.has(i.productoId))
  checks.push({
    label: 'Sin importaciones huérfanas: importaciones referencian productos existentes',
    status: impHuerfanas.length === 0 ? 'pass' : 'fail',
    detail: impHuerfanas.length === 0 ? 'Todas las importaciones OK' : `${impHuerfanas.length} importación(es) sin producto`,
  })

  // 7. Honorarios con retención
  const sinRetencion = honorarios.filter(h => !h.retencion || h.retencion <= 0)
  checks.push({
    label: 'Honorarios con retención: todas las boletas tienen retención > 0',
    status: honorarios.length === 0 ? 'pass' : sinRetencion.length === 0 ? 'pass' : 'fail',
    detail: honorarios.length === 0 ? 'Sin honorarios registrados' : sinRetencion.length === 0 ? 'Todas con retención' : `${sinRetencion.length} sin retención`,
  })

  // 8. PPM coherente — compara solo meses con F29 bloqueado
  const ppmRate = tasaPPM(regime, 0, currentYear)
  const ppmEsperado = f29Bloqueados.reduce((a, d) => {
    const vm = ventasMes[d.mes - 1] || {}
    return a + Math.round((vm.ingresos || 0) * ppmRate)
  }, 0)
  const ppmDeclarado = f29Bloqueados.reduce((a, d) => a + (d.ppm || 0), 0)
  const ppmDiff = Math.abs(ppmEsperado - ppmDeclarado)
  const mesesConVentasSinF29 = ventasMes
    .map((m, i) => ({ mes: i + 1, tiene: (m.ingresos || 0) > 0 }))
    .filter(m => m.tiene && !f29s.find(d => d.mes === m.mes && d.bloqueado))

  let ppmStatus, ppmDetail
  if (f29Bloqueados.length === 0) {
    ppmStatus = eerr.ingresos === 0 ? 'pass' : 'warn'
    ppmDetail = eerr.ingresos === 0 ? 'Sin ventas ni declaraciones' : 'Sin F29 bloqueados para comparar'
  } else if (mesesConVentasSinF29.length > 0) {
    ppmStatus = 'warn'
    ppmDetail = `PPM parcial: ${mesesConVentasSinF29.length} mes(es) con ventas sin F29. Declarado: ${formatCLP(ppmDeclarado)}`
  } else if (ppmDiff <= 1) {
    ppmStatus = 'pass'
    ppmDetail = `PPM coincide: ${formatCLP(ppmDeclarado)}`
  } else {
    ppmStatus = 'warn'
    ppmDetail = `Esperado: ${formatCLP(ppmEsperado)} / Declarado: ${formatCLP(ppmDeclarado)}`
  }
  checks.push({
    label: 'PPM coherente: PPM acumulado matches ventas x tasa',
    status: ppmStatus,
    detail: ppmDetail,
  })

  // 9. Datos empresa completos
  const camposReq = [empresa.rut, empresa.razonSocial, empresa.giro]
  const faltantes = camposReq.filter(c => !c || !c.trim())
  checks.push({
    label: 'Datos empresa completos: RUT, razón social, giro',
    status: faltantes.length === 0 ? 'pass' : 'warn',
    detail: faltantes.length === 0 ? 'Todos los datos completos' : `${faltantes.length} campo(s) faltante(s)`,
  })

  // 10. Régimen configurado
  checks.push({
    label: 'Régimen configurado',
    status: data.regime ? 'pass' : 'warn',
    detail: data.regime ? labelRegimen(data.regime) : 'No configurado (usando 14D8 por defecto)',
  })

  return checks
}

// ══════════════════════════════════════════════════════════
export default function Auditoria({ data, currentYear, allData, years, onDataChange, t, isDark }) {
  const tc = t || DARK
  const [tab, setTab] = useState(0)
  const [bitacoraFilter, setBitacoraFilter] = useState('all')

  const checks = useMemo(() => runChecks(data, currentYear), [data, currentYear])
  const passed = checks.filter(c => c.status === 'pass').length
  const eerr = useMemo(() => calcEERR(data), [data])
  const bal = useMemo(() => calcBalance(data), [data])

  // Record counts
  const counts = useMemo(() => ({
    ventas: (data.ventas_reg || []).length,
    importaciones: (data.importaciones || []).length,
    productos: (data.productos || []).length,
    gastos: (data.gastos_manuales || []).length,
    gastos_op: (data.gastos_operativos || []).length,
    honorarios: (data.honorarios || []).length,
    activos: (data.activos_fijos || []).length,
    f29: (data.declaracionesF29 || []).length,
  }), [data])

  const totalRecords = Object.values(counts).reduce((a, b) => a + b, 0)
  const dataBytes = useMemo(() => estimateBytes(data), [data])
  const dataKB = (dataBytes / 1024).toFixed(1)

  const changelog = data.changelog || []

  const tabs = [
    { label: 'Verificación de Integridad', icon: ShieldCheck },
    { label: 'Resumen Anual', icon: FileText },
    { label: 'Estadísticas de Datos', icon: Database },
    { label: 'Registro de Cambios', icon: ClipboardList },
  ]

  // KPI card
  const kpi = (label, value, sub, color) => (
    <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '18px 22px', flex: 1 }}>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: color || tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>{value}</div>
      {sub && <div style={{ fontSize: 10.5, color: tc.textMuted, marginTop: 4 }}>{sub}</div>}
    </div>
  )

  // Status icon
  const StatusIcon = ({ status }) => {
    if (status === 'pass') return <CheckCircle2 size={16} color={tc.green} />
    if (status === 'warn') return <AlertTriangle size={16} color={tc.yellow} />
    return <XCircle size={16} color={tc.red} />
  }

  const statusBadge = (status) => {
    const colors = { pass: { bg: 'rgba(52,211,153,0.12)', text: tc.green, label: 'OK' }, warn: { bg: 'rgba(251,191,36,0.12)', text: tc.yellow, label: 'Revisar' }, fail: { bg: 'rgba(248,113,113,0.12)', text: tc.red, label: 'Error' } }
    const c = colors[status] || colors.fail
    return (
      <span style={{ padding: '3px 10px', borderRadius: 6, fontSize: 10.5, fontWeight: 700, background: c.bg, color: c.text }}>{c.label}</span>
    )
  }

  // ─── Export summary ────────────────────────────────────
  const exportResumen = () => {
    const emp = data.empresa || {}
    const regime = normalizarRegimen(data.regime)
    const productos = data.productos || []
    const activos_fijos = data.activos_fijos || []
    const honorarios = data.honorarios || []
    const totalBrutoHon = honorarios.reduce((a, h) => a + (h.monto || 0), 0)
    const totalRetencionHon = honorarios.reduce((a, h) => a + (h.retencion || 0), 0)
    const depAnual = activos_fijos.reduce((a, af) => {
      const vida = af.vidaUtil || 1
      return a + Math.round((af.valor || 0) / vida)
    }, 0)
    const totalAF = activos_fijos.reduce((a, af) => a + (af.valor || 0), 0)
    const ivaPagado = (data.declaracionesF29 || []).filter(d => d.pagada).reduce((a, d) => a + (d.totalAPagar || 0), 0)

    const lines = [
      `═══════════════════════════════════════════`,
      `  RESUMEN ANUAL ${currentYear} — JET MANAGER`,
      `═══════════════════════════════════════════`,
      ``,
      `EMPRESA`,
      `  Razón Social: ${emp.razonSocial || 'No configurado'}`,
      `  RUT: ${emp.rut || 'No configurado'}`,
      `  Giro: ${emp.giro || 'No configurado'}`,
      `  Régimen: ${labelRegimen(regime)}`,
      ``,
      `RESULTADO DEL EJERCICIO`,
      `  Ingresos Netos:   ${formatCLP(eerr.ingresos)}`,
      `  Costo de Ventas:  ${formatCLP(eerr.cmv)}`,
      `  Gastos Operac.:   ${formatCLP(eerr.gastosTotal + eerr.comisiones + eerr.honTotal)}`,
      `  RLI:              ${formatCLP(eerr.rli)}`,
      ``,
      `IVA`,
      `  Débito Fiscal:    ${formatCLP(eerr.ivaDebito)}`,
      `  Crédito Fiscal:   ${formatCLP(eerr.ivaCredito)}`,
      `  Total Pagado:     ${formatCLP(ivaPagado)}`,
      ``,
      `PPM ACUMULADO`,
      `  Total PPM:        ${formatCLP(bal.ppmPagado)}`,
      ``,
      `INVENTARIO`,
      `  Productos:        ${productos.length}`,
      `  Valorización:     ${formatCLP(bal.valorInv)}`,
      ``,
      `ACTIVOS FIJOS`,
      `  Total:            ${formatCLP(totalAF)}`,
      `  Depreciación año: ${formatCLP(depAnual)}`,
      ``,
      `HONORARIOS`,
      `  Total Bruto:      ${formatCLP(totalBrutoHon)}`,
      `  Total Retención:  ${formatCLP(totalRetencionHon)}`,
      ``,
      `INTEGRIDAD: ${passed}/${checks.length} verificaciones aprobadas`,
      ``,
      `Generado por Jet Manager — ${new Date().toLocaleDateString('es-CL')}`,
    ]

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `resumen_anual_${currentYear}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  // ─── Row helper ────────────────────────────────────────
  const infoRow = (label, value, mono = true) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>
      <span style={{ fontSize: 12.5, color: tc.textSecond }}>{label}</span>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: tc.textPrimary, fontFamily: mono ? "'JetBrains Mono',monospace" : "'Plus Jakarta Sans',sans-serif" }}>{value}</span>
    </div>
  )

  return (
    <div style={{ padding: '0 0 40px', fontFamily: "'Plus Jakarta Sans',sans-serif" }}>

      {/* KPIs */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 20, flexWrap: 'wrap' }}>
        {kpi('Integridad', `${passed}/${checks.length}`, `${checks.length - passed === 0 ? 'Todo OK' : `${checks.length - passed} por revisar`}`, passed === checks.length ? tc.green : tc.yellow)}
        {kpi('Registros Totales', totalRecords.toLocaleString('de-DE'), `${Object.keys(counts).length} módulos`)}
        {kpi('Peso Datos', `${dataKB} KB`, `~${(dataBytes).toLocaleString('de-DE')} bytes`)}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
        {tabs.map((tb, i) => (
          <TabBtn key={i} label={tb.label} icon={tb.icon} active={tab === i} onClick={() => setTab(i)} tc={tc} />
        ))}
      </div>

      {/* ═══ TAB 0: Verificación ═══ */}
      {tab === 0 && (
        <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden' }}>
          <div style={{ padding: '16px 22px', borderBottom: `1px solid ${tc.border}`, display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={16} color={tc.accentText} />
            <span style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Verificaciones Automáticas</span>
            <span style={{ marginLeft: 'auto', fontSize: 11, color: tc.textMuted }}>{passed} de {checks.length} aprobadas</span>
          </div>
          {checks.map((c, i) => (
            <div key={i} style={{
              display: 'grid', gridTemplateColumns: '24px 1fr auto',
              gap: 12, alignItems: 'center', padding: '13px 22px',
              borderBottom: i < checks.length - 1 ? `1px solid ${tc.borderFaint}` : 'none',
              background: i % 2 === 0 ? 'transparent' : tc.bgRow,
            }}>
              <StatusIcon status={c.status} />
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: tc.textPrimary }}>{c.label}</div>
                <div style={{ fontSize: 11, color: tc.textMuted, marginTop: 2 }}>{c.detail}</div>
              </div>
              {statusBadge(c.status)}
            </div>
          ))}
        </div>
      )}

      {/* ═══ TAB 1: Resumen Anual ═══ */}
      {tab === 1 && (
        <div>
          {/* Empresa */}
          <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '18px 22px', marginBottom: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, marginBottom: 12 }}>Datos de Empresa</div>
            {infoRow('Razón Social', (data.empresa || {}).razonSocial || '—', false)}
            {infoRow('RUT', (data.empresa || {}).rut || '—', false)}
            {infoRow('Giro', (data.empresa || {}).giro || '—', false)}
            {infoRow('Régimen Tributario', labelRegimen(data.regime), false)}
          </div>

          {/* Totales */}
          <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '18px 22px', marginBottom: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, marginBottom: 12 }}>Resultado del Ejercicio</div>
            {infoRow('Ingresos Netos', formatCLP(eerr.ingresos))}
            {infoRow('Costo de Ventas', formatCLP(eerr.cmv))}
            {infoRow('Gastos Operacionales', formatCLP(eerr.gastosTotal + eerr.comisiones + eerr.honTotal))}
            {infoRow('Renta Líquida Imponible (RLI)', formatCLP(eerr.rli))}
          </div>

          {/* IVA & PPM */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
            <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '18px 22px' }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, marginBottom: 12 }}>IVA</div>
              {infoRow('Débito Fiscal', formatCLP(eerr.ivaDebito))}
              {infoRow('Crédito Fiscal', formatCLP(eerr.ivaCredito))}
              {infoRow('Total Pagado', formatCLP((data.declaracionesF29 || []).filter(d => d.pagada).reduce((a, d) => a + (d.totalAPagar || 0), 0)))}
            </div>
            <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '18px 22px' }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, marginBottom: 12 }}>PPM & Inventario</div>
              {infoRow('PPM Acumulado', formatCLP(bal.ppmPagado))}
              {infoRow('Productos', (data.productos || []).length.toString())}
              {infoRow('Valorización Inventario', formatCLP(bal.valorInv))}
            </div>
          </div>

          {/* Activos Fijos & Honorarios */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
            <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '18px 22px' }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, marginBottom: 12 }}>Activos Fijos</div>
              {infoRow('Total Activos Fijos', formatCLP((data.activos_fijos || []).reduce((a, af) => a + (af.valor || 0), 0)))}
              {infoRow('Depreciación del Año', formatCLP((data.activos_fijos || []).reduce((a, af) => a + Math.round((af.valor || 0) / (af.vidaUtil || 1)), 0)))}
            </div>
            <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '18px 22px' }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, marginBottom: 12 }}>Honorarios</div>
              {infoRow('Total Bruto', formatCLP((data.honorarios || []).reduce((a, h) => a + (h.monto || 0), 0)))}
              {infoRow('Total Retención', formatCLP((data.honorarios || []).reduce((a, h) => a + (h.retencion || 0), 0)))}
            </div>
          </div>

          {/* Export button */}
          <button onClick={exportResumen} style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '11px 22px', borderRadius: 10,
            background: tc.accentBg, border: `1px solid ${tc.accentBorder}`, color: tc.accentText,
            fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: "'Plus Jakarta Sans',sans-serif",
          }}>
            <Download size={14} /> Exportar Resumen (.txt)
          </button>
        </div>
      )}

      {/* ═══ TAB 2: Estadísticas de Datos ═══ */}
      {tab === 2 && (
        <div>
          {/* Records by module */}
          <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '18px 22px', marginBottom: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, marginBottom: 14 }}>Registros por Módulo</div>
            {[
              { key: 'ventas', label: 'Ventas', icon: DollarSign },
              { key: 'importaciones', label: 'Importaciones', icon: Package },
              { key: 'productos', label: 'Productos', icon: Package },
              { key: 'gastos', label: 'Gastos Manuales', icon: ClipboardList },
              { key: 'honorarios', label: 'Honorarios', icon: FileText },
              { key: 'activos', label: 'Activos Fijos', icon: Activity },
              { key: 'f29', label: 'Declaraciones F29', icon: FileText },
            ].map((m, i) => (
              <div key={m.key} style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0',
                borderBottom: i < 6 ? `1px solid ${tc.borderFaint}` : 'none',
              }}>
                <m.icon size={14} color={tc.textMuted} />
                <span style={{ fontSize: 12.5, color: tc.textSecond, flex: 1 }}>{m.label}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>
                  {counts[m.key]}
                </span>
              </div>
            ))}
          </div>

          {/* Bar chart (div-based) */}
          <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '18px 22px', marginBottom: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, marginBottom: 14 }}>Distribución de Registros</div>
            {(() => {
              const modules = [
                { label: 'Ventas', count: counts.ventas, color: '#60a5fa' },
                { label: 'Importac.', count: counts.importaciones, color: '#34d399' },
                { label: 'Productos', count: counts.productos, color: '#fbbf24' },
                { label: 'Gastos Man.', count: counts.gastos, color: '#f87171' },
                { label: 'Gastos Op.', count: counts.gastos_op, color: '#fb923c' },
                { label: 'Honorarios', count: counts.honorarios, color: '#a78bfa' },
                { label: 'Activos F.', count: counts.activos, color: '#f97316' },
                { label: 'F29', count: counts.f29, color: '#06b6d4' },
              ]
              const max = Math.max(1, ...modules.map(m => m.count))
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {modules.map(m => (
                    <div key={m.label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 11, color: tc.textMuted, width: 72, textAlign: 'right', flexShrink: 0 }}>{m.label}</span>
                      <div style={{ flex: 1, height: 18, background: tc.bgRow, borderRadius: 4, overflow: 'hidden', position: 'relative' }}>
                        <div style={{
                          width: `${Math.max(m.count > 0 ? 3 : 0, (m.count / max) * 100)}%`,
                          height: '100%', background: m.color, borderRadius: 4, transition: 'width 0.4s ease',
                        }} />
                      </div>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace", width: 32, textAlign: 'right' }}>
                        {m.count}
                      </span>
                    </div>
                  ))}
                </div>
              )
            })()}
          </div>

          {/* Storage info */}
          <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '18px 22px' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, marginBottom: 12 }}>Almacenamiento</div>
            {infoRow('Peso estimado (año actual)', `${dataKB} KB`)}
            {infoRow('Bytes', dataBytes.toLocaleString('de-DE'))}
            {infoRow('Total registros', totalRecords.toLocaleString('de-DE'))}
            {infoRow('Fecha estimada', new Date().toLocaleDateString('es-CL', { day: '2-digit', month: 'long', year: 'numeric' }), false)}
          </div>
        </div>
      )}

      {/* ═══ TAB 3: Registro de Cambios (Bitácora Mejorada) ═══ */}
      {tab === 3 && (() => {
        const severityFilter = bitacoraFilter || 'all'
        const filtered = changelog.filter(entry => {
          if (severityFilter === 'all') return true
          return (entry.severity || 'info') === severityFilter
        })
        return (
        <div>
          {/* Filtros de severidad */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            {[
              { id: 'all', label: 'Todos', color: tc.accentText },
              { id: 'critical', label: 'Críticos', color: '#ef4444' },
              { id: 'warn', label: 'Advertencias', color: '#f59e0b' },
              { id: 'info', label: 'Info', color: '#3b82f6' },
            ].map(f => (
              <button key={f.id} onClick={() => setBitacoraFilter(f.id)} style={{
                padding: '4px 12px', borderRadius: 6, fontSize: 10.5, fontWeight: 600,
                border: `1px solid ${severityFilter === f.id ? f.color : tc.borderFaint}`,
                background: severityFilter === f.id ? `${f.color}18` : 'transparent',
                color: severityFilter === f.id ? f.color : tc.textFaint, cursor: 'pointer',
              }}>{f.label} ({f.id === 'all' ? changelog.length : changelog.filter(e => (e.severity || 'info') === f.id).length})</button>
            ))}
          </div>

          {/* Reconciliación cruzada */}
          {(() => {
            const checks = runAnnualChecks(data, currentYear)
            const summary = getReconciliationSummary(checks)
            const failures = checks.filter(c => !c.pass)
            return (
              <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '14px 18px', marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <ShieldCheck size={15} color={summary.failures > 0 ? '#ef4444' : summary.warnings > 0 ? '#f59e0b' : '#10b981'} />
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: tc.textPrimary }}>Reconciliación cruzada</span>
                  <span style={{ marginLeft: 'auto', fontSize: 11, color: summary.failures > 0 ? '#ef4444' : '#10b981', fontWeight: 600 }}>
                    {summary.score}% consistente
                  </span>
                </div>
                {failures.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {failures.slice(0, 10).map((f, i) => (
                      <div key={i} style={{ fontSize: 11, color: f.severity === 'fail' ? '#ef4444' : '#f59e0b', display: 'flex', alignItems: 'center', gap: 6 }}>
                        {f.severity === 'fail' ? <XCircle size={12} /> : <AlertTriangle size={12} />}
                        <span>{f.label}: {f.detail}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: 11.5, color: '#10b981' }}>Todos los módulos están consistentes entre sí.</div>
                )}
              </div>
            )
          })()}

          <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden' }}>
            <div style={{ padding: '16px 22px', borderBottom: `1px solid ${tc.border}`, display: 'flex', alignItems: 'center', gap: 10 }}>
              <ClipboardList size={16} color={tc.accentText} />
              <span style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Bitácora de Operaciones</span>
              <span style={{ marginLeft: 'auto', fontSize: 11, color: tc.textMuted }}>{filtered.length} entrada(s)</span>
            </div>
            {filtered.length === 0 ? (
              <div style={{ padding: '32px 22px', textAlign: 'center' }}>
                <Activity size={28} color={tc.textGhost} style={{ marginBottom: 10 }} />
                <div style={{ fontSize: 13, color: tc.textFaint }}>Sin registros de cambios</div>
                <div style={{ fontSize: 11, color: tc.textGhost, marginTop: 4 }}>Las operaciones se registrarán aquí automáticamente.</div>
              </div>
            ) : (
              [...filtered].reverse().slice(0, 100).map((entry, i) => {
                // Compat: soportar formato viejo (action/timestamp/details) y nuevo (type/ts/detail/severity)
                const ts = entry.ts || entry.timestamp
                const label = EVENT_LABELS[entry.type] || entry.action || entry.type || '?'
                const detail = entry.detail || entry.details || ''
                const severity = entry.severity || 'info'
                const sevColor = SEVERITY_COLORS[severity] || tc.textMuted
                const fecha = new Date(ts)
                return (
                  <div key={i} style={{
                    display: 'grid', gridTemplateColumns: '110px 14px 90px 1fr',
                    gap: 8, alignItems: 'center', padding: '10px 22px',
                    borderBottom: i < filtered.length - 1 ? `1px solid ${tc.borderFaint}` : 'none',
                    background: i % 2 === 0 ? 'transparent' : tc.bgRow,
                  }}>
                    <span style={{ fontSize: 11, color: tc.textFaint, fontFamily: "'JetBrains Mono',monospace" }}>
                      {fecha.toLocaleDateString('es-CL', { day: '2-digit', month: 'short' })} {fecha.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: sevColor, display: 'inline-block' }} />
                    <span style={{ padding: '2px 8px', borderRadius: 5, fontSize: 10, fontWeight: 700, background: `${sevColor}18`, color: sevColor, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {label}
                    </span>
                    <span style={{ fontSize: 12, color: tc.textSecond, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{detail}</span>
                  </div>
                )
              })
            )}
          </div>
        </div>
        )
      })()}
    </div>
  )
}
