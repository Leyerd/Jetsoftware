import { useState, useMemo, useCallback } from 'react'
import {
  FileText, Copy, CheckCircle2, AlertCircle, Info,
  Calendar, ChevronDown, ChevronUp, ClipboardCheck,
  Building2, User, Shield, BookOpen, Download,
} from 'lucide-react'
import { MESES, MESES_FULL, formatCLP, normalizarRegimen, tasaRetencionHonorarios, tasaPPM, calcIDPC, tasaIDPC, calcRAI, calcSAC, factorCreditoIDPC } from './constants.js'
import { DARK } from './theme.js'
import { generateCSV, downloadCSV } from './utils/csvExport.js'

// ─── AUDIT LEGAL MARZO 2026 ───────────────────────────────────────
// DJ 1947: Pro-Pyme Transparente 14D8 — atribución de RLI al dueño
// DJ 1948: Pro-Pyme General 14D3 — IDPC, RAI, SAC, retiros
// DJ 1879: Retenciones de Honorarios — todas las empresas
// Plazos: DJ 1879 → 27 marzo · DJ 1947/1948 → simultáneo con F22 (abril)

// ─── Formato RUT chileno ────────────────────────────────────────────
const fmtRUT = (r) => {
  if (!r) return '—'
  const c = r.replace(/[^0-9kK]/g, '').toUpperCase()
  if (c.length < 2) return c
  return c.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + c.slice(-1)
}

// ─── Copiar al portapapeles ─────────────────────────────────────────
const useCopy = () => {
  const [copied, setCopied] = useState(null)
  const copy = useCallback((key, val) => {
    navigator.clipboard.writeText(String(val)).then(() => {
      setCopied(key)
      setTimeout(() => setCopied(null), 1800)
    })
  }, [])
  return { copied, copy }
}

// ─── Sección colapsable ─────────────────────────────────────────────
function Seccion({ titulo, subtitulo, children, defaultOpen = true, tc, badge }) {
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

// ─── Fila dato copiable ─────────────────────────────────────────────
function FilaDato({ label, value, displayValue, copyKey, copied, onCopy, tc, mono = true, highlight }) {
  const display = displayValue !== undefined ? displayValue : value
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 14px', borderBottom: `1px solid ${tc.borderFaint}` }}>
      <span style={{ fontSize: 12.5, color: tc.textFaint }}>{label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: highlight || tc.textPrimary, fontFamily: mono ? "'JetBrains Mono',monospace" : "'Plus Jakarta Sans',sans-serif" }}>
          {display}
        </span>
        {onCopy && (
          <button onClick={() => onCopy(copyKey, value)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2, opacity: 0.6 }} title="Copiar">
            {copied === copyKey ? <CheckCircle2 size={13} color={tc.green} /> : <Copy size={13} color={tc.textFaint} />}
          </button>
        )}
      </div>
    </div>
  )
}

// ─── Tab Button ─────────────────────────────────────────────────────
function TabBtn({ label, sublabel, active, disabled, onClick, tc }) {
  return (
    <button
      onClick={disabled ? undefined : onClick}
      style={{
        padding: '10px 18px', borderRadius: 10, border: `1px solid ${active ? tc.accentBorder : tc.border}`,
        background: active ? tc.accentBg : disabled ? 'transparent' : 'transparent',
        color: disabled ? tc.textXGhost : active ? tc.accentText : tc.textSecond,
        fontSize: 13, fontWeight: active ? 700 : 500, cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.45 : 1, textAlign: 'left', minWidth: 130,
      }}
    >
      <div>{label}</div>
      {sublabel && <div style={{ fontSize: 10, marginTop: 2, color: disabled ? tc.textXGhost : tc.textFaint }}>{sublabel}</div>}
    </button>
  )
}

// ─── EXPORTACIÓN CSV ────────────────────────────────────────────────
const splitRUT = (rut) => {
  if (!rut) return ['', '']
  const clean = rut.replace(/[^0-9kK]/g, '').toUpperCase()
  if (clean.length < 2) return [clean, '']
  return [clean.slice(0, -1), clean.slice(-1)]
}

const exportarDJ1879 = (prestadores, year, empresa) => {
  const headers = ['RUT Informado', 'DV', 'Nombre o Razon Social', 'Monto Bruto Anual', 'Retencion Anual', 'Monto Liquido']
  const rows = prestadores.map(p => {
    const [body, dv] = splitRUT(p.rut)
    const liquido = p.totalBruto - p.totalRetencion
    return [body, dv, p.nombre || '', p.totalBruto, p.totalRetencion, liquido]
  })
  const csv = generateCSV(headers, rows)
  const rutEmp = (empresa?.rut || '').replace(/[^0-9kK]/g, '')
  downloadCSV(csv, `dj1879-${year}-${rutEmp}.csv`)
}

