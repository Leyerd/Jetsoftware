import { useState, useMemo } from 'react'
import {
  Users, Plus, Trash2, FileText, Info, ChevronDown,
  CheckCircle2, AlertCircle, DollarSign, Calendar,
} from 'lucide-react'
import { MESES, MESES_FULL, formatCLP, normalizarRegimen, tasaRetencionHonorarios } from './constants.js'
import { DARK } from './theme.js'
import { validateNumber, validateDate, validarRUT, formatRUT, errorMsgStyle } from './utils/validation.js'

// ─── AUDIT LEGAL ──────────────────────────────────────────────────
// Honorarios pagados a personas naturales (boletas de honorarios):
//
// RETENCIÓN: Tasa progresiva Ley 21.133 (ver tasaRetencionHonorarios en constants.js)
//   La empresa retiene el % y lo paga al SII en el F29 del mes (Cód. 151).
//
// GASTO DEDUCIBLE: El monto BRUTO (antes de retención) es gasto deducible de la RLI.
//   En ProPyme (14D3 y 14D8): deducible al momento del pago (flujo de caja).
//   En 14A: deducible cuando devengado, con o sin pago.
//
// DJ 1879: Se declara antes del 27 de marzo del año siguiente.
//   Informa a cada prestador con su RUT, nombre, monto bruto, retención.
//   El SII la pre-llena en la propuesta F22 del prestador.
//
// IMPORTANTE: No confundir con sueldos (relación laboral) → esos van a DJ 1887.

// Tasa dinámica por año — se usa tasaRetencionHonorarios(año) de constants.js

// formatRUT y validarRUT importados desde utils/validation.js
const fmtRUT = formatRUT

// ─── Componente input estable (fuera del render) ───────────────────
function HonInput({ label, value, onChange, placeholder, type = 'text', hint, tc, disabled = false }) {
  return (
    <div>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>{label}</div>
      <input
        type={type} value={value} placeholder={placeholder} disabled={disabled}
        onChange={e => onChange(e.target.value)}
        style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: `1px solid ${tc.borderInput}`, background: disabled ? tc.bgPanel : tc.bgInput, color: tc.textPrimary, fontSize: 13, outline: 'none', fontFamily: type === 'number' ? "'JetBrains Mono',monospace" : "'Plus Jakarta Sans',sans-serif", boxSizing: 'border-box', cursor: disabled ? 'not-allowed' : 'text' }}
        onFocus={e => { if (!disabled) e.target.style.borderColor = '#3b82f6' }}
        onBlur={e  => { e.target.style.borderColor = tc.borderInput }}
      />
      {hint && <div style={{ fontSize: 10, color: tc.textGhost, marginTop: 3 }}>{hint}</div>}
    </div>
  )
}

