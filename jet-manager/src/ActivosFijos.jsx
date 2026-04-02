import { useState, useMemo } from 'react'
import {
  Plus, Trash2, Edit2, Info, Package, X,
  ChevronDown, Building2, Wrench, Monitor, Truck, HardHat,
} from 'lucide-react'
import { formatCLP, normalizarRegimen, calcCreditoArt33bis } from './constants.js'
import { DARK } from './theme.js'

// ─── Categorías y vida útil SII ────────────────────────────────────
const CATEGORIAS = [
  { nombre: 'Equipos Computación', vidaUtil: 6,  icon: Monitor },
  { nombre: 'Muebles',            vidaUtil: 7,  icon: Building2 },
  { nombre: 'Vehículos',          vidaUtil: 7,  icon: Truck },
  { nombre: 'Maquinaria',         vidaUtil: 15, icon: HardHat },
  { nombre: 'Herramientas',       vidaUtil: 3,  icon: Wrench },
  { nombre: 'Otros',              vidaUtil: 10, icon: Package },
]

const METODOS = [
  { value: 'normal',      label: 'Normal (lineal)' },
  { value: 'acelerada',   label: 'Acelerada (1/3 vida útil)' },
  { value: 'instantanea', label: 'Gasto Inmediato (instantánea)' },
]

// ─── Cálculo depreciación ──────────────────────────────────────────
const calcDep = (activo, currentYear) => {
  const val = activo.valorAdquisicion || 0
  const vida = activo.vidaUtilAnos || 1
  const met = activo.metodoDepreciacion || 'normal'
  const yearAdq = new Date(activo.fechaAdquisicion + 'T12:00:00').getFullYear()
  const anosTranscurridos = Math.max(0, currentYear - yearAdq)

  let depAnual
  if (met === 'instantanea') {
    depAnual = val
  } else if (met === 'acelerada') {
    depAnual = Math.ceil(val / Math.max(1, Math.floor(vida / 3)))
  } else {
    depAnual = Math.ceil(val / vida)
  }

  const depAcumulada = Math.min(val, depAnual * anosTranscurridos)
  const valorLibro = val - depAcumulada
  const totalmenteDepreciado = valorLibro <= 0

  return { depAnual, depAcumulada, valorLibro, anosTranscurridos, totalmenteDepreciado }
}

