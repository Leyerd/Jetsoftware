import { useState, useMemo } from 'react'
import {
  Calendar, CheckCircle2, AlertCircle, Clock, FileText,
  ChevronDown, ChevronUp, Info, Bell, Shield, Users,
  TrendingUp, DollarSign, Zap, AlertTriangle, Package,
  FileCheck, Award,
} from 'lucide-react'
import { MESES_FULL, formatCLP, normalizarRegimen, tasaPPM, labelRegimen } from './constants.js'
import { DARK } from './theme.js'

// ─── OBLIGACIONES TRIBUTARIAS EIRL ─────────────────────────────────
// Fuentes: Calendario SII, Res. Ex. SII, Circular N°53
//
// F29 mensual: día 12 (papel) / día 20 (online) / día 28 (sin movimiento)
// DJ 1887 Sueldos: 27 de marzo
// DJ 1879 Honorarios: 27 de marzo
// DJ 1947/1948 (14D8/14D3): junto con F22 en abril
// F22 Empresa + personal: 30 de abril
// Devoluciones SII: mayo (si declaración sin observaciones)

const HOY = new Date()
const AÑO_HOY  = HOY.getFullYear()
const MES_HOY  = HOY.getMonth() + 1
const DIA_HOY  = HOY.getDate()

// Compara fecha como número: aaaammdd
const fechaN = (y, m, d) => y * 10000 + m * 100 + d
const hoyN   = fechaN(AÑO_HOY, MES_HOY, DIA_HOY)
const diasRestantes = (y, m, d) => {
  const target = new Date(y, m - 1, d)
  return Math.ceil((target - HOY) / 86400000)
}

// Color semáforo por días restantes
const colorDias = (dias) => {
  if (dias < 0)  return { c: '#ef4444', bg: 'rgba(239,68,68,0.08)',  label: 'Vencido' }
  if (dias === 0) return { c: '#f87171', bg: 'rgba(239,68,68,0.08)', label: 'Vence hoy' }
  if (dias <= 3) return { c: '#c9a14a', bg: 'rgba(245,158,11,0.08)', label: `${dias}d` }
  if (dias <= 7) return { c: '#d9b45e', bg: 'rgba(245,158,11,0.06)', label: `${dias}d` }
  return { c: '#2e9e6b', bg: 'rgba(46,158,107,0.06)', label: `${dias}d` }
}

// Genera las 12 obligaciones F29 del año
const genF29 = (año, declaraciones, tieneVentasMes) => {
  return Array.from({ length: 12 }, (_, i) => {
    const mes    = i + 1
    const mesVen = mes === 12 ? 1 : mes + 1
    const añoVen = mes === 12 ? año + 1 : año
    const decl   = declaraciones.find(d => d.mes === mes && d.año === año)
    const estado = decl?.pagada ? 'pagado' : decl?.bloqueado ? 'declarado' : 'pendiente'
    const dias12 = diasRestantes(añoVen, mesVen, 12)
    const dias20 = diasRestantes(añoVen, mesVen, 20)
    // Solo mostrar si el mes ya pasó o es el mes actual
    const mesN   = fechaN(año, mes, 1)
    const hoyMesN = fechaN(AÑO_HOY, MES_HOY, 1)
    const relevante = mesN <= hoyMesN
    return {
      id: `f29-${año}-${mes}`, tipo: 'F29', mes, año,
      titulo: `F29 ${MESES_FULL[i]} ${año}`,
      subtitulo: 'IVA + PPM mensual',
      fechaLimite: `${mesVen < 10 ? '0' + mesVen : mesVen}/${añoVen}`,
      dia12: { fecha: `12/${mesVen < 10 ? '0' + mesVen : mesVen}/${añoVen}`, dias: dias12 },
      dia20: { fecha: `20/${mesVen < 10 ? '0' + mesVen : mesVen}/${añoVen}`, dias: dias20 },
      estado, decl, relevante,
      monto: decl?.totalAPagar || null,
      icon: FileText,
    }
  })
}

