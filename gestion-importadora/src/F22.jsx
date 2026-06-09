import { useState, useMemo } from 'react'
import {
  FileText, ChevronDown, ChevronUp, Lock, Unlock,
  CheckCircle2, AlertCircle, Info, TrendingUp,
  DollarSign, User, Shield, X, Building2, Edit3, Save, BookOpen,
} from 'lucide-react'
import { MESES_FULL, formatCLP, normalizarRegimen, calcIDPC, tasaIDPC, tasaPPM, factorCreditoIDPC, labelRegimen, calcRAI, calcSAC, calcREX, calcArrastrePerdidas, calcIGC, TRAMOS_IGC_UTA, calcGastosOperativos } from './constants.js'
import { DARK } from './theme.js'
import { createJetPDF, addTableToPDF, addSIIGuide, downloadPDF, finalizeAllPages } from './utils/pdfExport.js'

// ─── AUDIT LEGAL ────────────────────────────────────────────────────
// 14D8 Transparente: IDPC 0%, PPM rebajado (Ley 21.755)
// 14D3 ProPyme General: IDPC 12,5% AC2025-27, PPM rebajado (Circ.N°53)
// 14A  Semi-integrado:  IDPC 27%, crédito parcial 65% (Art.56 N°3 LIR)
// IGC tramos en UTA (UTM dic × 12) — centralizado en constants.js
// F22 plazo: 30 de abril del año siguiente
// UTM/UTA se reciben dinámicamente vía prop utmDic