const exportarDJ1947 = (empresa, calc, year) => {
  const headers = ['RUT Empresa', 'DV', 'RUT Socio', 'DV Socio', 'Porcentaje Participacion', 'RLI Atribuida', 'PPM Atribuido', 'Credito IDPC']
  const [rutEmpBody, rutEmpDV] = splitRUT(empresa?.rut)
  const rutSocio = empresa?.rutDueno || empresa?.rut || ''
  const [rutSocBody, rutSocDV] = splitRUT(rutSocio)
  // EIRL: participación siempre 100%
  const rows = [[rutEmpBody, rutEmpDV, rutSocBody, rutSocDV, '100', calc.rli, calc.ppmAnual, 0]]
  const csv = generateCSV(headers, rows)
  const rutClean = (empresa?.rut || '').replace(/[^0-9kK]/g, '')
  downloadCSV(csv, `dj1947-${year}-${rutClean}.csv`)
}

// ═══════════════════════════════════════════════════════════════════
// COMPONENTE PRINCIPAL
// ═══════════════════════════════════════════════════════════════════
export default function DeclaracionesJuradas({ data, currentYear, t, isDark }) {
  const tc = t || DARK
  const regime = normalizarRegimen(data.regime)
  const year = currentYear || new Date().getFullYear()

  const [activeTab, setActiveTab] = useState(
    regime === '14d8' ? '1947' : regime === '14d3' ? '1948' : '1879'
  )
  const { copied, copy } = useCopy()

  // ── Empresa ─────────────────────────────────────────────────────
  const empresa = data.empresa || {}
  const rutEmpresa = empresa.rut || ''
  const razonSocial = empresa.razonSocial || 'EIRL sin nombre'

  // ── Cálculo RLI (misma lógica que F22) ──────────────────────────
  const calc = useMemo(() => {
    const ventas_reg     = (data.ventas_reg    || []).filter(v => v.estado === 'completada')
    const importaciones  = (data.importaciones || []).filter(i => i.estado === 'recibido')
    const gastosManuales = data.gastos_manuales || []
    const honorarios     = data.honorarios || []
    const retirosDueno   = data.retiros_dueno || []
    const declaraciones  = data.declaracionesF29 || []

    const ingresosVentas  = ventas_reg.reduce((a, v) => a + (v.ingresoNeto || 0), 0)
    const cmv             = ventas_reg.reduce((a, v) => a + (v.costo || 0), 0)
    const gastosFlete     = importaciones.reduce((a, i) => a + (i.fleteCLP || 0), 0)
    const gastosAduana    = importaciones.reduce((a, i) => a + (i.aduanaCLP || 0), 0)
    const gastosOtrosImp  = importaciones.reduce((a, i) => a + (i.otrosCLP || 0), 0)
    const gastosManualesT = gastosManuales.reduce((a, g) => a + (g.monto || 0), 0)
    const gastosHonorarios = honorarios.reduce((a, h) => a + (h.monto || 0), 0)

    const gastosOp    = gastosFlete + gastosAduana + gastosOtrosImp + gastosManualesT + gastosHonorarios
    const utilBruta   = ingresosVentas - cmv
    const rli         = utilBruta - gastosOp

    const idpc        = calcIDPC(regime, rli, year)
    const tasa        = tasaIDPC(regime, year)
    const ppmAnual    = declaraciones.reduce((a, d) => a + (d.ppm || 0), 0)
    const totalRetiros = retirosDueno.reduce((a, r) => a + (r.monto || 0), 0)

    // RAI y SAC (solo 14D3 / 14A)
    const raiApertura = data.rai_apertura || 0
    const sacApertura = data.sac_apertura || 0
    const raiData     = calcRAI(rli, idpc, totalRetiros, raiApertura)
    const sacData     = calcSAC(regime, idpc, raiData.retiroAfecto, raiApertura, sacApertura, year)

    // Honorarios agrupados por prestador
    const prestadores = {}
    const tasaRet = tasaRetencionHonorarios(year)
    honorarios.forEach(h => {
      const key = h.rut || h.proveedor || 'sin-rut'
      if (!prestadores[key]) {
        prestadores[key] = { rut: h.rut || '', nombre: h.proveedor || h.descripcion || '', totalBruto: 0, totalRetencion: 0, count: 0 }
      }
      prestadores[key].totalBruto += (h.monto || 0)
      prestadores[key].totalRetencion += (h.retencion || 0)
      prestadores[key].count += 1
    })

    return {
      ingresosVentas, cmv, gastosOp, utilBruta, rli,
      idpc, tasa, ppmAnual, totalRetiros,
      raiData, sacData, raiApertura, sacApertura,
      prestadores: Object.values(prestadores),
      tasaRet,
      gastosHonorarios,
    }
  }, [data, regime, year])

  // ── Flags de aplicabilidad ─────────────────────────────────────
  const aplica1947 = regime === '14d8'
  const aplica1948 = regime === '14d3'
  const aplica1879 = calc.prestadores.length > 0

  // ── Deadline banner ────────────────────────────────────────────
  const DeadlineBanner = ({ plazo, texto }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 10, background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.2)', marginBottom: 14 }}>
      <Calendar size={15} color={tc.yellow} />
      <div>
        <span style={{ fontSize: 12, fontWeight: 700, color: tc.yellow }}>{plazo}</span>
        <span style={{ fontSize: 12, color: tc.textSecond, marginLeft: 8 }}>{texto}</span>
      </div>
    </div>
  )

  // ── Info banner (no aplica) ────────────────────────────────────
  const NoAplicaBanner = ({ texto }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', borderRadius: 10, background: tc.bgCard, border: `1px solid ${tc.border}`, marginTop: 10 }}>
      <Info size={15} color={tc.textFaint} />
      <span style={{ fontSize: 12.5, color: tc.textFaint }}>{texto}</span>
    </div>
  )

  // ── Guía paso a paso ──────────────────────────────────────────
  const GuiaSII = ({ pasos }) => (
    <Seccion titulo="Paso a paso — Presentar en sii.cl" subtitulo="Instrucciones para declarar" defaultOpen={false} tc={tc}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {pasos.map((p, i) => (
          <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <div style={{ minWidth: 22, height: 22, borderRadius: '50%', background: tc.accentBg, border: `1px solid ${tc.accentBorder}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: tc.accentText }}>{i + 1}</div>
            <span style={{ fontSize: 12.5, color: tc.textSecond, lineHeight: 1.5 }}>{p}</span>
          </div>
        ))}
      </div>
    </Seccion>
  )

  // ═════════════════════════════════════════════════════════════════
  // DJ 1947 — Pro-Pyme Transparente (14D8)
  // ═════════════════════════════════════════════════════════════════
  const render1947 = () => {
    if (!aplica1947) return <NoAplicaBanner texto={`La DJ 1947 solo aplica al régimen Pro-Pyme Transparente (14D8). Su empresa opera bajo ${regime.toUpperCase()}.`} />
    return (
      <div>
        <DeadlineBanner plazo="Plazo: Abril (simultáneo con F22)" texto="Se presenta junto con la Declaración de Renta Anual." />

        <Seccion titulo="Datos de la Empresa" tc={tc}>
          <FilaDato label="RUT Empresa" value={rutEmpresa} displayValue={fmtRUT(rutEmpresa)} copyKey="e-rut" copied={copied} onCopy={copy} tc={tc} />
          <FilaDato label="Razón Social" value={razonSocial} copyKey="e-razon" copied={copied} onCopy={copy} tc={tc} mono={false} />
          <FilaDato label="Régimen Tributario" value="Art. 14D N°8 — Pro-Pyme Transparente" tc={tc} mono={false} />
        </Seccion>

        <Seccion titulo="Determinación de la Renta Líquida Imponible" subtitulo="Base imponible atribuida al dueño" tc={tc}>
          <FilaDato label="Ingresos Netos (Ventas)" value={calc.ingresosVentas} displayValue={formatCLP(calc.ingresosVentas)} copyKey="1947-ing" copied={copied} onCopy={copy} tc={tc} />
          <FilaDato label="(-) Costo de Ventas (CMV)" value={calc.cmv} displayValue={formatCLP(calc.cmv)} copyKey="1947-cmv" copied={copied} onCopy={copy} tc={tc} highlight={tc.red} />
          <FilaDato label="(-) Gastos Operacionales" value={calc.gastosOp} displayValue={formatCLP(calc.gastosOp)} copyKey="1947-gop" copied={copied} onCopy={copy} tc={tc} highlight={tc.red} />
          <div style={{ borderBottom: `2px solid ${tc.accentBorder}`, margin: '4px 0' }} />
          <FilaDato label="Renta Líquida Imponible (RLI)" value={calc.rli} displayValue={formatCLP(calc.rli)} copyKey="1947-rli" copied={copied} onCopy={copy} tc={tc} highlight={calc.rli >= 0 ? tc.green : tc.red} />
        </Seccion>

        <Seccion titulo="Atribución al Dueño (EIRL = 100%)" tc={tc}>
          <FilaDato label="RUT Propietario" value={empresa.rutDueno || rutEmpresa} displayValue={fmtRUT(empresa.rutDueno || rutEmpresa)} copyKey="1947-rutd" copied={copied} onCopy={copy} tc={tc} />
          <FilaDato label="Porcentaje Atribuido" value="100%" tc={tc} />
          <FilaDato label="Monto Atribuido" value={calc.rli} displayValue={formatCLP(calc.rli)} copyKey="1947-atrib" copied={copied} onCopy={copy} tc={tc} highlight={tc.accentText} />
          <FilaDato label="PPM Acumulado Pagado" value={calc.ppmAnual} displayValue={formatCLP(calc.ppmAnual)} copyKey="1947-ppm" copied={copied} onCopy={copy} tc={tc} />
        </Seccion>

        <GuiaSII pasos={[
          'Ingresar a sii.cl con certificado digital o ClaveÚnica.',
          'Ir a Servicios Online → Declaraciones Juradas.',
          'Seleccionar DJ 1947 — Renta atribuida ProPyme Transparente.',
          'Ingresar RUT de la empresa y período tributario.',
          'Completar la Sección A con los datos de la empresa.',
          'En Sección B, ingresar la RLI y el monto atribuido al propietario (100% EIRL).',
          'Ingresar el RUT del propietario y el PPM acumulado pagado.',
          'Revisar, firmar electrónicamente y enviar.',
        ]} />

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
          <button
            onClick={() => exportarDJ1947(empresa, calc, year)}
            style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 9,
              border: '1px solid rgba(16,185,129,0.35)', background: 'transparent',
              color: '#10b981', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
              transition: 'all .15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(16,185,129,0.08)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
          >
            <Download size={13} /> Exportar CSV DJ 1947
          </button>
        </div>
      </div>
    )
  }

  // ═════════════════════════════════════════════════════════════════
  // DJ 1948 — Pro-Pyme General (14D3)
  // ═════════════════════════════════════════════════════════════════
  const render1948 = () => {
    if (!aplica1948) return <NoAplicaBanner texto={`La DJ 1948 solo aplica al régimen Pro-Pyme General (14D3). Su empresa opera bajo ${regime.toUpperCase()}.`} />
    const tasaPct = (calc.tasa * 100).toFixed(1)
    return (
      <div>
        <DeadlineBanner plazo="Plazo: Abril (simultáneo con F22)" texto="Se presenta junto con la Declaración de Renta Anual." />

        <Seccion titulo="Datos de la Empresa" tc={tc}>
          <FilaDato label="RUT Empresa" value={rutEmpresa} displayValue={fmtRUT(rutEmpresa)} copyKey="e2-rut" copied={copied} onCopy={copy} tc={tc} />
          <FilaDato label="Razón Social" value={razonSocial} copyKey="e2-razon" copied={copied} onCopy={copy} tc={tc} mono={false} />
          <FilaDato label="Régimen Tributario" value="Art. 14D N°3 — Pro-Pyme General" tc={tc} mono={false} />
        </Seccion>

        <Seccion titulo="IDPC Determinado" subtitulo={`Tasa ${tasaPct}% — AT ${year + 1}`} tc={tc}>
          <FilaDato label="Renta Líquida Imponible (RLI)" value={calc.rli} displayValue={formatCLP(calc.rli)} copyKey="1948-rli" copied={copied} onCopy={copy} tc={tc} />
          <FilaDato label={`IDPC (${tasaPct}% de la RLI)`} value={calc.idpc} displayValue={formatCLP(calc.idpc)} copyKey="1948-idpc" copied={copied} onCopy={copy} tc={tc} highlight={tc.yellow} />
          <FilaDato label="PPM Acumulado Pagado" value={calc.ppmAnual} displayValue={formatCLP(calc.ppmAnual)} copyKey="1948-ppm" copied={copied} onCopy={copy} tc={tc} />
        </Seccion>

        <Seccion titulo="Retiros Efectivos del Dueño" tc={tc}>
          <FilaDato label="RUT Propietario" value={empresa.rutDueno || rutEmpresa} displayValue={fmtRUT(empresa.rutDueno || rutEmpresa)} copyKey="1948-rutd" copied={copied} onCopy={copy} tc={tc} />
          <FilaDato label="Total Retiros del Ejercicio" value={calc.totalRetiros} displayValue={formatCLP(calc.totalRetiros)} copyKey="1948-ret" copied={copied} onCopy={copy} tc={tc} />
          <FilaDato label="Retiro Afecto a IGC" value={calc.raiData.retiroAfecto} displayValue={formatCLP(calc.raiData.retiroAfecto)} copyKey="1948-retaf" copied={copied} onCopy={copy} tc={tc} highlight={tc.accentText} />
          <FilaDato label="Crédito IDPC Asociado a Retiros" value={calc.sacData.creditoUsado} displayValue={formatCLP(calc.sacData.creditoUsado)} copyKey="1948-cred" copied={copied} onCopy={copy} tc={tc} highlight={tc.green} />
        </Seccion>

        <Seccion titulo="RAI — Registro de Rentas Afectas a Impuestos" tc={tc}>
          <FilaDato label="RAI Apertura" value={calc.raiApertura} displayValue={formatCLP(calc.raiApertura)} copyKey="1948-raiap" copied={copied} onCopy={copy} tc={tc} />
          <FilaDato label="RAI Cierre" value={calc.raiData.raiCierre} displayValue={formatCLP(calc.raiData.raiCierre)} copyKey="1948-raici" copied={copied} onCopy={copy} tc={tc} highlight={calc.raiData.raiCierre >= 0 ? tc.green : tc.red} />
        </Seccion>

        <Seccion titulo="SAC — Saldo Acumulado de Créditos" tc={tc}>
          <FilaDato label="SAC Apertura" value={calc.sacApertura} displayValue={formatCLP(calc.sacApertura)} copyKey="1948-sacap" copied={copied} onCopy={copy} tc={tc} />
          <FilaDato label="(+) IDPC del Ejercicio" value={calc.idpc} displayValue={formatCLP(calc.idpc)} copyKey="1948-sacidpc" copied={copied} onCopy={copy} tc={tc} />
          <FilaDato label="(-) Crédito Imputado a Retiros" value={calc.sacData.creditoUsado} displayValue={formatCLP(calc.sacData.creditoUsado)} copyKey="1948-sacused" copied={copied} onCopy={copy} tc={tc} highlight={tc.red} />
          <div style={{ borderBottom: `2px solid ${tc.accentBorder}`, margin: '4px 0' }} />
          <FilaDato label="SAC Cierre" value={calc.sacData.sacCierre} displayValue={formatCLP(calc.sacData.sacCierre)} copyKey="1948-sacci" copied={copied} onCopy={copy} tc={tc} highlight={tc.accentText} />
          <FilaDato label="Tipo de Crédito" value={calc.sacData.tipoCredito === 'sin_restitucion' ? 'Sin obligación de restitución (100% integrado)' : 'Con obligación de restitución (65%)'} tc={tc} mono={false} />
        </Seccion>

        <GuiaSII pasos={[
          'Ingresar a sii.cl con certificado digital o ClaveÚnica.',
          'Ir a Servicios Online → Declaraciones Juradas.',
          'Seleccionar DJ 1948 — Base imponible y datos ProPyme General.',
          'Sección A: Datos de la empresa (RUT, razón social).',
          'Sección B: RLI, IDPC determinado, PPM pagado.',
          'Sección C: Retiros efectivos del dueño, crédito IDPC asociado.',
          'Sección D: RAI apertura y cierre, SAC apertura y cierre.',
          'Revisar totales, firmar electrónicamente y enviar.',
        ]} />
      </div>
    )
  }

  // ═════════════════════════════════════════════════════════════════
  // DJ 1879 — Retenciones de Honorarios
  // ═════════════════════════════════════════════════════════════════
  const render1879 = () => {
    if (!aplica1879) return <NoAplicaBanner texto="No se registraron pagos de honorarios durante el ejercicio. La DJ 1879 no es necesaria." />
    const tasaPct = (calc.tasaRet * 100).toFixed(2)
    const totalBruto = calc.prestadores.reduce((a, p) => a + p.totalBruto, 0)
    const totalRet   = calc.prestadores.reduce((a, p) => a + p.totalRetencion, 0)

    return (
      <div>
        <DeadlineBanner plazo="Plazo: 27 de Marzo" texto="Vencimiento anterior al F22. Presentar con anticipación." />

        <Seccion titulo="Datos del Declarante" tc={tc}>
          <FilaDato label="RUT Empresa (Agente Retenedor)" value={rutEmpresa} displayValue={fmtRUT(rutEmpresa)} copyKey="1879-rut" copied={copied} onCopy={copy} tc={tc} />
          <FilaDato label="Razón Social" value={razonSocial} copyKey="1879-razon" copied={copied} onCopy={copy} tc={tc} mono={false} />
          <FilaDato label={`Tasa de Retención Aplicada (${year})`} value={`${tasaPct}%`} tc={tc} />
        </Seccion>

        <Seccion titulo="Detalle por Prestador" subtitulo={`${calc.prestadores.length} prestador(es) informado(s)`} tc={tc}>
          {/* Header */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px 130px 110px', gap: 4, padding: '8px 10px', borderBottom: `2px solid ${tc.border}` }}>
            {['Prestador / RUT', 'Bruto Pagado', 'Retención', 'Boletas'].map(h => (
              <span key={h} style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.6 }}>{h}</span>
            ))}
          </div>

          {calc.prestadores.map((p, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 140px 130px 110px', gap: 4, padding: '10px 10px', borderBottom: `1px solid ${tc.borderFaint}`, background: i % 2 === 0 ? 'transparent' : tc.bgRow }}>
              <div>
                <div style={{ fontSize: 12.5, color: tc.textPrimary, fontWeight: 600 }}>{p.nombre || 'Sin nombre'}</div>
                <div style={{ fontSize: 11, color: tc.textFaint, fontFamily: "'JetBrains Mono',monospace" }}>{fmtRUT(p.rut)}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono',monospace", color: tc.textSecond }}>{formatCLP(p.totalBruto)}</span>
                <button onClick={() => copy(`1879-b-${i}`, p.totalBruto)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2 }}>
                  {copied === `1879-b-${i}` ? <CheckCircle2 size={12} color={tc.green} /> : <Copy size={12} color={tc.textXGhost} />}
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono',monospace", color: tc.yellow }}>{formatCLP(p.totalRetencion)}</span>
                <button onClick={() => copy(`1879-r-${i}`, p.totalRetencion)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2 }}>
                  {copied === `1879-r-${i}` ? <CheckCircle2 size={12} color={tc.green} /> : <Copy size={12} color={tc.textXGhost} />}
                </button>
              </div>
              <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono',monospace", color: tc.textFaint }}>{p.count}</span>
            </div>
          ))}

          {/* Totales */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px 130px 110px', gap: 4, padding: '10px 10px', background: 'rgba(29,78,216,0.05)', borderTop: `2px solid ${tc.accentBorder}` }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: tc.textPrimary }}>TOTAL</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace", color: tc.textPrimary }}>{formatCLP(totalBruto)}</span>
              <button onClick={() => copy('1879-tbruto', totalBruto)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2 }}>
                {copied === '1879-tbruto' ? <CheckCircle2 size={12} color={tc.green} /> : <Copy size={12} color={tc.textXGhost} />}
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace", color: tc.yellow }}>{formatCLP(totalRet)}</span>
              <button onClick={() => copy('1879-tret', totalRet)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2 }}>
                {copied === '1879-tret' ? <CheckCircle2 size={12} color={tc.green} /> : <Copy size={12} color={tc.textXGhost} />}
              </button>
            </div>
            <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono',monospace", color: tc.textFaint }}>{calc.prestadores.reduce((a, p) => a + p.count, 0)}</span>
          </div>
        </Seccion>

        <GuiaSII pasos={[
          'Ingresar a sii.cl con certificado digital o ClaveÚnica.',
          'Ir a Servicios Online → Declaraciones Juradas.',
          'Seleccionar DJ 1879 — Retenciones de Honorarios Art. 42 N°2.',
          'Sección A: Datos del agente retenedor (empresa).',
          'Sección B: Ingresar cada prestador con su RUT, monto bruto y retención.',
          'Verificar que los montos coincidan con los F29 mensuales presentados.',
          'El total de retenciones debe cuadrar con la sumatoria del Código 151 de los F29.',
          'Revisar, firmar electrónicamente y enviar.',
        ]} />

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
          <button
            onClick={() => exportarDJ1879(calc.prestadores, year, empresa)}
            style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', borderRadius: 9,
              border: '1px solid rgba(16,185,129,0.35)', background: 'transparent',
              color: '#10b981', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
              transition: 'all .15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(16,185,129,0.08)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
          >
            <Download size={13} /> Exportar CSV DJ 1879
          </button>
        </div>
      </div>
    )
  }

  // ═════════════════════════════════════════════════════════════════
  // DJ 1929 — Declaración de Existencias (Inventario al 31/dic)
  // ═════════════════════════════════════════════════════════════════
  const aplica1929 = (data.productos || []).some(p => (p.stock || 0) > 0)

  const render1929 = () => {
    if (!aplica1929) return <NoAplicaBanner texto="No se registran productos con stock al cierre del ejercicio. La DJ 1929 no es necesaria." />

    const productos = (data.productos || []).filter(p => (p.stock || 0) > 0)
    const totalValorizacion = productos.reduce((a, p) => a + (p.stock || 0) * (p.costoCPP || p.ultimoCostoTotal || 0), 0)
    const totalUnidades = productos.reduce((a, p) => a + (p.stock || 0), 0)

    return (
      <div>
        <DeadlineBanner plazo="Plazo: Último día hábil de Marzo" texto="Declaración anual de existencias (inventario valorizado al 31 de diciembre)." />

        <Seccion titulo="Datos del Declarante" tc={tc}>
          <FilaDato label="RUT Empresa" value={rutEmpresa} displayValue={fmtRUT(rutEmpresa)} copyKey="1929-rut" copied={copied} onCopy={copy} tc={tc} />
          <FilaDato label="Razón Social" value={razonSocial} copyKey="1929-razon" copied={copied} onCopy={copy} tc={tc} mono={false} />
          <FilaDato label="Método de Valorización" value="Costo Promedio Ponderado (CPP) — Art. 30 LIR" tc={tc} mono={false} />
        </Seccion>

        {/* KPIs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 14 }}>
          {[
            { label: 'Productos con Stock', val: `${productos.length}`, c: '#3b82f6' },
            { label: 'Unidades Totales', val: totalUnidades.toLocaleString('de-DE'), c: '#06b6d4' },
            { label: 'Valorización Total', val: formatCLP(totalValorizacion), c: '#10b981' },
          ].map(k => (
            <div key={k.label} style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 12, padding: '14px 16px' }}>
              <div style={{ fontSize: 10, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 }}>{k.label}</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: k.c, fontFamily: "'JetBrains Mono',monospace" }}>{k.val}</div>
            </div>
          ))}
        </div>

        <Seccion titulo="Detalle de Existencias al 31 de Diciembre" subtitulo={`${productos.length} producto(s) con stock`} tc={tc}>
          {/* Header */}
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 100px 120px 130px', gap: 4, padding: '8px 10px', borderBottom: `2px solid ${tc.border}` }}>
            {['Producto / SKU', 'Unidades', 'Costo CPP', 'Valor Total'].map(h => (
              <span key={h} style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.6 }}>{h}</span>
            ))}
          </div>

          {productos.map((p, i) => {
            const cpp = p.costoCPP || p.ultimoCostoTotal || 0
            const valTotal = (p.stock || 0) * cpp
            return (
              <div key={p.id || i} style={{ display: 'grid', gridTemplateColumns: '2fr 100px 120px 130px', gap: 4, padding: '10px 10px', borderBottom: `1px solid ${tc.borderFaint}`, background: i % 2 === 0 ? 'transparent' : tc.bgRow }}>
                <div>
                  <div style={{ fontSize: 12.5, color: tc.textPrimary, fontWeight: 600 }}>{p.nombre}</div>
                  <div style={{ fontSize: 11, color: tc.textFaint, fontFamily: "'JetBrains Mono',monospace" }}>{p.sku || '—'}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono',monospace", color: tc.textSecond }}>{(p.stock || 0).toLocaleString('de-DE')}</span>
                  <button onClick={() => copy(`1929-u-${i}`, p.stock)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2 }}>
                    {copied === `1929-u-${i}` ? <CheckCircle2 size={12} color={tc.green} /> : <Copy size={12} color={tc.textXGhost} />}
                  </button>
                </div>
                <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono',monospace", color: tc.textFaint }}>{formatCLP(cpp)}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 600, fontFamily: "'JetBrains Mono',monospace", color: tc.textPrimary }}>{formatCLP(valTotal)}</span>
                  <button onClick={() => copy(`1929-v-${i}`, valTotal)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2 }}>
                    {copied === `1929-v-${i}` ? <CheckCircle2 size={12} color={tc.green} /> : <Copy size={12} color={tc.textXGhost} />}
                  </button>
                </div>
              </div>
            )
          })}

          {/* Total */}
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 100px 120px 130px', gap: 4, padding: '10px 10px', background: 'rgba(29,78,216,0.05)', borderTop: `2px solid ${tc.accentBorder}` }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: tc.textPrimary }}>TOTAL EXISTENCIAS</span>
            <span style={{ fontSize: 13, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace", color: tc.textPrimary }}>{totalUnidades.toLocaleString('de-DE')}</span>
            <span />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace", color: tc.green }}>{formatCLP(totalValorizacion)}</span>
              <button onClick={() => copy('1929-total', totalValorizacion)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2 }}>
                {copied === '1929-total' ? <CheckCircle2 size={12} color={tc.green} /> : <Copy size={12} color={tc.textXGhost} />}
              </button>
            </div>
          </div>
        </Seccion>

        {/* Info sobre valorización */}
        <div style={{ background: isDark ? 'rgba(37,99,235,0.06)' : 'rgba(219,234,254,0.4)', border: `1px solid ${isDark ? 'rgba(37,99,235,0.15)' : '#bfdbfe'}`, borderRadius: 10, padding: '12px 16px', marginBottom: 14, display: 'flex', gap: 10 }}>
          <Info size={14} color={tc.accentText} style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ fontSize: 12, color: isDark ? '#93c5fd' : '#1d4ed8', lineHeight: 1.6 }}>
            <strong>Valorización:</strong> El inventario se valoriza al <strong>Costo Promedio Ponderado (CPP)</strong> según Art. 30 LIR.
            El método LIFO está prohibido en Chile (NIC 2 / IFRS). Una vez elegido el método de valorización, debe mantenerse al menos 5 ejercicios comerciales consecutivos.
          </div>
        </div>

        <GuiaSII pasos={[
          'Ingresar a sii.cl con certificado digital o ClaveÚnica.',
          'Ir a Servicios Online → Declaraciones Juradas.',
          'Seleccionar DJ 1929 — Declaración Jurada sobre Existencias.',
          'Sección A: Datos del declarante (RUT, razón social).',
          'Sección B: Ingresar cada producto con descripción, unidades y valor unitario (CPP).',
          'Verificar que el total cuadre con el inventario al 31 de diciembre.',
          'El método de valorización (CPP) debe ser consistente con ejercicios anteriores.',
          'Revisar, firmar electrónicamente y enviar.',
        ]} />
      </div>
    )
  }

  // ═════════════════════════════════════════════════════════════════
  // RENDER PRINCIPAL
  // ═════════════════════════════════════════════════════════════════
  return (
    <div style={{ padding: '0 4px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
        <div style={{ width: 38, height: 38, borderRadius: 10, background: tc.accentBg, border: `1px solid ${tc.accentBorder}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <ClipboardCheck size={18} color={tc.accentText} />
        </div>
        <div>
          <div style={{ fontSize: 17, fontWeight: 800, color: tc.textPrimary }}>Declaraciones Juradas</div>
          <div style={{ fontSize: 12, color: tc.textFaint }}>Año Comercial {year} — Año Tributario {year + 1}</div>
        </div>
      </div>

      {/* Resumen estado */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        {[
          { label: 'DJ 1947', aplica: aplica1947, plazo: 'Abril', reg: '14D8' },
          { label: 'DJ 1948', aplica: aplica1948, plazo: 'Abril', reg: '14D3' },
          { label: 'DJ 1879', aplica: aplica1879, plazo: '27 Mar', reg: 'Todos' },
          { label: 'DJ 1929', aplica: aplica1929, plazo: 'Marzo', reg: 'Todos' },
        ].map(dj => (
          <div key={dj.label} style={{ padding: '8px 14px', borderRadius: 10, background: dj.aplica ? 'rgba(52,211,153,0.06)' : 'rgba(255,255,255,0.02)', border: `1px solid ${dj.aplica ? 'rgba(52,211,153,0.2)' : tc.border}`, display: 'flex', alignItems: 'center', gap: 8, minWidth: 150 }}>
            {dj.aplica
              ? <AlertCircle size={14} color={tc.yellow} />
              : <CheckCircle2 size={14} color={tc.textXGhost} />}
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: dj.aplica ? tc.textPrimary : tc.textXGhost }}>{dj.label}</div>
              <div style={{ fontSize: 10, color: dj.aplica ? tc.textFaint : tc.textXGhost }}>
                {dj.aplica ? `Pendiente — ${dj.plazo}` : `No aplica (${dj.reg})`}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
        <TabBtn label="DJ 1947" sublabel="14D8 Transparente" active={activeTab === '1947'} disabled={false} onClick={() => setActiveTab('1947')} tc={tc} />
        <TabBtn label="DJ 1948" sublabel="14D3 General" active={activeTab === '1948'} disabled={false} onClick={() => setActiveTab('1948')} tc={tc} />
        <TabBtn label="DJ 1879" sublabel="Ret. Honorarios" active={activeTab === '1879'} disabled={false} onClick={() => setActiveTab('1879')} tc={tc} />
        <TabBtn label="DJ 1929" sublabel="Existencias" active={activeTab === '1929'} disabled={false} onClick={() => setActiveTab('1929')} tc={tc} />
      </div>

      {/* Contenido del tab activo */}
      {activeTab === '1947' && render1947()}
      {activeTab === '1948' && render1948()}
      {activeTab === '1879' && render1879()}
      {activeTab === '1929' && render1929()}
    </div>
  )
}
