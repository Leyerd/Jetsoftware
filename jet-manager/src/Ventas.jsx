import { useState, useMemo, useEffect } from 'react'
import {
  Plus, X, Save, ShoppingCart, Search, Edit2, Trash2,
  AlertCircle, Package, ChevronDown, ArrowUpRight,
  ArrowDownRight, TrendingUp, DollarSign, RefreshCw,
  Eye, Tag, FileText, CheckCircle2, Clock, XCircle,
  Info, ChevronUp, RotateCcw, Loader2, Globe,
} from 'lucide-react'
import { formatCLP, MESES_FULL } from './constants.js'
import { DARK } from './theme.js'
import { storage } from './storage.js'
import { validateNumber, validateDate, sanitizeString, errorMsgStyle } from './utils/validation.js'
import { isMLConnected, syncOrders, deduplicateVentas } from './services/mercadolibre.js'
import { emitDTE, isConfigured as dteIsConfigured, DTE_STATUS, DTE_LABELS } from './services/dte/dteService.js'

// ─── Canales de venta ─────────────────────────────────────────────
const CANALES = ['MercadoLibre', 'Venta directa', 'Instagram', 'WhatsApp', 'Otra']

// ─── Comisiones MercadoLibre Chile 2025 (valores por defecto) ────
export const DEFAULT_COMISIONES_ML = {
  'Electrónica':          13,
  'Accesorios Auto':      11,
  'Hogar':                12,
  'Iluminación':          12,
  'Juguetes':             13,
  'Deportes':             13,
  'Ropa y Accesorios':    16,
  'Herramientas':         11,
  'Belleza y Cuidado':    16,
  'Mascotas':             13,
  'Cocina':               12,
  'Otro':                 13,
}

// Cargar comisiones configuradas o usar defaults
export function loadComisionesML() {
  try {
    const stored = storage.get('jet_ml_comisiones')
    if (stored?.value) return JSON.parse(stored.value)
  } catch { /* ignore */ }
  return { ...DEFAULT_COMISIONES_ML }
}

// ─── Estados de venta ─────────────────────────────────────────────
const ESTADOS = [
  { id:'completada', label:'Completada', color:'#10b981', icon:CheckCircle2 },
  { id:'pendiente',  label:'Pendiente',  color:'#f59e0b', icon:Clock        },
  { id:'devuelta',   label:'Devuelta',   color:'#ef4444', icon:XCircle      },
]

// ─── Cálculos de venta ────────────────────────────────────────────
// IVA en ventas: para EIRL en Régimen Pro-Pyme o General que emite boletas/facturas
// Las boletas electrónicas a consumidores finales incluyen IVA (19%) en el precio
// Precio de venta = precio bruto (incluye IVA)
// IVA débito = precioVenta * 19/119
// Base neta = precioVenta * 100/119
export const calcVenta = ({ precioVenta, comisionPct, costoUnitario, unidades = 1, comisionExtra = 0 }) => {
  const total       = precioVenta * unidades
  const ivaDebito   = Math.round(total * 19 / 119)      // IVA incluido en precio
  const neto        = total - ivaDebito                  // base neta sin IVA
  const comision    = Math.round(total * (comisionPct / 100))
  const comisionExtraCLP = Math.round(comisionExtra || 0)  // cargos extra ML (envío, impuestos, costos operativos)
  const ingresoNeto = total - comision - comisionExtraCLP  // ingreso tras comisiones
  const costo       = (costoUnitario || 0) * unidades
  const utilidad    = ingresoNeto - costo                // utilidad bruta
  const margen      = ingresoNeto > 0 ? (utilidad / ingresoNeto * 100) : 0
  return { total, ivaDebito, neto, comision, comisionExtra: comisionExtraCLP, ingresoNeto, costo, utilidad, margen }
}

const TIPOS_DOCUMENTO = [
  { id: 'boleta',  label: 'Boleta Electrónica' },
  { id: 'factura', label: 'Factura Electrónica' },
]

const emptyForm = (productos) => ({
  productoId:     '',
  canal:          'MercadoLibre',
  fecha:          new Date().toISOString().split('T')[0],
  unidades:       1,
  precioVenta:    '',
  comisionPct:    13,
  comisionExtra:  0,
  estado:         'completada',
  notas:          '',
  nroOrden:       '',
  tipoDocumento:  'boleta',
})

