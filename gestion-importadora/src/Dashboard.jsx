import { useMemo } from 'react'
import {
  ArrowUpRight, ArrowDownRight, TrendingUp, FileText,
  DollarSign, Calendar, AlertCircle, Package, Zap,
} from 'lucide-react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
} from 'recharts'
import { MESES, MESES_FULL, formatCLP, pct, normalizarRegimen, tasaPPM } from './constants.js'
import { DARK } from './theme.js'
import { calcDiferenciaCambio } from './utils/currencyHistory.js'
import TaxRiskPanel from './components/TaxRiskPanel.jsx'

export default function Dashboard({ data, currentYear, allData, years, t, isDark, usdRate, utmRate }) {
  const tc = t || DARK
  const now = new Date()
  const mi = now.getMonth()
  const mes = data.ventas?.[mi] || {}
  const mesAnt = data.ventas?.[mi > 0 ? mi - 1 : 0] || {}
  const ing = mes.ingresos || 0, egr = mes.egresos || 0
  const util = mes.utilidad || (ing - egr)
  const ivaP = (mes.ivaDebito || 0) - (mes.ivaCredito || 0)
  // PPM: Pro-Pyme Transparente = 0.25% | Régimen General = 1%
  const regime = normalizarRegimen(data.regime)
  const ppmRate = tasaPPM(regime, 0, currentYear)
  const pmm = mes.ppm || Math.round(ing * ppmRate)
  const varI = mesAnt.ingresos ? ((ing - mesAnt.ingresos) / mesAnt.ingresos * 100) : 0
  const varE = mesAnt.egresos ? ((egr - mesAnt.egresos) / mesAnt.egresos * 100) : 0
  const utilAnt = (mesAnt.ingresos || 0) - (mesAnt.egresos || 0)
  const varU = utilAnt ? ((util - utilAnt) / Math.abs(utilAnt) * 100) : 0
  const totalI = data.ventas?.reduce((a, m) => a + m.ingresos, 0) || 0
  const totalE = data.ventas?.reduce((a, m) => a + m.egresos, 0) || 0
  const utilAnual = totalI - totalE
  const nextMesIdx = (mi + 1) % 12

  const chartData = MESES.map((m, i) => ({
    mes: m,
    Ingresos: data.ventas?.[i]?.ingresos || 0,
    Egresos: data.ventas?.[i]?.egresos || 0,
  }))

  // ── Composición de egresos REAL desde importaciones del año ──────
  const pieData = useMemo(() => {
    const imps = (data.importaciones || []).filter(i => i.estado === 'recibido')
    const totalProducto = imps.reduce((a, i) => a + (i.productoCLP || 0), 0)
    const totalFlete    = imps.reduce((a, i) => a + (i.fleteCLP || 0), 0)
    const totalSeguro   = imps.reduce((a, i) => a + (i.seguroCLP || 0), 0)
    const totalAduana   = imps.reduce((a, i) => a + (i.aduanaCLP || 0), 0)
    const totalOtros    = imps.reduce((a, i) => a + (i.otrosCLP || 0), 0)
    const totalComision = (data.ventas_reg || []).filter(v => v.estado === 'completada').reduce((a, v) => a + (v.comision || 0), 0)
    const grand = totalProducto + totalFlete + totalSeguro + totalAduana + totalOtros + totalComision

    if (grand === 0) return [
      { name: 'Productos China', value: 0, color: '#e07b39', raw: 0 },
      { name: 'Flete / Envío',   value: 0, color: '#1f8a9b', raw: 0 },
      { name: 'Aduana + Seguro', value: 0, color: '#1f8a9b', raw: 0 },
      { name: 'Comisión ML',     value: 0, color: '#c9a14a', raw: 0 },
    ]

    const pct = (v) => Math.round(v / grand * 100)
    return [
      { name: 'Productos China', value: pct(totalProducto), color: '#e07b39', raw: totalProducto },
      { name: 'Flete / Envío',   value: pct(totalFlete + totalSeguro), color: '#1f8a9b', raw: totalFlete + totalSeguro },
      { name: 'Aduana + Otros',  value: pct(totalAduana + totalOtros), color: '#1f8a9b', raw: totalAduana + totalOtros },
      { name: 'Comisión ML',     value: pct(totalComision), color: '#c9a14a', raw: totalComision },
    ].filter(d => d.value > 0)
  }, [data.importaciones, data.ventas_reg])

  // ── Alertas tributarias ─────────────────────────────────
  const hoy = new Date()
  const diaActual = hoy.getDate()
  const diasParaVence = diaActual <= 12 ? 12 - diaActual : (new Date(hoy.getFullYear(), hoy.getMonth()+1, 12) - hoy) / 86400000
  const f29MesActual = (data.declaracionesF29 || []).find(d => d.mes === mi+1 && d.año === currentYear)
  const f29Declarado = f29MesActual?.bloqueado
  const f29Pagado    = f29MesActual?.pagada
  const diasParaF22  = Math.round((new Date(currentYear+1, 3, 30) - hoy) / 86400000)

  const decl = [
    {
      name: 'Formulario 29',
      sub: `IVA + PPM ${MESES_FULL[mi]}`,
      date: `12 de ${MESES_FULL[nextMesIdx]}`,
      monto: (ivaP || 0) + (pmm || 0),
      urgente: !f29Declarado || (!f29Pagado && diaActual >= 8),
      estado: f29Pagado ? 'pagado' : f29Declarado ? 'declarado' : 'pendiente',
      diasRestantes: Math.round(diasParaVence),
      Ic: FileText,
    },
    {
      name: 'Formulario 22',
      sub: 'Renta Anual empresa + IGC dueño',
      date: `30 de abril ${currentYear + 1}`,
      monto: null,
      urgente: diasParaF22 < 30,
      estado: diasParaF22 > 60 ? 'lejano' : diasParaF22 > 0 ? 'próximo' : 'vencido',
      diasRestantes: diasParaF22,
      Ic: Calendar,
    },
  ]

  const alertas = (data.productos || []).filter(p => p.alerta)

  // ── Alertas Pro-Pyme: límites de régimen ──────────────────────
  const alertasProPyme = useMemo(() => {
    const warns = []
    // Límite 75.000 UF ingresos anuales (Pro-Pyme)
    // Usando UF aprox $38.000 → 75.000 UF ≈ $2.850.000.000
    const UF_APROX = 38000
    const limiteIngresosUF = 75000
    const limiteIngresosCLP = limiteIngresosUF * UF_APROX
    if (totalI > limiteIngresosCLP * 0.8 && (regime === '14d8' || regime === '14d3')) {
      const pctUsado = (totalI / limiteIngresosCLP * 100).toFixed(1)
      warns.push({
        tipo: totalI >= limiteIngresosCLP ? 'error' : 'warning',
        titulo: totalI >= limiteIngresosCLP ? 'Límite Pro-Pyme SUPERADO' : 'Acercándose al límite Pro-Pyme',
        detalle: `Ingresos anuales: ${formatCLP(totalI)} (${pctUsado}% del límite de 75.000 UF). ${totalI >= limiteIngresosCLP ? 'Debe migrar a Régimen 14A el año siguiente.' : 'Monitoree el crecimiento para evitar salida forzada del régimen.'}`,
      })
    }
    // Ingreso pasivo > 35% (Art. 14D N°8 y N°3)
    // Si se registran ingresos por arriendo, intereses, etc. (no implementado directamente,
    // pero advertimos si hay campo data.ingresos_pasivos)
    const ingPasivos = data.ingresos_pasivos || 0
    if (ingPasivos > 0 && totalI > 0) {
      const pctPasivo = (ingPasivos / (totalI + ingPasivos) * 100).toFixed(1)
      if (parseFloat(pctPasivo) > 35) {
        warns.push({
          tipo: 'error',
          titulo: 'Ingreso pasivo supera 35%',
          detalle: `Ingresos pasivos: ${formatCLP(ingPasivos)} (${pctPasivo}% del total). El Art. 14D exige que los ingresos pasivos no excedan el 35%. Riesgo de exclusión del régimen Pro-Pyme.`,
        })
      } else if (parseFloat(pctPasivo) > 25) {
        warns.push({
          tipo: 'warning',
          titulo: 'Ingreso pasivo acercándose al 35%',
          detalle: `Ingresos pasivos: ${formatCLP(ingPasivos)} (${pctPasivo}% del total). Máximo permitido: 35%.`,
        })
      }
    }
    return warns
  }, [totalI, regime, data.ingresos_pasivos])
  const tt = {
    cursor: { fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)' },
    contentStyle: {
      background: isDark ? '#0a1525' : '#ffffff',
      border: `1px solid ${tc.border}`,
      borderRadius: 10, fontSize: 11,
    },
    labelStyle: { color: tc.textPrimary, fontWeight: 700 },
    itemStyle:  { color: tc.textSecond },
  }

  const kpis = [
    { label: 'Ingresos del Mes', val: ing, v: varI, Ic: ArrowUpRight, c: '#e07b39', sub: 'vs mes anterior' },
    { label: 'Egresos del Mes', val: egr, v: varE, Ic: ArrowDownRight, c: '#1f8a9b', sub: 'vs mes anterior', inv: true },
    { label: 'Utilidad Bruta', val: util, v: varU, Ic: TrendingUp, c: util >= 0 ? '#2e9e6b' : '#ef4444', sub: 'vs mes anterior' },
    { label: 'IVA a Declarar', val: ivaP, v: 0, Ic: FileText, c: '#c9a14a', sub: `Vence 12/${String(nextMesIdx + 1).padStart(2, '0')}` },
  ]

  const s = {
    card: { background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '18px 20px' },
  }

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 21, fontWeight: 800, color: tc.textPrimary, letterSpacing: -0.5, marginBottom: 4 }}>Resumen General</h1>
          <p style={{ fontSize: 12.5, color: tc.textFaint }}>{MESES_FULL[mi]} {currentYear} · Datos actualizados</p>
        </div>
        <div style={{ display: 'flex', gap: 22 }}>
          {[{ label: 'Ingresos Anuales', val: totalI, c: '#3fb985' }, { label: 'Utilidad Anual', val: utilAnual, c: utilAnual >= 0 ? '#3fb985' : '#f87171' }].map((s, i) => (
            <div key={i} style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 9.5, color: tc.textGhost, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 3 }}>{s.label}</div>
              <div style={{ fontSize: 19, fontWeight: 800, color: s.c, fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(s.val)}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ALERTAS PRO-PYME */}
      {alertasProPyme.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
          {alertasProPyme.map((a, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 15px', borderRadius: 10,
              background: a.tipo === 'error' ? 'rgba(239,68,68,0.07)' : 'rgba(245,158,11,0.07)',
              border: `1px solid ${a.tipo === 'error' ? 'rgba(239,68,68,0.2)' : 'rgba(245,158,11,0.2)'}`,
            }}>
              <AlertCircle size={14} color={a.tipo === 'error' ? '#ef4444' : '#c9a14a'} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: a.tipo === 'error' ? '#f87171' : '#d9b45e' }}>{a.titulo}</div>
                <div style={{ fontSize: 11.5, color: tc.textFaint, lineHeight: 1.5, marginTop: 2 }}>{a.detalle}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* KPI CARDS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 13, marginBottom: 16 }}>
        {kpis.map((k, i) => {
          const KIc = k.Ic
          const varColor = k.v === 0 ? tc.textGhost : (k.inv ? (k.v < 0 ? '#2e9e6b' : '#f87171') : (k.v >= 0 ? '#2e9e6b' : '#f87171'))
          return (
            <div key={i} style={{ ...s.card, position: 'relative', overflow: 'hidden', cursor: 'default', transition: 'all .18s' }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = '#1a3050'; e.currentTarget.style.transform = 'translateY(-2px)' }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = '#121f35'; e.currentTarget.style.transform = 'translateY(0)' }}>
              <div style={{ position: 'absolute', top: -18, right: -18, width: 72, height: 72, borderRadius: '50%', background: `${k.c}07` }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 13 }}>
                <span style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9 }}>{k.label}</span>
                <div style={{ width: 27, height: 27, borderRadius: 7, background: `${k.c}14`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <KIc size={13} color={k.c} />
                </div>
              </div>
              <div style={{ fontSize: 20, fontWeight: 800, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace", marginBottom: 7, letterSpacing: -0.5 }}>{formatCLP(k.val)}</div>
              <div style={{ fontSize: 10.5, display: 'flex', alignItems: 'center', gap: 3, color: varColor }}>
                {k.v !== 0 && (k.v >= 0 ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />)}
                {k.v !== 0 ? pct(k.v) : ''} {k.sub}
              </div>
            </div>
          )
        })}
      </div>

      {/* CHARTS ROW */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.9fr 1fr', gap: 13, marginBottom: 16 }}>
        <div style={s.card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 2 }}>Flujo Anual {currentYear}</div>
              <div style={{ fontSize: 11, color: tc.textGhost }}>Ingresos vs Egresos mensuales</div>
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              {[['#e07b39', 'Ingresos'], ['#1f8a9b', 'Egresos']].map(([c, l]) => (
                <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10.5, color: tc.textMuted }}>
                  <div style={{ width: 7, height: 7, borderRadius: '50%', background: c }} />{l}
                </div>
              ))}
            </div>
          </div>
          <ResponsiveContainer width="100%" height={192}>
            <AreaChart data={chartData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
              <defs>
                {[['gi', '#e07b39'], ['ge', '#1f8a9b']].map(([id, c]) => (
                  <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={c} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={c} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#0d1c30" : "#e9eef5"} vertical={false} />
              <XAxis dataKey="mes" tick={{ fill: tc.textGhost, fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: tc.textGhost, fontSize: 9 }} axisLine={false} tickLine={false}
                tickFormatter={v => v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1000 ? `$${(v / 1000).toFixed(0)}K` : `$${v}`} />
              <Tooltip {...tt} formatter={(v, n) => [formatCLP(v), n]} />
              <Area type="monotone" dataKey="Ingresos" stroke="#e07b39" strokeWidth={2} fill="url(#gi)" />
              <Area type="monotone" dataKey="Egresos" stroke="#1f8a9b" strokeWidth={2} fill="url(#ge)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div style={{ ...s.card, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 2 }}>Composición Egresos</div>
          <div style={{ fontSize: 11, color: tc.textGhost, marginBottom: 10 }}>Desde importaciones recibidas y comisiones</div>
          {pieData.length === 0 || pieData.every(d => d.value === 0) ? (
            <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', gap:8, padding:'20px 0' }}>
              <Package size={28} color={isDark ? '#162135' : '#e2e8f0'} />
              <div style={{ fontSize:11.5, color: tc.textGhost, textAlign:'center' }}>Sin importaciones recibidas aún</div>
            </div>
          ) : (
            <>
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ResponsiveContainer width="100%" height={114}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={30} outerRadius={52} dataKey="value" strokeWidth={0}>
                      {pieData.map((e, i) => <Cell key={i} fill={e.color} />)}
                    </Pie>
                    <Tooltip
                      cursor={false}
                      contentStyle={{ background: isDark ? '#0a1525' : '#ffffff', border: `1px solid ${tc.border}`, borderRadius: 8, fontSize: 11 }}
                      labelStyle={{ color: tc.textPrimary, fontWeight: 700 }}
                      itemStyle={{ color: tc.textSecond }}
                      formatter={(v, n, props) => [`${v}% · ${formatCLP(props.payload?.raw || 0)}`, n]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                {pieData.map((e, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, color: tc.textMuted }}>
                      <div style={{ width: 7, height: 7, borderRadius: 2, background: e.color, flexShrink: 0 }} />{e.name}
                    </div>
                    <div style={{ textAlign:'right' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>{e.value}%</span>
                      <div style={{ fontSize:9.5, color: tc.textGhost, fontFamily:"'JetBrains Mono',monospace" }}>{formatCLP(e.raw)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ══ ANÁLISIS AVANZADO ══ */}
      {(() => {
        // Top 5 productos por margen
        const ventasReg = data.ventas_reg || []
        const productos = data.productos || []
        const ventasCompletadas = ventasReg.filter(v => v.estado === 'completada')
        const prodStats = {}
        ventasCompletadas.forEach(v => {
          const pid = v.productoId
          if (!prodStats[pid]) prodStats[pid] = { unidades: 0, ingreso: 0, costo: 0, utilidad: 0 }
          prodStats[pid].unidades += v.unidades || 0
          prodStats[pid].ingreso  += v.ingresoNeto || v.total || 0
          prodStats[pid].costo    += v.costo || 0
          prodStats[pid].utilidad += v.utilidad || 0
        })
        const topMargen = Object.entries(prodStats)
          .map(([pid, s]) => ({ prod: productos.find(p => p.id === Number(pid)), ...s, margen: s.ingreso > 0 ? (s.utilidad / s.ingreso * 100) : 0 }))
          .filter(x => x.prod)
          .sort((a, b) => b.utilidad - a.utilidad)
          .slice(0, 5)

        const topVolumen = Object.entries(prodStats)
          .map(([pid, s]) => ({ prod: productos.find(p => p.id === Number(pid)), ...s }))
          .filter(x => x.prod)
          .sort((a, b) => b.unidades - a.unidades)
          .slice(0, 5)

        // Rotación de inventario: unidades vendidas / stock promedio
        const totalUnidadesVendidas = ventasCompletadas.reduce((a, v) => a + (v.unidades || 0), 0)
        const stockTotal = productos.reduce((a, p) => a + (p.stock || 0), 0)
        const rotacion = stockTotal > 0 ? (totalUnidadesVendidas / stockTotal).toFixed(1) : '0.0'

        // Stock crítico (<30 días estimados)
        const stockCritico = productos.map(p => {
          const ventasProd = ventasCompletadas.filter(v => v.productoId === p.id)
          const totalUds = ventasProd.reduce((a, v) => a + (v.unidades || 0), 0)
          const diasConDatos = Math.max(30, mi * 30) // días transcurridos en el año aprox
          const ventasDiarias = diasConDatos > 0 ? totalUds / diasConDatos : 0
          const diasStock = ventasDiarias > 0 ? Math.round(p.stock / ventasDiarias) : 999
          return { ...p, diasStock, ventasDiarias: ventasDiarias.toFixed(1) }
        }).filter(p => p.diasStock < 45 && p.stock > 0).sort((a, b) => a.diasStock - b.diasStock)

        // Salud financiera
        const margenBruto = totalI > 0 ? ((totalI - totalE) / totalI * 100) : 0
        const liquidez = totalE > 0 ? (totalI / totalE) : 0
        const saludScore = Math.min(100, Math.round(margenBruto * 0.5 + Math.min(liquidez * 30, 40) + (totalI > 0 ? 10 : 0)))
        const saludColor = saludScore >= 70 ? '#2e9e6b' : saludScore >= 40 ? '#c9a14a' : '#ef4444'
        const saludLabel = saludScore >= 70 ? 'Saludable' : saludScore >= 40 ? 'Precaución' : 'Crítico'

        // Forecast IVA 3 meses
        const ventasMeses = data.ventas || []
        const mesesConDatos = ventasMeses.filter((m, i) => i <= mi && (m.ivaDebito || m.ivaCredito)).length
        const ivaPromedio = mesesConDatos > 0 ? ventasMeses.slice(0, mi + 1).reduce((a, m) => a + ((m.ivaDebito || 0) - (m.ivaCredito || 0)), 0) / mesesConDatos : 0

        // Diferencia de cambio USD
        const difCambio = usdRate ? calcDiferenciaCambio(data.importaciones, usdRate) : { total: 0, detalle: [] }

        // Year-over-year
        const yoyData = (years || []).filter(y => allData && allData[y]).map(y => {
          const yd = allData[y]
          const yVentas = yd.ventas || []
          const yIngresos = yVentas.reduce((a, m) => a + (m.ingresos || 0), 0)
          const yEgresos = yVentas.reduce((a, m) => a + (m.egresos || 0), 0)
          const yUnidades = (yd.ventas_reg || []).filter(v => v.estado === 'completada').reduce((a, v) => a + (v.unidades || 0), 0)
          return { year: y, ingresos: yIngresos, egresos: yEgresos, utilidad: yIngresos - yEgresos, margen: yIngresos > 0 ? ((yIngresos - yEgresos) / yIngresos * 100).toFixed(1) : '0.0', unidades: yUnidades }
        }).sort((a, b) => a.year - b.year)

        return (
          <>
            {/* Indicadores analíticos */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 13, marginBottom: 16 }}>
              <div style={s.card}>
                <div style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9, marginBottom: 10 }}>Rotación Inventario</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: tc.accentText, fontFamily: "'JetBrains Mono',monospace" }}>{rotacion}x</div>
                <div style={{ fontSize: 10.5, color: tc.textFaint, marginTop: 4 }}>{totalUnidadesVendidas} uds vendidas / {stockTotal} en stock</div>
              </div>
              <div style={s.card}>
                <div style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9, marginBottom: 10 }}>Salud Financiera</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: saludColor, fontFamily: "'JetBrains Mono',monospace" }}>{saludScore}/100</div>
                <div style={{ fontSize: 10.5, color: saludColor, marginTop: 4, fontWeight: 600 }}>{saludLabel}</div>
              </div>
              <div style={s.card}>
                <div style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9, marginBottom: 10 }}>IVA Estimado Próx. Mes</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: ivaPromedio > 0 ? '#f87171' : '#3fb985', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(Math.round(ivaPromedio))}</div>
                <div style={{ fontSize: 10.5, color: tc.textFaint, marginTop: 4 }}>Promedio últimos {mesesConDatos} meses</div>
              </div>
              <div style={s.card}>
                <div style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9, marginBottom: 10 }}>Margen Bruto Anual</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: margenBruto >= 20 ? '#2e9e6b' : margenBruto >= 0 ? '#c9a14a' : '#ef4444', fontFamily: "'JetBrains Mono',monospace" }}>{margenBruto.toFixed(1)}%</div>
                <div style={{ fontSize: 10.5, color: tc.textFaint, marginTop: 4 }}>(Ingresos - Egresos) / Ingresos</div>
              </div>
              <div style={s.card}>
                <div style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9, marginBottom: 10 }}>Dif. Cambio USD</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: difCambio.total >= 0 ? '#2e9e6b' : '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>{difCambio.total >= 0 ? '+' : ''}{formatCLP(difCambio.total)}</div>
                <div style={{ fontSize: 10.5, color: tc.textFaint, marginTop: 4 }}>{difCambio.detalle.length} importaciones en USD</div>
              </div>
            </div>

            {/* Nota indicadores estimados */}
            <div style={{ fontSize: 10, color: tc.textXGhost, textAlign: 'right', marginBottom: 4, marginTop: -8, paddingRight: 4 }}>
              Indicadores estimados basados en datos registrados. No constituyen asesoria tributaria.
            </div>

            {/* Top 5 Productos + Stock Crítico */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 13, marginBottom: 16 }}>
              <div style={s.card}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 2 }}>Top 5 — Mayor Utilidad</div>
                <div style={{ fontSize: 11, color: tc.textGhost, marginBottom: 12 }}>Productos con mayor ganancia acumulada</div>
                {topMargen.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: tc.textGhost, textAlign: 'center', padding: 16 }}>Sin ventas registradas</div>
                ) : topMargen.map((x, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: i < topMargen.length - 1 ? `1px solid ${tc.borderFaint}` : undefined }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, fontWeight: 500, color: tc.textSecond, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.prod.nombre}</div>
                      <div style={{ fontSize: 9.5, color: tc.textGhost }}>{x.unidades} uds · Margen {x.margen.toFixed(1)}%</div>
                    </div>
                    <div style={{ fontSize: 11.5, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace", color: x.utilidad >= 0 ? '#3fb985' : '#f87171', flexShrink: 0 }}>
                      {formatCLP(x.utilidad)}
                    </div>
                  </div>
                ))}
              </div>

              <div style={s.card}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 2 }}>Alertas de Stock</div>
                <div style={{ fontSize: 11, color: tc.textGhost, marginBottom: 12 }}>Productos con menos de 45 días de stock</div>
                {stockCritico.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: '#2e9e6b', textAlign: 'center', padding: 16 }}>Sin alertas de stock</div>
                ) : stockCritico.slice(0, 5).map((p, i) => (
                  <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: i < Math.min(stockCritico.length, 5) - 1 ? `1px solid ${tc.borderFaint}` : undefined }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, fontWeight: 500, color: tc.textSecond, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.nombre}</div>
                      <div style={{ fontSize: 9.5, color: tc.textGhost }}>{p.stock} uds · {p.ventasDiarias} uds/día</div>
                    </div>
                    <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 5, background: p.diasStock < 15 ? 'rgba(239,68,68,0.12)' : 'rgba(245,158,11,0.12)', color: p.diasStock < 15 ? '#f87171' : '#d9b45e' }}>
                      {p.diasStock}d
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Comparativa Año a Año */}
            {yoyData.length > 1 && (
              <div style={{ ...s.card, marginBottom: 16 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 2 }}>Comparativa Anual</div>
                <div style={{ fontSize: 11, color: tc.textGhost, marginBottom: 12 }}>Rendimiento año a año</div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'left', padding: '6px 10px', color: tc.textGhost, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, borderBottom: `1px solid ${tc.border}` }}>Métrica</th>
                        {yoyData.map(y => (
                          <th key={y.year} style={{ textAlign: 'right', padding: '6px 10px', color: y.year === currentYear ? tc.accentText : tc.textGhost, fontSize: 10, fontWeight: 700, borderBottom: `1px solid ${tc.border}` }}>{y.year}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { label: 'Ingresos', key: 'ingresos', fmt: formatCLP },
                        { label: 'Egresos', key: 'egresos', fmt: formatCLP },
                        { label: 'Utilidad', key: 'utilidad', fmt: formatCLP },
                        { label: 'Margen %', key: 'margen', fmt: v => v + '%' },
                        { label: 'Uds. Vendidas', key: 'unidades', fmt: v => String(v) },
                      ].map(row => (
                        <tr key={row.label}>
                          <td style={{ padding: '6px 10px', color: tc.textFaint, borderBottom: `1px solid ${tc.borderFaint}` }}>{row.label}</td>
                          {yoyData.map((y, i) => {
                            const val = y[row.key]
                            const prev = i > 0 ? yoyData[i - 1][row.key] : null
                            const isUp = prev !== null && Number(val) > Number(prev)
                            const isDown = prev !== null && Number(val) < Number(prev)
                            return (
                              <td key={y.year} style={{ textAlign: 'right', padding: '6px 10px', fontFamily: "'JetBrains Mono',monospace", fontWeight: 600, color: isUp ? '#2e9e6b' : isDown ? '#f87171' : tc.textSecond, borderBottom: `1px solid ${tc.borderFaint}` }}>
                                {row.fmt(val)}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )
      })()}

      {/* BOTTOM ROW */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 13 }}>
        {/* Declaraciones */}
        <div style={s.card}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 2 }}>Declaraciones Próximas</div>
          <div style={{ fontSize: 11, color: tc.textGhost, marginBottom: 14 }}>Obligaciones tributarias SII</div>
          {decl.map((d, i) => {
            const DIc = d.Ic
            const colorEstado = d.estado === 'pagado' ? '#2e9e6b' : d.estado === 'declarado' ? '#e07b39' : d.urgente ? '#ef4444' : '#c9a14a'
            const bgEstado    = d.estado === 'pagado' ? 'rgba(46,158,107,0.09)' : d.estado === 'declarado' ? 'rgba(224,123,57,0.09)' : d.urgente ? 'rgba(239,68,68,0.09)' : 'rgba(245,158,11,0.07)'
            const labelEstado = d.estado === 'pagado' ? '✅ Pagado' : d.estado === 'declarado' ? '🔒 Declarado' : d.urgente ? '⚠️ Urgente' : d.estado === 'lejano' ? '📅 Próximo año' : '🔔 Próximo'
            return (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '11px 0', borderBottom: i < decl.length - 1 ? `1px solid ${isDark ? '#0c1a2c' : '#f1f5f9'}` : undefined }}>
                <div style={{ width: 33, height: 33, borderRadius: 9, background: bgEstado, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <DIc size={13} color={colorEstado} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: tc.textSecond }}>{d.name}</div>
                    <span style={{ fontSize: 9.5, fontWeight: 700, color: colorEstado, background: bgEstado, padding: '1px 6px', borderRadius: 4 }}>{labelEstado}</span>
                  </div>
                  <div style={{ fontSize: 10, color: tc.textGhost, marginTop: 1.5 }}>
                    {d.date} {d.diasRestantes > 0 && d.diasRestantes < 90 && <span style={{ color: d.diasRestantes <= 5 ? '#f87171' : tc.textGhost }}>· {d.diasRestantes}d restantes</span>}
                  </div>
                  <div style={{ fontSize: 10, color: tc.textFaint, marginTop: 1 }}>{d.sub}</div>
                </div>
                {d.monto !== null
                  ? <div style={{ fontSize: 12, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace", color: d.monto > 0 ? '#f87171' : '#3fb985', flexShrink: 0, textAlign: 'right' }}>
                      {formatCLP(d.monto)}
                    </div>
                  : <div style={{ fontSize: 10, color: tc.textGhost, background: isDark ? '#0c1a2c' : '#f1f5f9', padding: '2px 8px', borderRadius: 5, flexShrink: 0 }}>
                      {d.diasRestantes > 0 ? `${d.diasRestantes}d` : 'Abr'}
                    </div>
                }
              </div>
            )
          })}
          <div style={{ marginTop: 13, background: 'rgba(224,123,57,0.05)', border: '1px solid rgba(224,123,57,0.1)', borderRadius: 8, padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 7 }}>
            <Zap size={11} color="#e07b39" />
            <span style={{ fontSize: 11, color: tc.textMuted }}>PPM estimado: <span style={{ color: '#f0915a', fontWeight: 700, fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(pmm)}</span></span>
          </div>
        </div>

        {/* Transacciones recientes — desde ventas reales */}
        <div style={s.card}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 2 }}>Últimas Ventas</div>
          <div style={{ fontSize: 11, color: tc.textGhost, marginBottom: 12 }}>Movimientos recientes registrados</div>
          {(data.ventas_reg || []).length === 0 ? (
            <div style={{ textAlign:'center', padding:'18px 0', fontSize:12, color: tc.textGhost }}>
              Sin ventas registradas aún · Ve a <strong style={{ color: tc.accentText }}>Ventas</strong> para ingresar
            </div>
          ) : (
            [...(data.ventas_reg || [])].sort((a,b)=>new Date(b.fecha)-new Date(a.fecha)).slice(0, 6).map((tx) => {
              const prod = (data.productos||[]).find(p=>p.id===tx.productoId)
              return (
                <div key={tx.id} style={{ display:'flex', alignItems:'center', gap:9, padding:'7px 5px', borderRadius:8, marginBottom:1, transition:'background .12s', cursor:'default' }}
                  onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.015)':'rgba(0,0,0,0.02)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                  <div style={{ width:27, height:27, borderRadius:7,
                    background: tx.estado==='completada' ? 'rgba(46,158,107,0.1)' : tx.estado==='devuelta' ? 'rgba(239,68,68,0.09)':'rgba(245,158,11,0.09)',
                    display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                    {tx.estado==='completada'
                      ? <ArrowUpRight size={12} color="#2e9e6b"/>
                      : tx.estado==='devuelta'
                        ? <ArrowDownRight size={12} color="#ef4444"/>
                        : <ArrowUpRight size={12} color="#c9a14a"/>}
                  </div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:11, fontWeight:500, color: tc.textSecond, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                      {prod?.nombre || 'Producto eliminado'} ×{tx.unidades}
                    </div>
                    <div style={{ fontSize:9, color: tc.textGhost, marginTop:1 }}>{tx.fecha} · {tx.canal}</div>
                  </div>
                  <div style={{ fontSize:11, fontWeight:700, fontFamily:"'JetBrains Mono',monospace",
                    color: tx.estado==='completada' ? '#3fb985' : tx.estado==='devuelta' ? '#f87171':'#d9b45e',
                    flexShrink:0 }}>
                    {tx.estado==='completada' ? '+':'−'}{formatCLP(tx.ingresoNeto||tx.total||0)}
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Inventario */}
        <div style={s.card}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 2 }}>Inventario</div>
          <div style={{ fontSize: 11, color: tc.textGhost, marginBottom: 11 }}>Estado del stock actual</div>
          {alertas.length > 0 && (
            <div style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.16)', borderRadius: 8, padding: '7px 10px', marginBottom: 11, display: 'flex', alignItems: 'center', gap: 7 }}>
              <AlertCircle size={11} color="#ef4444" />
              <span style={{ fontSize: 11, color: '#fca5a5' }}>{alertas.length} producto(s) con stock crítico</span>
            </div>
          )}
          {(data.productos || []).slice(0, 5).map((p, i) => (
            <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '8px 0', borderBottom: i < 4 ? '1px solid #0c1a2c' : undefined }}>
              <div style={{ width: 27, height: 27, borderRadius: 7, background: p.alerta ? 'rgba(239,68,68,0.09)' : 'rgba(224,123,57,0.07)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Package size={11} color={p.alerta ? '#ef4444' : '#e07b39'} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 11, fontWeight: 500, color: tc.textSecond, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.nombre}</div>
                <div style={{ fontSize: 9, color: tc.textGhost, marginTop: 1 }}>{p.categoria}</div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{ fontSize: 11, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace", color: p.alerta ? '#f87171' : '#6a8aaa' }}>{p.stock} un.</div>
                <div style={{ fontSize: 9, color: '#2e9e6b' }}>{formatCLP(p.precioVenta)}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tax Risk Panel */}
      <div style={{ marginTop: 16 }}>
        <TaxRiskPanel data={data} currentYear={currentYear} utmRate={utmRate} t={tc} isDark={isDark} />
      </div>
    </div>
  )
}
