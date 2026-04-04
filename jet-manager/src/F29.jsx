import { useState, useMemo, useEffect } from 'react'
import {
  FileText, ChevronDown, ChevronUp, Lock, Unlock,
  CheckCircle2, AlertCircle, Info, RefreshCw, Eye,
  TrendingUp, TrendingDown, DollarSign, Clock, X, Shield,
} from 'lucide-react'
import { MESES, MESES_FULL, formatCLP, normalizarRegimen, tasaPPM, tasaRetencionHonorarios, labelRegimen } from './constants.js'
import { DARK } from './theme.js'
import { createJetPDF, addTableToPDF, addSIIGuide, downloadPDF, finalizeAllPages } from './utils/pdfExport.js'

// ─── AUDIT LEGAL ────────────────────────────────────────────────────
// IVA: 19% (Art. 14 DL 825)
// PPM — Circular N°53 SII + Ley 21.755 (tasas rebajadas AC 2025-2027)
// Retención honorarios: Ley 21.133 (ver tasaRetencionHonorarios en constants.js)
// Vencimiento F29: día 12 con pago papel / día 20 online facturador electrónico
// Acuse de recibo: 8 días corridos para usar crédito IVA en el período

// ─── Sección colapsable ───────────────────────────────────────────
function Seccion({ titulo, subtitulo, children, defaultOpen = true, t, isDark, badge }) {
  const tc = t || DARK
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden', marginBottom: 14 }}>
      <button onClick={() => setOpen(!open)} style={{
        width: '100%', padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>{titulo}</div>
            {subtitulo && <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>{subtitulo}</div>}
          </div>
          {badge}
        </div>
        {open ? <ChevronUp size={15} color={tc.textFaint} /> : <ChevronDown size={15} color={tc.textFaint} />}
      </button>
      {open && <div style={{ padding: '0 18px 18px' }}>{children}</div>}
    </div>
  )
}

// ─── Modal ver declaración bloqueada ────────────────────────────
function ModalVerDeclaracion({ decl, onClose, t, isDark }) {
  const tc = t || DARK
  const mesLabel = MESES_FULL[decl.mes - 1]
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300, backdropFilter: 'blur(6px)' }}>
      <div onClick={e => e.stopPropagation()} style={{ background: tc.bgPanel, border: `1px solid ${tc.border}`, borderRadius: 18, width: 420, padding: 26, boxShadow: '0 40px 80px rgba(0,0,0,0.6)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, color: tc.textPrimary }}>F29 — {mesLabel} {decl.año}</div>
            <div style={{ fontSize: 11, color: decl.pagada ? '#10b981' : '#f59e0b', marginTop: 2 }}>
              {decl.pagada ? '✅ Pagada y bloqueada' : '🔒 Bloqueada — pendiente de pago'}
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: tc.textFaint }}><X size={15} /></button>
        </div>
        {[
          ['Débito IVA (ventas)',      formatCLP(decl.debitoIVA)],
          ['Crédito IVA (compras)',    formatCLP(decl.creditoIVA)],
          ['Remanente anterior',       formatCLP(decl.remanteAnterior)],
          ['IVA a pagar',             formatCLP(Math.max(0, decl.ivaAPagar))],
          ['Remanente para sig. mes', formatCLP(Math.max(0, -(decl.ivaAPagar || 0)))],
          ['PPM',                      formatCLP(decl.ppm)],
          ['Total a pagar',            formatCLP(decl.totalAPagar)],
          ['Estado',                   decl.pagada ? '✅ Pagada' : '⏳ Pendiente de pago'],
          ['Bloqueado el',             decl.fechaBloqueado ? new Date(decl.fechaBloqueado).toLocaleDateString('es-CL') : '—'],
        ].map(([k, v]) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>
            <span style={{ fontSize: 12, color: tc.textFaint }}>{k}</span>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: tc.textSecond }}>{v}</span>
          </div>
        ))}
        {decl.notas && (
          <div style={{ marginTop: 12, background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 8, padding: '10px 12px', border: `1px solid ${tc.border}` }}>
            <div style={{ fontSize: 9.5, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 5 }}>Notas</div>
            <div style={{ fontSize: 12, color: tc.textFaint, lineHeight: 1.6 }}>{decl.notas}</div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── INPUT ESTABLE (fuera del componente — evita desmonte en cada render) ────
// IMPORTANTE: definir FUERA de F29 para que React lo trate como tipo estable.
// Si se define adentro, React crea un nuevo tipo en cada render → desmonta el
// input → pierde el foco al escribir un dígito.
function F29Input({ campo, label: lbl, placeholder, type = 'number', hint, value, onChange, disabled, tc, isDark }) {
  const bg = disabled ? (isDark ? '#060c1a' : '#f1f5f9') : tc.bgInput
  return (
    <div>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 5 }}>{lbl}</div>
      <input
        type={type}
        value={value ?? ''}
        placeholder={placeholder}
        disabled={disabled}
        onChange={e => onChange(campo, type === 'number' ? (parseFloat(e.target.value) || 0) : e.target.value)}
        style={{ width: '100%', padding: '8px 11px', borderRadius: 8, border: `1px solid ${tc.borderInput}`, background: bg, color: disabled ? tc.textFaint : tc.textPrimary, fontSize: 13, fontFamily: "'JetBrains Mono',monospace", outline: 'none', cursor: disabled ? 'not-allowed' : 'text' }}
        onFocus={e => { if (!disabled) e.target.style.borderColor = '#3b82f6' }}
        onBlur={e  => { e.target.style.borderColor = tc.borderInput }}
      />
      {hint && <div style={{ fontSize: 10, color: tc.textGhost, marginTop: 2 }}>{hint}</div>}
    </div>
  )
}