export default function Honorarios({ data, currentYear, onDataChange, t, isDark }) {
  const tc     = t || DARK
  const regime = normalizarRegimen(data.regime)

  const honorarios = data.honorarios || []

  // ── Estado formulario ──────────────────────────────────────────
  const [showForm, setShowForm] = useState(false)
  const [filtroMes, setFiltroMes] = useState(0)  // 0 = todos
  const [form, setForm] = useState({
    proveedor: '', rut: '', descripcion: '',
    monto: '', fecha: new Date().toISOString().split('T')[0],
  })

  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const [formErrors, setFormErrors] = useState({})

  const agregar = () => {
    const errs = {}
    if (!form.proveedor.trim()) errs.proveedor = 'Nombre del prestador es obligatorio'
    const montoVal = validateNumber(form.monto, { min: 1, required: true, label: 'Monto bruto' })
    if (!montoVal.valid) errs.monto = montoVal.error
    const fechaVal = validateDate(form.fecha, { required: true, notFuture: true, label: 'Fecha' })
    if (!fechaVal.valid) errs.fecha = fechaVal.error
    if (form.rut && form.rut.length > 3 && !validarRUT(form.rut).valid) errs.rut = validarRUT(form.rut).error
    if (Object.keys(errs).length) { setFormErrors(errs); return }
    setFormErrors({})
    const monto    = parseFloat(form.monto)
    const ret      = Math.round(monto * tasaRetencionHonorarios(currentYear))
    const nuevo    = {
      id: Math.max(0, ...honorarios.map(h => h.id || 0)) + 1,
      proveedor:   form.proveedor.trim(),
      rut:         form.rut.trim(),
      descripcion: form.descripcion.trim(),
      monto,
      retencion:   ret,
      neto:        monto - ret,
      fecha:       form.fecha,
    }
    onDataChange({ ...data, honorarios: [...honorarios, nuevo] })
    setForm({ proveedor: '', rut: '', descripcion: '', monto: '', fecha: new Date().toISOString().split('T')[0] })
    setShowForm(false)
  }

  const eliminar = (id) => onDataChange({ ...data, honorarios: honorarios.filter(h => h.id !== id) })

  // ── Cálculos ──────────────────────────────────────────────────
  const calc = useMemo(() => {
    const totalBruto    = honorarios.reduce((a, h) => a + (h.monto || 0), 0)
    const totalRet      = honorarios.reduce((a, h) => a + (h.retencion || 0), 0)
    const totalNeto     = totalBruto - totalRet
    // Por mes
    const porMes        = MESES.map((_, i) => {
      const del_mes = honorarios.filter(h => new Date(h.fecha + 'T12:00:00').getMonth() === i)
      return {
        mes: i + 1,
        bruto: del_mes.reduce((a, h) => a + (h.monto || 0), 0),
        ret:   del_mes.reduce((a, h) => a + (h.retencion || 0), 0),
        n:     del_mes.length,
      }
    })
    // Por prestador (para DJ 1879)
    const porPrestador  = Object.values(
      honorarios.reduce((acc, h) => {
        const k = h.rut || h.proveedor
        if (!acc[k]) acc[k] = { proveedor: h.proveedor, rut: h.rut, bruto: 0, ret: 0, n: 0 }
        acc[k].bruto += h.monto || 0
        acc[k].ret   += h.retencion || 0
        acc[k].n++
        return acc
      }, {})
    ).sort((a, b) => b.bruto - a.bruto)

    return { totalBruto, totalRet, totalNeto, porMes, porPrestador }
  }, [honorarios])

  // ── Registros filtrados ────────────────────────────────────────
  const registrosFiltrados = filtroMes === 0
    ? [...honorarios].sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
    : honorarios
        .filter(h => new Date(h.fecha + 'T12:00:00').getMonth() === filtroMes - 1)
        .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))

  const cardStyle = { background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14 }

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 21, fontWeight: 800, color: tc.textPrimary, letterSpacing: -0.5, marginBottom: 4 }}>
            Honorarios Pagados
          </h1>
          <p style={{ fontSize: 12.5, color: tc.textFaint }}>
            {currentYear} · Retención {(tasaRetencionHonorarios(currentYear)*100).toFixed(2)}% (Ley 21.133) · Gasto deducible de RLI · DJ 1879 (vence 27/3/{currentYear + 1})
          </p>
        </div>
        <button onClick={() => setShowForm(!showForm)} style={{
          display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 10,
          background: 'linear-gradient(135deg,#1d4ed8,#0891b2)', border: 'none',
          color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
          onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
          onMouseLeave={e => e.currentTarget.style.opacity = '1'}>
          <Plus size={14} /> Registrar honorario
        </button>
      </div>

      {/* Banner educativo */}
      <div style={{ background: isDark ? 'rgba(99,102,241,0.06)' : 'rgba(238,242,255,0.5)', border: `1px solid ${isDark ? 'rgba(99,102,241,0.2)' : '#c7d2fe'}`, borderRadius: 10, padding: '11px 15px', marginBottom: 16, fontSize: 12, color: isDark ? '#a5b4fc' : '#3730a3', lineHeight: 1.7 }}>
        <strong>¿Cómo funcionan los honorarios en tu EIRL?</strong><br/>
        Cuando pagas una boleta de honorarios a un profesional o freelancer, debes <strong>retener el {(tasaRetencionHonorarios(currentYear)*100).toFixed(2)}%</strong> y pagarlo al SII en tu F29 del mes (Cód. 151). El prestador recibe el {(100 - tasaRetencionHonorarios(currentYear)*100).toFixed(2)}%. El monto <strong>bruto completo</strong> es gasto deducible de tu RLI — reduce tu utilidad e impuesto a la renta. Al final del año debes presentar la <strong>DJ 1879</strong> (27 de marzo) informando a cada prestador.
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 13, marginBottom: 16 }}>
        {[
          { label: 'Total bruto pagado', val: calc.totalBruto, c: '#6366f1', icon: DollarSign, sub: `Gasto deducible anual de la RLI` },
          { label: `Retención total (${(tasaRetencionHonorarios(currentYear)*100).toFixed(2)}%)`, val: calc.totalRet, c: '#f87171', icon: AlertCircle, sub: `Pagado al SII vía F29 mensual` },
          { label: 'Neto pagado a prestadores', val: calc.totalNeto, c: '#10b981', icon: Users, sub: `Lo que recibieron efectivamente` },
          { label: 'Prestadores distintos', val: calc.porPrestador.length, c: '#f59e0b', icon: FileText, sub: `Figurarán en tu DJ 1879`, num: true },
        ].map(({ label, val, c, icon: Ic, sub, num }) => (
          <div key={label} style={{ ...cardStyle, padding: '16px 18px', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: -16, right: -16, width: 60, height: 60, borderRadius: '50%', background: c + '09' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9 }}>{label}</span>
              <div style={{ width: 26, height: 26, borderRadius: 7, background: c + '16', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Ic size={13} color={c} />
              </div>
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace", marginBottom: 4 }}>
              {num ? val : formatCLP(val)}
            </div>
            <div style={{ fontSize: 10.5, color: tc.textFaint }}>{sub}</div>
          </div>
        ))}
      </div>

      {/* Formulario */}
      {showForm && (
        <div style={{ ...cardStyle, padding: 20, marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: tc.textPrimary, marginBottom: 14 }}>Nuevo honorario pagado</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr 1fr', gap: 12, marginBottom: 12 }}>
            <div>
              <HonInput label="Nombre del prestador *" value={form.proveedor}
                onChange={v => { setF('proveedor', v); setFormErrors(e => ({ ...e, proveedor: null })) }} placeholder="Nombre y apellido" tc={tc} />
              {formErrors.proveedor && <div style={errorMsgStyle}>{formErrors.proveedor}</div>}
            </div>
            <div>
              <HonInput label="RUT del prestador" value={form.rut}
                onChange={v => { setF('rut', fmtRUT(v)); setFormErrors(e => ({ ...e, rut: null })) }} placeholder="12.345.678-9" tc={tc}
                hint="Necesario para DJ 1879" />
              {formErrors.rut && <div style={errorMsgStyle}>{formErrors.rut}</div>}
            </div>
            <div>
              <HonInput label="Monto bruto (CLP) *" value={form.monto} type="number"
                onChange={v => { setF('monto', v); setFormErrors(e => ({ ...e, monto: null })) }} placeholder="500000" tc={tc}
                hint={form.monto ? `Retención: ${formatCLP(Math.round(parseFloat(form.monto || 0) * tasaRetencionHonorarios(currentYear)))} (${(tasaRetencionHonorarios(currentYear)*100).toFixed(2)}%) · Neto: ${formatCLP(Math.round(parseFloat(form.monto || 0) * (1 - tasaRetencionHonorarios(currentYear))))}` : 'Monto total de la boleta'} />
              {formErrors.monto && <div style={errorMsgStyle}>{formErrors.monto}</div>}
            </div>
            <HonInput label="Fecha de pago" value={form.fecha} type="date"
              onChange={v => setF('fecha', v)} placeholder="" tc={tc} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr auto', gap: 12, alignItems: 'end' }}>
            <HonInput label="Descripción del servicio" value={form.descripcion}
              onChange={v => setF('descripcion', v)} placeholder="Ej: Diseño de logo, consultoría, etc." tc={tc} />
            <button onClick={agregar} style={{
              padding: '10px 22px', borderRadius: 9, background: 'linear-gradient(135deg,#059669,#0891b2)',
              border: 'none', color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              Guardar
            </button>
          </div>
        </div>
      )}

      {/* Resumen mensual + Registro */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.8fr', gap: 14, marginBottom: 14 }}>

        {/* Por mes */}
        <div style={cardStyle}>
          <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Retención mensual</div>
            <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Monto a pagar al SII cada mes en el F29</div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                  {['Mes', 'Bruto', `Retención (${(tasaRetencionHonorarios(currentYear)*100).toFixed(2)}%)`, 'N°'].map(h => (
                    <th key={h} style={{ padding: '8px 12px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.7, textAlign: 'left', background: isDark ? '#06101e' : '#f8fafc' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {calc.porMes.filter(m => m.bruto > 0).map(m => (
                  <tr key={m.mes} style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}` }}>
                    <td style={{ padding: '8px 12px', fontSize: 12.5, color: tc.textPrimary }}>{MESES[m.mes - 1]}</td>
                    <td style={{ padding: '8px 12px', fontSize: 12, color: tc.textMuted, fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(m.bruto)}</td>
                    <td style={{ padding: '8px 12px', fontSize: 12.5, fontWeight: 700, color: '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(m.ret)}</td>
                    <td style={{ padding: '8px 12px', fontSize: 12, color: tc.textMuted }}>{m.n}</td>
                  </tr>
                ))}
                {calc.porMes.every(m => m.bruto === 0) && (
                  <tr><td colSpan={4} style={{ padding: '20px', textAlign: 'center', fontSize: 12, color: tc.textGhost }}>Sin honorarios registrados</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Historial de pagos */}
        <div style={cardStyle}>
          <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Historial de pagos</div>
              <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>{registrosFiltrados.length} registro(s)</div>
            </div>
            {/* Filtro mes */}
            <select
              value={filtroMes}
              onChange={e => setFiltroMes(Number(e.target.value))}
              style={{ padding: '5px 10px', borderRadius: 7, border: `1px solid ${tc.border}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 12, cursor: 'pointer', outline: 'none' }}>
              <option value={0}>Todos los meses</option>
              {MESES_FULL.map((m, i) => (
                <option key={i} value={i + 1}>{m}</option>
              ))}
            </select>
          </div>
          {registrosFiltrados.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', fontSize: 12.5, color: tc.textGhost }}>
              Sin registros {filtroMes > 0 ? `en ${MESES_FULL[filtroMes - 1]}` : ''}
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                    {['Fecha', 'Prestador', 'Bruto', `Ret. ${(tasaRetencionHonorarios(currentYear)*100).toFixed(2)}%`, 'Neto pagado', ''].map(h => (
                      <th key={h} style={{ padding: '8px 12px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.7, textAlign: 'left', background: isDark ? '#06101e' : '#f8fafc' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {registrosFiltrados.map(h => (
                    <tr key={h.id} style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}` }}
                      onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      <td style={{ padding: '9px 12px', fontSize: 11.5, color: tc.textFaint, fontFamily: "'JetBrains Mono',monospace" }}>{h.fecha}</td>
                      <td style={{ padding: '9px 12px' }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, color: tc.textPrimary }}>{h.proveedor}</div>
                        {h.rut && <div style={{ fontSize: 10.5, color: tc.textGhost }}>{h.rut}</div>}
                        {h.descripcion && <div style={{ fontSize: 10.5, color: tc.textFaint, fontStyle: 'italic' }}>{h.descripcion}</div>}
                      </td>
                      <td style={{ padding: '9px 12px', fontSize: 12.5, fontWeight: 600, color: '#6366f1', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(h.monto)}</td>
                      <td style={{ padding: '9px 12px', fontSize: 12.5, fontWeight: 700, color: '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(h.retencion)}</td>
                      <td style={{ padding: '9px 12px', fontSize: 12.5, color: '#10b981', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(h.neto)}</td>
                      <td style={{ padding: '9px 12px' }}>
                        <button onClick={() => eliminar(h.id)} style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 6, color: '#f87171', fontSize: 11, cursor: 'pointer', padding: '3px 10px' }}>
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {/* Pie */}
          {calc.totalBruto > 0 && (
            <div style={{ padding: '10px 14px', borderTop: `1px solid ${tc.borderFaint}`, display: 'flex', justifyContent: 'flex-end', gap: 24 }}>
              {[
                ['Gasto deducible (bruto)', formatCLP(calc.totalBruto), '#6366f1'],
                ['Retención total al SII', formatCLP(calc.totalRet), '#f87171'],
              ].map(([l, v, c]) => (
                <div key={l} style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 10, color: tc.textGhost, marginBottom: 2 }}>{l}</div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: c, fontFamily: "'JetBrains Mono',monospace" }}>{v}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Impacto en RLI */}
      <div style={{ ...cardStyle, padding: 18, marginBottom: 14 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 4 }}>Impacto en tu Renta Líquida Imponible (RLI)</div>
        <div style={{ fontSize: 11, color: tc.textFaint, marginBottom: 14 }}>Los honorarios brutos se descuentan directamente de las utilidades — reducen tu IDPC y tu IGC personal</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
          {[
            { label: 'Sin honorarios', rli: null, nota: 'RLI base desde ventas − costos − gastos' },
            { label: 'Honorarios deducibles', val: calc.totalBruto, nota: `${honorarios.length} pago(s) × monto bruto completo` },
            { label: 'Ahorro tributario estimado', val: regime === '14a' ? Math.round(calc.totalBruto * 0.27) : Math.round(calc.totalBruto * (regime === '14d3' ? 0.125 : 0.35)), nota: regime === '14a' ? 'IDPC 27% sobre el gasto deducido' : regime === '14d3' ? 'IDPC 12,5% ahorrado' : 'IGC estimado ahorrado (tasa 35%)' },
          ].map(({ label, val, nota }) => (
            <div key={label} style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 10, padding: '13px 15px', border: `1px solid ${tc.border}` }}>
              <div style={{ fontSize: 10, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 7 }}>{label}</div>
              {val !== undefined ? (
                <div style={{ fontSize: 20, fontWeight: 800, color: '#34d399', fontFamily: "'JetBrains Mono',monospace", marginBottom: 4 }}>−{formatCLP(val)}</div>
              ) : (
                <div style={{ fontSize: 13, color: tc.textMuted, marginBottom: 4 }}>Calculado en Contabilidad</div>
              )}
              <div style={{ fontSize: 11, color: tc.textFaint, lineHeight: 1.5 }}>{nota}</div>
            </div>
          ))}
        </div>
      </div>

      {/* DJ 1879 Preview */}
      <div style={cardStyle}>
        <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>📋 Borrador DJ 1879 — Declaración de Honorarios</div>
          <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Plazo: 27 de marzo de {currentYear + 1} · Se declara en sii.cl → Declaraciones Juradas → DJ 1879</div>
        </div>
        <div style={{ padding: '14px 18px' }}>
          <div style={{ background: isDark ? 'rgba(16,185,129,0.06)' : 'rgba(209,250,229,0.4)', border: `1px solid ${isDark ? 'rgba(16,185,129,0.2)' : '#6ee7b7'}`, borderRadius: 9, padding: '10px 14px', marginBottom: 14, fontSize: 12, color: isDark ? '#34d399' : '#065f46', lineHeight: 1.6 }}>
            La DJ 1879 informa al SII todos los honorarios pagados a personas naturales durante el año. Con esta información, el SII pre-llena la declaración de renta del prestador. Debes declarar aunque el monto sea pequeño.
          </div>
          {calc.porPrestador.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', fontSize: 12.5, color: tc.textGhost }}>
              Sin prestadores registrados — agrega honorarios para ver el borrador
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                  {['Prestador', 'RUT', 'Total bruto', `Retención ${(tasaRetencionHonorarios(currentYear)*100).toFixed(2)}%`, 'Neto pagado', 'Pagos'].map(h => (
                    <th key={h} style={{ padding: '9px 12px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.7, textAlign: 'left', background: isDark ? '#06101e' : '#f8fafc' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {calc.porPrestador.map((p, i) => (
                  <tr key={i} style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}` }}>
                    <td style={{ padding: '10px 12px', fontSize: 12.5, fontWeight: 600, color: tc.textPrimary }}>{p.proveedor}</td>
                    <td style={{ padding: '10px 12px', fontSize: 12, color: p.rut ? tc.textMuted : '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>
                      {p.rut || <span style={{ fontSize: 11, fontStyle: 'italic' }}>⚠ Sin RUT</span>}
                    </td>
                    <td style={{ padding: '10px 12px', fontSize: 12.5, fontWeight: 700, color: '#6366f1', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(p.bruto)}</td>
                    <td style={{ padding: '10px 12px', fontSize: 12.5, fontWeight: 700, color: '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(p.ret)}</td>
                    <td style={{ padding: '10px 12px', fontSize: 12.5, color: '#10b981', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(p.bruto - p.ret)}</td>
                    <td style={{ padding: '10px 12px', fontSize: 12, color: tc.textMuted }}>{p.n}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop: `2px solid ${tc.border}`, background: isDark ? '#06101e' : '#f8fafc' }}>
                  <td colSpan={2} style={{ padding: '10px 12px', fontSize: 12, fontWeight: 700, color: tc.textPrimary }}>TOTAL DJ 1879</td>
                  <td style={{ padding: '10px 12px', fontSize: 13, fontWeight: 800, color: '#6366f1', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(calc.totalBruto)}</td>
                  <td style={{ padding: '10px 12px', fontSize: 13, fontWeight: 800, color: '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(calc.totalRet)}</td>
                  <td style={{ padding: '10px 12px', fontSize: 13, fontWeight: 800, color: '#10b981', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(calc.totalNeto)}</td>
                  <td style={{ padding: '10px 12px', fontSize: 12, color: tc.textMuted }}>{honorarios.length}</td>
                </tr>
              </tfoot>
            </table>
          )}
          {calc.porPrestador.some(p => !p.rut) && (
            <div style={{ marginTop: 12, padding: '9px 13px', background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, fontSize: 12, color: '#f87171' }}>
              ⚠ Algunos prestadores no tienen RUT registrado. El RUT es obligatorio en la DJ 1879 — agrégalo editando los registros.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
