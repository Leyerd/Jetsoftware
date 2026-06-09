import { useState, useMemo } from 'react'
import {
  TrendingUp, TrendingDown, Package, Ship, DollarSign,
  BarChart3, Target, ChevronDown, ChevronUp, AlertCircle,
  CheckCircle2, ArrowUpRight, Zap, Info,
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ScatterChart, Scatter, LineChart,
  Line, ReferenceLine, Cell,
} from 'recharts'
import { MESES, formatCLP } from './constants.js'
import { margenBruto as fnMargenBruto, roi as fnRoi, precioMinimoMargen, valorizacionInventario } from './calc/rentabilidad.js'
import { DARK } from './theme.js'

// ─── Helpers ──────────────────────────────────────────────
const pct = (n) => `${Number(n).toFixed(1)}%`
const colorMargen = (m) => m >= 40 ? '#3fb985' : m >= 20 ? '#d9b45e' : '#f87171'
const colorROI    = (r) => r >= 100 ? '#3fb985' : r >= 50 ? '#d9b45e' : '#f87171'

// ─── Sección colapsable ────────────────────────────────────
function Seccion({ titulo, subtitulo, children, defaultOpen = true, t, isDark }) {
  const tc = t || DARK
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden', marginBottom: 14 }}>
      <button onClick={() => setOpen(!open)} style={{ width: '100%', padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
        <div>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>{titulo}</div>
          {subtitulo && <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>{subtitulo}</div>}
        </div>
        {open ? <ChevronUp size={15} color={tc.textFaint} /> : <ChevronDown size={15} color={tc.textFaint} />}
      </button>
      {open && <div style={{ padding: '0 18px 18px' }}>{children}</div>}
    </div>
  )
}

// ─── Simulador de precio ───────────────────────────────────
function SimuladorPrecio({ producto, tc, isDark }) {
  const costoUnit = producto.costoCPP || producto.ultimoCostoTotal || 0
  const [precio, setPrecio]       = useState(producto.precioVenta || 0)
  const [comision, setComision]   = useState(13)

  const total     = precio
  const ivaDebito = Math.round(total * 19 / 119)
  const neto      = total - ivaDebito
  const com       = Math.round(total * (comision / 100))
  const ingNeto   = total - com
  const util      = ingNeto - costoUnit
  const margen    = ingNeto > 0 ? (util / ingNeto * 100) : 0
  const markup    = costoUnit > 0 ? ((precio / costoUnit - 1) * 100) : 0

  // precio mínimo para al menos 20% de margen
  const precioMin20 = precioMinimoMargen(costoUnit, comision, 0.20)

  const inpStyle = {
    padding: '8px 11px', borderRadius: 8, border: `1px solid ${tc.borderInput}`,
    background: tc.bgInput, color: tc.textPrimary, fontSize: 13, outline: 'none',
    fontFamily: "'JetBrains Mono',monospace", width: '100%',
  }

  return (
    <div style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 10, padding: 14, border: `1px solid ${tc.border}` }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary, marginBottom: 10 }}>
        Simulador — {producto.nombre}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 10, color: tc.textFaint, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.7, marginBottom: 4 }}>Precio venta (CLP c/IVA)</div>
          <input type="number" value={precio} onChange={e => setPrecio(parseFloat(e.target.value)||0)} style={inpStyle}
            onFocus={e => e.target.style.borderColor='#e07b39'} onBlur={e => e.target.style.borderColor=tc.borderInput} />
        </div>
        <div>
          <div style={{ fontSize: 10, color: tc.textFaint, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.7, marginBottom: 4 }}>Comisión ML (%)</div>
          <input type="number" value={comision} onChange={e => setComision(parseFloat(e.target.value)||0)} style={inpStyle} min={0} max={50}
            onFocus={e => e.target.style.borderColor='#e07b39'} onBlur={e => e.target.style.borderColor=tc.borderInput} />
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
        {[
          { label: 'Ingreso neto', val: formatCLP(ingNeto), c: '#e07b39' },
          { label: 'Utilidad',     val: formatCLP(util),    c: util >= 0 ? '#3fb985' : '#f87171' },
          { label: 'Margen',       val: pct(margen),        c: colorMargen(margen) },
          { label: 'IVA débito',   val: formatCLP(ivaDebito), c: tc.textMuted },
          { label: 'Comisión',     val: formatCLP(com),     c: tc.textMuted },
          { label: 'Markup',       val: pct(markup),        c: colorMargen(markup) },
        ].map(({ label, val, c }) => (
          <div key={label} style={{ background: tc.bgCard, borderRadius: 7, padding: '8px 10px' }}>
            <div style={{ fontSize: 9.5, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.7, marginBottom: 3 }}>{label}</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: c, fontFamily: "'JetBrains Mono',monospace" }}>{val}</div>
          </div>
        ))}
      </div>
      {costoUnit > 0 && (
        <div style={{ marginTop: 10, padding: '7px 10px', borderRadius: 7, background: isDark ? 'rgba(224,123,57,0.06)' : 'rgba(219,234,254,0.4)', border: `1px solid ${isDark ? 'rgba(224,123,57,0.15)' : '#bfdbfe'}`, fontSize: 11, color: isDark ? '#f3a977' : '#c75f1e' }}>
          💡 Precio mínimo para margen ≥20%: <strong style={{ fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(precioMin20)}</strong>
          {precio < precioMin20 && <span style={{ color: '#f87171' }}> · ⚠️ Precio actual bajo el mínimo</span>}
        </div>
      )}
    </div>
  )
}

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────
export default function Rentabilidad({ data, currentYear, t, isDark }) {
  const tc = t || DARK
  const [vistaActiva, setVistaActiva]   = useState('productos')
  const [simProducto, setSimProducto]   = useState(null)
  const [filtroProd, setFiltroProd]     = useState('')  // filtro texto para ranking y gráfico
  const [filtroSim, setFiltroSim]       = useState('')  // filtro texto para simulador

  const ventas_reg    = useMemo(() => (data.ventas_reg    || []).filter(v => v.estado === 'completada'), [data.ventas_reg])
  const importaciones = useMemo(() => (data.importaciones || []).filter(i => i.estado === 'recibido'),   [data.importaciones])
  const productos     = data.productos || []

  // ── Por Producto ────────────────────────────────────────
  const porProducto = useMemo(() => {
    return productos.map(prod => {
      const ventasProd = ventas_reg.filter(v => v.productoId === prod.id)
      const unidadesVendidas  = ventasProd.reduce((a, v) => a + (v.unidades || 0), 0)
      const ingresosNetos     = ventasProd.reduce((a, v) => a + (v.ingresoNeto || 0), 0)
      const costoTotal        = ventasProd.reduce((a, v) => a + (v.costo || 0), 0)
      const ivaDebitoTotal    = ventasProd.reduce((a, v) => a + (v.ivaDebito || 0), 0)
      const comisionesTotal   = ventasProd.reduce((a, v) => a + (v.comision || 0), 0)
      const utilidadBruta     = ingresosNetos - costoTotal
      const margenBruto       = fnMargenBruto(ingresosNetos, costoTotal)

      // Stock valorizado (CPP — Art. 30 LIR)
      const costoRef    = prod.costoCPP || prod.ultimoCostoTotal || 0
      const stockValor  = valorizacionInventario(prod.stock, costoRef)
      const precioVenta = prod.precioVenta || 0
      const costoUnit   = costoRef
      const margenUnit  = costoUnit > 0 ? ((precioVenta - costoUnit) / precioVenta * 100) : 0

      return {
        ...prod,
        unidadesVendidas,
        ingresosNetos,
        costoTotal,
        ivaDebitoTotal,
        comisionesTotal,
        utilidadBruta,
        margenBruto,
        stockValor,
        margenUnit,
        nVentas: ventasProd.length,
      }
    }).sort((a, b) => b.utilidadBruta - a.utilidadBruta)
  }, [productos, ventas_reg])

  // ── Por Lote (importación) ─────────────────────────────
  const porLote = useMemo(() => {
    return importaciones.map(imp => {
      const prod = productos.find(p => p.id === imp.productoId)
      const ventasLote = ventas_reg.filter(v => v.productoId === imp.productoId)
      const unidadesVendidas = Math.min(imp.unidades, ventasLote.reduce((a, v) => a + (v.unidades||0), 0))
      const ingresosLote = ventasLote.slice(0, unidadesVendidas)
        .reduce((a, v) => a + (v.ingresoNeto || 0), 0)

      // ROI = (ingreso neto - costo total importación) / costo total importación × 100
      const costoLote = imp.totalCLP || 0
      const ingresosEstim = unidadesVendidas * (prod?.precioVenta || 0) *
        (1 - (prod?.precioVenta ? 0.13 : 0)) // estimado si no hay ventas reales
      const ingresoReal = ventasLote.reduce((a, v) => a + (v.ingresoNeto||0), 0)
      const roi = fnRoi(ingresoReal, costoLote)
      const margen = (ingresoReal + costoLote) > 0
        ? (ingresoReal - costoLote) / (ingresoReal + costoLote) * 100 : 0

      return {
        ...imp,
        nombreProducto: prod?.nombre || 'Desconocido',
        unidadesVendidas,
        ingresoReal,
        costoLote,
        utilidad: ingresoReal - costoLote,
        roi,
        margen: ingresoReal > 0 ? ((ingresoReal - costoLote) / ingresoReal * 100) : 0,
      }
    }).sort((a, b) => b.roi - a.roi)
  }, [importaciones, productos, ventas_reg])

  // ── Por Mes ─────────────────────────────────────────────
  const porMes = useMemo(() => {
    return MESES.map((mes, i) => {
      const mesNum = i + 1
      const ventasMes = ventas_reg.filter(v => new Date(v.fecha + 'T12:00:00').getMonth() + 1 === mesNum)
      const ingresos  = ventasMes.reduce((a, v) => a + (v.ingresoNeto || 0), 0)
      const costo     = ventasMes.reduce((a, v) => a + (v.costo || 0), 0)
      const utilidad  = ingresos - costo
      const margen    = ingresos > 0 ? (utilidad / ingresos * 100) : 0
      const nVentas   = ventasMes.length
      return { mes, mesNum, ingresos, costo, utilidad, margen, nVentas }
    }).filter(m => m.nVentas > 0)
  }, [ventas_reg])

  // ── KPIs globales ───────────────────────────────────────
  const kpis = useMemo(() => {
    const totalIngresos  = ventas_reg.reduce((a, v) => a + (v.ingresoNeto || 0), 0)
    const totalCostos    = ventas_reg.reduce((a, v) => a + (v.costo || 0), 0)
    const totalUtilidad  = totalIngresos - totalCostos
    const margenPromedio = totalIngresos > 0 ? (totalUtilidad / totalIngresos * 100) : 0
    const totalUnidades  = ventas_reg.reduce((a, v) => a + (v.unidades || 0), 0)
    const prodMasRent    = porProducto[0]
    const ticketPromedio = ventas_reg.length > 0 ? totalIngresos / ventas_reg.length : 0
    return { totalIngresos, totalCostos, totalUtilidad, margenPromedio, totalUnidades, prodMasRent, ticketPromedio }
  }, [ventas_reg, porProducto])

  const chartTT = {
    cursor: { fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)' },
    contentStyle: { background: isDark ? '#0a1525' : '#ffffff', border: `1px solid ${tc.border}`, borderRadius: 8, fontSize: 11 },
    labelStyle: { color: tc.textPrimary, fontWeight: 700 },
    itemStyle:  { color: tc.textSecond },
    formatter: (v, n) => [typeof v === 'number' && v > 1000 ? formatCLP(v) : `${Number(v).toFixed(1)}%`, n],
  }

  const vistas = [
    { id: 'productos',   label: 'Por Producto',          icon: Package   },
    { id: 'lotes',       label: 'Por Lote / Importación', icon: Ship      },
    { id: 'mensual',     label: 'Evolución Mensual',      icon: BarChart3 },
    { id: 'simulador',   label: 'Simulador de Precios',   icon: Target    },
    { id: 'equilibrio',  label: 'Punto de Equilibrio',    icon: Zap       },
  ]

  const sinDatos = ventas_reg.length === 0

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 21, fontWeight: 800, color: tc.textPrimary, letterSpacing: -0.5, marginBottom: 4 }}>
            Análisis de Rentabilidad
          </h1>
          <p style={{ fontSize: 12.5, color: tc.textFaint }}>
            {currentYear} · {ventas_reg.length} ventas completadas · {importaciones.length} importaciones recibidas
          </p>
        </div>
      </div>

      {sinDatos ? (
        <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '48px 24px', textAlign: 'center' }}>
          <TrendingUp size={40} color={isDark ? '#162135' : '#e2e8f0'} style={{ marginBottom: 14 }} />
          <div style={{ fontSize: 15, fontWeight: 700, color: tc.textFaint, marginBottom: 6 }}>Sin datos de ventas</div>
          <div style={{ fontSize: 12.5, color: tc.textGhost }}>Registra ventas completadas en el módulo Ventas para ver el análisis de rentabilidad</div>
        </div>
      ) : (
        <>
          {/* KPIs globales */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 13, marginBottom: 16 }}>
            {[
              { label: 'Ingresos netos totales', val: formatCLP(kpis.totalIngresos), icon: ArrowUpRight, c: '#e07b39', sub: `${ventas_reg.length} ventas · ${kpis.totalUnidades} uds.` },
              { label: 'Utilidad bruta total',   val: formatCLP(kpis.totalUtilidad), icon: TrendingUp,   c: kpis.totalUtilidad >= 0 ? '#2e9e6b' : '#ef4444', sub: 'Ingresos − costo mercadería' },
              { label: 'Margen promedio',         val: pct(kpis.margenPromedio),      icon: Zap,          c: colorMargen(kpis.margenPromedio), sub: 'Sobre ingresos netos' },
              { label: 'Ticket promedio',         val: formatCLP(kpis.ticketPromedio),icon: DollarSign,   c: '#1f8a9b', sub: 'Ingreso neto por venta' },
            ].map((k, i) => {
              const Ic = k.icon
              return (
                <div key={i} style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '16px 18px', position: 'relative', overflow: 'hidden' }}>
                  <div style={{ position: 'absolute', top: -16, right: -16, width: 64, height: 64, borderRadius: '50%', background: `${k.c}07` }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                    <span style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9 }}>{k.label}</span>
                    <div style={{ width: 26, height: 26, borderRadius: 7, background: `${k.c}14`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Ic size={13} color={k.c} />
                    </div>
                  </div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace", marginBottom: 4 }}>{k.val}</div>
                  <div style={{ fontSize: 10.5, color: tc.textFaint }}>{k.sub}</div>
                </div>
              )
            })}
          </div>

          {/* Tabs */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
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

          {/* ══ POR PRODUCTO ══ */}
          {vistaActiva === 'productos' && (() => {
            const prodFiltrados = porProducto.filter(p =>
              filtroProd === '' ||
              p.nombre.toLowerCase().includes(filtroProd.toLowerCase()) ||
              p.sku.toLowerCase().includes(filtroProd.toLowerCase())
            )
            return (
            <div>
              {/* Barra de filtro sencilla */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <div style={{ position: 'relative', maxWidth: 320 }}>
                  <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: tc.textFaint }}>🔍</span>
                  <input
                    value={filtroProd}
                    onChange={e => setFiltroProd(e.target.value)}
                    placeholder="Filtrar productos por nombre o SKU..."
                    style={{ padding: '7px 11px 7px 30px', borderRadius: 8, border: `1px solid ${filtroProd ? '#e07b39' : tc.borderInput}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 12.5, outline: 'none', width: '100%', fontFamily: "'Inter',sans-serif" }}
                    onFocus={e => e.target.style.borderColor = '#e07b39'}
                    onBlur={e  => e.target.style.borderColor = filtroProd ? '#e07b39' : tc.borderInput}
                  />
                </div>
                {filtroProd && (
                  <button onClick={() => setFiltroProd('')} style={{ padding: '6px 11px', borderRadius: 7, border: `1px solid ${tc.border}`, background: 'transparent', color: tc.textMuted, fontSize: 12, cursor: 'pointer' }}>
                    Limpiar
                  </button>
                )}
                <span style={{ fontSize: 11.5, color: tc.textFaint, marginLeft: 'auto' }}>
                  {prodFiltrados.length} de {porProducto.length} producto(s)
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 14, marginBottom: 14 }}>
                {/* Tabla ranking */}
                <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden' }}>
                  <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Ranking por Utilidad</div>
                    <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Productos ordenados de mayor a menor utilidad generada</div>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                          {['#', 'Producto', 'Uds. vendidas', 'Ingresos netos', 'Utilidad', 'Margen', 'Stock'].map(h => (
                            <th key={h} style={{ padding: '9px 12px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, textAlign: 'left', background: isDark ? '#06101e' : '#f8fafc' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {prodFiltrados.map((p, i) => (
                          <tr key={p.id}
                            style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}`, transition: 'background .12s' }}
                            onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)'}
                            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                            <td style={{ padding: '10px 12px', fontSize: 13, fontWeight: 800, color: i === 0 ? '#d9b45e' : tc.textFaint }}>#{i+1}</td>
                            <td style={{ padding: '10px 12px' }}>
                              <div style={{ fontSize: 12.5, fontWeight: 600, color: tc.textPrimary }}>{p.nombre}</div>
                              <div style={{ fontSize: 10, color: tc.textGhost }}>{p.sku} · {p.nVentas} venta(s)</div>
                            </td>
                            <td style={{ padding: '10px 12px', fontSize: 12.5, color: tc.textMuted, fontFamily: "'JetBrains Mono',monospace" }}>{p.unidadesVendidas}</td>
                            <td style={{ padding: '10px 12px', fontSize: 12.5, color: '#e07b39', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(p.ingresosNetos)}</td>
                            <td style={{ padding: '10px 12px', fontSize: 13, fontWeight: 700, color: p.utilidadBruta >= 0 ? '#3fb985' : '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(p.utilidadBruta)}</td>
                            <td style={{ padding: '10px 12px' }}>
                              <span style={{ fontSize: 12, fontWeight: 700, color: colorMargen(p.margenBruto), fontFamily: "'JetBrains Mono',monospace" }}>{pct(p.margenBruto)}</span>
                            </td>
                            <td style={{ padding: '10px 12px', fontSize: 12, color: p.alerta ? '#f87171' : tc.textMuted, fontFamily: "'JetBrains Mono',monospace" }}>
                              {p.stock} un.{p.alerta && ' ⚠️'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Gráfico utilidad por producto */}
                <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '18px' }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 4 }}>Utilidad por producto</div>
                  <div style={{ fontSize: 11, color: tc.textFaint, marginBottom: 16 }}>Comparativa visual — {prodFiltrados.filter(p=>p.unidadesVendidas>0).length} con ventas</div>
                  {prodFiltrados.filter(p => p.unidadesVendidas > 0).length === 0 ? (
                    <div style={{ padding: '40px 0', textAlign: 'center', fontSize: 12, color: tc.textGhost }}>Sin ventas para los productos filtrados</div>
                  ) : (
                    <ResponsiveContainer width="100%" height={Math.max(120, prodFiltrados.filter(p=>p.unidadesVendidas>0).length * 42)}>
                      <BarChart data={prodFiltrados.filter(p => p.unidadesVendidas > 0)} layout="vertical" margin={{ top: 0, right: 10, left: 10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#0d1c30' : '#e9eef5'} horizontal={false} />
                        <XAxis type="number" tick={{ fill: tc.textGhost, fontSize: 9 }} axisLine={false} tickLine={false}
                          tickFormatter={v => v >= 1e6 ? `$${(v/1e6).toFixed(1)}M` : v >= 1000 ? `$${(v/1000).toFixed(0)}K` : `$${v}`} />
                        <YAxis type="category" dataKey="sku" tick={{ fill: tc.textGhost, fontSize: 10 }} axisLine={false} tickLine={false} width={70} />
                        <Tooltip {...chartTT} formatter={v => [formatCLP(v), 'Utilidad']} />
                        <Bar dataKey="utilidadBruta" name="Utilidad" radius={[0, 4, 4, 0]} maxBarSize={28}>
                          {prodFiltrados.filter(p => p.unidadesVendidas > 0).map((p, i) => (
                            <Cell key={i} fill={colorMargen(p.margenBruto)} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Análisis por producto con semáforo */}
              <Seccion titulo="Análisis de margen por producto" subtitulo="Verde ≥40% · Amarillo 20-40% · Rojo <20%" t={tc} isDark={isDark}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
                  {prodFiltrados.map(p => {
                    const c = colorMargen(p.margenUnit)
                    return (
                      <div key={p.id} style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 10, padding: '12px 14px', border: `1px solid ${tc.border}` }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                          <div>
                            <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary }}>{p.nombre}</div>
                            <div style={{ fontSize: 10, color: tc.textGhost }}>{p.sku}</div>
                          </div>
                          <div style={{ width: 10, height: 10, borderRadius: '50%', background: c, flexShrink: 0, marginTop: 2 }} />
                        </div>
                        {[
                          ['Precio venta', formatCLP(p.precioVenta)],
                          ['Costo CPP', (p.costoCPP || p.ultimoCostoTotal) ? formatCLP(p.costoCPP || p.ultimoCostoTotal) : 'Sin dato'],
                          ['Margen unit.', (p.costoCPP || p.ultimoCostoTotal) ? pct(p.margenUnit) : '—'],
                          ['Uds. vendidas', `${p.unidadesVendidas}`],
                          ['Utilidad total', formatCLP(p.utilidadBruta)],
                        ].map(([k, v]) => (
                          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: `1px solid ${tc.borderFaint}`, fontSize: 11.5 }}>
                            <span style={{ color: tc.textFaint }}>{k}</span>
                            <span style={{ color: tc.textSecond, fontFamily: "'JetBrains Mono',monospace", fontWeight: 500 }}>{v}</span>
                          </div>
                        ))}
                      </div>
                    )
                  })}
                </div>
              </Seccion>
            </div>
            )
          })()}

          {/* ══ POR LOTE ══ */}
          {vistaActiva === 'lotes' && (
            <div>
              <div style={{ background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.5)', border: `1px solid ${isDark ? 'rgba(245,158,11,0.15)' : '#fcd34d'}`, borderRadius: 10, padding: '9px 14px', marginBottom: 14, display: 'flex', gap: 9 }}>
                <Info size={13} color={isDark ? '#d9b45e' : '#b08431'} style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ fontSize: 11.5, color: isDark ? '#d9b45e' : '#92400e', lineHeight: 1.6 }}>
                  El ROI por lote compara <strong>todos los ingresos netos del producto</strong> vs. el costo total de esa importación. Si el producto tiene ventas de varias importaciones, el ingreso se atribuye por producto, no por lote específico.
                </div>
              </div>

              <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden' }}>
                <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>ROI por Lote de Importación</div>
                  <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>ROI = (Ingresos netos − Costo lote) / Costo lote × 100</div>
                </div>
                {porLote.length === 0 ? (
                  <div style={{ padding: 32, textAlign: 'center', fontSize: 12, color: tc.textGhost }}>Sin importaciones recibidas</div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                          {['Producto', 'Proveedor', 'Fecha', 'Unidades', 'Costo lote', 'Ingresos netos', 'Utilidad', 'ROI', 'Margen'].map(h => (
                            <th key={h} style={{ padding: '9px 13px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, textAlign: 'left', background: isDark ? '#06101e' : '#f8fafc', whiteSpace: 'nowrap' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {porLote.map((lote, i) => (
                          <tr key={lote.id}
                            style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}`, transition: 'background .12s' }}
                            onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)'}
                            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                            <td style={{ padding: '10px 13px' }}>
                              <div style={{ fontSize: 12.5, fontWeight: 600, color: tc.textPrimary }}>{lote.nombreProducto}</div>
                              <div style={{ fontSize: 10, color: tc.textGhost }}>{lote.plataforma}</div>
                            </td>
                            <td style={{ padding: '10px 13px', fontSize: 12, color: tc.textFaint }}>{lote.proveedor}</td>
                            <td style={{ padding: '10px 13px', fontSize: 12, color: tc.textFaint, fontFamily: "'JetBrains Mono',monospace" }}>{lote.fecha}</td>
                            <td style={{ padding: '10px 13px', fontSize: 12.5, color: tc.textMuted, fontFamily: "'JetBrains Mono',monospace" }}>{lote.unidades}</td>
                            <td style={{ padding: '10px 13px', fontSize: 12.5, color: '#1f8a9b', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(lote.costoLote)}</td>
                            <td style={{ padding: '10px 13px', fontSize: 12.5, color: '#e07b39', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(lote.ingresoReal)}</td>
                            <td style={{ padding: '10px 13px', fontSize: 13, fontWeight: 700, color: lote.utilidad >= 0 ? '#3fb985' : '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>
                              {formatCLP(lote.utilidad)}
                            </td>
                            <td style={{ padding: '10px 13px' }}>
                              <span style={{ fontSize: 13, fontWeight: 800, color: colorROI(lote.roi), fontFamily: "'JetBrains Mono',monospace" }}>
                                {lote.roi > 0 ? '+' : ''}{lote.roi.toFixed(1)}%
                              </span>
                            </td>
                            <td style={{ padding: '10px 13px' }}>
                              <span style={{ fontSize: 12.5, fontWeight: 700, color: colorMargen(lote.margen), fontFamily: "'JetBrains Mono',monospace" }}>
                                {lote.margen > 0 ? pct(lote.margen) : '—'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ══ EVOLUCIÓN MENSUAL ══ */}
          {vistaActiva === 'mensual' && (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                {/* Ingresos y utilidad por mes */}
                <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: 18 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 4 }}>Ingresos netos y utilidad por mes</div>
                  <div style={{ display: 'flex', gap: 14, marginBottom: 14 }}>
                    {[['#e07b39','Ingresos'], ['#2e9e6b','Utilidad']].map(([c,l]) => (
                      <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: tc.textFaint }}>
                        <div style={{ width: 8, height: 8, borderRadius: 2, background: c }} />{l}
                      </div>
                    ))}
                  </div>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={porMes} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#0d1c30' : '#e9eef5'} vertical={false} />
                      <XAxis dataKey="mes" tick={{ fill: tc.textGhost, fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: tc.textGhost, fontSize: 9 }} axisLine={false} tickLine={false}
                        tickFormatter={v => v >= 1e6 ? `$${(v/1e6).toFixed(1)}M` : v >= 1000 ? `$${(v/1000).toFixed(0)}K` : `$${v}`} />
                      <Tooltip {...chartTT} formatter={v => [formatCLP(v)]} />
                      <Bar dataKey="ingresos" name="Ingresos" fill="#e07b39" radius={[3,3,0,0]} maxBarSize={32} />
                      <Bar dataKey="utilidad"  name="Utilidad"  fill="#2e9e6b" radius={[3,3,0,0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Margen % por mes */}
                <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: 18 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 4 }}>Margen bruto % por mes</div>
                  <div style={{ fontSize: 11, color: tc.textFaint, marginBottom: 14 }}>Línea 40%: objetivo saludable</div>
                  <ResponsiveContainer width="100%" height={220}>
                    <LineChart data={porMes} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#0d1c30' : '#e9eef5'} vertical={false} />
                      <XAxis dataKey="mes" tick={{ fill: tc.textGhost, fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: tc.textGhost, fontSize: 9 }} axisLine={false} tickLine={false}
                        tickFormatter={v => `${v.toFixed(0)}%`} domain={[0, 'auto']} />
                      <Tooltip {...chartTT} formatter={v => [`${Number(v).toFixed(1)}%`, 'Margen']} />
                      <ReferenceLine y={40} stroke="#3fb985" strokeDasharray="5 3" strokeOpacity={0.5} />
                      <ReferenceLine y={20} stroke="#c9a14a" strokeDasharray="5 3" strokeOpacity={0.4} />
                      <Line type="monotone" dataKey="margen" name="Margen" stroke="#1f8a9b" strokeWidth={2.5}
                        dot={({ cx, cy, payload }) => (
                          <circle key={cx} cx={cx} cy={cy} r={4} fill={colorMargen(payload.margen)} stroke="none" />
                        )} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Tabla resumen mensual */}
              <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden', marginTop: 14 }}>
                <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Resumen mensual detallado</div>
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                        {['Mes', 'N° Ventas', 'Ingresos netos', 'Costo mercadería', 'Utilidad bruta', 'Margen'].map(h => (
                          <th key={h} style={{ padding: '9px 14px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, textAlign: 'left', background: isDark ? '#06101e' : '#f8fafc' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {porMes.map(m => (
                        <tr key={m.mesNum}
                          style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}`, transition: 'background .12s' }}
                          onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                          <td style={{ padding: '10px 14px', fontSize: 12.5, fontWeight: 600, color: tc.textPrimary }}>{m.mes}</td>
                          <td style={{ padding: '10px 14px', fontSize: 12, color: tc.textFaint }}>{m.nVentas}</td>
                          <td style={{ padding: '10px 14px', fontSize: 12.5, color: '#e07b39', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(m.ingresos)}</td>
                          <td style={{ padding: '10px 14px', fontSize: 12.5, color: tc.textMuted, fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(m.costo)}</td>
                          <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 700, color: m.utilidad >= 0 ? '#3fb985' : '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(m.utilidad)}</td>
                          <td style={{ padding: '10px 14px' }}>
                            <span style={{ fontSize: 12.5, fontWeight: 700, color: colorMargen(m.margen), fontFamily: "'JetBrains Mono',monospace" }}>{pct(m.margen)}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ══ SIMULADOR DE PRECIOS ══ */}
          {vistaActiva === 'simulador' && (() => {
            const prodsSim = productos.filter(p =>
              p.precioVenta > 0 &&
              (filtroSim === '' ||
               p.nombre.toLowerCase().includes(filtroSim.toLowerCase()) ||
               p.sku.toLowerCase().includes(filtroSim.toLowerCase()))
            )
            return (
            <div>
              <div style={{ background: isDark ? 'rgba(224,123,57,0.05)' : 'rgba(219,234,254,0.4)', border: `1px solid ${isDark ? 'rgba(224,123,57,0.15)' : '#bfdbfe'}`, borderRadius: 10, padding: '10px 14px', marginBottom: 14, display: 'flex', gap: 9 }}>
                <Info size={13} color={tc.accentText} style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ fontSize: 11.5, color: isDark ? '#f3a977' : '#c75f1e', lineHeight: 1.65 }}>
                  Simula el efecto de cambiar el precio de venta. Los cálculos asumen IVA incluido (19/119) y la comisión que ingreses. El costo unitario viene de la última importación registrada para ese producto.
                </div>
              </div>

              {/* Buscador simulador */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <div style={{ position: 'relative', maxWidth: 320 }}>
                  <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: tc.textFaint }}>🔍</span>
                  <input
                    value={filtroSim}
                    onChange={e => setFiltroSim(e.target.value)}
                    placeholder="Buscar producto por nombre o SKU..."
                    style={{ padding: '7px 11px 7px 30px', borderRadius: 8, border: `1px solid ${filtroSim ? '#e07b39' : tc.borderInput}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 12.5, outline: 'none', width: '100%', fontFamily: "'Inter',sans-serif" }}
                    onFocus={e => e.target.style.borderColor = '#e07b39'}
                    onBlur={e  => e.target.style.borderColor = filtroSim ? '#e07b39' : tc.borderInput}
                  />
                </div>
                {filtroSim && (
                  <button onClick={() => setFiltroSim('')} style={{ padding: '6px 11px', borderRadius: 7, border: `1px solid ${tc.border}`, background: 'transparent', color: tc.textMuted, fontSize: 12, cursor: 'pointer' }}>
                    Limpiar
                  </button>
                )}
                <span style={{ fontSize: 11.5, color: tc.textFaint, marginLeft: 'auto' }}>
                  {prodsSim.length} de {productos.filter(p=>p.precioVenta>0).length} producto(s)
                </span>
              </div>

              {prodsSim.length === 0 ? (
                <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '40px 24px', textAlign: 'center', fontSize: 12.5, color: tc.textGhost }}>
                  {productos.filter(p=>p.precioVenta>0).length === 0
                    ? 'Agrega productos con precio de venta en el módulo Inventario para usar el simulador'
                    : `Sin productos que coincidan con "${filtroSim}"`}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 14 }}>
                  {prodsSim.map(prod => (
                    <SimuladorPrecio key={prod.id} producto={prod} tc={tc} isDark={isDark} />
                  ))}
                </div>
              )}
            </div>
            )
          })()}

          {/* ══ PUNTO DE EQUILIBRIO ══ */}
          {vistaActiva === 'equilibrio' && (() => {
            const gastosFijos = (data.gastos_manuales || []).reduce((a, g) => a + (g.monto || 0), 0)
            const gastosImport = (data.importaciones || []).filter(i => i.estado === 'recibido')
              .reduce((a, i) => a + (i.fleteCLP || 0) + (i.aduanaCLP || 0) + (i.otrosCLP || 0), 0)
            const totalGastosFijos = gastosFijos + gastosImport

            // Margen promedio ponderado sobre ingresos netos
            const totalIngresos = ventas_reg.reduce((a, v) => a + (v.ingresoNeto || 0), 0)
            const totalCostos   = ventas_reg.reduce((a, v) => a + (v.costo || 0), 0)
            const margenProm    = totalIngresos > 0 ? ((totalIngresos - totalCostos) / totalIngresos) : 0

            // Punto de equilibrio = Gastos fijos / Margen de contribución
            const pe = margenProm > 0 ? Math.ceil(totalGastosFijos / margenProm) : 0

            // Unidades promedio por venta
            const ticketProm = ventas_reg.length > 0 ? totalIngresos / ventas_reg.length : 0
            const vendasPE   = ticketProm > 0 ? Math.ceil(pe / ticketProm) : 0

            // Por producto: precio mínimo para cubrir su parte de gastos fijos
            const porProdPE = porProducto.filter(p => p.unidadesVendidas > 0).map(p => {
              const participacion = totalIngresos > 0 ? p.ingresosNetos / totalIngresos : 0
              const gastoAsignado = totalGastosFijos * participacion
              const peProducto    = (p.ingresosNetos - p.costoTotal) > 0
                ? Math.ceil(gastoAsignado / ((p.ingresosNetos - p.costoTotal) / p.unidadesVendidas))
                : 0
              const margenUnitCLP = p.unidadesVendidas > 0 ? (p.ingresosNetos - p.costoTotal) / p.unidadesVendidas : 0
              return { ...p, participacion, gastoAsignado, peProducto, margenUnitCLP }
            })

            const cubierto = totalIngresos >= pe
            const pctCubierto = pe > 0 ? Math.min(100, Math.round(totalIngresos / pe * 100)) : 100

            return (
            <div>
              {/* KPIs punto equilibrio */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 13, marginBottom: 16 }}>
                {[
                  { label: 'Gastos fijos del período', val: formatCLP(totalGastosFijos), c: '#1f8a9b', sub: 'Arriendo, sueldos, flete, aduana', icon: TrendingDown },
                  { label: 'Punto de equilibrio', val: formatCLP(pe), c: cubierto ? '#2e9e6b' : '#c9a14a', sub: `≈ ${vendasPE} venta(s) promedio`, icon: Target },
                  { label: 'Ingresos actuales', val: formatCLP(totalIngresos), c: cubierto ? '#3fb985' : '#f87171', sub: cubierto ? '✅ Sobre el punto de equilibrio' : '⚠️ Bajo el punto de equilibrio', icon: TrendingUp },
                ].map((k, i) => {
                  const Ic = k.icon
                  return (
                    <div key={i} style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '16px 18px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                        <span style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9 }}>{k.label}</span>
                        <div style={{ width: 26, height: 26, borderRadius: 7, background: `${k.c}14`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <Ic size={13} color={k.c} />
                        </div>
                      </div>
                      <div style={{ fontSize: 20, fontWeight: 800, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace", marginBottom: 4 }}>{k.val}</div>
                      <div style={{ fontSize: 10.5, color: tc.textFaint }}>{k.sub}</div>
                    </div>
                  )
                })}
              </div>

              {/* Barra de progreso hacia el PE */}
              <div style={{ background: tc.bgCard, border: `1px solid ${cubierto ? 'rgba(46,158,107,0.3)' : 'rgba(245,158,11,0.3)'}`, borderRadius: 14, padding: '18px 20px', marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>
                    {cubierto ? '✅ Punto de equilibrio superado' : '⚠️ Aún no alcanzas el punto de equilibrio'}
                  </div>
                  <span style={{ fontSize: 20, fontWeight: 800, color: cubierto ? '#3fb985' : '#d9b45e', fontFamily: "'JetBrains Mono',monospace" }}>{pctCubierto}%</span>
                </div>
                <div style={{ height: 10, background: isDark ? '#0e1e35' : '#e2e8f0', borderRadius: 5, overflow: 'hidden', marginBottom: 8 }}>
                  <div style={{ height: '100%', width: `${pctCubierto}%`, background: cubierto ? 'linear-gradient(90deg,#2e9e6b,#3fb985)' : 'linear-gradient(90deg,#c9a14a,#d9b45e)', borderRadius: 5, transition: 'width .6s' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: tc.textFaint }}>
                  <span>$0</span>
                  <span>PE: {formatCLP(pe)}</span>
                  {totalIngresos > pe && <span style={{ color: '#3fb985' }}>Ingresos: {formatCLP(totalIngresos)}</span>}
                </div>
                {!cubierto && pe > 0 && (
                  <div style={{ marginTop: 12, padding: '9px 13px', background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: 8, fontSize: 12, color: isDark ? '#d9b45e' : '#92400e' }}>
                    Te faltan <strong style={{ fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(pe - totalIngresos)}</strong> en ingresos para cubrir todos los gastos fijos.
                    {ticketProm > 0 && <> Eso equivale a aproximadamente <strong>{Math.ceil((pe - totalIngresos) / ticketProm)} venta(s)</strong> adicionales.</>}
                  </div>
                )}
              </div>

              {/* PE por producto */}
              {porProdPE.length > 0 && (
                <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden' }}>
                  <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Aporte al punto de equilibrio por producto</div>
                    <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Cuántas unidades de cada producto necesitas para cubrir su parte de los gastos fijos</div>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                          {['Producto', 'Participación', 'Gasto asignado', 'Margen unit.', 'Uds. para PE', 'Uds. vendidas', 'Estado'].map(h => (
                            <th key={h} style={{ padding: '9px 13px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, textAlign: 'left', background: isDark ? '#06101e' : '#f8fafc' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {porProdPE.map(p => {
                          const ok = p.unidadesVendidas >= p.peProducto
                          return (
                            <tr key={p.id} style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}` }}>
                              <td style={{ padding: '10px 13px' }}>
                                <div style={{ fontSize: 12.5, fontWeight: 600, color: tc.textPrimary }}>{p.nombre}</div>
                                <div style={{ fontSize: 10, color: tc.textGhost }}>{p.sku}</div>
                              </td>
                              <td style={{ padding: '10px 13px', fontSize: 12.5, color: tc.textMuted, fontFamily: "'JetBrains Mono',monospace" }}>{Math.round(p.participacion * 100)}%</td>
                              <td style={{ padding: '10px 13px', fontSize: 12.5, color: '#1f8a9b', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(p.gastoAsignado)}</td>
                              <td style={{ padding: '10px 13px', fontSize: 12.5, color: '#2e9e6b', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(p.margenUnitCLP)}</td>
                              <td style={{ padding: '10px 13px', fontSize: 13, fontWeight: 700, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>{p.peProducto}</td>
                              <td style={{ padding: '10px 13px', fontSize: 13, color: ok ? '#3fb985' : '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>{p.unidadesVendidas}</td>
                              <td style={{ padding: '10px 13px' }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: ok ? '#2e9e6b' : '#c9a14a', background: ok ? 'rgba(46,158,107,0.1)' : 'rgba(245,158,11,0.08)', padding: '2px 9px', borderRadius: 5 }}>
                                  {ok ? '✅ Cubierto' : `Faltan ${p.peProducto - p.unidadesVendidas} uds.`}
                                </span>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {margenProm === 0 && (
                <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '36px 24px', textAlign: 'center', fontSize: 12.5, color: tc.textGhost }}>
                  Registra ventas e importaciones para calcular el punto de equilibrio
                </div>
              )}
            </div>
            )
          })()}
        </>
      )}
    </div>
  )
}
