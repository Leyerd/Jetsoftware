import { useState, useMemo } from 'react'
import {
  Plus, X, Save, Edit2, Trash2, Receipt, Search, Filter,
  DollarSign, FileText, CheckCircle2, AlertCircle, Calendar,
  ChevronDown, TrendingDown, BarChart3,
} from 'lucide-react'
import { formatCLP, MESES_FULL, CATEGORIAS_GASTOS } from './constants.js'
import { DARK } from './theme.js'
import { validateNumber, validateDate, sanitizeString } from './utils/validation.js'

// ─── Input reutilizable ────────────────────────────────────────────
function GastoInput({ label, value, onChange, placeholder, type = 'text', hint, tc, disabled = false, required = false }) {
  return (
    <div>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>
        {label}{required && <span style={{ color: '#ef4444', marginLeft: 2 }}>*</span>}
      </div>
      <input
        type={type} value={value} placeholder={placeholder} disabled={disabled}
        onChange={e => onChange(e.target.value)}
        style={{
          width: '100%', padding: '9px 12px', borderRadius: 8,
          border: `1px solid ${tc.borderInput}`, background: disabled ? tc.bgPanel : tc.bgInput,
          color: tc.textPrimary, fontSize: 13, outline: 'none',
          fontFamily: type === 'number' ? "'JetBrains Mono',monospace" : "'Plus Jakarta Sans',sans-serif",
          boxSizing: 'border-box', cursor: disabled ? 'not-allowed' : 'text',
        }}
        onFocus={e => { if (!disabled) e.target.style.borderColor = '#3b82f6' }}
        onBlur={e => { e.target.style.borderColor = tc.borderInput }}
      />
      {hint && <div style={{ fontSize: 10, color: tc.textGhost, marginTop: 3 }}>{hint}</div>}
    </div>
  )
}