// ─── MODAL Nueva / Editar Venta ───────────────────────────────────
function VentaModal({ venta, onSave, onClose, productos, comisionesML, t, isDark }) {
  const tc = t || DARK
  const isEdit = !!venta

  const [form, setForm] = useState(() => {
    if (isEdit) return {
      productoId:    venta.productoId    || '',
      canal:         venta.canal         || 'MercadoLibre',
      fecha:         venta.fecha         || new Date().toISOString().split('T')[0],
      unidades:      venta.unidades      || 1,
      precioVenta:   venta.precioVenta   || '',
      comisionPct:   venta.comisionPct   ?? 13,
      comisionExtra: venta.comisionExtra ?? 0,
      estado:        venta.estado        || 'completada',
      notas:         venta.notas         || '',
      nroOrden:      venta.nroOrden      || '',
      tipoDocumento: venta.tipoDocumento || 'boleta',
    }
    return emptyForm(productos)
  })

  const [errors, setErrors]       = useState({})
  const [showProdDrop, setShowProdDrop] = useState(false)
  const [showCanalDrop, setShowCanalDrop] = useState(false)
  const [prodSearch, setProdSearch] = useState('')

  const set = (k, v) => {
    setForm(f => {
      const next = { ...f, [k]: v }
      // Al cambiar producto: actualizar comisión ML según categoría
      if (k === 'productoId') {
        const prod = productos.find(p => p.id === v)
        if (prod && next.canal === 'MercadoLibre') {
          next.comisionPct = comisionesML[prod.categoria] ?? 13
          next.precioVenta = prod.precioVenta ?? ''
        }
      }
      // Al cambiar canal: ajustar comisión
      if (k === 'canal') {
        if (v !== 'MercadoLibre') next.comisionPct = 0
        else {
          const prod = productos.find(p => p.id === next.productoId)
          if (prod) next.comisionPct = comisionesML[prod.categoria] ?? 13
        }
      }
      return next
    })
    setErrors(e => ({ ...e, [k]: '' }))
  }

  const prodSeleccionado = productos.find(p => p.id === form.productoId)
  const prodsFiltrados   = productos.filter(p =>
    !prodSearch ||
    p.nombre.toLowerCase().includes(prodSearch.toLowerCase()) ||
    (p.sku||'').toLowerCase().includes(prodSearch.toLowerCase())
  )

  const calc = form.precioVenta && parseFloat(form.precioVenta) > 0
    ? calcVenta({
        precioVenta:    parseFloat(form.precioVenta),
        comisionPct:    parseFloat(form.comisionPct) || 0,
        costoUnitario:  prodSeleccionado?.costoCPP || prodSeleccionado?.ultimoCostoTotal || 0,
        unidades:       parseInt(form.unidades) || 1,
        comisionExtra:  parseFloat(form.comisionExtra) || 0,
      })
    : null

  const validate = () => {
    const e = {}
    if (!form.productoId)  e.productoId  = 'Selecciona un producto'

    const vFecha = validateDate(form.fecha, { required: true, notFuture: true, label: 'Fecha' })
    if (!vFecha.valid) e.fecha = vFecha.error

    const vPrecio = validateNumber(form.precioVenta, { min: 1, required: true, integer: true, label: 'Precio de venta' })
    if (!vPrecio.valid) e.precioVenta = vPrecio.error

    const vUnidades = validateNumber(form.unidades, { min: 1, required: true, integer: true, label: 'Unidades' })
    if (!vUnidades.valid) e.unidades = vUnidades.error

    const vComision = validateNumber(form.comisionPct, { min: 0, max: 100, label: 'Comisión' })
    if (!vComision.valid) e.comisionPct = vComision.error

    const vComExtra = validateNumber(form.comisionExtra, { min: 0, label: 'Comisión extra' })
    if (!vComExtra.valid) e.comisionExtra = vComExtra.error

    if (prodSeleccionado && form.estado === 'completada' && !e.unidades) {
      const nuevasUnidades = parseInt(form.unidades) || 0
      const unidadesYaDescontadas = (isEdit && venta?.estado === 'completada') ? (venta?.unidades || 0) : 0
      const stockDisponible = (prodSeleccionado.stock || 0) + unidadesYaDescontadas
      if (nuevasUnidades > stockDisponible) {
        e.unidades = `Stock insuficiente (disponible: ${stockDisponible})`
      }
    }
    return e
  }

  const handleSave = () => {
    const e = validate()
    if (Object.keys(e).length) { setErrors(e); return }
    const c = calcVenta({
      precioVenta:   parseFloat(form.precioVenta),
      comisionPct:   parseFloat(form.comisionPct) || 0,
      costoUnitario: prodSeleccionado?.costoCPP || prodSeleccionado?.ultimoCostoTotal || 0,
      unidades:      parseInt(form.unidades) || 1,
      comisionExtra: parseFloat(form.comisionExtra) || 0,
    })
    onSave({
      ...(venta || {}),
      ...form,
      notas:         sanitizeString(form.notas || ''),
      nroOrden:      sanitizeString(form.nroOrden || ''),
      precioVenta:   parseFloat(form.precioVenta),
      comisionPct:   parseFloat(form.comisionPct) || 0,
      comisionExtra: parseFloat(form.comisionExtra) || 0,
      unidades:      parseInt(form.unidades) || 1,
      ...c,
    })
  }

  const inpStyle = (hasErr) => ({
    width:'100%', padding:'9px 12px', borderRadius:8,
    border:`1px solid ${hasErr ? '#ef4444' : tc.borderInput}`,
    background: tc.bgInput, color: tc.textPrimary, fontSize:13,
    fontFamily:"'Plus Jakarta Sans',sans-serif", outline:'none',
  })
  const lbl = (txt, req) => (
    <div style={{ fontSize:10.5, fontWeight:700, color: tc.textFaint,
      letterSpacing:0.8, textTransform:'uppercase', marginBottom:5 }}>
      {txt}{req && <span style={{ color:'#ef4444', marginLeft:2 }}>*</span>}
    </div>
  )
  const errMsg = (k) => errors[k] && <div style={{ fontSize:10.5, color:'#f87171', marginTop:3 }}>{errors[k]}</div>

  return (
    <div onClick={onClose} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.75)',
      display:'flex', alignItems:'center', justifyContent:'center', zIndex:300, backdropFilter:'blur(6px)' }}>
      <div onClick={e => e.stopPropagation()} style={{ background: tc.bgPanel,
        border:`1px solid ${tc.border}`, borderRadius:20, width:620,
        maxHeight:'92vh', overflowY:'auto', boxShadow:'0 40px 80px rgba(0,0,0,0.65)' }}>

        {/* Header */}
        <div style={{ padding:'22px 26px 16px', borderBottom:`1px solid ${tc.border}`,
          display:'flex', justifyContent:'space-between', alignItems:'center',
          position:'sticky', top:0, background: tc.bgPanel, zIndex:1 }}>
          <div>
            <div style={{ fontSize:17, fontWeight:800, color: tc.textPrimary }}>
              {isEdit ? 'Editar Venta' : 'Registrar Nueva Venta'}
            </div>
            <div style={{ fontSize:11, color: tc.textFaint, marginTop:2 }}>
              IVA calculado sobre precio final (incluido en precio de venta)
            </div>
          </div>
          <button onClick={onClose} style={{ background:`${tc.border}40`, border:`1px solid ${tc.border}`,
            borderRadius:8, cursor:'pointer', color: tc.textMuted, padding:7, display:'flex' }}>
            <X size={15}/>
          </button>
        </div>

        <div style={{ padding:'20px 26px 26px' }}>

          {/* Seleccionar producto */}
          <div style={{ marginBottom:14 }}>
            {lbl('Producto vendido', true)}
            <div style={{ position:'relative' }}>
              <button onClick={() => setShowProdDrop(!showProdDrop)} style={{
                width:'100%', padding:'9px 12px', borderRadius:8,
                border:`1px solid ${errors.productoId ? '#ef4444' : tc.borderInput}`,
                background: tc.bgInput, color: tc.textPrimary, fontSize:13,
                cursor:'pointer', display:'flex', justifyContent:'space-between', alignItems:'center',
                fontFamily:"'Plus Jakarta Sans',sans-serif" }}>
                {prodSeleccionado ? (
                  <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                    <span style={{ fontFamily:"'JetBrains Mono',monospace", fontSize:11, color: tc.accentText,
                      background: tc.accentBg, padding:'1px 7px', borderRadius:4 }}>{prodSeleccionado.sku}</span>
                    <span>{prodSeleccionado.nombre}</span>
                    <span style={{ fontSize:11, color: tc.textFaint }}>Stock: {prodSeleccionado.stock}</span>
                  </div>
                ) : <span style={{ color: tc.textFaint }}>Seleccionar producto...</span>}
                <ChevronDown size={13} color={tc.textMuted}/>
              </button>
              {showProdDrop && (
                <div style={{ position:'absolute', top:42, left:0, right:0,
                  background: tc.bgPanel, border:`1px solid ${tc.border}`, borderRadius:12,
                  zIndex:20, boxShadow:'0 16px 40px rgba(0,0,0,0.4)' }}>
                  <div style={{ padding:'10px 12px', borderBottom:`1px solid ${tc.border}` }}>
                    <input value={prodSearch} onChange={e => setProdSearch(e.target.value)}
                      placeholder="Buscar..." autoFocus
                      style={{ width:'100%', padding:'7px 10px', borderRadius:7,
                        border:`1px solid ${tc.borderInput}`, background: tc.bgInput,
                        color: tc.textPrimary, fontSize:12.5, outline:'none' }}/>
                  </div>
                  <div style={{ maxHeight:200, overflowY:'auto' }}>
                    {prodsFiltrados.map(p => (
                      <div key={p.id} onClick={() => { set('productoId', p.id); setShowProdDrop(false); setProdSearch('') }}
                        style={{ padding:'9px 14px', cursor:'pointer',
                          background: form.productoId===p.id ? tc.accentBg:'transparent',
                          display:'flex', alignItems:'center', gap:10 }}
                        onMouseEnter={e => { if(form.productoId!==p.id) e.currentTarget.style.background=isDark?'rgba(255,255,255,0.03)':'rgba(0,0,0,0.03)' }}
                        onMouseLeave={e => { if(form.productoId!==p.id) e.currentTarget.style.background='transparent' }}>
                        <span style={{ fontSize:11, fontFamily:"'JetBrains Mono',monospace",
                          color: tc.accentText, background: tc.accentBg,
                          padding:'1px 6px', borderRadius:4, flexShrink:0 }}>{p.sku}</span>
                        <span style={{ fontSize:12.5, color: tc.textSecond, flex:1 }}>{p.nombre}</span>
                        <span style={{ fontSize:11, color: p.stock<=0 ? '#f87171':tc.textFaint, flexShrink:0 }}>
                          Stock: {p.stock}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {errMsg('productoId')}
          </div>

          {/* Canal + Fecha + N° orden */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:14, marginBottom:14 }}>
            <div>
              {lbl('Canal de venta')}
              <div style={{ position:'relative' }}>
                <button onClick={() => setShowCanalDrop(!showCanalDrop)} style={{
                  width:'100%', padding:'9px 12px', borderRadius:8,
                  border:`1px solid ${tc.borderInput}`, background: tc.bgInput,
                  color: tc.textPrimary, fontSize:13, cursor:'pointer',
                  display:'flex', justifyContent:'space-between', alignItems:'center',
                  fontFamily:"'Plus Jakarta Sans',sans-serif" }}>
                  {form.canal}<ChevronDown size={13} color={tc.textMuted}/>
                </button>
                {showCanalDrop && (
                  <div style={{ position:'absolute', top:40, left:0, right:0,
                    background: tc.bgPanel, border:`1px solid ${tc.border}`,
                    borderRadius:10, zIndex:10, boxShadow:'0 12px 30px rgba(0,0,0,0.3)' }}>
                    {CANALES.map(c => (
                      <div key={c} onClick={() => { set('canal', c); setShowCanalDrop(false) }}
                        style={{ padding:'9px 13px', fontSize:12.5,
                          color: form.canal===c ? tc.accentText : tc.textMuted,
                          cursor:'pointer', background: form.canal===c ? tc.accentBg:'transparent' }}>
                        {c}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div>
              {lbl('Fecha de venta')}
              <input type="date" value={form.fecha} onChange={e => set('fecha', e.target.value)}
                style={{ ...inpStyle(false), fontFamily:"'JetBrains Mono',monospace" }}
                onFocus={e => e.target.style.borderColor='#3b82f6'}
                onBlur={e  => e.target.style.borderColor= tc.borderInput}
              />
            </div>
            <div>
              {lbl('N° orden / ID venta')}
              <input value={form.nroOrden} onChange={e => set('nroOrden', e.target.value)}
                placeholder="Ej: #1234567890"
                style={{ ...inpStyle(false), fontFamily:"'JetBrains Mono',monospace" }}
                onFocus={e => e.target.style.borderColor='#3b82f6'}
                onBlur={e  => e.target.style.borderColor= tc.borderInput}
              />
            </div>
          </div>

          {/* Tipo de documento */}
          <div style={{ marginBottom:14 }}>
            {lbl('Tipo de documento tributario')}
            <div style={{ display:'flex', gap:8 }}>
              {TIPOS_DOCUMENTO.map(td => (
                <button key={td.id} onClick={() => set('tipoDocumento', td.id)} style={{
                  flex:1, display:'flex', alignItems:'center', justifyContent:'center', gap:7,
                  padding:'8px 14px', borderRadius:8, border:'1px solid',
                  borderColor: form.tipoDocumento===td.id ? '#3b82f6' : tc.borderInput,
                  background: form.tipoDocumento===td.id ? (isDark ? 'rgba(59,130,246,0.1)':'rgba(219,234,254,0.6)') : tc.bgInput,
                  color: form.tipoDocumento===td.id ? (isDark ? '#93c5fd':'#1d4ed8') : tc.textMuted,
                  fontSize:12.5, fontWeight:600, cursor:'pointer',
                  fontFamily:"'Plus Jakarta Sans',sans-serif" }}>
                  <FileText size={13}/>
                  {td.label}
                </button>
              ))}
            </div>
            <div style={{ fontSize:10, color: tc.textGhost, marginTop:4 }}>
              {form.tipoDocumento === 'boleta'
                ? 'Boleta: para consumidores finales (ventas ML, directas). El comprobante de Mercado Pago puede servir como boleta.'
                : 'Factura: cuando el comprador la solicita (necesita RUT y giro del cliente).'}
            </div>
          </div>

          {/* Precio + Unidades + Comisión */}
          <div style={{ background: isDark ? 'rgba(37,99,235,0.06)':'rgba(219,234,254,0.5)',
            border:`1px solid ${isDark ? 'rgba(37,99,235,0.15)':'#bfdbfe'}`,
            borderRadius:12, padding:'14px 16px', marginBottom:14 }}>
            <div style={{ fontSize:11, fontWeight:700, color: tc.accentText,
              textTransform:'uppercase', letterSpacing:1, marginBottom:12 }}>
              💰 Precio y condiciones de la venta
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1.2fr 0.8fr 1fr 1fr', gap:12 }}>
              <div>
                {lbl('Precio de venta (CLP)', true)}
                <input type="number" value={form.precioVenta}
                  onChange={e => { const v = e.target.value; if (v === '' || Number(v) >= 0) set('precioVenta', v) }}
                  placeholder="Ej: 18990"
                  style={{ ...inpStyle(errors.precioVenta), fontFamily:"'JetBrains Mono',monospace" }}
                  onFocus={e => e.target.style.borderColor='#3b82f6'}
                  onBlur={e  => e.target.style.borderColor= errors.precioVenta ? '#ef4444':tc.borderInput}
                />
                {errMsg('precioVenta')}
                {form.precioVenta > 0 && (
                  <div style={{ fontSize:10, color: tc.textGhost, marginTop:2 }}>
                    IVA incluido: {formatCLP(Math.round(parseFloat(form.precioVenta)*19/119))} |
                    Neto: {formatCLP(Math.round(parseFloat(form.precioVenta)*100/119))}
                  </div>
                )}
              </div>
              <div>
                {lbl('Unidades', true)}
                <input type="number" value={form.unidades}
                  onChange={e => { const v = e.target.value; if (v === '' || Number(v) >= 0) set('unidades', v) }}
                  placeholder="1"
                  style={{ ...inpStyle(errors.unidades), fontFamily:"'JetBrains Mono',monospace" }}
                  onFocus={e => e.target.style.borderColor='#3b82f6'}
                  onBlur={e  => e.target.style.borderColor= errors.unidades ? '#ef4444':tc.borderInput}
                />
                {errMsg('unidades')}
              </div>
              <div>
                {lbl(`Comisión ${form.canal} %`)}
                <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                  <input type="number" value={form.comisionPct}
                    onChange={e => { const v = e.target.value; if (v === '') set('comisionPct', ''); else { const n = Number(v); if (!isNaN(n) && n >= 0 && n <= 100) set('comisionPct', v) } }}
                    min="0" max="100" step="0.5"
                    style={{ ...inpStyle(errors.comisionPct), fontFamily:"'JetBrains Mono',monospace" }}
                    onFocus={e => e.target.style.borderColor='#3b82f6'}
                    onBlur={e  => e.target.style.borderColor= errors.comisionPct ? '#ef4444' : tc.borderInput}
                  />
                </div>
                {errMsg('comisionPct')}
                {form.canal === 'MercadoLibre' && prodSeleccionado && (
                  <div style={{ fontSize:10, color: tc.textGhost, marginTop:2 }}>
                    Categoría {prodSeleccionado.categoria}: {COMISIONES_ML[prodSeleccionado.categoria]||13}% estándar ML
                  </div>
                )}
                {form.canal !== 'MercadoLibre' && (
                  <div style={{ fontSize:10, color: tc.textGhost, marginTop:2 }}>0% para venta directa</div>
                )}
              </div>
              <div>
                {lbl('Comisión extra (CLP)')}
                <input type="number" value={form.comisionExtra}
                  onChange={e => { const v = e.target.value; if (v === '' || Number(v) >= 0) set('comisionExtra', v === '' ? 0 : v) }}
                  placeholder="0"
                  style={{ ...inpStyle(false), fontFamily:"'JetBrains Mono',monospace" }}
                  onFocus={e => e.target.style.borderColor='#3b82f6'}
                  onBlur={e  => e.target.style.borderColor= tc.borderInput}
                />
                <div style={{ fontSize:10, color: tc.textGhost, marginTop:2 }}>
                  Cargos adicionales: envío, impuestos ML, costos operativos
                </div>
              </div>
            </div>
          </div>

          {/* Resumen de la venta */}
          {calc && (
            <div style={{ background: isDark ? 'rgba(16,185,129,0.05)':'rgba(209,250,229,0.4)',
              border:`1px solid ${isDark ? 'rgba(16,185,129,0.15)':'#6ee7b7'}`,
              borderRadius:12, padding:'14px 16px', marginBottom:14 }}>
              <div style={{ fontSize:11, fontWeight:700, color:'#10b981',
                textTransform:'uppercase', letterSpacing:1, marginBottom:12 }}>
                📊 Resumen de la venta
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:10 }}>
                {[
                  ['Precio venta total', formatCLP(calc.total)],
                  ['IVA débito (19% incluido)', formatCLP(calc.ivaDebito)],
                  ['Neto sin IVA', formatCLP(calc.neto)],
                  [`Comisión ${form.canal} (${form.comisionPct}%)`, `- ${formatCLP(calc.comision)}`],
                  ...(calc.comisionExtra > 0 ? [['Comisión extra (cargos adicionales)', `- ${formatCLP(calc.comisionExtra)}`]] : []),
                  ['Ingreso neto', formatCLP(calc.ingresoNeto)],
                  ['Costo mercadería', `- ${formatCLP(calc.costo)}`],
                ].map(([k,v]) => (
                  <div key={k} style={{ display:'flex', justifyContent:'space-between',
                    padding:'5px 0', borderBottom:`1px solid ${isDark ? 'rgba(16,185,129,0.1)':'rgba(16,185,129,0.15)'}` }}>
                    <span style={{ fontSize:11.5, color: tc.textFaint }}>{k}</span>
                    <span style={{ fontSize:11.5, fontWeight:600, color: tc.textSecond,
                      fontFamily:"'JetBrains Mono',monospace" }}>{v}</span>
                  </div>
                ))}
              </div>
              {/* Utilidad y margen */}
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
                background: isDark ? 'rgba(16,185,129,0.08)':'rgba(209,250,229,0.6)',
                borderRadius:8, padding:'10px 14px' }}>
                <div>
                  <div style={{ fontSize:10, color:'#10b981', marginBottom:2 }}>UTILIDAD BRUTA</div>
                  <div style={{ fontSize:11, color: tc.textFaint }}>
                    {!(prodSeleccionado?.costoCPP || prodSeleccionado?.ultimoCostoTotal) && 'Sin costo asignado · registra una importación'}
                  </div>
                </div>
                <div style={{ textAlign:'right' }}>
                  <div style={{ fontSize:22, fontWeight:800,
                    color: calc.utilidad >= 0 ? '#34d399':'#f87171',
                    fontFamily:"'JetBrains Mono',monospace" }}>
                    {formatCLP(calc.utilidad)}
                  </div>
                  <div style={{ fontSize:12, color: tc.textFaint, marginTop:1 }}>
                    Margen: <strong style={{ color: calc.margen >= 30 ? '#34d399' : calc.margen >= 15 ? '#fbbf24' : '#f87171' }}>
                      {calc.margen.toFixed(1)}%
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Estado + Notas */}
          <div style={{ display:'grid', gridTemplateColumns:'auto 1fr', gap:14, marginBottom:20 }}>
            <div>
              {lbl('Estado')}
              <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                {ESTADOS.map(e => (
                  <button key={e.id} onClick={() => set('estado', e.id)} style={{
                    display:'flex', alignItems:'center', gap:8, padding:'7px 14px',
                    borderRadius:8, border:`1px solid`,
                    borderColor: form.estado===e.id ? e.color : tc.borderInput,
                    background: form.estado===e.id ? `${e.color}15` : tc.bgInput,
                    color: form.estado===e.id ? e.color : tc.textMuted,
                    fontSize:12, fontWeight:600, cursor:'pointer' }}>
                    <e.icon size={13}/>{e.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              {lbl('Notas')}
              <textarea value={form.notas} onChange={e => set('notas', e.target.value)}
                placeholder="Observaciones, número de seguimiento, reclamos..."
                rows={5}
                style={{ width:'100%', padding:'9px 12px', borderRadius:8,
                  border:`1px solid ${tc.borderInput}`, background: tc.bgInput,
                  color: tc.textPrimary, fontSize:13, resize:'vertical', outline:'none',
                  fontFamily:"'Plus Jakarta Sans',sans-serif" }}
                onFocus={e => e.target.style.borderColor='#3b82f6'}
                onBlur={e  => e.target.style.borderColor= tc.borderInput}
              />
            </div>
          </div>

          {/* Acciones */}
          <div style={{ display:'flex', gap:10 }}>
            <button onClick={onClose} style={{ flex:1, padding:'11px', borderRadius:9,
              background:'transparent', border:`1px solid ${tc.border}`,
              color: tc.textMuted, fontSize:13, fontWeight:600, cursor:'pointer' }}>
              Cancelar
            </button>
            <button onClick={handleSave} style={{ flex:2, padding:'11px', borderRadius:9,
              background:'linear-gradient(135deg,#1d4ed8,#0891b2)', border:'none',
              color:'white', fontSize:13, fontWeight:700, cursor:'pointer',
              display:'flex', alignItems:'center', justifyContent:'center', gap:7 }}
              onMouseEnter={e => e.currentTarget.style.opacity='0.88'}
              onMouseLeave={e => e.currentTarget.style.opacity='1'}>
              <Save size={14}/>{isEdit ? 'Guardar cambios':'Registrar venta'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Motivos de devolución ───────────────────────────────────────
const MOTIVOS_DEVOLUCION = [
  'Defecto del producto',
  'Insatisfacción del cliente',
  'Error en el pedido',
  'Otro',
]

// ─── MODAL Devolución ────────────────────────────────────────────
function DevolucionModal({ venta, onConfirm, onClose, productos, t, isDark }) {
  const tc = t || DARK
  const prod = productos.find(p => p.id === venta.productoId)

  const [motivo, setMotivo] = useState('Defecto del producto')
  const [unidadesDevueltas, setUnidadesDevueltas] = useState(venta.unidades || 1)
  const [notas, setNotas] = useState('')
  const [showMotivoDrop, setShowMotivoDrop] = useState(false)

  const inpStyle = (hasErr) => ({
    width:'100%', padding:'9px 12px', borderRadius:8,
    border:`1px solid ${hasErr ? '#ef4444' : tc.borderInput}`,
    background: tc.bgInput, color: tc.textPrimary, fontSize:13,
    fontFamily:"'Plus Jakarta Sans',sans-serif", outline:'none',
  })
  const lbl = (txt, req) => (
    <div style={{ fontSize:10.5, fontWeight:700, color: tc.textFaint,
      letterSpacing:0.8, textTransform:'uppercase', marginBottom:5 }}>
      {txt}{req && <span style={{ color:'#ef4444', marginLeft:2 }}>*</span>}
    </div>
  )

  const montoDevolucion = useMemo(() => {
    if (!venta.precioVenta) return null
    return calcVenta({
      precioVenta:   venta.precioVenta,
      comisionPct:   venta.comisionPct || 0,
      costoUnitario: prod?.costoCPP || prod?.ultimoCostoTotal || 0,
      unidades:      unidadesDevueltas,
      comisionExtra: Math.round((venta.comisionExtra || 0) / (venta.unidades || 1) * unidadesDevueltas),
    })
  }, [venta, prod, unidadesDevueltas])

  const handleConfirm = () => {
    if (unidadesDevueltas < 1 || unidadesDevueltas > venta.unidades) return
    onConfirm({ motivo, unidadesDevueltas, notas })
  }

  return (
    <div onClick={onClose} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.75)',
      display:'flex', alignItems:'center', justifyContent:'center', zIndex:300, backdropFilter:'blur(6px)' }}>
      <div onClick={e => e.stopPropagation()} style={{ background: tc.bgPanel,
        border:`1px solid ${tc.border}`, borderRadius:20, width:520,
        maxHeight:'92vh', overflowY:'auto', boxShadow:'0 40px 80px rgba(0,0,0,0.65)' }}>

        {/* Header */}
        <div style={{ padding:'22px 26px 16px', borderBottom:`1px solid ${tc.border}`,
          display:'flex', justifyContent:'space-between', alignItems:'center',
          position:'sticky', top:0, background: tc.bgPanel, zIndex:1 }}>
          <div>
            <div style={{ fontSize:17, fontWeight:800, color: tc.textPrimary }}>
              Registrar Devolución
            </div>
            <div style={{ fontSize:11, color: tc.textFaint, marginTop:2 }}>
              Se generará una Nota de Crédito y se repondrá el stock
            </div>
          </div>
          <button onClick={onClose} style={{ background:`${tc.border}40`, border:`1px solid ${tc.border}`,
            borderRadius:8, cursor:'pointer', color: tc.textMuted, padding:7, display:'flex' }}>
            <X size={15}/>
          </button>
        </div>

        <div style={{ padding:'20px 26px 26px' }}>

          {/* Info de la venta */}
          {prod && (
            <div style={{ background: isDark ? 'rgba(37,99,235,0.06)':'rgba(219,234,254,0.5)',
              border:`1px solid ${isDark ? 'rgba(37,99,235,0.15)':'#bfdbfe'}`,
              borderRadius:12, padding:'12px 16px', marginBottom:16 }}>
              <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:6 }}>
                <span style={{ fontSize:11, fontFamily:"'JetBrains Mono',monospace",
                  color: tc.accentText, background: tc.accentBg,
                  padding:'1px 7px', borderRadius:4 }}>{prod.sku}</span>
                <span style={{ fontSize:13, fontWeight:700, color: tc.textPrimary }}>{prod.nombre}</span>
              </div>
              <div style={{ display:'flex', gap:14, fontSize:11.5, color: tc.textFaint }}>
                <span>{venta.unidades} un. x {formatCLP(venta.precioVenta)}</span>
                <span>Total: {formatCLP(venta.total)}</span>
                <span>{venta.canal}</span>
                <span>{venta.fecha}</span>
              </div>
            </div>
          )}

          {/* Motivo */}
          <div style={{ marginBottom:14 }}>
            {lbl('Motivo de devolución', true)}
            <div style={{ position:'relative' }}>
              <button onClick={() => setShowMotivoDrop(!showMotivoDrop)} style={{
                width:'100%', padding:'9px 12px', borderRadius:8,
                border:`1px solid ${tc.borderInput}`, background: tc.bgInput,
                color: tc.textPrimary, fontSize:13, cursor:'pointer',
                display:'flex', justifyContent:'space-between', alignItems:'center',
                fontFamily:"'Plus Jakarta Sans',sans-serif" }}>
                {motivo}<ChevronDown size={13} color={tc.textMuted}/>
              </button>
              {showMotivoDrop && (
                <div style={{ position:'absolute', top:40, left:0, right:0,
                  background: tc.bgPanel, border:`1px solid ${tc.border}`,
                  borderRadius:10, zIndex:10, boxShadow:'0 12px 30px rgba(0,0,0,0.3)' }}>
                  {MOTIVOS_DEVOLUCION.map(m => (
                    <div key={m} onClick={() => { setMotivo(m); setShowMotivoDrop(false) }}
                      style={{ padding:'9px 13px', fontSize:12.5,
                        color: motivo===m ? tc.accentText : tc.textMuted,
                        cursor:'pointer', background: motivo===m ? tc.accentBg:'transparent' }}>
                      {m}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Unidades devueltas */}
          <div style={{ marginBottom:14 }}>
            {lbl(`Unidades a devolver (máx: ${venta.unidades})`, true)}
            <input type="number" value={unidadesDevueltas}
              min={1} max={venta.unidades}
              onChange={e => {
                const v = e.target.value
                if (v === '') { setUnidadesDevueltas(''); return }
                const n = parseInt(v)
                if (!isNaN(n) && n >= 1 && n <= venta.unidades) setUnidadesDevueltas(n)
              }}
              style={{ ...inpStyle(false), fontFamily:"'JetBrains Mono',monospace", width:140 }}
              onFocus={e => e.target.style.borderColor='#3b82f6'}
              onBlur={e  => e.target.style.borderColor= tc.borderInput}
            />
            {unidadesDevueltas < venta.unidades && unidadesDevueltas >= 1 && (
              <div style={{ fontSize:10.5, color:'#f59e0b', marginTop:4 }}>
                Devolución parcial: {unidadesDevueltas} de {venta.unidades} unidades
              </div>
            )}
          </div>

          {/* Notas */}
          <div style={{ marginBottom:16 }}>
            {lbl('Notas adicionales')}
            <textarea value={notas} onChange={e => setNotas(e.target.value)}
              placeholder="Detalles adicionales sobre la devolución..."
              rows={3}
              style={{ width:'100%', padding:'9px 12px', borderRadius:8,
                border:`1px solid ${tc.borderInput}`, background: tc.bgInput,
                color: tc.textPrimary, fontSize:13, resize:'vertical', outline:'none',
                fontFamily:"'Plus Jakarta Sans',sans-serif" }}
              onFocus={e => e.target.style.borderColor='#3b82f6'}
              onBlur={e  => e.target.style.borderColor= tc.borderInput}
            />
          </div>

          {/* Resumen NC */}
          {montoDevolucion && (
            <div style={{ background: isDark ? 'rgba(239,68,68,0.05)':'rgba(254,226,226,0.4)',
              border:`1px solid ${isDark ? 'rgba(239,68,68,0.15)':'#fca5a5'}`,
              borderRadius:12, padding:'14px 16px', marginBottom:18 }}>
              <div style={{ fontSize:11, fontWeight:700, color:'#ef4444',
                textTransform:'uppercase', letterSpacing:1, marginBottom:10 }}>
                Nota de Crédito a generar
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6 }}>
                {[
                  ['Monto total', `- ${formatCLP(montoDevolucion.total)}`],
                  ['IVA débito reverso', `- ${formatCLP(montoDevolucion.ivaDebito)}`],
                  ['Neto reverso', `- ${formatCLP(montoDevolucion.neto)}`],
                  ['Unidades repuestas', `+ ${unidadesDevueltas}`],
                ].map(([k,v]) => (
                  <div key={k} style={{ display:'flex', justifyContent:'space-between',
                    padding:'4px 0', borderBottom:`1px solid ${isDark ? 'rgba(239,68,68,0.1)':'rgba(239,68,68,0.12)'}` }}>
                    <span style={{ fontSize:11.5, color: tc.textFaint }}>{k}</span>
                    <span style={{ fontSize:11.5, fontWeight:600, color:'#f87171',
                      fontFamily:"'JetBrains Mono',monospace" }}>{v}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Acciones */}
          <div style={{ display:'flex', gap:10 }}>
            <button onClick={onClose} style={{ flex:1, padding:'11px', borderRadius:9,
              background:'transparent', border:`1px solid ${tc.border}`,
              color: tc.textMuted, fontSize:13, fontWeight:600, cursor:'pointer' }}>
              Cancelar
            </button>
            <button onClick={handleConfirm} style={{ flex:2, padding:'11px', borderRadius:9,
              background:'linear-gradient(135deg,#dc2626,#ef4444)', border:'none',
              color:'white', fontSize:13, fontWeight:700, cursor:'pointer',
              display:'flex', alignItems:'center', justifyContent:'center', gap:7 }}
              onMouseEnter={e => e.currentTarget.style.opacity='0.88'}
              onMouseLeave={e => e.currentTarget.style.opacity='1'}>
              <RotateCcw size={14}/>Confirmar devolución
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────
export default function Ventas({ data, currentYear, onDataChange, t, isDark }) {
  const tc = t || DARK
  const ventas    = data.ventas_reg   || []   // ventas registradas (no confundir con data.ventas = meses)
  const productos = data.productos    || []

  const [comisionesML, setComisionesML] = useState(loadComisionesML)
  useEffect(() => { setComisionesML(loadComisionesML()) }, [])

  const [busqueda, setBusqueda]           = useState('')
  const [filtroEstado, setFiltroEstado]   = useState('todos')
  const [filtroCanal, setFiltroCanal]     = useState('todos')
  const [filtroMes, setFiltroMes]         = useState(new Date().getMonth() + 1)
  const [modalNuevo, setModalNuevo]       = useState(false)
  const [editando, setEditando]           = useState(null)
  const [eliminando, setEliminando]       = useState(null)
  const [detalle, setDetalle]             = useState(null)
  const [showEstFilter, setShowEstFilter]     = useState(false)
  const [showCanalFilter, setShowCanalFilter] = useState(false)
  const [showMesFiltro, setShowMesFiltro]     = useState(false)
  const [showInfoFacturacion, setShowInfoFacturacion] = useState(false)
  const [devolviendo, setDevolviendo]               = useState(null)
  const [mlSyncing, setMlSyncing]                   = useState(false)
  const [dteEmitting, setDteEmitting]               = useState(null) // ventaId being emitted
  const [dteMsg, setDteMsg]                         = useState('')
  const [mlSyncMsg, setMlSyncMsg]                   = useState('')

  const ventasFiltradas = useMemo(() => {
    let arr = [...ventas]
    if (filtroMes !== 0) arr = arr.filter(v => new Date(v.fecha + 'T12:00:00').getMonth() + 1 === filtroMes)
    if (busqueda.trim()) {
      const b = busqueda.toLowerCase()
      arr = arr.filter(v =>
        (productos.find(p=>p.id===v.productoId)?.nombre||'').toLowerCase().includes(b) ||
        (v.canal||'').toLowerCase().includes(b) ||
        (v.nroOrden||'').toLowerCase().includes(b)
      )
    }
    if (filtroEstado !== 'todos') arr = arr.filter(v => v.estado === filtroEstado)
    if (filtroCanal  !== 'todos') arr = arr.filter(v => v.canal  === filtroCanal)
    return arr.sort((a,b) => new Date(b.fecha) - new Date(a.fecha))
  }, [ventas, busqueda, filtroEstado, filtroCanal, filtroMes, productos])

  const kpis = useMemo(() => {
    const completadas = ventas.filter(v => v.estado === 'completada')
    return {
      totalVentas:   completadas.length,
      ingresoTotal:  completadas.reduce((a,v)=>a+(v.ingresoNeto||0),0),
      utilidadTotal: completadas.reduce((a,v)=>a+(v.utilidad||0),0),
      ivaAcumulado:  completadas.reduce((a,v)=>a+(v.ivaDebito||0),0),
    }
  }, [ventas])

  const saveData = (nuevaData) => onDataChange(nuevaData)

  const handleSave = (venta) => {
    const wasCompletada = editando?.estado === 'completada'
    const isCompletada  = venta.estado     === 'completada'
    const wasDevuelta   = editando?.estado === 'devuelta'
    const isDevuelta    = venta.estado     === 'devuelta'

    let nuevosProductos = [...productos]
    const prod = nuevosProductos.find(p => p.id === venta.productoId)

    if (prod) {
      const oldUnidades = editando?.unidades || 0
      const newUnidades = venta.unidades     || 0

      let deltaStock = 0 // positivo = sube stock, negativo = baja stock

      if (!editando) {
        // ── NUEVA VENTA ──────────────────────────────────────────
        if (isCompletada) deltaStock = -newUnidades  // descontar

      } else {
        // ── EDICIÓN DE VENTA EXISTENTE ───────────────────────────
        if (wasCompletada && isCompletada) {
          // Seguía completada: ajustar solo la diferencia de unidades
          deltaStock = -(newUnidades - oldUnidades)  // más unidades → baja más stock

        } else if (wasCompletada && !isCompletada) {
          // Era completada, ahora no (pendiente/devuelta): devolver unidades antiguas
          deltaStock = +oldUnidades

        } else if (!wasCompletada && isCompletada) {
          // No era completada, ahora sí: descontar las nuevas unidades
          deltaStock = -newUnidades

        } else if (wasDevuelta && isDevuelta) {
          // Seguía devuelta: sin cambio en stock (ya estaba repuesto)
          deltaStock = 0
        }
      }

      if (deltaStock !== 0) {
        const nuevoStock = Math.max(0, prod.stock + deltaStock)
        const motivo = isCompletada
          ? `Venta ${venta.canal}${venta.nroOrden ? ' ' + venta.nroOrden : ''}`.trim()
          : isDevuelta ? 'Devolución de venta' : 'Ajuste por edición'
        nuevosProductos = nuevosProductos.map(p => p.id === prod.id
          ? { ...p, stock: nuevoStock, alerta: nuevoStock <= (p.stockMinimo||5),
              historial: [...(p.historial||[]), {
                tipo:          deltaStock < 0 ? 'salida' : 'entrada',
                cantidad:      Math.abs(deltaStock),
                motivo,
                fecha:         venta.fecha,
                stockAnterior: prod.stock,
                stockNuevo:    nuevoStock,
              }] }
          : p)
      }
    }

    let nuevasVentas
    if (editando) {
      nuevasVentas = ventas.map(v => v.id === venta.id ? venta : v)
    } else {
      const nuevoId = Math.max(0, ...ventas.map(v => v.id||0)) + 1
      nuevasVentas = [...ventas, { ...venta, id: nuevoId }]
    }

    saveData({ ...data, ventas_reg: nuevasVentas, productos: nuevosProductos })
    setModalNuevo(false); setEditando(null)
  }

  // ── Emitir DTE para una venta ──────────────────────────────────────
  const handleEmitDTE = async (v) => {
    if (!dteIsConfigured()) { setDteMsg('Configura tu proveedor DTE en Configuracion > Facturacion Electronica'); setTimeout(() => setDteMsg(''), 5000); return }
    if (v.dte?.trackId) { setDteMsg('Esta venta ya tiene un DTE emitido'); setTimeout(() => setDteMsg(''), 3000); return }

    setDteEmitting(v.id)
    try {
      const empresa = data.empresa || {}
      const result = await emitDTE(v, empresa)
      // Attach DTE info to the venta
      const updatedVentas = ventas.map(ve => ve.id === v.id
        ? { ...ve, dte: { folio: result.folio, trackId: result.trackId, status: result.status, tipo: result.tipo, tipoLabel: result.tipoLabel, emitidoAt: new Date().toISOString() } }
        : ve)
      saveData({ ...data, ventas_reg: updatedVentas })
      setDteMsg(`DTE ${result.tipoLabel} #${result.folio} emitido`)
    } catch (err) {
      setDteMsg(`Error DTE: ${err.message}`)
    }
    setDteEmitting(null)
    setTimeout(() => setDteMsg(''), 5000)
  }

  const handleDelete = (v) => {
    // Si era completada, reponer stock
    let nuevosProductos = [...productos]
    if (v.estado === 'completada') {
      const prod = nuevosProductos.find(p => p.id === v.productoId)
      if (prod) {
        const nuevoStock = prod.stock + (v.unidades||0)
        nuevosProductos = nuevosProductos.map(p => p.id === prod.id
          ? { ...p, stock: nuevoStock, alerta: nuevoStock <= (p.stockMinimo||5) }
          : p)
      }
    }
    saveData({ ...data, ventas_reg: ventas.filter(x => x.id !== v.id), productos: nuevosProductos })
    setEliminando(null)
    if (detalle?.id === v.id) setDetalle(null)
  }

  const handleDevolucion = (venta, { motivo, unidadesDevueltas, notas: notasDev }) => {
    // 1. Calcular montos de la NC (negativos)
    const prod = productos.find(p => p.id === venta.productoId)
    const comisionExtraProporcional = Math.round((venta.comisionExtra || 0) / (venta.unidades || 1) * unidadesDevueltas)
    const calc = calcVenta({
      precioVenta:   venta.precioVenta,
      comisionPct:   venta.comisionPct || 0,
      costoUnitario: prod?.costoCPP || prod?.ultimoCostoTotal || 0,
      unidades:      unidadesDevueltas,
      comisionExtra: comisionExtraProporcional,
    })

    const fechaDevolucion = new Date().toISOString().split('T')[0]

    // 2. Actualizar la venta original
    const ventaActualizada = {
      ...venta,
      estado:            'devuelta',
      motivoDevolucion:  motivo,
      fechaDevolucion,
      unidadesDevueltas,
    }

    // 3. Crear entrada NC (Nota de Crédito) con montos negativos
    const maxId = Math.max(0, ...ventas.map(v => v.id || 0))
    const ncEntry = {
      id:             maxId + 1,
      productoId:     venta.productoId,
      canal:          venta.canal,
      fecha:          fechaDevolucion,
      unidades:       unidadesDevueltas,
      precioVenta:    venta.precioVenta,
      comisionPct:    venta.comisionPct || 0,
      estado:         'completada',          // NC activa para que recalcVentasMensuales la procese
      tipoDocumento:  'nc_emitida',
      notas:          `NC por devolución: ${motivo}${notasDev ? ' — ' + notasDev : ''}`,
      nroOrden:       venta.nroOrden || '',
      comisionExtra:  comisionExtraProporcional,
      // Montos negativos
      total:          -calc.total,
      ivaDebito:      -calc.ivaDebito,
      neto:           -calc.neto,
      comision:       -calc.comision,
      ingresoNeto:    -calc.ingresoNeto,
      costo:          -calc.costo,
      utilidad:       -calc.utilidad,
      margen:         0,
      ventaOriginalId: venta.id,
    }

    // 4. Reponer stock
    let nuevosProductos = [...productos]
    if (prod) {
      const nuevoStock = prod.stock + unidadesDevueltas
      nuevosProductos = nuevosProductos.map(p => p.id === prod.id
        ? { ...p, stock: nuevoStock, alerta: nuevoStock <= (p.stockMinimo || 5),
            historial: [...(p.historial || []), {
              tipo:          'entrada',
              cantidad:      unidadesDevueltas,
              motivo:        `Devolución: ${motivo}`,
              fecha:         fechaDevolucion,
              stockAnterior: prod.stock,
              stockNuevo:    nuevoStock,
            }] }
        : p)
    }

    // 5. Guardar todo
    const nuevasVentas = ventas.map(v => v.id === venta.id ? ventaActualizada : v)
    nuevasVentas.push(ncEntry)

    saveData({ ...data, ventas_reg: nuevasVentas, productos: nuevosProductos })
    setDevolviendo(null)
    if (detalle?.id === venta.id) setDetalle(null)
  }

  // ── Sincronizar ventas ML ─────────────────────────────────
  const handleMLSync = async () => {
    setMlSyncing(true); setMlSyncMsg('')
    try {
      // Build product map: mlItemId → productoId
      const productoMap = {}
      productos.forEach(p => { if (p.mlItemId) productoMap[p.mlItemId] = p.id; if (p.sku) productoMap[p.sku] = p.id })

      const dateFrom = `${currentYear}-01-01T00:00:00.000-03:00`
      const dateTo = `${currentYear}-12-31T23:59:59.999-03:00`
      const result = await syncOrders({ dateFrom, dateTo, productoMap })

      // Dedup
      const newVentas = deduplicateVentas(ventas, result.ventas)
      if (newVentas.length === 0) {
        setMlSyncMsg(`Sin ventas nuevas (${result.total} órdenes revisadas)`)
      } else {
        // Enrich with calcs
        const enriched = newVentas.map(v => {
          const prod = productos.find(p => p.id === v.productoId)
          const calc = calcVenta({ precioVenta: v.precioVenta / (v.unidades || 1), comisionPct: v.comisionPct, costoUnitario: prod?.costoCPP || 0, unidades: v.unidades, comisionExtra: v.comisionExtra })
          return { ...v, ...calc }
        })
        saveData({ ...data, ventas_reg: [...ventas, ...enriched] })
        setMlSyncMsg(`${enriched.length} ventas importadas de MercadoLibre`)
      }
    } catch (err) {
      setMlSyncMsg('Error: ' + err.message)
    }
    setMlSyncing(false)
    setTimeout(() => setMlSyncMsg(''), 5000)
  }

  const estadoBadge = (estado) => {
    const e = ESTADOS.find(e => e.id === estado) || ESTADOS[0]
    return (
      <div style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'4px 10px',
        borderRadius:20, background:`${e.color}15`, border:`1px solid ${e.color}30` }}>
        <e.icon size={11} color={e.color}/>
        <span style={{ fontSize:11, fontWeight:600, color:e.color }}>{e.label}</span>
      </div>
    )
  }

  return (
    <div>
      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:18 }}>
        <div>
          <h1 style={{ fontSize:21, fontWeight:800, color: tc.textPrimary, letterSpacing:-0.5, marginBottom:4 }}>
            Registro de Ventas
          </h1>
          <p style={{ fontSize:12.5, color: tc.textFaint }}>
            {currentYear} · {ventas.length} venta(s) · IVA calculado automáticamente (precio incluye IVA)
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {isMLConnected() && (
            <button onClick={handleMLSync} disabled={mlSyncing} style={{
              display:'flex', alignItems:'center', gap:7, padding:'10px 16px', borderRadius:10,
              background: 'rgba(255,214,0,0.1)', border: '1px solid rgba(255,214,0,0.3)',
              color:'#fbbf24', fontSize:12.5, fontWeight:700, cursor: mlSyncing ? 'wait' : 'pointer', opacity: mlSyncing ? 0.6 : 1 }}>
              {mlSyncing ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Globe size={14} />}
              {mlSyncing ? 'Sincronizando...' : 'Sync ML'}
            </button>
          )}
          <button onClick={() => setModalNuevo(true)} style={{
            display:'flex', alignItems:'center', gap:8, padding:'10px 18px', borderRadius:10,
            background:'linear-gradient(135deg,#1d4ed8,#0891b2)', border:'none',
            color:'white', fontSize:13, fontWeight:700, cursor:'pointer',
            boxShadow:'0 4px 20px rgba(29,78,216,0.3)', transition:'all .15s' }}
            onMouseEnter={e => { e.currentTarget.style.transform='translateY(-1px)'; e.currentTarget.style.boxShadow='0 6px 24px rgba(29,78,216,0.4)' }}
            onMouseLeave={e => { e.currentTarget.style.transform='translateY(0)';   e.currentTarget.style.boxShadow='0 4px 20px rgba(29,78,216,0.3)' }}>
            <Plus size={15}/> Nueva Venta
          </button>
        </div>
      </div>

      {/* ML Sync message */}
      {mlSyncMsg && (
        <div style={{ marginBottom: 12, padding: '8px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600,
          background: mlSyncMsg.startsWith('Error') ? 'rgba(239,68,68,0.08)' : 'rgba(16,185,129,0.08)',
          border: `1px solid ${mlSyncMsg.startsWith('Error') ? 'rgba(239,68,68,0.2)' : 'rgba(16,185,129,0.2)'}`,
          color: mlSyncMsg.startsWith('Error') ? '#f87171' : '#34d399' }}>
          {mlSyncMsg}
        </div>
      )}

      {/* DTE message */}
      {dteMsg && (
        <div style={{ marginBottom: 12, padding: '8px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600,
          background: dteMsg.startsWith('Error') ? 'rgba(239,68,68,0.08)' : 'rgba(6,182,212,0.08)',
          border: `1px solid ${dteMsg.startsWith('Error') ? 'rgba(239,68,68,0.2)' : 'rgba(6,182,212,0.2)'}`,
          color: dteMsg.startsWith('Error') ? '#f87171' : '#22d3ee' }}>
          {dteMsg}
        </div>
      )}

      {/* KPI Cards */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:13, marginBottom:16 }}>
        {[
          { label:'Ventas completadas', val: kpis.totalVentas,            icon:ShoppingCart, c:'#3b82f6'  },
          { label:'Ingreso neto total',  val: formatCLP(kpis.ingresoTotal), icon:DollarSign,   c:'#10b981', mono:true },
          { label:'Utilidad bruta',      val: formatCLP(kpis.utilidadTotal),icon:TrendingUp,   c: kpis.utilidadTotal>=0?'#34d399':'#ef4444', mono:true },
          { label:'IVA débito acumulado',val: formatCLP(kpis.ivaAcumulado), icon:FileText,     c:'#f59e0b', mono:true },
        ].map((k, i) => {
          const Ic = k.icon
          return (
            <div key={i} style={{ background: tc.bgCard, border:`1px solid ${tc.border}`,
              borderRadius:14, padding:'16px 18px', position:'relative', overflow:'hidden', transition:'all .15s' }}
              onMouseEnter={e => e.currentTarget.style.borderColor = isDark ? '#1a3050':'#94a3b8'}
              onMouseLeave={e => e.currentTarget.style.borderColor = tc.border}>
              <div style={{ position:'absolute', top:-16, right:-16, width:64, height:64, borderRadius:'50%', background:`${k.c}07` }}/>
              <div style={{ display:'flex', justifyContent:'space-between', marginBottom:11 }}>
                <span style={{ fontSize:9.5, color: tc.textGhost, fontWeight:700, textTransform:'uppercase', letterSpacing:0.9 }}>{k.label}</span>
                <div style={{ width:26, height:26, borderRadius:7, background:`${k.c}14`, display:'flex', alignItems:'center', justifyContent:'center' }}>
                  <Ic size={13} color={k.c}/>
                </div>
              </div>
              <div style={{ fontSize:21, fontWeight:800, color: tc.textPrimary,
                fontFamily: k.mono ? "'JetBrains Mono',monospace":'inherit', marginBottom:4 }}>
                {k.val}
              </div>
            </div>
          )
        })}
      </div>

      {/* Nota IVA */}
      <div style={{ background: isDark ? 'rgba(37,99,235,0.05)':'rgba(219,234,254,0.4)',
        border:`1px solid ${isDark ? 'rgba(37,99,235,0.12)':'#bfdbfe'}`,
        borderRadius:10, padding:'9px 14px', marginBottom:14,
        display:'flex', alignItems:'center', gap:9 }}>
        <FileText size={13} color={tc.accentText}/>
        <span style={{ fontSize:12, color: isDark ? '#93c5fd':'#1d4ed8', lineHeight:1.5 }}>
          <strong>IVA Débito:</strong> El precio de venta incluye IVA (19%). El sistema calcula automáticamente
          el IVA débito como 19/119 del precio. Este valor alimenta el <strong>Formulario 29</strong> mensual.
          Régimen PPM: <strong>0.25%</strong> sobre ingresos (Pro-Pyme) · <strong>1%</strong> (Régimen General).
        </span>
      </div>

      {/* Info Facturación Electrónica */}
      <div style={{ background: isDark ? 'rgba(245,158,11,0.05)':'rgba(254,243,199,0.5)',
        border:`1px solid ${isDark ? 'rgba(245,158,11,0.15)':'#fde68a'}`,
        borderRadius:10, marginBottom:14, overflow:'hidden' }}>
        <button onClick={() => setShowInfoFacturacion(!showInfoFacturacion)}
          style={{ width:'100%', padding:'9px 14px', background:'transparent', border:'none',
            cursor:'pointer', display:'flex', alignItems:'center', gap:9 }}>
          <Info size={14} color={isDark ? '#fbbf24':'#d97706'}/>
          <span style={{ fontSize:12.5, fontWeight:700, color: isDark ? '#fbbf24':'#d97706', flex:1, textAlign:'left' }}>
            Facturación Electrónica — MercadoLibre
          </span>
          {showInfoFacturacion
            ? <ChevronUp size={14} color={isDark ? '#fbbf24':'#d97706'}/>
            : <ChevronDown size={14} color={isDark ? '#fbbf24':'#d97706'}/>}
        </button>
        {showInfoFacturacion && (
          <div style={{ padding:'0 14px 12px', fontSize:12, color: isDark ? '#fcd34d':'#92400e', lineHeight:1.65 }}>
            <ul style={{ margin:0, paddingLeft:18, display:'flex', flexDirection:'column', gap:6 }}>
              <li>Toda venta debe respaldarse con <strong>boleta o factura electrónica</strong> (obligatorio desde 2021).</li>
              <li>El comprobante de Mercado Pago puede ser válido como boleta si lo configuras en <strong>sii.cl → Boleta Electrónica</strong>.</li>
              <li>Desde <strong>octubre 2025</strong>, MercadoLibre exige inicio de actividades vigente.</li>
              <li>Si usas el comprobante de Mercado Pago como boleta, <strong>NO emitas boleta adicional</strong> para evitar duplicación. Si hay duplicados, emite una <strong>Nota de Crédito Electrónica</strong>.</li>
            </ul>
          </div>
        )}
      </div>

      {/* Lista */}
      <div style={{ background: tc.bgCard, border:`1px solid ${tc.border}`, borderRadius:14, overflow:'hidden' }}>

        {/* Toolbar */}
        <div style={{ padding:'13px 16px', borderBottom:`1px solid ${tc.borderFaint}`,
          display:'flex', gap:10, alignItems:'center', flexWrap:'wrap' }}>
          <div style={{ position:'relative', flex:1, maxWidth:320 }}>
            <Search size={13} color={tc.textFaint}
              style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)' }}/>
            <input value={busqueda} onChange={e => setBusqueda(e.target.value)}
              placeholder="Buscar producto, canal o n° orden..."
              style={{ width:'100%', padding:'8px 12px 8px 32px', borderRadius:8,
                border:`1px solid ${tc.borderInput}`, background: isDark ? '#060c1a':'#f8fafc',
                color: tc.textPrimary, fontSize:12.5, outline:'none',
                fontFamily:"'Plus Jakarta Sans',sans-serif" }}
              onFocus={e => e.target.style.borderColor='#3b82f6'}
              onBlur={e  => e.target.style.borderColor= tc.borderInput}
            />
          </div>

          {/* Filtro mes */}
          <div style={{ position:'relative' }}>
            <button onClick={() => setShowMesFiltro(!showMesFiltro)} style={{
              display:'flex', alignItems:'center', gap:6, padding:'8px 13px', borderRadius:8,
              border:`1px solid ${filtroMes !== 0 ? '#6366f1':tc.borderInput}`,
              background: filtroMes !== 0 ? 'rgba(99,102,241,0.1)':(isDark ? '#060c1a':'#f8fafc'),
              color: filtroMes !== 0 ? '#818cf8':tc.textMuted, fontSize:12, cursor:'pointer' }}>
              📅 {filtroMes === 0 ? 'Todos los meses' : MESES_FULL[filtroMes - 1]}
              <ChevronDown size={11}/>
            </button>
            {showMesFiltro && (
              <div style={{ position:'absolute', top:38, left:0, background: tc.bgPanel,
                border:`1px solid ${tc.border}`, borderRadius:10, zIndex:50,
                width:190, maxHeight:260, overflowY:'auto', boxShadow:'0 12px 30px rgba(0,0,0,0.3)' }}>
                {[{ num:0, label:'Todos los meses' }, ...MESES_FULL.map((m,i)=>({ num:i+1, label:m }))].map(({ num, label }) => (
                  <div key={num} onClick={() => { setFiltroMes(num); setShowMesFiltro(false) }}
                    style={{ padding:'8px 13px', fontSize:12.5,
                      color: filtroMes===num ? tc.accentText:tc.textMuted,
                      cursor:'pointer', background: filtroMes===num ? tc.accentBg:'transparent' }}>
                    {label}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Filtro estado */}
          <div style={{ position:'relative' }}>
            <button onClick={() => setShowEstFilter(!showEstFilter)} style={{
              display:'flex', alignItems:'center', gap:6, padding:'8px 13px', borderRadius:8,
              border:`1px solid ${filtroEstado!=='todos' ? '#3b82f6':tc.borderInput}`,
              background: filtroEstado!=='todos' ? tc.accentBg:(isDark ? '#060c1a':'#f8fafc'),
              color: filtroEstado!=='todos' ? tc.accentText:tc.textMuted, fontSize:12, cursor:'pointer' }}>
              <Tag size={12}/>
              {filtroEstado==='todos' ? 'Estado':ESTADOS.find(e=>e.id===filtroEstado)?.label}
              <ChevronDown size={11}/>
            </button>
            {showEstFilter && (
              <div style={{ position:'absolute', top:38, left:0, background: tc.bgPanel,
                border:`1px solid ${tc.border}`, borderRadius:10, zIndex:50,
                width:160, boxShadow:'0 12px 30px rgba(0,0,0,0.3)' }}>
                {[{id:'todos',label:'Todos'},...ESTADOS].map(e => (
                  <div key={e.id} onClick={() => { setFiltroEstado(e.id); setShowEstFilter(false) }}
                    style={{ padding:'8px 13px', fontSize:12.5,
                      color: filtroEstado===e.id ? tc.accentText:tc.textMuted,
                      cursor:'pointer', background: filtroEstado===e.id ? tc.accentBg:'transparent' }}>
                    {e.label}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Filtro canal */}
          <div style={{ position:'relative' }}>
            <button onClick={() => setShowCanalFilter(!showCanalFilter)} style={{
              display:'flex', alignItems:'center', gap:6, padding:'8px 13px', borderRadius:8,
              border:`1px solid ${filtroCanal!=='todos' ? '#3b82f6':tc.borderInput}`,
              background: filtroCanal!=='todos' ? tc.accentBg:(isDark ? '#060c1a':'#f8fafc'),
              color: filtroCanal!=='todos' ? tc.accentText:tc.textMuted, fontSize:12, cursor:'pointer' }}>
              <ShoppingCart size={12}/>
              {filtroCanal==='todos' ? 'Canal':filtroCanal}
              <ChevronDown size={11}/>
            </button>
            {showCanalFilter && (
              <div style={{ position:'absolute', top:38, left:0, background: tc.bgPanel,
                border:`1px solid ${tc.border}`, borderRadius:10, zIndex:50,
                width:180, boxShadow:'0 12px 30px rgba(0,0,0,0.3)' }}>
                {[{id:'todos',label:'Todos'},...CANALES.map(c=>({id:c,label:c}))].map(c => (
                  <div key={c.id} onClick={() => { setFiltroCanal(c.id); setShowCanalFilter(false) }}
                    style={{ padding:'8px 13px', fontSize:12.5,
                      color: filtroCanal===c.id ? tc.accentText:tc.textMuted,
                      cursor:'pointer', background: filtroCanal===c.id ? tc.accentBg:'transparent' }}>
                    {c.label}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ marginLeft:'auto', fontSize:11.5, color: tc.textFaint }}>
            {ventasFiltradas.length} resultado(s)
          </div>
        </div>

        {/* Lista ventas */}
        {ventasFiltradas.length === 0 ? (
          <div style={{ padding:48, textAlign:'center' }}>
            <ShoppingCart size={36} color={isDark ? '#162135':'#e2e8f0'} style={{ marginBottom:12 }}/>
            <div style={{ fontSize:14, color: tc.textFaint, fontWeight:600, marginBottom:6 }}>
              {ventas.length===0 ? 'No hay ventas registradas':'Sin resultados para ese filtro'}
            </div>
            <div style={{ fontSize:12, color: tc.textGhost }}>
              {ventas.length===0 ? 'Haz clic en "Nueva Venta" para comenzar':'Prueba cambiando los filtros'}
            </div>
          </div>
        ) : (
          <div>
            {ventasFiltradas.map((v, idx) => {
              const prod   = productos.find(p => p.id === v.productoId)
              const estado = ESTADOS.find(e => e.id === v.estado) || ESTADOS[0]
              return (
                <div key={v.id}
                  style={{ padding:'14px 18px',
                    borderBottom: idx < ventasFiltradas.length-1 ? `1px solid ${isDark ? '#0a1525':'#f1f5f9'}`:'none',
                    transition:'background .12s' }}
                  onMouseEnter={e => e.currentTarget.style.background = tc.bgRow}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                  <div style={{ display:'flex', alignItems:'center', gap:14 }}>

                    {/* Ícono */}
                    <div style={{ width:40, height:40, borderRadius:11,
                      background:`${estado.color}15`, border:`1px solid ${estado.color}25`,
                      display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                      <estado.icon size={18} color={estado.color}/>
                    </div>

                    {/* Info */}
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:3 }}>
                        {prod && (
                          <>
                            <span style={{ fontSize:11, fontFamily:"'JetBrains Mono',monospace",
                              color: tc.accentText, background: tc.accentBg,
                              padding:'1px 6px', borderRadius:4 }}>{prod.sku}</span>
                            <span style={{ fontSize:13, fontWeight:600, color: tc.textPrimary,
                              overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                              {prod.nombre}
                            </span>
                          </>
                        )}
                        {estadoBadge(v.estado)}
                        {v.dte?.trackId && (
                          <span style={{ fontSize:10, fontWeight:600, padding:'1px 6px', borderRadius:4,
                            background: v.dte.status === 'accepted' ? 'rgba(16,185,129,0.12)' : v.dte.status === 'rejected' ? 'rgba(239,68,68,0.12)' : 'rgba(6,182,212,0.12)',
                            color: v.dte.status === 'accepted' ? '#34d399' : v.dte.status === 'rejected' ? '#f87171' : '#22d3ee',
                          }}>
                            DTE #{v.dte.folio}
                          </span>
                        )}
                        {dteEmitting === v.id && <Loader2 size={12} color="#0891b2" style={{ animation: 'lazySpin 0.8s linear infinite' }} />}
                      </div>
                      <div style={{ display:'flex', gap:12, flexWrap:'wrap', fontSize:11.5, color: tc.textFaint }}>
                        <span>📅 {v.fecha}</span>
                        <span>🛒 {v.canal}</span>
                        <span>{v.unidades} un. × {formatCLP(v.precioVenta)}</span>
                        {v.nroOrden && <span>#{v.nroOrden}</span>}
                        <span>Comisión: {v.comisionPct}%{(v.comisionExtra||0) > 0 ? ` + ${formatCLP(v.comisionExtra)}` : ''}</span>
                        <span style={{ color: isDark ? '#60a5fa':'#1d4ed8' }}>
                          IVA: {formatCLP(v.ivaDebito)}
                        </span>
                      </div>
                    </div>

                    {/* Montos */}
                    <div style={{ textAlign:'right', flexShrink:0 }}>
                      <div style={{ fontSize:17, fontWeight:800, color: tc.textPrimary,
                        fontFamily:"'JetBrains Mono',monospace" }}>
                        {formatCLP(v.ingresoNeto || v.total)}
                      </div>
                      {v.utilidad !== undefined && (
                        <div style={{ fontSize:11, color: v.utilidad>=0 ? '#34d399':'#f87171', marginTop:1 }}>
                          Utilidad: {formatCLP(v.utilidad)} ({(v.margen||0).toFixed(1)}%)
                        </div>
                      )}
                    </div>

                    {/* Acciones */}
                    <div style={{ display:'flex', gap:6, flexShrink:0 }}>
                      {[
                        { fn:()=>setDetalle(v),   icon:Eye,   c:'#3b82f6', title:'Ver detalle' },
                        { fn:()=>setEditando(v),  icon:Edit2, c:'#f59e0b', title:'Editar' },
                        { fn:()=>setEliminando(v),icon:Trash2,c:'#ef4444', title:'Eliminar' },
                        ...(v.estado === 'completada' ? [{ fn:()=>setDevolviendo(v), icon:RotateCcw, c:'#8b5cf6', title:'Registrar Devolución' }] : []),
                        ...(v.estado === 'completada' && !v.dte?.trackId && dteIsConfigured() ? [{ fn:()=>handleEmitDTE(v), icon:FileText, c:'#0891b2', title:'Emitir DTE al SII' }] : []),
                      ].map(({ fn, icon:Ic, c, title }, i) => (
                        <button key={i} onClick={fn} title={title} style={{
                          width:30, height:30, borderRadius:7,
                          background:`${c}13`, border:`1px solid ${c}25`,
                          cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center',
                          transition:'all .15s' }}
                          onMouseEnter={e => e.currentTarget.style.background=`${c}28`}
                          onMouseLeave={e => e.currentTarget.style.background=`${c}13`}>
                          <Ic size={12} color={c}/>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Footer */}
        {ventasFiltradas.length > 0 && (
          <div style={{ padding:'10px 16px', borderTop:`1px solid ${tc.borderFaint}`,
            display:'flex', justifyContent:'space-between', alignItems:'center',
            flexWrap:'wrap', gap:8 }}>
            <div style={{ fontSize:11, color: tc.textGhost }}>
              {ventasFiltradas.length} de {ventas.length} ventas
            </div>
            <div style={{ display:'flex', gap:16, fontSize:11, color: tc.textFaint, flexWrap:'wrap' }}>
              <span>Ingreso neto: <strong style={{ color: tc.green, fontFamily:"'JetBrains Mono',monospace" }}>
                {formatCLP(ventasFiltradas.filter(v=>v.estado==='completada').reduce((a,v)=>a+(v.ingresoNeto||0),0))}
              </strong></span>
              <span>IVA débito: <strong style={{ color:'#60a5fa', fontFamily:"'JetBrains Mono',monospace" }}>
                {formatCLP(ventasFiltradas.filter(v=>v.estado==='completada').reduce((a,v)=>a+(v.ivaDebito||0),0))}
              </strong></span>
              <span>Utilidad: <strong style={{ fontFamily:"'JetBrains Mono',monospace",
                color: ventasFiltradas.filter(v=>v.estado==='completada').reduce((a,v)=>a+(v.utilidad||0),0)>=0 ? tc.green:tc.red }}>
                {formatCLP(ventasFiltradas.filter(v=>v.estado==='completada').reduce((a,v)=>a+(v.utilidad||0),0))}
              </strong></span>
            </div>
          </div>
        )}
      </div>

      {/* Panel detalle */}
      {detalle && (
        <div style={{ position:'fixed', inset:0, zIndex:200 }} onClick={() => setDetalle(null)}>
          <div onClick={e => e.stopPropagation()} style={{
            position:'absolute', right:0, top:0, bottom:0, width:380,
            background: tc.bgPanel, borderLeft:`1px solid ${tc.border}`,
            overflowY:'auto', boxShadow:'-20px 0 60px rgba(0,0,0,0.3)' }}>
            <div style={{ padding:'20px 22px', borderBottom:`1px solid ${tc.border}`,
              display:'flex', justifyContent:'space-between', alignItems:'center',
              position:'sticky', top:0, background: tc.bgPanel }}>
              <div style={{ fontSize:15, fontWeight:800, color: tc.textPrimary }}>Detalle de venta</div>
              <button onClick={() => setDetalle(null)}
                style={{ background:'transparent', border:'none', cursor:'pointer', color: tc.textFaint }}>
                <X size={15}/>
              </button>
            </div>
            <div style={{ padding:'20px 22px' }}>
              {(() => {
                const prod   = productos.find(p => p.id === detalle.productoId)
                const estado = ESTADOS.find(e => e.id === detalle.estado) || ESTADOS[0]
                return (
                  <>
                    {prod && (
                      <div style={{ display:'flex', gap:12, alignItems:'flex-start', marginBottom:16 }}>
                        <div style={{ width:44, height:44, borderRadius:12, background: tc.accentBg,
                          display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                          <Package size={20} color="#3b82f6"/>
                        </div>
                        <div>
                          <div style={{ fontSize:14, fontWeight:800, color: tc.textPrimary, marginBottom:3 }}>{prod.nombre}</div>
                          <span style={{ fontSize:11, fontFamily:"'JetBrains Mono',monospace", color: tc.accentText,
                            background: tc.accentBg, padding:'2px 7px', borderRadius:4 }}>{prod.sku}</span>
                        </div>
                      </div>
                    )}
                    <div style={{ marginBottom:14 }}>{estadoBadge(detalle.estado)}</div>

                    {/* Desglose financiero */}
                    <div style={{ background: isDark ? '#060c1a':'#f8fafc',
                      border:`1px solid ${tc.border}`, borderRadius:10, padding:'12px 14px', marginBottom:14 }}>
                      <div style={{ fontSize:10, fontWeight:700, color: tc.textGhost,
                        textTransform:'uppercase', letterSpacing:1, marginBottom:10 }}>Desglose financiero</div>
                      {[
                        ['Precio de venta', formatCLP(detalle.total||0)],
                        ['IVA débito (19/119)', formatCLP(detalle.ivaDebito||0)],
                        ['Neto sin IVA', formatCLP(detalle.neto||0)],
                        [`Comisión ${detalle.canal} (${detalle.comisionPct}%)`, `- ${formatCLP(detalle.comision||0)}`],
                        ...((detalle.comisionExtra||0) > 0 ? [['Comisión extra (cargos ML)', `- ${formatCLP(detalle.comisionExtra)}`]] : []),
                        ['Ingreso neto', formatCLP(detalle.ingresoNeto||0)],
                        ['Costo mercadería', `- ${formatCLP(detalle.costo||0)}`],
                      ].map(([k,v]) => (
                        <div key={k} style={{ display:'flex', justifyContent:'space-between', marginBottom:5 }}>
                          <span style={{ fontSize:12, color: tc.textFaint }}>{k}</span>
                          <span style={{ fontSize:12, fontWeight:600, color: tc.textSecond,
                            fontFamily:"'JetBrains Mono',monospace" }}>{v}</span>
                        </div>
                      ))}
                      <div style={{ borderTop:`1px solid ${tc.border}`, marginTop:8, paddingTop:8,
                        display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                        <span style={{ fontSize:13, fontWeight:800, color: tc.textPrimary }}>Utilidad bruta</span>
                        <span style={{ fontSize:18, fontWeight:800, fontFamily:"'JetBrains Mono',monospace",
                          color: (detalle.utilidad||0)>=0 ? '#34d399':'#f87171' }}>
                          {formatCLP(detalle.utilidad||0)}
                        </span>
                      </div>
                    </div>

                    {[
                      ['Canal',       detalle.canal],
                      ['Fecha',       detalle.fecha],
                      ['Unidades',    `${detalle.unidades}`],
                      ['Precio c/u',  formatCLP(detalle.precioVenta)],
                      ['N° Orden',    detalle.nroOrden || '—'],
                      ['Margen',      `${(detalle.margen||0).toFixed(1)}%`],
                    ].map(([k,v]) => (
                      <div key={k} style={{ display:'flex', justifyContent:'space-between',
                        padding:'7px 0', borderBottom:`1px solid ${tc.borderFaint}` }}>
                        <span style={{ fontSize:12, color: tc.textFaint }}>{k}</span>
                        <span style={{ fontSize:12.5, fontWeight:600, color: tc.textSecond }}>{v}</span>
                      </div>
                    ))}

                    {detalle.notas && (
                      <div style={{ marginTop:12, background: isDark ? '#060c1a':'#f8fafc',
                        borderRadius:8, padding:'10px 12px', border:`1px solid ${tc.border}` }}>
                        <div style={{ fontSize:9.5, fontWeight:700, color: tc.textGhost,
                          textTransform:'uppercase', letterSpacing:1, marginBottom:5 }}>Notas</div>
                        <div style={{ fontSize:12, color: tc.textFaint, lineHeight:1.6 }}>{detalle.notas}</div>
                      </div>
                    )}

                    <div style={{ marginTop:18, display:'flex', gap:9 }}>
                      <button onClick={() => { setEditando(detalle); setDetalle(null) }}
                        style={{ flex:1, padding:'9px', borderRadius:9,
                          background:'rgba(245,158,11,0.1)', border:'1px solid rgba(245,158,11,0.2)',
                          color:'#f59e0b', fontSize:12, fontWeight:600, cursor:'pointer' }}>
                        Editar
                      </button>
                      <button onClick={() => { setEliminando(detalle); setDetalle(null) }}
                        style={{ flex:1, padding:'9px', borderRadius:9,
                          background:'rgba(239,68,68,0.08)', border:'1px solid rgba(239,68,68,0.2)',
                          color:'#f87171', fontSize:12, fontWeight:600, cursor:'pointer' }}>
                        Eliminar
                      </button>
                    </div>
                  </>
                )
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Modal nueva/editar */}
      {(modalNuevo || editando) && (
        <VentaModal
          venta={editando}
          onSave={handleSave}
          onClose={() => { setModalNuevo(false); setEditando(null) }}
          productos={productos}
          comisionesML={comisionesML}
          t={tc} isDark={isDark}
        />
      )}

      {/* Modal devolución */}
      {devolviendo && (
        <DevolucionModal
          venta={devolviendo}
          onConfirm={(devData) => handleDevolucion(devolviendo, devData)}
          onClose={() => setDevolviendo(null)}
          productos={productos}
          t={tc} isDark={isDark}
        />
      )}

      {/* Confirmar eliminar */}
      {eliminando && (
        <div onClick={() => setEliminando(null)} style={{ position:'fixed', inset:0,
          background:'rgba(0,0,0,0.7)', display:'flex', alignItems:'center', justifyContent:'center',
          zIndex:400, backdropFilter:'blur(6px)' }}>
          <div onClick={e => e.stopPropagation()} style={{ background: tc.bgPanel,
            border:'1px solid rgba(239,68,68,0.2)', borderRadius:18, width:380, padding:26 }}>
            <div style={{ textAlign:'center', marginBottom:20 }}>
              <div style={{ width:54, height:54, borderRadius:14, background:'rgba(239,68,68,0.1)',
                display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 14px' }}>
                <Trash2 size={22} color="#ef4444"/>
              </div>
              <div style={{ fontSize:17, fontWeight:800, color: tc.textPrimary, marginBottom:8 }}>Eliminar venta</div>
              <div style={{ fontSize:13, color: tc.textMuted, lineHeight:1.6 }}>
                {eliminando.estado==='completada' && (
                  <><span style={{ color:'#f87171', display:'block', marginBottom:6 }}>
                    ⚠️ Se repondrá el stock descontado.
                  </span></>
                )}
                ¿Confirmas eliminar esta venta? Esta acción no se puede deshacer.
              </div>
            </div>
            <div style={{ display:'flex', gap:9 }}>
              <button onClick={() => setEliminando(null)} style={{ flex:1, padding:'10px', borderRadius:9,
                background:'transparent', border:`1px solid ${tc.border}`,
                color: tc.textMuted, fontSize:13, fontWeight:600, cursor:'pointer' }}>Cancelar</button>
              <button onClick={() => handleDelete(eliminando)} style={{ flex:1, padding:'10px', borderRadius:9,
                background:'rgba(239,68,68,0.15)', border:'1px solid rgba(239,68,68,0.3)',
                color:'#f87171', fontSize:13, fontWeight:700, cursor:'pointer' }}>Sí, eliminar</button>
            </div>
          </div>
        </div>
      )}

      {showEstFilter    && <div onClick={() => setShowEstFilter(false)}    style={{ position:'fixed', inset:0, zIndex:40 }}/>}
      {showCanalFilter  && <div onClick={() => setShowCanalFilter(false)}  style={{ position:'fixed', inset:0, zIndex:40 }}/>}
      {showMesFiltro    && <div onClick={() => setShowMesFiltro(false)}    style={{ position:'fixed', inset:0, zIndex:40 }}/>}
    </div>
  )
}
