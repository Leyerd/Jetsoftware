import { useState, useMemo } from 'react'
import {
  Layers, TrendingUp, TrendingDown, DollarSign,
  ChevronDown, BarChart3, Scale, Activity, CheckCircle2,
  ArrowUpRight, ArrowDownRight, Wallet, Package,
  FileText, Info, ChevronRight, Plus, Download,
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, LineChart, Line, ReferenceLine,
} from 'recharts'
import { MESES, MESES_FULL, formatCLP, normalizarRegimen, calcIDPC, tasaIDPC, tasaPPM, labelRegimen, calcCorreccionMonetaria, calcGastosOperativos } from './constants.js'
import { exportEstadoResultados } from './utils/pdfExport.js'
import { DARK } from './theme.js'

// ─── NOTAS LEGALES / CONTABLES ────────────────────────────────────
// Estado de Resultados (EE.RR): diferencia entre ingresos y gastos del período.
// Para Pro-Pyme Transparente: base para calcular renta atribuida al dueño.
//
// Balance General: activos = pasivos + patrimonio (ecuación contable fundamental).
// Para EIRL pequeña: activos circulantes (inventario, cuentas por cobrar, caja) +
// activos fijos (equipos, muebles) = pasivos (deudas, IVA por pagar) + patrimonio.
//
// Flujo de Caja Operacional: ingresos reales cobrados - pagos reales efectuados.
//
// Renta Líquida Imponible (RLI): base para el IGC del dueño en Régimen Transparente.
// RLI = Ingresos - Costos - Gastos deducibles (Art. 29-33 LIR)
//
// PPM acumulado durante el año es abono al IGC que pagará el dueño en abril.

// ─── Helpers ──────────────────────────────────────────────────────
const calcEstadoResultados = (data, currentYear) => {
  const ventas_reg    = (data.ventas_reg    || []).filter(v => v.estado === 'completada')
  const importaciones = (data.importaciones || []).filter(i => i.estado === 'recibido')
  const gastosManuales = data.gastos_manuales || []  // gastos registrados manualmente
  // Honorarios pagados = gasto deducible de RLI (monto bruto, flujo de caja ProPyme)
  const honorarios     = data.honorarios || []
  const gastoHonorarios = honorarios.reduce((a, h) => a + (h.monto || 0), 0)
  const regime        = normalizarRegimen(data.regime)

  // INGRESOS
  const ingresosVentas   = ventas_reg.reduce((a, v) => a + (v.ingresoNeto || 0), 0)
  const ivaDebitoTotal   = ventas_reg.reduce((a, v) => a + (v.ivaDebito   || 0), 0)
  const comisionesTotal  = ventas_reg.reduce((a, v) => a + (v.comision    || 0), 0)

  // COSTOS DE VENTAS (CMV) — incluye costo total de internación por unidad (producto + flete + aduana + otros)
  // El costoUnitario (CPP) ya incorpora flete, aduana y otros costos de importación,
  // por lo que NO se deben sumar como gastos operacionales separados (evita doble conteo).
  const cmv = ventas_reg.reduce((a, v) => a + (v.costo || 0), 0)

  // UTILIDAD BRUTA
  const utilidadBruta = ingresosVentas - cmv

  // Desglose informativo de costos de importación (NO se suman a gastos, ya están en CMV)
  const gastosFlete  = importaciones.reduce((a, i) => a + (i.fleteCLP  || 0), 0)
  const gastosAduana = importaciones.reduce((a, i) => a + (i.aduanaCLP || 0), 0)
  const gastosOtros  = importaciones.reduce((a, i) => a + (i.otrosCLP  || 0), 0)

  // GASTOS OPERACIONALES — manuales (arriendo, sueldos, servicios, etc.)
  const gastosManualesTotal = gastosManuales.reduce((a, g) => a + (g.monto || 0), 0)
  const gastosManualesPorCategoria = gastosManuales.reduce((acc, g) => {
    acc[g.categoria] = (acc[g.categoria] || 0) + (g.monto || 0)
    return acc
  }, {})

  // Gastos operativos Art. 31 LIR (solo deducibles para RLI)
  const gastosOperativosTotal = calcGastosOperativos(data, { soloDeducibles: true })
  const gastosOperativosPorCategoria = (data.gastos_operativos || [])
    .filter(g => g.deducible !== false)
    .reduce((acc, g) => { acc[g.categoria] = (acc[g.categoria] || 0) + (g.monto || 0); return acc }, {})

  // Honorarios = gasto deducible de RLI (monto BRUTO, Art. 31 N°1 LIR)
  const gastosHonorariosTotal = gastoHonorarios

  // Gastos operacionales = comisiones ML + gastos manuales + gastos operativos + honorarios
  // (flete/aduana/otros YA están incluidos en el CMV vía costoUnitario/CPP)
  const gastosOperac = comisionesTotal + gastosManualesTotal + gastosOperativosTotal + gastosHonorariosTotal

  // EBITDA
  const ebitda = utilidadBruta - gastosOperac

  // PPM acumulado
  const ppmRate  = tasaPPM(regime)
  const ppmAnual = Math.round(ingresosVentas * ppmRate)

  // RLI (simplificada) — Art. 29-33 LIR
  const rli = ebitda

  // IDPC solo Régimen General
  const idpc = calcIDPC(regime, rli, currentYear)

  const resultadoEjercicio = rli - idpc

  return {
    ingresosVentas, ivaDebitoTotal, comisionesTotal, cmv,
    utilidadBruta, gastosFlete, gastosAduana, gastosOtros,
    gastosManualesTotal, gastosManualesPorCategoria,
    gastosOperativosTotal, gastosOperativosPorCategoria,
    gastosHonorariosTotal,
    gastosOperac, ebitda, ppmAnual, rli, idpc, resultadoEjercicio,
    margenBruto: ingresosVentas > 0 ? utilidadBruta / ingresosVentas * 100 : 0,
    margenNeto:  ingresosVentas > 0 ? resultadoEjercicio / ingresosVentas * 100 : 0,
  }
}