// ─── Sección colapsable ───────────────────────────────────────────
function Seccion({ titulo, subtitulo, children, defaultOpen = true, t, isDark, badge }) {
  const tc = t || DARK
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden', marginBottom: 14 }}>
      <button onClick={() => setOpen(!open)} style={{ width: '100%', padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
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

// ─── Fila de EE.RR. ──────────────────────────────────────────────
function Fila({ label, value, indent = 0, negativa = false, subtotal = false, total = false, highlight, t, isDark }) {
  const tc = t || DARK
  const color = total
    ? (value >= 0 ? '#3fb985' : '#f87171')
    : highlight || (subtotal ? tc.textPrimary : (negativa ? '#f87171' : tc.textSecond))
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: `${total ? 11 : subtotal ? 9 : 7}px ${subtotal || total ? 16 : 14 + indent * 14}px`,
      borderBottom: `1px solid ${tc.borderFaint}`,
      background: total
        ? (value >= 0 ? 'rgba(46,158,107,0.05)' : 'rgba(239,68,68,0.05)')
        : subtotal ? (isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)') : 'transparent',
    }}>
      <span style={{ fontSize: subtotal || total ? 13 : 12.5, fontWeight: total ? 800 : subtotal ? 700 : 400, color: subtotal || total ? tc.textPrimary : tc.textFaint }}>
        {indent > 0 && <span style={{ color: tc.textXXGhost }}>— </span>}
        {label}
      </span>
      <span style={{ fontSize: total ? 16 : subtotal ? 14 : 12.5, fontWeight: total ? 800 : subtotal ? 700 : 500, color, fontFamily: "'JetBrains Mono',monospace" }}>
        {negativa && value > 0 ? `(${formatCLP(value)})` : formatCLP(value)}
      </span>
    </div>
  )
}

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────
export default function F22({ data, currentYear, utmDic, initialTab, t, isDark, allData, onDataChange }) {
  const tc = t || DARK
  const regime = normalizarRegimen(data.regime)

  const UTM_DIC = utmDic || 0

  // ── Badge de cobertura F29 ─────────────────────────────────────
  const f29Bloqueados = (data.declaracionesF29 || []).filter(d => d.bloqueado).length

  // ── Calcular RLI desde datos del sistema ──────────────────────
  const calc = useMemo(() => {
    const ventas_reg     = (data.ventas_reg     || []).filter(v => v.estado === 'completada')
    const importaciones  = (data.importaciones  || []).filter(i => i.estado === 'recibido')
    const gastosManuales = data.gastos_manuales || []
    const declaraciones  = data.declaracionesF29 || []

    const ingresosVentas  = ventas_reg.reduce((a, v) => a + (v.ingresoNeto || 0), 0)
    const comisiones      = ventas_reg.reduce((a, v) => a + (v.comision || 0), 0)
    const ivaDebitoAnual  = ventas_reg.reduce((a, v) => a + (v.ivaDebito || 0), 0)
    const cmv             = ventas_reg.reduce((a, v) => a + (v.costo || 0), 0)
    const gastosFlete     = importaciones.reduce((a, i) => a + (i.fleteCLP || 0), 0)
    const gastosAduana    = importaciones.reduce((a, i) => a + (i.aduanaCLP || 0), 0)
    const gastosOtrosImp  = importaciones.reduce((a, i) => a + (i.otrosCLP || 0), 0)
    const gastosManualesT = gastosManuales.reduce((a, g) => a + (g.monto || 0), 0)
    // Honorarios pagados = gasto deducible RLI (Art. 31 N°1 LIR — monto bruto)
    const gastosHonorarios = (data.honorarios || []).reduce((a, h) => a + (h.monto || 0), 0)
    // Gastos operativos Art. 31 (solo deducibles para RLI)
    const gastosOperativosT = calcGastosOperativos(data, { soloDeducibles: true })

    // Nota: gastosFlete, gastosAduana y gastosOtrosImp son informativos —
    // ya están incluidos en CMV vía costoCPP (costoUnitario = totalCLP/unidades)
    const gastosOp = gastosManualesT + gastosHonorarios + gastosOperativosT
    const utilidadBruta = ingresosVentas - cmv

    // Ingreso diferido por cambio de régimen (Recuadro N°7)
    const ingresoDiferidoTotal = data.ingreso_diferido_total || 0
    const ingresoDiferidoAnios = data.ingreso_diferido_anios || 5
    const cuotaAnualIngDif = ingresoDiferidoTotal > 0
      ? Math.round(ingresoDiferidoTotal / ingresoDiferidoAnios)
      : 0

    const rli = utilidadBruta - gastosOp + cuotaAnualIngDif

    // Arrastre de pérdidas (Art. 31 N°3 LIR)
    const perdidaAcum = data.perdida_acumulada || 0
    const ipcVar = data.ipc_variacion || 0
    const arrastre = calcArrastrePerdidas(rli, perdidaAcum, ipcVar)
    const rliNeta = arrastre.rliDespuesAbsorcion

    const ppmRate  = tasaPPM(regime, 0, currentYear)
    const ppmAnual = declaraciones.reduce((a, d) => a + (d.ppm || 0), 0)
    const ppmCalc  = Math.round(ingresosVentas * ppmRate)

    // IDPC correcto por régimen (Circular N°53, AT2026)
    const idpc = calcIDPC(regime, rliNeta, currentYear)

    const utmDicUsed     = UTM_DIC
    // Base IGC del dueño: 14D8 = RLI atribuida; 14D3 = retiros efectivos; 14A = retiros
    const retirosDueno   = (data.retiros_dueno || []).reduce((a, r) => a + (r.monto || 0), 0)
    const rentaAtribuida = regime === '14d8' ? rliNeta : retirosDueno
    const igcCalc        = calcIGC(Math.max(0, rentaAtribuida), utmDicUsed)

    // Crédito IDPC contra el IGC del dueño:
    //   14D3: crédito total (100% integrado) = idpc × factor 0,142857
    //   14A:  crédito parcial = idpc × 65% (Art. 56 N°3, semi-integrado)
    //   14D8: sin crédito (empresa no pagó IDPC)
    // En 14D3 el sistema es 100% integrado: el IDPC pagado por la empresa
    // se acredita íntegramente contra el IGC del dueño.
    const factor = factorCreditoIDPC(regime)
    const creditoIDPC = factor === 1 ? idpc : Math.round(idpc * factor)

    const igcFinal = Math.max(0, (igcCalc?.impuesto || 0) - ppmAnual - creditoIDPC)

    // ── CPTS — Capital Propio Tributario Simplificado (Recuadro N°23, solo 14D8) ──
    const productos = data.productos || []
    const inventarioValorizado = productos.reduce((a, p) => a + ((p.stock || 0) * (p.costoCPP || p.costoUnitario || 0)), 0)
    const activosFijosValorLibro = (data.activos_fijos || []).reduce((a, af) => a + (af.valorLibro || 0), 0)
    const cajaAprox = Math.max(0, ingresosVentas - cmv - gastosOp)
    const totalActivos = inventarioValorizado + activosFijosValorLibro + cajaAprox

    const lastF29 = declaraciones.length > 0 ? declaraciones[declaraciones.length - 1] : null
    const ivaPorPagar = lastF29 ? Math.max(0, (lastF29.ivaDebito || 0) - (lastF29.ivaCredito || 0)) : 0
    const importacionesEnTransito = (data.importaciones || [])
      .filter(i => i.estado !== 'recibido')
      .reduce((a, i) => a + (i.totalCLP || i.costoTotalCLP || 0), 0)
    const totalPasivos = ivaPorPagar + importacionesEnTransito

    const cpts = totalActivos - totalPasivos

    return {
      ingresosVentas, comisiones, ivaDebitoAnual, cmv,
      gastosFlete, gastosAduana, gastosOtrosImp, gastosManualesT, gastosOperativosT,
      gastosOp, utilidadBruta, rli, idpc, ppmAnual, ppmCalc,
      rentaAtribuida, igcCalc, creditoIDPC, igcFinal,
      margenBruto: ingresosVentas > 0 ? (utilidadBruta / ingresosVentas * 100) : 0,
      margenNeto:  ingresosVentas > 0 ? (rli / ingresosVentas * 100) : 0,
      // CPTS
      inventarioValorizado, activosFijosValorLibro, cajaAprox, totalActivos,
      ivaPorPagar, importacionesEnTransito, totalPasivos, cpts,
      // Ingreso diferido
      ingresoDiferidoTotal, ingresoDiferidoAnios, cuotaAnualIngDif,
      // Arrastre de pérdidas
      rliNeta, arrastre, perdidaAcum, ipcVar,
    }
  }, [data, regime, UTM_DIC])

  // ── RAI / SAC — Registros de Rentas Empresariales ────────────
  const [editRAI, setEditRAI] = useState(false)
  const [editSAC, setEditSAC] = useState(false)
  const [editRAIVal, setEditRAIVal] = useState('')
  const [editSACVal, setEditSACVal] = useState('')
  const [editCapital, setEditCapital] = useState(false)
  const [editCapitalVal, setEditCapitalVal] = useState('')
  const [editREX, setEditREX] = useState(false)
  const [editREXVal, setEditREXVal] = useState('')
  const [editIngDifTotal, setEditIngDifTotal] = useState(false)
  const [editIngDifTotalVal, setEditIngDifTotalVal] = useState('')
  const [editIngDifAnios, setEditIngDifAnios] = useState(false)
  const [editIngDifAniosVal, setEditIngDifAniosVal] = useState('')

  const registros = useMemo(() => {
    if (regime === '14d8') return null

    const retirosDueno = (data.retiros_dueno || []).reduce((a, r) => a + (r.monto || 0), 0)

    // ── Saldo apertura: manual override → año anterior → 0 ──
    let raiAperturaAuto = 0
    let sacAperturaAuto = 0
    const prevData = allData?.[currentYear - 1]
    if (prevData && normalizarRegimen(prevData.regime) !== '14d8') {
      // Calcular RLI del año anterior
      const pv = (prevData.ventas_reg || []).filter(v => v.estado === 'completada')
      const pi = (prevData.importaciones || []).filter(i => i.estado === 'recibido')
      const pg = prevData.gastos_manuales || []
      const ph = prevData.honorarios || []
      const prevIngresos = pv.reduce((a, v) => a + (v.ingresoNeto || 0), 0)
      const prevCMV = pv.reduce((a, v) => a + (v.costo || 0), 0)
      // Flete/aduana/otros ya incluidos en CMV via costoCPP — no se suman como gastos
      const prevGastosManuales = pg.reduce((a, g) => a + (g.monto || 0), 0)
      const prevGastosHonorarios = ph.reduce((a, h) => a + (h.monto || 0), 0)
      const prevGastosOperativos = calcGastosOperativos(prevData, { soloDeducibles: true })
      const prevRLI = prevIngresos - prevCMV - prevGastosManuales - prevGastosHonorarios - prevGastosOperativos
      const prevIDPC = calcIDPC(prevData.regime, prevRLI, currentYear - 1)
      const prevRetiros = (prevData.retiros_dueno || []).reduce((a, r) => a + (r.monto || 0), 0)

      const prevRaiApertura = prevData.rai_apertura ?? 0
      const prevRai = calcRAI(prevRLI, prevIDPC, prevRetiros, prevRaiApertura)
      raiAperturaAuto = prevRai.raiCierre

      const prevSacApertura = prevData.sac_apertura ?? 0
      const prevSac = calcSAC(prevData.regime, prevIDPC, prevRai.retiroAfecto, prevRaiApertura, prevSacApertura, currentYear - 1)
      sacAperturaAuto = prevSac.sacCierre
    }

    const raiApertura = data.rai_apertura ?? raiAperturaAuto
    const sacApertura = data.sac_apertura ?? sacAperturaAuto
    const rexApertura = data.rex_apertura ?? 0
    const capitalAportado = data.capital_aportado ?? 0

    const rai = calcRAI(calc.rliNeta, calc.idpc, retirosDueno, raiApertura)
    const sac = calcSAC(regime, calc.idpc, rai.retiroAfecto, raiApertura, sacApertura, currentYear)
    const rex = calcREX(regime, retirosDueno, rai.retiroAfecto, rexApertura)

    return {
      ...rai, ...sac, ...rex, retirosDueno, capitalAportado,
      raiAperturaAuto, sacAperturaAuto,
      esManualRAI: data.rai_apertura != null,
      esManualSAC: data.sac_apertura != null,
      esManualREX: data.rex_apertura != null,
    }
  }, [data, calc, regime, allData, currentYear])

  const [vistaActiva, setVistaActiva] = useState(initialTab || 'empresa')

  const vistas = [
    { id: 'empresa',    label: 'F22 Empresa (EIRL)',  icon: Building2 },
    { id: 'dueño',      label: 'F22 Personal (Dueño)', icon: User },
    { id: 'registros',  label: 'RAI / SAC / REX',       icon: BookOpen },
  ]

  // ── Exportar F22 a PDF ─────────────────────────────────────────────
  const exportarPDF = () => {
    const empresa = data.empresa || {}
    const { doc, y: startY, pageW } = createJetPDF({
      title: 'Formulario 22 — Declaración Renta Anual',
      subtitle: `AT ${currentYear + 1} (Año comercial ${currentYear}) · ${labelRegimen(regime)}`,
      empresa,
      year: currentYear + 1,
    })

    // ── SECCIÓN 1: F22 EMPRESA ──
    doc.setFontSize(12)
    doc.setTextColor(30)
    doc.text('F22 Empresa (EIRL)', 14, startY)
    let y = startY + 7

    const empresaRows = [
      ['', 'Ingresos netos anuales', formatCLP(calc.ingresosVentas)],
      ['', 'Comisiones plataformas', `(${formatCLP(calc.comisiones)})`],
      ['', 'CMV (costo mercadería vendida)', `(${formatCLP(calc.cmv)})`],
      ['', 'UTILIDAD BRUTA', formatCLP(calc.utilidadBruta)],
      ['', 'Gastos deducibles operacionales', `(${formatCLP(calc.gastosOp)})`],
    ]
    if (calc.cuotaAnualIngDif > 0) {
      empresaRows.push(['', '+ Cuota ingreso diferido (Rec. N°7)', formatCLP(calc.cuotaAnualIngDif)])
    }
    if (calc.perdidaAcum > 0 || calc.arrastre.perdidaAbsorbida > 0) {
      empresaRows.push(['', `Pérdida acumulada anterior`, `(${formatCLP(calc.perdidaAcum)})`])
      empresaRows.push(['', 'Absorción de pérdida', formatCLP(calc.arrastre.perdidaAbsorbida)])
    }
    empresaRows.push(['', 'RENTA LÍQUIDA IMPONIBLE (RLI)', formatCLP(calc.rli)])
    empresaRows.push(['', `RLI neta (post arrastre pérdidas)`, formatCLP(calc.rliNeta)])
    empresaRows.push(['', '', ''])

    if (regime === '14d8') {
      empresaRows.push(['Cód.1600', 'Ingresos percibidos del ejercicio', formatCLP(calc.ingresosVentas + calc.comisiones)])
      empresaRows.push(['Cód.1619', 'Egresos pagados del ejercicio', formatCLP(calc.cmv + calc.gastosOp)])
      empresaRows.push(['Cód.1630', 'Base imponible (RLI determinada)', formatCLP(Math.max(0, calc.rli))])
      empresaRows.push(['Cód.1641', 'RLI atribuida al propietario', formatCLP(Math.max(0, calc.rli))])
      empresaRows.push(['Cód.1645', 'PPM puestos a disposición del propietario', formatCLP(calc.ppmAnual)])
      empresaRows.push(['', 'IDPC (no aplica — Régimen Transparente)', '$0'])
      empresaRows.push(['', 'TOTAL A PAGAR EMPRESA', '$0'])
    } else {
      empresaRows.push(['Cód.628', 'Ingresos de la explotación', formatCLP(calc.ingresosVentas + calc.comisiones)])
      empresaRows.push(['Cód.629', 'Costo de ventas', formatCLP(calc.cmv)])
      empresaRows.push(['Cód.630', 'Gastos de administración y ventas', formatCLP(calc.gastosOp)])
      empresaRows.push(['Cód.18', 'Renta Líquida Imponible (RLI)', formatCLP(Math.max(0, calc.rliNeta))])
      empresaRows.push(['Cód.40', `IDPC ${(tasaIDPC(regime, currentYear) * 100).toFixed(1)}%`, formatCLP(calc.idpc)])
      empresaRows.push(['Cód.67', 'PPM imputables al IDPC', formatCLP(calc.ppmAnual)])
      const difEmpresa = Math.max(0, calc.idpc - calc.ppmAnual)
      empresaRows.push(['', 'DIFERENCIA A PAGAR (IDPC − PPM)', formatCLP(difEmpresa)])
      if (calc.ppmAnual > calc.idpc) {
        empresaRows.push(['', 'PPM a devolver (excedente)', formatCLP(calc.ppmAnual - calc.idpc)])
      }
    }

    y = addTableToPDF(doc, {
      headers: ['Cód. SII', 'Concepto', 'Monto'],
      rows: empresaRows,
      startY: y,
      colWidths: [25, 110, 47],
      pageW,
    })

    // Indicadores empresa
    y += 3
    doc.setFontSize(9)
    doc.setTextColor(80)
    doc.text(`Margen bruto: ${calc.margenBruto.toFixed(1)}%  ·  Margen neto: ${calc.margenNeto.toFixed(1)}%`, 14, y)
    y += 8

    // ── SECCIÓN 2: F22 DUEÑO (IGC) ──
    const pageH = doc.internal.pageSize.getHeight()
    if (y + 40 > pageH - 20) { doc.addPage(); y = 20 }

    doc.setFontSize(12)
    doc.setTextColor(30)
    doc.text('F22 Personal del Dueño — Impuesto Global Complementario (IGC)', 14, y)
    y += 7

    const duenoRows = [
      ['', regime === '14d8' ? 'Renta atribuida (base IGC)' : 'Retiros efectivos del año', formatCLP(calc.rentaAtribuida)],
      ['', `Tramo IGC: ${((calc.igcCalc?.tramo?.tasa || 0) * 100).toFixed(1)}%`, `${(calc.igcCalc?.rentaUTA || 0).toFixed(1)} UTA`],
      ['Cód.170', 'IGC bruto (antes de créditos)', formatCLP(calc.igcCalc?.impuesto || 0)],
      ['Cód.36', 'Menos: PPM pagados en el año', `(${formatCLP(calc.ppmAnual)})`],
    ]
    if ((regime === '14d3' || regime === '14a') && calc.creditoIDPC > 0) {
      duenoRows.push([
        regime === '14d3' ? 'Lín.33' : 'Lín.33',
        `Menos: Crédito IDPC (${regime === '14d3' ? '100%' : '65%'} del pagado)`,
        `(${formatCLP(calc.creditoIDPC)})`,
      ])
    }
    duenoRows.push(['', '', ''])
    duenoRows.push(['', 'IGC NETO A PAGAR EN ABRIL', formatCLP(calc.igcFinal)])

    if (calc.igcFinal === 0 && (calc.ppmAnual + calc.creditoIDPC) > (calc.igcCalc?.impuesto || 0)) {
      const devolucion = Math.max(0, calc.ppmAnual + calc.creditoIDPC - (calc.igcCalc?.impuesto || 0))
      duenoRows.push(['', 'Devolución estimada al dueño', formatCLP(devolucion)])
    }

    y = addTableToPDF(doc, {
      headers: ['Cód. SII', 'Concepto', 'Monto'],
      rows: duenoRows,
      startY: y,
      colWidths: [25, 110, 47],
      pageW,
    })

    // ── SECCIÓN 3: GUÍA SII ──
    const stepsEmpresa = regime === '14d8'
      ? [
          'Ingresa a sii.cl con RUT de la empresa → Declaraciones y Pagos → F22',
          `Selecciona Año Tributario ${currentYear + 1}`,
          'Revisa la propuesta pre-llenada del SII',
          `Verifica Cód. 1600 (Ingresos): ${formatCLP(calc.ingresosVentas + calc.comisiones)}`,
          `Verifica Cód. 1641 (RLI atribuida): ${formatCLP(Math.max(0, calc.rli))}`,
          `Verifica Cód. 1645 (PPM disposición): ${formatCLP(calc.ppmAnual)}`,
          'Empresa no paga impuesto — acepta la propuesta ($0 a pagar)',
        ]
      : [
          'Ingresa a sii.cl con RUT de la empresa → Declaraciones y Pagos → F22',
          `Selecciona Año Tributario ${currentYear + 1}`,
          'Revisa la propuesta pre-llenada del SII',
          `Verifica Cód. 18 (RLI): ${formatCLP(Math.max(0, calc.rliNeta))}`,
          `Verifica Cód. 40 (IDPC ${(tasaIDPC(regime, currentYear) * 100).toFixed(1)}%): ${formatCLP(calc.idpc)}`,
          `Verifica Cód. 67 (PPM): ${formatCLP(calc.ppmAnual)}`,
          `Paga la diferencia IDPC − PPM = ${formatCLP(Math.max(0, calc.idpc - calc.ppmAnual))}`,
        ]
    const stepsPersonal = [
      'Ingresa a sii.cl con tu RUT personal → F22 Personal',
      'Revisa la propuesta: la renta atribuida/retiros ya viene pre-llenada',
      `Verifica base IGC: ${formatCLP(calc.rentaAtribuida)}`,
      `Verifica PPM abono: ${formatCLP(calc.ppmAnual)}`,
      ...(calc.creditoIDPC > 0 ? [`Verifica crédito IDPC: ${formatCLP(calc.creditoIDPC)}`] : []),
      calc.igcFinal > 0
        ? `Paga IGC neto de ${formatCLP(calc.igcFinal)} antes del 30 de abril ${currentYear + 1}`
        : `Solicita la devolución — el SII deposita en tu cuenta bancaria registrada`,
      `Plazo: 30 de abril ${currentYear + 1}`,
    ]

    y = addSIIGuide(doc, [
      '── DECLARAR F22 EMPRESA ──',
      ...stepsEmpresa,
      '',
      '── DECLARAR F22 PERSONAL (IGC) ──',
      ...stepsPersonal,
    ], y)

    finalizeAllPages(doc)
    downloadPDF(doc, `F22-AT${currentYear + 1}.pdf`)
  }

  return (
    <div>
      {/* Alerta UTM no disponible */}
      {!UTM_DIC && (
        <div style={{ background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: 10, padding: '10px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <AlertCircle size={13} color="#d9b45e" />
          <span style={{ fontSize: 12.5, color: isDark ? '#d9b45e' : '#92400e' }}>
            <strong>UTM no disponible</strong> — Los cálculos de IGC y tramos requieren la UTM de diciembre. Verifica tu conexión a Internet o espera a que se carguen los indicadores económicos.
          </span>
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 21, fontWeight: 800, color: tc.textPrimary, letterSpacing: -0.5, marginBottom: 4 }}>
            Formulario 22 — Declaración Renta Anual
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
            <p style={{ fontSize: 12.5, color: tc.textFaint, margin: 0 }}>
              AT {currentYear + 1} (Año comercial {currentYear}) · Plazo: 30 de abril {currentYear + 1} · {labelRegimen(regime)}
            </p>
            <span style={{
              padding: '2px 10px', borderRadius: 6, fontSize: 10, fontWeight: 700,
              background: f29Bloqueados === 12 ? 'rgba(46,158,107,0.1)' : f29Bloqueados > 0 ? 'rgba(245,158,11,0.1)' : 'rgba(6,182,212,0.1)',
              color: f29Bloqueados === 12 ? '#2e9e6b' : f29Bloqueados > 0 ? '#c9a14a' : '#1f8a9b',
            }}>
              {f29Bloqueados === 12 ? 'Basado en declaraciones oficiales' : f29Bloqueados > 0 ? `Estimación parcial: ${f29Bloqueados}/12 meses con F29` : 'Estimación del sistema'}
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button onClick={exportarPDF} style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8,
            background: 'rgba(46,158,107,0.1)', border: '1px solid rgba(46,158,107,0.25)',
            color: '#3fb985', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
            title="Exportar F22 a PDF"
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(46,158,107,0.18)'}
            onMouseLeave={e => e.currentTarget.style.background = 'rgba(46,158,107,0.1)'}>
            <FileText size={13} /> Exportar PDF
          </button>
        </div>
      </div>

      {/* Aviso legal */}
      <div style={{ background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.5)', border: `1px solid ${isDark ? 'rgba(245,158,11,0.15)' : '#fcd34d'}`, borderRadius: 10, padding: '10px 14px', marginBottom: 16, display: 'flex', gap: 9 }}>
        <Info size={13} color={isDark ? '#d9b45e' : '#b08431'} style={{ flexShrink: 0, marginTop: 1 }} />
        <div style={{ fontSize: 11.5, color: isDark ? '#d9b45e' : '#92400e', lineHeight: 1.65 }}>
          Este módulo es una <strong>proyección estimada</strong> basada en los datos ingresados al sistema.
          La declaración definitiva debe hacerse en el portal del SII (sii.cl) usando la propuesta oficial.
          Consulta con tu contador para ajustes por activo fijo, depreciación, y otros conceptos especiales.
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {vistas.map(({ id, label, icon: Ic }) => (
          <button key={id} onClick={() => setVistaActiva(id)} style={{
            display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 10,
            border: `1px solid ${vistaActiva === id ? tc.accentBorder : tc.border}`,
            background: vistaActiva === id ? tc.accentBg : tc.bgCard,
            color: vistaActiva === id ? tc.accentText : tc.textMuted,
            fontSize: 13, fontWeight: vistaActiva === id ? 700 : 400, cursor: 'pointer', transition: 'all .15s' }}>
            <Ic size={14} /> {label}
          </button>
        ))}
      </div>

      {/* ══ F22 EMPRESA ══ */}
      {vistaActiva === 'empresa' && (
        <>
          {/* KPIs empresa */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 13, marginBottom: 16 }}>
            {[
              { label: 'Ingresos netos anuales', val: calc.ingresosVentas, c: '#e07b39', icon: TrendingUp },
              { label: 'RLI / Utilidad neta',    val: calc.rli,            c: calc.rli >= 0 ? '#2e9e6b' : '#ef4444', icon: DollarSign },
              { label: regime === '14d8' ? 'IDPC (no aplica)' : `IDPC ${(tasaIDPC(regime,currentYear)*100).toFixed(1)}%`,
                val: calc.idpc, c: '#1f8a9b', icon: Shield },
              { label: 'PPM pagado en el año',   val: calc.ppmAnual,       c: '#c9a14a', icon: CheckCircle2 },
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
                  <div style={{ fontSize: 20, fontWeight: 800, color: i === 2 && regime === '14d8' ? tc.textFaint : tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>
                    {i === 2 && regime === '14d8' ? '$0' : formatCLP(k.val)}
                  </div>
                  {i === 2 && regime === '14d8' && (
                    <div style={{ fontSize: 10, color: '#3fb985', marginTop: 3 }}>✓ Sin IDPC en Régimen Transparente</div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Estado de resultados + explicación régimen */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: 14, marginBottom: 14 }}>

            {/* EE.RR. */}
            <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden' }}>
              <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Renta Líquida Imponible (RLI)</div>
                <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Base de cálculo — Año comercial {currentYear}</div>
              </div>
              <Fila label="INGRESOS OPERACIONALES" value={calc.ingresosVentas + calc.comisiones} subtotal t={tc} isDark={isDark} />
              <Fila label="Ventas brutas (inc. comisión)" value={calc.ingresosVentas + calc.comisiones} indent={1} t={tc} isDark={isDark} />
              <Fila label="Menos: Comisiones plataformas" value={calc.comisiones} indent={1} negativa t={tc} isDark={isDark} />
              <Fila label="Ingresos netos" value={calc.ingresosVentas} subtotal t={tc} isDark={isDark} />
              <Fila label="COSTO MERCADERÍA VENDIDA (CMV)" value={calc.cmv} subtotal negativa t={tc} isDark={isDark} />
              <Fila label="Costo de productos vendidos" value={calc.cmv} indent={1} negativa t={tc} isDark={isDark} />
              <Fila label="UTILIDAD BRUTA" value={calc.utilidadBruta} subtotal t={tc} isDark={isDark} />
              {calc.gastosOp > 0 && <>
                <Fila label="GASTOS DEDUCIBLES" value={calc.gastosOp} subtotal negativa t={tc} isDark={isDark} />
                {calc.gastosManualesT > 0 && <Fila label="Gastos manuales (legacy)" value={calc.gastosManualesT} indent={1} negativa t={tc} isDark={isDark} />}
                {calc.gastosOperativosT > 0 && <Fila label="Gastos operativos (Art. 31)" value={calc.gastosOperativosT} indent={1} negativa t={tc} isDark={isDark} />}
              </>}
              {(calc.gastosFlete > 0 || calc.gastosAduana > 0 || calc.gastosOtrosImp > 0) && (
                <div style={{ fontSize: 10, color: tc.textGhost, padding: '2px 0 4px 16px', fontStyle: 'italic' }}>
                  Costos de importación (flete {formatCLP(calc.gastosFlete)}, aduana {formatCLP(calc.gastosAduana)}, otros {formatCLP(calc.gastosOtrosImp)}) ya incluidos en CMV vía CPP
                </div>
              )}
              {calc.cuotaAnualIngDif > 0 && (
                <Fila label="+ Cuota ingreso diferido (Rec. N°7)" value={calc.cuotaAnualIngDif} subtotal highlight="#c9a14a" t={tc} isDark={isDark} />
              )}
              <Fila label="RENTA LÍQUIDA IMPONIBLE (RLI)" value={calc.rli} total t={tc} isDark={isDark} />

              {regime === '14d3' && (
                <>
                  <Fila label={`IDPC ${(tasaIDPC(regime,currentYear)*100).toFixed(1)}% sobre RLI`} value={calc.idpc} subtotal negativa t={tc} isDark={isDark} />
                  <Fila label="RESULTADO NETO EMPRESA" value={calc.rli - calc.idpc} total t={tc} isDark={isDark} />
                </>
              )}
            </div>

            {/* Explicación régimen */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>

              {/* Régimen info */}
              <div style={{ background: regime === '14d8'
                ? (isDark ? 'rgba(224,123,57,0.07)' : 'rgba(219,234,254,0.5)')
                : (isDark ? 'rgba(245,158,11,0.07)' : 'rgba(254,243,199,0.4)'),
                border: `1px solid ${regime === '14d8' ? (isDark ? 'rgba(224,123,57,0.2)' : '#bfdbfe') : (isDark ? 'rgba(245,158,11,0.2)' : '#fcd34d')}`,
                borderRadius: 14, padding: '16px 18px', flex: 1 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: regime === '14d8' ? tc.accentText : tc.yellow, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.8 }}>
                  {regime === '14d8' ? '🟦 Régimen Pro-Pyme Transparente' : regime === '14d3' ? '🟢 Régimen Pro-Pyme General 14D3' : '🟡 Semi-Integrado 14A'}
                </div>
                {regime === '14d8' ? (
                  <>
                    <p style={{ fontSize: 12, color: tc.textFaint, lineHeight: 1.7, marginBottom: 10 }}>
                      La empresa <strong style={{ color: tc.textPrimary }}>no paga IDPC</strong>. La RLI de <strong style={{ color: '#3fb985', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(calc.rli)}</strong> se atribuye directamente al dueño y él la declara en su F22 personal.
                    </p>
                    <div style={{ background: isDark ? 'rgba(46,158,107,0.08)' : 'rgba(209,250,229,0.5)', borderRadius: 9, padding: '10px 13px', border: `1px solid ${isDark ? 'rgba(46,158,107,0.2)' : '#6ee7b7'}` }}>
                      <div style={{ fontSize: 10.5, color: '#2e9e6b', fontWeight: 700, marginBottom: 6 }}>OBLIGACIÓN DEL F22 EMPRESA</div>
                      <div style={{ fontSize: 12, color: tc.textFaint, lineHeight: 1.6 }}>
                        Cód. 1600: Ingresos percibidos del ejercicio (Recuadro N°22)<br/>
                        Cód. 1641: RLI atribuida al propietario<br/>
                        Cód. 1645: PPM puestos a disposición del propietario (via DJ 1947)<br/>
                        <strong style={{ color: tc.textSecond }}>Resultado: $0 a pagar (sin IDPC)</strong>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <p style={{ fontSize: 12, color: tc.textFaint, lineHeight: 1.7, marginBottom: 10 }}>
                      {regime === '14d3'
                        ? <>La empresa paga <strong style={{ color: '#f87171' }}>IDPC {(tasaIDPC(regime,currentYear)*100).toFixed(1)}%</strong> = <strong style={{ fontFamily: "'JetBrains Mono',monospace", color: '#f87171' }}>{formatCLP(calc.idpc)}</strong>. El dueño tributa sobre sus <strong>retiros efectivos</strong>. El IDPC es <strong style={{ color: '#3fb985' }}>crédito 100%</strong> contra el IGC personal (sistema integrado).</>
                        : <>La empresa paga <strong style={{ color: '#f87171' }}>IDPC {(tasaIDPC(regime,currentYear)*100).toFixed(1)}%</strong> = <strong style={{ fontFamily: "'JetBrains Mono',monospace", color: '#f87171' }}>{formatCLP(calc.idpc)}</strong>. El dueño declara retiros y recibe <strong>crédito parcial 65%</strong> del IDPC pagado (Art. 56 N°3, semi-integrado).</>
                      }
                    </p>
                    <div style={{ background: isDark ? 'rgba(245,158,11,0.08)' : 'rgba(254,243,199,0.4)', borderRadius: 9, padding: '10px 13px', border: `1px solid ${isDark ? 'rgba(245,158,11,0.2)' : '#fcd34d'}` }}>
                      <div style={{ fontSize: 10.5, color: tc.yellow, fontWeight: 700, marginBottom: 6 }}>IDPC A PAGAR · CRÉDITO DISPONIBLE</div>
                      {[
                        ['RLI', formatCLP(calc.rli)],
                        [`× ${(tasaIDPC(regime,currentYear)*100).toFixed(1)}% IDPC`, formatCLP(calc.idpc)],
                        ['− PPM pagado', `(${formatCLP(calc.ppmAnual)})`],
                        ['= Diferencia a pagar', formatCLP(Math.max(0, calc.idpc - calc.ppmAnual))],
                        regime === '14d3'
                          ? ['→ Crédito del dueño (100% del IDPC)', `${formatCLP(calc.idpc)}`]
                          : [`→ Crédito del dueño (${Math.round(factorCreditoIDPC(regime)*100)}% del IDPC)`, `${formatCLP(Math.round(calc.idpc * factorCreditoIDPC(regime)))}`],
                      ].map(([k, v]) => (
                        <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: tc.textFaint, marginBottom: 3 }}>
                          <span>{k}</span><span style={{ fontFamily: "'JetBrains Mono',monospace", color: tc.textSecond }}>{v}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Indicadores */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {[
                  { label: 'Margen bruto', val: `${calc.margenBruto.toFixed(1)}%`, c: calc.margenBruto >= 40 ? '#3fb985' : calc.margenBruto >= 20 ? '#d9b45e' : '#f87171' },
                  { label: 'Margen neto',  val: `${calc.margenNeto.toFixed(1)}%`,  c: calc.margenNeto  >= 25 ? '#3fb985' : calc.margenNeto  >= 10 ? '#d9b45e' : '#f87171' },
                ].map(({ label, val, c }) => (
                  <div key={label} style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 10, padding: '12px 14px' }}>
                    <div style={{ fontSize: 10, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 }}>{label}</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: c, fontFamily: "'JetBrains Mono',monospace" }}>{val}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

        {/* ── Arrastre de Pérdidas Tributarias ── */}
        {(calc.perdidaAcum > 0 || calc.rli < 0) && (
          <Seccion titulo="Arrastre de Pérdidas Tributarias (Art. 31 N°3)" subtitulo={`Pérdidas acumuladas de ejercicios anteriores — Año comercial ${currentYear}`} defaultOpen={true} t={tc} isDark={isDark}
            badge={<span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 5, background: isDark ? 'rgba(239,68,68,0.12)' : 'rgba(254,226,226,0.7)', color: '#f87171', border: `1px solid ${isDark ? 'rgba(239,68,68,0.25)' : '#fca5a5'}` }}>Art.31 N°3</span>}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 14 }}>
              {[
                { label: 'Pérdida acumulada anterior', val: calc.perdidaAcum, c: '#f87171' },
                { label: `Reajuste IPC (${(calc.ipcVar * 100).toFixed(1)}%)`, val: Math.round(calc.perdidaAcum * calc.ipcVar), c: '#c9a14a' },
                { label: 'Absorción del ejercicio', val: calc.arrastre.perdidaAbsorbida, c: '#2e9e6b' },
                { label: 'Nuevo saldo pérdida', val: calc.arrastre.nuevaPerdidaAcumulada, c: calc.arrastre.nuevaPerdidaAcumulada > 0 ? '#f87171' : '#2e9e6b' },
              ].map((k, i) => (
                <div key={i} style={{ background: isDark ? '#060c1a' : '#f8fafc', border: `1px solid ${tc.border}`, borderRadius: 10, padding: '13px 15px' }}>
                  <div style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 9 }}>{k.label}</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: k.c, fontFamily: "'JetBrains Mono',monospace" }}>
                    {formatCLP(k.val)}
                  </div>
                </div>
              ))}
            </div>
            {calc.arrastre.hayPerdida ? (
              <div style={{ padding: '10px 14px', background: isDark ? 'rgba(239,68,68,0.06)' : 'rgba(254,226,226,0.4)', border: `1px solid ${isDark ? 'rgba(239,68,68,0.15)' : '#fca5a5'}`, borderRadius: 9, fontSize: 11.5, color: isDark ? '#f87171' : '#991b1b', lineHeight: 1.65 }}>
                <strong>Ejercicio con pérdida:</strong> La RLI negativa de <strong style={{ fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(Math.abs(calc.rli))}</strong> se suma a la pérdida acumulada.
                El nuevo saldo de <strong style={{ fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(calc.arrastre.nuevaPerdidaAcumulada)}</strong> se arrastra al ejercicio siguiente, reajustado por IPC.
                No hay IDPC a pagar en este ejercicio.
              </div>
            ) : (
              <div style={{ padding: '10px 14px', background: isDark ? 'rgba(46,158,107,0.06)' : 'rgba(209,250,229,0.4)', border: `1px solid ${isDark ? 'rgba(46,158,107,0.15)' : '#6ee7b7'}`, borderRadius: 9, fontSize: 11.5, color: isDark ? '#3fb985' : '#065f46', lineHeight: 1.65 }}>
                <strong>Absorción de pérdida:</strong> Se absorbieron <strong style={{ fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(calc.arrastre.perdidaAbsorbida)}</strong> de pérdida acumulada contra la utilidad del ejercicio.
                {calc.arrastre.nuevaPerdidaAcumulada > 0
                  ? <> Queda un saldo pendiente de <strong style={{ fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(calc.arrastre.nuevaPerdidaAcumulada)}</strong> para ejercicios futuros.</>
                  : <> La pérdida acumulada fue absorbida en su totalidad.</>
                }
                {' '}RLI neta para IDPC: <strong style={{ fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(calc.rliNeta)}</strong>.
              </div>
            )}
          </Seccion>
        )}

        {/* ── CPTS — Recuadro N°23 (solo 14D8) ── */}
        {regime === '14d8' && (
          <Seccion titulo="Capital Propio Tributario Simplificado (Recuadro N°23)" subtitulo={`Estimación CPTS — Año comercial ${currentYear}`} defaultOpen={false} t={tc} isDark={isDark}
            badge={<span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 5, background: isDark ? 'rgba(224,123,57,0.12)' : 'rgba(219,234,254,0.7)', color: isDark ? '#f0915a' : '#e07b39', border: `1px solid ${isDark ? 'rgba(224,123,57,0.25)' : '#bfdbfe'}` }}>14D8</span>}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
              {/* Activos */}
              <div style={{ background: isDark ? '#060c1a' : '#f8fafc', border: `1px solid ${tc.border}`, borderRadius: 10, padding: '14px 16px' }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#3fb985', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 }}>ACTIVOS</div>
                {[
                  { label: 'Inventario valorizado (stock × costoCPP)', val: calc.inventarioValorizado },
                  { label: 'Activos fijos valor libro', val: calc.activosFijosValorLibro },
                  { label: 'Caja aproximada (ingresos − costos − gastos)', val: calc.cajaAprox },
                ].map(({ label, val }) => (
                  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>
                    <span style={{ fontSize: 12, color: tc.textFaint }}>{label}</span>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: tc.textSecond, fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(val)}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0 0', marginTop: 4 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary }}>Total Activos</span>
                  <span style={{ fontSize: 14, fontWeight: 800, color: '#3fb985', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(calc.totalActivos)}</span>
                </div>
              </div>
              {/* Pasivos */}
              <div style={{ background: isDark ? '#060c1a' : '#f8fafc', border: `1px solid ${tc.border}`, borderRadius: 10, padding: '14px 16px' }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#f87171', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 }}>PASIVOS</div>
                {[
                  { label: 'IVA por pagar (último F29)', val: calc.ivaPorPagar },
                  { label: 'Importaciones en tránsito (cuentas por pagar)', val: calc.importacionesEnTransito },
                ].map(({ label, val }) => (
                  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>
                    <span style={{ fontSize: 12, color: tc.textFaint }}>{label}</span>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: tc.textSecond, fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(val)}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0 0', marginTop: 4 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary }}>Total Pasivos</span>
                  <span style={{ fontSize: 14, fontWeight: 800, color: '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(calc.totalPasivos)}</span>
                </div>
              </div>
            </div>
            {/* CPTS resultado */}
            <div style={{ background: calc.cpts >= 0 ? (isDark ? 'rgba(46,158,107,0.08)' : 'rgba(209,250,229,0.5)') : (isDark ? 'rgba(239,68,68,0.08)' : 'rgba(254,226,226,0.5)'), border: `1px solid ${calc.cpts >= 0 ? (isDark ? 'rgba(46,158,107,0.2)' : '#6ee7b7') : (isDark ? 'rgba(239,68,68,0.2)' : '#fca5a5')}`, borderRadius: 10, padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary }}>CPTS = Activos − Pasivos</div>
                <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Capital Propio Tributario Simplificado (Recuadro N°23 del F22)</div>
              </div>
              <div style={{ fontSize: 22, fontWeight: 800, color: calc.cpts >= 0 ? '#3fb985' : '#f87171', fontFamily: "'JetBrains Mono',monospace" }}>
                {formatCLP(calc.cpts)}
              </div>
            </div>
            <div style={{ marginTop: 10, padding: '9px 13px', background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.4)', border: `1px solid ${isDark ? 'rgba(245,158,11,0.15)' : '#fcd34d'}`, borderRadius: 8, fontSize: 11, color: isDark ? '#d9b45e' : '#92400e', lineHeight: 1.6 }}>
              <strong>Nota:</strong> Esta es una estimación basada en datos del sistema. El CPTS formal debe considerar la totalidad de activos y pasivos tributarios. Consulta con tu contador para el cálculo definitivo.
            </div>
          </Seccion>
        )}

        {/* ── INGRESO DIFERIDO — Recuadro N°7 (solo 14D8 con migración) ── */}
        {regime === '14d8' && calc.ingresoDiferidoTotal > 0 && (
          <Seccion titulo="Ingreso Diferido (Recuadro N°7)" subtitulo="Amortización por cambio de régimen tributario" defaultOpen={false} t={tc} isDark={isDark}
            badge={<span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 5, background: isDark ? 'rgba(245,158,11,0.12)' : 'rgba(254,243,199,0.7)', color: isDark ? '#d9b45e' : '#b45309', border: `1px solid ${isDark ? 'rgba(245,158,11,0.25)' : '#fcd34d'}` }}>Migración</span>}>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 14 }}>
              {[
                { label: 'Cód. 1363 — Saldo pendiente', val: calc.ingresoDiferidoTotal, c: '#c9a14a' },
                { label: 'Cód. 1364 — Cuota del ejercicio', val: calc.cuotaAnualIngDif, c: '#1f8a9b' },
                { label: 'Años restantes de amortización', val: calc.ingresoDiferidoAnios, c: '#e07b39', isCuenta: false },
              ].map(({ label, val, c, isCuenta = true }) => (
                <div key={label} style={{ background: isDark ? '#060c1a' : '#f8fafc', border: `1px solid ${tc.border}`, borderRadius: 10, padding: '13px 15px' }}>
                  <div style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 9 }}>{label}</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>
                    {isCuenta ? formatCLP(val) : `${val} año${val !== 1 ? 's' : ''}`}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ background: isDark ? '#060c1a' : '#f8fafc', border: `1px solid ${tc.border}`, borderRadius: 10, padding: '14px 16px', marginBottom: 14 }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 }}>DETALLE AMORTIZACIÓN</div>
              {[
                { label: 'Ingreso diferido original (total)', val: formatCLP(calc.ingresoDiferidoTotal) },
                { label: `Cuota anual (1/${calc.ingresoDiferidoAnios} del total)`, val: formatCLP(calc.cuotaAnualIngDif) },
                { label: 'Años de amortización', val: `${calc.ingresoDiferidoAnios} años` },
                { label: 'Efecto en RLI del ejercicio', val: `+${formatCLP(calc.cuotaAnualIngDif)}` },
              ].map(({ label, val }) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>
                  <span style={{ fontSize: 12, color: tc.textFaint }}>{label}</span>
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: tc.textSecond, fontFamily: "'JetBrains Mono',monospace" }}>{val}</span>
                </div>
              ))}
            </div>

            <div style={{ background: isDark ? 'rgba(31,138,155,0.06)' : 'rgba(238,242,255,0.4)', border: `1px solid ${isDark ? 'rgba(31,138,155,0.2)' : '#c7d2fe'}`, borderRadius: 10, padding: '12px 16px', marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: tc.textPrimary }}>Cód. 1370 — Crédito por ingreso diferido imputado</div>
                <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Si corresponde, el IDPC pagado en el régimen anterior genera un crédito proporcional a la cuota amortizada.</div>
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: tc.textMuted, fontFamily: "'JetBrains Mono',monospace" }}>Consultar contador</div>
            </div>

            <div style={{ padding: '9px 13px', background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.4)', border: `1px solid ${isDark ? 'rgba(245,158,11,0.15)' : '#fcd34d'}`, borderRadius: 8, fontSize: 11, color: isDark ? '#d9b45e' : '#92400e', lineHeight: 1.6 }}>
              <strong>Nota:</strong> Si migró desde otro régimen (14A o 14D3) al régimen Transparente (14D8), el ingreso diferido se amortiza en cuotas anuales que se agregan a la RLI. La cuota de <strong style={{ fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(calc.cuotaAnualIngDif)}</strong> ya está incluida en la RLI calculada arriba. Consulta con tu contador para determinar el crédito asociado (Cód. 1370) y los años restantes exactos.
            </div>
          </Seccion>
        )}

        {/* GUÍA F22 EMPRESA — sii.cl paso a paso */}
        <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden', marginTop: 14 }}>
          <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>📋 Guía — Cómo declarar el F22 Empresa en sii.cl</div>
            <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Plazo: 30 de abril {currentYear + 1} · AT {currentYear + 1} (año comercial {currentYear})</div>
          </div>
          <div style={{ padding: '14px 18px' }}>
            <div style={{ background: isDark ? 'rgba(46,158,107,0.06)' : 'rgba(209,250,229,0.4)', border: `1px solid ${isDark ? 'rgba(46,158,107,0.2)' : '#6ee7b7'}`, borderRadius: 9, padding: '10px 14px', marginBottom: 14, fontSize: 12, color: isDark ? '#3fb985' : '#065f46', lineHeight: 1.6 }}>
              <strong>Proceso:</strong> sii.cl → Declaraciones y Pagos → F22 → Año Tributario {currentYear + 1} → Propuesta del SII → Revisar y confirmar
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
              {[
                ...(regime === '14d8' ? [
                  { linea: 'Cód. 1600', campo: 'Ingresos percibidos del ejercicio', valor: formatCLP(calc.ingresosVentas + calc.comisiones), nota: 'Recuadro N°22 — Ingresos percibidos del año (ventas brutas con comisión)' },
                  { linea: 'Cód. 1619', campo: 'Egresos pagados del ejercicio', valor: formatCLP(calc.cmv + calc.gastosOp), nota: 'Recuadro N°22 — CMV + gastos deducibles pagados en el año' },
                  { linea: 'Cód. 1630', campo: 'Base imponible (RLI determinada)', valor: formatCLP(Math.max(0, calc.rli)), nota: 'Recuadro N°22 — Se atribuye al dueño, empresa no paga IDPC' },
                  { linea: 'Cód. 1641', campo: 'Renta Líquida Imponible', valor: formatCLP(Math.max(0, calc.rli)), nota: 'Recuadro N°22 — RLI atribuida al propietario (va al F22 personal)' },
                  { linea: 'Cód. 1645', campo: 'PPM puestos a disposición del propietario', valor: formatCLP(calc.ppmAnual), nota: 'Recuadro N°22 — PPM vía DJ 1947, se abona al IGC del dueño en abril' },
                ] : [
                  { linea: 'Cód. 628', campo: 'Ingresos de la explotación', valor: formatCLP(calc.ingresosVentas + calc.comisiones), nota: 'Recuadro N°20 — Ventas brutas totales del año (con comisión incluida)' },
                  { linea: 'Cód. 629', campo: 'Costo de ventas', valor: formatCLP(calc.cmv), nota: 'Recuadro N°20 — Costo de mercadería vendida (costo unitario × unidades)' },
                  { linea: 'Cód. 630', campo: 'Gastos de administración y ventas', valor: formatCLP(calc.gastosOp), nota: 'Recuadro N°20 — Flete, aduana, gastos manuales (arriendo, etc.)' },
                  { linea: 'Cód. 18', campo: 'Renta Líquida Imponible (RLI)', valor: formatCLP(Math.max(0, calc.rli)), nota: `Recuadro N°21 — Base del IDPC ${(tasaIDPC(regime,currentYear)*100).toFixed(1)}%` },
                  { linea: 'Cód. 40', campo: `IDPC ${(tasaIDPC(regime,currentYear)*100).toFixed(1)}%`, valor: formatCLP(calc.idpc), nota: `${regime === '14d3' ? 'ProPyme General: 12,5% AT2026-2027 (Circ.N°53). Crédito 100% para el dueño.' : 'Semi-Integrado: 27%. Crédito 65% para el dueño (Art.56 N°3).'}` },
                  { linea: 'Cód. 67', campo: 'PPM imputables al IDPC', valor: formatCLP(calc.ppmAnual), nota: 'PPM pagados en F29 durante el año — abono al IDPC' },
                ]),
                {
                  linea: 'TOTAL EMPRESA',
                  campo: regime === '14d8' ? 'Total a pagar empresa ($0)' : `Diferencia IDPC − PPM`,
                  valor: regime === '14d8' ? '$0' : formatCLP(Math.max(0, calc.idpc - calc.ppmAnual)),
                  nota: regime === '14d8'
                    ? '✅ Empresa no paga impuesto — el dueño declara la renta en su F22 personal'
                    : regime === '14d3'
                      ? `IDPC ${formatCLP(calc.idpc)} − PPM ${formatCLP(calc.ppmAnual)}. Recuerda: el IDPC es crédito total para el dueño.`
                      : `IDPC ${formatCLP(calc.idpc)} − PPM ${formatCLP(calc.ppmAnual)}. Crédito 65% disponible para el dueño.`,
                },
              ].map(({ linea, campo, valor, nota }) => (
                <div key={linea} style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 9, padding: '11px 14px', border: `1px solid ${tc.border}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 5 }}>
                    <div>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: tc.textGhost, letterSpacing: 0.8, textTransform: 'uppercase' }}>{linea}</span>
                      <div style={{ fontSize: 12, fontWeight: 600, color: tc.textPrimary, marginTop: 2 }}>{campo}</div>
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: tc.accentText, fontFamily: "'JetBrains Mono',monospace", textAlign: 'right' }}>{valor}</div>
                  </div>
                  <div style={{ fontSize: 11, color: tc.textFaint, lineHeight: 1.5 }}>{nota}</div>
                </div>
              ))}
            </div>
            <div style={{ padding: '11px 14px', background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.5)', border: `1px solid ${isDark ? 'rgba(245,158,11,0.2)' : '#fcd34d'}`, borderRadius: 9, fontSize: 11.5, color: isDark ? '#d9b45e' : '#92400e', lineHeight: 1.7 }}>
              <strong>⚠️ Pasos concretos:</strong><br/>
              1. El SII te generará una <strong>propuesta pre-llenada</strong> — revísala contra los valores de arriba<br/>
              2. En Régimen Transparente: acepta la propuesta (la empresa paga $0, el SII lo sabe)<br/>
              3. En Régimen General: verifica el IDPC y el abono de PPM, paga la diferencia<br/>
              4. Adjunta el <strong>Balance y Estado de Resultados</strong> (puedes descargarlos desde Contabilidad)
            </div>
          </div>
        </div>
      </>
      )}

      {/* ══ F22 DUEÑO (IGC) ══ */}
      {vistaActiva === 'dueño' && (
        <div>
          {/* Info */}
          <div style={{ background: isDark ? 'rgba(31,138,155,0.06)' : 'rgba(238,242,255,0.6)', border: `1px solid ${isDark ? 'rgba(31,138,155,0.2)' : '#c7d2fe'}`, borderRadius: 10, padding: '10px 14px', marginBottom: 16, display: 'flex', gap: 9 }}>
            <User size={13} color={isDark ? '#3ba9ba' : '#4f46e5'} style={{ flexShrink: 0, marginTop: 1 }} />
            <div style={{ fontSize: 11.5, color: isDark ? '#7fc3ce' : '#3730a3', lineHeight: 1.65 }}>
              <strong>F22 Personal del Dueño</strong> — Declaración del Impuesto Global Complementario (IGC) como persona natural.
              Se declara en <strong>abril {currentYear + 1}</strong> por las rentas del año {currentYear}.
              {regime === '14d8'
                ? ' En 14D8 Transparente: base IGC = RLI atribuida por la empresa (aunque no hayas retirado).'
                : regime === '14d3'
                  ? ' En 14D3 ProPyme General: base IGC = tus retiros efectivos. El IDPC pagado por la empresa es crédito 100% contra tu IGC.'
                  : ' En 14A Semi-Integrado: base IGC = retiros efectivos. Crédito IDPC parcial del 65% (Art.56 N°3 LIR).'}
            </div>
          </div>

          {/* Disclaimer IGC para 14D3/14A */}
          {regime !== '14d8' && (
            <div style={{ padding: '10px 14px', borderRadius: 10, background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.5)', border: `1px solid ${isDark ? 'rgba(245,158,11,0.2)' : '#fcd34d'}`, marginBottom: 14, display: 'flex', alignItems: 'flex-start', gap: 8 }}>
              <AlertCircle size={13} color={isDark ? '#d9b45e' : '#b45309'} style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ fontSize: 10.5, color: isDark ? '#d9b45e' : '#92400e', lineHeight: 1.6 }}>
                <strong>Estimacion:</strong> El IGC mostrado se basa en los retiros registrados en este sistema.
                El monto definitivo puede variar si tienes otros ingresos personales (honorarios, arriendos, dividendos).
                Los PPM se abonan automaticamente por el SII en tu propuesta de F22.
              </div>
            </div>
          )}

          {/* KPIs IGC */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 13, marginBottom: 16 }}>
            {[
              { label: regime === '14d8' ? 'Renta atribuida (base IGC)' : 'Retiros efectivos', val: calc.rentaAtribuida, c: '#1f8a9b', icon: User },
              { label: 'IGC calculado (bruto)', val: calc.igcCalc?.impuesto || 0, c: '#c9a14a', icon: Shield },
              { label: 'PPM abono al IGC', val: calc.ppmAnual, c: '#2e9e6b', icon: CheckCircle2 },
              { label: 'IGC a pagar en abril', val: calc.igcFinal, c: calc.igcFinal > 0 ? '#ef4444' : '#2e9e6b', icon: calc.igcFinal > 0 ? AlertCircle : CheckCircle2 },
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
                  <div style={{ fontSize: 20, fontWeight: 800, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(k.val)}</div>
                </div>
              )
            })}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: 14 }}>

            {/* Cálculo IGC detallado */}
            <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden' }}>
              <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Cálculo IGC — F22 Personal</div>
                <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Proyección AT {currentYear + 1} (renta año {currentYear})</div>
              </div>
              <Fila label="BASE IMPONIBLE IGC" value={calc.rentaAtribuida} subtotal t={tc} isDark={isDark} />
              <Fila label={regime === '14d8' ? 'RLI atribuida por la empresa' : 'Retiros efectivos del año'} value={calc.rentaAtribuida} indent={1} t={tc} isDark={isDark} />
              <Fila label={`Tramo IGC: ${((calc.igcCalc?.tramo?.tasa || 0) * 100).toFixed(1)}% sobre renta`} value={0} subtotal t={tc} isDark={isDark} />
              <Fila label="IGC bruto (antes de créditos)" value={calc.igcCalc?.impuesto || 0} subtotal t={tc} isDark={isDark} />
              <Fila label="Menos: PPM pagados en el año" value={calc.ppmAnual} indent={1} negativa t={tc} isDark={isDark} />
              {(regime === '14d3' || regime === '14a') && calc.creditoIDPC > 0 && (
                <Fila label={`Menos: Crédito IDPC (${regime === '14d3' ? '100%' : '65%'} del pagado)`} value={calc.creditoIDPC} indent={1} negativa t={tc} isDark={isDark} />
              )}
              <Fila label="IGC NETO A PAGAR EN ABRIL" value={calc.igcFinal} total t={tc} isDark={isDark} />

              <div style={{ padding: '12px 18px', background: isDark ? 'rgba(31,138,155,0.05)' : 'rgba(238,242,255,0.4)', borderTop: `1px solid ${tc.borderFaint}` }}>
                <div style={{ fontSize: 11, color: isDark ? '#7fc3ce' : '#4338ca', lineHeight: 1.6 }}>
                  📅 Plazo: <strong>30 de abril {currentYear + 1}</strong> — Declarar en sii.cl con RUT personal.
                  {calc.igcFinal === 0 && <> · <span style={{ color: '#3fb985' }}>Los PPM cubrirán el IGC completo.</span></>}
                </div>
              </div>
            </div>

            {/* Tabla tramos IGC */}
            <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden' }}>
              <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Tramos IGC {currentYear}</div>
                <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Escala progresiva — UTA = UTM dic × 12 = ${(UTM_DIC * 12).toLocaleString('de-DE')}</div>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                      {['Renta (UTM)', 'Tasa', 'Tramo actual'].map(h => (
                        <th key={h} style={{ padding: '8px 14px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, textAlign: 'left', background: isDark ? '#06101e' : '#f8fafc' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {TRAMOS_IGC_UTA.map((tr, i) => {
                      const esActual = (calc.igcCalc?.rentaUTA || 0) >= tr.desde && (calc.igcCalc?.rentaUTA || 0) < tr.hasta
                      return (
                        <tr key={i}
                          style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}`, background: esActual ? (isDark ? 'rgba(31,138,155,0.1)' : 'rgba(238,242,255,0.6)') : 'transparent' }}>
                          <td style={{ padding: '8px 14px', fontSize: 12, color: tc.textFaint, fontFamily: "'JetBrains Mono',monospace" }}>
                            {tr.desde} — {tr.hasta === Infinity ? '∞' : tr.hasta}
                          </td>
                          <td style={{ padding: '8px 14px', fontSize: 13, fontWeight: esActual ? 800 : 500, color: esActual ? '#3ba9ba' : tc.textMuted, fontFamily: "'JetBrains Mono',monospace" }}>
                            {(tr.tasa * 100).toFixed(0)}%
                          </td>
                          <td style={{ padding: '8px 14px' }}>
                            {esActual && (
                              <span style={{ fontSize: 11, background: 'rgba(31,138,155,0.15)', border: '1px solid rgba(31,138,155,0.3)', color: '#3ba9ba', padding: '2px 8px', borderRadius: 5, fontWeight: 700 }}>
                                ← Tu tramo
                              </span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div style={{ padding: '10px 14px', borderTop: `1px solid ${tc.borderFaint}`, fontSize: 11, color: tc.textFaint }}>
                Renta actual: <strong style={{ fontFamily: "'JetBrains Mono',monospace", color: tc.textSecond }}>{(calc.igcCalc?.rentaUTA || 0).toFixed(1)} UTA</strong> — Tasa marginal: <strong style={{ color: '#3ba9ba', fontFamily: "'JetBrains Mono',monospace" }}>{((calc.igcCalc?.tramo?.tasa || 0) * 100).toFixed(1)}%</strong>
              </div>
            </div>
          </div>

          {/* GUÍA IGC PERSONAL — sii.cl */}
          <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden', marginTop: 14 }}>
            <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>📋 Guía — Cómo declarar el F22 Personal (IGC) en sii.cl</div>
              <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Plazo: 30 de abril {currentYear + 1} · Con tu RUT personal</div>
            </div>
            <div style={{ padding: '14px 18px' }}>
              <div style={{ background: isDark ? 'rgba(31,138,155,0.06)' : 'rgba(238,242,255,0.4)', border: `1px solid ${isDark ? 'rgba(31,138,155,0.2)' : '#c7d2fe'}`, borderRadius: 9, padding: '10px 14px', marginBottom: 14, fontSize: 12, color: isDark ? '#7fc3ce' : '#3730a3', lineHeight: 1.6 }}>
                <strong>Proceso:</strong> sii.cl → F22 Personal → Propuesta del SII → Revisar → Confirmar o corregir
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
                {[
                  { linea: 'Cód. 104', campo: regime === '14d8' ? 'Rentas atribuidas de empresas' : 'Retiros de empresas', valor: formatCLP(Math.max(0, calc.rentaAtribuida)), nota: regime === '14d8' ? 'La RLI de tu EIRL que el SII atribuye a ti como dueño' : 'Los retiros efectivos que hiciste durante el año' },
                  { linea: regime === '14d8' ? 'Cód. 1545' : 'Cód. 108', campo: 'Base imponible IGC', valor: formatCLP(Math.max(0, calc.rentaAtribuida)), nota: regime === '14d8' ? 'Base imponible IGC del Recuadro N°22 (renta atribuida)' : 'El SII la calcula sumando todas tus rentas (si solo tienes la empresa, es la misma cifra)' },
                  { linea: 'Cód. 170', campo: `IGC determinado — tramo ${((calc.igcCalc?.tramo?.tasa||0)*100).toFixed(0)}%`, valor: formatCLP(calc.igcCalc?.impuesto || 0), nota: 'Impuesto calculado según la escala progresiva — el SII lo calcula automáticamente' },
                  { linea: 'Cód. 36', campo: 'PPM imputables al IGC del dueño', valor: formatCLP(calc.ppmAnual), nota: 'Los PPM mensuales que pagaste durante el año se abonan aquí automáticamente' },
                  ...(regime === '14d8' ? [{ linea: 'Cód. 1645', campo: 'PPM vía DJ 1947 (atribuidos por la empresa)', valor: formatCLP(calc.ppmAnual), nota: '14D8: PPM puestos a disposición del propietario mediante Declaración Jurada 1947' }] : []),
                  ...(regime === '14d3' ? [{ linea: 'Línea 33', campo: 'Crédito IDPC (100% — integrado total)', valor: formatCLP(calc.creditoIDPC), nota: 'ProPyme General: el IDPC pagado por tu empresa se acredita íntegramente contra tu IGC personal' }] : []),
                  ...(regime === '14a'  ? [{ linea: 'Línea 33', campo: 'Crédito IDPC (65% — semi-integrado)', valor: formatCLP(calc.creditoIDPC), nota: 'Semi-Integrado: solo el 65% del IDPC pagado por la empresa es crédito para tu IGC (Art. 56 N°3)' }] : []),
                  { linea: 'RESULTADO', campo: calc.igcFinal > 0 ? 'Saldo IGC a pagar' : 'Devolución a tu cuenta', valor: calc.igcFinal > 0 ? formatCLP(calc.igcFinal) : `${formatCLP(Math.max(0, calc.ppmAnual + calc.creditoIDPC - (calc.igcCalc?.impuesto||0)))} (te devuelven)`, nota: calc.igcFinal > 0 ? '⚠️ Paga antes del 30 de abril — por transferencia en el mismo portal sii.cl' : '✅ El SII deposita la devolución en tu cuenta bancaria registrada' },
                ].map(({ linea, campo, valor, nota }) => (
                  <div key={linea} style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 9, padding: '11px 14px', border: `1px solid ${tc.border}` }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 5 }}>
                      <div>
                        <span style={{ fontSize: 10.5, fontWeight: 800, color: tc.textGhost, letterSpacing: 0.8, textTransform: 'uppercase' }}>{linea}</span>
                        <div style={{ fontSize: 12, fontWeight: 600, color: tc.textPrimary, marginTop: 2 }}>{campo}</div>
                      </div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: '#3ba9ba', fontFamily: "'JetBrains Mono',monospace", textAlign: 'right' }}>{valor}</div>
                    </div>
                    <div style={{ fontSize: 11, color: tc.textFaint, lineHeight: 1.5 }}>{nota}</div>
                  </div>
                ))}
              </div>
              <div style={{ padding: '11px 14px', background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.5)', border: `1px solid ${isDark ? 'rgba(245,158,11,0.2)' : '#fcd34d'}`, borderRadius: 9, fontSize: 11.5, color: isDark ? '#d9b45e' : '#92400e', lineHeight: 1.7 }}>
                <strong>💡 Consejo práctico:</strong> El SII genera una propuesta pre-llenada que incluye lo que las empresas declararon en tu nombre. En Transparente, la propuesta ya vendrá con la renta atribuida. Revisa que coincida con los valores de arriba. Si es correcto, solo acepta y paga (o cobra la devolución).
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ REGISTROS RAI / SAC ══ */}
      {vistaActiva === 'registros' && (
        <div>
          {regime === '14d8' ? (
            /* 14D8 Transparente — RAI/SAC no aplican */
            <div style={{ background: isDark ? 'rgba(224,123,57,0.07)' : 'rgba(219,234,254,0.5)', border: `1px solid ${isDark ? 'rgba(224,123,57,0.2)' : '#bfdbfe'}`, borderRadius: 14, padding: '20px 22px' }}>
              <div style={{ display: 'flex', gap: 11, alignItems: 'flex-start' }}>
                <Info size={16} color={isDark ? '#f0915a' : '#e07b39'} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: tc.textPrimary, marginBottom: 8 }}>RAI y SAC no aplican en Régimen Transparente (14D8)</div>
                  <div style={{ fontSize: 12.5, color: tc.textFaint, lineHeight: 1.7 }}>
                    En el régimen Pro-Pyme Transparente, <strong style={{ color: tc.textSecond }}>toda la RLI se atribuye directamente al dueño</strong> en el mismo ejercicio, sin necesidad de registros de rentas empresariales.
                    La empresa no paga IDPC, por lo que no existe crédito que acumular en el SAC. Los retiros del dueño no tienen efecto tributario adicional — el impuesto se paga sobre la renta atribuida (RLI), independiente de cuánto se retire.
                  </div>
                  <div style={{ marginTop: 12, padding: '10px 14px', background: isDark ? 'rgba(46,158,107,0.08)' : 'rgba(209,250,229,0.5)', border: `1px solid ${isDark ? 'rgba(46,158,107,0.2)' : '#6ee7b7'}`, borderRadius: 9 }}>
                    <div style={{ fontSize: 11.5, color: isDark ? '#3fb985' : '#065f46', lineHeight: 1.6 }}>
                      <strong>Ventaja:</strong> Al no llevar RAI/SAC, la carga administrativa es mínima. Si cambias a régimen 14D3 o 14A, estos registros se activarán automáticamente.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* 14D3 o 14A — Mostrar RAI/SAC */
            <>
              {/* Info banner */}
              <div style={{ background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,243,199,0.5)', border: `1px solid ${isDark ? 'rgba(245,158,11,0.15)' : '#fcd34d'}`, borderRadius: 10, padding: '10px 14px', marginBottom: 16, display: 'flex', gap: 9 }}>
                <BookOpen size={13} color={isDark ? '#d9b45e' : '#b08431'} style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ fontSize: 11.5, color: isDark ? '#d9b45e' : '#92400e', lineHeight: 1.65 }}>
                  <strong>Registros de Rentas Empresariales (RRE)</strong> — Art. 14 LIR. Obligatorios para régimen {regime === '14d3' ? 'Pro-Pyme General (14D3)' : 'Semi-Integrado (14A)'}.
                  Controlan la tributación de los retiros del dueño y los créditos IDPC disponibles.
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>

                {/* ── REGISTRO RAI ── */}
                <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden' }}>
                  <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>RAI — Rentas Afectas a Impuestos</div>
                      <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Utilidades acumuladas pendientes de tributación — Año {currentYear}</div>
                    </div>
                  </div>

                  {/* Saldo inicial RAI */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 16px', borderBottom: `1px solid ${tc.borderFaint}`, background: isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)' }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary }}>SALDO INICIAL RAI</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {editRAI ? (
                        <>
                          <input value={editRAIVal} onChange={e => setEditRAIVal(e.target.value)} placeholder="0"
                            style={{ width: 120, padding: '4px 8px', borderRadius: 6, border: `1px solid ${tc.accentBorder}`, background: tc.bgInput || tc.bgCard, color: tc.textPrimary, fontSize: 13, fontFamily: "'JetBrains Mono',monospace", textAlign: 'right' }}
                            onKeyDown={e => { if (e.key === 'Enter') { const v = parseInt(editRAIVal) || 0; onDataChange?.({ ...data, rai_apertura: v }); setEditRAI(false) } if (e.key === 'Escape') setEditRAI(false) }}
                            autoFocus />
                          <button onClick={() => { const v = parseInt(editRAIVal) || 0; onDataChange?.({ ...data, rai_apertura: v }); setEditRAI(false) }}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2 }}><Save size={12} color="#3fb985" /></button>
                          <button onClick={() => setEditRAI(false)}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2 }}><X size={12} color={tc.textFaint} /></button>
                        </>
                      ) : (
                        <>
                          <span style={{ fontSize: 14, fontWeight: 700, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>
                            {formatCLP(registros?.raiApertura || 0)}
                          </span>
                          {registros?.esManualRAI && <span style={{ fontSize: 8.5, color: tc.textXGhost, background: isDark ? '#0a1525' : '#f1f5f9', padding: '1px 5px', borderRadius: 4 }}>manual</span>}
                          <button onClick={() => { setEditRAIVal(String(registros?.raiApertura || 0)); setEditRAI(true) }}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2 }}><Edit3 size={11} color={tc.textGhost} /></button>
                        </>
                      )}
                    </div>
                  </div>

                  <Fila label="+ RLI del ejercicio" value={calc.rli} indent={1} t={tc} isDark={isDark} />
                  <Fila label={`- IDPC del ejercicio (${(tasaIDPC(regime, currentYear) * 100).toFixed(1)}%)`} value={calc.idpc} indent={1} negativa t={tc} isDark={isDark} />
                  <Fila label="- Retiros del dueño" value={registros?.retirosDueno || 0} indent={1} negativa t={tc} isDark={isDark} />
                  <Fila label="SALDO FINAL RAI" value={registros?.raiCierre || 0} total t={tc} isDark={isDark} />

                  {/* Indicador de salud RAI */}
                  <div style={{ padding: '10px 16px', borderTop: `1px solid ${tc.borderFaint}` }}>
                    {(registros?.raiCierre || 0) > 0 ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <CheckCircle2 size={13} color="#3fb985" />
                        <span style={{ fontSize: 11.5, color: '#3fb985', fontWeight: 600 }}>Utilidades retenidas en la empresa — {formatCLP(registros.raiCierre)}</span>
                      </div>
                    ) : (registros?.raiCierre || 0) === 0 ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <Info size={13} color={isDark ? '#d9b45e' : '#b08431'} />
                        <span style={{ fontSize: 11.5, color: isDark ? '#d9b45e' : '#b08431', fontWeight: 600 }}>Sin utilidades retenidas — todo fue retirado o tributado</span>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <AlertCircle size={13} color="#f87171" />
                        <span style={{ fontSize: 11.5, color: '#f87171', fontWeight: 600 }}>Sobre-retirado — retiros exceden utilidades acumuladas</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* ── REGISTRO SAC ── */}
                <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden' }}>
                  <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>SAC — Saldo Acumulado de Créditos</div>
                      <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Créditos IDPC disponibles para el dueño — Año {currentYear}</div>
                    </div>
                    <span style={{
                      fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 6,
                      background: regime === '14d3' ? (isDark ? 'rgba(46,158,107,0.12)' : 'rgba(209,250,229,0.7)') : (isDark ? 'rgba(245,158,11,0.12)' : 'rgba(254,243,199,0.7)'),
                      color: regime === '14d3' ? '#3fb985' : (isDark ? '#d9b45e' : '#b45309'),
                      border: `1px solid ${regime === '14d3' ? (isDark ? 'rgba(46,158,107,0.25)' : '#6ee7b7') : (isDark ? 'rgba(245,158,11,0.25)' : '#fcd34d')}`,
                    }}>
                      {regime === '14d3' ? '100% Integrado' : 'Con restitución 35%'}
                    </span>
                  </div>

                  {/* Saldo inicial SAC */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 16px', borderBottom: `1px solid ${tc.borderFaint}`, background: isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)' }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary }}>SALDO INICIAL SAC</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {editSAC ? (
                        <>
                          <input value={editSACVal} onChange={e => setEditSACVal(e.target.value)} placeholder="0"
                            style={{ width: 120, padding: '4px 8px', borderRadius: 6, border: `1px solid ${tc.accentBorder}`, background: tc.bgInput || tc.bgCard, color: tc.textPrimary, fontSize: 13, fontFamily: "'JetBrains Mono',monospace", textAlign: 'right' }}
                            onKeyDown={e => { if (e.key === 'Enter') { const v = parseInt(editSACVal) || 0; onDataChange?.({ ...data, sac_apertura: v }); setEditSAC(false) } if (e.key === 'Escape') setEditSAC(false) }}
                            autoFocus />
                          <button onClick={() => { const v = parseInt(editSACVal) || 0; onDataChange?.({ ...data, sac_apertura: v }); setEditSAC(false) }}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2 }}><Save size={12} color="#3fb985" /></button>
                          <button onClick={() => setEditSAC(false)}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2 }}><X size={12} color={tc.textFaint} /></button>
                        </>
                      ) : (
                        <>
                          <span style={{ fontSize: 14, fontWeight: 700, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>
                            {formatCLP(registros?.sacApertura || 0)}
                          </span>
                          {registros?.esManualSAC && <span style={{ fontSize: 8.5, color: tc.textXGhost, background: isDark ? '#0a1525' : '#f1f5f9', padding: '1px 5px', borderRadius: 4 }}>manual</span>}
                          <button onClick={() => { setEditSACVal(String(registros?.sacApertura || 0)); setEditSAC(true) }}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2 }}><Edit3 size={11} color={tc.textGhost} /></button>
                        </>
                      )}
                    </div>
                  </div>

                  <Fila label={`+ IDPC pagado en el ejercicio (${(tasaIDPC(regime, currentYear) * 100).toFixed(1)}%)`} value={calc.idpc} indent={1} t={tc} isDark={isDark} />
                  <Fila label="- Créditos imputados a retiros" value={registros?.creditoUsado || 0} indent={1} negativa t={tc} isDark={isDark} />
                  <Fila label="SALDO DISPONIBLE SAC" value={registros?.sacCierre || 0} total t={tc} isDark={isDark} />

                  {/* Factor de crédito */}
                  <div style={{ padding: '10px 16px', borderTop: `1px solid ${tc.borderFaint}`, fontSize: 11.5, color: tc.textFaint }}>
                    Factor crédito: <strong style={{ fontFamily: "'JetBrains Mono',monospace", color: tc.textSecond }}>
                      {(registros?.factorCredito || 0).toFixed(6)}
                    </strong>
                    {regime === '14d3'
                      ? <span> — {(tasaIDPC(regime, currentYear) * 100).toFixed(1)}% / {((1 - tasaIDPC(regime, currentYear)) * 100).toFixed(1)}% (integrado total)</span>
                      : <span> — Crédito 65% del IDPC pagado (Art. 56 N°3 LIR)</span>
                    }
                  </div>
                </div>
              </div>

              {/* ── RESUMEN TRIBUTARIO DE RETIROS ── */}
              <Seccion titulo="Resumen tributario de retiros" subtitulo={`Tratamiento fiscal de los retiros del dueño — Año ${currentYear}`} defaultOpen={true} t={tc} isDark={isDark}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
                  {[
                    { label: 'Total retiros del año', val: registros?.retirosDueno || 0, c: '#1f8a9b', icon: DollarSign },
                    { label: 'Retiros desde RAI (afectos IGC)', val: registros?.retiroAfecto || 0, c: '#c9a14a', icon: AlertCircle },
                    { label: 'Retiros desde REX (exentos)', val: registros?.retiroREX || 0, c: '#2e9e6b', icon: CheckCircle2 },
                    { label: 'Crédito IDPC disponible', val: registros?.creditoUsado || 0, c: '#e07b39', icon: Shield },
                  ].map((k, i) => {
                    const Ic = k.icon
                    return (
                      <div key={i} style={{ background: isDark ? '#060c1a' : '#f8fafc', border: `1px solid ${tc.border}`, borderRadius: 10, padding: '13px 15px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 9 }}>
                          <span style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8 }}>{k.label}</span>
                          <div style={{ width: 24, height: 24, borderRadius: 6, background: `${k.c}14`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Ic size={12} color={k.c} />
                          </div>
                        </div>
                        <div style={{ fontSize: 18, fontWeight: 800, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>
                          {formatCLP(k.val)}
                        </div>
                      </div>
                    )
                  })}
                </div>
                <div style={{ marginTop: 12, padding: '10px 14px', background: isDark ? 'rgba(31,138,155,0.06)' : 'rgba(238,242,255,0.4)', border: `1px solid ${isDark ? 'rgba(31,138,155,0.2)' : '#c7d2fe'}`, borderRadius: 9, fontSize: 11.5, color: isDark ? '#7fc3ce' : '#3730a3', lineHeight: 1.65 }}>
                  {regime === '14d3'
                    ? <><strong>14D3 — Integrado total:</strong> Los retiros desde RAI tributan con IGC. El IDPC pagado por la empresa es crédito 100% contra el IGC del dueño. Los retiros que excedan el RAI provienen del REX y están exentos.</>
                    : <><strong>14A — Semi-integrado:</strong> Los retiros desde RAI tributan con IGC. Solo el 65% del IDPC es crédito para el dueño (Art. 56 N°3). El 35% restante debe restituirse como impuesto adicional.</>
                  }
                </div>
              </Seccion>

              {/* ── CAPITAL APORTADO Y REX (colapsado) ── */}
              <Seccion titulo="Capital aportado y REX" subtitulo="Datos complementarios para el cálculo formal del RAI" defaultOpen={false} t={tc} isDark={isDark}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  {/* Capital aportado */}
                  <div style={{ background: isDark ? '#060c1a' : '#f8fafc', border: `1px solid ${tc.border}`, borderRadius: 10, padding: '14px 16px' }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }}>Capital aportado por el dueño</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {editCapital ? (
                        <>
                          <input value={editCapitalVal} onChange={e => setEditCapitalVal(e.target.value)} placeholder="0"
                            style={{ flex: 1, padding: '6px 10px', borderRadius: 7, border: `1px solid ${tc.accentBorder}`, background: tc.bgInput || tc.bgCard, color: tc.textPrimary, fontSize: 14, fontFamily: "'JetBrains Mono',monospace" }}
                            onKeyDown={e => { if (e.key === 'Enter') { onDataChange?.({ ...data, capital_aportado: parseInt(editCapitalVal) || 0 }); setEditCapital(false) } if (e.key === 'Escape') setEditCapital(false) }}
                            autoFocus />
                          <button onClick={() => { onDataChange?.({ ...data, capital_aportado: parseInt(editCapitalVal) || 0 }); setEditCapital(false) }}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}><Save size={13} color="#3fb985" /></button>
                          <button onClick={() => setEditCapital(false)}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}><X size={13} color={tc.textFaint} /></button>
                        </>
                      ) : (
                        <>
                          <span style={{ fontSize: 18, fontWeight: 800, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>
                            {formatCLP(registros?.capitalAportado || 0)}
                          </span>
                          <button onClick={() => { setEditCapitalVal(String(registros?.capitalAportado || 0)); setEditCapital(true) }}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}><Edit3 size={12} color={tc.textGhost} /></button>
                        </>
                      )}
                    </div>
                    <div style={{ fontSize: 10.5, color: tc.textFaint, marginTop: 6, lineHeight: 1.5 }}>
                      Capital inicial aportado al constituir la EIRL. Referencial para el cálculo del CPT.
                    </div>
                  </div>

                  {/* REX */}
                  <div style={{ background: isDark ? '#060c1a' : '#f8fafc', border: `1px solid ${tc.border}`, borderRadius: 10, padding: '14px 16px' }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }}>REX — Rentas Exentas e Ingresos No Renta</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {editREX ? (
                        <>
                          <input value={editREXVal} onChange={e => setEditREXVal(e.target.value)} placeholder="0"
                            style={{ flex: 1, padding: '6px 10px', borderRadius: 7, border: `1px solid ${tc.accentBorder}`, background: tc.bgInput || tc.bgCard, color: tc.textPrimary, fontSize: 14, fontFamily: "'JetBrains Mono',monospace" }}
                            onKeyDown={e => { if (e.key === 'Enter') { onDataChange?.({ ...data, rex_apertura: parseInt(editREXVal) || 0 }); setEditREX(false) } if (e.key === 'Escape') setEditREX(false) }}
                            autoFocus />
                          <button onClick={() => { onDataChange?.({ ...data, rex_apertura: parseInt(editREXVal) || 0 }); setEditREX(false) }}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}><Save size={13} color="#3fb985" /></button>
                          <button onClick={() => setEditREX(false)}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}><X size={13} color={tc.textFaint} /></button>
                        </>
                      ) : (
                        <>
                          <span style={{ fontSize: 18, fontWeight: 800, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>
                            {formatCLP(registros?.rexApertura || 0)}
                          </span>
                          <button onClick={() => { setEditREXVal(String(registros?.rexApertura || 0)); setEditREX(true) }}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}><Edit3 size={12} color={tc.textGhost} /></button>
                        </>
                      )}
                    </div>
                    <div style={{ fontSize: 10.5, color: tc.textFaint, marginTop: 6, lineHeight: 1.5 }}>
                      Para EIRL pequeñas, el REX suele ser $0 salvo ingresos no renta específicos (ej. indemnizaciones, seguros).
                    </div>
                    {/* Movimiento REX del año */}
                    {(registros?.retiroREX > 0 || registros?.rexCierre !== registros?.rexApertura) && (
                      <div style={{ marginTop: 10, padding: '8px 12px', background: isDark ? 'rgba(46,158,107,0.06)' : 'rgba(209,250,229,0.4)', borderRadius: 7, fontSize: 11.5, color: isDark ? '#6ee7b7' : '#047857' }}>
                        <div>Retiros imputados a REX: <strong>{formatCLP(registros?.retiroREX || 0)}</strong> (exentos de IGC)</div>
                        <div>Saldo final REX: <strong>{formatCLP(registros?.rexCierre || 0)}</strong></div>
                      </div>
                    )}
                  </div>
                </div>
              </Seccion>
            </>
          )}
        </div>
      )}
    </div>
  )
}
