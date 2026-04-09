import { useState, useMemo } from 'react'
import {
  Plus, X, Save, Ship, ChevronDown, Search, Edit2, Trash2,
  AlertCircle, Package, RefreshCw, Calculator, CheckCircle2,
  Clock, Truck, FileCheck, Info, ChevronRight, Eye,
} from 'lucide-react'
import { formatCLP, MESES_FULL, calcCPP } from './constants.js'
import { DARK } from './theme.js'
import { validateNumber, validateDate, sanitizeString, errorMsgStyle } from './utils/validation.js'
import { saveRateFromImport } from './utils/currencyHistory.js'

// ─── Plataformas ──────────────────────────────────────────────────
const PLATAFORMAS = ['Alibaba', 'AliExpress', 'Made-in-China', 'DHgate', 'Temu', 'Otra']

// ─── Estados ─────────────────────────────────────────────────────
const ESTADOS = [
  { id:'ordenado',    label:'Ordenado',    color:'#6366f1', icon:Clock       },
  { id:'en_transito', label:'En tránsito', color:'#f59e0b', icon:Truck       },
  { id:'en_aduana',  label:'En aduana',    color:'#f97316', icon:FileCheck   },
  { id:'recibido',   label:'Recibido',     color:'#10b981', icon:CheckCircle2},
]

// ─── Cálculo de aduana Chile ──────────────────────────────────────
// Base: valor CIF (Cost + Insurance + Freight) en CLP
// TLC Chile-China (vigente desde oct 2006): Ad Valorem = 0% para la mayoría de productos
// Tasa MFN general (sin TLC): 6% sobre CIF
// IVA importación: 19% sobre (CIF + Ad Valorem) — siempre aplica
// Nota: compras ≤ USD 41 CIF por courier/postal a personas naturales: exentas de Ad Valorem e IVA
// Nota 2: Tasa de despacho aduanero (0.5% CIF) fue eliminada en 2013 — ya NO aplica
export const calcAduana = ({ productoCLP, fleteCLP, seguroCLP, adValoremPct = 0 }) => {
  const cif       = (productoCLP||0) + (fleteCLP||0) + (seguroCLP||0)
  const adValorem = Math.round(cif * (adValoremPct / 100))
  const ivaImp    = Math.round((cif + adValorem) * 0.19)
  const total     = adValorem + ivaImp
  return { cif, adValorem, ivaImp, total }
}

const toClp = (val, moneda, tc) => {
  const n = parseFloat(val) || 0
  return moneda === 'USD' ? Math.round(n * (parseFloat(tc) || 950)) : n
}