const calcBalance = (data, eerr) => {
  const productos      = data.productos    || []
  const importaciones  = data.importaciones || []
  const impRecibidas   = importaciones.filter(i => i.estado === 'recibido')
  const impPendientes  = importaciones.filter(i => i.estado !== 'recibido' && i.estado !== 'cancelado')
  const ventas_reg     = data.ventas_reg   || []
  const ventasCompl    = ventas_reg.filter(v => v.estado === 'completada')
  const ventasPend     = ventas_reg.filter(v => v.estado === 'pendiente')
  const gastosManuales = data.gastos_manuales || []
  const honorarios     = data.honorarios || []
  const retirosDueno   = data.retiros_dueno || []

  // ═══ ACTIVOS ═══
  // Inventario valorizado a CPP (Art. 30 LIR)
  const valorInventario = productos.reduce((a, p) => a + (p.stock || 0) * (p.costoCPP || p.ultimoCostoTotal || 0), 0)

  // Cuentas por cobrar (ventas pendientes de cobro)
  const cuentasPorCobrar = ventasPend.reduce((a, v) => a + (v.ingresoNeto || v.total || 0), 0)

  // PPM pagado acumulado (crédito a favor del contribuyente, abono al IGC en abril)
  const ppmPagado = (data.declaracionesF29 || [])
    .filter(d => d.pagada)
    .reduce((a, d) => a + (d.ppm || 0), 0)

  // Caja estimada: ingresos cobrados - egresos pagados
  const ingresosCobrados = ventasCompl.reduce((a, v) => a + (v.ingresoNeto || 0), 0)
  const egresosPagados   = impRecibidas.reduce((a, i) => a + (i.totalCLP || 0), 0)
    + gastosManuales.reduce((a, g) => a + (g.monto || 0), 0)
    + (data.gastos_operativos || []).reduce((a, g) => a + (g.monto || 0), 0)
    + honorarios.reduce((a, h) => a + (h.monto || 0), 0)
    + retirosDueno.reduce((a, r) => a + (r.monto || 0), 0)
  const ivaPagado = (data.declaracionesF29 || []).filter(d => d.pagada).reduce((a, d) => a + (d.totalAPagar || 0), 0)
  const caja = Math.max(0, ingresosCobrados - egresosPagados - ivaPagado)

  const activosTotal = valorInventario + cuentasPorCobrar + ppmPagado + caja

  // ═══ PASIVOS ═══
  // IVA por pagar (débito - crédito no pagado aún)
  const ivaDebitoAcum  = ventasCompl.reduce((a, v) => a + (v.ivaDebito || 0), 0)
  const ivaCreditoAcum = impRecibidas.reduce((a, i) => a + (i.aduana?.ivaImp || 0), 0)
  const ivaAPagar      = Math.max(0, ivaDebitoAcum - ivaCreditoAcum - ivaPagado)

  // Cuentas por pagar (importaciones en tránsito/ordenadas, aún no pagadas completamente)
  const cuentasPorPagar = impPendientes.reduce((a, i) => a + (i.totalCLP || 0), 0)

  const pasivosTotal = ivaAPagar + cuentasPorPagar

  // ═══ PATRIMONIO ═══
  // Capital aportado por el dueño
  const capitalAportado = data.capital_aportado || 0

  // Resultado del ejercicio (de EE.RR.)
  const resultadoEjercicio = eerr?.resultadoEjercicio || 0

  // Retiros del dueño (reducen patrimonio)
  const totalRetiros = retirosDueno.reduce((a, r) => a + (r.monto || 0), 0)

  // Patrimonio = Capital + Resultado del Ejercicio - Retiros
  const patrimonio = activosTotal - pasivosTotal

  return {
    valorInventario, cuentasPorCobrar, ppmPagado, caja, activosTotal,
    ivaAPagar, cuentasPorPagar, pasivosTotal,
    capitalAportado, resultadoEjercicio, totalRetiros, patrimonio,
  }
}

const calcFlujoCaja = (data) => {
  const ventas_reg    = data.ventas_reg    || []
  const importaciones = data.importaciones || []

  // Por mes
  return MESES.map((mes, i) => {
    const mesNum = i + 1
    const ingresos = (ventas_reg).filter(v => v.estado === 'completada' && new Date(v.fecha + 'T12:00:00').getMonth() + 1 === mesNum)
      .reduce((a, v) => a + (v.ingresoNeto || 0), 0)
    const egresos = (importaciones).filter(imp => imp.estado === 'recibido' && new Date(imp.fecha + 'T12:00:00').getMonth() + 1 === mesNum)
      .reduce((a, i) => a + (i.totalCLP || 0), 0)
    const iva = (data.declaracionesF29 || []).find(d => d.mes === mesNum)?.totalAPagar || 0
    const egresosTotal = egresos + iva
    return { mes, mesNum, ingresos, egresos, iva, egresosTotal, neto: ingresos - egresosTotal }
  })
}

// ─── Tarjeta de cifra ─────────────────────────────────────────────
function CifraCard({ label, value, sub, color, icon: Ic, big, t, isDark }) {
  const tc = t || DARK
  return (
    <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 12, padding: '14px 16px', position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: -12, right: -12, width: 56, height: 56, borderRadius: '50%', background: `${color || '#3b82f6'}07` }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
        <span style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9 }}>{label}</span>
        {Ic && <div style={{ width: 24, height: 24, borderRadius: 6, background: `${color || '#3b82f6'}14`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Ic size={12} color={color || '#3b82f6'} />
        </div>}
      </div>
      <div style={{ fontSize: big ? 22 : 18, fontWeight: 800, color: color || tc.textPrimary, fontFamily: "'JetBrains Mono',monospace", letterSpacing: -0.5 }}>
        {typeof value === 'number' ? formatCLP(value) : value}
      </div>
      {sub && <div style={{ fontSize: 10.5, color: tc.textFaint, marginTop: 4 }}>{sub}</div>}
    </div>
  )
}

