import { useState, useRef } from 'react'
import {
  Settings, Building2, User, Save, Download, Upload,
  Trash2, AlertCircle, CheckCircle2, RefreshCw, Info,
  ChevronDown, ChevronUp, Database, Shield, Globe, FileText,
} from 'lucide-react'
import { storage } from './storage.js'
import { DARK } from './theme.js'
import { validateNumber, validarRUT, formatRUT, errorBorderStyle, errorMsgStyle } from './utils/validation.js'
import { validateBackupSchema, summarizeBackup } from './utils/backupSchema.js'

// ─── Sección colapsable ────────────────────────────────────
function Seccion({ titulo, subtitulo, icon: Ic, children, defaultOpen = true, t, isDark }) {
  const tc = t || DARK
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, overflow: 'hidden', marginBottom: 14 }}>
      <button onClick={() => setOpen(!open)} style={{ width: '100%', padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {Ic && <div style={{ width: 30, height: 30, borderRadius: 8, background: isDark ? 'rgba(37,99,235,0.12)' : 'rgba(219,234,254,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Ic size={14} color={tc.accentText} />
          </div>}
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>{titulo}</div>
            {subtitulo && <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>{subtitulo}</div>}
          </div>
        </div>
        {open ? <ChevronUp size={15} color={tc.textFaint} /> : <ChevronDown size={15} color={tc.textFaint} />}
      </button>
      {open && <div style={{ padding: '0 18px 18px' }}>{children}</div>}
    </div>
  )
}

// ─── Campo de formulario ──────────────────────────────────
function Campo({ label, value, onChange, placeholder, type = 'text', hint, disabled, tc, error, suffix }) {
  return (
    <div>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input
          type={type} value={value} placeholder={placeholder} disabled={disabled}
          onChange={e => onChange(e.target.value)}
          style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: `1px solid ${error ? '#ef4444' : tc.borderInput}`, background: disabled ? (tc === DARK ? '#060c1a' : '#f1f5f9') : tc.bgInput, color: disabled ? tc.textFaint : tc.textPrimary, fontSize: 13, outline: 'none', fontFamily: "'Plus Jakarta Sans',sans-serif", cursor: disabled ? 'not-allowed' : 'text', boxSizing: 'border-box' }}
          onFocus={e => { if (!disabled) e.target.style.borderColor = error ? '#ef4444' : '#3b82f6' }}
          onBlur={e  => { e.target.style.borderColor = error ? '#ef4444' : tc.borderInput }}
        />
        {suffix}
      </div>
      {error && <div style={errorMsgStyle}>{error}</div>}
      {!error && hint && <div style={{ fontSize: 10.5, color: tc.textGhost, marginTop: 3 }}>{hint}</div>}
    </div>
  )
}

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────
export default function Configuracion({ data, currentYear, allData, years, onDataChange, onConfigChange, utmRate, t, isDark }) {
  const tc = t || DARK

  // ── Estado empresa ──────────────────────────────────────
  const empresa = data.empresa || {}
  const [form, setForm] = useState({
    razonSocial:    empresa.razonSocial    || '',
    rut:            empresa.rut            || '',
    rutDueno:       empresa.rutDueno       || '',
    nombreDueno:    empresa.nombreDueno    || '',
    giro:           empresa.giro           || 'Importación y comercialización de productos',
    direccion:      empresa.direccion      || '',
    comuna:         empresa.comuna         || '',
    ciudad:         empresa.ciudad         || 'Santiago',
    telefono:       empresa.telefono       || '',
    email:          empresa.email          || '',
  })
  const [guardado, setGuardado] = useState(false)
  const [msgExport, setMsgExport] = useState('')
  const [msgImport, setMsgImport] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const [confirmDeleteYear, setConfirmDeleteYear] = useState(false)
  const [errors, setErrors]       = useState({})
  const [storageUsage, setStorageUsage] = useState(null)
  const [backupPreview, setBackupPreview] = useState(null)
  const fileRef = useRef(null)

  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setErrors(e => ({ ...e, [k]: null })) }

  // Validación RUT en tiempo real
  const rutValidation      = form.rut      ? validarRUT(form.rut)      : null
  const rutDuenoValidation = form.rutDueno ? validarRUT(form.rutDueno) : null

  const rutSuffix = (validation) => {
    if (!validation) return null
    return validation.valid
      ? <CheckCircle2 size={15} color="#10b981" />
      : <AlertCircle size={15} color="#ef4444" />
  }

  // Storage usage refresh
  const refreshStorage = () => { setStorageUsage(storage.getUsage()) }
  useState(() => refreshStorage())

  const guardarEmpresa = () => {
    // Validar RUTs antes de guardar
    const newErrors = {}
    if (form.rut && !validarRUT(form.rut).valid) newErrors.rut = validarRUT(form.rut).error
    if (form.rutDueno && !validarRUT(form.rutDueno).valid) newErrors.rutDueno = validarRUT(form.rutDueno).error
    if (Object.keys(newErrors).length) { setErrors(newErrors); return }
    onDataChange({ ...data, empresa: { ...form } })
    setGuardado(true)
    setTimeout(() => setGuardado(false), 2500)
  }

  // ── Exportar toda la BD ─────────────────────────────────
  const exportarBD = () => {
    try {
      const exportData = {
        version:     '1.0',
        exportDate:  new Date().toISOString(),
        appName:     'Jet Manager',
        years,
        currentYear,
        data:        allData,
      }
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' })
      const url  = URL.createObjectURL(blob)
      const a    = document.createElement('a')
      a.href     = url
      a.download = `jet-manager-backup-${currentYear}-${new Date().toISOString().split('T')[0]}.json`
      a.click()
      URL.revokeObjectURL(url)
      setMsgExport('✅ Respaldo exportado correctamente')
      setTimeout(() => setMsgExport(''), 3000)
    } catch {
      setMsgExport('❌ Error al exportar')
    }
  }

  // ── Importar BD (con validación de schema y preview) ────
  const importarBD = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      try {
        const json = JSON.parse(ev.target.result)
        const validation = validateBackupSchema(json)
        if (!validation.valid) {
          setMsgImport('❌ Respaldo inválido:\n• ' + validation.errors.slice(0, 5).join('\n• '))
          setTimeout(() => setMsgImport(''), 6000)
          return
        }
        // Mostrar preview antes de importar
        setBackupPreview({ json, summary: summarizeBackup(json) })
      } catch {
        setMsgImport('❌ Archivo inválido o corrupto')
        setTimeout(() => setMsgImport(''), 4000)
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const confirmarImport = () => {
    if (!backupPreview) return
    const json = backupPreview.json
    for (const [year, yearData] of Object.entries(json.data)) {
      storage.set(`jet_data_${year}`, JSON.stringify(yearData))
    }
    storage.set('jet_config', JSON.stringify({
      currentYear: json.currentYear || currentYear,
      years:       json.years,
      isDark:      isDark,
    }))
    setBackupPreview(null)
    setMsgImport('✅ Respaldo importado — recargando...')
    setTimeout(() => window.location.reload(), 1200)
  }

  // ── Resetear año actual ─────────────────────────────────
  const resetearAño = () => {
    onConfigChange({ action: 'resetYear', year: currentYear })
    setConfirmReset(false)
  }

  // ── Eliminar año completo ──────────────────────────────
  const eliminarAño = () => {
    onConfigChange({ action: 'deleteYear', year: currentYear })
    setConfirmDeleteYear(false)
  }

  const inpStyle = {
    width: '100%', padding: '9px 12px', borderRadius: 8,
    border: `1px solid ${tc.borderInput}`, background: tc.bgInput,
    color: tc.textPrimary, fontSize: 13, outline: 'none',
    fontFamily: "'Plus Jakarta Sans',sans-serif", boxSizing: 'border-box',
  }

  // formatRUT y validarRUT importados desde utils/validation.js

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 18 }}>
        <h1 style={{ fontSize: 21, fontWeight: 800, color: tc.textPrimary, letterSpacing: -0.5, marginBottom: 4 }}>
          Configuración
        </h1>
        <p style={{ fontSize: 12.5, color: tc.textFaint }}>
          Datos de empresa, respaldos y ajustes del sistema
        </p>
      </div>

      {/* ══ DATOS EMPRESA ══ */}
      <Seccion titulo="Datos de la Empresa EIRL" subtitulo="Información fiscal y de contacto" icon={Building2} t={tc} isDark={isDark}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
          <Campo label="Razón social" value={form.razonSocial} onChange={v => set('razonSocial', v)}
            placeholder="Ej: Juan Pérez Ventas EIRL" tc={tc} />
          <Campo label="RUT empresa" value={form.rut} onChange={v => set('rut', formatRUT(v))}
            placeholder="76.123.456-7" hint="Formato: XX.XXX.XXX-X" tc={tc}
            error={errors.rut} suffix={rutSuffix(rutValidation)} />
          <Campo label="Giro comercial" value={form.giro} onChange={v => set('giro', v)}
            placeholder="Importación y comercialización..." tc={tc} />
          <Campo label="Dirección" value={form.direccion} onChange={v => set('direccion', v)}
            placeholder="Calle, número, oficina" tc={tc} />
          <Campo label="Comuna" value={form.comuna} onChange={v => set('comuna', v)}
            placeholder="Las Condes" tc={tc} />
          <Campo label="Ciudad" value={form.ciudad} onChange={v => set('ciudad', v)}
            placeholder="Santiago" tc={tc} />
          <Campo label="Teléfono" value={form.telefono} onChange={v => set('telefono', v)}
            placeholder="+56 9 1234 5678" tc={tc} />
          <Campo label="Email" value={form.email} onChange={v => set('email', v)}
            placeholder="contacto@empresa.cl" type="email" tc={tc} />
        </div>

        <div style={{ borderTop: `1px solid ${tc.borderFaint}`, paddingTop: 14, marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: tc.textMuted, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.8 }}>Representante Legal / Dueño</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Campo label="Nombre completo del dueño" value={form.nombreDueno} onChange={v => set('nombreDueno', v)}
              placeholder="Juan Pérez González" tc={tc} />
            <Campo label="RUT dueño (persona natural)" value={form.rutDueno} onChange={v => set('rutDueno', formatRUT(v))}
              placeholder="12.345.678-9" hint="Para F22 e IGC personal" tc={tc}
              error={errors.rutDueno} suffix={rutSuffix(rutDuenoValidation)} />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={guardarEmpresa} style={{
            display: 'flex', alignItems: 'center', gap: 7, padding: '9px 20px', borderRadius: 10,
            background: guardado ? 'rgba(16,185,129,0.12)' : 'linear-gradient(135deg,#1d4ed8,#0891b2)',
            border: guardado ? '1px solid rgba(16,185,129,0.3)' : 'none',
            color: guardado ? '#34d399' : 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer', transition: 'all .2s' }}>
            {guardado ? <><CheckCircle2 size={14} /> Guardado</> : <><Save size={14} /> Guardar datos</>}
          </button>
        </div>
      </Seccion>

      {/* ══ AÑO ACTIVO ══ */}
      <Seccion titulo="Año en curso y régimen" subtitulo={`Mostrando datos de ${currentYear}`} icon={Globe} defaultOpen={false} t={tc} isDark={isDark}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
          <div style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 10, padding: '14px 16px', border: `1px solid ${tc.border}` }}>
            <div style={{ fontSize: 10, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 }}>Año activo</div>
            <div style={{ fontSize: 26, fontWeight: 800, color: tc.accentText }}>{currentYear}</div>
            <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 3 }}>Cambia desde el selector en el sidebar</div>
          </div>
          <div style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 10, padding: '14px 16px', border: `1px solid ${tc.border}` }}>
            <div style={{ fontSize: 10, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 }}>Régimen tributario</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: data.regime === '14d8' ? tc.accentText : '#fbbf24' }}>
              {data.regime === '14d8' ? 'Pro-Pyme Transparente' : 'Régimen General'}
            </div>
            <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 3 }}>Cambia desde el selector en el topbar</div>
          </div>
          <div style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 10, padding: '14px 16px', border: `1px solid ${tc.border}` }}>
            <div style={{ fontSize: 10, color: tc.textGhost, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 }}>Años con datos</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
              {years.map(y => (
                <span key={y} style={{ fontSize: 12.5, fontWeight: 700, color: y === currentYear ? tc.accentText : tc.textMuted, background: y === currentYear ? tc.accentBg : (isDark ? '#0d1c30' : '#f1f5f9'), padding: '3px 10px', borderRadius: 6 }}>
                  {y}
                </span>
              ))}
            </div>
          </div>
        </div>
      </Seccion>

      {/* ══ PARÁMETROS TRIBUTARIOS AVANZADOS ══ */}
      <Seccion titulo="Parámetros tributarios avanzados" subtitulo="Capital, pérdidas acumuladas, IPC y datos para corrección monetaria" icon={FileText} defaultOpen={false} t={tc} isDark={isDark}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 12, marginBottom: 14 }}>
          <Campo label="Capital aportado (CLP)" value={data.capital_aportado || ''} onChange={v => {
              const r = validateNumber(v, { min: 0, integer: true, label: 'Capital' })
              if (r.valid) onDataChange({ ...data, capital_aportado: r.value })
              else setErrors(e => ({ ...e, capital: r.error }))
            }} placeholder="0" hint="Capital inicial aportado por el dueño de la EIRL" tc={tc} error={errors.capital} />
          <Campo label="Variación IPC anual (%)" value={data.ipc_variacion ? (data.ipc_variacion * 100).toFixed(2) : ''} onChange={v => {
              const r = validateNumber(v, { min: -50, max: 100, label: 'IPC' })
              if (r.valid) onDataChange({ ...data, ipc_variacion: r.value / 100 })
              else setErrors(e => ({ ...e, ipc: r.error }))
            }} placeholder="4.5" hint="Para corrección monetaria simplificada (14D3). Ej: 4.5 = 4,5%" tc={tc} error={errors.ipc} />
          <Campo label="Pérdida tributaria acumulada (CLP)" value={data.perdida_acumulada || ''} onChange={v => {
              const r = validateNumber(v, { min: 0, integer: true, label: 'Pérdida' })
              if (r.valid) onDataChange({ ...data, perdida_acumulada: r.value })
              else setErrors(e => ({ ...e, perdida: r.error }))
            }} placeholder="0" hint="Art. 31 N°3 LIR — arrastre de pérdidas de años anteriores" tc={tc} error={errors.perdida} />
          <Campo label="Ingreso diferido total (CLP)" value={data.ingreso_diferido_total || ''} onChange={v => {
              const r = validateNumber(v, { min: 0, integer: true, label: 'Ingreso diferido' })
              if (r.valid) onDataChange({ ...data, ingreso_diferido_total: r.value })
              else setErrors(e => ({ ...e, ingDif: r.error }))
            }} placeholder="0" hint="Solo si migró desde otro régimen. Se amortiza en cuotas anuales" tc={tc} error={errors.ingDif} />
          <Campo label="Años amortización ingreso diferido" value={data.ingreso_diferido_anios || ''} onChange={v => {
              const r = validateNumber(v, { min: 1, max: 10, integer: true, label: 'Años' })
              if (r.valid) onDataChange({ ...data, ingreso_diferido_anios: r.value })
              else setErrors(e => ({ ...e, ingDifAnios: r.error }))
            }} placeholder="5" hint="Número de años para amortizar el ingreso diferido (por defecto 5)" tc={tc} error={errors.ingDifAnios} />
          <Campo label="Ingresos pasivos anuales (CLP)" value={data.ingresos_pasivos || ''} onChange={v => {
              const r = validateNumber(v, { min: 0, integer: true, label: 'Ingresos pasivos' })
              if (r.valid) onDataChange({ ...data, ingresos_pasivos: r.value })
              else setErrors(e => ({ ...e, ingPas: r.error }))
            }} placeholder="0" hint="Arriendo, intereses, dividendos. Límite: 35% del total para mantener Pro-Pyme" tc={tc} error={errors.ingPas} />
        </div>
        <div style={{ background: isDark ? 'rgba(37,99,235,0.06)' : 'rgba(219,234,254,0.4)', border: `1px solid ${isDark ? 'rgba(37,99,235,0.15)' : '#bfdbfe'}`, borderRadius: 9, padding: '10px 14px', fontSize: 11.5, color: isDark ? '#93c5fd' : '#1d4ed8', lineHeight: 1.6 }}>
          <strong>Nota:</strong> Estos valores se guardan automáticamente al modificarlos. Se usan en el F22, Balance General y proyecciones.
          El IPC se puede consultar en <strong>ine.cl</strong> o <strong>mindicador.cl</strong>.
        </div>
      </Seccion>

      {/* ══ RESPALDO ══ */}
      <Seccion titulo="Respaldo y restauración" subtitulo="Exporta o importa toda la base de datos del sistema" icon={Database} defaultOpen={false} t={tc} isDark={isDark}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>

          {/* Exportar */}
          <div style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 10, padding: '16px 18px', border: `1px solid ${tc.border}` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 10 }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(16,185,129,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Download size={15} color="#10b981" />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary }}>Exportar respaldo</div>
                <div style={{ fontSize: 11, color: tc.textFaint }}>Descarga un archivo .json con todos tus datos</div>
              </div>
            </div>
            <div style={{ fontSize: 11.5, color: tc.textFaint, marginBottom: 12, lineHeight: 1.6 }}>
              Incluye ventas, importaciones, productos, F29, gastos y retiros de <strong>todos los años</strong>.
              Guarda este archivo en un lugar seguro como respaldo.
            </div>
            <button onClick={exportarBD} style={{
              width: '100%', padding: '9px', borderRadius: 8,
              background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)',
              color: '#34d399', fontSize: 13, fontWeight: 700, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(16,185,129,0.18)'}
              onMouseLeave={e => e.currentTarget.style.background = 'rgba(16,185,129,0.1)'}>
              <Download size={13} /> Descargar respaldo .json
            </button>
            {msgExport && <div style={{ marginTop: 8, fontSize: 12, color: msgExport.startsWith('✅') ? '#34d399' : '#f87171' }}>{msgExport}</div>}
          </div>

          {/* Importar */}
          <div style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 10, padding: '16px 18px', border: `1px solid ${tc.border}` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 10 }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(99,102,241,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Upload size={15} color="#818cf8" />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary }}>Restaurar respaldo</div>
                <div style={{ fontSize: 11, color: tc.textFaint }}>Carga un archivo .json exportado anteriormente</div>
              </div>
            </div>
            <div style={{ background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: 7, padding: '7px 10px', marginBottom: 12, fontSize: 11.5, color: isDark ? '#fbbf24' : '#92400e', lineHeight: 1.5 }}>
              ⚠️ <strong>Atención:</strong> Restaurar sobreescribe todos los datos actuales. Exporta un respaldo primero.
            </div>
            <input ref={fileRef} type="file" accept=".json" onChange={importarBD} style={{ display: 'none' }} />
            <button onClick={() => fileRef.current?.click()} style={{
              width: '100%', padding: '9px', borderRadius: 8,
              background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.25)',
              color: '#818cf8', fontSize: 13, fontWeight: 700, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(99,102,241,0.18)'}
              onMouseLeave={e => e.currentTarget.style.background = 'rgba(99,102,241,0.1)'}>
              <Upload size={13} /> Seleccionar archivo .json
            </button>
            {msgImport && <div style={{ marginTop: 8, fontSize: 12, color: msgImport.startsWith('✅') ? '#34d399' : '#f87171' }}>{msgImport}</div>}
          </div>
        </div>
      </Seccion>

      {/* ══ ZONA DE PELIGRO ══ */}
      <Seccion titulo="Zona de peligro" subtitulo="Acciones irreversibles — úsalas con cuidado" icon={Shield} defaultOpen={false} t={tc} isDark={isDark}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}>

          {/* Limpiar año */}
          <div style={{ background: isDark ? '#060c1a' : '#fff8f8', borderRadius: 10, padding: '16px 18px', border: `1px solid rgba(239,68,68,0.2)` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 10 }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(239,68,68,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <RefreshCw size={14} color="#ef4444" />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#f87171' }}>Reiniciar año {currentYear}</div>
                <div style={{ fontSize: 11, color: tc.textFaint }}>Borra ventas, importaciones y gastos del año</div>
              </div>
            </div>
            <div style={{ fontSize: 11.5, color: tc.textFaint, marginBottom: 12, lineHeight: 1.6 }}>
              Mantiene el catálogo de productos pero elimina todas las ventas, importaciones, declaraciones F29 y retiros de <strong>{currentYear}</strong>.
            </div>
            {!confirmReset ? (
              <button onClick={() => setConfirmReset(true)} style={{
                width: '100%', padding: '8px', borderRadius: 8,
                background: 'transparent', border: '1px solid rgba(239,68,68,0.3)',
                color: '#f87171', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                Reiniciar año {currentYear}
              </button>
            ) : (
              <div>
                <div style={{ fontSize: 12, color: '#f87171', marginBottom: 8, fontWeight: 600 }}>
                  ¿Confirmas? Esta acción no se puede deshacer.
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => setConfirmReset(false)} style={{ flex: 1, padding: '8px', borderRadius: 8, background: 'transparent', border: `1px solid ${tc.border}`, color: tc.textMuted, fontSize: 12.5, cursor: 'pointer' }}>
                    Cancelar
                  </button>
                  <button onClick={resetearAño} style={{ flex: 1, padding: '8px', borderRadius: 8, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                    Sí, reiniciar
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Eliminar año completo */}
          <div style={{ background: isDark ? '#060c1a' : '#fff8f8', borderRadius: 10, padding: '16px 18px', border: `1px solid rgba(239,68,68,0.2)` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 10 }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(239,68,68,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Trash2 size={14} color="#ef4444" />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#f87171' }}>Eliminar año {currentYear}</div>
                <div style={{ fontSize: 11, color: tc.textFaint }}>Borra el año completo del sistema</div>
              </div>
            </div>
            <div style={{ fontSize: 11.5, color: tc.textFaint, marginBottom: 12, lineHeight: 1.6 }}>
              Elimina <strong>{currentYear}</strong> de la lista de años y borra todos sus datos de localStorage. No se puede deshacer.
            </div>
            {years.length <= 1 ? (
              <div style={{ fontSize: 11.5, color: tc.textGhost, fontStyle: 'italic', padding: '8px 0' }}>
                No puedes eliminar el único año registrado.
              </div>
            ) : !confirmDeleteYear ? (
              <button onClick={() => setConfirmDeleteYear(true)} style={{
                width: '100%', padding: '8px', borderRadius: 8,
                background: 'transparent', border: '1px solid rgba(239,68,68,0.3)',
                color: '#f87171', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                Eliminar año {currentYear}
              </button>
            ) : (
              <div>
                <div style={{ fontSize: 12, color: '#f87171', marginBottom: 8, fontWeight: 600 }}>
                  ¿Confirmas? Se eliminará {currentYear} permanentemente.
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => setConfirmDeleteYear(false)} style={{ flex: 1, padding: '8px', borderRadius: 8, background: 'transparent', border: `1px solid ${tc.border}`, color: tc.textMuted, fontSize: 12.5, cursor: 'pointer' }}>
                    Cancelar
                  </button>
                  <button onClick={eliminarAño} style={{ flex: 1, padding: '8px', borderRadius: 8, background: 'rgba(239,68,68,0.18)', border: '1px solid rgba(239,68,68,0.4)', color: '#f87171', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                    Sí, eliminar
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Info datos */}
          <div style={{ background: isDark ? '#060c1a' : '#f8fafc', borderRadius: 10, padding: '16px 18px', border: `1px solid ${tc.border}` }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: tc.textMuted, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12 }}>Estadísticas de datos</div>
            {[
              ['Ventas registradas',      (data.ventas_reg     || []).length],
              ['Importaciones',           (data.importaciones  || []).length],
              ['Productos en catálogo',   (data.productos      || []).length],
              ['Gastos operacionales',    (data.gastos_manuales|| []).length],
              ['Retiros dueño',           (data.retiros_dueno  || []).length],
              ['Declaraciones F29',       (data.declaracionesF29||[]).filter(d=>d.bloqueado).length],
            ].map(([label, val]) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: `1px solid ${tc.borderFaint}`, fontSize: 12 }}>
                <span style={{ color: tc.textFaint }}>{label}</span>
                <span style={{ color: tc.textSecond, fontFamily: "'JetBrains Mono',monospace", fontWeight: 700 }}>{val}</span>
              </div>
            ))}
            <div style={{ marginTop: 10, fontSize: 11, color: tc.textGhost }}>
              Los datos se guardan en el navegador (localStorage).<br/>
              Haz respaldos periódicos con "Exportar respaldo".
            </div>
          </div>
        </div>
      </Seccion>

      {/* ══ USO DE ALMACENAMIENTO ══ */}
      <Seccion titulo="Uso de almacenamiento" subtitulo="Monitoreo del espacio en localStorage" icon={Database} defaultOpen={false} t={tc} isDark={isDark}>
        {(() => {
          const usage = storageUsage || storage.getUsage()
          const pct = usage.percentUsed
          const barColor = pct < 50 ? '#10b981' : pct < 80 ? '#f59e0b' : '#ef4444'
          return (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: tc.textSecond }}>{usage.usedMB.toFixed(2)} MB / 5 MB</span>
                <span style={{ fontSize: 12, color: tc.textFaint }}>{pct.toFixed(1)}% usado</span>
              </div>
              <div style={{ height: 10, borderRadius: 5, background: isDark ? '#0d1c30' : '#e2e8f0', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${Math.min(100, pct)}%`, borderRadius: 5, background: barColor, transition: 'width .4s' }} />
              </div>
              {pct >= 80 && (
                <div style={{ marginTop: 10, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, padding: '8px 12px', fontSize: 11.5, color: '#f87171', lineHeight: 1.5 }}>
                  <AlertCircle size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                  <strong>Alerta:</strong> El almacenamiento está al {pct.toFixed(0)}%. Considera exportar un respaldo y limpiar años antiguos.
                </div>
              )}
              <div style={{ marginTop: 8, fontSize: 11, color: tc.textGhost }}>
                Los datos se almacenan en el navegador. El límite depende del navegador (~5-10 MB).
              </div>
            </div>
          )
        })()}
      </Seccion>

      {/* ══ MODAL PREVIEW RESPALDO ══ */}
      {backupPreview && (
        <div onClick={() => setBackupPreview(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300, backdropFilter: 'blur(6px)' }}>
          <div onClick={e => e.stopPropagation()} style={{ background: tc.bgPanel, border: `1px solid ${tc.border}`, borderRadius: 18, width: 460, padding: 26, boxShadow: '0 40px 80px rgba(0,0,0,0.6)' }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: tc.textPrimary, marginBottom: 4 }}>Confirmar importación de respaldo</div>
            <div style={{ fontSize: 11.5, color: tc.textFaint, marginBottom: 16 }}>Revisa los datos antes de sobreescribir.</div>
            {[
              ['Años incluidos',    backupPreview.summary.years.join(', ')],
              ['Total productos',   backupPreview.summary.totalProductos],
              ['Total importaciones',backupPreview.summary.totalImportaciones],
              ['Total ventas',      backupPreview.summary.totalVentas],
              ['Regímenes',         backupPreview.summary.regimes.join(', ')],
              ['Fecha exportación', backupPreview.json.exportDate ? new Date(backupPreview.json.exportDate).toLocaleDateString('es-CL') : '—'],
            ].map(([k, v]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: `1px solid ${tc.borderFaint}`, fontSize: 12 }}>
                <span style={{ color: tc.textFaint }}>{k}</span>
                <span style={{ fontWeight: 600, color: tc.textSecond }}>{v}</span>
              </div>
            ))}
            <div style={{ marginTop: 14, background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: 8, padding: '8px 12px', fontSize: 11.5, color: isDark ? '#fbbf24' : '#92400e', lineHeight: 1.5 }}>
              <strong>Atención:</strong> Esto reemplazará todos los datos actuales del sistema.
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button onClick={() => setBackupPreview(null)} style={{ flex: 1, padding: '9px', borderRadius: 8, background: 'transparent', border: `1px solid ${tc.border}`, color: tc.textMuted, fontSize: 13, cursor: 'pointer' }}>
                Cancelar
              </button>
              <button onClick={confirmarImport} style={{ flex: 1, padding: '9px', borderRadius: 8, background: 'linear-gradient(135deg,#1d4ed8,#0891b2)', border: 'none', color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                Confirmar importación
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ ACERCA DE ══ */}
      <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 800, color: tc.textPrimary, marginBottom: 2 }}>Jet Manager</div>
          <div style={{ fontSize: 11.5, color: tc.textFaint }}>
            Sistema contable para EIRL importadora · Chile · v1.0
          </div>
          <div style={{ fontSize: 11, color: tc.textGhost, marginTop: 3 }}>
            IVA 19% · TLC Chile-China 0% · UTM: {utmRate ? `$${utmRate.toLocaleString('de-DE')}` : 'cargando...'}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 10, color: tc.textGhost, marginBottom: 2 }}>LEGISLACIÓN</div>
          <div style={{ fontSize: 11, color: tc.textFaint }}>
            DL 825 · LIR Art. 14D, 52, 56, 84<br/>
            Ley 21.210 · TLC Chile-China 2006
          </div>
        </div>
      </div>
    </div>
  )
}