// ─── MODAL Nueva / Editar Importación ────────────────────────────
function ImportacionModal({ importacion, onSave, onClose, productos, t, isDark, usdRate }) {
  const tc = t || DARK
  const isEdit = !!importacion

  const [form, setForm] = useState(() => importacion ? {
    productoId:    importacion.productoId || '',
    proveedor:     importacion.proveedor || '',
    plataforma:    importacion.plataforma || 'Alibaba',
    fecha:         importacion.fecha || new Date().toISOString().split('T')[0],
    unidades:      importacion.unidades || '',
    moneda:        importacion.moneda || 'USD',
    tipoCambio:    importacion.tipoCambio || usdRate || 950,
    precioUnitario:importacion.precioUnitario || '',
    flete:         importacion.flete || '',
    seguro:        importacion.seguro || '',
    aduanaAuto:    importacion.aduanaAuto ?? true,
    adValoremPct:  importacion.adValoremPct ?? 0,
    aduanaManual:  importacion.aduanaManual || '',
    otrosCostos:   importacion.otrosCostos || '',
    estado:        importacion.estado || 'ordenado',
    notas:         importacion.notas || '',
    numeroDIN:       importacion.numeroDIN || '',
    fechaInternacion:importacion.fechaInternacion || '',
    agenteAduana:    importacion.agenteAduana || '',
    codigoArancelario:importacion.codigoArancelario || '',
    sinDIN:          importacion.sinDIN ?? false,
  } : {
    productoId:'', proveedor:'', plataforma:'Alibaba',
    fecha: new Date().toISOString().split('T')[0],
    unidades:'', moneda:'USD', tipoCambio: usdRate || 950,
    precioUnitario:'', flete:'', seguro:'',
    aduanaAuto: true, adValoremPct: 0, aduanaManual:'',
    otrosCostos:'', estado:'ordenado', notas:'',
    numeroDIN:'', fechaInternacion:'', agenteAduana:'',
    codigoArancelario:'', sinDIN: false,
  })

  const [errors, setErrors] = useState({})
  const [showProdDrop, setShowProdDrop] = useState(false)
  const [showPlatDrop, setShowPlatDrop] = useState(false)
  const [prodSearch, setProdSearch]     = useState('')

  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setErrors(e => ({ ...e, [k]:'' })) }

  const tc_val = parseFloat(form.tipoCambio) || 950
  const clp    = (v) => toClp(v, form.moneda, tc_val)

  // Cálculos en CLP
  const productoCLP = clp(form.precioUnitario) * (parseInt(form.unidades) || 0)
  const fleteCLP    = clp(form.flete)
  const seguroCLP   = clp(form.seguro)
  const aduana      = calcAduana({ productoCLP, fleteCLP, seguroCLP, adValoremPct: parseFloat(form.adValoremPct)||0 })
  const aduanaCLP   = form.aduanaAuto ? aduana.total : (parseFloat(form.aduanaManual) || 0)
  const otrosCLP    = parseFloat(form.otrosCostos) || 0
  const totalCLP    = productoCLP + fleteCLP + seguroCLP + aduanaCLP + otrosCLP
  const unidades    = parseInt(form.unidades) || 0
  const costoUnitario = unidades > 0 ? Math.round(totalCLP / unidades) : 0

  const validate = () => {
    const e = {}
    if (!form.productoId) e.productoId = 'Selecciona un producto'
    if (!form.proveedor.trim()) e.proveedor = 'Ingresa el proveedor'

    const vFecha = validateDate(form.fecha, { required: true, notFuture: true, label: 'Fecha' })
    if (!vFecha.valid) e.fecha = vFecha.error

    const vPrecio = validateNumber(form.precioUnitario, { min: 0.01, required: true, label: 'Precio unitario' })
    if (!vPrecio.valid) e.precioUnitario = vPrecio.error

    const vUnidades = validateNumber(form.unidades, { min: 1, required: true, integer: true, label: 'Unidades' })
    if (!vUnidades.valid) e.unidades = vUnidades.error

    if (form.moneda === 'USD') {
      const vTC = validateNumber(form.tipoCambio, { min: 1, max: 99999, label: 'Tipo de cambio' })
      if (!vTC.valid) e.tipoCambio = vTC.error
    }

    const vFlete = validateNumber(form.flete, { min: 0, label: 'Flete' })
    if (!vFlete.valid) e.flete = vFlete.error

    const vSeguro = validateNumber(form.seguro, { min: 0, label: 'Seguro' })
    if (!vSeguro.valid) e.seguro = vSeguro.error

    const vAdValorem = validateNumber(form.adValoremPct, { min: 0, max: 100, label: 'Ad Valorem' })
    if (!vAdValorem.valid) e.adValoremPct = vAdValorem.error

    const vOtros = validateNumber(form.otrosCostos, { min: 0, label: 'Otros costos' })
    if (!vOtros.valid) e.otrosCostos = vOtros.error

    return e
  }

  const handleSave = () => {
    const e = validate()
    if (Object.keys(e).length) { setErrors(e); return }
    onSave({
      ...(importacion || {}),
      ...form,
      proveedor:       sanitizeString(form.proveedor?.trim() || ''),
      notas:           sanitizeString(form.notas?.trim() || ''),
      precioUnitario:  parseFloat(form.precioUnitario),
      flete:           parseFloat(form.flete) || 0,
      seguro:          parseFloat(form.seguro) || 0,
      otrosCostos:     parseFloat(form.otrosCostos) || 0,
      aduanaManual:    parseFloat(form.aduanaManual) || 0,
      unidades,
      tipoCambio:      tc_val,
      // Valores calculados en CLP
      productoCLP, fleteCLP, seguroCLP,
      aduanaCLP, otrosCLP, totalCLP, costoUnitario,
      aduana,
      // DIN Customs
      numeroDIN:        sanitizeString(form.numeroDIN.trim()),
      fechaInternacion: form.fechaInternacion,
      agenteAduana:     sanitizeString(form.agenteAduana.trim()),
      codigoArancelario:sanitizeString(form.codigoArancelario.trim()),
      sinDIN:           form.sinDIN,
    })
  }

  const prodsFiltrados = (productos || []).filter(p =>
    !prodSearch || p.nombre.toLowerCase().includes(prodSearch.toLowerCase()) || (p.sku||'').toLowerCase().includes(prodSearch.toLowerCase())
  )
  const prodSeleccionado = (productos || []).find(p => p.id === form.productoId)

  const inp = (hasErr) => ({
    style: { width:'100%', padding:'9px 12px', borderRadius:8,
      border:`1px solid ${hasErr ? '#ef4444' : tc.borderInput}`,
      background: tc.bgInput, color: tc.textPrimary, fontSize:13,
      fontFamily:"'Plus Jakarta Sans',sans-serif", outline:'none' },
    onFocus: e => e.target.style.borderColor='#3b82f6',
    onBlur:  e => e.target.style.borderColor= hasErr ? '#ef4444' : tc.borderInput,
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
        border:`1px solid ${tc.border}`, borderRadius:20, width:660,
        maxHeight:'92vh', overflowY:'auto', boxShadow:'0 40px 80px rgba(0,0,0,0.65)' }}>

        {/* Header */}
        <div style={{ padding:'22px 26px 16px', borderBottom:`1px solid ${tc.border}`,
          display:'flex', justifyContent:'space-between', alignItems:'center',
          position:'sticky', top:0, background: tc.bgPanel, zIndex:1 }}>
          <div>
            <div style={{ fontSize:17, fontWeight:800, color: tc.textPrimary }}>
              {isEdit ? 'Editar Importación' : 'Registrar Nueva Importación'}
            </div>
            <div style={{ fontSize:11, color: tc.textFaint, marginTop:2 }}>
              Los costos registrados aquí se aplicarán al calcular el margen de venta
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
            {lbl('Producto del catálogo', true)}
            <div style={{ position:'relative' }}>
              <button onClick={() => setShowProdDrop(!showProdDrop)} style={{
                width:'100%', padding:'9px 12px', borderRadius:8,
                border:`1px solid ${errors.productoId ? '#ef4444' : tc.borderInput}`,
                background: tc.bgInput, color: tc.textPrimary, fontSize:13,
                cursor:'pointer', display:'flex', justifyContent:'space-between', alignItems:'center',
                fontFamily:"'Plus Jakarta Sans',sans-serif" }}>
                {prodSeleccionado ? (
                  <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                    <span style={{ fontFamily:"'JetBrains Mono',monospace", fontSize:11,
                      color: tc.accentText, background: tc.accentBg,
                      padding:'1px 7px', borderRadius:4 }}>{prodSeleccionado.sku}</span>
                    <span>{prodSeleccionado.nombre}</span>
                  </div>
                ) : <span style={{ color: tc.textFaint }}>Seleccionar producto del inventario...</span>}
                <ChevronDown size={13} color={tc.textMuted}/>
              </button>
              {showProdDrop && (
                <div style={{ position:'absolute', top:42, left:0, right:0,
                  background: tc.bgPanel, border:`1px solid ${tc.border}`, borderRadius:12,
                  zIndex:20, boxShadow:'0 16px 40px rgba(0,0,0,0.4)' }}>
                  <div style={{ padding:'10px 12px', borderBottom:`1px solid ${tc.border}` }}>
                    <input value={prodSearch} onChange={e => setProdSearch(e.target.value)}
                      placeholder="Buscar producto o SKU..."
                      autoFocus
                      style={{ width:'100%', padding:'7px 10px', borderRadius:7,
                        border:`1px solid ${tc.borderInput}`, background: tc.bgInput,
                        color: tc.textPrimary, fontSize:12.5, outline:'none' }}
                    />
                  </div>
                  <div style={{ maxHeight:200, overflowY:'auto' }}>
                    {prodsFiltrados.length === 0 ? (
                      <div style={{ padding:16, textAlign:'center', fontSize:12, color: tc.textFaint }}>
                        No se encontraron productos
                      </div>
                    ) : prodsFiltrados.map(p => (
                      <div key={p.id} onClick={() => {
                          set('productoId', p.id)
                          if (!form.proveedor && p.proveedor) set('proveedor', p.proveedor)
                          setShowProdDrop(false); setProdSearch('')
                        }}
                        style={{ padding:'9px 14px', cursor:'pointer',
                          background: form.productoId===p.id ? tc.accentBg:'transparent',
                          transition:'background .1s',
                          display:'flex', alignItems:'center', gap:10 }}
                        onMouseEnter={e => { if(form.productoId!==p.id) e.currentTarget.style.background=isDark?'rgba(255,255,255,0.03)':'rgba(0,0,0,0.03)' }}
                        onMouseLeave={e => { if(form.productoId!==p.id) e.currentTarget.style.background='transparent' }}>
                        <span style={{ fontSize:11, fontFamily:"'JetBrains Mono',monospace",
                          color: tc.accentText, background: tc.accentBg,
                          padding:'2px 6px', borderRadius:4, flexShrink:0 }}>{p.sku}</span>
                        <span style={{ fontSize:12.5, color: form.productoId===p.id ? tc.accentText : tc.textSecond }}>
                          {p.nombre}
                        </span>
                        <span style={{ marginLeft:'auto', fontSize:11, color: tc.textFaint }}>
                          Venta: {formatCLP(p.precioVenta)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {errMsg('productoId')}
          </div>

          {/* Proveedor + Plataforma + Fecha */}
          <div style={{ display:'grid', gridTemplateColumns:'1.5fr 1fr 1fr', gap:14, marginBottom:14 }}>
            <div>
              {lbl('Proveedor / Vendedor', true)}
              <input value={form.proveedor} onChange={e => set('proveedor', e.target.value)}
                placeholder="Ej: Shenzhen Tech Co., Ltd."
                {...inp(errors.proveedor)}
              />
              {errMsg('proveedor')}
            </div>
            <div>
              {lbl('Plataforma')}
              <div style={{ position:'relative' }}>
                <button onClick={() => setShowPlatDrop(!showPlatDrop)} style={{
                  width:'100%', padding:'9px 12px', borderRadius:8,
                  border:`1px solid ${tc.borderInput}`, background: tc.bgInput,
                  color: tc.textPrimary, fontSize:13, cursor:'pointer',
                  display:'flex', justifyContent:'space-between', alignItems:'center',
                  fontFamily:"'Plus Jakarta Sans',sans-serif" }}>
                  {form.plataforma}<ChevronDown size={13} color={tc.textMuted}/>
                </button>
                {showPlatDrop && (
                  <div style={{ position:'absolute', top:40, left:0, right:0,
                    background: tc.bgPanel, border:`1px solid ${tc.border}`,
                    borderRadius:10, zIndex:10, boxShadow:'0 12px 30px rgba(0,0,0,0.3)' }}>
                    {PLATAFORMAS.map(p => (
                      <div key={p} onClick={() => { set('plataforma', p); setShowPlatDrop(false) }}
                        style={{ padding:'9px 13px', fontSize:12.5,
                          color: form.plataforma===p ? tc.accentText : tc.textMuted,
                          cursor:'pointer', background: form.plataforma===p ? tc.accentBg:'transparent' }}>
                        {p}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div>
              {lbl('Fecha del pedido')}
              <input type="date" value={form.fecha} onChange={e => set('fecha', e.target.value)}
                style={{ ...inp(false).style, fontFamily:"'JetBrains Mono',monospace" }}
                onFocus={inp(false).onFocus} onBlur={inp(false).onBlur}
              />
            </div>
          </div>

          {/* Moneda + TC + Unidades + Precio unitario */}
          <div style={{ background: isDark ? 'rgba(37,99,235,0.06)':'rgba(219,234,254,0.5)',
            border:`1px solid ${isDark ? 'rgba(37,99,235,0.15)':'#bfdbfe'}`,
            borderRadius:12, padding:'14px 16px', marginBottom:14 }}>
            <div style={{ fontSize:11, fontWeight:700, color: tc.accentText,
              textTransform:'uppercase', letterSpacing:1, marginBottom:12 }}>
              💱 Precio y cantidad del pedido
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'auto auto 1fr 1.2fr', gap:12, alignItems:'end' }}>
              <div>
                {lbl('Moneda')}
                <div style={{ display:'flex', borderRadius:8, border:`1px solid ${tc.borderInput}`, overflow:'hidden' }}>
                  {['CLP','USD'].map(m => (
                    <button key={m} onClick={() => set('moneda', m)} style={{
                      padding:'9px 16px', border:'none',
                      background: form.moneda===m ? tc.accentBg : tc.bgInput,
                      color: form.moneda===m ? tc.accentText : tc.textMuted,
                      fontSize:12, fontWeight:700, cursor:'pointer',
                      fontFamily:"'JetBrains Mono',monospace" }}>
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {form.moneda === 'USD' && (
                <div>
                  {lbl('Tipo de cambio')}
                  <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                    <input type="number" value={form.tipoCambio}
                      onChange={e => set('tipoCambio', e.target.value)}
                      style={{ ...inp(errors.tipoCambio).style, width:90, fontFamily:"'JetBrains Mono',monospace" }}
                      onFocus={inp(errors.tipoCambio).onFocus} onBlur={inp(errors.tipoCambio).onBlur}
                    />
                    {usdRate && (
                      <button onClick={() => set('tipoCambio', usdRate)} style={{
                        padding:'7px 9px', borderRadius:7, fontSize:10, fontWeight:600, cursor:'pointer',
                        border:`1px solid ${isDark ? 'rgba(6,182,212,0.3)':'#a5f3fc'}`,
                        background: isDark ? 'rgba(6,182,212,0.08)':'rgba(207,250,254,0.5)',
                        color: isDark ? '#06b6d4':'#0e7490', whiteSpace:'nowrap' }}>
                        <RefreshCw size={9}/> ${usdRate.toLocaleString('de-DE')}
                      </button>
                    )}
                  </div>
                  {errMsg('tipoCambio')}
                </div>
              )}

              <div>
                {lbl('Unidades', true)}
                <input type="number" value={form.unidades}
                  onChange={e => set('unidades', e.target.value)}
                  placeholder="Ej: 50"
                  style={{ ...inp(errors.unidades).style, fontFamily:"'JetBrains Mono',monospace" }}
                  onFocus={inp(errors.unidades).onFocus} onBlur={inp(errors.unidades).onBlur}
                />
                {errMsg('unidades')}
              </div>

              <div>
                {lbl(`Precio unitario (${form.moneda})`, true)}
                <input type="number" value={form.precioUnitario}
                  onChange={e => set('precioUnitario', e.target.value)}
                  placeholder={form.moneda==='USD' ? 'Ej: 4.50':'Ej: 4200'}
                  style={{ ...inp(errors.precioUnitario).style, fontFamily:"'JetBrains Mono',monospace" }}
                  onFocus={inp(errors.precioUnitario).onFocus} onBlur={inp(errors.precioUnitario).onBlur}
                />
                {errMsg('precioUnitario')}
                {form.moneda==='USD' && parseFloat(form.precioUnitario)>0 && (
                  <div style={{ fontSize:10, color:'#06b6d4', marginTop:2 }}>
                    ≈ {formatCLP(clp(form.precioUnitario))} CLP c/u
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Flete + Seguro */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:14, marginBottom:14 }}>
            <div>
              {lbl(`Flete total (${form.moneda})`)}
              <input type="number" value={form.flete}
                onChange={e => set('flete', e.target.value)}
                placeholder="Ej: 35.00"
                style={{ ...inp(errors.flete).style, fontFamily:"'JetBrains Mono',monospace" }}
                onFocus={inp(errors.flete).onFocus} onBlur={inp(errors.flete).onBlur}
              />
              {errMsg('flete')}
              {form.moneda==='USD' && parseFloat(form.flete)>0 && (
                <div style={{ fontSize:10, color:'#06b6d4', marginTop:2 }}>≈ {formatCLP(fleteCLP)} CLP</div>
              )}
            </div>
            <div>
              {lbl(`Seguro (${form.moneda})`)}
              <input type="number" value={form.seguro}
                onChange={e => set('seguro', e.target.value)}
                placeholder="Ej: 5.00"
                style={{ ...inp(errors.seguro).style, fontFamily:"'JetBrains Mono',monospace" }}
                onFocus={inp(errors.seguro).onFocus} onBlur={inp(errors.seguro).onBlur}
              />
              {errMsg('seguro')}
              {form.moneda==='USD' && parseFloat(form.seguro)>0 && (
                <div style={{ fontSize:10, color:'#06b6d4', marginTop:2 }}>≈ {formatCLP(seguroCLP)} CLP</div>
              )}
            </div>
            <div>
              {lbl('Otros costos (CLP)')}
              <input type="number" value={form.otrosCostos}
                onChange={e => set('otrosCostos', e.target.value)}
                placeholder="Agente aduana, bodega..."
                style={{ ...inp(false).style, fontFamily:"'JetBrains Mono',monospace" }}
                onFocus={inp(false).onFocus} onBlur={inp(false).onBlur}
              />
            </div>
          </div>

          {/* ── ADUANA ── */}
          <div style={{ background: isDark ? '#060c1a':'#f8fafc',
            border:`1px solid ${tc.border}`, borderRadius:12,
            padding:'14px 16px', marginBottom:14 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 }}>
              <div style={{ fontSize:11, fontWeight:700, color: tc.textFaint,
                textTransform:'uppercase', letterSpacing:1 }}>
                🛃 Costos de aduana Chile
              </div>
              {/* Toggle auto/manual */}
              <div style={{ display:'flex', borderRadius:8, border:`1px solid ${tc.borderInput}`, overflow:'hidden' }}>
                {[['auto','Auto 🤖'],['manual','Manual ✏️']].map(([mode,label]) => (
                  <button key={mode} onClick={() => set('aduanaAuto', mode==='auto')} style={{
                    padding:'5px 12px', border:'none', fontSize:11, fontWeight:600, cursor:'pointer',
                    background: (form.aduanaAuto ? mode==='auto' : mode==='manual') ? tc.accentBg : tc.bgInput,
                    color:      (form.aduanaAuto ? mode==='auto' : mode==='manual') ? tc.accentText : tc.textMuted }}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {form.aduanaAuto ? (
              <div>
                {/* Nota legal */}
                <div style={{ display:'flex', gap:8, marginBottom:12,
                  background: isDark ? 'rgba(245,158,11,0.06)':'rgba(254,243,199,0.5)',
                  border:`1px solid ${isDark ? 'rgba(245,158,11,0.15)':'#fcd34d'}`,
                  borderRadius:8, padding:'8px 12px' }}>
                  <Info size={12} color="#f59e0b" style={{ flexShrink:0, marginTop:1 }}/>
                  <div style={{ fontSize:11, color: isDark ? '#fbbf24':'#92400e', lineHeight:1.6 }}>
                    <strong>TLC Chile–China (vigente 2006):</strong> Ad Valorem <strong>0%</strong> para la mayoría de productos.
                    Si traes productos sin TLC, usa tasa MFN 6%. IVA importación <strong>19%</strong> siempre aplica.
                    Compras <strong>≤ USD 41 CIF</strong> por courier pueden estar exentas (solo personas naturales).
                  </div>
                </div>

                {/* Ad Valorem % */}
                <div style={{ display:'grid', gridTemplateColumns:'auto 1fr 1fr 1fr', gap:12, alignItems:'end', marginBottom:10 }}>
                  <div>
                    {lbl('Ad Valorem %')}
                    <input type="number" value={form.adValoremPct}
                      onChange={e => set('adValoremPct', e.target.value)}
                      style={{ ...inp(errors.adValoremPct).style, width:80, fontFamily:"'JetBrains Mono',monospace", textAlign:'center' }}
                      onFocus={inp(errors.adValoremPct).onFocus} onBlur={inp(errors.adValoremPct).onBlur}
                    />
                    {errMsg('adValoremPct')}
                  </div>
                  <div>
                    {lbl('CIF')}
                    <div style={{ padding:'9px 12px', borderRadius:8,
                      border:`1px solid ${tc.border}`, background: isDark ? '#0a1525':'#f1f5f9',
                      fontSize:13, color: tc.textMuted, fontFamily:"'JetBrains Mono',monospace" }}>
                      {formatCLP(aduana.cif)}
                    </div>
                  </div>
                  <div>
                    {lbl('Ad Valorem')}
                    <div style={{ padding:'9px 12px', borderRadius:8,
                      border:`1px solid ${tc.border}`, background: isDark ? '#0a1525':'#f1f5f9',
                      fontSize:13, color: tc.textMuted, fontFamily:"'JetBrains Mono',monospace" }}>
                      {formatCLP(aduana.adValorem)}
                    </div>
                  </div>
                  <div>
                    {lbl('IVA importación')}
                    <div style={{ padding:'9px 12px', borderRadius:8,
                      border:`1px solid ${tc.border}`, background: isDark ? '#0a1525':'#f1f5f9',
                      fontSize:13, color: tc.textMuted, fontFamily:"'JetBrains Mono',monospace" }}>
                      {formatCLP(aduana.ivaImp)}
                    </div>
                  </div>
                </div>

                <div style={{ display:'flex', justifyContent:'flex-end', alignItems:'center', gap:10 }}>
                  <span style={{ fontSize:12, color: tc.textFaint }}>Total aduana calculado:</span>
                  <span style={{ fontSize:17, fontWeight:800, color: tc.textPrimary,
                    fontFamily:"'JetBrains Mono',monospace" }}>
                    {formatCLP(aduana.total)}
                  </span>
                </div>
              </div>
            ) : (
              <div>
                {lbl('Monto total de aduana pagado (CLP)')}
                <input type="number" value={form.aduanaManual}
                  onChange={e => set('aduanaManual', e.target.value)}
                  placeholder="Ingresa el monto exacto que cobraron en aduana"
                  style={{ ...inp(false).style, fontFamily:"'JetBrains Mono',monospace" }}
                  onFocus={inp(false).onFocus} onBlur={inp(false).onBlur}
                />
                <div style={{ fontSize:11, color: tc.textFaint, marginTop:4 }}>
                  Puedes ingresar el monto exacto de la factura de la aduana o agente despachador.
                </div>
              </div>
            )}
          </div>

          {/* ── DIN (Declaración de Ingreso) ── */}
          <div style={{ background: isDark ? 'rgba(99,102,241,0.05)':'rgba(238,242,255,0.6)',
            border:`1px solid ${isDark ? 'rgba(99,102,241,0.15)':'#c7d2fe'}`,
            borderRadius:12, padding:'14px 16px', marginBottom:14 }}>
            <div style={{ fontSize:11, fontWeight:700, color: isDark ? '#818cf8':'#4f46e5',
              textTransform:'uppercase', letterSpacing:1, marginBottom:12 }}>
              📋 DIN — Declaración de Ingreso
            </div>

            {/* Checkbox sin DIN */}
            <label style={{ display:'flex', alignItems:'center', gap:8, marginBottom:12, cursor:'pointer' }}>
              <input type="checkbox" checked={form.sinDIN}
                onChange={e => set('sinDIN', e.target.checked)}
                style={{ width:16, height:16, accentColor:'#f59e0b', cursor:'pointer' }} />
              <span style={{ fontSize:12, color: tc.textMuted, fontWeight:600 }}>
                Sin DIN (importación sin declaración de ingreso)
              </span>
            </label>

            {/* Warning sin DIN */}
            {form.sinDIN && (
              <div style={{ display:'flex', gap:8, marginBottom:12,
                background: isDark ? 'rgba(245,158,11,0.08)':'rgba(254,243,199,0.6)',
                border:`1px solid ${isDark ? 'rgba(245,158,11,0.2)':'#fcd34d'}`,
                borderRadius:8, padding:'8px 12px' }}>
                <AlertCircle size={13} color="#f59e0b" style={{ flexShrink:0, marginTop:1 }}/>
                <div style={{ fontSize:11.5, color: isDark ? '#fbbf24':'#92400e', lineHeight:1.5, fontWeight:600 }}>
                  Sin DIN: el IVA de esta importación NO es crédito fiscal recuperable
                </div>
              </div>
            )}

            {/* Green indicator con DIN */}
            {!form.sinDIN && form.numeroDIN.trim() && (
              <div style={{ display:'flex', gap:8, marginBottom:12,
                background: isDark ? 'rgba(16,185,129,0.08)':'rgba(209,250,229,0.5)',
                border:`1px solid ${isDark ? 'rgba(16,185,129,0.2)':'#6ee7b7'}`,
                borderRadius:8, padding:'8px 12px' }}>
                <CheckCircle2 size={13} color="#10b981" style={{ flexShrink:0, marginTop:1 }}/>
                <div style={{ fontSize:11.5, color: isDark ? '#34d399':'#065f46', lineHeight:1.5, fontWeight:600 }}>
                  Con DIN: IVA es crédito fiscal
                </div>
              </div>
            )}

            {!form.sinDIN && (
              <>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:12 }}>
                  <div>
                    {lbl('Número DIN')}
                    <input value={form.numeroDIN} onChange={e => set('numeroDIN', e.target.value)}
                      placeholder="11 dígitos"
                      {...inp(false)}
                    />
                  </div>
                  <div>
                    {lbl('Fecha de internación')}
                    <input type="date" value={form.fechaInternacion}
                      onChange={e => set('fechaInternacion', e.target.value)}
                      style={{ ...inp(false).style, fontFamily:"'JetBrains Mono',monospace" }}
                      onFocus={inp(false).onFocus} onBlur={inp(false).onBlur}
                    />
                  </div>
                </div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                  <div>
                    {lbl('Agente de aduana')}
                    <input value={form.agenteAduana} onChange={e => set('agenteAduana', e.target.value)}
                      placeholder="Nombre del agente"
                      {...inp(false)}
                    />
                  </div>
                  <div>
                    {lbl('Código arancelario')}
                    <input value={form.codigoArancelario} onChange={e => set('codigoArancelario', e.target.value)}
                      placeholder="Código HS 8 dígitos"
                      {...inp(false)}
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Resumen de costos */}
          {unidades > 0 && productoCLP > 0 && (
            <div style={{ background: isDark ? 'rgba(16,185,129,0.05)':'rgba(209,250,229,0.4)',
              border:`1px solid ${isDark ? 'rgba(16,185,129,0.15)':'#6ee7b7'}`,
              borderRadius:12, padding:'14px 16px', marginBottom:14 }}>
              <div style={{ fontSize:11, fontWeight:700, color:'#10b981',
                textTransform:'uppercase', letterSpacing:1, marginBottom:12 }}>
                📊 Resumen de la importación
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:10, marginBottom:12 }}>
                {[
                  ['Producto (total)',formatCLP(productoCLP)],
                  ['Flete',          formatCLP(fleteCLP)],
                  ['Seguro',         formatCLP(seguroCLP)],
                  ['Aduana',         formatCLP(aduanaCLP)],
                  ['Otros costos',   formatCLP(otrosCLP)],
                  ['TOTAL',          formatCLP(totalCLP), true],
                ].map(([k,v,bold]) => (
                  <div key={k} style={{ display:'flex', justifyContent:'space-between',
                    padding:'5px 0', borderBottom:`1px solid ${isDark ? 'rgba(16,185,129,0.1)':'rgba(16,185,129,0.15)'}` }}>
                    <span style={{ fontSize:11.5, color: bold ? tc.textPrimary : tc.textFaint, fontWeight: bold?700:400 }}>{k}</span>
                    <span style={{ fontSize:11.5, fontWeight: bold?800:600,
                      color: bold ? '#34d399' : tc.textSecond,
                      fontFamily:"'JetBrains Mono',monospace" }}>{v}</span>
                  </div>
                ))}
              </div>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
                background: isDark ? 'rgba(16,185,129,0.08)':'rgba(209,250,229,0.6)',
                borderRadius:8, padding:'10px 14px' }}>
                <div>
                  <div style={{ fontSize:10, color:'#10b981', marginBottom:2 }}>COSTO UNITARIO DE INTERNACIÓN</div>
                  <div style={{ fontSize:11, color: tc.textFaint }}>{unidades} unidades</div>
                </div>
                <div style={{ fontSize:22, fontWeight:800, color:'#34d399',
                  fontFamily:"'JetBrains Mono',monospace" }}>
                  {formatCLP(costoUnitario)}
                </div>
              </div>
              {prodSeleccionado?.precioVenta && (
                <div style={{ marginTop:8, display:'flex', justifyContent:'flex-end', gap:16, fontSize:11 }}>
                  <span style={{ color: tc.textFaint }}>
                    Precio venta: <strong style={{ fontFamily:"'JetBrains Mono',monospace", color: tc.textSecond }}>
                      {formatCLP(prodSeleccionado.precioVenta)}
                    </strong>
                  </span>
                  <span style={{ color: tc.textFaint }}>
                    Margen estimado: <strong style={{ fontFamily:"'JetBrains Mono',monospace",
                      color: costoUnitario < prodSeleccionado.precioVenta ? '#34d399':'#f87171' }}>
                      {costoUnitario > 0 && prodSeleccionado.precioVenta > 0
                        ? `${((prodSeleccionado.precioVenta - costoUnitario) / prodSeleccionado.precioVenta * 100).toFixed(1)}%`
                        : '—'}
                    </strong>
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Estado + Notas */}
          <div style={{ display:'grid', gridTemplateColumns:'auto 1fr', gap:14, marginBottom:20 }}>
            <div>
              {lbl('Estado del pedido')}
              <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                {ESTADOS.map(e => (
                  <button key={e.id} onClick={() => set('estado', e.id)} style={{
                    display:'flex', alignItems:'center', gap:8, padding:'7px 14px',
                    borderRadius:8, border:`1px solid`,
                    borderColor: form.estado===e.id ? e.color : tc.borderInput,
                    background: form.estado===e.id ? `${e.color}15` : tc.bgInput,
                    color: form.estado===e.id ? e.color : tc.textMuted,
                    fontSize:12, fontWeight:600, cursor:'pointer', transition:'all .15s' }}>
                    <e.icon size={13}/>
                    {e.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              {lbl('Notas del pedido')}
              <textarea value={form.notas} onChange={e => set('notas', e.target.value)}
                placeholder="Número de pedido, tracking, observaciones especiales..."
                rows={6}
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
              <Save size={14}/>{isEdit ? 'Guardar cambios':'Registrar importación'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────
export default function Importaciones({ data, currentYear, onDataChange, t, isDark, usdRate }) {
  const tc = t || DARK
  const importaciones = data.importaciones || []
  const productos     = data.productos     || []

  const [busqueda, setBusqueda]         = useState('')
  const [filtroEstado, setFiltroEstado] = useState('todos')
  const [filtroMes, setFiltroMes]       = useState(new Date().getMonth() + 1) // mes actual por defecto
  const [showMesFiltro, setShowMesFiltro] = useState(false)
  const [modalNuevo, setModalNuevo]     = useState(false)
  const [editando, setEditando]         = useState(null)
  const [detalle, setDetalle]           = useState(null)
  const [eliminando, setEliminando]     = useState(null)
  const [showEstFilter, setShowEstFilter] = useState(false)

  const importFiltradas = useMemo(() => {
    let arr = [...importaciones]
    if (filtroMes !== 0) arr = arr.filter(i => new Date(i.fecha + 'T12:00:00').getMonth() + 1 === filtroMes)
    if (busqueda.trim()) {
      const b = busqueda.toLowerCase()
      arr = arr.filter(i =>
        i.proveedor.toLowerCase().includes(b) ||
        (i.plataforma||'').toLowerCase().includes(b) ||
        (productos.find(p => p.id===i.productoId)?.nombre||'').toLowerCase().includes(b)
      )
    }
    if (filtroEstado !== 'todos') arr = arr.filter(i => i.estado === filtroEstado)
    return arr.sort((a,b) => new Date(b.fecha) - new Date(a.fecha))
  }, [importaciones, busqueda, filtroEstado, filtroMes, productos])

  const kpis = useMemo(() => ({
    total:         importaciones.length,
    enTransito:    importaciones.filter(i => ['ordenado','en_transito','en_aduana'].includes(i.estado)).length,
    recibidas:     importaciones.filter(i => i.estado==='recibido').length,
    invertidoTotal:importaciones.filter(i => i.estado==='recibido').reduce((a,i) => a+(i.totalCLP||0), 0),
  }), [importaciones])

  const saveData = (nuevoData) => onDataChange(nuevoData)

  const handleSave = (imp) => {
    const wasRecibido = editando?.estado === 'recibido'
    const isRecibido  = imp.estado === 'recibido'
    const prod = productos.find(p => p.id === imp.productoId)
    let nuevosProductos = [...productos]

    if (prod) {
      // Si acaba de pasar a "recibido": sumar stock y actualizar último costo
      if (isRecibido && !wasRecibido) {
        nuevosProductos = nuevosProductos.map(p => {
          if (p.id !== imp.productoId) return p
          const stockAnterior = p.stock || 0
          const nuevoStock = stockAnterior + (imp.unidades||0)
          // CPP (Costo Promedio Ponderado) — Art. 30 LIR
          const cppAnterior = p.costoCPP || p.ultimoCostoTotal || 0
          const nuevoCPP = calcCPP(stockAnterior, cppAnterior, imp.unidades || 0, imp.costoUnitario || 0)
          const mov = {
            tipo:'entrada', cantidad: imp.unidades, motivo:`Importación: ${imp.proveedor}`,
            fecha: imp.fecha, stockAnterior, stockNuevo: nuevoStock,
            cppAnterior, cppNuevo: nuevoCPP,
          }
          return {
            ...p, stock: nuevoStock,
            costoCPP: nuevoCPP,
            ultimoCostoTotal: imp.costoUnitario,  // mantener por compatibilidad
            alerta: nuevoStock <= (p.stockMinimo||5),
            historial: [...(p.historial||[]), mov],
          }
        })
      }
      // Si se editó una importación ya recibida (cambió costo/cantidad): recalcular CPP
      if (isRecibido && wasRecibido && (editando.unidades !== imp.unidades || editando.costoUnitario !== imp.costoUnitario)) {
        nuevosProductos = nuevosProductos.map(p => {
          if (p.id !== imp.productoId) return p
          // Revertir la entrada anterior y aplicar la nueva
          const stockSinEsta = Math.max(0, (p.stock || 0) - (editando.unidades || 0))
          const nuevoStock = stockSinEsta + (imp.unidades || 0)
          const cppAnterior = p.costoCPP || p.ultimoCostoTotal || 0
          const nuevoCPP = calcCPP(stockSinEsta, cppAnterior, imp.unidades || 0, imp.costoUnitario || 0)
          return {
            ...p, stock: nuevoStock,
            costoCPP: nuevoCPP,
            ultimoCostoTotal: imp.costoUnitario,
            alerta: nuevoStock <= (p.stockMinimo || 5),
          }
        })
      }
      // Si se revirtió desde "recibido" (solo edición): descontar stock
      if (!isRecibido && wasRecibido) {
        nuevosProductos = nuevosProductos.map(p => {
          if (p.id !== imp.productoId) return p
          const nuevoStock = Math.max(0, (p.stock||0) - (editando.unidades||0))
          return { ...p, stock: nuevoStock, alerta: nuevoStock <= (p.stockMinimo||5) }
        })
      }
    }

    let nuevasImport
    if (editando) {
      nuevasImport = importaciones.map(i => i.id === imp.id ? imp : i)
    } else {
      const nuevoId = Math.max(0, ...importaciones.map(i => i.id||0)) + 1
      nuevasImport = [...importaciones, { ...imp, id: nuevoId }]
    }

    // Registrar tipo de cambio histórico
    saveRateFromImport(imp)

    saveData({ ...data, importaciones: nuevasImport, productos: nuevosProductos })
    setModalNuevo(false); setEditando(null)
  }

  const handleDelete = (imp) => {
    // Si estaba recibida, revertir stock
    let nuevosProductos = [...productos]
    if (imp.estado === 'recibido') {
      nuevosProductos = nuevosProductos.map(p => {
        if (p.id !== imp.productoId) return p
        const nuevoStock = Math.max(0, (p.stock||0) - (imp.unidades||0))
        return { ...p, stock: nuevoStock, alerta: nuevoStock <= (p.stockMinimo||5) }
      })
    }
    saveData({ ...data,
      importaciones: importaciones.filter(i => i.id !== imp.id),
      productos: nuevosProductos,
    })
    setEliminando(null)
    if (detalle?.id === imp.id) setDetalle(null)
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
            Gestión de Importaciones
          </h1>
          <p style={{ fontSize:12.5, color: tc.textFaint }}>
            {currentYear} · {importaciones.length} pedido(s) · Aduana calculada automáticamente
          </p>
        </div>
        <button onClick={() => setModalNuevo(true)} style={{
          display:'flex', alignItems:'center', gap:8, padding:'10px 18px', borderRadius:10,
          background:'linear-gradient(135deg,#1d4ed8,#0891b2)', border:'none',
          color:'white', fontSize:13, fontWeight:700, cursor:'pointer',
          boxShadow:'0 4px 20px rgba(29,78,216,0.3)', transition:'all .15s' }}
          onMouseEnter={e => { e.currentTarget.style.transform='translateY(-1px)'; e.currentTarget.style.boxShadow='0 6px 24px rgba(29,78,216,0.4)' }}
          onMouseLeave={e => { e.currentTarget.style.transform='translateY(0)';   e.currentTarget.style.boxShadow='0 4px 20px rgba(29,78,216,0.3)' }}>
          <Plus size={15}/> Nueva Importación
        </button>
      </div>

      {/* KPI Cards */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:13, marginBottom:16 }}>
        {[
          { label:'Total Pedidos',    val: kpis.total,          icon: Ship,         c:'#3b82f6' },
          { label:'En Curso',         val: kpis.enTransito,     icon: Truck,        c:'#f59e0b' },
          { label:'Recibidas',        val: kpis.recibidas,      icon: CheckCircle2, c:'#10b981' },
          { label:'Total Invertido',  val: formatCLP(kpis.invertidoTotal), icon: Calculator, c:'#6366f1', mono:true },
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
              <div style={{ fontSize:22, fontWeight:800, color: tc.textPrimary,
                fontFamily: k.mono ? "'JetBrains Mono',monospace":'inherit', marginBottom:4 }}>
                {k.val}
              </div>
            </div>
          )
        })}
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
              placeholder="Buscar proveedor o producto..."
              style={{ width:'100%', padding:'8px 12px 8px 32px', borderRadius:8,
                border:`1px solid ${tc.borderInput}`, background: isDark ? '#060c1a':'#f8fafc',
                color: tc.textPrimary, fontSize:12.5, outline:'none',
                fontFamily:"'Plus Jakarta Sans',sans-serif" }}
              onFocus={e => e.target.style.borderColor='#3b82f6'}
              onBlur={e  => e.target.style.borderColor= tc.borderInput}
            />
          </div>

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

          <div style={{ position:'relative' }}>
            <button onClick={() => setShowEstFilter(!showEstFilter)} style={{
              display:'flex', alignItems:'center', gap:6, padding:'8px 13px', borderRadius:8,
              border:`1px solid ${filtroEstado!=='todos' ? '#3b82f6':tc.borderInput}`,
              background: filtroEstado!=='todos' ? tc.accentBg:(isDark ? '#060c1a':'#f8fafc'),
              color: filtroEstado!=='todos' ? tc.accentText:tc.textMuted, fontSize:12, cursor:'pointer' }}>
              <Ship size={12}/>
              {filtroEstado==='todos' ? 'Estado' : ESTADOS.find(e=>e.id===filtroEstado)?.label}
              <ChevronDown size={11}/>
            </button>
            {showEstFilter && (
              <div style={{ position:'absolute', top:38, left:0, background: tc.bgPanel,
                border:`1px solid ${tc.border}`, borderRadius:10, zIndex:50,
                width:160, boxShadow:'0 12px 30px rgba(0,0,0,0.3)' }}>
                {[{id:'todos',label:'Todos'}, ...ESTADOS].map(e => (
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

          <div style={{ marginLeft:'auto', fontSize:11.5, color: tc.textFaint }}>
            {importFiltradas.length} resultado(s)
          </div>
        </div>

        {/* Lista importaciones */}
        {importFiltradas.length === 0 ? (
          <div style={{ padding:48, textAlign:'center' }}>
            <Ship size={36} color={isDark ? '#162135':'#e2e8f0'} style={{ marginBottom:12 }}/>
            <div style={{ fontSize:14, color: tc.textFaint, fontWeight:600, marginBottom:6 }}>
              {importaciones.length===0 ? 'No hay importaciones registradas':'Sin resultados para ese filtro'}
            </div>
            <div style={{ fontSize:12, color: tc.textGhost }}>
              {importaciones.length===0
                ? 'Haz clic en "Nueva Importación" para comenzar'
                : 'Prueba cambiando los filtros'}
            </div>
          </div>
        ) : (
          <div>
            {importFiltradas.map((imp, idx) => {
              const prod    = productos.find(p => p.id === imp.productoId)
              const estado  = ESTADOS.find(e => e.id === imp.estado) || ESTADOS[0]
              return (
                <div key={imp.id}
                  style={{ padding:'16px 18px',
                    borderBottom: idx < importFiltradas.length-1 ? `1px solid ${isDark ? '#0a1525':'#f1f5f9'}`:'none',
                    transition:'background .12s' }}
                  onMouseEnter={e => e.currentTarget.style.background = tc.bgRow}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                  <div style={{ display:'flex', alignItems:'flex-start', gap:14 }}>
                    {/* Ícono estado */}
                    <div style={{ width:40, height:40, borderRadius:11,
                      background:`${estado.color}15`, border:`1px solid ${estado.color}25`,
                      display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                      <estado.icon size={18} color={estado.color}/>
                    </div>

                    {/* Info principal */}
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4 }}>
                        <div style={{ fontSize:14, fontWeight:700, color: tc.textPrimary,
                          overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                          {imp.proveedor}
                        </div>
                        {estadoBadge(imp.estado)}
                        <span style={{ fontSize:11, color: tc.textGhost,
                          background: isDark ? '#060c1a':'#f1f5f9',
                          padding:'2px 8px', borderRadius:5, flexShrink:0 }}>
                          {imp.plataforma}
                        </span>
                      </div>
                      <div style={{ display:'flex', gap:14, flexWrap:'wrap' }}>
                        {prod && (
                          <span style={{ fontSize:11.5, color: tc.textMuted, display:'flex', alignItems:'center', gap:5 }}>
                            <Package size={11}/>
                            <span style={{ fontFamily:"'JetBrains Mono',monospace", fontSize:10, color: tc.accentText,
                              background: tc.accentBg, padding:'1px 5px', borderRadius:3 }}>{prod.sku}</span>
                            {prod.nombre}
                          </span>
                        )}
                        <span style={{ fontSize:11.5, color: tc.textFaint }}>📅 {imp.fecha}</span>
                        <span style={{ fontSize:11.5, color: tc.textFaint }}>{imp.unidades} unidades</span>
                        {imp.sinDIN ? (
                          <span style={{ fontSize:10, fontWeight:600, color:'#f59e0b',
                            background:'rgba(245,158,11,0.1)', border:'1px solid rgba(245,158,11,0.25)',
                            padding:'2px 7px', borderRadius:5 }}>Sin DIN</span>
                        ) : imp.numeroDIN ? (
                          <span style={{ fontSize:10, fontWeight:600, color:'#10b981',
                            background:'rgba(16,185,129,0.1)', border:'1px solid rgba(16,185,129,0.25)',
                            padding:'2px 7px', borderRadius:5 }}>DIN: {imp.numeroDIN}</span>
                        ) : null}
                        <span style={{ fontSize:11.5, color: tc.textFaint }}>
                          {imp.moneda==='USD' ? `USD ${imp.precioUnitario} c/u`:`${formatCLP(imp.precioUnitario)} c/u`}
                        </span>
                      </div>
                    </div>

                    {/* Costos */}
                    <div style={{ textAlign:'right', flexShrink:0 }}>
                      <div style={{ fontSize:9.5, color: tc.textFaint, marginBottom:2 }}>TOTAL IMPORTACIÓN</div>
                      <div style={{ fontSize:18, fontWeight:800, color: tc.textPrimary,
                        fontFamily:"'JetBrains Mono',monospace" }}>
                        {formatCLP(imp.totalCLP || 0)}
                      </div>
                      {imp.costoUnitario && (
                        <div style={{ fontSize:11, color: tc.textFaint, marginTop:2 }}>
                          {formatCLP(imp.costoUnitario)}<span style={{ color: tc.textGhost }}> / unidad</span>
                        </div>
                      )}
                    </div>

                    {/* Acciones */}
                    <div style={{ display:'flex', gap:6, flexShrink:0 }}>
                      {[
                        { fn:()=>setDetalle(imp),   icon:Eye,   c:'#3b82f6', title:'Ver detalle' },
                        { fn:()=>setEditando(imp),  icon:Edit2, c:'#f59e0b', title:'Editar' },
                        { fn:()=>setEliminando(imp),icon:Trash2,c:'#ef4444', title:'Eliminar' },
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
      </div>

      {/* Panel detalle lateral */}
      {detalle && (
        <div style={{ position:'fixed', inset:0, zIndex:200 }} onClick={() => setDetalle(null)}>
          <div onClick={e => e.stopPropagation()} style={{
            position:'absolute', right:0, top:0, bottom:0, width:400,
            background: tc.bgPanel, borderLeft:`1px solid ${tc.border}`,
            overflowY:'auto', boxShadow:'-20px 0 60px rgba(0,0,0,0.3)' }}>
            <div style={{ padding:'20px 22px', borderBottom:`1px solid ${tc.border}`,
              display:'flex', justifyContent:'space-between', alignItems:'center',
              position:'sticky', top:0, background: tc.bgPanel }}>
              <div style={{ fontSize:15, fontWeight:800, color: tc.textPrimary }}>Detalle de importación</div>
              <button onClick={() => setDetalle(null)}
                style={{ background:'transparent', border:'none', cursor:'pointer', color: tc.textFaint }}>
                <X size={15}/>
              </button>
            </div>
            <div style={{ padding:'20px 22px' }}>
              {(() => {
                const prod = productos.find(p => p.id === detalle.productoId)
                const estado = ESTADOS.find(e => e.id === detalle.estado) || ESTADOS[0]
                return (
                  <>
                    <div style={{ display:'flex', gap:12, alignItems:'flex-start', marginBottom:18 }}>
                      <div style={{ width:48, height:48, borderRadius:13,
                        background:`${estado.color}15`, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                        <estado.icon size={22} color={estado.color}/>
                      </div>
                      <div>
                        <div style={{ fontSize:15, fontWeight:800, color: tc.textPrimary, marginBottom:4 }}>{detalle.proveedor}</div>
                        {estadoBadge(detalle.estado)}
                      </div>
                    </div>

                    {prod && (
                      <div style={{ background: tc.accentBg, border:`1px solid ${tc.accentBorder}30`,
                        borderRadius:9, padding:'9px 12px', marginBottom:16,
                        display:'flex', alignItems:'center', gap:10 }}>
                        <Package size={14} color={tc.accentText}/>
                        <div>
                          <div style={{ fontSize:12, fontWeight:600, color: tc.textPrimary }}>{prod.nombre}</div>
                          <div style={{ fontSize:10, color: tc.textFaint, fontFamily:"'JetBrains Mono',monospace" }}>{prod.sku}</div>
                        </div>
                      </div>
                    )}

                    {/* Desglose costos */}
                    <div style={{ background: isDark ? '#060c1a':'#f8fafc',
                      border:`1px solid ${tc.border}`, borderRadius:10, padding:'12px 14px', marginBottom:14 }}>
                      <div style={{ fontSize:10, fontWeight:700, color: tc.textGhost,
                        textTransform:'uppercase', letterSpacing:1, marginBottom:10 }}>Desglose de costos</div>
                      {[
                        ['Producto (total)', formatCLP(detalle.productoCLP||0)],
                        ['Flete',           formatCLP(detalle.fleteCLP||0)],
                        ['Seguro',          formatCLP(detalle.seguroCLP||0)],
                        ['Aduana',          formatCLP(detalle.aduanaCLP||0)],
                        ['Otros',           formatCLP(detalle.otrosCLP||0)],
                      ].map(([k,v]) => (
                        <div key={k} style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
                          <span style={{ fontSize:12, color: tc.textFaint }}>{k}</span>
                          <span style={{ fontSize:12, fontWeight:600, color: tc.textSecond, fontFamily:"'JetBrains Mono',monospace" }}>{v}</span>
                        </div>
                      ))}
                      <div style={{ borderTop:`1px solid ${tc.border}`, marginTop:6, paddingTop:8,
                        display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                        <span style={{ fontSize:13, fontWeight:800, color: tc.textPrimary }}>TOTAL</span>
                        <span style={{ fontSize:16, fontWeight:800, color:'#34d399', fontFamily:"'JetBrains Mono',monospace" }}>
                          {formatCLP(detalle.totalCLP||0)}
                        </span>
                      </div>
                    </div>

                    {[
                      ['Plataforma',  detalle.plataforma],
                      ['Fecha',       detalle.fecha],
                      ['Unidades',    `${detalle.unidades} un.`],
                      ['Moneda compra', detalle.moneda],
                      ['Tipo de cambio', detalle.tipoCambio ? `$${detalle.tipoCambio.toLocaleString('de-DE')}`:'—'],
                      ['Precio unitario', detalle.moneda==='USD' ? `USD ${detalle.precioUnitario}`:`${formatCLP(detalle.precioUnitario)}`],
                      ['Costo internación/u', formatCLP(detalle.costoUnitario||0)],
                      ['Ad Valorem aplicado', `${detalle.adValoremPct ?? 0}%`],
                    ].map(([k,v]) => (
                      <div key={k} style={{ display:'flex', justifyContent:'space-between',
                        padding:'8px 0', borderBottom:`1px solid ${tc.borderFaint}` }}>
                        <span style={{ fontSize:12, color: tc.textFaint }}>{k}</span>
                        <span style={{ fontSize:12.5, fontWeight:600, color: tc.textSecond }}>{v}</span>
                      </div>
                    ))}

                    {/* DIN Info */}
                    <div style={{ background: isDark ? 'rgba(99,102,241,0.05)':'rgba(238,242,255,0.5)',
                      border:`1px solid ${isDark ? 'rgba(99,102,241,0.15)':'#c7d2fe'}`,
                      borderRadius:9, padding:'10px 12px', marginTop:14 }}>
                      <div style={{ fontSize:9.5, fontWeight:700, color: isDark ? '#818cf8':'#4f46e5',
                        textTransform:'uppercase', letterSpacing:1, marginBottom:8 }}>DIN — Declaración de Ingreso</div>
                      {detalle.sinDIN ? (
                        <div style={{ display:'flex', gap:6, alignItems:'center',
                          background: isDark ? 'rgba(245,158,11,0.08)':'rgba(254,243,199,0.5)',
                          border:`1px solid ${isDark ? 'rgba(245,158,11,0.2)':'#fcd34d'}`,
                          borderRadius:6, padding:'6px 10px' }}>
                          <AlertCircle size={11} color="#f59e0b"/>
                          <span style={{ fontSize:11, color: isDark ? '#fbbf24':'#92400e', fontWeight:600 }}>
                            Sin DIN: IVA NO es crédito fiscal recuperable
                          </span>
                        </div>
                      ) : detalle.numeroDIN ? (
                        <>
                          <div style={{ display:'flex', gap:6, alignItems:'center', marginBottom:8,
                            background: isDark ? 'rgba(16,185,129,0.08)':'rgba(209,250,229,0.5)',
                            border:`1px solid ${isDark ? 'rgba(16,185,129,0.2)':'#6ee7b7'}`,
                            borderRadius:6, padding:'6px 10px' }}>
                            <CheckCircle2 size={11} color="#10b981"/>
                            <span style={{ fontSize:11, color: isDark ? '#34d399':'#065f46', fontWeight:600 }}>
                              Con DIN: IVA es crédito fiscal
                            </span>
                          </div>
                          {[
                            ['N° DIN', detalle.numeroDIN],
                            ['Fecha internación', detalle.fechaInternacion || '—'],
                            ['Agente de aduana', detalle.agenteAduana || '—'],
                            ['Código arancelario', detalle.codigoArancelario || '—'],
                          ].map(([k,v]) => (
                            <div key={k} style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
                              <span style={{ fontSize:11, color: tc.textFaint }}>{k}</span>
                              <span style={{ fontSize:11, fontWeight:600, color: tc.textSecond }}>{v}</span>
                            </div>
                          ))}
                        </>
                      ) : (
                        <div style={{ fontSize:11, color: tc.textGhost }}>Sin información DIN registrada</div>
                      )}
                    </div>

                    {detalle.notas && (
                      <div style={{ marginTop:14, background: isDark ? '#060c1a':'#f8fafc',
                        borderRadius:8, padding:'10px 12px', border:`1px solid ${tc.border}` }}>
                        <div style={{ fontSize:9.5, fontWeight:700, color: tc.textGhost,
                          textTransform:'uppercase', letterSpacing:1, marginBottom:5 }}>Notas</div>
                        <div style={{ fontSize:12, color: tc.textFaint, lineHeight:1.6 }}>{detalle.notas}</div>
                      </div>
                    )}

                    <div style={{ marginTop:18, display:'flex', gap:9 }}>
                      <button onClick={() => { setEditando(detalle); setDetalle(null) }} style={{
                        flex:1, padding:'9px', borderRadius:9,
                        background:'rgba(245,158,11,0.1)', border:'1px solid rgba(245,158,11,0.2)',
                        color:'#f59e0b', fontSize:12, fontWeight:600, cursor:'pointer' }}>
                        Editar
                      </button>
                      <button onClick={() => { setEliminando(detalle); setDetalle(null) }} style={{
                        flex:1, padding:'9px', borderRadius:9,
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
        <ImportacionModal
          importacion={editando}
          onSave={handleSave}
          onClose={() => { setModalNuevo(false); setEditando(null) }}
          productos={productos}
          t={tc} isDark={isDark} usdRate={usdRate}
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
              <div style={{ fontSize:17, fontWeight:800, color: tc.textPrimary, marginBottom:8 }}>Eliminar importación</div>
              <div style={{ fontSize:13, color: tc.textMuted, lineHeight:1.6 }}>
                ¿Eliminar el pedido de <strong style={{ color: tc.textPrimary }}>{eliminando.proveedor}</strong>?
                {eliminando.estado==='recibido' && (
                  <><br/><span style={{ color:'#f87171', fontSize:12 }}>
                    ⚠️ Se revertirá el stock agregado al inventario.
                  </span></>
                )}
              </div>
            </div>
            <div style={{ display:'flex', gap:9 }}>
              <button onClick={() => setEliminando(null)} style={{ flex:1, padding:'10px', borderRadius:9,
                background:'transparent', border:`1px solid ${tc.border}`,
                color: tc.textMuted, fontSize:13, fontWeight:600, cursor:'pointer' }}>
                Cancelar
              </button>
              <button onClick={() => handleDelete(eliminando)} style={{ flex:1, padding:'10px', borderRadius:9,
                background:'rgba(239,68,68,0.15)', border:'1px solid rgba(239,68,68,0.3)',
                color:'#f87171', fontSize:13, fontWeight:700, cursor:'pointer' }}>
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {showEstFilter && <div onClick={() => setShowEstFilter(false)} style={{ position:'fixed', inset:0, zIndex:40 }}/>}
      {showMesFiltro && <div onClick={() => setShowMesFiltro(false)} style={{ position:'fixed', inset:0, zIndex:40 }}/>}
    </div>
  )
}