// ─── Modal Alta / Edición ──────────────────────────────────────────
function ActivoModal({ activo, onSave, onClose, esProPyme, t }) {
  const tc = t || DARK
  const isEdit = !!activo

  const [form, setForm] = useState(() => {
    if (isEdit) return {
      nombre:              activo.nombre || '',
      categoria:           activo.categoria || 'Equipos Computación',
      fechaAdquisicion:    activo.fechaAdquisicion || new Date().toISOString().split('T')[0],
      valorAdquisicion:    activo.valorAdquisicion ?? '',
      vidaUtilAnos:        activo.vidaUtilAnos ?? 6,
      metodoDepreciacion:  activo.metodoDepreciacion || 'normal',
      notas:               activo.notas || '',
    }
    return {
      nombre:             '',
      categoria:          'Equipos Computación',
      fechaAdquisicion:   new Date().toISOString().split('T')[0],
      valorAdquisicion:   '',
      vidaUtilAnos:       6,
      metodoDepreciacion: 'normal',
      notas:              '',
    }
  })

  const [errors, setErrors] = useState({})
  const [showCatDrop, setShowCatDrop] = useState(false)
  const [showMetDrop, setShowMetDrop] = useState(false)

  const set = (k, v) => setForm(f => {
    const next = { ...f, [k]: v }
    if (k === 'categoria') {
      const cat = CATEGORIAS.find(c => c.nombre === v)
      if (cat) next.vidaUtilAnos = cat.vidaUtil
    }
    return next
  })

  const validate = () => {
    const e = {}
    if (!form.nombre.trim()) e.nombre = 'El nombre es obligatorio'
    if (!form.valorAdquisicion || isNaN(form.valorAdquisicion) || parseFloat(form.valorAdquisicion) <= 0)
      e.valorAdquisicion = 'Ingresa un valor de adquisición válido'
    if (!form.fechaAdquisicion) e.fechaAdquisicion = 'La fecha es obligatoria'
    if (!form.vidaUtilAnos || parseInt(form.vidaUtilAnos) < 1) e.vidaUtilAnos = 'Mínimo 1 año'
    if (form.metodoDepreciacion === 'instantanea' && !esProPyme)
      e.metodoDepreciacion = 'Gasto inmediato solo disponible en Pro-Pyme (14D8/14D3)'
    return e
  }

  const handleSave = () => {
    const e = validate()
    if (Object.keys(e).length) { setErrors(e); return }
    onSave({
      ...(activo || {}),
      ...form,
      valorAdquisicion: parseFloat(form.valorAdquisicion),
      vidaUtilAnos:     parseInt(form.vidaUtilAnos),
    })
  }

  const inpStyle = (hasErr) => ({
    width: '100%', padding: '9px 12px', borderRadius: 8,
    border: `1px solid ${hasErr ? '#ef4444' : tc.borderInput}`,
    background: tc.bgInput, color: tc.textPrimary, fontSize: 13,
    fontFamily: "'Plus Jakarta Sans',sans-serif", outline: 'none', boxSizing: 'border-box',
  })
  const lbl = (txt, req) => (
    <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint,
      letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 5 }}>
      {txt}{req && <span style={{ color: '#ef4444', marginLeft: 2 }}>*</span>}
    </div>
  )
  const errMsg = (k) => errors[k] && (
    <div style={{ fontSize: 10.5, color: '#f87171', marginTop: 3 }}>{errors[k]}</div>
  )

  const metodoActual = METODOS.find(m => m.value === form.metodoDepreciacion) || METODOS[0]

  return (
    <div onClick={onClose} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.7)',
      display:'flex', alignItems:'center', justifyContent:'center', zIndex:300, backdropFilter:'blur(6px)' }}>
      <div onClick={e => e.stopPropagation()} style={{ background: tc.bgPanel,
        border: `1px solid ${tc.border}`, borderRadius: 20, width: 540,
        maxHeight: '88vh', overflowY:'auto', boxShadow:'0 40px 80px rgba(0,0,0,0.6)' }}>

        {/* Header */}
        <div style={{ padding:'22px 26px 16px', borderBottom:`1px solid ${tc.border}`,
          display:'flex', justifyContent:'space-between', alignItems:'center',
          position:'sticky', top:0, background: tc.bgPanel, zIndex:1 }}>
          <div>
            <div style={{ fontSize:17, fontWeight:800, color: tc.textPrimary }}>
              {isEdit ? 'Editar Activo Fijo' : 'Nuevo Activo Fijo'}
            </div>
            <div style={{ fontSize:11, color: tc.textFaint, marginTop:2 }}>
              {isEdit ? 'Modifica los datos del activo' : 'Registra un bien para depreciación'}
            </div>
          </div>
          <button onClick={onClose} style={{ background:`${tc.border}40`, border:`1px solid ${tc.border}`,
            borderRadius:8, cursor:'pointer', color: tc.textMuted, padding:7, display:'flex' }}>
            <X size={15} />
          </button>
        </div>

        <div style={{ padding:'20px 26px 26px' }}>

          {/* Nombre */}
          <div style={{ marginBottom:14 }}>
            {lbl('Nombre del activo', true)}
            <input value={form.nombre} onChange={e => set('nombre', e.target.value)}
              placeholder="Ej: Notebook Lenovo ThinkPad"
              style={inpStyle(errors.nombre)}
              onFocus={e => e.target.style.borderColor='#3b82f6'}
              onBlur={e  => e.target.style.borderColor= errors.nombre ? '#ef4444' : tc.borderInput}
            />
            {errMsg('nombre')}
          </div>

          {/* Categoría + Fecha */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
            <div>
              {lbl('Categoría')}
              <div style={{ position:'relative' }}>
                <button onClick={() => setShowCatDrop(!showCatDrop)} style={{
                  width:'100%', padding:'9px 12px', borderRadius:8,
                  border:`1px solid ${tc.borderInput}`, background: tc.bgInput,
                  color: tc.textPrimary, fontSize:13, cursor:'pointer',
                  display:'flex', justifyContent:'space-between', alignItems:'center',
                  fontFamily:"'Plus Jakarta Sans',sans-serif" }}>
                  <span>{form.categoria}</span>
                  <ChevronDown size={13} color={tc.textMuted} />
                </button>
                {showCatDrop && (
                  <div style={{ position:'absolute', top:40, left:0, right:0,
                    background: tc.bgPanel, border:`1px solid ${tc.border}`,
                    borderRadius:10, zIndex:10, maxHeight:200, overflowY:'auto',
                    boxShadow:'0 12px 30px rgba(0,0,0,0.3)' }}>
                    {CATEGORIAS.map(c => (
                      <div key={c.nombre} onClick={() => { set('categoria', c.nombre); setShowCatDrop(false) }}
                        style={{ padding:'9px 13px', fontSize:12.5,
                          color: form.categoria === c.nombre ? tc.accentText : tc.textMuted,
                          cursor:'pointer',
                          background: form.categoria === c.nombre ? tc.accentBg : 'transparent' }}>
                        {c.nombre} — {c.vidaUtil} años
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div>
              {lbl('Fecha de adquisición', true)}
              <input type="date" value={form.fechaAdquisicion}
                onChange={e => set('fechaAdquisicion', e.target.value)}
                style={inpStyle(errors.fechaAdquisicion)}
                onFocus={e => e.target.style.borderColor='#3b82f6'}
                onBlur={e  => e.target.style.borderColor= tc.borderInput}
              />
              {errMsg('fechaAdquisicion')}
            </div>
          </div>

          {/* Valor + Vida útil */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
            <div>
              {lbl('Valor de adquisición (CLP)', true)}
              <input type="number" value={form.valorAdquisicion}
                onChange={e => set('valorAdquisicion', e.target.value)}
                placeholder="Ej: 890000"
                style={{ ...inpStyle(errors.valorAdquisicion), fontFamily:"'JetBrains Mono',monospace" }}
                onFocus={e => e.target.style.borderColor='#3b82f6'}
                onBlur={e  => e.target.style.borderColor= errors.valorAdquisicion ? '#ef4444' : tc.borderInput}
              />
              {errMsg('valorAdquisicion')}
            </div>
            <div>
              {lbl('Vida útil (años)', true)}
              <input type="number" min="1" value={form.vidaUtilAnos}
                onChange={e => set('vidaUtilAnos', e.target.value)}
                style={{ ...inpStyle(errors.vidaUtilAnos), fontFamily:"'JetBrains Mono',monospace" }}
                onFocus={e => e.target.style.borderColor='#3b82f6'}
                onBlur={e  => e.target.style.borderColor= tc.borderInput}
              />
              {errMsg('vidaUtilAnos')}
              <div style={{ fontSize:10, color: tc.textGhost, marginTop:3 }}>
                SII sugiere {CATEGORIAS.find(c => c.nombre === form.categoria)?.vidaUtil || '—'} años para {form.categoria}
              </div>
            </div>
          </div>

          {/* Método depreciación */}
          <div style={{ marginBottom:14 }}>
            {lbl('Método de depreciación')}
            <div style={{ position:'relative' }}>
              <button onClick={() => setShowMetDrop(!showMetDrop)} style={{
                width:'100%', padding:'9px 12px', borderRadius:8,
                border:`1px solid ${tc.borderInput}`, background: tc.bgInput,
                color: tc.textPrimary, fontSize:13, cursor:'pointer',
                display:'flex', justifyContent:'space-between', alignItems:'center',
                fontFamily:"'Plus Jakarta Sans',sans-serif" }}>
                <span>{metodoActual.label}</span>
                <ChevronDown size={13} color={tc.textMuted} />
              </button>
              {showMetDrop && (
                <div style={{ position:'absolute', top:40, left:0, right:0,
                  background: tc.bgPanel, border:`1px solid ${tc.border}`,
                  borderRadius:10, zIndex:10, boxShadow:'0 12px 30px rgba(0,0,0,0.3)' }}>
                  {METODOS.filter(m => m.value !== 'instantanea' || esProPyme).map(m => (
                    <div key={m.value} onClick={() => { set('metodoDepreciacion', m.value); setShowMetDrop(false) }}
                      style={{ padding:'9px 13px', fontSize:12.5,
                        color: form.metodoDepreciacion === m.value ? tc.accentText : tc.textMuted,
                        cursor:'pointer',
                        background: form.metodoDepreciacion === m.value ? tc.accentBg : 'transparent' }}>
                      {m.label}
                    </div>
                  ))}
                </div>
              )}
            </div>
            {errMsg('metodoDepreciacion')}
            {form.metodoDepreciacion === 'instantanea' && (
              <div style={{ fontSize:10.5, color: tc.yellow, marginTop:5, display:'flex', alignItems:'center', gap:5 }}>
                <Info size={11} /> El valor completo se registra como gasto en el año de adquisición
              </div>
            )}
          </div>

          {/* Notas */}
          <div style={{ marginBottom:20 }}>
            {lbl('Notas (opcional)')}
            <textarea value={form.notas} onChange={e => set('notas', e.target.value)}
              placeholder="N° factura, proveedor, ubicación..."
              rows={2}
              style={{ ...inpStyle(false), resize:'vertical', fontFamily:"'Plus Jakarta Sans',sans-serif" }}
              onFocus={e => e.target.style.borderColor='#3b82f6'}
              onBlur={e  => e.target.style.borderColor= tc.borderInput}
            />
          </div>

          {/* Botones */}
          <div style={{ display:'flex', gap:10, justifyContent:'flex-end' }}>
            <button onClick={onClose} style={{ padding:'10px 20px', borderRadius:10,
              background: tc.bgInput, border:`1px solid ${tc.border}`, color: tc.textMuted,
              fontSize:13, fontWeight:600, cursor:'pointer' }}>
              Cancelar
            </button>
            <button onClick={handleSave} style={{ padding:'10px 22px', borderRadius:10,
              background:'#2563eb', border:'none', color:'#fff',
              fontSize:13, fontWeight:700, cursor:'pointer', display:'flex', alignItems:'center', gap:6 }}>
              <Package size={14} /> {isEdit ? 'Guardar cambios' : 'Registrar activo'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════
// Componente principal
// ═══════════════════════════════════════════════════════════════════
export default function ActivosFijos({ data, currentYear, onDataChange, t, isDark }) {
  const tc = t || DARK
  const regime = normalizarRegimen(data.regime)
  const esProPyme = regime === '14d8' || regime === '14d3'

  const activos = data.activos_fijos || []

  const [showModal, setShowModal] = useState(false)
  const [editActivo, setEditActivo] = useState(null)

  // ── Guardar activo (nuevo o editado) ─────────────────────────────
  const guardar = (act) => {
    let nuevos
    if (act.id) {
      nuevos = activos.map(a => a.id === act.id ? act : a)
    } else {
      act.id = Math.max(0, ...activos.map(a => a.id || 0)) + 1
      nuevos = [...activos, act]
    }
    onDataChange({ ...data, activos_fijos: nuevos })
    setShowModal(false)
    setEditActivo(null)
  }

  const eliminar = (id) => {
    onDataChange({ ...data, activos_fijos: activos.filter(a => a.id !== id) })
  }

  const abrir = (act) => { setEditActivo(act); setShowModal(true) }

  // ── Cálculos globales ────────────────────────────────────────────
  const calc = useMemo(() => {
    let totalValor = 0, totalDepAnual = 0, totalDepAcum = 0, totalLibro = 0
    const filas = activos.map(a => {
      const d = calcDep(a, currentYear)
      totalValor    += a.valorAdquisicion || 0
      totalDepAnual += d.totalmenteDepreciado ? 0 : d.depAnual
      totalDepAcum  += d.depAcumulada
      totalLibro    += d.valorLibro
      return { ...a, ...d }
    })
    return { filas, totalValor, totalDepAnual, totalDepAcum, totalLibro }
  }, [activos, currentYear])

  // ── Badge método ─────────────────────────────────────────────────
  const metBadge = (met) => {
    const colors = {
      normal:      { bg: `${tc.accentBg}`, border: tc.accentBorder, text: tc.accentText },
      acelerada:   { bg: 'rgba(251,191,36,0.1)', border: '#ca8a04', text: tc.yellow },
      instantanea: { bg: 'rgba(248,113,113,0.1)', border: '#dc2626', text: tc.red },
    }
    const c = colors[met] || colors.normal
    const label = met === 'instantanea' ? 'Instantánea' : met === 'acelerada' ? 'Acelerada' : 'Normal'
    return (
      <span style={{ fontSize:10, fontWeight:700, padding:'2px 7px', borderRadius:6,
        background: c.bg, border:`1px solid ${c.border}40`, color: c.text }}>
        {label}
      </span>
    )
  }

  // ── KPI card ─────────────────────────────────────────────────────
  const kpi = (label, value, color) => (
    <div style={{ background: tc.bgPanel, border:`1px solid ${tc.border}`, borderRadius:14,
      padding:'18px 22px', flex:1 }}>
      <div style={{ fontSize:10.5, fontWeight:700, color: tc.textFaint,
        textTransform:'uppercase', letterSpacing:0.8, marginBottom:8 }}>{label}</div>
      <div style={{ fontSize:22, fontWeight:800, color: color || tc.textPrimary,
        fontFamily:"'JetBrains Mono',monospace" }}>{formatCLP(value)}</div>
    </div>
  )

  return (
    <div style={{ padding: '0 0 40px' }}>

      {/* Título + botón agregar */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:22 }}>
        <div>
          <div style={{ fontSize:22, fontWeight:800, color: tc.textPrimary, display:'flex', alignItems:'center', gap:10 }}>
            <Package size={22} /> Activos Fijos y Depreciación
          </div>
          <div style={{ fontSize:12, color: tc.textMuted, marginTop:4 }}>
            Registro y depreciación de bienes — Año tributario {currentYear}
            {esProPyme && (
              <span style={{ marginLeft:8, fontSize:10, fontWeight:700, padding:'2px 7px', borderRadius:5,
                background:'rgba(52,211,153,0.12)', border:'1px solid rgba(52,211,153,0.25)', color: tc.green }}>
                Pro-Pyme · Gasto Inmediato disponible
              </span>
            )}
          </div>
        </div>
        <button onClick={() => { setEditActivo(null); setShowModal(true) }} style={{
          padding:'10px 18px', borderRadius:10, background:'#2563eb', border:'none',
          color:'#fff', fontSize:13, fontWeight:700, cursor:'pointer',
          display:'flex', alignItems:'center', gap:6 }}>
          <Plus size={15} /> Agregar activo
        </button>
      </div>

      {/* KPIs */}
      <div style={{ display:'flex', gap:14, marginBottom:14 }}>
        {kpi('Total Activos Fijos', calc.totalValor)}
        {kpi('Depreciación del año', calc.totalDepAnual, tc.yellow)}
        {kpi('Valor Libro', calc.totalLibro, tc.green)}
      </div>

      {/* Crédito Art. 33 bis */}
      {(() => {
        const credito33bis = calcCreditoArt33bis(activos, currentYear)
        if (credito33bis <= 0) return null
        return (
          <div style={{ background: isDark ? 'rgba(16,185,129,0.06)' : 'rgba(209,250,229,0.4)', border: `1px solid ${isDark ? 'rgba(16,185,129,0.2)' : '#6ee7b7'}`, borderRadius: 12, padding: '13px 16px', marginBottom: 14, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <Info size={14} color="#10b981" style={{ flexShrink: 0, marginTop: 1 }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: isDark ? '#34d399' : '#065f46', marginBottom: 4 }}>
                Crédito Art. 33 bis — Inversión en Activo Fijo
              </div>
              <div style={{ fontSize: 11.5, color: isDark ? '#34d399' : '#065f46', opacity: 0.85, lineHeight: 1.5 }}>
                Activos adquiridos en {currentYear}: credito del 4% del valor de adquisicion contra IDPC/IGC.
                Maximo: 500 UTM. <strong>Credito disponible: <span style={{ fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(credito33bis)}</span></strong>.
                Este credito se aplica en el F22 (Cod. 1609 para 14D8, Recuadro 22).
              </div>
              <div style={{ fontSize: 10.5, color: isDark ? 'rgba(52,211,153,0.65)' : '#065f46', marginTop: 6, lineHeight: 1.5, opacity: 0.7 }}>
                Calculo simplificado al 4% fijo. No modela descuento proporcional por ingresos &gt;25.000 UF,
                condiciones de permanencia (3 anos min.) ni distincion activo nuevo vs usado.
                Consulta con tu contador para el calculo definitivo.
              </div>
            </div>
          </div>
        )
      })()}

      {/* Tabla de activos */}
      <div style={{ background: tc.bgPanel, border:`1px solid ${tc.border}`, borderRadius:16, overflow:'hidden' }}>

        {/* Encabezado tabla */}
        <div style={{ display:'grid', gridTemplateColumns:'2fr 1.2fr 1fr 1fr 1fr 0.8fr 80px',
          gap:8, padding:'14px 22px', borderBottom:`1px solid ${tc.border}`,
          fontSize:10, fontWeight:700, color: tc.textFaint, textTransform:'uppercase', letterSpacing:0.8 }}>
          <div>Activo</div>
          <div>Categoría</div>
          <div style={{ textAlign:'right' }}>Valor Original</div>
          <div style={{ textAlign:'right' }}>Dep. Acumulada</div>
          <div style={{ textAlign:'right' }}>Valor Libro</div>
          <div>Método</div>
          <div />
        </div>

        {/* Filas */}
        {calc.filas.length === 0 ? (
          <div style={{ padding:'50px 22px', textAlign:'center' }}>
            <Package size={36} color={tc.textGhost} style={{ marginBottom:12 }} />
            <div style={{ fontSize:14, fontWeight:600, color: tc.textMuted, marginBottom:4 }}>
              Sin activos fijos registrados
            </div>
            <div style={{ fontSize:12, color: tc.textFaint }}>
              Agrega equipos, vehículos u otros bienes para calcular la depreciación
            </div>
          </div>
        ) : calc.filas.map((a, i) => (
          <div key={a.id} style={{ display:'grid', gridTemplateColumns:'2fr 1.2fr 1fr 1fr 1fr 0.8fr 80px',
            gap:8, padding:'13px 22px', alignItems:'center',
            borderBottom: i < calc.filas.length - 1 ? `1px solid ${tc.border}` : 'none',
            background: i % 2 === 0 ? 'transparent' : tc.bgRow }}>

            <div>
              <div style={{ fontSize:13, fontWeight:600, color: tc.textPrimary }}>{a.nombre}</div>
              <div style={{ fontSize:10.5, color: tc.textFaint, marginTop:2 }}>
                {a.fechaAdquisicion} · {a.vidaUtilAnos} años
                {a.totalmenteDepreciado && (
                  <span style={{ marginLeft:6, fontSize:9.5, fontWeight:700, padding:'1px 5px',
                    borderRadius:4, background:'rgba(248,113,113,0.12)', color: tc.red }}>
                    Depreciado
                  </span>
                )}
              </div>
            </div>

            <div style={{ fontSize:12, color: tc.textSecond }}>{a.categoria}</div>

            <div style={{ textAlign:'right', fontFamily:"'JetBrains Mono',monospace", fontSize:12.5, color: tc.textPrimary }}>
              {formatCLP(a.valorAdquisicion)}
            </div>

            <div style={{ textAlign:'right', fontFamily:"'JetBrains Mono',monospace", fontSize:12.5, color: tc.yellow }}>
              {formatCLP(a.depAcumulada)}
            </div>

            <div style={{ textAlign:'right', fontFamily:"'JetBrains Mono',monospace", fontSize:12.5,
              color: a.totalmenteDepreciado ? tc.red : tc.green, fontWeight: a.totalmenteDepreciado ? 700 : 400 }}>
              {formatCLP(a.valorLibro)}
            </div>

            <div>{metBadge(a.metodoDepreciacion)}</div>

            <div style={{ display:'flex', gap:4, justifyContent:'flex-end' }}>
              <button onClick={() => abrir(a)} title="Editar"
                style={{ background:`${tc.border}40`, border:`1px solid ${tc.border}`,
                  borderRadius:7, cursor:'pointer', color: tc.textMuted, padding:6, display:'flex' }}>
                <Edit2 size={13} />
              </button>
              <button onClick={() => eliminar(a.id)} title="Eliminar"
                style={{ background:'rgba(239,68,68,0.08)', border:'1px solid rgba(239,68,68,0.2)',
                  borderRadius:7, cursor:'pointer', color:'#f87171', padding:6, display:'flex' }}>
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Info depreciación */}
      {activos.length > 0 && (
        <div style={{ marginTop:18, padding:'16px 20px', borderRadius:12,
          background: tc.accentBg, border:`1px solid ${tc.accentBorder}30`,
          display:'flex', alignItems:'flex-start', gap:10 }}>
          <Info size={15} color={tc.accentText} style={{ marginTop:1, flexShrink:0 }} />
          <div style={{ fontSize:11.5, color: tc.accentText2, lineHeight:1.6 }}>
            <strong>Depreciación {currentYear}:</strong> La depreciación anual total de {formatCLP(calc.totalDepAnual)} se
            registra como gasto deducible en la RLI.
            {esProPyme && ' En régimen Pro-Pyme, puedes optar por gasto inmediato (depreciación instantánea) para activos nuevos.'}
            {' '}Los valores se calculan con método lineal. La depreciación acelerada usa 1/3 de la vida útil normal (mín. 1 año).
          </div>
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <ActivoModal
          activo={editActivo}
          onSave={guardar}
          onClose={() => { setShowModal(false); setEditActivo(null) }}
          esProPyme={esProPyme}
          t={tc}
        />
      )}
    </div>
  )
}