function F29ValCalc({ label: lbl, value, color, big, tc }) {
  return (
    <div style={{ padding: '9px 12px', borderRadius: 8, background: tc.bgInput, border: `1px solid ${tc.border}` }}>
      <div style={{ fontSize: 10, color: tc.textFaint, marginBottom: 3 }}>{lbl}</div>
      <div style={{ fontSize: big ? 18 : 14, fontWeight: 800, color: color || tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>
        {formatCLP(value)}
      </div>
    </div>
  )
}

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────
export default function F29({ data, currentYear, onDataChange, t, isDark }) {
  const tc = t || DARK
  const regime = normalizarRegimen(data.regime)

  const now = new Date()
  const [mesActual, setMesActual] = useState(now.getMonth() + 1)
  const [showMesDrop, setShowMesDrop] = useState(false)
  const [verDecl, setVerDecl] = useState(null)
  const [showChecklist, setShowChecklist] = useState(false)
  const [checkItems, setCheckItems] = useState({ ventasRegistradas: false, ivaImportaciones: false, remanenteCorrecto: false, ppmVerificado: false })
  const allChecked = Object.values(checkItems).every(Boolean)

  // Declaraciones guardadas
  const declaraciones = data.declaracionesF29 || []
  const declActual    = declaraciones.find(d => d.mes === mesActual && d.año === currentYear)

  // ── BLOQUEADO: el mes tiene declaración bloqueada ──────────────
  // Un mes bloqueado NO se sobreescribe con datos de ventas nuevas.
  // Para editar hay que desbloquear explícitamente.
  const bloqueado = !!(declActual?.bloqueado)

  // Datos calculados del mes desde ventas reales
  const dataMes = data.ventas?.[mesActual - 1] || {}

  // ── initForm: si bloqueado usa datos guardados; si no, usa datos reales ──
  const buildForm = (decl, dm, usarGuardado) => ({
    ventasAfectas:         usarGuardado && decl ? decl.ventasAfectas        : (dm.ingresos   || 0),
    debitoIVAVentas:       usarGuardado && decl ? decl.debitoIVAVentas      : (dm.ivaDebito  || 0),
    notasDebitoEmitidas:   usarGuardado && decl ? decl.notasDebitoEmitidas  : 0,
    notasCreditoEmitidas:  usarGuardado && decl ? decl.notasCreditoEmitidas : 0,
    comprasAfectas:        usarGuardado && decl ? decl.comprasAfectas        : (dm.egresos    || 0),
    creditoIVACompras:     usarGuardado && decl ? decl.creditoIVACompras     : (dm.ivaCredito || 0),
    notasDebitoRecibidas:  usarGuardado && decl ? decl.notasDebitoRecibidas  : 0,
    notasCreditoRecibidas: usarGuardado && decl ? decl.notasCreditoRecibidas : 0,
    ingresosBrutos:        usarGuardado && decl ? decl.ingresosBrutos        : (dm.ingresos   || 0),
    ppmManual:             usarGuardado && decl ? decl.ppmManual             : null,
    honorariosPagados:     usarGuardado && decl ? decl.honorariosPagados     :
      // Auto-suma honorarios del módulo para este mes si no está bloqueado
      (data.honorarios || []).filter(h => {
        const d = new Date(h.fecha + 'T12:00:00')
        return d.getMonth() + 1 === mesActual && d.getFullYear() === currentYear
      }).reduce((a, h) => a + (h.monto || 0), 0),
    retencion:             usarGuardado && decl ? decl.retencion             : 0,
    notas:                 decl?.notas ?? '',
    pagada:                decl?.pagada ?? false,
  })

  const [form, setForm] = useState(() => buildForm(declActual, dataMes, bloqueado))

  // ── Cuando cambia el mes: recargar form ─────────────────────────
  const cambiarMes = (m) => {
    setMesActual(m)
    setShowMesDrop(false)
    setShowChecklist(false)
    setCheckItems({ ventasRegistradas: false, ivaImportaciones: false, remanenteCorrecto: false, ppmVerificado: false })
    const d  = declaraciones.find(d => d.mes === m && d.año === currentYear)
    const dm = data.ventas?.[m - 1] || {}
    const est_bloqueado = !!(d?.bloqueado)
    setForm(buildForm(d, dm, est_bloqueado))
  }

  // ── Auto-actualizar form cuando cambian datos reales (solo si NO bloqueado) ──
  useEffect(() => {
    if (!bloqueado) {
      setForm(prev => ({
        ...prev,
        ventasAfectas:     dataMes.ingresos   || 0,
        debitoIVAVentas:   dataMes.ivaDebito  || 0,
        comprasAfectas:    dataMes.egresos    || 0,
        creditoIVACompras: dataMes.ivaCredito || 0,
        ingresosBrutos:    dataMes.ingresos   || 0,
      }))
    }
  }, [dataMes.ingresos, dataMes.ivaDebito, dataMes.egresos, dataMes.ivaCredito, bloqueado])

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  // ── Remanente del mes anterior ────────────────────────────────
  const remanteAnterior = useMemo(() => {
    if (mesActual === 1) {
      // Buscar diciembre del año anterior
      const datosAnoAnt = null // futuro: buscar en allData[currentYear-1]
      return 0
    }
    const dAnt = declaraciones.find(d => d.mes === mesActual - 1 && d.año === currentYear)
    return dAnt ? Math.max(0, -(dAnt.ivaAPagar || 0)) : 0
  }, [mesActual, declaraciones, currentYear])

  // ── Cálculos IVA ──────────────────────────────────────────────
  const calcs = useMemo(() => {
    const debitoTotal  = (form.debitoIVAVentas   || 0) + (form.notasDebitoEmitidas   || 0) - (form.notasCreditoEmitidas  || 0)
    const creditoTotal = (form.creditoIVACompras  || 0) + (form.notasCreditoRecibidas || 0) - (form.notasDebitoRecibidas  || 0) + remanteAnterior
    const ivaAPagar    = debitoTotal - creditoTotal
    const remanteNuevo = ivaAPagar < 0 ? Math.abs(ivaAPagar) : 0
    const ivaPagar     = ivaAPagar > 0 ? ivaAPagar : 0
    const ppmRate      = tasaPPM(regime, 0, currentYear)
    const ppmAuto      = Math.round((form.ingresosBrutos || 0) * ppmRate)
    const ppm          = form.ppmManual !== null ? (form.ppmManual || 0) : ppmAuto
    // Retención honorarios: tasa progresiva Ley 21.133 (14,5% 2025 → 17% 2028+)
    const retencionHon = Math.round((form.honorariosPagados || 0) * tasaRetencionHonorarios(currentYear))
    const totalAPagar  = ivaPagar + ppm + retencionHon - (form.retencion || 0)
    return { debitoTotal, creditoTotal, ivaAPagar, ivaPagar, remanteNuevo, ppmAuto, ppm, retencionHon, totalAPagar }
  }, [form, remanteAnterior, regime])

  // ── BLOQUEAR: congela el mes con los datos actuales ────────────
  const bloquearDeclaracion = () => {
    const nuevaDecl = {
      mes: mesActual, año: currentYear,
      ...form,
      remanteAnterior,
      debitoIVA:    calcs.debitoTotal,
      creditoIVA:   calcs.creditoTotal,
      ivaAPagar:    calcs.ivaAPagar,
      ppm:          calcs.ppm,
      retencionHon: calcs.retencionHon,
      totalAPagar:  calcs.totalAPagar,
      bloqueado:    true,
      fechaBloqueado: new Date().toISOString(),
    }
    const nuevasDecl = declActual
      ? declaraciones.map(d => d.mes === mesActual && d.año === currentYear ? nuevaDecl : d)
      : [...declaraciones, nuevaDecl]
    onDataChange({ ...data, declaracionesF29: nuevasDecl })
  }

  // ── DESBLOQUEAR: quita el bloqueo y recarga datos frescos ──────
  const desbloquearDeclaracion = () => {
    const nuevasDecl = declaraciones.map(d =>
      d.mes === mesActual && d.año === currentYear
        ? { ...d, bloqueado: false, fechaBloqueado: null }
        : d
    )
    onDataChange({ ...data, declaracionesF29: nuevasDecl })
    // El useEffect se encargará de actualizar el form con datos reales
    setForm(prev => ({
      ...prev,
      ventasAfectas:     dataMes.ingresos   || 0,
      debitoIVAVentas:   dataMes.ivaDebito  || 0,
      comprasAfectas:    dataMes.egresos    || 0,
      creditoIVACompras: dataMes.ivaCredito || 0,
      ingresosBrutos:    dataMes.ingresos   || 0,
    }))
  }

  // ── Marcar como pagada (solo si está bloqueado) ────────────────
  const togglePagada = () => {
    if (!bloqueado) return
    const nuevasDecl = declaraciones.map(d =>
      d.mes === mesActual && d.año === currentYear
        ? { ...d, pagada: !d.pagada }
        : d
    )
    onDataChange({ ...data, declaracionesF29: nuevasDecl })
  }

  const mesVencimiento = mesActual === 12 ? 1  : mesActual + 1
  const añoVencimiento = mesActual === 12 ? currentYear + 1 : currentYear

  // ── Exportar F29 a PDF ────────────────────────────────────────────
  const exportarPDF = () => {
    const empresa = data.empresa || {}
    const { doc, y: startY, pageW } = createJetPDF({
      title: `Formulario 29 — ${MESES_FULL[mesActual - 1]} ${currentYear}`,
      subtitle: `Declaración mensual de IVA y PPM · ${labelRegimen(regime)}`,
      empresa,
      year: currentYear,
    })
    const rows = [
      ['91', 'Ventas afectas del período', formatCLP(form.ventasAfectas)],
      ['89', 'Débito IVA por ventas', formatCLP(form.debitoIVAVentas)],
      ['519', 'Compras afectas con derecho a crédito', formatCLP(form.comprasAfectas)],
      ['520', 'Crédito IVA por compras', formatCLP(form.creditoIVACompras)],
      ['504', 'Remanente CF mes anterior', formatCLP(remanteAnterior)],
      ['', 'DÉBITO TOTAL', formatCLP(calcs.debitoTotal)],
      ['', 'CRÉDITO TOTAL', formatCLP(calcs.creditoTotal)],
      ['77', 'IVA determinado del período', formatCLP(calcs.ivaPagar)],
      ['504', 'Remanente CF para mes siguiente', formatCLP(calcs.remanteNuevo)],
      ['', '', ''],
      ['312', 'Ingresos brutos del mes', formatCLP(form.ingresosBrutos)],
      ['315', `PPM (${(tasaPPM(regime, 0, currentYear) * 100).toFixed(3)}%)`, formatCLP(calcs.ppm)],
      ['151', `Retención honorarios (${(tasaRetencionHonorarios(currentYear)*100).toFixed(2)}%)`, formatCLP(calcs.retencionHon)],
      ['', '', ''],
      ['91', 'TOTAL A PAGAR', formatCLP(calcs.totalAPagar)],
    ]
    let y = addTableToPDF(doc, {
      headers: ['Cód. SII', 'Concepto', 'Monto'],
      rows,
      startY,
      colWidths: [25, 110, 47],
      pageW,
    })
    y = addSIIGuide(doc, [
      'Ingresa a sii.cl → Declarar IVA (F29) → Declaración mensual',
      `Selecciona período: ${MESES_FULL[mesActual - 1]} ${currentYear}`,
      'Completa cada campo usando los códigos SII de la tabla anterior',
      'Código 91: Total ventas afectas · Código 89: Débito IVA',
      'Código 520: Crédito IVA compras · Código 504: Remanente anterior',
      'Código 315: PPM · Código 151: Retención honorarios',
      `Vencimiento: ${mesVencimiento === 1 ? '20 enero' : `20 ${MESES_FULL[mesVencimiento - 1].toLowerCase()}`} ${añoVencimiento} (online)`,
    ], y)
    finalizeAllPages(doc)
    downloadPDF(doc, `F29-${currentYear}-${String(mesActual).padStart(2, '0')}.pdf`)
  }

  // ── Wrappers que pasan el contexto local a los componentes estables ──────
  // Usar F29Input/F29ValCalc (definidos FUERA) evita la pérdida de foco al tipear.
  const Inp = ({ campo, label, placeholder, type = 'number', hint }) => (
    <F29Input campo={campo} label={label} placeholder={placeholder} type={type} hint={hint}
      value={form[campo]} onChange={set} disabled={bloqueado} tc={tc} isDark={isDark} />
  )
  const ValCalc = ({ label, value, color, big }) => (
    <F29ValCalc label={label} value={value} color={color} big={big} tc={tc} />
  )

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 21, fontWeight: 800, color: tc.textPrimary, letterSpacing: -0.5, marginBottom: 4 }}>
            Formulario 29 — Declaración IVA
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
            <p style={{ fontSize: 12.5, color: tc.textFaint, margin: 0 }}>
              {currentYear} · {labelRegimen(regime)} · PPM {((tasaPPM(regime, 0, currentYear)) * 100).toFixed(2)}% · IVA 19%
            </p>
            <span style={{
              padding: '2px 10px', borderRadius: 6, fontSize: 10, fontWeight: 700,
              background: bloqueado
                ? (declActual?.pagada ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.1)')
                : 'rgba(6,182,212,0.1)',
              color: bloqueado
                ? (declActual?.pagada ? '#10b981' : '#f59e0b')
                : '#06b6d4',
            }}>
              {bloqueado
                ? (declActual?.pagada ? 'Declaración oficial (pagada)' : 'Declaración oficial (bloqueada)')
                : 'Estimación del sistema'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button onClick={exportarPDF} style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8,
            background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)',
            color: '#34d399', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
            title="Exportar F29 a PDF"
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(16,185,129,0.18)'}
            onMouseLeave={e => e.currentTarget.style.background = 'rgba(16,185,129,0.1)'}>
            <FileText size={13} /> PDF
          </button>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {/* Selector de mes */}
          <div style={{ position: 'relative' }}>
            <button onClick={() => setShowMesDrop(!showMesDrop)} style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '9px 16px', borderRadius: 10,
              border: `1px solid ${tc.border}`, background: tc.bgCard, color: tc.textPrimary,
              fontSize: 13, fontWeight: 700, cursor: 'pointer', minWidth: 190 }}>
              <FileText size={14} color="#3b82f6" />
              {MESES_FULL[mesActual - 1]} {currentYear}
              {bloqueado
                ? <Lock size={12} color={declActual?.pagada ? '#10b981' : '#f59e0b'} />
                : declActual ? <RefreshCw size={12} color="#06b6d4" /> : null
              }
              <ChevronDown size={12} color={tc.textFaint} style={{ marginLeft: 'auto' }} />
            </button>
            {showMesDrop && (
              <div style={{ position: 'absolute', top: 42, right: 0, background: tc.bgPanel, border: `1px solid ${tc.border}`, borderRadius: 12, zIndex: 100, width: 230, boxShadow: '0 16px 40px rgba(0,0,0,0.35)' }}>
                <div style={{ padding: '8px 12px', fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.2, borderBottom: `1px solid ${tc.border}` }}>
                  Seleccionar mes
                </div>
                {MESES_FULL.map((m, i) => {
                  const num  = i + 1
                  const saved = declaraciones.find(d => d.mes === num && d.año === currentYear)
                  return (
                    <div key={num} onClick={() => cambiarMes(num)} style={{
                      padding: '9px 14px', cursor: 'pointer', fontSize: 12.5,
                      color: mesActual === num ? tc.accentText : tc.textSecond,
                      background: mesActual === num ? tc.accentBg : 'transparent',
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      transition: 'background .1s' }}
                      onMouseEnter={e => { if (mesActual !== num) e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' }}
                      onMouseLeave={e => { if (mesActual !== num) e.currentTarget.style.background = 'transparent' }}>
                      <span>{m}</span>
                      {saved?.bloqueado
                        ? <Lock size={12} color={saved.pagada ? '#10b981' : '#f59e0b'} />
                        : saved ? <RefreshCw size={11} color="#06b6d4" /> : null
                      }
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Botón principal: Bloquear o Desbloquear */}
          {!bloqueado ? (
            <button onClick={() => setShowChecklist(true)} style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 10,
              background: 'linear-gradient(135deg,#1d4ed8,#0891b2)', border: 'none',
              color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
              title="Bloquea el F29 del mes con los valores actuales. Puedes desbloquear si necesitas corregir."
              onMouseEnter={e => e.currentTarget.style.opacity='0.88'}
              onMouseLeave={e => e.currentTarget.style.opacity='1'}>
              <Lock size={14} /> Bloquear F29
            </button>
          ) : (
            <button onClick={desbloquearDeclaracion} style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 10,
              background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.35)',
              color: '#fbbf24', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
              title="Desbloquea para que el F29 se actualice automáticamente con las ventas registradas."
              onMouseEnter={e => e.currentTarget.style.background='rgba(245,158,11,0.2)'}
              onMouseLeave={e => e.currentTarget.style.background='rgba(245,158,11,0.12)'}>
              <Unlock size={14} /> Desbloquear
            </button>
          )}
        </div>
      </div>

      {/* Banner de estado */}
      {bloqueado ? (
        <div style={{ background: declActual?.pagada ? 'rgba(16,185,129,0.07)' : 'rgba(245,158,11,0.07)', border: `1px solid ${declActual?.pagada ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)'}`, borderRadius: 10, padding: '10px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <Lock size={13} color={declActual?.pagada ? '#10b981' : '#f59e0b'} />
          <span style={{ fontSize: 12.5, color: declActual?.pagada ? '#34d399' : '#fbbf24', flex: 1 }}>
            <strong>F29 {MESES_FULL[mesActual-1]} bloqueado</strong> — Los datos no cambiarán aunque registres nuevas ventas.
            {!declActual?.pagada && <span style={{ color: tc.textFaint }}> · Desbloquea si necesitas corregir algo antes de declarar.</span>}
          </span>
          <button onClick={togglePagada} style={{
            padding: '5px 13px', borderRadius: 7, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
            background: declActual?.pagada ? 'rgba(16,185,129,0.15)' : 'transparent',
            border: `1px solid ${declActual?.pagada ? 'rgba(16,185,129,0.35)' : 'rgba(245,158,11,0.3)'}`,
            color: declActual?.pagada ? '#34d399' : '#fbbf24' }}>
            {declActual?.pagada ? '✅ Pagada' : 'Marcar como pagada'}
          </button>
        </div>
      ) : (
        <div style={{ background: 'rgba(6,182,212,0.06)', border: '1px solid rgba(6,182,212,0.18)', borderRadius: 10, padding: '10px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <RefreshCw size={13} color="#06b6d4" />
          <span style={{ fontSize: 12.5, color: isDark ? '#67e8f9' : '#0891b2' }}>
            <strong>Modo activo</strong> — Los valores se actualizan automáticamente al registrar ventas e importaciones.
            Cuando estés listo para declarar, haz clic en <strong>Bloquear F29</strong>.
          </span>
        </div>
      )}

      {/* ── ALERTAS FASE 1 ─────────────────────────────────── */}
      {(() => {
        const hoy      = new Date()
        const diaHoy   = hoy.getDate()
        const mesHoy   = hoy.getMonth() + 1
        const añoHoy   = hoy.getFullYear()
        const esMesActivo = (mesActual === mesHoy && currentYear === añoHoy)
        const tieneVentas = (dataMes.ingresos || 0) > 0 || (dataMes.ivaDebito || 0) > 0
        const tieneCompras = (dataMes.ivaCredito || 0) > 0

        // Importaciones recibidas en los últimos 8 días sin acuse confirmado
        const haceOchoDias = new Date(hoy - 8 * 86400000)
        const importsSinAcuse = (data.importaciones || []).filter(imp => {
          if (imp.estado !== 'recibido') return false
          const fechaImp = new Date(imp.fecha + 'T12:00:00')
          return fechaImp >= haceOchoDias && !imp.acuseConfirmado
        })

        // Vencimientos: día 12 (papel), día 20 (online), día 28 (sin movimiento)
        const mesVence = mesActual === 12 ? 1 : mesActual + 1
        const añoVence = mesActual === 12 ? currentYear + 1 : currentYear
        const nombreMesVence = MESES_FULL[mesVence - 1]
        const diasHasta12 = esMesActivo ? Math.max(0, 12 - diaHoy) : null
        const diasHasta20 = esMesActivo ? Math.max(0, 20 - diaHoy) : null

        return (
          <>
            {/* Panel de vencimientos diferenciados */}
            {!bloqueado && (
              <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 12, padding: '13px 16px', marginBottom: 14 }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>Plazos de declaración — {MESES_FULL[mesActual-1]} {currentYear}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
                  {(() => {
                    // Mes de vencimiento = mes siguiente al declarado
                    const mesVenceN   = mesActual === 12 ? 1 : mesActual + 1
                    const añoVenceN   = mesActual === 12 ? currentYear + 1 : currentYear
                    const nombre      = MESES_FULL[mesVenceN - 1]
                    const hoyMs       = hoy.getFullYear() * 10000 + (hoy.getMonth()+1) * 100 + diaHoy
                    const vence12Ms   = añoVenceN * 10000 + mesVenceN * 100 + 12
                    const vence20Ms   = añoVenceN * 10000 + mesVenceN * 100 + 20
                    const vence28Ms   = añoVenceN * 10000 + mesVenceN * 100 + 28
                    // Color por urgencia real
                    const colorDia = (venceMs, diasAviso) => {
                      if (hoyMs > venceMs) return '#ef4444'      // vencido
                      if (hoyMs >= venceMs - diasAviso) return '#f59e0b'  // urgente
                      return '#10b981'                           // ok
                    }
                    const badge = (venceMs, diaNum) => {
                      if (hoyMs > venceMs) return 'Vencido'
                      const diff = Math.round((venceMs - hoyMs) / 1)  // approximate days
                      const diasR = Math.ceil((new Date(añoVenceN, mesVenceN-1, diaNum) - hoy) / 86400000)
                      if (diasR <= 0) return 'Hoy es el límite'
                      if (diasR <= 7) return `${diasR}d restantes`
                      return `${diaNum} de ${nombre} ${añoVenceN}`
                    }
                    return [
                      { dia: 12, label: 'Día 12', desc: 'Pago en papel / banco', color: colorDia(vence12Ms, 3), badgeTxt: badge(vence12Ms, 12) },
                      { dia: 20, label: 'Día 20', desc: 'Online con pago electrónico', color: colorDia(vence20Ms, 3), badgeTxt: badge(vence20Ms, 20) },
                      { dia: 28, label: 'Día 28', desc: 'Sin movimiento (declarar en $0)', color: colorDia(vence28Ms, 5), badgeTxt: badge(vence28Ms, 28) },
                    ].map(({ label, desc, color, badgeTxt }) => (
                      <div key={label} style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 9, padding: '10px 12px', border: `1px solid ${color}`, borderLeftWidth: 3 }}>
                        <div style={{ fontSize: 14, fontWeight: 800, color, fontFamily: "'JetBrains Mono',monospace", marginBottom: 2 }}>{label}</div>
                        <div style={{ fontSize: 11, color: tc.textFaint, marginBottom: 6 }}>{desc}</div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'white', background: color, padding: '2px 8px', borderRadius: 4, display: 'inline-block' }}>{badgeTxt}</div>
                      </div>
                    ))
                  })()}
                </div>
                {/* Alerta si mes sin movimiento */}
                {!tieneVentas && !tieneCompras && (
                  <div style={{ marginTop: 10, padding: '8px 12px', background: 'rgba(99,102,241,0.07)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: 8, fontSize: 12, color: isDark ? '#a5b4fc' : '#4f46e5', lineHeight: 1.6 }}>
                    <strong>Sin movimiento este mes</strong> — Debes igualmente declarar en cero antes del día 28. El estado de "No declarante" bloquea tu facturación.
                  </div>
                )}
              </div>
            )}

            {/* Alerta acuse de recibo */}
            {importsSinAcuse.length > 0 && (
              <div style={{ background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 10, padding: '11px 15px', marginBottom: 14, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <AlertCircle size={14} color="#fbbf24" style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: isDark ? '#fbbf24' : '#92400e', marginBottom: 4 }}>
                    ⚠ {importsSinAcuse.length} importación(es) sin Acuse de Recibo en el SII
                  </div>
                  <div style={{ fontSize: 11.5, color: isDark ? '#fbbf24' : '#92400e', lineHeight: 1.6, opacity: 0.85 }}>
                    El crédito IVA solo aplica si confirmas el acuse de recibo en <strong>sii.cl → Registro de Compras</strong> dentro de los <strong>8 días corridos</strong> desde la fecha de recepción. Sin acuse, no puedes usar el crédito este período.
                  </div>
                  <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {importsSinAcuse.map(imp => (
                      <div key={imp.id} style={{ fontSize: 11, color: isDark ? '#fbbf24' : '#92400e', background: 'rgba(245,158,11,0.12)', padding: '2px 9px', borderRadius: 5 }}>
                        {imp.proveedor || `Importación #${imp.id}`} — {imp.fecha}
                      </div>
                    ))}
                  </div>
                  <button
                    onClick={() => {
                      const impsAct = (data.importaciones || []).map(imp =>
                        importsSinAcuse.find(i => i.id === imp.id) ? { ...imp, acuseConfirmado: true } : imp
                      )
                      onDataChange({ ...data, importaciones: impsAct })
                    }}
                    style={{ marginTop: 10, padding: '5px 14px', borderRadius: 7, fontSize: 12, fontWeight: 700, cursor: 'pointer', background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.35)', color: isDark ? '#fbbf24' : '#92400e' }}>
                    ✅ Confirmar acuse realizado en sii.cl
                  </button>
                </div>
              </div>
            )}
          </>
        )
      })()}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 14, marginBottom: 16 }}>
        {/* KPIs del mes */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 13 }}>
          {[
            { label: 'Débito IVA',  val: calcs.debitoTotal,  icon: TrendingUp,   c: '#3b82f6' },
            { label: 'Crédito IVA', val: calcs.creditoTotal, icon: TrendingDown, c: '#06b6d4' },
            { label: 'PPM del mes', val: calcs.ppm,           icon: DollarSign,   c: '#f59e0b' },
            {
              label: calcs.totalAPagar > 0 ? 'Total a pagar' : 'Remanente a favor',
              val:   calcs.totalAPagar > 0 ? calcs.totalAPagar : calcs.remanteNuevo,
              icon:  calcs.totalAPagar > 0 ? AlertCircle : CheckCircle2,
              c:     calcs.totalAPagar > 0 ? '#ef4444' : '#10b981',
            },
          ].map((k, i) => {
            const Ic = k.icon
            return (
              <div key={i} style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '16px 18px', position: 'relative', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', top: -16, right: -16, width: 64, height: 64, borderRadius: '50%', background: `${k.c}07` }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 11 }}>
                  <span style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9 }}>{k.label}</span>
                  <div style={{ width: 26, height: 26, borderRadius: 7, background: `${k.c}14`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Ic size={13} color={k.c} />
                  </div>
                </div>
                <div style={{ fontSize: 21, fontWeight: 800, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace", letterSpacing: -0.5 }}>
                  {formatCLP(k.val)}
                </div>
              </div>
            )
          })}
        </div>

        {/* Panel Resumen Anual */}
        {(() => {
          const declsBloqueadas = declaraciones.filter(d => d.año === currentYear && d.bloqueado)
          const ivaAnual     = declsBloqueadas.reduce((a, d) => a + Math.max(0, d.ivaAPagar || 0), 0)
          const ppmAnual     = declsBloqueadas.reduce((a, d) => a + (d.ppm || 0), 0)
          const totalAnual   = declsBloqueadas.reduce((a, d) => a + (d.totalAPagar || 0), 0)
          const mesesDecl    = declsBloqueadas.length
          const mesesPagados = declsBloqueadas.filter(d => d.pagada).length
          return (
            <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '16px 18px', width: 240, display: 'flex', flexDirection: 'column', gap: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 14 }}>
                Resumen Anual {currentYear}
              </div>
              {[
                { label: 'IVA pagado acum.',  val: ivaAnual,   c: '#3b82f6' },
                { label: 'PPM acumulado',     val: ppmAnual,   c: '#f59e0b' },
                { label: 'Total pagado SII',  val: totalAnual, c: '#ef4444' },
              ].map(({ label, val, c }) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>
                  <span style={{ fontSize: 11.5, color: tc.textFaint }}>{label}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: c, fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(val)}</span>
                </div>
              ))}
              <div style={{ marginTop: 12, padding: '10px 12px', background: isDark ? 'rgba(37,99,235,0.06)' : 'rgba(219,234,254,0.4)', borderRadius: 9, border: `1px solid ${isDark ? 'rgba(37,99,235,0.15)' : '#bfdbfe'}` }}>
                <div style={{ fontSize: 10, color: tc.accentText, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 }}>Meses declarados</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                  <span style={{ fontSize: 24, fontWeight: 800, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>{mesesDecl}</span>
                  <span style={{ fontSize: 12, color: tc.textFaint }}>/ 12</span>
                </div>
                <div style={{ marginTop: 6, height: 4, background: isDark ? '#0e1e35' : '#e2e8f0', borderRadius: 2, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${(mesesDecl / 12) * 100}%`, background: 'linear-gradient(90deg,#3b82f6,#06b6d4)', borderRadius: 2 }} />
                </div>
                <div style={{ fontSize: 10.5, color: tc.textFaint, marginTop: 5 }}>
                  {mesesPagados} pagado(s) · {mesesDecl - mesesPagados} pendiente(s)
                </div>
              </div>
            </div>
          )
        })()}
      </div>

      {/* Nota vencimiento */}
      <div style={{ background: isDark ? 'rgba(37,99,235,0.05)' : 'rgba(219,234,254,0.4)', border: `1px solid ${isDark ? 'rgba(37,99,235,0.12)' : '#bfdbfe'}`, borderRadius: 10, padding: '9px 14px', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 9 }}>
        <Clock size={13} color={tc.accentText} />
        <span style={{ fontSize: 12, color: isDark ? '#93c5fd' : '#1d4ed8' }}>
          Declaración de <strong>{MESES_FULL[mesActual-1]}</strong> vence el <strong>12 de {MESES_FULL[mesVencimiento-1]} {añoVencimiento}</strong> (o día hábil siguiente).
          {remanteAnterior > 0 && <> · Remanente arrastrado desde {MESES_FULL[mesActual-2] || 'dic. año anterior'}: <strong style={{ fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(remanteAnterior)}</strong></>}
        </span>
      </div>

      {/* ── SECCIÓN IVA DÉBITO ── */}
      <Seccion titulo="IVA Débito — Ventas del mes" subtitulo="Ventas afectas a IVA (boletas y facturas emitidas)" t={tc} isDark={isDark}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 12 }}>
          <Inp campo="ventasAfectas"        label="Ventas afectas netas" placeholder="0"  hint="Base sin IVA (ingresos netos)" />
          <Inp campo="debitoIVAVentas"      label="IVA débito ventas"    placeholder="0"  hint="19% sobre ventas afectas" />
          <Inp campo="notasDebitoEmitidas"  label="Notas débito emitidas" placeholder="0" hint="IVA adicional emitido" />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 12 }}>
          <Inp campo="notasCreditoEmitidas" label="Notas crédito emitidas" placeholder="0" hint="Devoluciones a clientes (reduce débito)" />
          <ValCalc label="Total débito IVA" value={calcs.debitoTotal} color="#3b82f6" />
        </div>
        {!bloqueado && dataMes.ingresos > 0 && (
          <div style={{ marginTop:10, fontSize:11, color: tc.textFaint }}>
            💡 Calculado desde {(data.ventas_reg||[]).filter(v=>v.estado==='completada' && new Date(v.fecha+'T12:00:00').getMonth()===mesActual-1).length} venta(s) de {MESES_FULL[mesActual-1]}. Ajusta si hay ingresos no registrados en el sistema.
          </div>
        )}
      </Seccion>

      {/* ── SECCIÓN IVA CRÉDITO ── */}
      <Seccion titulo="IVA Crédito — Compras del mes" subtitulo="Compras e importaciones con factura (crédito fiscal recuperable)" t={tc} isDark={isDark}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 12 }}>
          <Inp campo="comprasAfectas"         label="Compras afectas netas"    placeholder="0" hint="Total compras sin IVA" />
          <Inp campo="creditoIVACompras"      label="IVA crédito compras"      placeholder="0" hint="IVA pagado en importaciones con factura" />
          <Inp campo="notasCreditoRecibidas"  label="Notas crédito recibidas"  placeholder="0" hint="Devoluciones de proveedores" />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
          <Inp campo="notasDebitoRecibidas"   label="Notas débito recibidas"   placeholder="0" hint="Aumentos de precio de proveedores" />
          <ValCalc label="Remanente anterior" value={remanteAnterior} color="#06b6d4" />
          <ValCalc label="Total crédito IVA"  value={calcs.creditoTotal} color="#06b6d4" />
        </div>
        {!bloqueado && (
          <div style={{ marginTop:10, padding:'8px 12px', background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.5)', border:`1px solid ${isDark?'rgba(245,158,11,0.15)':'#fcd34d'}`, borderRadius:8, fontSize:11, color: isDark?'#fbbf24':'#92400e' }}>
            <strong>⚠️ Nota:</strong> El IVA crédito de importaciones solo aplica si tienes factura del despachador de aduana.
            Las compras en AliExpress sin factura chilena <strong>no generan crédito fiscal IVA</strong> recuperable en el F29.
          </div>
        )}
      </Seccion>

      {/* ── SECCIÓN RESUMEN IVA ── */}
      <Seccion titulo="Resumen IVA — Resultado del mes" t={tc} isDark={isDark}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12 }}>
          <ValCalc label="Débito total"          value={calcs.debitoTotal} />
          <ValCalc label="Crédito total"          value={calcs.creditoTotal} />
          <ValCalc label={calcs.ivaAPagar > 0 ? 'IVA a pagar' : 'Remanente'}
                   value={Math.abs(calcs.ivaAPagar)}
                   color={calcs.ivaAPagar > 0 ? '#f87171' : '#34d399'} />
          <ValCalc label="Remanente sig. mes"    value={calcs.remanteNuevo} color="#34d399" />
        </div>
      </Seccion>

      {/* ── SECCIÓN PPM ── */}
      <Seccion titulo="PPM — Pago Provisional Mensual" subtitulo={`Tasa: ${((tasaPPM(regime, 0, currentYear))*100).toFixed(2)}% sobre ingresos brutos (Art. 84 LIR) — ${labelRegimen(regime)}`} t={tc} isDark={isDark}
        badge={
          <div style={{ fontSize:11, color: isDark?'#fbbf24':'#92400e', background: isDark?'rgba(245,158,11,0.08)':'rgba(254,243,199,0.5)', border:`1px solid ${isDark?'rgba(245,158,11,0.2)':'#fcd34d'}`, padding:'2px 8px', borderRadius:5 }}>
            {(tasaPPM(regime, 0, currentYear)*100 < 0.15 ? '0,125' : tasaPPM(regime, 0, currentYear)*100 < 0.22 ? '0,2' : tasaPPM(regime, 0, currentYear)*100 < 0.28 ? '0,25' : tasaPPM(regime, 0, currentYear)*100 < 0.6 ? '0,5' : '1,5')}%
          </div>
        }>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
          <Inp campo="ingresosBrutos" label="Ingresos brutos del mes" placeholder="0" hint="Base para calcular PPM" />
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 5 }}>PPM manual (opcional)</div>
            <input
              type="number"
              value={form.ppmManual === null ? '' : form.ppmManual}
              placeholder={`Auto: ${formatCLP(calcs.ppmAuto)}`}
              disabled={bloqueado}
              onChange={e => set('ppmManual', e.target.value === '' ? null : parseFloat(e.target.value) || 0)}
              style={{ width: '100%', padding: '8px 11px', borderRadius: 8, border: `1px solid ${tc.borderInput}`, background: bloqueado ? (isDark ? '#060c1a' : '#f1f5f9') : tc.bgInput, color: bloqueado ? tc.textFaint : tc.textPrimary, fontSize: 13, fontFamily: "'JetBrains Mono',monospace", outline: 'none', cursor: bloqueado ? 'not-allowed' : 'text' }}
              onFocus={e => { if (!bloqueado) e.target.style.borderColor = '#3b82f6' }}
              onBlur={e  => e.target.style.borderColor = tc.borderInput}
            />
            <div style={{ fontSize: 10, color: tc.textGhost, marginTop: 2 }}>
              {form.ppmManual !== null ? 'Usando monto manual' : 'Calculado automáticamente'}
            </div>
          </div>
          <ValCalc label="PPM del mes" value={calcs.ppm} color="#f59e0b" />
        </div>
        <div style={{ marginTop:12, padding:'9px 13px', background: isDark?'rgba(37,99,235,0.05)':'rgba(219,234,254,0.4)', border:`1px solid ${isDark?'rgba(37,99,235,0.12)':'#bfdbfe'}`, borderRadius:9, fontSize:11, color: isDark?'#93c5fd':'#1d4ed8', lineHeight:1.6 }}>
          <strong>PPM {(tasaPPM(regime, 0, currentYear)*100 < 0.15 ? '0,125' : tasaPPM(regime, 0, currentYear)*100 < 0.22 ? '0,2' : tasaPPM(regime, 0, currentYear)*100 < 0.28 ? '0,25' : tasaPPM(regime, 0, currentYear)*100 < 0.6 ? '0,5' : '1,5')}% — {labelRegimen(regime)}:</strong> Los PPM son abono al IGC personal que pagaras en abril del ano siguiente.
          {normalizarRegimen(regime) === '14d8' && ' En Regimen Transparente la empresa no paga impuesto a la renta, pero si PPM como anticipo del IGC del dueno.'}
          {normalizarRegimen(regime) === '14d3' && ` En ProPyme General la tasa PPM esta rebajada transitoriamente (Ley 21.755, AC 2025-2027). Tasa permanente: 0,25%.`}
          {normalizarRegimen(regime) === '14a' && (
            <span style={{ display: 'block', marginTop: 4, color: isDark ? '#fbbf24' : '#92400e' }}>
              <strong>Nota 14A:</strong> La tasa PPM de 1,5% es referencial (Art. 84 a) LIR). El SII puede fijar una tasa distinta basada en la relacion IDPC/ingresos brutos del ano anterior. Verifica tu tasa vigente en sii.cl antes de declarar.
            </span>
          )}
        </div>
      </Seccion>

      {/* ── GUÍA SII — CÓMO DECLARAR EN sii.cl ── */}
      <Seccion titulo="📋 Guía — Cómo declarar en sii.cl" subtitulo={`F29 de ${MESES_FULL[mesActual-1]} — paso a paso con los valores de tu sistema`} defaultOpen={false} t={tc} isDark={isDark}>
        <div style={{ marginBottom: 14, padding: '10px 14px', background: isDark ? 'rgba(16,185,129,0.06)' : 'rgba(209,250,229,0.4)', border: `1px solid ${isDark ? 'rgba(16,185,129,0.2)' : '#6ee7b7'}`, borderRadius: 9, fontSize: 12, color: isDark ? '#34d399' : '#065f46', lineHeight: 1.6 }}>
          <strong>Proceso:</strong> Entra a <strong>sii.cl → Impuestos Mensuales → F29</strong> con tu RUT y clave. El SII pre-llena algunos campos — verifica que coincidan con los valores de abajo. Si hay diferencia, usa los valores de tu sistema.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {[
            // ── IVA DÉBITO FISCAL ──
            { linea: 'Cód. 585 / 586 / 587', campo: 'Boletas — Cant. / Neto / Débito', valor: formatCLP(form.debitoIVAVentas || 0), color: '#3b82f6', nota: 'Ventas con boleta electrónica: cantidad de boletas emitidas (585), monto neto (586), débito fiscal (587)' },
            { linea: 'Cód. 503 / 504 / 502', campo: 'Facturas — Cant. / Neto / Débito', valor: '$0', color: '#3b82f6', nota: 'Facturas electrónicas emitidas: cantidad (503), monto neto (504), débito fiscal (502). Si todas tus ventas son boletas, estos van en $0.' },
            { linea: 'Cód. 538', campo: 'TOTAL DÉBITO FISCAL', valor: formatCLP(calcs.debitoTotal), color: '#3b82f6', nota: 'Suma de todos los débitos: boletas + facturas + ND − NC emitidas. El SII lo calcula automáticamente.' },
            // ── IVA CRÉDITO FISCAL ──
            { linea: 'Cód. 520 / 521', campo: 'Compras internas — Neto / Crédito', valor: formatCLP(0), color: '#06b6d4', nota: 'Facturas de proveedores nacionales: monto neto (520), crédito fiscal (521). Si no tienes compras internas con factura, van en $0.' },
            { linea: 'Cód. 500 / 531 / 532', campo: 'Importaciones DIN — Cant. / CIF / Crédito', valor: formatCLP(calcs.creditoTotal - remanteAnterior), color: '#06b6d4', nota: 'Importaciones con DIN: cantidad de DINs (500), monto CIF neto (531), IVA crédito pagado en aduana (532). Este es tu crédito fiscal por importaciones.' },
            { linea: 'Cód. 504', campo: 'Remanente crédito fiscal período anterior', valor: formatCLP(remanteAnterior), color: '#6366f1', nota: 'Si el mes pasado tuviste más crédito que débito, el exceso se arrastra aquí automáticamente.' },
            { linea: 'Cód. 537', campo: 'TOTAL CRÉDITO FISCAL', valor: formatCLP(calcs.creditoTotal), color: '#06b6d4', nota: 'Suma de todos los créditos: compras internas (521) + importaciones DIN (532) + remanente anterior (504).' },
            // ── DETERMINACIÓN IVA ──
            { linea: calcs.ivaAPagar > 0 ? 'Cód. 89' : 'Cód. 77', campo: calcs.ivaAPagar > 0 ? 'IVA determinado — A PAGAR' : 'Remanente de crédito fiscal', valor: formatCLP(Math.abs(calcs.ivaAPagar)), color: calcs.ivaAPagar > 0 ? '#f87171' : '#34d399', nota: calcs.ivaAPagar > 0 ? 'Débito (538) − Crédito (537) = positivo → debes pagar este monto de IVA' : 'Crédito mayor que débito → remanente a tu favor, se arrastra al mes siguiente' },
            { linea: 'Cód. 91', campo: 'Remanente para período siguiente', valor: formatCLP(calcs.remanteNuevo), color: '#34d399', nota: 'Si tienes IVA a favor, este monto se traslada al Cód. 504 del próximo mes.' },
            // ── PPM ──
            { linea: 'Cód. 563', campo: 'Base imponible PPM (ingresos brutos)', valor: formatCLP(form.ingresosBrutos || 0), color: '#f59e0b', nota: 'Ingresos brutos del mes sobre los que se calcula el PPM.' },
            { linea: 'Cód. 115', campo: `Tasa PPM (${(tasaPPM(regime, 0, currentYear)*100).toFixed(3)}%)`, valor: `${(tasaPPM(regime, 0, currentYear)*100).toFixed(3)}%`, color: '#f59e0b', nota: normalizarRegimen(regime) === '14d3' ? `Tasa rebajada Ley 21.755 para ProPyme General 2025-2027. Tasa permanente: 0,25% (≤50.000 UF).` : normalizarRegimen(regime) === '14d8' ? `Tasa permanente 14D8 Transparente: 0,2% (≤50.000 UF) / 0,5% (>50.000 UF).` : `Tasa referencial 14A: 1,5%. El SII puede ajustarla segun relacion IDPC/ingresos.` },
            { linea: 'Cód. 152', campo: 'PPM obligatorio determinado', valor: formatCLP(calcs.ppm), color: '#f59e0b', nota: 'Cód. 563 × Cód. 115 = PPM a pagar. Es abono al IGC personal que pagarás en abril.' },
            // ── RETENCIONES HONORARIOS ──
            { linea: 'Cód. 48', campo: 'Honorarios — Cantidad de boletas recibidas', valor: String((data.honorarios || []).filter(h => { const d = new Date(h.fecha + 'T12:00:00'); return d.getMonth() + 1 === mesActual && d.getFullYear() === currentYear }).length), color: '#a78bfa', nota: 'Cantidad de boletas de honorarios pagadas a terceros este mes.' },
            { linea: 'Cód. 7', campo: 'Honorarios — Base bruta (monto total)', valor: formatCLP(form.honorariosPagados || 0), color: '#a78bfa', nota: 'Monto bruto total de boletas de honorarios pagadas este mes.' },
            ...(calcs.retencionHon > 0 ? [{ linea: 'Cód. 151', campo: `Retención honorarios (${(tasaRetencionHonorarios(currentYear)*100).toFixed(2)}%)`, valor: formatCLP(calcs.retencionHon), color: '#f87171', nota: 'Ley 21.133 — retención que debes enterar al SII. Se suma al total a pagar del F29.' }] : []),
            // ── TOTAL ──
            { linea: 'Cód. 594', campo: 'TOTAL A PAGAR', valor: formatCLP(Math.max(0, calcs.totalAPagar)), color: calcs.totalAPagar > 0 ? '#ef4444' : '#34d399', nota: calcs.totalAPagar > 0 ? '⚠️ Paga antes del día 12 (papel) o día 20 (online). Cód. 89 + Cód. 152 + Cód. 151' : '✅ Sin pago este mes — tienes remanente a favor' },
          ].map(({ linea, campo, valor, color, nota }) => (
            <div key={linea} style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 9, padding: '11px 14px', border: `1px solid ${tc.border}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                <div>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: tc.textGhost, letterSpacing: 0.8, textTransform: 'uppercase' }}>{linea}</span>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: tc.textPrimary, marginTop: 2 }}>{campo}</div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color, fontFamily: "'JetBrains Mono',monospace" }}>{valor}</div>
                  <div style={{ fontSize: 9.5, color: isDark ? '#162135' : '#e2e8f0', background: color + '22', borderRadius: 4, padding: '1px 6px', marginTop: 2, display: 'inline-block' }}>ingresa este valor</div>
                </div>
              </div>
              <div style={{ fontSize: 11, color: tc.textFaint, lineHeight: 1.5 }}>{nota}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 14, padding: '12px 16px', background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.5)', border: `1px solid ${isDark ? 'rgba(245,158,11,0.2)' : '#fcd34d'}`, borderRadius: 9, fontSize: 11.5, color: isDark ? '#fbbf24' : '#92400e', lineHeight: 1.7 }}>
          <strong>⚠️ Pasos antes de declarar:</strong><br/>
          1. Bloquea el F29 de este mes en el sistema (botón arriba)<br/>
          2. Si pagaste honorarios, confirma el acuse de recibo en sii.cl → Registro de Compras (8 días corridos)<br/>
          3. Entra a <strong>sii.cl</strong> → Impuestos Mensuales → F29 → verifica los valores pre-llenados<br/>
          4. Plazo con pago: <strong>día 12</strong> (papel/banco) · <strong>día 20</strong> (online + pago electrónico)<br/>
          5. Sin movimiento: declara igual antes del <strong>día 28</strong> para evitar quedar como "No declarante"<br/>
          6. Vuelve al sistema y marca el mes como <strong>Pagado ✅</strong>
        </div>
      </Seccion>

      {/* ── SECCIÓN RETENCIONES Y TOTAL ── */}
      <Seccion titulo="Honorarios y Retenciones" defaultOpen={true} t={tc} isDark={isDark}>
        {/* Banner explicativo honorarios */}
        <div style={{ background: isDark ? 'rgba(99,102,241,0.06)' : 'rgba(238,242,255,0.5)', border: `1px solid ${isDark ? 'rgba(99,102,241,0.2)' : '#c7d2fe'}`, borderRadius: 9, padding: '9px 13px', marginBottom: 14, fontSize: 11.5, color: isDark ? '#a5b4fc' : '#3730a3', lineHeight: 1.6 }}>
          <strong>Retención honorarios (Ley 21.133):</strong> Si pagaste boletas de honorarios a terceros durante el mes, debes retener el <strong>{(tasaRetencionHonorarios(currentYear)*100).toFixed(2)}%</strong> del monto bruto e ingresarlo al SII (Código 151). El sistema calcula la retención automáticamente.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
          {/* Honorarios pagados */}
          <div>
            <Inp campo="honorariosPagados" label="Honorarios brutos pagados a terceros (Cód. 7)" placeholder="0" hint="Suma de todas las boletas de honorarios recibidas este mes" />
          </div>
          {/* Retención calculada automáticamente */}
          <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 10, padding: '14px 16px' }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }}>Retención calculada ({(tasaRetencionHonorarios(currentYear)*100).toFixed(2)}%) — Cód. 151</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: calcs.retencionHon > 0 ? '#f87171' : tc.textFaint, fontFamily: "'JetBrains Mono',monospace" }}>
              {formatCLP(calcs.retencionHon)}
            </div>
            <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 4 }}>
              {(form.honorariosPagados || 0) > 0
                ? `${formatCLP(form.honorariosPagados || 0)} × ${(tasaRetencionHonorarios(currentYear)*100).toFixed(2)}% = ${formatCLP(calcs.retencionHon)} a pagar al SII`
                : 'Sin honorarios registrados este mes'}
            </div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Inp campo="retencion" label="Otros créditos / descuentos (opcional)" placeholder="0" hint="Otros abonos al SII no incluidos arriba" />
          <ValCalc label="TOTAL A DECLARAR Y PAGAR" value={Math.max(0, calcs.totalAPagar)} color={calcs.totalAPagar > 0 ? '#ef4444' : '#34d399'} big />
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
          <Inp campo="notas" label="Notas / observaciones" placeholder="Ej: incluye venta fuera de sistema..." type="text" />
          {bloqueado && (
            <div style={{ display:'flex', flexDirection:'column', justifyContent:'flex-end' }}>
              <button onClick={togglePagada} style={{
                padding:'10px', borderRadius:9, fontSize:13, fontWeight:700, cursor:'pointer',
                background: declActual?.pagada ? 'rgba(16,185,129,0.12)':'transparent',
                border:`1px solid ${declActual?.pagada ? 'rgba(16,185,129,0.3)':tc.border}`,
                color: declActual?.pagada ? '#34d399':tc.textMuted }}>
                {declActual?.pagada ? '✅ Marcada como pagada' : 'Marcar como pagada al SII'}
              </button>
            </div>
          )}
        </div>
      </Seccion>

      {/* ── HISTORIAL ── */}
      {declaraciones.filter(d => d.año === currentYear && d.bloqueado).length > 0 && (
        <div style={{ background: tc.bgCard, border:`1px solid ${tc.border}`, borderRadius:14, overflow:'hidden' }}>
          <div style={{ padding:'14px 18px', borderBottom:`1px solid ${tc.borderFaint}` }}>
            <div style={{ fontSize:13.5, fontWeight:700, color: tc.textPrimary }}>Historial {currentYear}</div>
            <div style={{ fontSize:11, color: tc.textFaint, marginTop:2 }}>Declaraciones bloqueadas del año</div>
          </div>
          <div style={{ overflowX:'auto' }}>
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr style={{ borderBottom:`1px solid ${tc.borderFaint}` }}>
                  {['Mes','Débito IVA','Crédito IVA','IVA a pagar','PPM','Total','Estado'].map(h => (
                    <th key={h} style={{ padding:'9px 14px', fontSize:10, fontWeight:700, color: tc.textGhost, textTransform:'uppercase', letterSpacing:0.8, textAlign:'left', background: isDark?'#06101e':'#f8fafc' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {declaraciones.filter(d => d.año === currentYear && d.bloqueado).sort((a,b)=>a.mes-b.mes).map(d => (
                  <tr key={d.mes} style={{ borderBottom:`1px solid ${isDark?'#0a1525':'#f1f5f9'}`, cursor:'pointer', transition:'background .12s' }}
                    onClick={() => setVerDecl(d)}
                    onMouseEnter={e => e.currentTarget.style.background = isDark?'rgba(255,255,255,0.015)':'rgba(0,0,0,0.018)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <td style={{ padding:'11px 14px', fontSize:12.5, fontWeight:600, color: tc.textPrimary }}>{MESES_FULL[d.mes-1]}</td>
                    <td style={{ padding:'11px 14px', fontSize:12, color: tc.textMuted, fontFamily:"'JetBrains Mono',monospace" }}>{formatCLP(d.debitoIVA||0)}</td>
                    <td style={{ padding:'11px 14px', fontSize:12, color: tc.textMuted, fontFamily:"'JetBrains Mono',monospace" }}>{formatCLP(d.creditoIVA||0)}</td>
                    <td style={{ padding:'11px 14px', fontSize:12, fontFamily:"'JetBrains Mono',monospace", color: (d.ivaAPagar||0)>0?'#f87171':'#34d399' }}>{formatCLP(Math.max(0, d.ivaAPagar||0))}</td>
                    <td style={{ padding:'11px 14px', fontSize:12, color: tc.textMuted, fontFamily:"'JetBrains Mono',monospace" }}>{formatCLP(d.ppm||0)}</td>
                    <td style={{ padding:'11px 14px', fontSize:13, fontWeight:800, fontFamily:"'JetBrains Mono',monospace", color: (d.totalAPagar||0)>0?'#f87171':'#34d399' }}>{formatCLP(d.totalAPagar||0)}</td>
                    <td style={{ padding:'11px 14px' }}>
                      <div style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'3px 9px', borderRadius:20,
                        background: d.pagada?'rgba(16,185,129,0.1)':'rgba(245,158,11,0.08)',
                        border:`1px solid ${d.pagada?'rgba(16,185,129,0.25)':'rgba(245,158,11,0.2)'}` }}>
                        {d.pagada ? <CheckCircle2 size={11} color="#10b981"/> : <Clock size={11} color="#f59e0b"/>}
                        <span style={{ fontSize:11, fontWeight:600, color: d.pagada?'#10b981':'#f59e0b' }}>
                          {d.pagada ? 'Pagada' : 'Pendiente'}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {verDecl && <ModalVerDeclaracion decl={verDecl} onClose={() => setVerDecl(null)} t={tc} isDark={isDark} />}
      {showMesDrop && <div onClick={() => setShowMesDrop(false)} style={{ position:'fixed', inset:0, zIndex:90 }} />}

      {/* ── Modal Checklist pre-bloqueo ──────────────────────────── */}
      {showChecklist && (
        <div onClick={() => setShowChecklist(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300, backdropFilter: 'blur(6px)' }}>
          <div onClick={e => e.stopPropagation()} style={{ background: tc.bgPanel, border: `1px solid ${tc.border}`, borderRadius: 18, width: 440, padding: 26, boxShadow: '0 40px 80px rgba(0,0,0,0.6)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 800, color: tc.textPrimary }}>Cierre Mensual — {MESES_FULL[mesActual - 1]}</div>
                <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Verifica estos puntos antes de bloquear el F29</div>
              </div>
              <button onClick={() => setShowChecklist(false)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: tc.textFaint }}><X size={15} /></button>
            </div>

            {[
              { key: 'ventasRegistradas', label: 'Todas las ventas del mes están registradas' },
              { key: 'ivaImportaciones', label: 'Importaciones con DIN tienen IVA crédito registrado' },
              { key: 'remanenteCorrecto', label: `Remanente del mes anterior verificado: ${formatCLP(remanteAnterior)}` },
              { key: 'ppmVerificado', label: `Tasa y monto PPM verificados: ${(tasaPPM(regime, 0, currentYear) * 100).toFixed(3)}% = ${formatCLP(calcs.ppm)}` },
            ].map(item => (
              <label key={item.key} style={{
                display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px', borderRadius: 8,
                cursor: 'pointer', marginBottom: 6,
                background: checkItems[item.key] ? 'rgba(52,211,153,0.08)' : 'transparent',
                border: `1px solid ${checkItems[item.key] ? 'rgba(52,211,153,0.2)' : tc.borderFaint}`,
                transition: 'all 0.15s ease',
              }}>
                <input type="checkbox" checked={checkItems[item.key]}
                  onChange={e => setCheckItems(p => ({ ...p, [item.key]: e.target.checked }))}
                  style={{ marginTop: 2, accentColor: '#34d399' }} />
                <span style={{ fontSize: 12.5, color: checkItems[item.key] ? tc.textPrimary : tc.textFaint, lineHeight: 1.5 }}>{item.label}</span>
              </label>
            ))}

            <div style={{ marginTop: 16, display: 'flex', gap: 10 }}>
              <button
                disabled={!allChecked}
                onClick={() => {
                  bloquearDeclaracion()
                  setShowChecklist(false)
                  setCheckItems({ ventasRegistradas: false, ivaImportaciones: false, remanenteCorrecto: false, ppmVerificado: false })
                }}
                style={{
                  flex: 1, padding: '10px', borderRadius: 10, border: 'none', fontSize: 13, fontWeight: 700,
                  cursor: allChecked ? 'pointer' : 'not-allowed',
                  background: allChecked ? 'linear-gradient(135deg,#1d4ed8,#0891b2)' : (isDark ? '#1e293b' : '#e2e8f0'),
                  color: allChecked ? 'white' : tc.textFaint,
                  opacity: allChecked ? 1 : 0.6,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                }}>
                <Shield size={13} /> Confirmar y Bloquear F29
              </button>
              <button onClick={() => setShowChecklist(false)} style={{
                padding: '10px 16px', borderRadius: 10, background: 'transparent',
                border: `1px solid ${tc.border}`, color: tc.textFaint, fontSize: 13, cursor: 'pointer',
              }}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