// ─── Select reutilizable ───────────────────────────────────────────
function GastoSelect({ label, value, onChange, options, tc, required = false }) {
  return (
    <div>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>
        {label}{required && <span style={{ color: '#ef4444', marginLeft: 2 }}>*</span>}
      </div>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        style={{
          width: '100%', padding: '9px 12px', borderRadius: 8,
          border: `1px solid ${tc.borderInput}`, background: tc.bgInput,
          color: tc.textPrimary, fontSize: 13, outline: 'none', cursor: 'pointer',
          fontFamily: "'Plus Jakarta Sans',sans-serif", boxSizing: 'border-box',
        }}
        onFocus={e => e.target.style.borderColor = '#3b82f6'}
        onBlur={e => e.target.style.borderColor = tc.borderInput}
      >
        {options.map(o => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  )
}

// ─── Modal de alta/edicion ─────────────────────────────────────────
function GastoModal({ gasto, onSave, onClose, tc }) {
  const isEdit = !!gasto

  const [form, setForm] = useState(() => {
    if (isEdit) return {
      fecha:        gasto.fecha || new Date().toISOString().split('T')[0],
      categoria:    gasto.categoria || 'otros',
      concepto:     gasto.concepto || '',
      monto:        gasto.monto ?? '',
      deducible:    gasto.deducible !== undefined ? gasto.deducible : true,
      nroDocumento: gasto.nroDocumento || '',
      proveedor:    gasto.proveedor || '',
      notas:        gasto.notas || '',
    }
    return {
      fecha:        new Date().toISOString().split('T')[0],
      categoria:    'otros',
      concepto:     '',
      monto:        '',
      deducible:    true,
      nroDocumento: '',
      proveedor:    '',
      notas:        '',
    }
  })

  const [errors, setErrors] = useState({})

  const set = (k, v) => setForm(f => {
    const next = { ...f, [k]: v }
    if (k === 'categoria') {
      const cat = CATEGORIAS_GASTOS.find(c => c.id === v)
      if (cat) next.deducible = cat.deducible
    }
    return next
  })

  const validate = () => {
    const e = {}
    if (!form.concepto.trim()) e.concepto = 'El concepto es obligatorio'
    const vMonto = validateNumber(form.monto, { min: 1, required: true, integer: true, label: 'Monto' })
    if (!vMonto.valid) e.monto = vMonto.error
    const vFecha = validateDate(form.fecha, { required: true, notFuture: true, label: 'Fecha' })
    if (!vFecha.valid) e.fecha = vFecha.error
    if (!form.categoria) e.categoria = 'Selecciona una categoria'
    return e
  }

  const handleSave = () => {
    const e = validate()
    if (Object.keys(e).length) { setErrors(e); return }
    onSave({
      ...(gasto || {}),
      ...form,
      descripcion: sanitizeString(form.descripcion?.trim() || ''),
      proveedor:   sanitizeString(form.proveedor?.trim() || ''),
      monto: parseFloat(form.monto),
    })
  }

  const inpStyle = (hasErr) => ({
    width: '100%', padding: '9px 12px', borderRadius: 8,
    border: `1px solid ${hasErr ? '#ef4444' : tc.borderInput}`,
    background: tc.bgInput, color: tc.textPrimary, fontSize: 13,
    fontFamily: "'Plus Jakarta Sans',sans-serif", outline: 'none', boxSizing: 'border-box',
  })

  const errMsg = (k) => errors[k] && (
    <div style={{ fontSize: 10.5, color: '#f87171', marginTop: 3 }}>{errors[k]}</div>
  )

  const catOptions = CATEGORIAS_GASTOS.map(c => ({ value: c.id, label: c.label }))

  return (
    <div onClick={onClose} style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 300, backdropFilter: 'blur(6px)',
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        background: tc.bgPanel, border: `1px solid ${tc.border}`, borderRadius: 20,
        width: 580, maxHeight: '88vh', overflowY: 'auto',
        boxShadow: '0 40px 80px rgba(0,0,0,0.6)',
      }}>
        {/* Header */}
        <div style={{
          padding: '22px 26px 16px', borderBottom: `1px solid ${tc.border}`,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          position: 'sticky', top: 0, background: tc.bgPanel, zIndex: 1,
        }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 800, color: tc.textPrimary }}>
              {isEdit ? 'Editar Gasto Operativo' : 'Nuevo Gasto Operativo'}
            </div>
            <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>
              {isEdit ? 'Modifica los datos del gasto' : 'Registra un gasto operativo de tu EIRL'}
            </div>
          </div>
          <button onClick={onClose} style={{
            background: `${tc.border}40`, border: `1px solid ${tc.border}`,
            borderRadius: 8, cursor: 'pointer', color: tc.textMuted, padding: 7, display: 'flex',
          }}>
            <X size={15} />
          </button>
        </div>

        <div style={{ padding: '20px 26px 26px' }}>
          {/* Fila 1: Fecha + Categoria */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 5 }}>
                Fecha<span style={{ color: '#ef4444', marginLeft: 2 }}>*</span>
              </div>
              <input
                type="date" value={form.fecha}
                onChange={e => set('fecha', e.target.value)}
                style={inpStyle(errors.fecha)}
                onFocus={e => e.target.style.borderColor = '#3b82f6'}
                onBlur={e => e.target.style.borderColor = errors.fecha ? '#ef4444' : tc.borderInput}
              />
              {errMsg('fecha')}
            </div>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 5 }}>
                Categoria<span style={{ color: '#ef4444', marginLeft: 2 }}>*</span>
              </div>
              <select
                value={form.categoria}
                onChange={e => set('categoria', e.target.value)}
                style={{
                  ...inpStyle(errors.categoria),
                  cursor: 'pointer',
                }}
                onFocus={e => e.target.style.borderColor = '#3b82f6'}
                onBlur={e => e.target.style.borderColor = errors.categoria ? '#ef4444' : tc.borderInput}
              >
                {catOptions.map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
              {errMsg('categoria')}
            </div>
          </div>

          {/* Fila 2: Concepto */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 5 }}>
              Concepto<span style={{ color: '#ef4444', marginLeft: 2 }}>*</span>
            </div>
            <input
              value={form.concepto}
              onChange={e => set('concepto', e.target.value)}
              placeholder="Ej: Pago arriendo oficina enero"
              style={inpStyle(errors.concepto)}
              onFocus={e => e.target.style.borderColor = '#3b82f6'}
              onBlur={e => e.target.style.borderColor = errors.concepto ? '#ef4444' : tc.borderInput}
            />
            {errMsg('concepto')}
          </div>

          {/* Fila 3: Monto + Deducible */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 5 }}>
                Monto (CLP)<span style={{ color: '#ef4444', marginLeft: 2 }}>*</span>
              </div>
              <input
                type="number" value={form.monto}
                onChange={e => set('monto', e.target.value)}
                placeholder="150000"
                style={{ ...inpStyle(errors.monto), fontFamily: "'JetBrains Mono',monospace" }}
                onFocus={e => e.target.style.borderColor = '#3b82f6'}
                onBlur={e => e.target.style.borderColor = errors.monto ? '#ef4444' : tc.borderInput}
              />
              {errMsg('monto')}
            </div>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 5 }}>
                Deducible tributariamente
              </div>
              <div
                onClick={() => set('deducible', !form.deducible)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px',
                  borderRadius: 8, border: `1px solid ${tc.borderInput}`, background: tc.bgInput,
                  cursor: 'pointer', userSelect: 'none',
                }}
              >
                <div style={{
                  width: 18, height: 18, borderRadius: 5,
                  border: `2px solid ${form.deducible ? '#10b981' : tc.borderInput}`,
                  background: form.deducible ? '#10b981' : 'transparent',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all 0.15s',
                }}>
                  {form.deducible && <CheckCircle2 size={12} color="white" />}
                </div>
                <span style={{ fontSize: 13, color: form.deducible ? '#10b981' : tc.textMuted, fontWeight: 600 }}>
                  {form.deducible ? 'Si, es gasto deducible' : 'No deducible'}
                </span>
              </div>
            </div>
          </div>

          {/* Fila 4: N Documento + Proveedor */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
            <GastoInput label="N° Documento" value={form.nroDocumento}
              onChange={v => set('nroDocumento', v)} placeholder="Ej: FAC-001234" tc={tc}
              hint="Factura, boleta o comprobante" />
            <GastoInput label="Proveedor" value={form.proveedor}
              onChange={v => set('proveedor', v)} placeholder="Nombre del proveedor" tc={tc} />
          </div>

          {/* Fila 5: Notas */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 5 }}>
              Notas
            </div>
            <textarea
              value={form.notas}
              onChange={e => set('notas', e.target.value)}
              placeholder="Observaciones adicionales..."
              rows={2}
              style={{
                width: '100%', padding: '9px 12px', borderRadius: 8,
                border: `1px solid ${tc.borderInput}`, background: tc.bgInput,
                color: tc.textPrimary, fontSize: 13, outline: 'none', resize: 'vertical',
                fontFamily: "'Plus Jakarta Sans',sans-serif", boxSizing: 'border-box',
              }}
              onFocus={e => e.target.style.borderColor = '#3b82f6'}
              onBlur={e => e.target.style.borderColor = tc.borderInput}
            />
          </div>

          {/* Acciones */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button onClick={onClose} style={{
              padding: '10px 20px', borderRadius: 9,
              background: `${tc.border}40`, border: `1px solid ${tc.border}`,
              color: tc.textMuted, fontSize: 13, fontWeight: 600, cursor: 'pointer',
            }}>
              Cancelar
            </button>
            <button onClick={handleSave} style={{
              display: 'flex', alignItems: 'center', gap: 7,
              padding: '10px 22px', borderRadius: 9,
              background: 'linear-gradient(135deg,#059669,#0891b2)',
              border: 'none', color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer',
            }}
              onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
              onMouseLeave={e => e.currentTarget.style.opacity = '1'}
            >
              <Save size={14} /> {isEdit ? 'Guardar cambios' : 'Registrar gasto'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Modal de confirmacion de eliminacion ──────────────────────────
function DeleteModal({ gasto, onConfirm, onClose, tc }) {
  const catLabel = CATEGORIAS_GASTOS.find(c => c.id === gasto.categoria)?.label || gasto.categoria

  return (
    <div onClick={onClose} style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 300, backdropFilter: 'blur(6px)',
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        background: tc.bgPanel, border: `1px solid ${tc.border}`, borderRadius: 18,
        width: 420, boxShadow: '0 40px 80px rgba(0,0,0,0.6)', padding: '26px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div style={{
            width: 40, height: 40, borderRadius: 10,
            background: 'rgba(239,68,68,0.12)', display: 'flex',
            alignItems: 'center', justifyContent: 'center',
          }}>
            <Trash2 size={18} color="#f87171" />
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, color: tc.textPrimary }}>Eliminar gasto</div>
            <div style={{ fontSize: 11.5, color: tc.textFaint, marginTop: 2 }}>Esta accion no se puede deshacer</div>
          </div>
        </div>

        <div style={{
          background: tc.bgInput, border: `1px solid ${tc.borderFaint}`, borderRadius: 10,
          padding: '14px 16px', marginBottom: 20,
        }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: tc.textPrimary, marginBottom: 4 }}>{gasto.concepto}</div>
          <div style={{ display: 'flex', gap: 16, fontSize: 12, color: tc.textMuted }}>
            <span>{catLabel}</span>
            <span style={{ fontFamily: "'JetBrains Mono',monospace", fontWeight: 700, color: '#f87171' }}>{formatCLP(gasto.monto)}</span>
            <span>{gasto.fecha}</span>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button onClick={onClose} style={{
            padding: '10px 20px', borderRadius: 9,
            background: `${tc.border}40`, border: `1px solid ${tc.border}`,
            color: tc.textMuted, fontSize: 13, fontWeight: 600, cursor: 'pointer',
          }}>
            Cancelar
          </button>
          <button onClick={onConfirm} style={{
            display: 'flex', alignItems: 'center', gap: 7,
            padding: '10px 22px', borderRadius: 9,
            background: 'linear-gradient(135deg,#dc2626,#ef4444)',
            border: 'none', color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer',
          }}
            onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
            onMouseLeave={e => e.currentTarget.style.opacity = '1'}
          >
            <Trash2 size={14} /> Eliminar
          </button>
        </div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════
