import { useState, useMemo } from 'react'
import {
  Wallet, TrendingUp, TrendingDown, DollarSign, User,
  Shield, AlertCircle, CheckCircle2, Info, Plus, X,
  ChevronDown, ChevronUp, Zap, ArrowUpRight, ArrowDownRight,
} from 'lucide-react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, BarChart, Bar,
} from 'recharts'
import { MESES, MESES_FULL, formatCLP, normalizarRegimen, tasaPPM, labelRegimen, calcIGC, TRAMOS_IGC_UTA, calcGastosOperativos } from './constants.js'
import { retiroSeguroMes as fnRetiroMes, retiroSeguroAnual as fnRetiroAnual, disponibleRetiro, semaforoRetiro } from './calc/finanzas.js'
import { DARK } from './theme.js'

// ─── AUDIT LEGAL ────────────────────────────────────────────
// Retiros del dueño en EIRL:
//   Régimen Transparente (Art. 14D N°8): el dueño puede retirar libremente.
//   La base del IGC es la RLI de la empresa, NO los retiros efectivos.
//   Régimen General (Art. 14A): el IGC del dueño se basa en los retiros efectivos.
// Retiro "seguro": utilidad neta después de PPM, con colchón 20%.
// PPM pagados son crédito contra el IGC de abril siguiente.
// calcIGC y TRAMOS_IGC_UTA centralizados en constants.js

