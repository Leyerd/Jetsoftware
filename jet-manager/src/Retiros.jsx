import { useState, useMemo } from 'react'
import {
  Wallet, Plus, Trash2, Info, DollarSign, Calendar, TrendingDown,
} from 'lucide-react'
import { MESES, MESES_FULL, formatCLP, normalizarRegimen } from './constants.js'
import { DARK } from './theme.js'
import { validateNumber, validateDate, sanitizeString } from './utils/validation.js'

// ─── AUDIT LEGAL ──────────────────────────────────────────────────
// Retiros del dueño (Art. 14 LIR):
//
// 14D8 (Transparente): No hay retiros formales — toda la RLI se atribuye
//   al dueño y tributa con IGC, independiente de si retiró o no.
//   Los retiros registrados aquí son informativos (flujo de caja).
//
// 14D3 (ProPyme General): Los retiros efectivos tributan con IGC hasta
//   el límite de las utilidades acumuladas (RAI). Retiros sobre RAI
//   se imputan a REX (rentas exentas) y no tributan.
//
// 14A (Régimen General): Similar a 14D3 — retiros efectivos tributan
//   con IGC, con crédito parcial de IDPC (65%).
//
// IMPORTANTE: El registro de retiros es obligatorio para 14D3 y 14A
// para el correcto cálculo del IGC personal y los registros RAI/SAC/REX.

const errorMsgStyle = { fontSize: 11, color: '#ef4444', marginTop: 3 }

function RetInput({ label, value, onChange, placeholder, type = 'text', hint, tc, disabled = false, error }) {
  return (
    <div>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>{label}</div>
      <input
        type={type} value={value} placeholder={placeholder} disabled={disabled}
        onChange={e => onChange(e.target.value)}
        style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: `1px solid ${error ? '#ef4444' : tc.borderInput}`, background: disabled ? tc.bgPanel : tc.bgInput, color: tc.textPrimary, fontSize: 13, outline: 'none', fontFamily: type === 'number' ? "'JetBrains Mono',monospace" : "'Plus Jakarta Sans',sans-serif", boxSizing: 'border-box', cursor: disabled ? 'not-allowed' : 'text' }}
        onFocus={e => { if (!disabled) e.target.style.borderColor = '#3b82f6' }}
        onBlur={e  => { e.target.style.borderColor = error ? '#ef4444' : tc.borderInput }}
      />
      {error && <div style={errorMsgStyle}>{error}</div>}
      {hint && !error && <div style={{ fontSize: 10, color: tc.textGhost, marginTop: 3 }}>{hint}</div>}
    </div>
  )
}