export default function Calendario({ data, currentYear, t, isDark }) {
  const tc     = t || DARK
  const regime = normalizarRegimen(data.regime)

  const [vistaActiva, setVistaActiva] = useState('resumen')
  const [añoVista, setAñoVista]       = useState(currentYear)

  const declaraciones   = data.declaracionesF29 || []
  const honorarios      = data.honorarios       || []
  const ventas_reg      = data.ventas_reg       || []
  const gastos_manuales  = data.gastos_manuales  || []
  const gastos_operativos = data.gastos_operativos || []

  // ── Generar todas las obligaciones del año ─────────────────────
  const obligaciones = useMemo(() => {
    const f29s = genF29(añoVista, declaraciones, ventas_reg.length > 0)

    // Calcular totales para las DJ anuales
    const totalHonorarios = honorarios.reduce((a, h) => a + (h.monto || 0), 0)
    const tieneHonorarios = honorarios.length > 0
    const tieneSueldos    = gastos_manuales.some(g =>
      g.categoria?.toLowerCase().includes('sueldo') || g.categoria?.toLowerCase().includes('remuner')
    ) || gastos_operativos.some(g =>
      g.categoria?.toLowerCase().includes('sueldo') || g.categoria?.toLowerCase().includes('remuner')
    )

    const añoSig = añoVista + 1
    const diasDJ1887  = diasRestantes(añoSig, 3, 27)
    const diasDJ1879  = diasRestantes(añoSig, 3, 27)
    const diasF22     = diasRestantes(añoSig, 4, 30)
    const diasDevol   = diasRestantes(añoSig, 5, 15)

    const anuales = [
      {
        id: `dj1887-${añoVista}`, tipo: 'DJ1887',
        titulo: 'DJ 1887 — Sueldos y remuneraciones',
        subtitulo: `Plazo: 27 de marzo ${añoSig}`,
        descripcion: 'Informa sueldos pagados a trabajadores dependientes. Necesario si tienes empleados o pagas sueldo empresarial.',
        fecha: `27/03/${añoSig}`, dias: diasDJ1887,
        estado: tieneSueldos ? 'pendiente' : 'no_aplica',
        monto: null, icon: Users, color: '#1f8a9b',
        aplica: tieneSueldos,
        nota: tieneSueldos ? 'Tienes gastos de sueldos registrados' : 'Sin sueldos registrados — verifica si aplica',
      },
      {
        id: `dj1879-${añoVista}`, tipo: 'DJ1879',
        titulo: 'DJ 1879 — Honorarios pagados',
        subtitulo: `Plazo: 27 de marzo ${añoSig}`,
        descripcion: 'Informa honorarios pagados a personas naturales con boleta. Retención 14,5% informada por prestador.',
        fecha: `27/03/${añoSig}`, dias: diasDJ1879,
        estado: honorarios.length > 0 ? 'pendiente' : 'no_aplica',
        monto: totalHonorarios > 0 ? totalHonorarios : null,
        icon: Users, color: '#8b5cf6',
        aplica: tieneHonorarios,
        nota: tieneHonorarios ? `${honorarios.length} prestador(es) registrado(s) · ${formatCLP(totalHonorarios)} bruto` : 'Sin honorarios registrados',
      },
      {
        id: `dj-renta-${añoVista}`, tipo: regime === '14d3' ? 'DJ1948' : 'DJ1947',
        titulo: `${regime === '14d3' ? 'DJ 1948' : 'DJ 1947'} — Base imponible ${regime === '14d8' ? 'Transparente' : 'ProPyme General'}`,
        subtitulo: `Plazo: 30 de abril ${añoSig} (junto con F22)`,
        descripcion: regime === '14d8'
          ? 'DJ 1947: Informa la base imponible atribuida al dueño en régimen Transparente. Se presenta en abril junto con el F22.'
          : 'DJ 1948: Informa retiros, créditos y el registro SAC del ProPyme General. Se presenta en abril junto con el F22.',
        fecha: `30/04/${añoSig}`, dias: diasF22,
        estado: 'pendiente', monto: null, icon: FileText, color: '#177a89',
        aplica: true,
        nota: 'Se declara en sii.cl automáticamente al presentar el F22',
      },
      {
        id: `f22-empresa-${añoVista}`, tipo: 'F22E',
        titulo: `F22 Empresa — Renta Anual AT${añoSig}`,
        subtitulo: `Plazo: 30 de abril ${añoSig}`,
        descripcion: regime === '14d8'
          ? 'Declaración anual EIRL. Régimen Transparente: empresa reporta RLI, no paga IDPC. Plazo fatal.'
          : regime === '14d3'
            ? 'Declaración anual EIRL. ProPyme General: empresa paga IDPC 12,5% sobre RLI.'
            : 'Declaración anual EIRL. Semi-integrado: empresa paga IDPC 27%.',
        fecha: `30/04/${añoSig}`, dias: diasF22,
        estado: 'pendiente', monto: null, icon: FileText, color: '#e07b39',
        aplica: true,
        nota: 'El SII genera propuesta pre-llenada — revisar en sii.cl',
      },
      {
        id: `f22-personal-${añoVista}`, tipo: 'F22P',
        titulo: `F22 Personal Dueño — IGC AT${añoSig}`,
        subtitulo: `Plazo: 30 de abril ${añoSig}`,
        descripcion: 'Impuesto Global Complementario del dueño como persona natural. PPM pagados en F29 se abonan automáticamente.',
        fecha: `30/04/${añoSig}`, dias: diasF22,
        estado: 'pendiente', monto: null, icon: FileText, color: '#1f8a9b',
        aplica: true,
        nota: 'Declarar con tu RUT personal, no el de la empresa',
      },
      {
        id: `devolucion-${añoVista}`, tipo: 'DEVOL',
        titulo: 'Devolución de impuestos (si corresponde)',
        subtitulo: `Estimado: mayo ${añoSig}`,
        descripcion: 'Si el PPM pagado supera el IGC, el SII deposita la devolución en tu cuenta bancaria registrada. Sin observaciones: 30 días. Con observaciones: hasta 60 días.',
        fecha: `15/05/${añoSig}`, dias: diasDevol,
        estado: 'informativo', monto: null, icon: TrendingUp, color: '#2e9e6b',
        aplica: true,
        nota: 'El SII deposita en la cuenta bancaria inscrita en sii.cl → Datos Personales',
      },
    ]

    return { f29s, anuales }
  }, [añoVista, declaraciones, honorarios, ventas_reg, gastos_manuales, regime])

  // ── KPIs del año ──────────────────────────────────────────────
  const kpis = useMemo(() => {
    const f29s       = obligaciones.f29s.filter(f => f.relevante)
    const pagadas    = f29s.filter(f => f.estado === 'pagado').length
    const declaradas = f29s.filter(f => f.estado === 'declarado').length
    const pendientes = f29s.filter(f => f.estado === 'pendiente').length
    const vencidas   = f29s.filter(f => f.estado === 'pendiente' && f.dia20.dias < 0).length
    const proximas   = f29s.filter(f => f.estado === 'pendiente' && f.dia12.dias >= 0 && f.dia12.dias <= 7)
    return { pagadas, declaradas, pendientes, vencidas, proximas, totalF29: f29s.length }
  }, [obligaciones])

  // ── Checklist Operación Renta ─────────────────────────────────
  const checklist = useMemo(() => {
    const añoSig = currentYear + 1
    const declaradas12 = declaraciones.filter(d => d.año === currentYear && d.bloqueado).length
    const pagadas12    = declaraciones.filter(d => d.año === currentYear && d.pagada).length
    const tieneBalance = (data.ventas_reg || []).filter(v => v.estado === 'completada').length > 0
    const tieneHon     = honorarios.length > 0
    const tieneRUT     = honorarios.filter(h => !h.rut).length === 0

    return [
      { ok: declaradas12 === 12, label: 'F29 de los 12 meses declarados', detalle: `${declaradas12}/12 declarados` },
      { ok: pagadas12 === 12,    label: 'F29 de los 12 meses marcados como pagados', detalle: `${pagadas12}/12 pagados` },
      { ok: tieneBalance,        label: 'Ventas e importaciones registradas en el sistema', detalle: tieneBalance ? 'Con datos reales' : 'Sin datos — revisa Ventas' },
      { ok: !tieneHon || tieneRUT, label: 'Todos los prestadores de honorarios tienen RUT', detalle: tieneHon ? (tieneRUT ? 'RUTs completos para DJ 1879' : '⚠ Hay prestadores sin RUT') : 'Sin honorarios' },
      { ok: (data.empresa?.rut || '').length > 4, label: 'Datos de empresa completos (RUT, razón social)', detalle: data.empresa?.rut ? `RUT: ${data.empresa.rut}` : '⚠ Faltan datos en Configuración' },
      { ok: (data.empresa?.rutDueno || '').length > 4, label: 'RUT personal del dueño registrado', detalle: data.empresa?.rutDueno ? `RUT dueño: ${data.empresa.rutDueno}` : '⚠ Falta en Configuración → Datos empresa' },
    ]
  }, [data, declaraciones, honorarios, currentYear])

  const pctChecklist = Math.round(checklist.filter(c => c.ok).length / checklist.length * 100)

  const s = {
    card:  { background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14 },
    badge: (c, bg) => ({ fontSize: 10.5, fontWeight: 700, color: c, background: bg, padding: '2px 8px', borderRadius: 5, whiteSpace: 'nowrap' }),
  }

  // ── Alertas Operacionales ─────────────────────────────────────
  const alertas = useMemo(() => {
    const items = []
    const importaciones = data.importaciones || []
    const productos     = data.productos     || []

    // 1) Acuse de recibo 8 días: importaciones recibidas sin acuse
    importaciones.filter(i => i.estado === 'recibido').forEach(i => {
      const fechaRecepcion = i.fechaRecepcion || i.fecha
      if (!fechaRecepcion) return
      const recep  = new Date(fechaRecepcion + 'T12:00:00')
      const limite = new Date(recep.getTime() + 8 * 86400000)
      const diasRestantes = Math.ceil((limite - HOY) / 86400000)
      if (!i.acuseRecibo && diasRestantes <= 8) {
        items.push({
          tipo: 'acuse', prioridad: diasRestantes <= 0 ? 0 : diasRestantes <= 3 ? 1 : 2,
          titulo: `Acuse de recibo pendiente — ${i.proveedor || 'Importación'}`,
          detalle: `IMP-${i.id} · Recibido ${fechaRecepcion} · Plazo: 8 días corridos`,
          dias: diasRestantes, icon: FileCheck,
          color: diasRestantes <= 0 ? '#ef4444' : diasRestantes <= 3 ? '#c9a14a' : '#e07b39',
          nota: diasRestantes <= 0
            ? '⚠ VENCIDO — Sin acuse de recibo pierdes derecho a crédito IVA (Art. 4° Ley 19.983)'
            : `${diasRestantes} día(s) para dar acuse de recibo al proveedor`,
        })
      }
    })

    // 2) Certificado de origen: importaciones sin certificado (pierde TLC 0% → paga 6%)
    importaciones.filter(i => i.estado === 'recibido' || i.estado === 'en_transito').forEach(i => {
      if (!i.certificadoOrigen && (i.plataforma || '').toLowerCase() !== 'nacional') {
        items.push({
          tipo: 'certificado', prioridad: 3,
          titulo: `Sin Certificado de Origen — ${i.proveedor || 'Importación'}`,
          detalle: `IMP-${i.id} · Sin certificado se aplica arancel general 6% en vez de 0% (TLC Chile-China)`,
          dias: null, icon: Award,
          color: '#c9a14a',
          nota: 'Solicita el Certificate of Origin al proveedor para usar tasa 0% del TLC',
        })
      }
    })

    // 3) Ingreso pasivo > 35%: pierde calidad Pro-Pyme
    // Se calcula como proporción de ingresos no operacionales sobre ingresos totales
    const ventasNetas = (data.ventas || []).reduce((a, v) => a + (v.ingresos || 0), 0)
    const ingresosPasivos = (data.gastos_manuales || [])
      .filter(g => g.tipo === 'ingreso_pasivo' || (g.categoria || '').toLowerCase().includes('pasivo'))
      .reduce((a, g) => a + Math.abs(g.monto || 0), 0)
    const ingresoTotal = ventasNetas + ingresosPasivos
    const pctPasivo = ingresoTotal > 0 ? (ingresosPasivos / ingresoTotal) * 100 : 0
    if (pctPasivo > 25 && (regime === '14d8' || regime === '14d3')) {
      items.push({
        tipo: 'pasivo', prioridad: pctPasivo >= 35 ? 0 : 1,
        titulo: `Ingreso pasivo ${pctPasivo.toFixed(1)}% del total`,
        detalle: pctPasivo >= 35
          ? '⚠ SUPERADO LÍMITE 35% — La EIRL pierde calidad Pro-Pyme y migra automáticamente a régimen 14A (Semi-Integrado)'
          : `⚠ ALERTA — Se acerca al límite de 35%. Si supera este umbral, pierde Pro-Pyme y migra a 14A.`,
        dias: null, icon: AlertTriangle,
        color: pctPasivo >= 35 ? '#ef4444' : '#c9a14a',
        nota: `Ingresos pasivos: ${formatCLP(ingresosPasivos)} / Total: ${formatCLP(ingresoTotal)} (Art. 14D N°1 letra c) LIR)`,
      })
    }

    // 4) Productos con stock bajo (reposición urgente considerando lead time China ~45 días)
    productos.forEach(p => {
      if ((p.stock || 0) <= (p.stockMinimo || 5) && (p.stock || 0) >= 0) {
        items.push({
          tipo: 'stock', prioridad: (p.stock || 0) === 0 ? 1 : 2,
          titulo: `Stock bajo — ${p.nombre}`,
          detalle: `Stock actual: ${p.stock || 0} uds · Lead time China: ~45 días`,
          dias: null, icon: Package,
          color: (p.stock || 0) === 0 ? '#ef4444' : '#c9a14a',
          nota: 'Considera iniciar importación ahora para evitar quiebre de stock',
        })
      }
    })

    return items.sort((a, b) => a.prioridad - b.prioridad)
  }, [data, regime])

  const vistas = [
    { id: 'resumen',   label: 'Resumen',        icon: Calendar },
    { id: 'f29',       label: 'F29 Mensuales',  icon: FileText },
    { id: 'anuales',   label: 'Anuales / DDJJ', icon: Bell },
    { id: 'alertas',   label: `Alertas${alertas.length > 0 ? ` (${alertas.length})` : ''}`, icon: AlertTriangle },
    { id: 'checklist', label: 'Checklist Renta', icon: CheckCircle2 },
  ]

  // ── Render ─────────────────────────────────────────────────────
  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 21, fontWeight: 800, color: tc.textPrimary, letterSpacing: -0.5, marginBottom: 4 }}>
            Calendario Tributario
          </h1>
          <p style={{ fontSize: 12.5, color: tc.textFaint }}>
            {currentYear} · {labelRegimen(regime)} · PPM {(tasaPPM(regime, 0, currentYear) * 100).toFixed(3).replace(/\.?0+$/, '')}% · Hoy: {DIA_HOY}/{MES_HOY}/{AÑO_HOY}
          </p>
        </div>
        {/* Selector año */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button onClick={() => setAñoVista(v => v - 1)} style={{ padding: '7px 12px', borderRadius: 8, border: `1px solid ${tc.border}`, background: tc.bgCard, color: tc.textPrimary, cursor: 'pointer', fontSize: 13 }}>‹</button>
          <span style={{ fontSize: 15, fontWeight: 700, color: tc.textPrimary, minWidth: 50, textAlign: 'center' }}>{añoVista}</span>
          <button onClick={() => setAñoVista(v => v + 1)} style={{ padding: '7px 12px', borderRadius: 8, border: `1px solid ${tc.border}`, background: tc.bgCard, color: tc.textPrimary, cursor: 'pointer', fontSize: 13 }}>›</button>
        </div>
      </div>

      {/* Alertas urgentes arriba */}
      {kpis.proximas.length > 0 && (
        <div style={{ background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 10, padding: '11px 16px', marginBottom: 14, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <Bell size={14} color="#c9a14a" style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: isDark ? '#d9b45e' : '#92400e', marginBottom: 4 }}>
              🔔 {kpis.proximas.length} F29 vence{kpis.proximas.length > 1 ? 'n' : ''} en los próximos 7 días
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {kpis.proximas.map(f => (
                <span key={f.id} style={{ fontSize: 11.5, color: isDark ? '#d9b45e' : '#92400e', background: 'rgba(245,158,11,0.12)', padding: '2px 9px', borderRadius: 5 }}>
                  {f.titulo} — vence día 12
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
      {kpis.vencidas > 0 && (
        <div style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 10, padding: '11px 16px', marginBottom: 14 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#f87171' }}>
            ⚠ {kpis.vencidas} F29 vencido(s) sin declarar. Declara inmediatamente en sii.cl para evitar multas del 10% + intereses.
          </span>
        </div>
      )}

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 13, marginBottom: 16 }}>
        {[
          { label: 'F29 pagados', val: kpis.pagadas,    c: '#2e9e6b', icon: CheckCircle2, sub: `de ${kpis.totalF29} del período` },
          { label: 'F29 declarados', val: kpis.declaradas, c: '#e07b39', icon: FileText,    sub: 'Bloqueados, pendientes de pago' },
          { label: 'F29 pendientes', val: kpis.pendientes, c: kpis.vencidas > 0 ? '#ef4444' : '#c9a14a', icon: Clock, sub: kpis.vencidas > 0 ? `${kpis.vencidas} vencido(s)` : 'Sin declarar' },
          { label: 'Checklist renta', val: `${pctChecklist}%`, c: pctChecklist === 100 ? '#2e9e6b' : '#c9a14a', icon: Shield, sub: `${checklist.filter(c => c.ok).length}/${checklist.length} ítems ok`, str: true },
        ].map(({ label, val, c, icon: Ic, sub, str }) => (
          <div key={label} style={{ ...s.card, padding: '16px 18px', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: -14, right: -14, width: 56, height: 56, borderRadius: '50%', background: c + '09' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontSize: 9.5, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.9 }}>{label}</span>
              <div style={{ width: 26, height: 26, borderRadius: 7, background: c + '16', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Ic size={13} color={c} />
              </div>
            </div>
            <div style={{ fontSize: str ? 22 : 28, fontWeight: 800, color: c, fontFamily: "'JetBrains Mono',monospace", marginBottom: 4 }}>{val}</div>
            <div style={{ fontSize: 10.5, color: tc.textFaint }}>{sub}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 14, borderBottom: `1px solid ${tc.border}`, paddingBottom: 0 }}>
        {vistas.map(({ id, label, icon: Ic }) => (
          <button key={id} onClick={() => setVistaActiva(id)} style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', borderRadius: '8px 8px 0 0',
            border: `1px solid ${vistaActiva === id ? tc.border : 'transparent'}`,
            borderBottom: vistaActiva === id ? `2px solid #e07b39` : '1px solid transparent',
            background: vistaActiva === id ? tc.bgCard : 'transparent',
            color: vistaActiva === id ? tc.accentText : tc.textMuted,
            fontSize: 12.5, fontWeight: vistaActiva === id ? 700 : 500, cursor: 'pointer', marginBottom: -1 }}>
            <Ic size={13} /> {label}
          </button>
        ))}
      </div>

      {/* ══ RESUMEN ══ */}
      {vistaActiva === 'resumen' && (
        <div>
          {/* Timeline anual visual */}
          <div style={{ ...s.card, padding: 18, marginBottom: 14 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 14 }}>Timeline {añoVista}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12,1fr)', gap: 4 }}>
              {obligaciones.f29s.map((f, i) => {
                const isActual = f.mes === MES_HOY && añoVista === AÑO_HOY
                const bgColor = f.estado === 'pagado' ? '#2e9e6b' :
                                f.estado === 'declarado' ? '#e07b39' :
                                !f.relevante ? (isDark ? '#0d1c30' : '#f1f5f9') :
                                f.dia20.dias < 0 ? '#ef4444' : '#c9a14a'
                const textCol = f.estado === 'pendiente' && !f.relevante ? tc.textGhost : 'white'
                return (
                  <div key={f.id} style={{
                    textAlign: 'center', borderRadius: 8, padding: '10px 4px',
                    background: bgColor + (f.relevante || f.estado !== 'pendiente' ? '' : '33'),
                    border: isActual ? `2px solid #e07b39` : '2px solid transparent',
                    opacity: f.relevante || f.estado !== 'pendiente' ? 1 : 0.4,
                  }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: f.relevante || f.estado !== 'pendiente' ? textCol : tc.textGhost }}>
                      {MESES_FULL[i].slice(0, 3)}
                    </div>
                    <div style={{ fontSize: 14, marginTop: 4 }}>
                      {f.estado === 'pagado' ? '✅' : f.estado === 'declarado' ? '🔒' : !f.relevante ? '·' : f.dia20.dias < 0 ? '❌' : '⏳'}
                    </div>
                  </div>
                )
              })}
            </div>
            <div style={{ display: 'flex', gap: 14, marginTop: 12, flexWrap: 'wrap' }}>
              {[['✅', '#2e9e6b', 'Pagado'], ['🔒', '#e07b39', 'Declarado'], ['⏳', '#c9a14a', 'Pendiente'], ['❌', '#ef4444', 'Vencido']].map(([em, c, l]) => (
                <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: tc.textFaint }}>
                  <span>{em}</span> {l}
                </div>
              ))}
            </div>
          </div>

          {/* Próximas obligaciones */}
          <div style={{ ...s.card, overflow: 'hidden' }}>
            <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Próximas obligaciones</div>
              <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Ordenadas por fecha de vencimiento</div>
            </div>
            {[
              ...obligaciones.f29s
                .filter(f => f.estado !== 'pagado' && f.relevante && f.dia12.dias >= -30)
                .slice(0, 3)
                .map(f => ({
                  titulo: f.titulo, subtitulo: `Vence día 12 → ${f.dia12.fecha}`,
                  dias: f.dia12.dias, icon: FileText, estado: f.estado, color: '#e07b39',
                  monto: f.monto,
                })),
              ...obligaciones.anuales
                .filter(a => a.aplica && a.estado !== 'pagado' && a.dias >= -30 && a.dias <= 365)
                .map(a => ({
                  titulo: a.titulo, subtitulo: `Vence ${a.fecha}`,
                  dias: a.dias, icon: a.icon, estado: a.estado, color: a.color, monto: a.monto,
                })),
            ].sort((a, b) => a.dias - b.dias).slice(0, 6).map((item, i) => {
              const cd = colorDias(item.dias)
              const Ic = item.icon
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
                  <div style={{ width: 36, height: 36, borderRadius: 9, background: cd.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Ic size={15} color={cd.c} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: tc.textPrimary }}>{item.titulo}</div>
                    <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>{item.subtitulo}</div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={s.badge(cd.c, cd.bg)}>
                      {item.dias < 0 ? '⚠ Vencido' : item.dias === 0 ? 'Hoy' : `${item.dias}d`}
                    </div>
                    {item.monto && (
                      <div style={{ fontSize: 11.5, color: tc.textFaint, marginTop: 3, fontFamily: "'JetBrains Mono',monospace" }}>
                        {formatCLP(item.monto)}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ══ F29 MENSUALES ══ */}
      {vistaActiva === 'f29' && (
        <div style={{ ...s.card, overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>F29 — Los 12 meses de {añoVista}</div>
            <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Día 12 = pago papel · Día 20 = online · Día 28 = sin movimiento</div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                  {['Mes', 'Estado', 'Vence día 12', 'Vence día 20', 'Total a pagar', 'IVA', 'PPM'].map(h => (
                    <th key={h} style={{ padding: '9px 14px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.7, textAlign: 'left', background: isDark ? '#06101e' : '#f8fafc' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {obligaciones.f29s.map(f => {
                  const cd12 = colorDias(f.dia12.dias)
                  const esActual = f.mes === MES_HOY && añoVista === AÑO_HOY
                  const estadoLabel = { pagado: '✅ Pagado', declarado: '🔒 Declarado', pendiente: f.relevante ? (f.dia20.dias < 0 ? '❌ Vencido' : '⏳ Pendiente') : '· Futuro' }
                  const estadoColor = { pagado: '#2e9e6b', declarado: '#e07b39', pendiente: f.relevante ? (f.dia20.dias < 0 ? '#ef4444' : '#c9a14a') : tc.textGhost }
                  return (
                    <tr key={f.id} style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}`, background: esActual ? (isDark ? 'rgba(224,123,57,0.05)' : 'rgba(219,234,254,0.2)') : 'transparent' }}>
                      <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: esActual ? 700 : 500, color: esActual ? tc.accentText : tc.textPrimary }}>
                        {MESES_FULL[f.mes - 1]}
                        {esActual && <span style={{ fontSize: 9.5, color: tc.accentText, marginLeft: 6, background: tc.accentBg, padding: '1px 5px', borderRadius: 4 }}>HOY</span>}
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        <span style={s.badge(estadoColor[f.estado], estadoColor[f.estado] + '18')}>
                          {estadoLabel[f.estado]}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        {f.relevante && (
                          <span style={s.badge(cd12.c, cd12.bg)}>
                            {f.dia12.dias < 0 ? 'Vencido' : f.dia12.dias === 0 ? 'Hoy' : `${f.dia12.dias}d · ${f.dia12.fecha}`}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '10px 14px', fontSize: 11, color: tc.textFaint, fontFamily: "'JetBrains Mono',monospace" }}>
                        {f.relevante ? f.dia20.fecha : '—'}
                      </td>
                      <td style={{ padding: '10px 14px', fontSize: 12.5, fontWeight: 600, color: f.decl?.totalAPagar > 0 ? '#f87171' : f.decl?.totalAPagar === 0 ? '#2e9e6b' : tc.textGhost, fontFamily: "'JetBrains Mono',monospace" }}>
                        {f.decl?.totalAPagar != null ? formatCLP(f.decl.totalAPagar) : '—'}
                      </td>
                      <td style={{ padding: '10px 14px', fontSize: 11.5, color: tc.textMuted, fontFamily: "'JetBrains Mono',monospace" }}>
                        {f.decl?.ivaAPagar != null ? formatCLP(Math.max(0, f.decl.ivaAPagar)) : '—'}
                      </td>
                      <td style={{ padding: '10px 14px', fontSize: 11.5, color: '#c9a14a', fontFamily: "'JetBrains Mono',monospace" }}>
                        {f.decl?.ppm != null ? formatCLP(f.decl.ppm) : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══ ANUALES / DDJJ ══ */}
      {vistaActiva === 'anuales' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {obligaciones.anuales.map(a => {
            const cd  = colorDias(a.dias)
            const Ic  = a.icon
            return (
              <div key={a.id} style={{ ...s.card, overflow: 'hidden' }}>
                <div style={{ padding: '14px 18px', display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                  <div style={{ width: 40, height: 40, borderRadius: 10, background: a.color + '18', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Ic size={18} color={a.color} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: tc.textPrimary }}>{a.titulo}</div>
                      {a.estado === 'informativo'
                        ? <span style={s.badge('#1f8a9b', 'rgba(31,138,155,0.1)')}>📅 Informativo</span>
                        : a.estado === 'no_aplica'
                          ? <span style={s.badge(tc.textGhost, isDark ? '#0d1c30' : '#f1f5f9')}>No aplica</span>
                          : <span style={s.badge(cd.c, cd.bg)}>{a.dias < 0 ? '⚠ Vencido' : a.dias === 0 ? 'Hoy' : `${a.dias}d restantes`}</span>
                      }
                    </div>
                    <div style={{ fontSize: 12, color: tc.textFaint, marginBottom: 6 }}>{a.subtitulo}</div>
                    <div style={{ fontSize: 12, color: tc.textMuted, lineHeight: 1.6 }}>{a.descripcion}</div>
                    <div style={{ marginTop: 8, fontSize: 11.5, color: a.aplica ? tc.accentText : tc.textGhost, background: a.aplica ? tc.accentBg : 'transparent', padding: a.aplica ? '3px 9px' : '0', borderRadius: 5, display: 'inline-block' }}>
                      {a.nota}
                    </div>
                    {a.monto && (
                      <div style={{ marginTop: 6, fontSize: 12.5, fontWeight: 700, color: '#1f8a9b', fontFamily: "'JetBrains Mono',monospace" }}>
                        Total a informar: {formatCLP(a.monto)}
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: 11.5, color: tc.textGhost, marginBottom: 3 }}>Vencimiento</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, fontFamily: "'JetBrains Mono',monospace" }}>{a.fecha}</div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ══ ALERTAS OPERACIONALES ══ */}
      {vistaActiva === 'alertas' && (
        <div>
          {/* Info */}
          <div style={{ background: isDark ? 'rgba(224,123,57,0.05)' : 'rgba(219,234,254,0.4)', border: `1px solid ${isDark ? 'rgba(224,123,57,0.12)' : '#bfdbfe'}`, borderRadius: 10, padding: '10px 14px', marginBottom: 14, display: 'flex', gap: 9 }}>
            <Info size={13} color={tc.accentText} style={{ flexShrink: 0, marginTop: 1 }} />
            <div style={{ fontSize: 11.5, color: isDark ? '#f3a977' : '#c75f1e', lineHeight: 1.65 }}>
              <strong>Acuse de recibo:</strong> Plazo de 8 días corridos para dar acuse (Ley 19.983). Sin acuse, pierdes crédito IVA.<br />
              <strong>Certificado de origen:</strong> Necesario para usar tasa 0% del TLC Chile-China. Sin certificado aplica 6% general.<br />
              <strong>Ingreso pasivo &gt;35%:</strong> La EIRL pierde calidad Pro-Pyme y migra automáticamente a régimen 14A (Art. 14D N°1 letra c).
            </div>
          </div>

          {alertas.length === 0 ? (
            <div style={{ ...s.card, padding: 48, textAlign: 'center' }}>
              <CheckCircle2 size={36} color="#2e9e6b" style={{ marginBottom: 12 }} />
              <div style={{ fontSize: 14, fontWeight: 600, color: '#2e9e6b' }}>Sin alertas activas</div>
              <div style={{ fontSize: 12, color: tc.textFaint, marginTop: 4 }}>Todas las importaciones y obligaciones están al día</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {alertas.map((a, i) => {
                const Ic = a.icon
                return (
                  <div key={i} style={{ ...s.card, padding: '14px 18px', display: 'flex', gap: 14, alignItems: 'flex-start', borderLeft: `3px solid ${a.color}` }}>
                    <div style={{ width: 36, height: 36, borderRadius: 9, background: a.color + '16', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Ic size={16} color={a.color} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, marginBottom: 3 }}>{a.titulo}</div>
                      <div style={{ fontSize: 12, color: tc.textMuted, lineHeight: 1.6, marginBottom: 6 }}>{a.detalle}</div>
                      <div style={{ fontSize: 11.5, color: a.color, background: a.color + '12', padding: '3px 9px', borderRadius: 5, display: 'inline-block' }}>{a.nota}</div>
                    </div>
                    {a.dias !== null && (
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <span style={s.badge(a.dias <= 0 ? '#ef4444' : a.dias <= 3 ? '#c9a14a' : '#2e9e6b', (a.dias <= 0 ? '#ef4444' : a.dias <= 3 ? '#c9a14a' : '#2e9e6b') + '18')}>
                          {a.dias <= 0 ? 'Vencido' : `${a.dias}d`}
                        </span>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ══ CHECKLIST OPERACIÓN RENTA ══ */}
      {vistaActiva === 'checklist' && (
        <div>
          {/* Barra progreso */}
          <div style={{ ...s.card, padding: '18px 20px', marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: tc.textPrimary }}>
                Preparación para F22 y Operación Renta {currentYear + 1}
              </div>
              <span style={{ fontSize: 24, fontWeight: 800, color: pctChecklist === 100 ? '#2e9e6b' : '#c9a14a', fontFamily: "'JetBrains Mono',monospace" }}>
                {pctChecklist}%
              </span>
            </div>
            <div style={{ height: 8, background: isDark ? '#0e1e35' : '#e2e8f0', borderRadius: 4, overflow: 'hidden', marginBottom: 6 }}>
              <div style={{ height: '100%', width: `${pctChecklist}%`, background: pctChecklist === 100 ? '#2e9e6b' : 'linear-gradient(90deg,#e07b39,#1f8a9b)', borderRadius: 4, transition: 'width .5s' }} />
            </div>
            <div style={{ fontSize: 11, color: tc.textFaint }}>
              {pctChecklist === 100
                ? '✅ Todo listo para la Operación Renta — puedes declarar el F22 sin problemas'
                : `Completa los ítems pendientes antes del 30 de abril ${currentYear + 1}`}
            </div>
          </div>

          {/* Ítems */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {checklist.map((item, i) => (
              <div key={i} style={{ ...s.card, padding: '14px 18px', display: 'flex', gap: 14, alignItems: 'flex-start', borderLeft: `3px solid ${item.ok ? '#2e9e6b' : '#c9a14a'}` }}>
                <div style={{ width: 28, height: 28, borderRadius: 8, background: item.ok ? 'rgba(46,158,107,0.12)' : 'rgba(245,158,11,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>
                  {item.ok
                    ? <CheckCircle2 size={16} color="#2e9e6b" />
                    : <AlertCircle size={16} color="#c9a14a" />
                  }
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: item.ok ? tc.textPrimary : tc.textPrimary, marginBottom: 3 }}>{item.label}</div>
                  <div style={{ fontSize: 11.5, color: item.ok ? '#2e9e6b' : '#d9b45e' }}>{item.detalle}</div>
                </div>
                <div style={s.badge(item.ok ? '#2e9e6b' : '#c9a14a', item.ok ? 'rgba(46,158,107,0.1)' : 'rgba(245,158,11,0.08)')}>
                  {item.ok ? 'OK' : 'Pendiente'}
                </div>
              </div>
            ))}
          </div>

          {/* Guía pasos finales */}
          <div style={{ ...s.card, padding: '16px 20px', marginTop: 14 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary, marginBottom: 12 }}>Pasos para cerrar la Operación Renta {currentYear + 1}</div>
            {[
              { n: '1', fecha: `27/3/${currentYear + 1}`, accion: 'Presentar DJ 1879 (honorarios) y DJ 1887 (sueldos) si aplica', donde: 'sii.cl → Declaraciones Juradas' },
              { n: '2', fecha: `1-15/4/${currentYear + 1}`, accion: 'Revisar propuesta F22 pre-llenada del SII', donde: 'sii.cl → Formulario 22 → Ver propuesta' },
              { n: '3', fecha: `30/4/${currentYear + 1}`, accion: 'Presentar F22 Empresa y F22 Personal (IGC)', donde: 'sii.cl → F22 Empresa (RUT empresa) + F22 Personal (RUT dueño)' },
              { n: '4', fecha: `Mayo ${currentYear + 1}`, accion: 'Recibir devolución o pagar diferencia', donde: 'Transferencia SII → cuenta bancaria registrada' },
            ].map(({ n, fecha, accion, donde }) => (
              <div key={n} style={{ display: 'flex', gap: 12, marginBottom: 12, paddingBottom: 12, borderBottom: `1px solid ${tc.borderFaint}` }}>
                <div style={{ width: 26, height: 26, borderRadius: '50%', background: '#e07b39', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, flexShrink: 0 }}>{n}</div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: tc.accentText, marginBottom: 2 }}>{fecha}</div>
                  <div style={{ fontSize: 13, color: tc.textPrimary, marginBottom: 2 }}>{accion}</div>
                  <div style={{ fontSize: 11, color: tc.textFaint }}>{donde}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
