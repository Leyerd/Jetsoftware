import React, { useState, useRef, useEffect } from 'react'
import {
  Settings, Building2, User, Save, Download, Upload,
  Trash2, AlertCircle, CheckCircle2, RefreshCw, Info,
  ChevronDown, ChevronUp, Database, Shield, Globe, FileText,
  HardDrive, Cloud, Clock, FolderOpen, CloudOff, CloudUpload,
  Play, Pause, Loader2, Plus,
} from 'lucide-react'
import { storage } from './storage.js'
import { DARK } from './theme.js'
import { validateNumber, validarRUT, formatRUT, errorBorderStyle, errorMsgStyle } from './utils/validation.js'
import { validateBackupSchema, summarizeBackup, sanitizeBackup, diffBackup } from './utils/backupSchema.js'
import ImportPreview from './components/ImportPreview.jsx'
import { loadDTEConfig, saveDTEConfig, testConnection as testDTEConnection, isConfigured as dteIsConfigured, getDTEHistory, getFolioSummary } from './services/dte/dteService.js'
import AutomationPanel from './components/AutomationPanel.jsx'
import { exportarParaContador } from './utils/accountantExport.js'
import {
  isFileSystemAccessSupported, requestDirectoryAccess, loadDirectoryHandle,
  clearDirectoryHandle, verifyPermission, performAutoBackup, generateBackupData,
  listBackupsInDirectory, startAutoBackup, stopAutoBackup,
} from './services/autoBackup.js'
import {
  authorize as gdriveAuthorize, revokeAccess as gdriveRevoke, isConnected as gdriveIsConnected,
  performCloudBackup, listBackups as gdriveListBackups, downloadBackup as gdriveDownloadBackup,
  startCloudBackup, stopCloudBackup,
} from './services/googleDriveBackup.js'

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

  // ── Auto-backup local state ────────────────────────────
  const [autoBackupEnabled, setAutoBackupEnabled] = useState(false)
  const [autoBackupInterval, setAutoBackupInterval] = useState(2)
  const [autoBackupMax, setAutoBackupMax] = useState(10)
  const [autoBackupLast, setAutoBackupLast] = useState(null)
  const [autoBackupDirName, setAutoBackupDirName] = useState(null)
  const [autoBackupStatus, setAutoBackupStatus] = useState('')
  const [autoBackupFiles, setAutoBackupFiles] = useState([])
  const [autoBackupRunning, setAutoBackupRunning] = useState(false)

  // ── Cloud backup state ─────────────────────────────────
  const [cloudEnabled, setCloudEnabled] = useState(false)
  const [cloudInterval, setCloudInterval] = useState(2)
  const [cloudMax, setCloudMax] = useState(10)
  const [cloudClientId, setCloudClientId] = useState('')
  const [cloudConnected, setCloudConnected] = useState(false)
  const [cloudLast, setCloudLast] = useState(null)
  const [cloudStatus, setCloudStatus] = useState('')
  const [cloudFiles, setCloudFiles] = useState([])
  const [cloudLoading, setCloudLoading] = useState(false)

  // ── Cargar config autoguardado al montar ───────────────
  useEffect(() => {
    const raw = storage.get('jet_autobackup_config')
    if (raw?.value) {
      try {
        const cfg = JSON.parse(raw.value)
        if (cfg.local) {
          setAutoBackupEnabled(cfg.local.enabled || false)
          setAutoBackupInterval(cfg.local.intervalHours || 2)
          setAutoBackupMax(cfg.local.maxBackups || 10)
          setAutoBackupLast(cfg.local.lastBackup || null)
        }
        if (cfg.cloud) {
          setCloudEnabled(cfg.cloud.enabled || false)
          setCloudInterval(cfg.cloud.intervalHours || 2)
          setCloudMax(cfg.cloud.maxBackups || 10)
          setCloudClientId(cfg.cloud.clientId || '')
          setCloudLast(cfg.cloud.lastBackup || null)
        }
      } catch { /* ignore */ }
    }
    // Check dir handle
    loadDirectoryHandle().then(async (h) => {
      if (h) {
        setAutoBackupDirName(h.name)
        try {
          const files = await listBackupsInDirectory(h)
          setAutoBackupFiles(files.slice(0, 5))
        } catch { /* permission may be revoked */ }
      }
    })
  }, [])

  // Persist autobackup config
  const saveAutoBackupConfig = (localOverrides = {}, cloudOverrides = {}) => {
    const cfg = {
      local: {
        enabled: autoBackupEnabled,
        intervalHours: autoBackupInterval,
        maxBackups: autoBackupMax,
        lastBackup: autoBackupLast,
        ...localOverrides,
      },
      cloud: {
        enabled: cloudEnabled,
        intervalHours: cloudInterval,
        maxBackups: cloudMax,
        clientId: cloudClientId,
        lastBackup: cloudLast,
        ...cloudOverrides,
      },
    }
    storage.set('jet_autobackup_config', JSON.stringify(cfg))
  }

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

  // ── Importar BD (con validación de schema, diff preview y warnings) ─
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
        const diff = diffBackup(allData, years, json)
        setBackupPreview({ json, summary: summarizeBackup(json), validation, diff })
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
    const json = sanitizeBackup(backupPreview.json)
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
            <button onClick={() => exportarParaContador({ data, currentYear, allData })} style={{
              width: '100%', padding: '9px', borderRadius: 8, marginTop: 8,
              background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.25)',
              color: '#818cf8', fontSize: 13, fontWeight: 700, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(99,102,241,0.18)'}
              onMouseLeave={e => e.currentTarget.style.background = 'rgba(99,102,241,0.1)'}>
              <FileText size={13} /> Exportar para Contador (PDF)
            </button>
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
              ['Gastos manuales (legacy)', (data.gastos_manuales || []).length],
              ['Gastos operativos (Art. 31)', (data.gastos_operativos || []).length],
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

      {/* ══ MODAL PREVIEW RESPALDO (con diff visual) ══ */}
      {backupPreview && (
        <ImportPreview
          diff={backupPreview.diff}
          validation={backupPreview.validation}
          summary={backupPreview.summary}
          exportDate={backupPreview.json.exportDate}
          onConfirm={confirmarImport}
          onCancel={() => setBackupPreview(null)}
          onAutoBackup={async () => {
            try {
              await performAutoBackup({ allData, years, currentYear, maxBackups: autoBackupMax })
            } catch { /* fallback: user can export manually */ }
          }}
          t={tc}
          isDark={isDark}
        />
      )}

      {/* ══ MERCADOLIBRE ══ */}
      <Seccion titulo="MercadoLibre" subtitulo="Conexión API para sincronizar ventas automáticamente" icon={Globe} defaultOpen={false} t={tc} isDark={isDark}>
        {(() => {
          const [mlClientId, setMlClientId] = useState(() => {
            try { const c = storage.get('jet_ml_config'); return c?.value ? JSON.parse(c.value).clientId || '' : '' } catch { return '' }
          })
          const [mlClientSecret, setMlClientSecret] = useState(() => {
            try { const c = storage.get('jet_ml_config'); return c?.value ? JSON.parse(c.value).clientSecret || '' : '' } catch { return '' }
          })
          const [mlRedirectUri, setMlRedirectUri] = useState(() => {
            try { const c = storage.get('jet_ml_config'); return c?.value ? JSON.parse(c.value).redirectUri || 'http://localhost:5173' : 'http://localhost:5173' } catch { return 'http://localhost:5173' }
          })
          const [mlStatus, setMlStatus] = useState('')
          const [mlConnected, setMlConnected] = useState(() => {
            try { const t = storage.get('jet_ml_tokens'); return !!(t?.value && JSON.parse(t.value).access_token) } catch { return false }
          })

          const saveMLConf = () => {
            storage.set('jet_ml_config', JSON.stringify({ clientId: mlClientId, clientSecret: mlClientSecret, redirectUri: mlRedirectUri }))
            setMlStatus('Configuración guardada')
            setTimeout(() => setMlStatus(''), 2000)
          }

          return (
            <div>
              <div style={{ background: isDark ? 'rgba(37,99,235,0.06)' : 'rgba(219,234,254,0.4)', border: `1px solid ${isDark ? 'rgba(37,99,235,0.15)' : '#bfdbfe'}`, borderRadius: 9, padding: '10px 14px', fontSize: 11.5, color: isDark ? '#93c5fd' : '#1d4ed8', lineHeight: 1.6, marginBottom: 14 }}>
                <strong>Pasos:</strong> 1) Registra tu app en <strong>developers.mercadolibre.cl</strong> 2) Obtén Client ID y Secret
                3) Configura redirect URI: <strong>{mlRedirectUri}</strong> 4) Guarda y conecta
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                <Campo label="Client ID" value={mlClientId} onChange={setMlClientId} placeholder="Tu App ID de MercadoLibre" tc={tc} />
                <Campo label="Client Secret" value={mlClientSecret} onChange={setMlClientSecret} placeholder="Secret key de tu App" tc={tc} type="password" />
              </div>
              <div style={{ marginBottom: 14 }}>
                <Campo label="Redirect URI" value={mlRedirectUri} onChange={setMlRedirectUri} placeholder="http://localhost:5173" tc={tc} hint="Debe coincidir con la URI configurada en tu app ML" />
              </div>

              <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                <button onClick={saveMLConf} style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', borderRadius: 8,
                  background: 'linear-gradient(135deg,#1d4ed8,#0891b2)', border: 'none',
                  color: 'white', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                }}>
                  <Save size={13} /> Guardar config
                </button>
                {!mlConnected ? (
                  <button onClick={() => {
                    if (!mlClientId) { setMlStatus('Ingresa un Client ID'); return }
                    saveMLConf()
                    // Redirect to ML auth
                    const params = new URLSearchParams({
                      response_type: 'code', client_id: mlClientId, redirect_uri: mlRedirectUri,
                    })
                    window.open(`https://auth.mercadolibre.cl/authorization?${params}`, '_blank', 'width=600,height=700')
                    setMlStatus('Completa la autorización en la ventana emergente. Luego pega el código aquí.')
                  }} style={{
                    display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', borderRadius: 8,
                    background: 'rgba(255,214,0,0.15)', border: '1px solid rgba(255,214,0,0.3)',
                    color: '#fbbf24', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                  }}>
                    <Globe size={13} /> Conectar con ML
                  </button>
                ) : (
                  <button onClick={() => {
                    storage.delete('jet_ml_tokens')
                    setMlConnected(false)
                    setMlStatus('Desconectado de MercadoLibre')
                    setTimeout(() => setMlStatus(''), 2000)
                  }} style={{
                    display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', borderRadius: 8,
                    background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)',
                    color: '#34d399', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                  }}>
                    <CheckCircle2 size={13} /> Conectado
                  </button>
                )}
              </div>
              {mlStatus && <div style={{ fontSize: 12, color: mlStatus.includes('Error') ? '#f87171' : '#34d399', marginBottom: 8 }}>{mlStatus}</div>}

              <div style={{ fontSize: 11, color: tc.textGhost, marginTop: 6, marginBottom: 18 }}>
                La sincronización de ventas se realiza desde el módulo <strong>Ventas</strong> con el botón "Sincronizar con ML".
              </div>

              {/* Categorías y Comisiones ML */}
              {(() => {
                const DEFAULT_COM = {
                  'Electrónica': 13, 'Accesorios Auto': 11, 'Hogar': 12, 'Iluminación': 12,
                  'Juguetes': 13, 'Deportes': 13, 'Ropa y Accesorios': 16, 'Herramientas': 11,
                  'Belleza y Cuidado': 16, 'Mascotas': 13, 'Cocina': 12, 'Otro': 13,
                }
                const [cats, setCats] = useState(() => {
                  try { const s = storage.get('jet_ml_comisiones'); return s?.value ? JSON.parse(s.value) : { ...DEFAULT_COM } } catch { return { ...DEFAULT_COM } }
                })
                const [newCatName, setNewCatName] = useState('')
                const [catMsg, setCatMsg] = useState('')

                const [showHistorial, setShowHistorial] = useState(false)

                const logCambioML = (tipo, categoria, tasaAnterior, tasaNueva) => {
                  try {
                    const raw = storage.get('jet_ml_comisiones_historial')
                    const historial = raw?.value ? JSON.parse(raw.value) : []
                    historial.push({ timestamp: new Date().toISOString(), tipo, categoria, tasaAnterior, tasaNueva })
                    // Mantener solo últimos 100 registros
                    if (historial.length > 100) historial.splice(0, historial.length - 100)
                    storage.set('jet_ml_comisiones_historial', JSON.stringify(historial))
                  } catch { /* silenciar errores de storage */ }
                }

                const saveCats = (updated) => {
                  setCats(updated)
                  storage.set('jet_ml_comisiones', JSON.stringify(updated))
                  setCatMsg('✅ Guardado')
                  setTimeout(() => setCatMsg(''), 1500)
                }
                const updateRate = (cat, val) => {
                  const n = parseFloat(val)
                  if (val === '' || (!isNaN(n) && n >= 0 && n <= 100)) {
                    const oldRate = cats[cat]
                    const newRate = val === '' ? 0 : n
                    if (oldRate !== newRate) logCambioML('editar', cat, oldRate, newRate)
                    saveCats({ ...cats, [cat]: newRate })
                  }
                }
                const addCat = () => {
                  const name = newCatName.trim()
                  if (!name || cats[name] !== undefined) return
                  logCambioML('agregar', name, null, 13)
                  saveCats({ ...cats, [name]: 13 })
                  setNewCatName('')
                }
                const delCat = (cat) => {
                  if (cat === 'Otro') return
                  logCambioML('eliminar', cat, cats[cat], null)
                  const { [cat]: _, ...rest } = cats
                  saveCats(rest)
                }
                const resetCats = () => {
                  logCambioML('restaurar', 'Todas', null, null)
                  saveCats({ ...DEFAULT_COM })
                }

                const entries = Object.entries(cats).sort(([a], [b]) => a.localeCompare(b))

                return (
                  <div style={{ borderTop: `1px solid ${tc.border}`, paddingTop: 16 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary, marginBottom: 4 }}>Categorías y Comisiones ML</div>
                    <div style={{ fontSize: 11, color: tc.textFaint, marginBottom: 12 }}>Tasas de comisión por categoría de producto. Se aplican al registrar ventas por MercadoLibre.</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 36px', gap: '4px 8px', alignItems: 'center', marginBottom: 10 }}>
                      <div style={{ fontSize: 9.5, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8 }}>Categoría</div>
                      <div style={{ fontSize: 9.5, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8 }}>Comisión %</div>
                      <div />
                      {entries.map(([cat, rate]) => (
                        <React.Fragment key={cat}>
                          <div style={{ fontSize: 12, color: tc.textSecond || tc.textPrimary, padding: '4px 0' }}>{cat}</div>
                          <input type="number" min="0" max="100" step="0.5" value={rate}
                            onChange={e => updateRate(cat, e.target.value)}
                            style={{ padding: '5px 8px', borderRadius: 6, border: `1px solid ${tc.borderInput || tc.border}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 12, fontFamily: "'JetBrains Mono',monospace", textAlign: 'right', width: '100%', boxSizing: 'border-box', outline: 'none' }}
                          />
                          <button onClick={() => delCat(cat)} disabled={cat === 'Otro'}
                            style={{ padding: '4px', borderRadius: 5, border: 'none', background: cat === 'Otro' ? 'transparent' : 'rgba(239,68,68,0.08)', color: cat === 'Otro' ? tc.textGhost : '#f87171', cursor: cat === 'Otro' ? 'default' : 'pointer', fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            {cat !== 'Otro' && <Trash2 size={12} />}
                          </button>
                        </React.Fragment>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                      <input value={newCatName} onChange={e => setNewCatName(e.target.value)} placeholder="Nueva categoría..."
                        onKeyDown={e => e.key === 'Enter' && addCat()}
                        style={{ flex: 1, padding: '7px 10px', borderRadius: 7, border: `1px solid ${tc.borderInput || tc.border}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 12, outline: 'none' }}
                      />
                      <button onClick={addCat} style={{
                        display: 'flex', alignItems: 'center', gap: 5, padding: '7px 14px', borderRadius: 7,
                        background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.25)',
                        color: '#60a5fa', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                      }}>
                        <Plus size={12} /> Agregar
                      </button>
                      <button onClick={resetCats} style={{
                        padding: '7px 14px', borderRadius: 7, fontSize: 11, fontWeight: 600, cursor: 'pointer',
                        background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)', color: '#fbbf24',
                      }}>
                        Restaurar defaults
                      </button>
                    </div>
                    {catMsg && <div style={{ fontSize: 11.5, color: '#34d399' }}>{catMsg}</div>}

                    {/* Historial de cambios de tasas ML */}
                    <div style={{ marginTop: 12 }}>
                      <button onClick={() => setShowHistorial(!showHistorial)} style={{
                        background: 'none', border: 'none', color: tc.textFaint, fontSize: 11,
                        cursor: 'pointer', padding: '4px 0', display: 'flex', alignItems: 'center', gap: 4,
                      }}>
                        {showHistorial ? '▾' : '▸'} Historial de cambios ({(() => {
                          try { const h = storage.get('jet_ml_comisiones_historial'); return h?.value ? JSON.parse(h.value).length : 0 } catch { return 0 }
                        })()})
                      </button>
                      {showHistorial && (() => {
                        let historial = []
                        try { const h = storage.get('jet_ml_comisiones_historial'); historial = h?.value ? JSON.parse(h.value) : [] } catch {}
                        if (historial.length === 0) return <div style={{ fontSize: 11, color: tc.textGhost, padding: '4px 0' }}>Sin cambios registrados</div>
                        return (
                          <div style={{ maxHeight: 180, overflowY: 'auto', fontSize: 11, marginTop: 4 }}>
                            {historial.slice().reverse().slice(0, 20).map((h, i) => (
                              <div key={i} style={{ padding: '3px 0', borderBottom: `1px solid ${tc.borderFaint}`, color: tc.textFaint, display: 'flex', gap: 8 }}>
                                <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 10, color: tc.textGhost, minWidth: 120 }}>
                                  {new Date(h.timestamp).toLocaleDateString('es-CL')} {new Date(h.timestamp).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                                <span>
                                  {h.tipo === 'editar' && <>{h.categoria}: {h.tasaAnterior}% → {h.tasaNueva}%</>}
                                  {h.tipo === 'agregar' && <>+ {h.categoria} ({h.tasaNueva}%)</>}
                                  {h.tipo === 'eliminar' && <>- {h.categoria} ({h.tasaAnterior}%)</>}
                                  {h.tipo === 'restaurar' && <>Restaurar defaults</>}
                                </span>
                              </div>
                            ))}
                          </div>
                        )
                      })()}
                    </div>
                  </div>
                )
              })()}

              {/* Automation Panel — ML → DTE */}
              <AutomationPanel t={tc} isDark={isDark} />
            </div>
          )
        })()}
      </Seccion>

      {/* ══ AUTOGUARDADO LOCAL ══ */}
      <Seccion titulo="Autoguardado local" subtitulo="Respaldo automático en tu disco cada cierto tiempo" icon={HardDrive} defaultOpen={false} t={tc} isDark={isDark}>
        <div style={{ marginBottom: 14 }}>
          {!isFileSystemAccessSupported() && (
            <div style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: 11.5, color: isDark ? '#fbbf24' : '#92400e', lineHeight: 1.5 }}>
              Tu navegador no soporta File System Access API. Se usarán descargas automáticas como alternativa. Recomendamos usar Chrome o Edge.
            </div>
          )}

          {/* Toggle + Intervalo */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Estado</div>
              <button onClick={() => {
                const next = !autoBackupEnabled
                setAutoBackupEnabled(next)
                saveAutoBackupConfig({ enabled: next })
                if (!next) stopAutoBackup()
                setAutoBackupStatus(next ? 'Activado' : 'Desactivado')
                setTimeout(() => setAutoBackupStatus(''), 2000)
              }} style={{
                display: 'flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 8, width: '100%', justifyContent: 'center',
                background: autoBackupEnabled ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.08)',
                border: `1px solid ${autoBackupEnabled ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.2)'}`,
                color: autoBackupEnabled ? '#34d399' : '#f87171', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
              }}>
                {autoBackupEnabled ? <><Play size={13} /> Activo</> : <><Pause size={13} /> Inactivo</>}
              </button>
            </div>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Intervalo</div>
              <select value={autoBackupInterval} onChange={e => { const v = parseFloat(e.target.value); setAutoBackupInterval(v); saveAutoBackupConfig({ intervalHours: v }) }}
                style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: `1px solid ${tc.borderInput}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 13, fontFamily: "'Plus Jakarta Sans',sans-serif" }}>
                <option value={0.5}>30 minutos</option>
                <option value={1}>1 hora</option>
                <option value={2}>2 horas</option>
                <option value={4}>4 horas</option>
                <option value={8}>8 horas</option>
                <option value={12}>12 horas</option>
                <option value={24}>24 horas</option>
              </select>
            </div>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Max backups</div>
              <select value={autoBackupMax} onChange={e => { const v = parseInt(e.target.value); setAutoBackupMax(v); saveAutoBackupConfig({ maxBackups: v }) }}
                style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: `1px solid ${tc.borderInput}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 13, fontFamily: "'Plus Jakarta Sans',sans-serif" }}>
                {[5, 10, 20, 30, 50].map(n => <option key={n} value={n}>{n} archivos</option>)}
              </select>
            </div>
          </div>

          {/* Carpeta + Backup ahora */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
            {isFileSystemAccessSupported() && (
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Carpeta de destino</div>
                <button onClick={async () => {
                  const h = await requestDirectoryAccess()
                  if (h) { setAutoBackupDirName(h.name); setAutoBackupStatus('Carpeta seleccionada: ' + h.name); setTimeout(() => setAutoBackupStatus(''), 3000) }
                }} style={{
                  display: 'flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 8, width: '100%', justifyContent: 'center',
                  background: 'rgba(37,99,235,0.08)', border: '1px solid rgba(37,99,235,0.2)',
                  color: tc.accentText, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                }}>
                  <FolderOpen size={13} /> {autoBackupDirName || 'Seleccionar carpeta'}
                </button>
              </div>
            )}
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Backup manual</div>
              <button onClick={async () => {
                setAutoBackupRunning(true)
                try {
                  const result = await performAutoBackup({ allData, years, currentYear, maxBackups: autoBackupMax })
                  const now = new Date().toISOString()
                  setAutoBackupLast(now)
                  saveAutoBackupConfig({ lastBackup: now })
                  setAutoBackupStatus(result.success ? `Guardado: ${result.fileName}` : 'Error al guardar')
                  // Refresh file list
                  const h = await loadDirectoryHandle()
                  if (h) { const files = await listBackupsInDirectory(h); setAutoBackupFiles(files.slice(0, 5)) }
                } catch (err) {
                  setAutoBackupStatus('Error: ' + err.message)
                }
                setAutoBackupRunning(false)
                setTimeout(() => setAutoBackupStatus(''), 4000)
              }} disabled={autoBackupRunning} style={{
                display: 'flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 8, width: '100%', justifyContent: 'center',
                background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)',
                color: '#34d399', fontSize: 12.5, fontWeight: 700, cursor: autoBackupRunning ? 'wait' : 'pointer', opacity: autoBackupRunning ? 0.6 : 1,
              }}>
                {autoBackupRunning ? <><Loader2 size={13} /> Guardando...</> : <><Save size={13} /> Guardar ahora</>}
              </button>
            </div>
          </div>

          {autoBackupStatus && (
            <div style={{ fontSize: 12, color: autoBackupStatus.startsWith('Error') ? '#f87171' : '#34d399', marginBottom: 8 }}>{autoBackupStatus}</div>
          )}

          {/* Info */}
          <div style={{ display: 'flex', gap: 14, fontSize: 11.5, color: tc.textFaint }}>
            <div><Clock size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} /><strong>Ultimo:</strong> {autoBackupLast ? new Date(autoBackupLast).toLocaleString('es-CL') : 'Nunca'}</div>
            {autoBackupDirName && <div><FolderOpen size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} /><strong>Carpeta:</strong> {autoBackupDirName}</div>}
          </div>

          {/* Recent files */}
          {autoBackupFiles.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 }}>Backups recientes</div>
              {autoBackupFiles.map((f, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: `1px solid ${tc.borderFaint}`, fontSize: 11 }}>
                  <span style={{ color: tc.textFaint }}>{f.name}</span>
                  <span style={{ color: tc.textGhost }}>{(f.size / 1024).toFixed(1)} KB</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Seccion>

      {/* ══ BACKUP EN LA NUBE (GOOGLE DRIVE) ══ */}
      <Seccion titulo="Backup en la nube" subtitulo="Google Drive — respaldo automático en tu cuenta de Google" icon={Cloud} defaultOpen={false} t={tc} isDark={isDark}>
        <div style={{ marginBottom: 14 }}>
          {/* Instrucciones */}
          <div style={{ background: isDark ? 'rgba(37,99,235,0.06)' : 'rgba(219,234,254,0.4)', border: `1px solid ${isDark ? 'rgba(37,99,235,0.15)' : '#bfdbfe'}`, borderRadius: 9, padding: '10px 14px', fontSize: 11.5, color: isDark ? '#93c5fd' : '#1d4ed8', lineHeight: 1.6, marginBottom: 14 }}>
            <strong>Configuracion:</strong> Para usar Google Drive necesitas un Client ID de Google Cloud.
            Crea un proyecto en <strong>console.cloud.google.com</strong>, habilita la Google Drive API,
            y crea credenciales OAuth 2.0 (tipo "Aplicacion web") con origen <strong>http://localhost:5173</strong>.
          </div>

          {/* Client ID */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Google Client ID</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input type="text" value={cloudClientId} onChange={e => { setCloudClientId(e.target.value); saveAutoBackupConfig({}, { clientId: e.target.value }) }}
                placeholder="123456789-abc.apps.googleusercontent.com"
                style={{ flex: 1, padding: '9px 12px', borderRadius: 8, border: `1px solid ${tc.borderInput}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 12, fontFamily: "'JetBrains Mono',monospace", outline: 'none' }} />
              {!cloudConnected ? (
                <button onClick={async () => {
                  if (!cloudClientId) { setCloudStatus('Ingresa un Client ID primero'); setTimeout(() => setCloudStatus(''), 3000); return }
                  setCloudLoading(true)
                  try {
                    await gdriveAuthorize(cloudClientId)
                    setCloudConnected(true)
                    setCloudStatus('Conectado a Google Drive')
                    const files = await gdriveListBackups()
                    setCloudFiles(files.slice(0, 10))
                  } catch (err) {
                    setCloudStatus('Error: ' + err.message)
                  }
                  setCloudLoading(false)
                  setTimeout(() => setCloudStatus(''), 4000)
                }} disabled={cloudLoading} style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', borderRadius: 8, whiteSpace: 'nowrap',
                  background: 'rgba(37,99,235,0.1)', border: '1px solid rgba(37,99,235,0.25)',
                  color: tc.accentText, fontSize: 12.5, fontWeight: 700, cursor: cloudLoading ? 'wait' : 'pointer',
                }}>
                  {cloudLoading ? <Loader2 size={13} /> : <CloudUpload size={13} />} Conectar
                </button>
              ) : (
                <button onClick={() => { gdriveRevoke(); setCloudConnected(false); setCloudFiles([]); setCloudStatus('Desconectado') ; setTimeout(() => setCloudStatus(''), 2000) }}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px', borderRadius: 8, whiteSpace: 'nowrap',
                    background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#f87171', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                  <CloudOff size={13} /> Desconectar
                </button>
              )}
            </div>
          </div>

          {/* Cloud controls */}
          {cloudConnected && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 14 }}>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Auto-backup nube</div>
                  <button onClick={() => {
                    const next = !cloudEnabled
                    setCloudEnabled(next)
                    saveAutoBackupConfig({}, { enabled: next })
                    if (!next) stopCloudBackup()
                  }} style={{
                    display: 'flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 8, width: '100%', justifyContent: 'center',
                    background: cloudEnabled ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.08)',
                    border: `1px solid ${cloudEnabled ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.2)'}`,
                    color: cloudEnabled ? '#34d399' : '#f87171', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                  }}>
                    {cloudEnabled ? <><Play size={13} /> Activo</> : <><Pause size={13} /> Inactivo</>}
                  </button>
                </div>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Intervalo</div>
                  <select value={cloudInterval} onChange={e => { const v = parseFloat(e.target.value); setCloudInterval(v); saveAutoBackupConfig({}, { intervalHours: v }) }}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: `1px solid ${tc.borderInput}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 13, fontFamily: "'Plus Jakarta Sans',sans-serif" }}>
                    <option value={1}>1 hora</option>
                    <option value={2}>2 horas</option>
                    <option value={4}>4 horas</option>
                    <option value={8}>8 horas</option>
                    <option value={12}>12 horas</option>
                    <option value={24}>24 horas</option>
                  </select>
                </div>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Backup ahora</div>
                  <button onClick={async () => {
                    setCloudLoading(true)
                    try {
                      const result = await performCloudBackup({ allData, years, currentYear, maxBackups: cloudMax })
                      const now = new Date().toISOString()
                      setCloudLast(now)
                      saveAutoBackupConfig({}, { lastBackup: now })
                      setCloudStatus(`Subido: ${result.fileName}`)
                      const files = await gdriveListBackups()
                      setCloudFiles(files.slice(0, 10))
                    } catch (err) {
                      setCloudStatus('Error: ' + err.message)
                    }
                    setCloudLoading(false)
                    setTimeout(() => setCloudStatus(''), 4000)
                  }} disabled={cloudLoading} style={{
                    display: 'flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 8, width: '100%', justifyContent: 'center',
                    background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)',
                    color: '#34d399', fontSize: 12.5, fontWeight: 700, cursor: cloudLoading ? 'wait' : 'pointer', opacity: cloudLoading ? 0.6 : 1,
                  }}>
                    {cloudLoading ? <><Loader2 size={13} /> Subiendo...</> : <><CloudUpload size={13} /> Subir ahora</>}
                  </button>
                </div>
              </div>

              {cloudStatus && <div style={{ fontSize: 12, color: cloudStatus.startsWith('Error') ? '#f87171' : '#34d399', marginBottom: 8 }}>{cloudStatus}</div>}

              <div style={{ fontSize: 11.5, color: tc.textFaint, marginBottom: 10 }}>
                <Clock size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} /><strong>Ultimo backup nube:</strong> {cloudLast ? new Date(cloudLast).toLocaleString('es-CL') : 'Nunca'}
              </div>

              {/* Cloud files */}
              {cloudFiles.length > 0 && (
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 }}>Backups en Google Drive</div>
                  {cloudFiles.map((f, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 0', borderBottom: `1px solid ${tc.borderFaint}`, fontSize: 11 }}>
                      <span style={{ color: tc.textFaint }}>{f.name}</span>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span style={{ color: tc.textGhost }}>{(f.size / 1024).toFixed(1)} KB</span>
                        <button onClick={async () => {
                          try {
                            const data = await gdriveDownloadBackup(f.id)
                            const validation = validateBackupSchema(data)
                            const diff = diffBackup(allData, years, data)
                            setBackupPreview({ json: data, summary: summarizeBackup(data), validation, diff })
                          } catch (err) { setCloudStatus('Error al descargar: ' + err.message); setTimeout(() => setCloudStatus(''), 3000) }
                        }} style={{ padding: '2px 8px', borderRadius: 5, background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.2)', color: '#818cf8', fontSize: 10, cursor: 'pointer' }}>
                          Restaurar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </Seccion>

      {/* ══ FACTURACION ELECTRONICA (SII) ══ */}
      <Seccion titulo="Facturación Electrónica (SII)" subtitulo="Emisión de DTE con SimpleAPI o LibreDTE" icon={FileText} defaultOpen={false} t={tc} isDark={isDark}>
        {(() => {
          const [dteProvider, setDteProvider] = useState(() => {
            const cfg = loadDTEConfig(); return cfg?.provider || 'simpleapi'
          })
          const [dteApiKey, setDteApiKey] = useState(() => {
            const cfg = loadDTEConfig(); return cfg?.apiKey || ''
          })
          const [dteApiUrl, setDteApiUrl] = useState(() => {
            const cfg = loadDTEConfig(); return cfg?.apiUrl || ''
          })
          const [dteApiUser, setDteApiUser] = useState(() => {
            const cfg = loadDTEConfig(); return cfg?.apiUser || ''
          })
          const [dteApiPass, setDteApiPass] = useState(() => {
            const cfg = loadDTEConfig(); return cfg?.apiPass || ''
          })
          const [dteStatus, setDteStatus] = useState('')
          const [dteTesting, setDteTesting] = useState(false)
          const [dteConfigured, setDteConfigured] = useState(() => dteIsConfigured())

          const saveDTE = () => {
            const cfg = {
              provider:    dteProvider,
              apiKey:      dteApiKey,
              apiUrl:      dteApiUrl || undefined,
              apiUser:     dteApiUser || undefined,
              apiPass:     dteApiPass || undefined,
              rutEmpresa:  form.rut,
            }
            saveDTEConfig(cfg)
            setDteConfigured(true)
            setDteStatus('Configuracion guardada')
            setTimeout(() => setDteStatus(''), 2500)
          }

          const testDTE = async () => {
            saveDTE()
            setDteTesting(true)
            try {
              const result = await testDTEConnection()
              setDteStatus(result.valid ? `Conectado: ${result.message}` : `Error: ${result.message}`)
            } catch (err) {
              setDteStatus(`Error: ${err.message}`)
            }
            setDteTesting(false)
            setTimeout(() => setDteStatus(''), 6000)
          }

          const folios = dteConfigured ? getFolioSummary() : []
          const history = dteConfigured ? getDTEHistory().slice(-5).reverse() : []

          return (
            <div>
              <div style={{ background: isDark ? 'rgba(37,99,235,0.06)' : 'rgba(219,234,254,0.4)', border: `1px solid ${isDark ? 'rgba(37,99,235,0.15)' : '#bfdbfe'}`, borderRadius: 9, padding: '10px 14px', fontSize: 11.5, color: isDark ? '#93c5fd' : '#1d4ed8', lineHeight: 1.6, marginBottom: 14 }}>
                <strong>Proveedores soportados:</strong> SimpleAPI (500 consultas gratis/mes, simpleapi.cl) y LibreDTE (libredte.cl).
                Ambos permiten emitir boletas (DTE 39), facturas (DTE 33) y notas de credito (DTE 61) directamente al SII.
              </div>

              {/* Provider selector */}
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>Proveedor</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {[{ key: 'simpleapi', label: 'SimpleAPI' }, { key: 'libredte', label: 'LibreDTE' }].map(p => (
                    <button key={p.key} onClick={() => setDteProvider(p.key)} style={{
                      flex: 1, padding: '9px 16px', borderRadius: 8,
                      background: dteProvider === p.key ? tc.accentBg : 'transparent',
                      border: `1px solid ${dteProvider === p.key ? 'rgba(59,130,246,0.3)' : tc.border}`,
                      color: dteProvider === p.key ? tc.accentText : tc.textMuted,
                      fontSize: 13, fontWeight: 700, cursor: 'pointer',
                    }}>
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Credentials */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                {dteProvider === 'simpleapi' ? (
                  <>
                    <Campo label="API Key" value={dteApiKey} onChange={setDteApiKey}
                      placeholder="Tu API key de SimpleAPI" tc={tc} type="password" />
                    <Campo label="API URL (opcional)" value={dteApiUrl} onChange={setDteApiUrl}
                      placeholder="https://api.simpleapi.cl/api/v1" hint="Dejar vacio para usar URL por defecto" tc={tc} />
                  </>
                ) : (
                  <>
                    <Campo label="Usuario / Email" value={dteApiUser} onChange={setDteApiUser}
                      placeholder="usuario@empresa.cl" tc={tc} />
                    <Campo label="Contraseña" value={dteApiPass} onChange={setDteApiPass}
                      placeholder="Contraseña LibreDTE" tc={tc} type="password" />
                    <Campo label="API URL (opcional)" value={dteApiUrl} onChange={setDteApiUrl}
                      placeholder="https://libredte.cl/api" hint="Dejar vacio para URL por defecto" tc={tc} />
                    <Campo label="Hash API (alternativo)" value={dteApiKey} onChange={setDteApiKey}
                      placeholder="Base64 hash (reemplaza usuario/pass)" tc={tc} type="password" />
                  </>
                )}
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                <button onClick={saveDTE} style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', borderRadius: 8,
                  background: 'linear-gradient(135deg,#1d4ed8,#0891b2)', border: 'none',
                  color: 'white', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                }}>
                  <Save size={13} /> Guardar
                </button>
                <button onClick={testDTE} disabled={dteTesting} style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', borderRadius: 8,
                  background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)',
                  color: '#34d399', fontSize: 12.5, fontWeight: 700, cursor: dteTesting ? 'wait' : 'pointer',
                }}>
                  {dteTesting ? 'Probando...' : 'Probar conexion'}
                </button>
              </div>
              {dteStatus && (
                <div style={{ fontSize: 12, color: dteStatus.startsWith('Error') ? '#f87171' : '#34d399', marginBottom: 10 }}>{dteStatus}</div>
              )}

              {/* Folio summary */}
              {folios.length > 0 && (
                <div style={{ borderTop: `1px solid ${tc.border}`, paddingTop: 14, marginTop: 8 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: tc.textMuted, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.8 }}>Folios emitidos</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 80px', gap: '2px 8px', fontSize: 11.5 }}>
                    {folios.map(f => (
                      <React.Fragment key={f.tipo}>
                        <div style={{ color: tc.textFaint, padding: '3px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>{f.label}</div>
                        <div style={{ color: tc.textSecond, fontFamily: "'JetBrains Mono',monospace", textAlign: 'right', padding: '3px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>
                          #{f.lastFolio}
                        </div>
                        <div style={{ color: tc.textGhost, textAlign: 'right', padding: '3px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>
                          {f.total} emitidos{f.gaps.length > 0 && <span style={{ color: '#fbbf24' }}> ({f.gaps.length} huecos)</span>}
                        </div>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent DTE history */}
              {history.length > 0 && (
                <div style={{ borderTop: `1px solid ${tc.border}`, paddingTop: 14, marginTop: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: tc.textMuted, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.8 }}>Ultimas emisiones</div>
                  {history.map((h, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: `1px solid ${tc.borderFaint}`, fontSize: 11 }}>
                      <span style={{ color: tc.textFaint }}>{h.tipoLabel || h.action} — Folio #{h.folio || '?'}</span>
                      <span style={{ color: h.status === 'accepted' ? '#34d399' : h.status === 'rejected' ? '#f87171' : '#fbbf24' }}>
                        {h.status || 'enviado'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })()}
      </Seccion>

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