export default function Retiros({ data, currentYear, onDataChange, t, isDark }) {
  const tc     = t || DARK
  const regime = normalizarRegimen(data.regime)
  const retiros = data.retiros_dueno || []

  const [showForm, setShowForm] = useState(false)
  const [filtroMes, setFiltroMes] = useState(0)
  const [form, setForm] = useState({
    monto: '', fecha: new Date().toISOString().split('T')[0],
    descripcion: '', medioPago: 'transferencia',
  })
  const [formErrors, setFormErrors] = useState({})

  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const agregar = () => {
    const errs = {}
    const montoVal = validateNumber(form.monto, { min: 1, required: true, label: 'Monto' })
    if (!montoVal.valid) errs.monto = montoVal.error
    const fechaVal = validateDate(form.fecha, { required: true, notFuture: true, label: 'Fecha' })
    if (!fechaVal.valid) errs.fecha = fechaVal.error
    if (Object.keys(errs).length) { setFormErrors(errs); return }
    setFormErrors({})
    const nuevo = {
      id: Math.max(0, ...retiros.map(r => r.id || 0)) + 1,
      monto: parseFloat(form.monto),
      fecha: form.fecha,
      descripcion: sanitizeString(form.descripcion.trim()),
      medioPago: form.medioPago,
    }
    onDataChange({ ...data, retiros_dueno: [...retiros, nuevo] })
    setForm({ monto: '', fecha: new Date().toISOString().split('T')[0], descripcion: '', medioPago: 'transferencia' })
    setShowForm(false)
  }

  const eliminar = (id) => onDataChange({ ...data, retiros_dueno: retiros.filter(r => r.id !== id) })

  const calc = useMemo(() => {
    const totalRetiros = retiros.reduce((a, r) => a + (r.monto ?? 0), 0)
    const porMes = MESES.map((_, i) => {
      const del_mes = retiros.filter(r => new Date(r.fecha + 'T12:00:00').getMonth() === i)
      return {
        mes: i + 1,
        monto: del_mes.reduce((a, r) => a + (r.monto ?? 0), 0),
        n: del_mes.length,
      }
    })
    return { totalRetiros, porMes, count: retiros.length }
  }, [retiros])

  const registrosFiltrados = filtroMes === 0
    ? [...retiros].sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
    : retiros
        .filter(r => new Date(r.fecha + 'T12:00:00').getMonth() === filtroMes - 1)
        .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))

  const cardStyle = { background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14 }

  const es14d8 = regime === '14d8'

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 21, fontWeight: 800, color: tc.textPrimary, letterSpacing: -0.5, marginBottom: 4 }}>
            Retiros del Dueño
          </h1>
          <p style={{ fontSize: 12.5, color: tc.textFaint }}>
            {currentYear} · {es14d8 ? 'Informativo (14D8 Transparente — toda la RLI se atribuye)' : 'Base imponible IGC — Art. 14 LIR'}
          </p>
        </div>
        <button onClick={() => setShowForm(!showForm)} style={{
          display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 10,
          background: 'linear-gradient(135deg,#1d4ed8,#0891b2)', border: 'none',
          color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
          onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
          onMouseLeave={e => e.currentTarget.style.opacity = '1'}>
          <Plus size={14} /> Registrar retiro
        </button>
      </div>

      {/* Banner educativo */}
      <div style={{ background: isDark ? 'rgba(99,102,241,0.06)' : 'rgba(238,242,255,0.5)', border: `1px solid ${isDark ? 'rgba(99,102,241,0.2)' : '#c7d2fe'}`, borderRadius: 10, padding: '11px 15px', marginBottom: 16, fontSize: 12, color: isDark ? '#a5b4fc' : '#3730a3', lineHeight: 1.7 }}>
        <strong>¿Cómo funcionan los retiros en tu EIRL?</strong><br/>
        {es14d8
          ? <>En el régimen <strong>14D8 Transparente</strong>, toda la RLI se atribuye directamente al dueño para efectos del IGC, independiente de si hizo retiros efectivos o no. Los retiros aquí son <strong>informativos</strong> para control de flujo de caja.</>
          : <>En los regímenes <strong>14D3/14A</strong>, los retiros efectivos del dueño son los que tributan con IGC personal. Se imputan primero al <strong>RAI</strong> (utilidades acumuladas) y luego al <strong>REX</strong> (rentas exentas). Es fundamental registrar todos los retiros para que F22 calcule correctamente el IGC y los registros RAI/SAC/REX.</>
        }
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 13, marginBottom: 16 }}>
        {[
          { label: 'Total retirado', val: calc.totalRetiros, c: '#6366f1', icon: DollarSign, sub: `${calc.count} retiro${calc.count !== 1 ? 's' : ''} en el año` },
          { label: 'Promedio mensual', val: calc.count > 0 ? Math.round(calc.totalRetiros / 12) : 0, c: '#f59e0b', icon: TrendingDown, sub: 'Sobre los 12 meses del año' },
          { label: 'Mes con mayor retiro', val: Math.max(...calc.porMes.map(m => m.monto)), c: '#10b981', icon: Calendar, sub: calc.porMes.reduce((best, m) => m.monto > best.monto ? m : best, { monto: 0, mes: 0 }).mes > 0 ? MESES_FULL[calc.porMes.reduce((best, m) => m.monto > best.monto ? m : best, { monto: 0, mes: 0 }).mes - 1] : '—' },
        ].map(({ label, val, c, icon: Ic, sub }) => (
          <div key={label} style={{ ...cardStyle, padding: '16px 18px', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: -16, right: -16, width: 60, height: 60, borderRadius: '50%', background: c + '09' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9 }}>{label}</span>
              <div style={{ width: 26, height: 26, borderRadius: 7, background: c + '16', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Ic size={13} color={c} />
              </div>
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace", marginBottom: 4 }}>
              {formatCLP(val)}
            </div>
            <div style={{ fontSize: 10.5, color: tc.textFaint }}>{sub}</div>
          </div>
        ))}
      </div>

      {/* Formulario */}
      {showForm && (
        <div style={{ ...cardStyle, padding: 20, marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: tc.textPrimary, marginBottom: 14 }}>Nuevo retiro</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.5fr 1fr', gap: 12, marginBottom: 12 }}>
            <RetInput label="Monto (CLP) *" value={form.monto}
              onChange={v => { setF('monto', v); setFormErrors(e => ({ ...e, monto: null })) }}
              placeholder="500.000" type="number" tc={tc} error={formErrors.monto} />
            <RetInput label="Fecha *" value={form.fecha}
              onChange={v => { setF('fecha', v); setFormErrors(e => ({ ...e, fecha: null })) }}
              type="date" tc={tc} error={formErrors.fecha} />
            <RetInput label="Descripción" value={form.descripcion}
              onChange={v => setF('descripcion', v)}
              placeholder="Ej: Retiro mensual, dividendo, etc." tc={tc} />
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Medio de pago</div>
              <select value={form.medioPago} onChange={e => setF('medioPago', e.target.value)}
                style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: `1px solid ${tc.borderInput}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 13, outline: 'none', boxSizing: 'border-box' }}>
                <option value="transferencia">Transferencia</option>
                <option value="efectivo">Efectivo</option>
                <option value="cheque">Cheque</option>
                <option value="otro">Otro</option>
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={agregar} style={{
              padding: '9px 22px', borderRadius: 8,
              background: 'linear-gradient(135deg,#1d4ed8,#0891b2)', border: 'none',
              color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
              Guardar
            </button>
            <button onClick={() => { setShowForm(false); setFormErrors({}) }} style={{
              padding: '9px 18px', borderRadius: 8,
              background: tc.bgPanel, border: `1px solid ${tc.border}`,
              color: tc.textSecond, fontSize: 13, cursor: 'pointer' }}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Filtro mes */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <span style={{ fontSize: 11, color: tc.textFaint, fontWeight: 600 }}>Filtrar:</span>
        <select value={filtroMes} onChange={e => setFiltroMes(Number(e.target.value))}
          style={{ padding: '5px 10px', borderRadius: 7, border: `1px solid ${tc.borderInput}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 12, outline: 'none' }}>
          <option value={0}>Todos los meses</option>
          {MESES_FULL.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
        </select>
        <span style={{ fontSize: 11, color: tc.textGhost, marginLeft: 4 }}>
          {registrosFiltrados.length} registro{registrosFiltrados.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Tabla */}
      {registrosFiltrados.length === 0 ? (
        <div style={{ ...cardStyle, padding: '40px 20px', textAlign: 'center' }}>
          <Wallet size={32} color={tc.textGhost} style={{ marginBottom: 10, opacity: 0.5 }} />
          <p style={{ color: tc.textFaint, fontSize: 13 }}>No hay retiros registrados{filtroMes > 0 ? ` en ${MESES_FULL[filtroMes - 1]}` : ''}</p>
          <p style={{ color: tc.textGhost, fontSize: 11, marginTop: 4 }}>Haz clic en "Registrar retiro" para agregar uno</p>
        </div>
      ) : (
        <div style={{ ...cardStyle, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr style={{ background: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)' }}>
                {['Fecha', 'Monto', 'Descripción', 'Medio', ''].map(h => (
                  <th key={h} style={{ padding: '10px 14px', textAlign: h === 'Monto' ? 'right' : 'left', fontWeight: 700, fontSize: 10, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, borderBottom: `1px solid ${tc.border}` }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {registrosFiltrados.map(r => (
                <tr key={r.id} style={{ borderBottom: `1px solid ${tc.border}` }}
                  onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.01)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                  <td style={{ padding: '10px 14px', color: tc.textSecond }}>{r.fecha}</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: "'JetBrains Mono',monospace", fontWeight: 700, color: '#f87171' }}>
                    {formatCLP(r.monto)}
                  </td>
                  <td style={{ padding: '10px 14px', color: tc.textFaint }}>{r.descripcion || '—'}</td>
                  <td style={{ padding: '10px 14px', color: tc.textGhost, fontSize: 11 }}>{r.medioPago || 'transferencia'}</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                    <button onClick={() => eliminar(r.id)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, borderRadius: 6 }}
                      title="Eliminar retiro">
                      <Trash2 size={13} color="#f87171" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Resumen por mes */}
      {retiros.length > 0 && (
        <div style={{ ...cardStyle, padding: 16, marginTop: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, marginBottom: 12 }}>Retiros por mes</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 8 }}>
            {calc.porMes.map((m, i) => (
              <div key={i} style={{ background: m.monto > 0 ? (isDark ? 'rgba(99,102,241,0.08)' : 'rgba(238,242,255,0.7)') : tc.bgPanel, border: `1px solid ${m.monto > 0 ? (isDark ? 'rgba(99,102,241,0.2)' : '#c7d2fe') : tc.border}`, borderRadius: 8, padding: '8px 10px', textAlign: 'center' }}>
                <div style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 600, marginBottom: 3 }}>{MESES[i]}</div>
                <div style={{ fontSize: 12, fontWeight: 700, color: m.monto > 0 ? tc.textPrimary : tc.textGhost, fontFamily: "'JetBrains Mono',monospace" }}>
                  {m.monto > 0 ? formatCLP(m.monto) : '—'}
                </div>
                {m.n > 0 && <div style={{ fontSize: 9, color: tc.textFaint, marginTop: 2 }}>{m.n} retiro{m.n > 1 ? 's' : ''}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Info fiscal */}
      {!es14d8 && retiros.length > 0 && (
        <div style={{ ...cardStyle, padding: 14, marginTop: 14, fontSize: 11.5, color: tc.textFaint, lineHeight: 1.7 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <Info size={14} color="#6366f1" style={{ marginTop: 2, flexShrink: 0 }} />
            <div>
              <strong style={{ color: tc.textSecond }}>Efecto tributario:</strong> Los {formatCLP(calc.totalRetiros)} retirados se imputarán primero al <strong>RAI</strong> (utilidades acumuladas con impuesto pendiente) y tributarán con IGC. El exceso sobre RAI se imputa a <strong>REX</strong> (libre de impuesto). Revisa el detalle en <em>Form. 22 → Dueño</em>.
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