// Componente principal
// ═══════════════════════════════════════════════════════════════════
export default function GastosOperativos({ data, currentYear, onDataChange, t, isDark }) {
  const tc = t || DARK

  const gastos = data.gastos_operativos || []

  // ── Estado ──────────────────────────────────────────────────────
  const [showModal, setShowModal] = useState(false)
  const [editGasto, setEditGasto] = useState(null)
  const [deleteGasto, setDeleteGasto] = useState(null)
  const [filtroMes, setFiltroMes] = useState(0)
  const [filtroCat, setFiltroCat] = useState('')
  const [busqueda, setBusqueda] = useState('')

  // ── CRUD ────────────────────────────────────────────────────────
  const guardar = (gastoData) => {
    let updated
    if (gastoData.id) {
      updated = gastos.map(g => g.id === gastoData.id ? gastoData : g)
    } else {
      const newId = Math.max(0, ...gastos.map(g => g.id || 0)) + 1
      updated = [...gastos, { ...gastoData, id: newId }]
    }
    onDataChange({ ...data, gastos_operativos: updated })
    setShowModal(false)
    setEditGasto(null)
  }

  const eliminar = (id) => {
    onDataChange({ ...data, gastos_operativos: gastos.filter(g => g.id !== id) })
    setDeleteGasto(null)
  }

  const abrirEditar = (gasto) => {
    setEditGasto(gasto)
    setShowModal(true)
  }

  const abrirNuevo = () => {
    setEditGasto(null)
    setShowModal(true)
  }

  const cerrarModal = () => {
    setShowModal(false)
    setEditGasto(null)
  }

  // ── Calculos ───────────────────────────────────────────────────
  const calc = useMemo(() => {
    const totalGastos = gastos.reduce((a, g) => a + (g.monto || 0), 0)
    const totalDeducible = gastos.filter(g => g.deducible).reduce((a, g) => a + (g.monto || 0), 0)
    const totalNoDeducible = gastos.filter(g => !g.deducible).reduce((a, g) => a + (g.monto || 0), 0)

    const mesesConGasto = new Set(gastos.map(g => {
      const d = new Date(g.fecha + 'T12:00:00')
      return d.getMonth()
    }))
    const promedioMensual = mesesConGasto.size > 0 ? Math.round(totalGastos / mesesConGasto.size) : 0

    const porMes = MESES_FULL.map((_, i) => {
      const del_mes = gastos.filter(g => new Date(g.fecha + 'T12:00:00').getMonth() === i)
      return {
        mes: i + 1,
        total: del_mes.reduce((a, g) => a + (g.monto || 0), 0),
        deducible: del_mes.filter(g => g.deducible).reduce((a, g) => a + (g.monto || 0), 0),
        n: del_mes.length,
      }
    })

    const porCategoria = CATEGORIAS_GASTOS.map(cat => {
      const del_cat = gastos.filter(g => g.categoria === cat.id)
      return {
        id: cat.id,
        label: cat.label,
        total: del_cat.reduce((a, g) => a + (g.monto || 0), 0),
        n: del_cat.length,
      }
    }).filter(c => c.total > 0).sort((a, b) => b.total - a.total)

    return { totalGastos, totalDeducible, totalNoDeducible, promedioMensual, porMes, porCategoria }
  }, [gastos])

  // ── Registros filtrados ────────────────────────────────────────
  const registrosFiltrados = useMemo(() => {
    let list = [...gastos]

    if (filtroMes > 0) {
      list = list.filter(g => new Date(g.fecha + 'T12:00:00').getMonth() === filtroMes - 1)
    }

    if (filtroCat) {
      list = list.filter(g => g.categoria === filtroCat)
    }

    if (busqueda.trim()) {
      const q = busqueda.toLowerCase().trim()
      list = list.filter(g =>
        (g.concepto || '').toLowerCase().includes(q) ||
        (g.proveedor || '').toLowerCase().includes(q) ||
        (g.nroDocumento || '').toLowerCase().includes(q)
      )
    }

    return list.sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
  }, [gastos, filtroMes, filtroCat, busqueda])

  // ── Estilos comunes ────────────────────────────────────────────
  const cardStyle = { background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14 }
  const thStyle = {
    padding: '8px 12px', fontSize: 10, fontWeight: 700, color: tc.textGhost,
    textTransform: 'uppercase', letterSpacing: 0.7, textAlign: 'left',
    background: isDark ? '#06101e' : '#f8fafc',
  }
  const tdStyle = { padding: '9px 12px', fontSize: 12.5 }
  const monoFont = { fontFamily: "'JetBrains Mono',monospace" }

  const getCatLabel = (catId) => CATEGORIAS_GASTOS.find(c => c.id === catId)?.label || catId

  return (
    <div>
      {/* ── Header ───────────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 21, fontWeight: 800, color: tc.textPrimary, letterSpacing: -0.5, marginBottom: 4 }}>
            Gastos Operativos
          </h1>
          <p style={{ fontSize: 12.5, color: tc.textFaint }}>
            {currentYear} · Gastos de operacion de tu EIRL · Los gastos deducibles reducen tu RLI
          </p>
        </div>
        <button onClick={abrirNuevo} style={{
          display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 10,
          background: 'linear-gradient(135deg,#1d4ed8,#0891b2)', border: 'none',
          color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer',
        }}
          onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
          onMouseLeave={e => e.currentTarget.style.opacity = '1'}
        >
          <Plus size={14} /> Agregar gasto
        </button>
      </div>

      {/* ── KPIs ─────────────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 13, marginBottom: 16 }}>
        {[
          { label: 'Total gastos operativos', val: calc.totalGastos, c: '#6366f1', icon: DollarSign, sub: `${gastos.length} gasto(s) registrado(s) en ${currentYear}` },
          { label: 'Gastos deducibles', val: calc.totalDeducible, c: '#10b981', icon: CheckCircle2, sub: 'Reducen tu Renta Liquida Imponible' },
          { label: 'Gastos no deducibles', val: calc.totalNoDeducible, c: '#f87171', icon: AlertCircle, sub: 'No se descuentan de la base tributable' },
          { label: 'Promedio mensual', val: calc.promedioMensual, c: '#f59e0b', icon: BarChart3, sub: 'Promedio en meses con gastos' },
        ].map(({ label, val, c, icon: Ic, sub }) => (
          <div key={label} style={{ ...cardStyle, padding: '16px 18px', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: -16, right: -16, width: 60, height: 60, borderRadius: '50%', background: c + '09' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9 }}>{label}</span>
              <div style={{ width: 26, height: 26, borderRadius: 7, background: c + '16', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Ic size={13} color={c} />
              </div>
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: tc.textPrimary, ...monoFont, marginBottom: 4 }}>
              {formatCLP(val)}
            </div>
            <div style={{ fontSize: 10.5, color: tc.textFaint }}>{sub}</div>
          </div>
        ))}
      </div>

      {/* ── Filtros ──────────────────────────────────────────────── */}
      <div style={{ ...cardStyle, padding: '12px 16px', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: tc.textMuted }}>
          <Filter size={14} />
          <span style={{ fontSize: 11.5, fontWeight: 700 }}>Filtros</span>
        </div>

        {/* Busqueda */}
        <div style={{ position: 'relative', flex: '1 1 200px' }}>
          <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: tc.textGhost }} />
          <input
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            placeholder="Buscar por concepto, proveedor o documento..."
            style={{
              width: '100%', padding: '7px 10px 7px 30px', borderRadius: 8,
              border: `1px solid ${tc.borderInput}`, background: tc.bgInput,
              color: tc.textPrimary, fontSize: 12, outline: 'none', boxSizing: 'border-box',
            }}
            onFocus={e => e.target.style.borderColor = '#3b82f6'}
            onBlur={e => e.target.style.borderColor = tc.borderInput}
          />
        </div>

        {/* Filtro mes */}
        <select
          value={filtroMes}
          onChange={e => setFiltroMes(Number(e.target.value))}
          style={{
            padding: '7px 10px', borderRadius: 8, border: `1px solid ${tc.borderInput}`,
            background: tc.bgInput, color: tc.textPrimary, fontSize: 12, cursor: 'pointer', outline: 'none',
          }}
        >
          <option value={0}>Todos los meses</option>
          {MESES_FULL.map((m, i) => (
            <option key={i} value={i + 1}>{m}</option>
          ))}
        </select>

        {/* Filtro categoria */}
        <select
          value={filtroCat}
          onChange={e => setFiltroCat(e.target.value)}
          style={{
            padding: '7px 10px', borderRadius: 8, border: `1px solid ${tc.borderInput}`,
            background: tc.bgInput, color: tc.textPrimary, fontSize: 12, cursor: 'pointer', outline: 'none',
          }}
        >
          <option value="">Todas las categorias</option>
          {CATEGORIAS_GASTOS.map(c => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>

        {/* Limpiar filtros */}
        {(filtroMes > 0 || filtroCat || busqueda.trim()) && (
          <button
            onClick={() => { setFiltroMes(0); setFiltroCat(''); setBusqueda('') }}
            style={{
              padding: '6px 12px', borderRadius: 7,
              background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
              color: '#f87171', fontSize: 11, fontWeight: 600, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 5,
            }}
          >
            <X size={12} /> Limpiar
          </button>
        )}
      </div>

      {/* ── Tabla de gastos ──────────────────────────────────────── */}
      <div style={{ ...cardStyle, marginBottom: 14 }}>
        <div style={{
          padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}`,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Registro de gastos</div>
            <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>
              {registrosFiltrados.length} de {gastos.length} registro(s)
              {filtroMes > 0 && ` · ${MESES_FULL[filtroMes - 1]}`}
              {filtroCat && ` · ${getCatLabel(filtroCat)}`}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Receipt size={14} color={tc.textGhost} />
            <span style={{ fontSize: 11, color: tc.textGhost, fontWeight: 600 }}>
              Total filtrado: <span style={{ color: tc.accentText, ...monoFont }}>{formatCLP(registrosFiltrados.reduce((a, g) => a + (g.monto || 0), 0))}</span>
            </span>
          </div>
        </div>

        {registrosFiltrados.length === 0 ? (
          <div style={{ padding: '40px 20px', textAlign: 'center' }}>
            <Receipt size={32} color={tc.textGhost} style={{ marginBottom: 10, opacity: 0.5 }} />
            <div style={{ fontSize: 13, color: tc.textGhost, marginBottom: 6 }}>
              {gastos.length === 0
                ? 'Sin gastos registrados'
                : `Sin resultados${filtroMes > 0 ? ` en ${MESES_FULL[filtroMes - 1]}` : ''}${filtroCat ? ` para ${getCatLabel(filtroCat)}` : ''}`
              }
            </div>
            {gastos.length === 0 && (
              <div style={{ fontSize: 11.5, color: tc.textFaint }}>
                Haz clic en "Agregar gasto" para registrar tu primer gasto operativo
              </div>
            )}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                  {['Fecha', 'Categoria', 'Concepto', 'Monto', 'Deducible', 'N° Documento', 'Acciones'].map(h => (
                    <th key={h} style={thStyle}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {registrosFiltrados.map(g => (
                  <tr key={g.id}
                    style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}` }}
                    onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <td style={{ ...tdStyle, color: tc.textFaint, ...monoFont, fontSize: 11.5 }}>{g.fecha}</td>
                    <td style={tdStyle}>
                      <span style={{
                        display: 'inline-block', padding: '3px 9px', borderRadius: 6, fontSize: 11,
                        fontWeight: 600, color: tc.accentText, background: tc.accentBg,
                      }}>
                        {getCatLabel(g.categoria)}
                      </span>
                    </td>
                    <td style={tdStyle}>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: tc.textPrimary }}>{g.concepto}</div>
                      {g.proveedor && <div style={{ fontSize: 10.5, color: tc.textGhost }}>{g.proveedor}</div>}
                      {g.notas && <div style={{ fontSize: 10.5, color: tc.textFaint, fontStyle: 'italic' }}>{g.notas}</div>}
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 700, color: '#f87171', ...monoFont }}>
                      {formatCLP(g.monto)}
                    </td>
                    <td style={tdStyle}>
                      {g.deducible ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#10b981', fontWeight: 600 }}>
                          <CheckCircle2 size={13} /> Si
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: tc.textMuted, fontWeight: 600 }}>
                          <X size={13} /> No
                        </span>
                      )}
                    </td>
                    <td style={{ ...tdStyle, color: tc.textMuted, ...monoFont, fontSize: 11 }}>
                      {g.nroDocumento || '—'}
                    </td>
                    <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button onClick={() => abrirEditar(g)} style={{
                          background: tc.accentBg, border: `1px solid ${isDark ? 'rgba(96,165,250,0.2)' : 'rgba(29,78,216,0.2)'}`,
                          borderRadius: 6, color: tc.accentText, fontSize: 11, cursor: 'pointer',
                          padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 4,
                        }}>
                          <Edit2 size={11} /> Editar
                        </button>
                        <button onClick={() => setDeleteGasto(g)} style={{
                          background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
                          borderRadius: 6, color: '#f87171', fontSize: 11, cursor: 'pointer',
                          padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 4,
                        }}>
                          <Trash2 size={11} /> Eliminar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pie tabla */}
        {registrosFiltrados.length > 0 && (
          <div style={{
            padding: '10px 14px', borderTop: `1px solid ${tc.borderFaint}`,
            display: 'flex', justifyContent: 'flex-end', gap: 24,
          }}>
            {[
              ['Total gastos', formatCLP(registrosFiltrados.reduce((a, g) => a + (g.monto || 0), 0)), '#6366f1'],
              ['Deducibles', formatCLP(registrosFiltrados.filter(g => g.deducible).reduce((a, g) => a + (g.monto || 0), 0)), '#10b981'],
            ].map(([l, v, c]) => (
              <div key={l} style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 10, color: tc.textGhost, marginBottom: 2 }}>{l}</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: c, ...monoFont }}>{v}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Resumen mensual/anual ────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>

        {/* Resumen mensual */}
        <div style={cardStyle}>
          <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Resumen mensual</div>
            <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Gastos operativos por mes — {currentYear}</div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                  {['Mes', 'Total', 'Deducible', 'N°'].map(h => (
                    <th key={h} style={thStyle}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {calc.porMes.filter(m => m.total > 0).map(m => {
                  const pct = calc.totalGastos > 0 ? (m.total / calc.totalGastos * 100) : 0
                  return (
                    <tr key={m.mes} style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}` }}>
                      <td style={{ padding: '8px 12px', fontSize: 12.5, color: tc.textPrimary }}>{MESES_FULL[m.mes - 1]}</td>
                      <td style={{ padding: '8px 12px' }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary, ...monoFont }}>{formatCLP(m.total)}</div>
                        <div style={{ marginTop: 3, height: 3, borderRadius: 2, background: tc.borderFaint, overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: '#6366f1', borderRadius: 2 }} />
                        </div>
                      </td>
                      <td style={{ padding: '8px 12px', fontSize: 12, color: '#10b981', ...monoFont }}>{formatCLP(m.deducible)}</td>
                      <td style={{ padding: '8px 12px', fontSize: 12, color: tc.textMuted }}>{m.n}</td>
                    </tr>
                  )
                })}
                {calc.porMes.every(m => m.total === 0) && (
                  <tr><td colSpan={4} style={{ padding: '20px', textAlign: 'center', fontSize: 12, color: tc.textGhost }}>Sin gastos registrados</td></tr>
                )}
                {calc.porMes.some(m => m.total > 0) && (
                  <tr style={{ borderTop: `2px solid ${tc.border}`, background: isDark ? '#06101e' : '#f8fafc' }}>
                    <td style={{ padding: '10px 12px', fontSize: 12, fontWeight: 800, color: tc.textPrimary }}>Total anual</td>
                    <td style={{ padding: '10px 12px', fontSize: 13, fontWeight: 800, color: '#6366f1', ...monoFont }}>{formatCLP(calc.totalGastos)}</td>
                    <td style={{ padding: '10px 12px', fontSize: 13, fontWeight: 800, color: '#10b981', ...monoFont }}>{formatCLP(calc.totalDeducible)}</td>
                    <td style={{ padding: '10px 12px', fontSize: 12, fontWeight: 800, color: tc.textPrimary }}>{gastos.length}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Resumen por categoria */}
        <div style={cardStyle}>
          <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Gastos por categoria</div>
            <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Distribucion anual por tipo de gasto</div>
          </div>
          <div style={{ padding: '14px 18px' }}>
            {calc.porCategoria.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', fontSize: 12, color: tc.textGhost }}>Sin gastos registrados</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {calc.porCategoria.map(cat => {
                  const pct = calc.totalGastos > 0 ? (cat.total / calc.totalGastos * 100) : 0
                  return (
                    <div key={cat.id}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                        <span style={{ fontSize: 12, color: tc.textPrimary, fontWeight: 600 }}>{cat.label}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span style={{ fontSize: 10.5, color: tc.textMuted }}>{cat.n} gasto(s)</span>
                          <span style={{ fontSize: 12.5, fontWeight: 700, color: tc.textPrimary, ...monoFont }}>{formatCLP(cat.total)}</span>
                        </div>
                      </div>
                      <div style={{ height: 6, borderRadius: 3, background: tc.borderFaint, overflow: 'hidden' }}>
                        <div style={{
                          width: `${pct}%`, height: '100%', borderRadius: 3,
                          background: 'linear-gradient(90deg,#6366f1,#0891b2)',
                          transition: 'width 0.3s ease',
                        }} />
                      </div>
                      <div style={{ fontSize: 10, color: tc.textGhost, marginTop: 2, textAlign: 'right' }}>{pct.toFixed(1)}%</div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Impacto tributario ────────────────────────────────────── */}
      <div style={{ ...cardStyle, padding: 18 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 4 }}>Impacto tributario de gastos operativos</div>
        <div style={{ fontSize: 11, color: tc.textFaint, marginBottom: 14 }}>
          Los gastos deducibles se descuentan de tu Renta Liquida Imponible, reduciendo el IDPC e IGC
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
          {[
            {
              label: 'Total gastos operativos',
              val: calc.totalGastos,
              color: '#6366f1',
              nota: `${gastos.length} gasto(s) en ${currentYear}`,
            },
            {
              label: 'Gastos deducibles de RLI',
              val: calc.totalDeducible,
              color: '#10b981',
              nota: `${gastos.filter(g => g.deducible).length} gasto(s) que reducen tu base tributable`,
            },
            {
              label: 'Gastos no deducibles',
              val: calc.totalNoDeducible,
              color: '#f87171',
              nota: `${gastos.filter(g => !g.deducible).length} gasto(s) que no se descuentan`,
            },
          ].map(({ label, val, color, nota }) => (
            <div key={label} style={{
              background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 10,
              padding: '13px 15px', border: `1px solid ${tc.border}`,
            }}>
              <div style={{ fontSize: 10, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 7 }}>{label}</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: color, ...monoFont, marginBottom: 4 }}>
                {formatCLP(val)}
              </div>
              <div style={{ fontSize: 11, color: tc.textFaint, lineHeight: 1.5 }}>{nota}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Modales ──────────────────────────────────────────────── */}
      {showModal && (
        <GastoModal
          gasto={editGasto}
          onSave={guardar}
          onClose={cerrarModal}
          tc={tc}
        />
      )}

      {deleteGasto && (
        <DeleteModal
          gasto={deleteGasto}
          onConfirm={() => eliminar(deleteGasto.id)}
          onClose={() => setDeleteGasto(null)}
          tc={tc}
        />
      )}
    </div>
  )
}