// ─── Fila de EE.RR. ──────────────────────────────────────────────
function FilaER({ label, value, indent = 0, negativa = false, subtotal = false, total = false, t, isDark }) {
  const tc = t || DARK
  const color = total ? (value >= 0 ? '#34d399' : '#f87171') : subtotal ? tc.textPrimary : negativa ? '#f87171' : tc.textSecond
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: `${total ? 10 : subtotal ? 8 : 7}px ${subtotal || total ? 16 : 14 + indent * 12}px`,
      borderBottom: `1px solid ${tc.borderFaint}`,
      background: total ? (isDark ? 'rgba(16,185,129,0.05)' : 'rgba(209,250,229,0.3)') : subtotal ? (isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)') : 'transparent',
    }}>
      <span style={{ fontSize: subtotal || total ? 13 : 12.5, fontWeight: total ? 800 : subtotal ? 700 : 400, color: subtotal || total ? tc.textPrimary : tc.textFaint }}>
        {indent > 0 && <span style={{ color: tc.textXXGhost }}>{'— '}</span>}
        {label}
      </span>
      <span style={{ fontSize: total ? 16 : subtotal ? 14 : 12.5, fontWeight: total ? 800 : subtotal ? 700 : 500, color, fontFamily: "'JetBrains Mono',monospace" }}>
        {negativa && value > 0 ? `(${formatCLP(value)})` : formatCLP(value)}
      </span>
    </div>
  )
}

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────
// ─── Exportación CSV de reportes ──────────────────────────────────
const downloadCSV = (filename, csv) => {
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}

