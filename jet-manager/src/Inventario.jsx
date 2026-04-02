import { useState, useMemo } from 'react'
import {
  Plus, Search, Edit2, Trash2, AlertCircle, Package, X,
  ChevronDown, ArrowUpDown, Archive, Tag, RefreshCw, Eye,
  Save, Hash, Download, XCircle,
} from 'lucide-react'
import { formatCLP } from './constants.js'
import { DARK } from './theme.js'
import { validateNumber, errorMsgStyle } from './utils/validation.js'

// ─── Categorías y sus prefijos SKU ───────────────────────────────
const CATEGORIAS = [
  { nombre: 'Electrónica',          prefix: 'ELEC' },
  { nombre: 'Accesorios Auto',      prefix: 'AUTO' },
  { nombre: 'Hogar',                prefix: 'HOGAR' },
  { nombre: 'Iluminación',          prefix: 'ILUM' },
  { nombre: 'Juguetes',             prefix: 'JUG' },
  { nombre: 'Deportes',             prefix: 'DEP' },
  { nombre: 'Ropa y Accesorios',    prefix: 'ROPA' },
  { nombre: 'Herramientas',         prefix: 'HERR' },
  { nombre: 'Belleza y Cuidado',    prefix: 'BELL' },
  { nombre: 'Mascotas',             prefix: 'MASC' },
  { nombre: 'Cocina',               prefix: 'COC' },
  { nombre: 'Otro',                 prefix: 'OTRO' },
]
const STOCK_MIN_DEFAULT = 5

// ─── Generador de SKU automático ─────────────────────────────────
// Formato: ELEC-001, AUTO-003, etc.
// Busca el número más alto usado por ese prefijo y suma 1
const generarSKU = (categoria, productosExistentes) => {
  const cat = CATEGORIAS.find(c => c.nombre === categoria) || { prefix: 'PROD' }
  const prefix = cat.prefix
  const usados = (productosExistentes || [])
    .map(p => p.sku || '')
    .filter(s => s.startsWith(prefix + '-'))
    .map(s => parseInt(s.replace(prefix + '-', '')) || 0)
  const siguiente = usados.length > 0 ? Math.max(...usados) + 1 : 1
  return `${prefix}-${String(siguiente).padStart(3, '0')}`
}