// ─── Helpers ──────────────────────────────────────────────
const pct = (n) => `${Number(n).toFixed(1)}%`
const CATEGORIAS_RETIRO = ['Sueldo personal', 'Gastos del hogar', 'Inversión personal', 'Educación', 'Salud', 'Viajes', 'Otro']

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

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────
export default function Finanzas({ data, currentYear, utmDic, onDataChange, t, isDark }) {
  const tc     = t || DARK
  const regime = normalizarRegimen(data.regime)
  const UTM_DIC = utmDic

  const retiros        = data.retiros_dueno || []
  const ventas_reg     = (data.ventas_reg     || []).filter(v => v.estado === 'completada')
  const importaciones  = (data.importaciones  || []).filter(i => i.estado === 'recibido')
  const gastosManuales  = data.gastos_manuales || []
  const gastosOperativos = data.gastos_operativos || []
  const declaraciones   = data.declaracionesF29 || []

  // ── Estado formulario nuevo retiro ─────────────────────
  const [showForm, setShowForm]     = useState(false)
  const [form, setForm]             = useState({ descripcion: '', categoria: 'Sueldo personal', monto: '', fecha: new Date().toISOString().split('T')[0] })
  const [showCatDrop, setShowCatDrop] = useState(false)

  const agregarRetiro = () => {
    if (!form.descripcion.trim() || !form.monto || parseFloat(form.monto) <= 0) return
    const nuevo = {
      id: Math.max(0, ...retiros.map(r => r.id || 0)) + 1,
      descripcion: form.descripcion,
      categoria:   form.categoria,
      monto:       parseFloat(form.monto),
      fecha:       form.fecha,
    }
    onDataChange({ ...data, retiros_dueno: [...retiros, nuevo] })
    setForm({ descripcion: '', categoria: 'Sueldo personal', monto: '', fecha: new Date().toISOString().split('T')[0] })
    setShowForm(false)
  }

  const eliminarRetiro = (id) => onDataChange({ ...data, retiros_dueno: retiros.filter(r => r.id !== id) })

  // ── Cálculos financieros ────────────────────────────────
  const calc = useMemo(() => {
    const ingresosVentas  = ventas_reg.reduce((a, v) => a + (v.ingresoNeto || 0), 0)
    const comisiones      = ventas_reg.reduce((a, v) => a + (v.comision    || 0), 0)
    const cmv             = ventas_reg.reduce((a, v) => a + (v.costo       || 0), 0)
    const gastosManualesT = gastosManuales.reduce((a, g) => a + (g.monto    || 0), 0)
    // Flujo de caja: todos los gastos operativos (deducibles y no deducibles)
    const gastosOperativosT = calcGastosOperativos(data)
    // Nota: flete/aduana/otros ya incluidos en CMV vía costoCPP — no sumar aparte
    const gastosOp        = gastosManualesT + gastosOperativosT
    const utilidadBruta   = ingresosVentas - cmv
    const rli             = utilidadBruta - gastosOp

    // PPM acumulado (suma de declaraciones bloqueadas)
    const ppmAnual        = declaraciones.filter(d => d.bloqueado).reduce((a, d) => a + (d.ppm || 0), 0)
    const ivaAPagarAnual  = declaraciones.filter(d => d.bloqueado).reduce((a, d) => a + Math.max(0, d.ivaAPagar || 0), 0)

    // IGC proyectado
    const rentaBase       = regime === '14d8' ? rli : retiros.reduce((a, r) => a + (r.monto || 0), 0)
    const igcCalc         = calcIGC(Math.max(0, rentaBase), UTM_DIC)
    const igcFinal        = Math.max(0, igcCalc.impuesto - ppmAnual)
    const devolucionImpuesto = Math.max(0, ppmAnual - igcCalc.impuesto)

    // Retiros efectuados
    const totalRetirado   = retiros.reduce((a, r) => a + (r.monto || 0), 0)

    // Retiro mensual seguro:
    // Utilidad del mes actual × (1 - colchón 20%) - IVA pendiente estimado
    const mesActual = new Date().getMonth()
    const utilidadMesActual = (() => {
      const ventasMes = ventas_reg.filter(v => new Date(v.fecha + 'T12:00:00').getMonth() === mesActual)
      const ing = ventasMes.reduce((a, v) => a + (v.ingresoNeto || 0), 0)
      const cst = ventasMes.reduce((a, v) => a + (v.costo || 0), 0)
      const gast = gastosManuales.filter(g => new Date(g.fecha + 'T12:00:00').getMonth() === mesActual).reduce((a, g) => a + (g.monto || 0), 0)
      const gastOp = gastosOperativos.filter(g => new Date(g.fecha + 'T12:00:00').getMonth() === mesActual).reduce((a, g) => a + (g.monto || 0), 0)
      return ing - cst - gast - gastOp
    })()

    // IVA pendiente estimado del mes (si no está bloqueado)
    const declMesActual = declaraciones.find(d => d.mes === mesActual + 1 && d.año === currentYear)
    const ivaPendienteMes = !declMesActual?.bloqueado
      ? ventas_reg
          .filter(v => new Date(v.fecha + 'T12:00:00').getMonth() === mesActual)
          .reduce((a, v) => a + (v.ivaDebito || 0), 0)
      : 0

    const retiroSeguroMes = fnRetiroMes(utilidadMesActual, ivaPendienteMes)

    // Retiro anual acumulado seguro:
    // RLI proyectada del año × 80% (colchón) - IGC proyectado - IVA pendiente anual
    const ivaTotalPendiente = Math.max(0,
      ventas_reg.reduce((a, v) => a + (v.ivaDebito||0), 0) -
      declaraciones.filter(d => d.bloqueado).reduce((a, d) => a + Math.max(0, d.ivaAPagar||0), 0)
    )
    const igcProyectado = igcFinal
    const retiroSeguroAnual = fnRetiroAnual(rli, igcProyectado, ivaTotalPendiente)
    const disponibleAun = disponibleRetiro(retiroSeguroAnual, totalRetirado)

    // Por mes
    const porMes = MESES.map((mes, i) => {
      const retirosMes = retiros.filter(r => new Date(r.fecha + 'T12:00:00').getMonth() === i)
      const totalMes   = retirosMes.reduce((a, r) => a + (r.monto || 0), 0)
      const ventasMes  = ventas_reg.filter(v => new Date(v.fecha + 'T12:00:00').getMonth() === i)
      const utilMes    = ventasMes.reduce((a, v) => a + (v.utilidad || 0), 0)
      return { mes, totalRetiro: totalMes, utilidad: utilMes, nRetiros: retirosMes.length }
    })

    return {
      ingresosVentas, comisiones, cmv, gastosOp, utilidadBruta, rli,
      ppmAnual, ivaAPagarAnual, igcCalc, igcFinal, devolucionImpuesto,
      totalRetirado, retiroSeguroMes, retiroSeguroAnual, disponibleAun,
      utilidadMesActual, ivaPendienteMes, ivaTotalPendiente,
      porMes, rentaBase,
      margenSeguridad: rli > 0 ? Math.max(0, ((rli - totalRetirado) / rli * 100)) : 0,
    }
  }, [data, regime, UTM_DIC])

  const inpStyle = {
    width: '100%', padding: '9px 12px', borderRadius: 8,
    border: `1px solid ${tc.borderInput}`, background: tc.bgInput,
    color: tc.textPrimary, fontSize: 13, outline: 'none',
    fontFamily: "'Inter',sans-serif",
  }
  const monoInp = { ...inpStyle, fontFamily: "'JetBrains Mono',monospace" }

  const chartTT = {
    cursor: { fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)' },
    contentStyle: { background: isDark ? '#0a1525' : '#ffffff', border: `1px solid ${tc.border}`, borderRadius: 8, fontSize: 11 },
    labelStyle: { color: tc.textPrimary, fontWeight: 700 },
    itemStyle: { color: tc.textSecond },
  }

  // Semáforo retiro seguro
  const retiroRatio = calc.rli > 0 ? (calc.totalRetirado / calc.rli) : 0
  const semaforo = semaforoRetiro(calc.totalRetirado, calc.rli)
  const semaforoColor = { verde: '#3fb985', amarillo: '#d9b45e', rojo: '#f87171' }[semaforo]
  const semaforoMsg   = {
    verde:    'Retiros saludables — dentro del rango de la utilidad',
    amarillo: 'Retiros elevados — considera dejar más colchón en la empresa',
    rojo:     '⚠️ Retiros superan la utilidad — posible descapitalización',
  }[semaforo]

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 21, fontWeight: 800, color: tc.textPrimary, letterSpacing: -0.5, marginBottom: 4 }}>
            Mis Finanzas — Dueño EIRL
          </h1>
          <p style={{ fontSize: 12.5, color: tc.textFaint }}>
            {currentYear} · {labelRegimen(regime)} · Control de retiros y proyección tributaria personal
          </p>
        </div>
        <button onClick={() => setShowForm(!showForm)} style={{
          display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 10,
          background: 'linear-gradient(135deg,#c75f1e,#177a89)', border: 'none',
          color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
          onMouseEnter={e => e.currentTarget.style.opacity='0.88'}
          onMouseLeave={e => e.currentTarget.style.opacity='1'}>
          <Plus size={14} /> Registrar retiro
        </button>
      </div>

      {/* Aviso régimen */}
      <div style={{ background: isDark ? 'rgba(224,123,57,0.06)' : 'rgba(219,234,254,0.4)', border: `1px solid ${isDark ? 'rgba(224,123,57,0.18)' : '#bfdbfe'}`, borderRadius: 10, padding: '10px 14px', marginBottom: 16, display: 'flex', gap: 9 }}>
        <Info size={13} color={tc.accentText} style={{ flexShrink: 0, marginTop: 1 }} />
        <div style={{ fontSize: 11.5, color: isDark ? '#f3a977' : '#c75f1e', lineHeight: 1.65 }}>
          {regime === '14d8'
            ? <><strong>Transparente:</strong> El IGC se calcula sobre la RLI de la empresa (<strong>{formatCLP(calc.rli)}</strong>), sin importar cuánto retires. Puedes retirar libremente, pero cuidado con descapitalizar la empresa.</>
            : <><strong>Régimen General:</strong> El IGC se calcula sobre tus <strong>retiros efectivos</strong> ({formatCLP(calc.totalRetirado)}). Retirar más implica mayor impuesto personal en abril.</>
          }
        </div>
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 13, marginBottom: 16 }}>
        {[
          { label: 'RLI / Utilidad empresa',    val: formatCLP(calc.rli),                c: calc.rli >= 0 ? '#2e9e6b' : '#ef4444', icon: TrendingUp,   sub: 'Base para IGC (Transparente)' },
          { label: 'Total retirado en el año',  val: formatCLP(calc.totalRetirado),      c: '#1f8a9b',  icon: Wallet,       sub: `${retiros.length} retiro(s) registrado(s)` },
          { label: 'IGC proyectado en abril',   val: formatCLP(calc.igcFinal),           c: calc.igcFinal > 0 ? '#ef4444' : '#2e9e6b', icon: calc.igcFinal > 0 ? AlertCircle : CheckCircle2, sub: calc.devolucionImpuesto > 0 ? `Devolución: ${formatCLP(calc.devolucionImpuesto)}` : 'Después de abono PPM' },
          { label: 'Retiro seguro este mes',    val: formatCLP(calc.retiroSeguroMes),    c: '#c9a14a',  icon: Shield,       sub: `80% utilidad − IVA pendiente` },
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
              <div style={{ fontSize: 19, fontWeight: 800, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace", marginBottom: 4 }}>{k.val}</div>
              <div style={{ fontSize: 10.5, color: tc.textFaint }}>{k.sub}</div>
            </div>
          )
        })}
      </div>

      {/* Indicador de salud de retiros */}
      <div style={{ background: tc.bgCard, border: `2px solid ${semaforoColor}30`, borderRadius: 14, padding: '16px 20px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{ width: 48, height: 48, borderRadius: '50%', background: `${semaforoColor}15`, border: `2px solid ${semaforoColor}40`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <div style={{ width: 18, height: 18, borderRadius: '50%', background: semaforoColor }} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: semaforoColor, marginBottom: 4 }}>{semaforoMsg}</div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <div style={{ flex: 1, height: 6, background: isDark ? '#0e1e35' : '#e2e8f0', borderRadius: 3, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${Math.min(100, retiroRatio * 100)}%`, background: semaforoColor, borderRadius: 3, transition: 'width .4s' }} />
            </div>
            <span style={{ fontSize: 11, color: tc.textFaint, minWidth: 90, textAlign: 'right' }}>
              {formatCLP(calc.totalRetirado)} / {formatCLP(calc.rli)} RLI
            </span>
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: 10, color: tc.textGhost, marginBottom: 2 }}>RETIRO / RLI</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: semaforoColor, fontFamily: "'JetBrains Mono',monospace" }}>
            {calc.rli > 0 ? pct(retiroRatio * 100) : '—'}
          </div>
        </div>
      </div>

      {/* Cuánto puedo retirar en el año — panel principal */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 13, marginBottom: 16 }}>
        {[
          { label: 'Retiro anual seguro', val: formatCLP(calc.retiroSeguroAnual), c: '#2e9e6b', sub: '80% RLI − IGC proyectado − IVA pendiente', nota: 'Lo máximo que puedes retirar en el año sin quedarte corto' },
          { label: 'Ya retirado en el año', val: formatCLP(calc.totalRetirado), c: '#1f8a9b', sub: `${retiros.length} retiro(s) registrado(s)`, nota: 'Total acumulado de retiros en este año' },
          { label: 'Disponible aún para retirar', val: formatCLP(calc.disponibleAun), c: calc.disponibleAun > 0 ? '#c9a14a' : '#f87171', sub: calc.disponibleAun > 0 ? 'Puedes seguir retirando' : '⚠️ Ya agotaste el retiro seguro del año', nota: 'Retiro seguro anual − lo ya retirado' },
        ].map(({ label, val, c, sub, nota }) => (
          <div key={label} style={{ background: tc.bgCard, border: `2px solid ${c}25`, borderRadius: 14, padding: '16px 18px' }}>
            <div style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9, marginBottom: 10 }}>{label}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: c, fontFamily: "'JetBrains Mono',monospace", marginBottom: 4 }}>{val}</div>
            <div style={{ fontSize: 10.5, color: tc.textFaint, marginBottom: 6 }}>{sub}</div>
            <div style={{ fontSize: 10, color: tc.textGhost, lineHeight: 1.5 }}>{nota}</div>
          </div>
        ))}
      </div>

      {/* Desglose del cálculo de retiro seguro */}
      <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '16px 20px', marginBottom: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, marginBottom: 12 }}>¿Cómo se calcula cuánto puedo retirar?</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10 }}>
          {[
            { label: 'RLI del año', val: calc.rli, op: '', c: '#2e9e6b' },
            { label: '× 80% colchón', val: Math.round(calc.rli * 0.80), op: '×80%', c: '#e07b39' },
            { label: '− IGC proyectado', val: -calc.igcFinal, op: '−', c: '#f87171' },
            { label: '− IVA pendiente', val: -calc.ivaTotalPendiente, op: '−', c: '#c9a14a' },
          ].map(({ label, val, op, c }) => (
            <div key={label} style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 9, padding: '11px 13px', border: `1px solid ${tc.border}` }}>
              <div style={{ fontSize: 10, color: tc.textGhost, marginBottom: 5 }}>{label}</div>
              <div style={{ fontSize: 15, fontWeight: 800, color: c, fontFamily: "'JetBrains Mono',monospace" }}>
                {val >= 0 ? formatCLP(val) : `(${formatCLP(Math.abs(val))})`}
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 12, padding: '10px 14px', borderRadius: 9, background: isDark ? 'rgba(46,158,107,0.06)' : 'rgba(209,250,229,0.4)', border: `1px solid ${isDark ? 'rgba(46,158,107,0.2)' : '#6ee7b7'}`, fontSize: 12, color: isDark ? '#3fb985' : '#065f46', lineHeight: 1.7 }}>
          <strong>= Retiro seguro anual: {formatCLP(calc.retiroSeguroAnual)}</strong>
          {regime === '14d8' && <span style={{ color: tc.textFaint }}> — En Transparente el IGC no lo paga la empresa, lo pagas tú en abril. Por eso se descuenta del retiro disponible.</span>}
        </div>
      </div>

      {/* Disclaimer: retiro seguro es heurística */}
      <div style={{ padding: '12px 16px', borderRadius: 10, background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.5)', border: `1px solid ${isDark ? 'rgba(245,158,11,0.2)' : '#fcd34d'}`, marginBottom: 16, display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <AlertCircle size={14} color={isDark ? '#d9b45e' : '#b45309'} style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ fontSize: 11, color: isDark ? '#d9b45e' : '#92400e', lineHeight: 1.65 }}>
          <strong>Nota importante:</strong> La regla del 80% es una heuristica de gestion prudente, no una obligacion tributaria ni norma legal.
          El monto real disponible para retiro depende del IVA futuro, PPM pendientes y el calculo definitivo del IGC en abril.
          Consulta con tu contador antes de realizar retiros significativos.
        </div>
      </div>

      {showForm && (
        <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: 20, marginBottom: 16 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 14 }}>Nuevo retiro</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr 1fr auto', gap: 12, alignItems: 'end' }}>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Descripcion *</div>
              <input value={form.descripcion} onChange={e => setForm(f => ({ ...f, descripcion: e.target.value }))}
                placeholder="Ej: Sueldo enero" style={inpStyle}
                onFocus={e => e.target.style.borderColor='#e07b39'} onBlur={e => e.target.style.borderColor=tc.borderInput} />
            </div>
            <div style={{ position: 'relative' }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Categoria</div>
              <button onClick={() => setShowCatDrop(!showCatDrop)} style={{ ...inpStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                <span>{form.categoria}</span><ChevronDown size={12} color={tc.textMuted} />
              </button>
              {showCatDrop && (
                <div style={{ position: 'absolute', top: 42, left: 0, right: 0, background: tc.bgPanel, border: `1px solid ${tc.border}`, borderRadius: 10, zIndex: 20, boxShadow: '0 12px 30px rgba(0,0,0,0.3)', maxHeight: 200, overflowY: 'auto' }}>
                  {CATEGORIAS_RETIRO.map(c => (
                    <div key={c} onClick={() => { setForm(f => ({ ...f, categoria: c })); setShowCatDrop(false) }}
                      style={{ padding: '8px 13px', fontSize: 12.5, cursor: 'pointer', color: form.categoria === c ? tc.accentText : tc.textMuted, background: form.categoria === c ? tc.accentBg : 'transparent' }}>
                      {c}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Monto (CLP) *</div>
              <input type="number" value={form.monto} onChange={e => setForm(f => ({ ...f, monto: e.target.value }))}
                placeholder="Ej: 500000" style={monoInp}
                onFocus={e => e.target.style.borderColor='#e07b39'} onBlur={e => e.target.style.borderColor=tc.borderInput}
                onKeyDown={e => e.key === 'Enter' && agregarRetiro()} />
            </div>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Fecha</div>
              <input type="date" value={form.fecha} onChange={e => setForm(f => ({ ...f, fecha: e.target.value }))}
                style={monoInp}
                onFocus={e => e.target.style.borderColor='#e07b39'} onBlur={e => e.target.style.borderColor=tc.borderInput} />
            </div>
            <button onClick={agregarRetiro} style={{ padding: '9px 18px', borderRadius: 9, background: 'linear-gradient(135deg,#277f57,#177a89)', border: 'none', color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              Guardar
            </button>
          </div>
        </div>
      )}

      {/* Gráficos + Proyección IGC */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>

        {/* Retiros vs Utilidad por mes */}
        <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: 18 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 4 }}>Retiros vs Utilidad por mes</div>
          <div style={{ display: 'flex', gap: 14, marginBottom: 14 }}>
            {[['#1f8a9b','Retiros'], ['#2e9e6b','Utilidad']].map(([c,l]) => (
              <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: tc.textFaint }}>
                <div style={{ width: 8, height: 8, borderRadius: 2, background: c }} />{l}
              </div>
            ))}
          </div>
          {calc.porMes.filter(m => m.totalRetiro > 0 || m.utilidad > 0).length === 0 ? (
            <div style={{ padding: '40px 0', textAlign: 'center', fontSize: 12, color: tc.textGhost }}>Sin datos aún</div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={calc.porMes} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#0d1c30' : '#e9eef5'} vertical={false} />
                <XAxis dataKey="mes" tick={{ fill: tc.textGhost, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: tc.textGhost, fontSize: 9 }} axisLine={false} tickLine={false}
                  tickFormatter={v => v >= 1e6 ? `$${(v/1e6).toFixed(1)}M` : v >= 1000 ? `$${(v/1000).toFixed(0)}K` : `$${v}`} />
                <Tooltip {...chartTT} formatter={v => [formatCLP(v)]} />
                <Bar dataKey="utilidad"    name="Utilidad" fill="#2e9e6b" radius={[3,3,0,0]} maxBarSize={24} />
                <Bar dataKey="totalRetiro" name="Retiros"  fill="#1f8a9b" radius={[3,3,0,0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Proyección IGC */}
        <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: 18 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 14 }}>Proyección IGC — Abril {currentYear + 1}</div>
          {[
            { label: regime === '14d8' ? 'Base IGC (RLI empresa)' : 'Base IGC (retiros efectivos)', val: calc.rentaBase, c: '#1f8a9b' },
            { label: `Tramo ${((calc.igcCalc?.tramo?.tasa||0)*100).toFixed(0)}% — IGC bruto`, val: calc.igcCalc?.impuesto||0, c: '#c9a14a' },
            { label: 'Menos: PPM abonados', val: -calc.ppmAnual, c: '#2e9e6b', neg: true },
            { label: calc.igcFinal > 0 ? 'IGC a pagar en abril' : 'Devolución proyectada', val: calc.igcFinal > 0 ? calc.igcFinal : calc.devolucionImpuesto, c: calc.igcFinal > 0 ? '#ef4444' : '#3fb985', big: true },
          ].map(({ label, val, c, neg, big }) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>
              <span style={{ fontSize: 12, color: tc.textFaint }}>{label}</span>
              <span style={{ fontSize: big ? 16 : 13, fontWeight: big ? 800 : 600, color: c, fontFamily: "'JetBrains Mono',monospace" }}>
                {neg ? `(${formatCLP(Math.abs(val))})` : formatCLP(val)}
              </span>
            </div>
          ))}
          <div style={{ marginTop: 14, padding: '10px 13px', borderRadius: 9, background: isDark ? 'rgba(31,138,155,0.06)' : 'rgba(238,242,255,0.5)', border: `1px solid ${isDark ? 'rgba(31,138,155,0.18)' : '#c7d2fe'}`, fontSize: 11.5, color: isDark ? '#7fc3ce' : '#3730a3', lineHeight: 1.6 }}>
            📅 Declaración en sii.cl hasta el <strong>30 de abril {currentYear + 1}</strong>.
            {calc.ppmAnual > 0 && <> PPM pagado ({formatCLP(calc.ppmAnual)}) se abona automáticamente.</>}
          </div>
        </div>
      </div>

      {/* Historial de retiros */}
      <Seccion titulo="Historial de retiros" subtitulo={`${retiros.length} retiro(s) registrado(s) — Total: ${formatCLP(calc.totalRetirado)}`} t={tc} isDark={isDark}>
        {retiros.length === 0 ? (
          <div style={{ padding: '24px 0', textAlign: 'center', fontSize: 12.5, color: tc.textGhost }}>
            Sin retiros registrados · Haz clic en "Registrar retiro" para agregar
          </div>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                    {['Fecha', 'Descripción', 'Categoría', 'Monto', ''].map(h => (
                      <th key={h} style={{ padding: '9px 14px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, textAlign: 'left', background: isDark ? '#06101e' : '#f8fafc' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...retiros].sort((a, b) => new Date(b.fecha) - new Date(a.fecha)).map(r => (
                    <tr key={r.id}
                      style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}`, transition: 'background .12s' }}
                      onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      <td style={{ padding: '10px 14px', fontSize: 12, color: tc.textFaint, fontFamily: "'JetBrains Mono',monospace" }}>{r.fecha}</td>
                      <td style={{ padding: '10px 14px', fontSize: 12.5, fontWeight: 500, color: tc.textPrimary }}>{r.descripcion}</td>
                      <td style={{ padding: '10px 14px' }}>
                        <span style={{ fontSize: 11.5, color: tc.textMuted, background: isDark ? '#0d1c30' : '#f1f5f9', padding: '2px 9px', borderRadius: 5 }}>{r.categoria}</span>
                      </td>
                      <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 700, color: '#1f8a9b', fontFamily: "'JetBrains Mono',monospace" }}>
                        {formatCLP(r.monto)}
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        <button onClick={() => eliminarRetiro(r.id)} style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 6, color: '#f87171', fontSize: 11, fontWeight: 600, cursor: 'pointer', padding: '3px 10px' }}>
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Pie totales */}
            <div style={{ padding: '10px 14px', borderTop: `1px solid ${tc.borderFaint}`, display: 'flex', justifyContent: 'flex-end', gap: 24 }}>
              {[
                ['Total retirado', formatCLP(calc.totalRetirado), '#1f8a9b'],
                ['RLI empresa', formatCLP(calc.rli), '#2e9e6b'],
                ['Disponible aún', formatCLP(Math.max(0, calc.rli - calc.totalRetirado)), semaforoColor],
              ].map(([l, v, c]) => (
                <div key={l} style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 10, color: tc.textGhost, marginBottom: 2 }}>{l}</div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: c, fontFamily: "'JetBrains Mono',monospace" }}>{v}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </Seccion>

      {/* Resumen tributario del dueño */}
      <Seccion titulo="Resumen tributario personal" subtitulo="Obligaciones del dueño como persona natural" defaultOpen={false} t={tc} isDark={isDark}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
          {[
            { label: 'PPM pagado en el año', val: calc.ppmAnual, desc: 'Abono automático al IGC de abril', c: '#2e9e6b' },
            { label: 'IGC estimado bruto', val: calc.igcCalc?.impuesto||0, desc: `Tramo ${((calc.igcCalc?.tramo?.tasa||0)*100).toFixed(0)}% — AT ${currentYear+1}`, c: '#c9a14a' },
            { label: calc.devolucionImpuesto > 0 ? 'Devolución esperada' : 'IGC neto a pagar', val: calc.devolucionImpuesto > 0 ? calc.devolucionImpuesto : calc.igcFinal, desc: 'En abril del año siguiente', c: calc.devolucionImpuesto > 0 ? '#3fb985' : '#ef4444' },
          ].map(({ label, val, desc, c }) => (
            <div key={label} style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 10, padding: '14px 16px', border: `1px solid ${tc.border}` }}>
              <div style={{ fontSize: 10, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }}>{label}</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: c, fontFamily: "'JetBrains Mono',monospace", marginBottom: 4 }}>{formatCLP(val)}</div>
              <div style={{ fontSize: 11, color: tc.textFaint }}>{desc}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 14, padding: '10px 14px', borderRadius: 9, background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.4)', border: `1px solid ${isDark?'rgba(245,158,11,0.18)':'#fcd34d'}`, fontSize: 11.5, color: isDark?'#d9b45e':'#92400e', lineHeight: 1.65 }}>
          <strong>Nota:</strong> Los valores son proyecciones basadas en datos actuales del sistema.
          La declaración definitiva puede variar según retiros adicionales, otras rentas personales, y ajustes del SII.
          Consulta con tu contador para la declaración final del F22 personal.
        </div>
      </Seccion>

      {showCatDrop && <div onClick={() => setShowCatDrop(false)} style={{ position: 'fixed', inset: 0, zIndex: 10 }} />}
    </div>
  )
}