export default function Contabilidad({ data, currentYear, onDataChange, t, isDark }) {
  const tc = t || DARK
  const [vistaActiva, setVistaActiva]     = useState('eer')
  const [showGastoForm, setShowGastoForm] = useState(false)
  const [showCatDrop, setShowCatDrop]     = useState(false)
  const [showExport, setShowExport]       = useState(false)
  const [gastoForm, setGastoForm]         = useState({ descripcion:'', categoria:'Arriendo', monto:'', fecha: new Date().toISOString().split('T')[0] })
  const regime = normalizarRegimen(data.regime)

  const CATEGORIAS_GASTO = ['Arriendo', 'Servicios básicos', 'Internet/Telefonía', 'Sueldos', 'Contador/Profesional', 'Publicidad', 'Transporte', 'Embalaje', 'Otro']

  const gastos_manuales = data.gastos_manuales || []

  const agregarGasto = () => {
    if (!gastoForm.descripcion.trim() || !gastoForm.monto || parseFloat(gastoForm.monto) <= 0) return
    const nuevo = {
      id: Math.max(0, ...gastos_manuales.map(g => g.id||0)) + 1,
      descripcion: gastoForm.descripcion,
      categoria: gastoForm.categoria,
      monto: parseFloat(gastoForm.monto),
      fecha: gastoForm.fecha,
    }
    onDataChange({ ...data, gastos_manuales: [...gastos_manuales, nuevo] })
    setGastoForm({ descripcion:'', categoria:'Arriendo', monto:'', fecha: new Date().toISOString().split('T')[0] })
    setShowGastoForm(false)
  }

  const eliminarGasto = (id) => {
    onDataChange({ ...data, gastos_manuales: gastos_manuales.filter(g => g.id !== id) })
  }

  const eer     = useMemo(() => calcEstadoResultados(data, currentYear), [data, currentYear])
  const balance = useMemo(() => calcBalance(data, eer),                   [data, eer])
  const flujo   = useMemo(() => calcFlujoCaja(data),                     [data])
  const chartTT = {
    cursor: { fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)' },
    contentStyle: { background: isDark ? '#0a1525' : '#ffffff', border: `1px solid ${tc.border}`, borderRadius: 8, fontSize: 11 },
    labelStyle: { color: tc.textPrimary, fontWeight: 700 },
    itemStyle:  { color: tc.textSecond },
    formatter: (v, n) => [formatCLP(v), n],
  }
  const s = { card: { background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden', marginBottom: 14 } }

  // Datos del gráfico de EE.RR. por mes
  const eerMesData = MESES.map((mes, i) => {
    const mesNum = i + 1
    const ventasMes  = (data.ventas_reg || []).filter(v => v.estado === 'completada' && new Date(v.fecha + 'T12:00:00').getMonth() + 1 === mesNum)
    const ingresos   = ventasMes.reduce((a, v) => a + (v.ingresoNeto || 0), 0)
    const cmv        = ventasMes.reduce((a, v) => a + (v.costo || 0), 0)
    const utilidad   = ingresos - cmv
    return { mes, ingresos, cmv, utilidad }
  })

  const vistas = [
    { id: 'eer',     label: 'Estado de Resultados', icon: TrendingUp  },
    { id: 'balance', label: 'Balance General',       icon: Scale       },
    { id: 'flujo',   label: 'Flujo de Caja',         icon: Activity    },
    { id: 'gastos',  label: 'Gastos Operacionales',  icon: FileText    },
  ]

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 21, fontWeight: 800, color: tc.textPrimary, letterSpacing: -0.5, marginBottom: 4 }}>
            Contabilidad General
          </h1>
          <p style={{ fontSize: 12.5, color: tc.textFaint }}>
            {currentYear} · {labelRegimen(regime)} · Datos calculados automáticamente
          </p>
        </div>
        <div style={{ position: 'relative' }}>
          <button onClick={() => setShowExport(!showExport)} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 10, border: `1px solid ${tc.border}`, background: tc.bgCard, color: tc.accentText, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            <Download size={13} /> Exportar <ChevronDown size={10} />
          </button>
          {showExport && (<>
            <div onClick={() => setShowExport(false)} style={{ position: 'fixed', inset: 0, zIndex: 90 }} />
            <div style={{ position: 'absolute', top: 42, right: 0, background: tc.bgPanel, border: `1px solid ${tc.border}`, borderRadius: 12, overflow: 'hidden', width: 250, zIndex: 100, boxShadow: '0 12px 30px rgba(0,0,0,0.35)' }}>
              {[
                ['Estado de Resultados', () => {
                  const csv = ['Concepto;Monto',
                    `Ingresos por Ventas;${eer.ingresosVentas}`, `(-) Costo de Ventas (CMV);${eer.cmv}`,
                    `= Utilidad Bruta;${eer.utilidadBruta}`, `(-) Comisiones ML;${eer.comisionesTotal}`,
                    `(-) Gastos Manuales;${eer.gastosManualesTotal}`, `(-) Gastos Operativos Art.31;${eer.gastosOperativosTotal}`, `(-) Honorarios;${eer.gastosHonorariosTotal}`,
                    `= EBITDA;${eer.ebitda}`, `(-) IDPC;${eer.idpc}`,
                    `= Resultado del Ejercicio;${eer.resultadoEjercicio}`,
                    `PPM Acumulado;${eer.ppmAnual}`,
                    `Margen Bruto %;${eer.margenBruto.toFixed(1)}`,
                    `Margen Neto %;${eer.margenNeto.toFixed(1)}`
                  ].join('\n')
                  downloadCSV(`eerr-${currentYear}.csv`, csv)
                }],
                ['Balance General', () => {
                  const csv = ['Concepto;Monto',
                    'ACTIVOS;', `Caja;${balance.caja}`, `Inventario;${balance.valorInventario}`,
                    `Cuentas por Cobrar;${balance.cuentasPorCobrar}`, `PPM Pagado;${balance.ppmPagado}`,
                    `Total Activos;${balance.activosTotal}`, '',
                    'PASIVOS;', `IVA por Pagar;${balance.ivaAPagar}`, `Cuentas por Pagar;${balance.cuentasPorPagar}`,
                    `Total Pasivos;${balance.pasivosTotal}`, '',
                    'PATRIMONIO;', `Capital;${balance.capitalAportado}`, `Resultado del Ejercicio;${balance.resultadoEjercicio}`,
                    `Retiros Dueño;${balance.totalRetiros}`, `Total Patrimonio;${balance.patrimonio}`
                  ].join('\n')
                  downloadCSV(`balance-${currentYear}.csv`, csv)
                }],
                ['Flujo de Caja', () => {
                  const totI = flujo.reduce((a, m) => a + m.ingresos, 0)
                  const totE = flujo.reduce((a, m) => a + m.egresos, 0)
                  const totIVA = flujo.reduce((a, m) => a + m.iva, 0)
                  const header = 'Mes;Ingresos;Egresos;IVA;Neto'
                  const rows = flujo.filter(m => m.ingresos || m.egresos).map(m => `${m.mes};${m.ingresos};${m.egresos};${m.iva};${m.neto}`)
                  const csv = [header, ...rows, '', `TOTAL;${totI};${totE};${totIVA};${totI - totE - totIVA}`].join('\n')
                  downloadCSV(`flujo-caja-${currentYear}.csv`, csv)
                }],
                ['Estado de Resultados (PDF)', () => {
                  exportEstadoResultados({ data, currentYear, empresa: data.empresa || {} })
                }],
              ].map(([lbl, fn]) => (
                <div key={lbl} onClick={() => { fn(); setShowExport(false) }}
                  style={{ padding: '10px 15px', fontSize: 12.5, cursor: 'pointer', color: tc.textSecond, display: 'flex', alignItems: 'center', gap: 8 }}
                  onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                  <FileText size={12} color={tc.textFaint} /> {lbl}
                </div>
              ))}
              <div style={{ borderTop: `1px solid ${tc.border}`, padding: '8px 15px', fontSize: 10.5, color: tc.textXGhost }}>
                CSV separado por ; · Compatible con Excel
              </div>
            </div>
          </>)}
        </div>
      </div>

      {/* Aviso simplificado */}
      <div style={{ background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.5)', border: `1px solid ${isDark ? 'rgba(245,158,11,0.15)' : '#fcd34d'}`, borderRadius: 10, padding: '9px 14px', marginBottom: 14, display: 'flex', gap: 9 }}>
        <Info size={13} color={isDark ? '#fbbf24' : '#d97706'} style={{ flexShrink: 0, marginTop: 1 }} />
        <div style={{ fontSize: 11.5, color: isDark ? '#fbbf24' : '#92400e', lineHeight: 1.65 }}>
          Contabilidad <strong>simplificada</strong> calculada desde las ventas e importaciones registradas. Para contabilidad formal completa (con ajustes por depreciación, provisiones, etc.) consulta con tu contador. Los datos aquí sirven como referencia y base para el F22.
        </div>
      </div>

      {/* KPIs principales */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 13, marginBottom: 16 }}>
        <CifraCard label="Ingresos Netos" value={eer.ingresosVentas} color="#3b82f6" icon={ArrowUpRight} t={tc} isDark={isDark} sub="Ventas menos comisiones ML" />
        <CifraCard label="CMV (costo mercadería)" value={eer.cmv} color="#6366f1" icon={Package} t={tc} isDark={isDark} sub="Costo de lo vendido" />
        <CifraCard label="Utilidad Bruta" value={eer.utilidadBruta} color={eer.utilidadBruta >= 0 ? '#10b981' : '#ef4444'} icon={TrendingUp} t={tc} isDark={isDark} sub={`Margen: ${eer.margenBruto.toFixed(1)}%`} />
        <CifraCard label={regime === '14d8' ? 'Renta Atribuida (RLI)' : 'Resultado Ejercicio'} value={eer.resultadoEjercicio} color={eer.resultadoEjercicio >= 0 ? '#34d399' : '#f87171'} icon={Wallet} t={tc} isDark={isDark} big sub={regime === '14d8' ? 'Base IGC del dueño' : `IDPC ${(tasaIDPC(regime,currentYear)*100).toFixed(1)}%: ${formatCLP(eer.idpc)}`} />
      </div>

      {/* Tabs de vista */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        {vistas.map(({ id, label, icon: Ic }) => (
          <button key={id} onClick={() => setVistaActiva(id)} style={{
            display: 'flex', alignItems: 'center', gap: 7, padding: '8px 16px', borderRadius: 9,
            border: `1px solid ${vistaActiva === id ? tc.accentBorder : tc.border}`,
            background: vistaActiva === id ? tc.accentBg : tc.bgCard,
            color: vistaActiva === id ? tc.accentText : tc.textMuted,
            fontSize: 12.5, fontWeight: vistaActiva === id ? 700 : 400, cursor: 'pointer', transition: 'all .15s' }}>
            <Ic size={13} /> {label}
          </button>
        ))}
      </div>

      {/* ══ ESTADO DE RESULTADOS ══ */}
      {vistaActiva === 'eer' && (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: 14 }}>

            {/* Tabla EE.RR. */}
            <div style={s.card}>
              <div style={{ padding: '14px 16px', borderBottom: `1px solid ${tc.borderFaint}` }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Estado de Resultados</div>
                <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Período completo {currentYear}</div>
              </div>
              <FilaER label="INGRESOS OPERACIONALES" value={eer.ingresosVentas} subtotal t={tc} isDark={isDark} />
              <FilaER label="Ventas netas (inc. comisiones)" value={eer.ingresosVentas + eer.comisionesTotal} indent={1} t={tc} isDark={isDark} />
              <FilaER label="Menos: Comisiones plataformas" value={eer.comisionesTotal} indent={1} negativa t={tc} isDark={isDark} />
              <FilaER label="COSTO MERCADERÍA VENDIDA" value={eer.cmv} subtotal negativa t={tc} isDark={isDark} />
              <FilaER label="Costo unitario × unidades vendidas" value={eer.cmv} indent={1} negativa t={tc} isDark={isDark} />
              <FilaER label="UTILIDAD BRUTA" value={eer.utilidadBruta} subtotal t={tc} isDark={isDark} />
              {eer.gastosOperac > 0 && <>
                <FilaER label="GASTOS OPERACIONALES" value={eer.gastosOperac} subtotal negativa t={tc} isDark={isDark} />
                {eer.comisionesTotal > 0 && <FilaER label="Comisiones MercadoLibre" value={eer.comisionesTotal} indent={1} negativa t={tc} isDark={isDark} />}
                {Object.entries(eer.gastosManualesPorCategoria).map(([cat, monto]) => (
                  <FilaER key={`man-${cat}`} label={`${cat} (manual)`} value={monto} indent={1} negativa t={tc} isDark={isDark} />
                ))}
                {Object.entries(eer.gastosOperativosPorCategoria).map(([cat, monto]) => (
                  <FilaER key={`op-${cat}`} label={`${cat} (Art. 31)`} value={monto} indent={1} negativa t={tc} isDark={isDark} />
                ))}
                {eer.gastosHonorariosTotal > 0 && (
                  <FilaER label="Honorarios pagados (Art. 31 N°1)" value={eer.gastosHonorariosTotal} indent={1} negativa t={tc} isDark={isDark} />
                )}
              </>}
              {(eer.gastosFlete > 0 || eer.gastosAduana > 0 || eer.gastosOtros > 0) && (
                <div style={{ fontSize: 10, color: tc.textGhost, padding: '2px 0 4px 16px', fontStyle: 'italic' }}>
                  Costos importacion (flete {formatCLP(eer.gastosFlete)}, aduana {formatCLP(eer.gastosAduana)}, otros {formatCLP(eer.gastosOtros)}) incluidos en CMV via CPP
                </div>
              )}
              <FilaER label="EBITDA" value={eer.ebitda} subtotal t={tc} isDark={isDark} />
              {regime === '14d3' && eer.idpc > 0 && (
                <FilaER label={`Impuesto 1ª Categoría (IDPC ${(tasaIDPC(regime,currentYear)*100).toFixed(1)}%)`} value={eer.idpc} indent={1} negativa t={tc} isDark={isDark} />
              )}
              <FilaER label={regime === '14d8' ? 'RENTA LÍQUIDA IMPONIBLE (RLI)' : 'RESULTADO DEL EJERCICIO'} value={eer.resultadoEjercicio} total t={tc} isDark={isDark} />

              {regime === '14d8' && (
                <div style={{ padding: '10px 16px', background: isDark ? 'rgba(37,99,235,0.05)' : 'rgba(219,234,254,0.3)', borderTop: `1px solid ${tc.borderFaint}` }}>
                  <div style={{ fontSize: 11, color: isDark ? '#93c5fd' : '#1d4ed8', lineHeight: 1.6 }}>
                    📋 <strong>Régimen Transparente:</strong> Esta RLI ({formatCLP(eer.rli)}) se atribuye al dueño y
                    es la base del IGC personal a pagar en abril {currentYear + 1}.
                    PPM acumulado del año ({formatCLP(eer.ppmAnual)}) se abona a ese IGC.
                  </div>
                </div>
              )}
            </div>

            {/* Gráfico barras por mes */}
            <div style={s.card}>
              <div style={{ padding: '14px 16px 12px', borderBottom: `1px solid ${tc.borderFaint}` }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Ingresos vs CMV por mes</div>
                <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 6, display: 'flex', gap: 14 }}>
                  {[['#3b82f6', 'Ingresos netos'], ['#6366f1', 'CMV'], ['#10b981', 'Utilidad']].map(([c, l]) => (
                    <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11 }}>
                      <div style={{ width: 8, height: 8, borderRadius: 2, background: c }} />{l}
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ padding: '16px' }}>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={eerMesData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#0d1c30' : '#e9eef5'} vertical={false} />
                    <XAxis dataKey="mes" tick={{ fill: tc.textGhost, fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: tc.textGhost, fontSize: 9 }} axisLine={false} tickLine={false}
                      tickFormatter={v => v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1000 ? `$${(v / 1000).toFixed(0)}K` : `$${v}`} />
                    <Tooltip {...chartTT} />
                    <Bar dataKey="ingresos" name="Ingresos" fill="#3b82f6" radius={[3, 3, 0, 0]} maxBarSize={30} />
                    <Bar dataKey="cmv"      name="CMV"      fill="#6366f1" radius={[3, 3, 0, 0]} maxBarSize={30} />
                    <Bar dataKey="utilidad" name="Utilidad" fill="#10b981" radius={[3, 3, 0, 0]} maxBarSize={30} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Indicadores de gestión */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 13 }}>
            {[
              { label: 'Margen bruto', value: `${eer.margenBruto.toFixed(1)}%`, sub: 'Utilidad / Ingresos', color: eer.margenBruto >= 40 ? '#34d399' : eer.margenBruto >= 20 ? '#fbbf24' : '#f87171' },
              { label: 'Margen neto',  value: `${eer.margenNeto.toFixed(1)}%`,  sub: 'Resultado / Ingresos', color: eer.margenNeto  >= 25 ? '#34d399' : eer.margenNeto  >= 10 ? '#fbbf24' : '#f87171' },
              { label: 'PPM acumulado (abono IGC)', value: formatCLP(eer.ppmAnual), sub: `${(tasaPPM(regime)*100 < 0.15 ? '0,125' : tasaPPM(regime)*100 < 0.22 ? '0,2' : tasaPPM(regime)*100 < 0.28 ? '0,25' : tasaPPM(regime)*100 < 0.6 ? '0,5' : '1,5') }% s/ ingresos`, color: '#f59e0b' },
            ].map((k, i) => (
              <div key={i} style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 12, padding: '14px 16px' }}>
                <div style={{ fontSize: 10, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }}>{k.label}</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: k.color, fontFamily: "'JetBrains Mono',monospace", marginBottom: 4 }}>{k.value}</div>
                <div style={{ fontSize: 11, color: tc.textFaint }}>{k.sub}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ══ BALANCE GENERAL ══ */}
      {vistaActiva === 'balance' && (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>

            {/* ACTIVOS */}
            <div style={s.card}>
              <div style={{ padding: '14px 16px', borderBottom: `1px solid ${tc.borderFaint}`, display: 'flex', gap: 8, alignItems: 'center' }}>
                <ArrowUpRight size={16} color="#3b82f6" />
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Activos</div>
                  <div style={{ fontSize: 11, color: tc.textFaint }}>Lo que posee la empresa</div>
                </div>
              </div>
              <FilaER label="ACTIVOS CIRCULANTES" value={balance.activosTotal} subtotal t={tc} isDark={isDark} />
              <FilaER label="Inventario (valorizado a CPP)"  value={balance.valorInventario} indent={1} t={tc} isDark={isDark} />
              <FilaER label="Caja / Disponible estimado"     value={balance.caja}            indent={1} t={tc} isDark={isDark} />
              {balance.cuentasPorCobrar > 0 && <FilaER label="Cuentas por cobrar (ventas pend.)" value={balance.cuentasPorCobrar} indent={1} t={tc} isDark={isDark} />}
              {balance.ppmPagado > 0 && <FilaER label="PPM pagado (crédito a favor)" value={balance.ppmPagado} indent={1} t={tc} isDark={isDark} />}
              <FilaER label="TOTAL ACTIVOS" value={balance.activosTotal} total t={tc} isDark={isDark} />
            </div>

            {/* PASIVOS + PATRIMONIO */}
            <div style={s.card}>
              <div style={{ padding: '14px 16px', borderBottom: `1px solid ${tc.borderFaint}`, display: 'flex', gap: 8, alignItems: 'center' }}>
                <ArrowDownRight size={16} color="#6366f1" />
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Pasivos y Patrimonio</div>
                  <div style={{ fontSize: 11, color: tc.textFaint }}>Lo que debe y el capital propio</div>
                </div>
              </div>
              <FilaER label="PASIVOS CIRCULANTES" value={balance.pasivosTotal} subtotal t={tc} isDark={isDark} />
              <FilaER label="IVA por pagar"  value={balance.ivaAPagar}   indent={1} t={tc} isDark={isDark} />
              {balance.cuentasPorPagar > 0 && <FilaER label="Cuentas por pagar (importaciones pend.)" value={balance.cuentasPorPagar} indent={1} t={tc} isDark={isDark} />}
              <FilaER label="TOTAL PASIVOS"   value={balance.pasivosTotal} subtotal t={tc} isDark={isDark} />
              <FilaER label="PATRIMONIO NETO" value={balance.patrimonio}   subtotal t={tc} isDark={isDark} />
              {balance.capitalAportado > 0 && <FilaER label="Capital aportado" value={balance.capitalAportado} indent={1} t={tc} isDark={isDark} />}
              <FilaER label="Resultado del ejercicio" value={balance.resultadoEjercicio} indent={1} t={tc} isDark={isDark} />
              {balance.totalRetiros > 0 && <FilaER label="Retiros del dueño" value={balance.totalRetiros} indent={1} negativa t={tc} isDark={isDark} />}
              <FilaER label="TOTAL PASIVOS + PATRIMONIO" value={balance.pasivosTotal + balance.patrimonio} total t={tc} isDark={isDark} />
            </div>
          </div>

          {/* Corrección monetaria simplificada (14D3) */}
          {regime === '14d3' && (data.ipc_variacion || 0) > 0 && (() => {
            const cm = calcCorreccionMonetaria(balance.capitalAportado, data.ipc_variacion || 0)
            return (
              <div style={{ background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.4)', border: `1px solid ${isDark ? 'rgba(245,158,11,0.15)' : '#fcd34d'}`, borderRadius: 12, padding: '14px 18px', marginBottom: 14, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <Info size={14} color={isDark ? '#fbbf24' : '#d97706'} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: isDark ? '#fbbf24' : '#92400e', marginBottom: 6 }}>
                    Corrección Monetaria Simplificada (Art. 14D N°3)
                  </div>
                  <div style={{ fontSize: 11.5, color: isDark ? '#fbbf24' : '#92400e', opacity: 0.85, lineHeight: 1.6 }}>
                    Capital propio al inicio: <strong style={{ fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(cm.capitalInicio)}</strong> ×
                    IPC {(cm.ipcVariacion * 100).toFixed(1)}% = Reajuste <strong style={{ fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(cm.reajuste)}</strong>.
                    Capital reajustado: <strong style={{ fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(cm.capitalReajustado)}</strong>.
                    El reajuste se incorpora como cargo/abono a la RLI en la determinación del F22.
                  </div>
                </div>
              </div>
            )
          })()}

          {/* Verificación */}
          <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 12, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <CheckCircle2 size={20} color="#10b981" />
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, marginBottom: 2 }}>Ecuación contable verificada</div>
              <div style={{ fontSize: 12, color: tc.textFaint }}>
                Activos ({formatCLP(balance.activosTotal)}) = Pasivos ({formatCLP(balance.pasivosTotal)}) + Patrimonio ({formatCLP(balance.patrimonio)})
              </div>
            </div>
            <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
              <div style={{ fontSize: 10, color: tc.textFaint, marginBottom: 2 }}>DIFERENCIA</div>
              <div style={{ fontSize: 16, fontWeight: 800, fontFamily: "'JetBrains Mono',monospace", color: '#34d399' }}>
                {formatCLP(balance.activosTotal - (balance.pasivosTotal + balance.patrimonio))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ FLUJO DE CAJA ══ */}
      {vistaActiva === 'flujo' && (
        <div>
          {/* Gráfico */}
          <div style={{ ...s.card, padding: '18px' }}>
            <div style={{ display: 'flex', gap: 14, marginBottom: 16, alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Flujo de Caja Operacional {currentYear}</div>
                <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Ingresos cobrados vs Pagos efectuados por mes</div>
              </div>
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 14 }}>
                {[['#3b82f6', 'Ingresos'], ['#6366f1', 'Egresos'], ['#10b981', 'Neto']].map(([c, l]) => (
                  <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: tc.textFaint }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: c }} />{l}
                  </div>
                ))}
              </div>
            </div>
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={flujo} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#0d1c30' : '#e9eef5'} vertical={false} />
                <XAxis dataKey="mes" tick={{ fill: tc.textGhost, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: tc.textGhost, fontSize: 9 }} axisLine={false} tickLine={false}
                  tickFormatter={v => v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1000 ? `$${(v / 1000).toFixed(0)}K` : `$${v}`} />
                <Tooltip {...chartTT} />
                <ReferenceLine y={0} stroke={isDark ? '#162135' : '#e2e8f0'} strokeDasharray="4 4" />
                <Line type="monotone" dataKey="ingresos"     name="Ingresos"    stroke="#3b82f6" strokeWidth={2} dot={{ r: 3, fill: '#3b82f6' }} />
                <Line type="monotone" dataKey="egresosTotal" name="Egresos"     stroke="#6366f1" strokeWidth={2} dot={{ r: 3, fill: '#6366f1' }} />
                <Line type="monotone" dataKey="neto"         name="Neto"        stroke="#10b981" strokeWidth={2.5} dot={{ r: 4, fill: '#10b981' }} strokeDasharray="5 3" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Tabla flujo mes a mes */}
          <div style={s.card}>
            <div style={{ padding: '14px 16px', borderBottom: `1px solid ${tc.borderFaint}` }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Detalle mensual</div>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                    {['Mes', 'Ingresos', 'Import./Compras', 'IVA/PPM pagado', 'Total egresos', 'Flujo neto', 'Acumulado'].map(h => (
                      <th key={h} style={{ padding: '9px 14px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, textAlign: h === 'Mes' ? 'left' : 'right', background: isDark ? '#06101e' : '#f8fafc' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {flujo.reduce((acc, m, i) => {
                    const acum = (acc[i - 1]?.acum || 0) + m.neto
                    acc.push({ ...m, acum })
                    return acc
                  }, []).filter(m => m.ingresos > 0 || m.egresosTotal > 0).map(m => (
                    <tr key={m.mesNum}
                      style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}`, transition: 'background .12s' }}
                      onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      <td style={{ padding: '10px 14px', fontSize: 12.5, fontWeight: 600, color: tc.textPrimary }}>{m.mes}</td>
                      {[
                        [m.ingresos, '#34d399'],
                        [m.egresos, '#6366f1'],
                        [m.iva, '#f59e0b'],
                        [m.egresosTotal, '#f87171'],
                      ].map(([val, color], i) => (
                        <td key={i} style={{ padding: '10px 14px', textAlign: 'right', fontSize: 12, fontFamily: "'JetBrains Mono',monospace", color: val > 0 ? color : tc.textGhost }}>
                          {val > 0 ? formatCLP(val) : '—'}
                        </td>
                      ))}
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontSize: 13, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace", color: m.neto >= 0 ? '#34d399' : '#f87171' }}>
                        {formatCLP(m.neto)}
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontSize: 12.5, fontFamily: "'JetBrains Mono',monospace", color: m.acum >= 0 ? '#60a5fa' : '#f87171' }}>
                        {formatCLP(m.acum)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ══ GASTOS OPERACIONALES ══ */}
      {vistaActiva === 'gastos' && (
        <div>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: tc.textPrimary }}>Gastos Operacionales {currentYear}</div>
              <div style={{ fontSize: 11.5, color: tc.textFaint, marginTop: 2 }}>
                Arriendo, servicios, sueldos, honorarios, etc. — se descuentan del Estado de Resultados
              </div>
            </div>
            <button onClick={() => setShowGastoForm(!showGastoForm)} style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 10,
              background: 'linear-gradient(135deg,#1d4ed8,#0891b2)', border: 'none',
              color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
              onMouseEnter={e => e.currentTarget.style.opacity='0.88'}
              onMouseLeave={e => e.currentTarget.style.opacity='1'}>
              + Agregar gasto
            </button>
          </div>

          {/* Formulario rápido */}
          {showGastoForm && (
            <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: 20, marginBottom: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr 1fr auto', gap: 12, alignItems: 'end' }}>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Descripción *</div>
                  <input value={gastoForm.descripcion} onChange={e => setGastoForm(f => ({ ...f, descripcion: e.target.value }))}
                    placeholder="Ej: Arriendo bodega enero"
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: `1px solid ${tc.borderInput}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 13, outline: 'none', fontFamily: "'Plus Jakarta Sans',sans-serif" }}
                    onFocus={e => e.target.style.borderColor = '#3b82f6'} onBlur={e => e.target.style.borderColor = tc.borderInput} />
                </div>
                <div style={{ position: 'relative' }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Categoría</div>
                  <button onClick={() => setShowCatDrop(!showCatDrop)} style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: `1px solid ${tc.borderInput}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 13, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: "'Plus Jakarta Sans',sans-serif" }}>
                    <span>{gastoForm.categoria}</span><ChevronDown size={13} color={tc.textMuted} />
                  </button>
                  {showCatDrop && (
                    <div style={{ position: 'absolute', top: 42, left: 0, right: 0, background: tc.bgPanel, border: `1px solid ${tc.border}`, borderRadius: 10, zIndex: 20, boxShadow: '0 12px 30px rgba(0,0,0,0.3)', maxHeight: 200, overflowY: 'auto' }}>
                      {CATEGORIAS_GASTO.map(c => (
                        <div key={c} onClick={() => { setGastoForm(f => ({ ...f, categoria: c })); setShowCatDrop(false) }}
                          style={{ padding: '8px 13px', fontSize: 12.5, color: gastoForm.categoria === c ? tc.accentText : tc.textMuted, cursor: 'pointer', background: gastoForm.categoria === c ? tc.accentBg : 'transparent' }}>
                          {c}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Monto (CLP) *</div>
                  <input type="number" value={gastoForm.monto} onChange={e => setGastoForm(f => ({ ...f, monto: e.target.value }))}
                    placeholder="Ej: 150000"
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: `1px solid ${tc.borderInput}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 13, outline: 'none', fontFamily: "'JetBrains Mono',monospace" }}
                    onFocus={e => e.target.style.borderColor = '#3b82f6'} onBlur={e => e.target.style.borderColor = tc.borderInput} />
                </div>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Fecha</div>
                  <input type="date" value={gastoForm.fecha} onChange={e => setGastoForm(f => ({ ...f, fecha: e.target.value }))}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: `1px solid ${tc.borderInput}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 13, outline: 'none', fontFamily: "'JetBrains Mono',monospace" }}
                    onFocus={e => e.target.style.borderColor = '#3b82f6'} onBlur={e => e.target.style.borderColor = tc.borderInput} />
                </div>
                <button onClick={agregarGasto} style={{ padding: '9px 18px', borderRadius: 9, background: 'linear-gradient(135deg,#059669,#0891b2)', border: 'none', color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                  Guardar
                </button>
              </div>
            </div>
          )}

          {/* Estado vacío */}
          {gastos_manuales.length === 0 && !showGastoForm && (
            <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '40px 24px', textAlign: 'center' }}>
              <FileText size={36} color={isDark ? '#162135' : '#e2e8f0'} style={{ marginBottom: 12 }} />
              <div style={{ fontSize: 14, color: tc.textFaint, fontWeight: 600, marginBottom: 6 }}>Sin gastos operacionales registrados</div>
              <div style={{ fontSize: 12, color: tc.textGhost }}>Agrega arriendo, servicios, sueldos u otros gastos deducibles del impuesto</div>
            </div>
          )}

          {/* Lista de gastos */}
          {gastos_manuales.length > 0 && (
            <div>
              {/* KPIs */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 14 }}>
                <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 12, padding: '14px 16px' }}>
                  <div style={{ fontSize: 10, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }}>Total gastos operac.</div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>
                    {formatCLP(gastos_manuales.reduce((a, g) => a + (g.monto || 0), 0))}
                  </div>
                  <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 4 }}>{gastos_manuales.length} registro(s)</div>
                </div>
                <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 12, padding: '14px 16px' }}>
                  <div style={{ fontSize: 10, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }}>Impacto en RLI/IGC</div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: '#34d399', fontFamily: "'JetBrains Mono',monospace" }}>
                    -{formatCLP(gastos_manuales.reduce((a, g) => a + (g.monto || 0), 0))}
                  </div>
                  <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 4 }}>Reduce la base imponible</div>
                </div>
                <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 12, padding: '14px 16px' }}>
                  <div style={{ fontSize: 10, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }}>Categorías distintas</div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: tc.textPrimary }}>
                    {[...new Set(gastos_manuales.map(g => g.categoria))].length}
                  </div>
                  <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 4 }}>tipos de gasto</div>
                </div>
              </div>

              {/* Tabla */}
              <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden' }}>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                        {['Fecha', 'Descripción', 'Categoría', 'Monto', ''].map(h => (
                          <th key={h} style={{ padding: '10px 14px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, textAlign: 'left', background: isDark ? '#06101e' : '#f8fafc' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[...gastos_manuales].sort((a, b) => new Date(b.fecha) - new Date(a.fecha)).map(g => (
                        <tr key={g.id}
                          style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}`, transition: 'background .12s' }}
                          onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                          <td style={{ padding: '10px 14px', fontSize: 12, color: tc.textFaint, fontFamily: "'JetBrains Mono',monospace" }}>{g.fecha}</td>
                          <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 500, color: tc.textPrimary }}>{g.descripcion}</td>
                          <td style={{ padding: '10px 14px' }}>
                            <span style={{ fontSize: 11.5, color: tc.textMuted, background: isDark ? '#0d1c30' : '#f1f5f9', padding: '2px 9px', borderRadius: 5 }}>{g.categoria}</span>
                          </td>
                          <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 700, color: '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>
                            ({formatCLP(g.monto)})
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <button onClick={() => eliminarGasto(g.id)}
                              style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 6, color: '#f87171', fontSize: 11, fontWeight: 600, cursor: 'pointer', padding: '3px 10px' }}>
                              Eliminar
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div style={{ padding: '12px 16px', borderTop: `1px solid ${tc.borderFaint}`, display: 'flex', justifyContent: 'flex-end' }}>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 10, color: tc.textGhost, marginBottom: 2 }}>TOTAL GASTOS OPERACIONALES ADICIONALES</div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>
                      ({formatCLP(gastos_manuales.reduce((a, g) => a + (g.monto || 0), 0))})
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {showCatDrop && <div onClick={() => setShowCatDrop(false)} style={{ position: 'fixed', inset: 0, zIndex: 10 }} />}
        </div>
      )}

    </div>
  )
}