// ─── Modal Alta / Edición ─────────────────────────────────────────
function ProductoModal({ producto, onSave, onClose, todosProductos, t, isDark }) {
  const tc = t || DARK
  const isEdit = !!producto

  const [form, setForm] = useState(() => {
    if (isEdit) return {
      nombre:       producto.nombre || '',
      sku:          producto.sku || '',
      categoria:    producto.categoria || 'Electrónica',
      proveedor:    producto.proveedor || '',
      precioVenta:  producto.precioVenta ?? '',
      stockMinimo:  producto.stockMinimo ?? STOCK_MIN_DEFAULT,
      stock:        producto.stock ?? 0,
      notas:        producto.notas || '',
    }
    // Nuevo producto: precalcular SKU
    const catDefault = 'Electrónica'
    return {
      nombre:      '',
      sku:         generarSKU(catDefault, todosProductos),
      categoria:   catDefault,
      proveedor:   '',
      precioVenta: '',
      stockMinimo: STOCK_MIN_DEFAULT,
      stock:       0,
      notas:       '',
    }
  })

  const [errors, setErrors] = useState({})
  const [showCatDrop, setShowCatDrop] = useState(false)

  const set = (k, v) => setForm(f => {
    const next = { ...f, [k]: v }
    if (k === 'categoria' && !isEdit) {
      next.sku = generarSKU(v, todosProductos)
    }
    return next
  })

  const validate = () => {
    const e = {}
    if (!form.nombre.trim()) e.nombre = 'El nombre es obligatorio'

    const vPrecio = validateNumber(form.precioVenta, { min: 1, required: true, label: 'Precio de venta' })
    if (!vPrecio.valid) e.precioVenta = vPrecio.error

    const vStock = validateNumber(form.stock, { min: 0, integer: true, label: 'Stock' })
    if (!vStock.valid) e.stock = vStock.error

    const vStockMin = validateNumber(form.stockMinimo, { min: 0, integer: true, label: 'Stock mínimo' })
    if (!vStockMin.valid) e.stockMinimo = vStockMin.error

    const otros = todosProductos.filter(p => p.id !== (producto?.id))
    const nomDup = otros.find(p => p.nombre.trim().toLowerCase() === form.nombre.trim().toLowerCase())
    if (nomDup) e.nombre = 'Ya existe un producto con ese nombre (SKU: ' + nomDup.sku + ')'
    const skuDup = otros.find(p => (p.sku||'').toUpperCase() === form.sku.toUpperCase())
    if (skuDup) e.sku = 'El SKU "' + form.sku + '" ya lo usa "' + skuDup.nombre + '"'
    return e
  }

  const handleSave = () => {
    const e = validate()
    if (Object.keys(e).length) { setErrors(e); return }
    onSave({
      ...(producto || {}),
      ...form,
      precioVenta: parseFloat(form.precioVenta),
      stock:       parseInt(form.stock) || 0,
      stockMinimo: parseInt(form.stockMinimo) || STOCK_MIN_DEFAULT,
    })
  }

  // Estilo reutilizable para inputs
  const inpStyle = (hasErr) => ({
    width: '100%', padding: '9px 12px', borderRadius: 8,
    border: `1px solid ${hasErr ? '#ef4444' : tc.borderInput}`,
    background: tc.bgInput, color: tc.textPrimary, fontSize: 13,
    fontFamily: "'Plus Jakarta Sans',sans-serif", outline: 'none',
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
              {isEdit ? 'Editar Producto' : 'Nuevo Producto'}
            </div>
            <div style={{ fontSize:11, color: tc.textFaint, marginTop:2 }}>
              {isEdit ? 'Modifica los datos del producto' : 'Los costos se registran al crear una importación'}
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
            {lbl('Nombre del producto', true)}
            <input
              value={form.nombre} onChange={e => set('nombre', e.target.value)}
              placeholder="Ej: Audífonos Bluetooth TWS Pro"
              style={inpStyle(errors.nombre)}
              onFocus={e => e.target.style.borderColor='#3b82f6'}
              onBlur={e  => e.target.style.borderColor= errors.nombre ? '#ef4444' : tc.borderInput}
            />
            {errMsg('nombre')}
          </div>

          {/* Categoría + SKU */}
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
                        {c.nombre}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div>
              {lbl('SKU (código único)')}
              <div style={{ position:'relative' }}>
                <Hash size={12} color={tc.textGhost}
                  style={{ position:'absolute', left:10, top:'50%', transform:'translateY(-50%)' }} />
                <input
                  value={form.sku}
                  onChange={e => set('sku', e.target.value.toUpperCase())}
                  style={{ ...inpStyle(!!errors.sku), paddingLeft:28,
                    fontFamily:"'JetBrains Mono',monospace", letterSpacing:0.5,
                    color: isEdit ? tc.textPrimary : tc.accentText }}
                  onFocus={e => e.target.style.borderColor='#3b82f6'}
                  onBlur={e => e.target.style.borderColor = tc.borderInput}
                />
              </div>
              {errors.sku
                ? <div style={{ fontSize:10.5, color:'#f87171', marginTop:3 }}>{errors.sku}</div>
                : !isEdit && (
                  <div style={{ fontSize:10, color: tc.textGhost, marginTop:3, display:'flex', alignItems:'center', gap:4 }}>
                    <Hash size={9}/> Generado automáticamente · editable
                  </div>
                )
              }
            </div>
          </div>

          {/* Proveedor */}
          <div style={{ marginBottom:14 }}>
            {lbl('Proveedor habitual')}
            <input value={form.proveedor} onChange={e => set('proveedor', e.target.value)}
              placeholder="Ej: Shenzhen Tech Co., Ltd."
              style={inpStyle(false)}
              onFocus={e => e.target.style.borderColor='#3b82f6'}
              onBlur={e  => e.target.style.borderColor= tc.borderInput}
            />
          </div>

          {/* Precio venta + Stock inicial + Stock mínimo */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:14, marginBottom:14 }}>
            <div>
              {lbl('Precio de venta (CLP)', true)}
              <input type="number" value={form.precioVenta}
                onChange={e => set('precioVenta', e.target.value)}
                placeholder="Ej: 18990"
                style={{ ...inpStyle(errors.precioVenta), fontFamily:"'JetBrains Mono',monospace" }}
                onFocus={e => e.target.style.borderColor='#3b82f6'}
                onBlur={e  => e.target.style.borderColor= errors.precioVenta ? '#ef4444' : tc.borderInput}
              />
              {errMsg('precioVenta')}
            </div>
            <div>
              {lbl(`Stock ${isEdit ? 'actual' : 'inicial'}`)}
              <input type="number" min="0" value={form.stock}
                onChange={e => {
                  const v = e.target.value
                  if (v !== '' && parseInt(v, 10) < 0) return
                  set('stock', v)
                }}
                placeholder="0"
                style={{ ...inpStyle(errors.stock), fontFamily:"'JetBrains Mono',monospace" }}
                onFocus={e => e.target.style.borderColor='#3b82f6'}
                onBlur={e => e.target.style.borderColor = errors.stock ? '#ef4444' : tc.borderInput}
              />
              {errMsg('stock')}
              {!isEdit && (
                <div style={{ fontSize:10, color: tc.textGhost, marginTop:3 }}>Actualizable vía importación</div>
              )}
            </div>
            <div>
              {lbl('Stock mínimo')}
              <input type="number" min="0" value={form.stockMinimo}
                onChange={e => {
                  const v = e.target.value
                  if (v !== '' && parseInt(v, 10) < 0) return
                  set('stockMinimo', v)
                }}
                style={{ ...inpStyle(errors.stockMinimo), fontFamily:"'JetBrains Mono',monospace" }}
                onFocus={e => e.target.style.borderColor='#3b82f6'}
                onBlur={e => e.target.style.borderColor = errors.stockMinimo ? '#ef4444' : tc.borderInput}
              />
              {errMsg('stockMinimo')}
            </div>
          </div>

          {/* Info costos */}
          <div style={{ background: isDark ? 'rgba(6,182,212,0.05)' : 'rgba(207,250,254,0.4)',
            border:`1px solid ${isDark ? 'rgba(6,182,212,0.15)' : '#a5f3fc'}`,
            borderRadius:10, padding:'10px 14px', marginBottom:14,
            display:'flex', alignItems:'flex-start', gap:10 }}>
            <RefreshCw size={13} color={isDark ? '#06b6d4' : '#0891b2'} style={{ marginTop:1, flexShrink:0 }} />
            <div style={{ fontSize:11.5, color: isDark ? '#67e8f9' : '#0e7490', lineHeight:1.6 }}>
              Los <strong>costos de internación</strong> (precio compra, flete, seguro, aduana)
              se registran en <strong>Importaciones</strong> al crear un pedido.
              Así puedes tener distintos costos por lote para el mismo producto.
            </div>
          </div>

          {/* Notas */}
          <div style={{ marginBottom:20 }}>
            {lbl('Notas / Descripción')}
            <textarea value={form.notas} onChange={e => set('notas', e.target.value)}
              placeholder="Link del producto en Alibaba, características especiales, observaciones..."
              rows={2}
              style={{ ...inpStyle(false), resize:'vertical' }}
              onFocus={e => e.target.style.borderColor='#3b82f6'}
              onBlur={e  => e.target.style.borderColor= tc.borderInput}
            />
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
              <Save size={14} />{isEdit ? 'Guardar cambios' : 'Agregar producto'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Modal ajuste stock ───────────────────────────────────────────
function AjusteStockModal({ producto, onSave, onClose, t, isDark }) {
  const tc = t || DARK
  const [tipo, setTipo]       = useState('entrada')
  const [cantidad, setCantidad] = useState('')
  const [motivo, setMotivo]   = useState('')
  const [err, setErr]         = useState('')

  const cant = parseInt(cantidad) || 0
  const nuevoStock = tipo === 'entrada' ? producto.stock + cant : producto.stock - cant

  const handleSave = () => {
    if (!cant || cant <= 0) { setErr('Ingresa una cantidad válida'); return }
    if (tipo === 'salida' && cant > producto.stock) {
      setErr(`Stock insuficiente (máx: ${producto.stock})`); return
    }
    onSave({ tipo, cantidad: cant, motivo })
  }

  return (
    <div onClick={onClose} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.7)',
      display:'flex', alignItems:'center', justifyContent:'center', zIndex:400, backdropFilter:'blur(6px)' }}>
      <div onClick={e => e.stopPropagation()} style={{ background: tc.bgPanel,
        border:`1px solid ${tc.border}`, borderRadius:18, width:380, padding:26,
        boxShadow:'0 40px 80px rgba(0,0,0,0.5)' }}>

        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:16 }}>
          <div>
            <div style={{ fontSize:16, fontWeight:800, color: tc.textPrimary, marginBottom:2 }}>Ajuste Manual de Stock</div>
            <div style={{ fontSize:11, color: tc.textFaint }}>{producto.nombre}</div>
          </div>
          <button onClick={onClose} style={{ background:'transparent', border:'none', cursor:'pointer', color: tc.textFaint }}>
            <X size={15} />
          </button>
        </div>

        <div style={{ background: isDark ? '#060c1a' : '#f8fafc',
          border:`1px solid ${tc.border}`, borderRadius:10, padding:'10px 14px',
          marginBottom:16, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div>
            <div style={{ fontSize:10, color: tc.textFaint, marginBottom:2 }}>STOCK ACTUAL</div>
            <div style={{ fontSize:22, fontWeight:800, color: tc.textPrimary,
              fontFamily:"'JetBrains Mono',monospace" }}>
              {producto.stock} <span style={{ fontSize:12, color: tc.textFaint, fontWeight:400 }}>un.</span>
            </div>
          </div>
          {cantidad && (
            <div style={{ textAlign:'right' }}>
              <div style={{ fontSize:10, color: tc.textFaint, marginBottom:2 }}>RESULTANTE</div>
              <div style={{ fontSize:22, fontWeight:800, fontFamily:"'JetBrains Mono',monospace",
                color: tipo==='entrada' ? '#34d399' :
                  nuevoStock < (producto.stockMinimo || STOCK_MIN_DEFAULT) ? '#f87171' : '#fbbf24' }}>
                {nuevoStock}
              </div>
            </div>
          )}
        </div>

        <div style={{ display:'flex', borderRadius:9, border:`1px solid ${tc.borderInput}`,
          overflow:'hidden', marginBottom:14 }}>
          {[['entrada','➕ Entrada','#10b981'],['salida','➖ Salida','#f87171']].map(([tp,lbl,c]) => (
            <button key={tp} onClick={() => setTipo(tp)} style={{ flex:1, padding:'10px',
              border:'none', background: tipo===tp ? `${c}18` : tc.bgInput,
              color: tipo===tp ? c : tc.textFaint, fontSize:13, fontWeight:700, cursor:'pointer' }}>
              {lbl}
            </button>
          ))}
        </div>

        <div style={{ marginBottom:12 }}>
          <div style={{ fontSize:10.5, fontWeight:700, color: tc.textFaint,
            textTransform:'uppercase', letterSpacing:0.8, marginBottom:5 }}>Cantidad</div>
          <input type="number" value={cantidad}
            onChange={e => { setCantidad(e.target.value); setErr('') }}
            placeholder="Ej: 10"
            style={{ width:'100%', padding:'9px 12px', borderRadius:8,
              border:`1px solid ${err ? '#ef4444' : tc.borderInput}`, background: tc.bgInput,
              color: tc.textPrimary, fontSize:14, fontFamily:"'JetBrains Mono',monospace", outline:'none' }}
          />
          {err && <div style={{ fontSize:11, color:'#f87171', marginTop:3 }}>{err}</div>}
        </div>

        <div style={{ marginBottom:18 }}>
          <div style={{ fontSize:10.5, fontWeight:700, color: tc.textFaint,
            textTransform:'uppercase', letterSpacing:0.8, marginBottom:5 }}>Motivo (opcional)</div>
          <input value={motivo} onChange={e => setMotivo(e.target.value)}
            placeholder="Ej: merma, regalo, corrección..."
            style={{ width:'100%', padding:'9px 12px', borderRadius:8,
              border:`1px solid ${tc.borderInput}`, background: tc.bgInput,
              color: tc.textPrimary, fontSize:13, outline:'none',
              fontFamily:"'Plus Jakarta Sans',sans-serif" }}
          />
        </div>

        <div style={{ display:'flex', gap:9 }}>
          <button onClick={onClose} style={{ flex:1, padding:'10px', borderRadius:9,
            background:'transparent', border:`1px solid ${tc.border}`,
            color: tc.textMuted, fontSize:13, fontWeight:600, cursor:'pointer' }}>
            Cancelar
          </button>
          <button onClick={handleSave} style={{ flex:2, padding:'10px', borderRadius:9,
            background: tipo==='entrada'
              ? 'linear-gradient(135deg,#059669,#0891b2)'
              : 'linear-gradient(135deg,#dc2626,#9333ea)',
            border:'none', color:'white', fontSize:13, fontWeight:700, cursor:'pointer' }}>
            Confirmar ajuste
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Confirmación eliminar ────────────────────────────────────────
function ConfirmDeleteModal({ producto, onConfirm, onClose, t }) {
  const tc = t || DARK
  return (
    <div onClick={onClose} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.7)',
      display:'flex', alignItems:'center', justifyContent:'center', zIndex:400, backdropFilter:'blur(6px)' }}>
      <div onClick={e => e.stopPropagation()} style={{ background: tc.bgPanel,
        border:'1px solid rgba(239,68,68,0.2)', borderRadius:18, width:360, padding:26 }}>
        <div style={{ textAlign:'center', marginBottom:20 }}>
          <div style={{ width:54, height:54, borderRadius:14, background:'rgba(239,68,68,0.1)',
            display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 14px' }}>
            <Trash2 size={22} color="#ef4444" />
          </div>
          <div style={{ fontSize:17, fontWeight:800, color: tc.textPrimary, marginBottom:8 }}>Eliminar producto</div>
          <div style={{ fontSize:13, color: tc.textMuted, lineHeight:1.6 }}>
            ¿Eliminar <strong style={{ color: tc.textPrimary }}>{producto.nombre}</strong>?<br />
            Esta acción no se puede deshacer.
          </div>
        </div>
        <div style={{ display:'flex', gap:9 }}>
          <button onClick={onClose} style={{ flex:1, padding:'10px', borderRadius:9,
            background:'transparent', border:`1px solid ${tc.border}`,
            color: tc.textMuted, fontSize:13, fontWeight:600, cursor:'pointer' }}>
            Cancelar
          </button>
          <button onClick={onConfirm} style={{ flex:1, padding:'10px', borderRadius:9,
            background:'rgba(239,68,68,0.15)', border:'1px solid rgba(239,68,68,0.3)',
            color:'#f87171', fontSize:13, fontWeight:700, cursor:'pointer' }}>
            Sí, eliminar
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Motivos de baja ─────────────────────────────────────────────
const MOTIVOS_BAJA = ['Daño', 'Pérdida', 'Obsolescencia', 'Vencimiento']

// ─── Modal Dar de Baja ──────────────────────────────────────────
function BajaModal({ producto, onConfirm, onClose, t, isDark }) {
  const tc = t || DARK
  const [cantidad, setCantidad] = useState(1)
  const [motivo, setMotivo]     = useState(MOTIVOS_BAJA[0])
  const [fecha, setFecha]       = useState(new Date().toISOString().split('T')[0])
  const [notas, setNotas]       = useState('')
  const [err, setErr]           = useState('')
  const [showMotivoDrop, setShowMotivoDrop] = useState(false)

  const costoUnit = producto.costoCPP || producto.ultimoCostoTotal || 0
  const costoTotal = cantidad * costoUnit

  const handleConfirm = () => {
    if (!cantidad || cantidad < 1) { setErr('Ingresa una cantidad válida'); return }
    if (cantidad > producto.stock) { setErr(`Stock insuficiente (máx: ${producto.stock})`); return }
    onConfirm({ cantidad, motivo, fecha, notas, costoTotal })
  }

  return (
    <div onClick={onClose} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.7)',
      display:'flex', alignItems:'center', justifyContent:'center', zIndex:400, backdropFilter:'blur(6px)' }}>
      <div onClick={e => e.stopPropagation()} style={{ background: tc.bgPanel,
        border:`1px solid ${tc.border}`, borderRadius:18, width:420, padding:26,
        boxShadow:'0 40px 80px rgba(0,0,0,0.5)' }}>

        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:16 }}>
          <div>
            <div style={{ fontSize:16, fontWeight:800, color: tc.textPrimary, marginBottom:2 }}>Dar de Baja</div>
            <div style={{ fontSize:11, color: tc.textFaint }}>{producto.nombre} · Stock: {producto.stock} un.</div>
          </div>
          <button onClick={onClose} style={{ background:'transparent', border:'none', cursor:'pointer', color: tc.textFaint }}>
            <X size={15} />
          </button>
        </div>

        {/* Cantidad */}
        <div style={{ marginBottom:12 }}>
          <div style={{ fontSize:10.5, fontWeight:700, color: tc.textFaint,
            textTransform:'uppercase', letterSpacing:0.8, marginBottom:5 }}>Cantidad a dar de baja</div>
          <input type="number" min={1} max={producto.stock} value={cantidad}
            onChange={e => { setCantidad(parseInt(e.target.value) || 0); setErr('') }}
            style={{ width:'100%', padding:'9px 12px', borderRadius:8,
              border:`1px solid ${err ? '#ef4444' : tc.borderInput}`, background: tc.bgInput,
              color: tc.textPrimary, fontSize:14, fontFamily:"'JetBrains Mono',monospace", outline:'none' }}
          />
          {err && <div style={{ fontSize:11, color:'#f87171', marginTop:3 }}>{err}</div>}
        </div>

        {/* Motivo */}
        <div style={{ marginBottom:12 }}>
          <div style={{ fontSize:10.5, fontWeight:700, color: tc.textFaint,
            textTransform:'uppercase', letterSpacing:0.8, marginBottom:5 }}>Motivo</div>
          <div style={{ position:'relative' }}>
            <button onClick={() => setShowMotivoDrop(!showMotivoDrop)} style={{
              width:'100%', padding:'9px 12px', borderRadius:8,
              border:`1px solid ${tc.borderInput}`, background: tc.bgInput,
              color: tc.textPrimary, fontSize:13, cursor:'pointer',
              display:'flex', justifyContent:'space-between', alignItems:'center',
              fontFamily:"'Plus Jakarta Sans',sans-serif" }}>
              <span>{motivo}</span>
              <ChevronDown size={13} color={tc.textMuted} />
            </button>
            {showMotivoDrop && (
              <div style={{ position:'absolute', top:40, left:0, right:0,
                background: tc.bgPanel, border:`1px solid ${tc.border}`,
                borderRadius:10, zIndex:10, boxShadow:'0 12px 30px rgba(0,0,0,0.3)' }}>
                {MOTIVOS_BAJA.map(m => (
                  <div key={m} onClick={() => { setMotivo(m); setShowMotivoDrop(false) }}
                    style={{ padding:'9px 13px', fontSize:12.5,
                      color: motivo === m ? tc.accentText : tc.textMuted,
                      cursor:'pointer', background: motivo === m ? tc.accentBg : 'transparent' }}>
                    {m}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Fecha */}
        <div style={{ marginBottom:12 }}>
          <div style={{ fontSize:10.5, fontWeight:700, color: tc.textFaint,
            textTransform:'uppercase', letterSpacing:0.8, marginBottom:5 }}>Fecha</div>
          <input type="date" value={fecha}
            onChange={e => setFecha(e.target.value)}
            style={{ width:'100%', padding:'9px 12px', borderRadius:8,
              border:`1px solid ${tc.borderInput}`, background: tc.bgInput,
              color: tc.textPrimary, fontSize:13, fontFamily:"'JetBrains Mono',monospace", outline:'none' }}
          />
        </div>

        {/* Notas */}
        <div style={{ marginBottom:14 }}>
          <div style={{ fontSize:10.5, fontWeight:700, color: tc.textFaint,
            textTransform:'uppercase', letterSpacing:0.8, marginBottom:5 }}>Notas (opcional)</div>
          <textarea value={notas} onChange={e => setNotas(e.target.value)}
            placeholder="Observaciones adicionales..."
            rows={2}
            style={{ width:'100%', padding:'9px 12px', borderRadius:8,
              border:`1px solid ${tc.borderInput}`, background: tc.bgInput,
              color: tc.textPrimary, fontSize:13, resize:'vertical', outline:'none',
              fontFamily:"'Plus Jakarta Sans',sans-serif" }}
          />
        </div>

        {/* Resumen costo */}
        {costoUnit > 0 && cantidad > 0 && (
          <div style={{ background: isDark ? 'rgba(239,68,68,0.06)':'rgba(254,226,226,0.5)',
            border:`1px solid ${isDark ? 'rgba(239,68,68,0.15)':'#fca5a5'}`,
            borderRadius:10, padding:'10px 14px', marginBottom:16,
            display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <div>
              <div style={{ fontSize:10, color:'#ef4444', fontWeight:700, textTransform:'uppercase', letterSpacing:0.8 }}>Pérdida estimada</div>
              <div style={{ fontSize:10, color: tc.textFaint, marginTop:2 }}>{cantidad} x {formatCLP(costoUnit)}</div>
            </div>
            <div style={{ fontSize:18, fontWeight:800, color:'#f87171',
              fontFamily:"'JetBrains Mono',monospace" }}>
              {formatCLP(costoTotal)}
            </div>
          </div>
        )}

        <div style={{ display:'flex', gap:9 }}>
          <button onClick={onClose} style={{ flex:1, padding:'10px', borderRadius:9,
            background:'transparent', border:`1px solid ${tc.border}`,
            color: tc.textMuted, fontSize:13, fontWeight:600, cursor:'pointer' }}>
            Cancelar
          </button>
          <button onClick={handleConfirm} style={{ flex:2, padding:'10px', borderRadius:9,
            background:'linear-gradient(135deg,#dc2626,#9333ea)', border:'none',
            color:'white', fontSize:13, fontWeight:700, cursor:'pointer' }}>
            Confirmar baja
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────
export default function Inventario({ data, currentYear, onDataChange, t, isDark, usdRate }) {
  const tc = t || DARK
  const productos = data.productos || []

  const [busqueda, setBusqueda]           = useState('')
  const [filtroCategoria, setFiltroCategoria] = useState('Todas')
  const [filtroAlerta, setFiltroAlerta]   = useState(false)
  const [ordenCampo, setOrdenCampo]       = useState('nombre')
  const [ordenDir, setOrdenDir]           = useState('asc')
  const [modalNuevo, setModalNuevo]       = useState(false)
  const [productoEdit, setProductoEdit]   = useState(null)
  const [productoAjuste, setProductoAjuste] = useState(null)
  const [productoDelete, setProductoDelete] = useState(null)
  const [productoBaja, setProductoBaja]   = useState(null)
  const [showCatFilter, setShowCatFilter] = useState(false)
  const [detalle, setDetalle]             = useState(null)

  const productosFiltrados = useMemo(() => {
    let arr = [...productos]
    if (busqueda.trim()) {
      const b = busqueda.toLowerCase()
      arr = arr.filter(p =>
        p.nombre.toLowerCase().includes(b) ||
        (p.sku || '').toLowerCase().includes(b) ||
        (p.proveedor || '').toLowerCase().includes(b)
      )
    }
    if (filtroCategoria !== 'Todas') arr = arr.filter(p => p.categoria === filtroCategoria)
    if (filtroAlerta) arr = arr.filter(p => p.stock <= (p.stockMinimo || STOCK_MIN_DEFAULT))
    arr.sort((a, b) => {
      let va = a[ordenCampo] ?? '', vb = b[ordenCampo] ?? ''
      if (typeof va === 'string') va = va.toLowerCase()
      if (typeof vb === 'string') vb = vb.toLowerCase()
      return ordenDir === 'asc' ? (va > vb ? 1 : -1) : (va < vb ? 1 : -1)
    })
    return arr
  }, [productos, busqueda, filtroCategoria, filtroAlerta, ordenCampo, ordenDir])

  const kpis = useMemo(() => ({
    total:     productos.length,
    unidades:  productos.reduce((a, p) => a + (p.stock || 0), 0),
    alertas:   productos.filter(p => p.stock <= (p.stockMinimo || STOCK_MIN_DEFAULT)).length,
    sinCosto:  productos.filter(p => !(p.costoCPP || p.ultimoCostoTotal)).length,
  }), [productos])

  const saveProductos = (nuevos) => onDataChange({ ...data, productos: nuevos })

  const handleSave = (prod) => {
    let nuevos
    if (productoEdit) {
      nuevos = productos.map(p => p.id === prod.id ? { ...p, ...prod } : p)
    } else {
      const nuevoId = Math.max(0, ...productos.map(p => p.id || 0)) + 1
      nuevos = [...productos, { ...prod, id: nuevoId, historial: [], costoCPP: null, ultimoCostoTotal: null }]
    }
    nuevos = nuevos.map(p => ({ ...p, alerta: p.stock <= (p.stockMinimo || STOCK_MIN_DEFAULT) }))
    saveProductos(nuevos)
    setModalNuevo(false); setProductoEdit(null)
  }

  const handleAjuste = ({ tipo, cantidad, motivo }) => {
    const nuevos = productos.map(p => {
      if (p.id !== productoAjuste.id) return p
      const nuevoStock = tipo === 'entrada' ? p.stock + cantidad : p.stock - cantidad
      const mov = { tipo, cantidad, motivo, fecha: new Date().toISOString().split('T')[0],
        stockAnterior: p.stock, stockNuevo: nuevoStock }
      return { ...p, stock: nuevoStock,
        alerta: nuevoStock <= (p.stockMinimo || STOCK_MIN_DEFAULT),
        historial: [...(p.historial || []), mov] }
    })
    saveProductos(nuevos); setProductoAjuste(null)
  }

  const handleDelete = () => {
    saveProductos(productos.filter(p => p.id !== productoDelete.id))
    setProductoDelete(null)
    if (detalle?.id === productoDelete.id) setDetalle(null)
  }

  const handleBaja = ({ cantidad, motivo, fecha, notas, costoTotal }) => {
    const prod = productoBaja
    const bajas = data.bajas_inventario || []
    const gastos = data.gastos_manuales || []

    const bajaId = Math.max(0, ...bajas.map(b => b.id || 0)) + 1
    const gastoId = Math.max(0, ...gastos.map(g => g.id || 0)) + 1

    const nuevaBaja = {
      id: bajaId,
      productoId: prod.id,
      productoNombre: prod.nombre,
      cantidad,
      motivo,
      fecha,
      costoTotal,
      notas,
    }

    const nuevoGasto = {
      id: gastoId,
      descripcion: `Baja de inventario: ${prod.nombre}`,
      categoria: 'Baja inventario',
      monto: costoTotal,
      fecha,
      notas,
    }

    const nuevosProductos = productos.map(p => {
      if (p.id !== prod.id) return p
      const nuevoStock = Math.max(0, p.stock - cantidad)
      const mov = {
        tipo: 'salida', cantidad, motivo: `Baja: ${motivo}`,
        fecha, stockAnterior: p.stock, stockNuevo: nuevoStock,
      }
      return {
        ...p, stock: nuevoStock,
        alerta: nuevoStock <= (p.stockMinimo || STOCK_MIN_DEFAULT),
        historial: [...(p.historial || []), mov],
      }
    })

    onDataChange({
      ...data,
      productos: nuevosProductos,
      bajas_inventario: [...bajas, nuevaBaja],
      gastos_manuales: [...gastos, nuevoGasto],
    })
    setProductoBaja(null)
  }

  const colH = (label, campo) => (
    <th onClick={() => {
      if (ordenCampo === campo) setOrdenDir(d => d === 'asc' ? 'desc' : 'asc')
      else { setOrdenCampo(campo); setOrdenDir('asc') }
    }} style={{ padding:'10px 14px', fontSize:10, fontWeight:700,
      color: ordenCampo===campo ? '#60a5fa' : tc.textGhost,
      textTransform:'uppercase', letterSpacing:0.9, cursor:'pointer',
      whiteSpace:'nowrap', textAlign:'left', userSelect:'none',
      background: isDark ? '#06101e' : '#f8fafc' }}>
      <div style={{ display:'flex', alignItems:'center', gap:4 }}>
        {label}<ArrowUpDown size={9} color={ordenCampo===campo ? '#60a5fa' : tc.textGhost} />
      </div>
    </th>
  )

  return (
    <div>
      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:18 }}>
        <div>
          <h1 style={{ fontSize:21, fontWeight:800, color: tc.textPrimary, letterSpacing:-0.5, marginBottom:4 }}>
            Catálogo de Productos
          </h1>
          <p style={{ fontSize:12.5, color: tc.textFaint }}>
            {currentYear} · {productos.length} producto(s) · SKU automático por categoría
          </p>
        </div>
        <div style={{ display:'flex', gap:10 }}>
          <button onClick={() => {
            const bom = '\uFEFF'
            const header = 'SKU;Producto;Categoría;Stock;Stock Mínimo;Costo CPP;Precio Venta;Valorización;Proveedor'
            const rows = productos.map(p => {
              const cpp = p.costoCPP || p.ultimoCostoTotal || 0
              return `${p.sku||''};${(p.nombre||'').replace(/;/g,',')};${p.categoria||''};${p.stock||0};${p.stockMinimo||0};${cpp};${p.precioVenta||0};${(p.stock||0)*cpp};${(p.proveedor||'').replace(/;/g,',')}`
            })
            const blob = new Blob([bom + [header,...rows].join('\n')], { type:'text/csv;charset=utf-8' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a'); a.href=url; a.download=`inventario-${currentYear}.csv`; a.click()
            URL.revokeObjectURL(url)
          }} style={{
            display:'flex', alignItems:'center', gap:7, padding:'10px 16px', borderRadius:10,
            border:`1px solid ${tc.border}`, background:tc.bgCard,
            color:tc.accentText, fontSize:13, fontWeight:600, cursor:'pointer' }}>
            <Download size={13} /> Exportar CSV
          </button>
          <button onClick={() => setModalNuevo(true)} style={{
            display:'flex', alignItems:'center', gap:8, padding:'10px 18px', borderRadius:10,
            background:'linear-gradient(135deg,#1d4ed8,#0891b2)', border:'none',
            color:'white', fontSize:13, fontWeight:700, cursor:'pointer',
            boxShadow:'0 4px 20px rgba(29,78,216,0.3)', transition:'all .15s' }}
            onMouseEnter={e => { e.currentTarget.style.transform='translateY(-1px)'; e.currentTarget.style.boxShadow='0 6px 24px rgba(29,78,216,0.4)' }}
            onMouseLeave={e => { e.currentTarget.style.transform='translateY(0)';   e.currentTarget.style.boxShadow='0 4px 20px rgba(29,78,216,0.3)' }}>
            <Plus size={15} /> Nuevo Producto
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:13, marginBottom:16 }}>
        {[
          { label:'Total Productos',   val: kpis.total,    icon: Package,      c:'#3b82f6' },
          { label:'Total en Stock',    val: kpis.unidades, icon: Archive,      c:'#06b6d4', unit:'unidades' },
          { label:'Sin Costo Asignado',val: kpis.sinCosto, icon: RefreshCw,    c:'#f59e0b', unit:'pendiente de importar' },
          { label:'Alertas de Stock',  val: kpis.alertas,  icon: AlertCircle,  c: kpis.alertas>0 ? '#ef4444':'#10b981' },
        ].map((k, i) => {
          const Ic = k.icon
          return (
            <div key={i} style={{ background: tc.bgCard, border:`1px solid ${tc.border}`,
              borderRadius:14, padding:'16px 18px', position:'relative', overflow:'hidden',
              cursor: i===3&&kpis.alertas>0 ? 'pointer' : 'default', transition:'all .15s' }}
              onClick={i===3&&kpis.alertas>0 ? () => setFiltroAlerta(!filtroAlerta) : undefined}
              onMouseEnter={e => e.currentTarget.style.borderColor = isDark ? '#1a3050':'#94a3b8'}
              onMouseLeave={e => e.currentTarget.style.borderColor = tc.border}>
              <div style={{ position:'absolute', top:-16, right:-16, width:64, height:64, borderRadius:'50%', background:`${k.c}07` }} />
              <div style={{ display:'flex', justifyContent:'space-between', marginBottom:11 }}>
                <span style={{ fontSize:9.5, color: tc.textGhost, fontWeight:700, textTransform:'uppercase', letterSpacing:0.9 }}>{k.label}</span>
                <div style={{ width:26, height:26, borderRadius:7, background:`${k.c}14`, display:'flex', alignItems:'center', justifyContent:'center' }}>
                  <Ic size={13} color={k.c} />
                </div>
              </div>
              <div style={{ fontSize:22, fontWeight:800,
                color: i===3&&kpis.alertas>0 ? '#f87171' : tc.textPrimary,
                marginBottom:4 }}>{k.val}</div>
              <div style={{ fontSize:11, color: tc.textGhost }}>
                {k.unit || 'en catálogo'}{i===3&&kpis.alertas>0 ? ' · click para filtrar':''}
              </div>
            </div>
          )
        })}
      </div>

      {/* Banner alertas */}
      {kpis.alertas > 0 && (
        <div style={{ background:'rgba(239,68,68,0.07)', border:'1px solid rgba(239,68,68,0.2)',
          borderRadius:10, padding:'10px 16px', marginBottom:14,
          display:'flex', alignItems:'center', gap:10 }}>
          <AlertCircle size={14} color="#ef4444" />
          <span style={{ fontSize:12.5, color:'#fca5a5', flex:1 }}>
            <strong>{kpis.alertas}</strong> producto(s) con stock bajo el mínimo configurado.
          </span>
          <button onClick={() => setFiltroAlerta(!filtroAlerta)} style={{
            padding:'4px 12px', borderRadius:6,
            background: filtroAlerta ? 'rgba(239,68,68,0.2)':'transparent',
            border:'1px solid rgba(239,68,68,0.3)', color:'#f87171',
            fontSize:11, fontWeight:600, cursor:'pointer' }}>
            {filtroAlerta ? 'Ver todos' : 'Solo alertas'}
          </button>
        </div>
      )}

      {/* Tabla */}
      <div style={{ background: tc.bgCard, border:`1px solid ${tc.border}`, borderRadius:14, overflow:'hidden' }}>

        {/* Toolbar */}
        <div style={{ padding:'13px 16px', borderBottom:`1px solid ${tc.borderFaint}`,
          display:'flex', gap:10, alignItems:'center', flexWrap:'wrap' }}>
          <div style={{ position:'relative', flex:1, maxWidth:340 }}>
            <Search size={13} color={tc.textFaint}
              style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)' }} />
            <input value={busqueda} onChange={e => setBusqueda(e.target.value)}
              placeholder="Buscar nombre, SKU o proveedor..."
              style={{ width:'100%', padding:'8px 12px 8px 32px', borderRadius:8,
                border:`1px solid ${tc.borderInput}`, background: isDark ? '#060c1a':'#f8fafc',
                color: tc.textPrimary, fontSize:12.5, outline:'none',
                fontFamily:"'Plus Jakarta Sans',sans-serif" }}
              onFocus={e => e.target.style.borderColor='#3b82f6'}
              onBlur={e  => e.target.style.borderColor= tc.borderInput}
            />
          </div>

          <div style={{ position:'relative' }}>
            <button onClick={() => setShowCatFilter(!showCatFilter)} style={{
              display:'flex', alignItems:'center', gap:6, padding:'8px 13px', borderRadius:8,
              border:`1px solid ${filtroCategoria!=='Todas' ? '#3b82f6' : tc.borderInput}`,
              background: filtroCategoria!=='Todas' ? tc.accentBg : (isDark ? '#060c1a':'#f8fafc'),
              color: filtroCategoria!=='Todas' ? tc.accentText : tc.textMuted,
              fontSize:12, cursor:'pointer' }}>
              <Tag size={12}/>{filtroCategoria==='Todas' ? 'Categoría':filtroCategoria}
              <ChevronDown size={11}/>
            </button>
            {showCatFilter && (
              <div style={{ position:'absolute', top:38, left:0, background: tc.bgPanel,
                border:`1px solid ${tc.border}`, borderRadius:10, zIndex:50,
                width:200, maxHeight:240, overflowY:'auto', boxShadow:'0 12px 30px rgba(0,0,0,0.3)' }}>
                {['Todas', ...CATEGORIAS.map(c=>c.nombre)].map(c => (
                  <div key={c} onClick={() => { setFiltroCategoria(c); setShowCatFilter(false) }}
                    style={{ padding:'8px 13px', fontSize:12.5,
                      color: filtroCategoria===c ? tc.accentText : tc.textMuted,
                      cursor:'pointer', background: filtroCategoria===c ? tc.accentBg:'transparent' }}>
                    {c}
                  </div>
                ))}
              </div>
            )}
          </div>

          <button onClick={() => setFiltroAlerta(!filtroAlerta)} style={{
            display:'flex', alignItems:'center', gap:6, padding:'8px 13px', borderRadius:8,
            border:`1px solid ${filtroAlerta ? '#ef4444' : tc.borderInput}`,
            background: filtroAlerta ? 'rgba(239,68,68,0.1)':(isDark ? '#060c1a':'#f8fafc'),
            color: filtroAlerta ? '#f87171' : tc.textMuted, fontSize:12, cursor:'pointer' }}>
            <AlertCircle size={12}/> Solo alertas
          </button>

          <div style={{ marginLeft:'auto', fontSize:11.5, color: tc.textFaint }}>
            {productosFiltrados.length} resultado(s)
          </div>
        </div>

        {/* Cuerpo tabla */}
        {productosFiltrados.length === 0 ? (
          <div style={{ padding:48, textAlign:'center' }}>
            <Package size={36} color={isDark ? '#162135':'#e2e8f0'} style={{ marginBottom:12 }} />
            <div style={{ fontSize:14, color: tc.textFaint, fontWeight:600, marginBottom:6 }}>
              {productos.length === 0 ? 'No hay productos registrados' : 'Sin resultados para ese filtro'}
            </div>
            <div style={{ fontSize:12, color: tc.textGhost }}>
              {productos.length === 0 ? 'Haz clic en "Nuevo Producto" para comenzar' : 'Intenta con otros filtros'}
            </div>
          </div>
        ) : (
          <div style={{ overflowX:'auto' }}>
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr style={{ borderBottom:`1px solid ${tc.borderFaint}` }}>
                  {colH('Producto','nombre')}
                  {colH('SKU','sku')}
                  {colH('Categoría','categoria')}
                  <th style={{ padding:'10px 14px', fontSize:10, fontWeight:700,
                    color: tc.textGhost, textTransform:'uppercase', letterSpacing:0.9,
                    textAlign:'left', background: isDark ? '#06101e':'#f8fafc' }}>
                    Último costo
                  </th>
                  {colH('Precio venta','precioVenta')}
                  {colH('Stock','stock')}
                  <th style={{ padding:'10px 14px', fontSize:10, fontWeight:700,
                    color: tc.textGhost, textTransform:'uppercase', letterSpacing:0.9,
                    background: isDark ? '#06101e':'#f8fafc', textAlign:'center' }}>
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {productosFiltrados.map(p => {
                  const alerta = p.stock <= (p.stockMinimo || STOCK_MIN_DEFAULT)
                  const costoRef = p.costoCPP || p.ultimoCostoTotal
                  const margen = costoRef && p.precioVenta
                    ? ((p.precioVenta - costoRef) / p.precioVenta * 100)
                    : null
                  return (
                    <tr key={p.id}
                      style={{ borderBottom:`1px solid ${isDark ? '#0a1525':'#f1f5f9'}`,
                        transition:'background .12s' }}
                      onMouseEnter={e => e.currentTarget.style.background = tc.bgRow}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>

                      <td style={{ padding:'12px 14px' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                          <div style={{ width:32, height:32, borderRadius:9,
                            background: alerta ? 'rgba(239,68,68,0.1)' : tc.accentBg,
                            display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                            <Package size={13} color={alerta ? '#ef4444':'#3b82f6'} />
                          </div>
                          <div>
                            <div style={{ fontSize:13, fontWeight:600, color: tc.textPrimary,
                              maxWidth:190, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                              {p.nombre}
                            </div>
                            {p.proveedor && <div style={{ fontSize:10, color: tc.textGhost, marginTop:1 }}>{p.proveedor}</div>}
                          </div>
                        </div>
                      </td>

                      <td style={{ padding:'12px 14px' }}>
                        <span style={{ fontSize:11.5, color: tc.textMuted,
                          fontFamily:"'JetBrains Mono',monospace",
                          background: isDark ? '#060c1a':'#f1f5f9',
                          padding:'3px 7px', borderRadius:5 }}>{p.sku}</span>
                      </td>

                      <td style={{ padding:'12px 14px' }}>
                        <span style={{ fontSize:11.5, color: tc.textMuted,
                          background: isDark ? '#0d1c30':'#f1f5f9',
                          padding:'3px 9px', borderRadius:5 }}>{p.categoria}</span>
                      </td>

                      <td style={{ padding:'12px 14px' }}>
                        {costoRef ? (
                          <div>
                            <div style={{ fontSize:13, fontWeight:600, color: tc.textMuted,
                              fontFamily:"'JetBrains Mono',monospace" }}>
                              {formatCLP(costoRef)}
                            </div>
                            <div style={{ fontSize:9, color: tc.textGhost, marginTop:1 }}>CPP</div>
                            {margen !== null && (
                              <div style={{ fontSize:10, color: margen>=30?'#34d399':margen>=15?'#fbbf24':'#f87171', marginTop:1 }}>
                                {margen.toFixed(1)}% margen
                              </div>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize:11, color: tc.textGhost,
                            background: isDark ? 'rgba(245,158,11,0.08)':'#fffbeb',
                            border:`1px solid ${isDark ? 'rgba(245,158,11,0.2)':'#fcd34d'}`,
                            padding:'2px 8px', borderRadius:5 }}>
                            Sin importación
                          </span>
                        )}
                      </td>

                      <td style={{ padding:'12px 14px' }}>
                        <div style={{ fontSize:13, fontWeight:700, color:'#34d399',
                          fontFamily:"'JetBrains Mono',monospace" }}>
                          {formatCLP(p.precioVenta)}
                        </div>
                      </td>

                      <td style={{ padding:'12px 14px' }}>
                        <div style={{ display:'inline-flex', alignItems:'center', gap:5,
                          padding:'4px 9px', borderRadius:7,
                          background: alerta ? 'rgba(239,68,68,0.1)':'rgba(16,185,129,0.08)',
                          border:`1px solid ${alerta ? 'rgba(239,68,68,0.2)':'rgba(16,185,129,0.15)'}` }}>
                          {alerta && <AlertCircle size={10} color="#ef4444"/>}
                          <span style={{ fontSize:12.5, fontWeight:700,
                            color: alerta ? '#f87171':'#34d399',
                            fontFamily:"'JetBrains Mono',monospace" }}>{p.stock}</span>
                          <span style={{ fontSize:10, color: alerta ? '#f87171':(isDark ? '#1e4035':'#6ee7b7') }}>un.</span>
                        </div>
                      </td>

                      <td style={{ padding:'12px 14px' }}>
                        <div style={{ display:'flex', gap:6, justifyContent:'center' }}>
                          {[
                            { fn:()=>setDetalle(p),        icon:Eye,       c:'#3b82f6', title:'Ver detalle'   },
                            { fn:()=>setProductoAjuste(p), icon:RefreshCw, c:'#06b6d4', title:'Ajustar stock' },
                            { fn:()=>setProductoBaja(p),   icon:XCircle,   c:'#9333ea', title:'Dar de baja'   },
                            { fn:()=>setProductoEdit(p),   icon:Edit2,     c:'#f59e0b', title:'Editar'        },
                            { fn:()=>setProductoDelete(p), icon:Trash2,    c:'#ef4444', title:'Eliminar'      },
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
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer */}
        {productosFiltrados.length > 0 && (
          <div style={{ padding:'10px 16px', borderTop:`1px solid ${tc.borderFaint}`,
            display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <div style={{ fontSize:11, color: tc.textGhost }}>
              {productosFiltrados.length} de {productos.length} productos
            </div>
            <div style={{ fontSize:11, color: tc.textFaint }}>
              Total unidades filtradas:{' '}
              <strong style={{ color: tc.textSecond, fontFamily:"'JetBrains Mono',monospace" }}>
                {productosFiltrados.reduce((a,p)=>a+(p.stock||0),0)}
              </strong>
            </div>
          </div>
        )}
      </div>

      {/* Panel detalle */}
      {detalle && (
        <div style={{ position:'fixed', inset:0, zIndex:200 }} onClick={() => setDetalle(null)}>
          <div onClick={e => e.stopPropagation()} style={{
            position:'absolute', right:0, top:0, bottom:0, width:360,
            background: tc.bgPanel, borderLeft:`1px solid ${tc.border}`,
            overflowY:'auto', boxShadow:'-20px 0 60px rgba(0,0,0,0.3)' }}>
            <div style={{ padding:'20px 22px', borderBottom:`1px solid ${tc.border}`,
              display:'flex', justifyContent:'space-between', alignItems:'center',
              position:'sticky', top:0, background: tc.bgPanel }}>
              <div style={{ fontSize:15, fontWeight:800, color: tc.textPrimary }}>Detalle del producto</div>
              <button onClick={() => setDetalle(null)} style={{ background:'transparent', border:'none', cursor:'pointer', color: tc.textFaint }}><X size={15}/></button>
            </div>
            <div style={{ padding:'20px 22px' }}>
              <div style={{ display:'flex', gap:12, alignItems:'flex-start', marginBottom:20 }}>
                <div style={{ width:48, height:48, borderRadius:13, background: tc.accentBg,
                  display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                  <Package size={22} color="#3b82f6"/>
                </div>
                <div>
                  <div style={{ fontSize:14, fontWeight:800, color: tc.textPrimary, lineHeight:1.3, marginBottom:4 }}>{detalle.nombre}</div>
                  <span style={{ fontSize:11, color: tc.textMuted, fontFamily:"'JetBrains Mono',monospace",
                    background: isDark ? '#060c1a':'#f1f5f9', padding:'2px 7px', borderRadius:5 }}>
                    {detalle.sku}
                  </span>
                </div>
              </div>

              {[
                ['Categoría',      detalle.categoria],
                ['Proveedor',      detalle.proveedor || '—'],
                ['Precio de venta',formatCLP(detalle.precioVenta)],
                ['Costo CPP',      (detalle.costoCPP || detalle.ultimoCostoTotal) ? formatCLP(detalle.costoCPP || detalle.ultimoCostoTotal) : 'Sin importación aún'],
                ['Stock actual',   `${detalle.stock} unidades`],
                ['Stock mínimo',   `${detalle.stockMinimo || STOCK_MIN_DEFAULT} unidades`],
              ].map(([k,v]) => (
                <div key={k} style={{ display:'flex', justifyContent:'space-between',
                  padding:'8px 0', borderBottom:`1px solid ${tc.borderFaint}` }}>
                  <span style={{ fontSize:12, color: tc.textFaint }}>{k}</span>
                  <span style={{ fontSize:12.5, fontWeight:600, color: tc.textSecond }}>{v}</span>
                </div>
              ))}

              {detalle.notas && (
                <div style={{ marginTop:14, background: isDark ? '#060c1a':'#f8fafc',
                  borderRadius:8, padding:'10px 12px', border:`1px solid ${tc.border}` }}>
                  <div style={{ fontSize:9.5, fontWeight:700, color: tc.textGhost,
                    textTransform:'uppercase', letterSpacing:1, marginBottom:5 }}>Notas</div>
                  <div style={{ fontSize:12, color: tc.textFaint, lineHeight:1.6 }}>{detalle.notas}</div>
                </div>
              )}

              {(detalle.historial || []).length > 0 && (
                <div style={{ marginTop:16 }}>
                  <div style={{ fontSize:10.5, fontWeight:700, color: tc.textGhost,
                    textTransform:'uppercase', letterSpacing:1, marginBottom:8 }}>Historial de stock</div>
                  {[...(detalle.historial || [])].reverse().slice(0,8).map((h,i) => (
                    <div key={i} style={{ display:'flex', gap:10, alignItems:'center',
                      padding:'7px 0', borderBottom:`1px solid ${tc.borderFaint}` }}>
                      <div style={{ width:24, height:24, borderRadius:6,
                        background: h.tipo==='entrada' ? 'rgba(16,185,129,0.1)':'rgba(239,68,68,0.1)',
                        display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                        <span style={{ fontSize:11 }}>{h.tipo==='entrada' ? '↑':'↓'}</span>
                      </div>
                      <div style={{ flex:1 }}>
                        <div style={{ fontSize:11, color: h.tipo==='entrada'?'#34d399':'#f87171', fontWeight:600 }}>
                          {h.tipo==='entrada'?'+':'-'}{h.cantidad} unidades
                        </div>
                        <div style={{ fontSize:10, color: tc.textGhost }}>{h.fecha}{h.motivo?` · ${h.motivo}`:''}</div>
                      </div>
                      <div style={{ fontSize:11, color: tc.textFaint, fontFamily:"'JetBrains Mono',monospace" }}>
                        {h.stockAnterior}→{h.stockNuevo}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ marginTop:18, display:'flex', gap:9 }}>
                <button onClick={() => { setProductoAjuste(detalle); setDetalle(null) }}
                  style={{ flex:1, padding:'9px', borderRadius:9,
                    background:'rgba(6,182,212,0.1)', border:'1px solid rgba(6,182,212,0.2)',
                    color:'#06b6d4', fontSize:12, fontWeight:600, cursor:'pointer' }}>
                  Ajustar stock
                </button>
                <button onClick={() => { setProductoEdit(detalle); setDetalle(null) }}
                  style={{ flex:1, padding:'9px', borderRadius:9,
                    background:'rgba(245,158,11,0.1)', border:'1px solid rgba(245,158,11,0.2)',
                    color:'#f59e0b', fontSize:12, fontWeight:600, cursor:'pointer' }}>
                  Editar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modales */}
      {(modalNuevo || productoEdit) && (
        <ProductoModal
          producto={productoEdit}
          onSave={handleSave}
          onClose={() => { setModalNuevo(false); setProductoEdit(null) }}
          todosProductos={productos}
          t={tc} isDark={isDark}
        />
      )}
      {productoAjuste && (
        <AjusteStockModal producto={productoAjuste} onSave={handleAjuste}
          onClose={() => setProductoAjuste(null)} t={tc} isDark={isDark} />
      )}
      {productoDelete && (
        <ConfirmDeleteModal producto={productoDelete} onConfirm={handleDelete}
          onClose={() => setProductoDelete(null)} t={tc} />
      )}
      {productoBaja && (
        <BajaModal producto={productoBaja} onConfirm={handleBaja}
          onClose={() => setProductoBaja(null)} t={tc} isDark={isDark} />
      )}

      {showCatFilter && <div onClick={() => setShowCatFilter(false)} style={{ position:'fixed', inset:0, zIndex:40 }}/>}
    </div>
  )
}
