import React, { useState, useEffect, createContext, useContext } from 'react'
import {
  LayoutDashboard, Package, Ship, ShoppingCart, BookOpen,
  FileText, TrendingUp, Wallet, Settings, Bell,
  ChevronDown, ChevronUp, X, Globe, Layers, Sun, Moon,
  Plus, RefreshCw, User, Users, Calendar, Receipt, AlertTriangle,
} from 'lucide-react'
import { storage } from './storage.js'
import { saveCurrencyRate } from './utils/currencyHistory.js'
import { NAV, MESES_FULL, makeSampleData, recalcVentasMensuales, normalizarRegimen, labelRegimen, REGIMENES, tasaPPM, tasaIDPC, carryOverYear } from './constants.js'
import { getYearParamStatus } from './tax/taxParams.js'
import { detectChanges, appendEntries, createEntry, EVENT_TYPES } from './services/bitacora.js'
import { performAutoBackup, startAutoBackup, stopAutoBackup } from './services/autoBackup.js'
import { performCloudBackup, startCloudBackup, stopCloudBackup, isConnected as gdriveIsConnected } from './services/googleDriveBackup.js'
import { DARK, LIGHT } from './theme.js'
// ── Code splitting: carga diferida de módulos (reduce bundle inicial) ──
const Dashboard          = React.lazy(() => import('./Dashboard.jsx'))
const Inventario         = React.lazy(() => import('./Inventario.jsx'))
const Importaciones      = React.lazy(() => import('./Importaciones.jsx'))
const Ventas             = React.lazy(() => import('./Ventas.jsx'))
const Libros             = React.lazy(() => import('./Libros.jsx'))
const Contabilidad       = React.lazy(() => import('./Contabilidad.jsx'))
const F29                = React.lazy(() => import('./F29.jsx'))
const F22                = React.lazy(() => import('./F22.jsx'))
const Rentabilidad       = React.lazy(() => import('./Rentabilidad.jsx'))
const Honorarios         = React.lazy(() => import('./Honorarios.jsx'))
const Calendario         = React.lazy(() => import('./Calendario.jsx'))
const Finanzas           = React.lazy(() => import('./Finanzas.jsx'))
const Proyecciones       = React.lazy(() => import('./Proyecciones.jsx'))
const DeclaracionesJuradas = React.lazy(() => import('./DeclaracionesJuradas.jsx'))
const ActivosFijos       = React.lazy(() => import('./ActivosFijos.jsx'))
const PlanCuentas        = React.lazy(() => import('./PlanCuentas.jsx'))
const Auditoria          = React.lazy(() => import('./Auditoria.jsx'))
const Configuracion      = React.lazy(() => import('./Configuracion.jsx'))
const GastosOperativos   = React.lazy(() => import('./GastosOperativos.jsx'))
const Retiros            = React.lazy(() => import('./Retiros.jsx'))
import ModulePlaceholder from './ModulePlaceholder.jsx'

const SCHEMA_VERSION = 2 // Increment when data structure changes

function LazyFallback({ t }) {
  const tc = t || DARK
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300, color: tc.textFaint, fontSize: 13 }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ width: 28, height: 28, border: `3px solid ${tc.border}`, borderTopColor: '#e07b39', borderRadius: '50%', animation: 'lazySpin 0.8s linear infinite', margin: '0 auto 12px' }} />
        Cargando...
      </div>
    </div>
  )
}

class ModuleErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(error) { return { error } }
  render() {
    if (this.state.error) {
      const t = this.props.t || DARK
      return (
        <div style={{ padding: 24, background: t.bgCard, border: `1px solid ${t.border}`, borderRadius: 14, margin: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#f87171', marginBottom: 8 }}>Error en este módulo</div>
          <div style={{ fontSize: 12, color: t.textFaint, marginBottom: 12 }}>{String(this.state.error)}</div>
          <button onClick={() => this.setState({ error: null })}
            style={{ padding: '7px 16px', borderRadius: 8, background: 'rgba(224,123,57,0.12)', border: '1px solid rgba(224,123,57,0.3)', color: '#f0915a', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
            Reintentar
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

export const ThemeCtx = createContext({ t: LIGHT, isDark: false })
export const useTheme = () => useContext(ThemeCtx)

const ICON_MAP = {
  LayoutDashboard, Package, Ship, ShoppingCart, BookOpen,
  FileText, TrendingUp, Wallet, Settings, Layers, User, Users, Calendar, Receipt,
}

async function fetchIndicador(codigo) {
  try {
    const res  = await fetch(`https://mindicador.cl/api/${codigo}`)
    const json = await res.json()
    const val  = json?.serie?.[0]?.valor
    if (val && !isNaN(val)) return Math.round(val * 100) / 100
  } catch { }
  return null
}

async function fetchUSD()  { return fetchIndicador('dolar') }
async function fetchUTM()  { return fetchIndicador('utm') }
async function fetchUF()   {
  try {
    const res  = await fetch('https://mindicador.cl/api/uf')
    const json = await res.json()
    const val  = json?.serie?.[0]?.valor
    if (val && !isNaN(val)) return Math.round(val * 100) / 100  // 2 decimales
  } catch { }
  return null
}

export default function App() {
  const [mod, setMod] = useState('dashboard')
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear())
  const [years, setYears] = useState([new Date().getFullYear()])
  const [allData, setAllData] = useState({})
  const [loading, setLoading] = useState(true)
  const [showAddYear, setShowAddYear] = useState(false)
  const [newYear, setNewYear] = useState('')
  const [yearErr, setYearErr] = useState('')
  const [showYearDrop, setShowYearDrop] = useState(false)
  const [showRegDrop, setShowRegDrop] = useState(false)
  const [isDark, setIsDark] = useState(false)
  const [usdRate, setUsdRate]     = useState(null)
  const [usdLoading, setUsdLoading] = useState(false)
  const [usdFecha, setUsdFecha]   = useState(null)
  const [utmRate, setUtmRate]     = useState(null)
  const [ufRate, setUfRate]       = useState(null)
  const [indicLoading, setIndicLoading] = useState(false)

  const [saveError, setSaveError] = useState(null)

  const t = isDark ? DARK : LIGHT

  // Storage error listener
  useEffect(() => {
    return storage.onError(({ error, context }) => {
      console.error('[Gestión Importadora] Storage error:', context, error)
      setSaveError(context || error?.message || 'Error al guardar')
      setTimeout(() => setSaveError(null), 6000)
    })
  }, [])

  useEffect(() => {
    try {
      const cfg = storage.get('jet_config')
      if (cfg) {
        const c = JSON.parse(cfg.value)
        const yr = c.currentYear || new Date().getFullYear()
        const yrs = c.years || [new Date().getFullYear()]
        const dark = c.isDark !== undefined ? c.isDark : false
        setCurrentYear(yr); setYears(yrs); setIsDark(dark)
        const d = {}
        for (const y of yrs) {
          const r = storage.get(`jet_data_${y}`)
          let yd = r ? JSON.parse(r.value) : makeSampleData(y)
          // ── Migración regímenes v1→v2 ──────────────────────────
          if (yd.regime === 'transparente') yd = { ...yd, regime: '14d8' }
          if (yd.regime === 'general')      yd = { ...yd, regime: '14d3' }
          d[y] = yd
        }
        setAllData(d)
      } else {
        const thisYear = new Date().getFullYear()
        const d = { [thisYear]: makeSampleData(thisYear) }
        storage.set('jet_config', JSON.stringify({ currentYear: thisYear, years: [thisYear], isDark: false, schemaVersion: SCHEMA_VERSION }))
        storage.set(`jet_data_${thisYear}`, JSON.stringify(d[thisYear]))
        setCurrentYear(thisYear)
        setYears([thisYear])
        setAllData(d)
      }
    } catch {
      const thisYear = new Date().getFullYear()
      setAllData({ [thisYear]: makeSampleData(thisYear) })
    }
    // Cargar indicadores desde caché mientras se espera API
    try { const c = storage.get('jet_utm'); if (c) setUtmRate(JSON.parse(c.value).rate) } catch { }
    try { const c = storage.get('jet_uf');  if (c) setUfRate(JSON.parse(c.value).rate)  } catch { }
    try { const c = storage.get('jet_usd'); if (c) { const p = JSON.parse(c.value); setUsdRate(p.rate); setUsdFecha('(caché)') } } catch { }

    setLoading(false)
  }, [])

  useEffect(() => { recargarIndicadores() }, [])

  // ── Auto-backup timers ────────────────────────────────────────
  useEffect(() => {
    try {
      const raw = storage.get('jet_autobackup_config')
      if (!raw?.value) return
      const cfg = JSON.parse(raw.value)

      // Local auto-backup
      if (cfg.local?.enabled && cfg.local.intervalHours > 0) {
        startAutoBackup(cfg.local.intervalHours, async () => {
          try {
            await performAutoBackup({ allData, years, currentYear, maxBackups: cfg.local.maxBackups || 10 })
            const now = new Date().toISOString()
            cfg.local.lastBackup = now
            storage.set('jet_autobackup_config', JSON.stringify(cfg))
          } catch { /* silent */ }
        })
      }

      // Cloud auto-backup
      if (cfg.cloud?.enabled && cfg.cloud.intervalHours > 0 && gdriveIsConnected()) {
        startCloudBackup(cfg.cloud.intervalHours, async () => {
          try {
            await performCloudBackup({ allData, years, currentYear, maxBackups: cfg.cloud.maxBackups || 10 })
            const now = new Date().toISOString()
            cfg.cloud.lastBackup = now
            storage.set('jet_autobackup_config', JSON.stringify(cfg))
          } catch { /* silent */ }
        })
      }
    } catch { /* silent */ }

    return () => { stopAutoBackup(); stopCloudBackup() }
  }, [allData, years, currentYear])

  const recargarIndicadores = async () => {
    setUsdLoading(true)
    setIndicLoading(true)

    // Fetch en paralelo
    const [usd, utm, uf] = await Promise.all([fetchUSD(), fetchUTM(), fetchUF()])

    if (usd) {
      setUsdRate(usd)
      setUsdFecha(new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }))
      try { storage.set('jet_usd', JSON.stringify({ rate: usd, fecha: new Date().toISOString() })) } catch { }
      // Guardar en historial de tipos de cambio
      saveCurrencyRate(new Date().toISOString().substring(0, 10), usd, 'api')
    } else {
      try {
        const cached = storage.get('jet_usd')
        if (cached) { const c = JSON.parse(cached.value); setUsdRate(c.rate); setUsdFecha('(caché)') }
      } catch { }
    }

    if (utm) {
      setUtmRate(utm)
      try { storage.set('jet_utm', JSON.stringify({ rate: utm, fecha: new Date().toISOString() })) } catch { }
    } else {
      try { const c = storage.get('jet_utm'); if (c) setUtmRate(JSON.parse(c.value).rate) } catch { }
    }

    if (uf) {
      setUfRate(uf)
      try { storage.set('jet_uf', JSON.stringify({ rate: uf, fecha: new Date().toISOString() })) } catch { }
    } else {
      try { const c = storage.get('jet_uf'); if (c) setUfRate(JSON.parse(c.value).rate) } catch { }
    }

    setUsdLoading(false)
    setIndicLoading(false)
  }

  // Alias para compatibilidad con onClick del widget USD
  const recargarUSD = recargarIndicadores

  const saveConfig = (patch) => {
    try {
      const c = storage.get('jet_config')
      const cfg = c ? JSON.parse(c.value) : { currentYear, years, isDark }
      storage.set('jet_config', JSON.stringify({ ...cfg, ...patch }))
    } catch { }
  }

  const switchYear = (y) => {
    setCurrentYear(y); setShowYearDrop(false)
    saveConfig({ currentYear: y })
  }

  const toggleTheme = () => {
    const next = !isDark; setIsDark(next)
    saveConfig({ isDark: next })
  }

  const addYear = () => {
    const y = parseInt(newYear)
    if (!y || y < 2020 || y > 2040) { setYearErr('Año válido entre 2020 y 2040'); return }
    if (years.includes(y)) { setYearErr('Ese año ya existe'); return }
    // Arrastrar datos del año anterior si existe
    const prevYear = years.filter(yr => yr < y).sort((a, b) => b - a)[0]
    const prevData = prevYear ? allData[prevYear] : null
    const empty = carryOverYear(prevData, y)
    const nYears = [...years, y].sort((a, b) => a - b)
    try {
      storage.set(`jet_data_${y}`, JSON.stringify(empty))
      saveConfig({ years: nYears })
    } catch { }
    setYears(nYears); setAllData(p => ({ ...p, [y]: empty }))
    setNewYear(''); setShowAddYear(false); setYearErr(''); switchYear(y)
  }

  const changeRegime = (regime) => {
    setShowRegDrop(false)
    const current = allData[currentYear] || {}
    // Recalcular PPM con la nueva tasa al cambiar régimen
    const ventasRecalc = recalcVentasMensuales(
      current.ventas_reg      || [],
      current.importaciones   || [],
      regime,
      current.gastos_manuales || [],
      current.honorarios      || [],
      currentYear
    )
    const upd = { ...current, regime, ventas: ventasRecalc }
    try { storage.set(`jet_data_${currentYear}`, JSON.stringify(upd)) } catch { }
    setAllData(p => ({ ...p, [currentYear]: upd }))
  }

  const handleConfigChange = ({ action, year }) => {
    if (action === 'resetYear') {
      const currentD = allData[year] || {}
      const fresh = {
        year,
        // Preserve structural/config data
        regime:            currentD.regime    || '14d8',
        empresa:           currentD.empresa   || {},
        productos:         currentD.productos || [],
        activos_fijos:     currentD.activos_fijos || [],
        // Preserve carry-forward fiscal data
        perdida_acumulada: currentD.perdida_acumulada || 0,
        ipc_variacion:     currentD.ipc_variacion || 0,
        capital_aportado:  currentD.capital_aportado || 0,
        rai_apertura:      currentD.rai_apertura,
        sac_apertura:      currentD.sac_apertura,
        rex_apertura:      currentD.rex_apertura,
        iva_remanente_anterior: currentD.iva_remanente_anterior || 0,
        ingreso_diferido_total: currentD.ingreso_diferido_total || 0,
        ingreso_diferido_anios: currentD.ingreso_diferido_anios || 5,
        presupuesto:       currentD.presupuesto,
        plan_cuentas_custom: currentD.plan_cuentas_custom,
        // Reset transactional data
        ventas:            Array.from({ length: 12 }, (_, i) => ({ mes: i+1, ingresos:0, egresos:0, ivaDebito:0, ivaCredito:0, utilidad:0, ppm:0 })),
        ventas_reg:        [],
        importaciones:     [],
        gastos_manuales:   [],
        gastos_operativos: [],
        honorarios:        [],
        retiros_dueno:     [],
        declaracionesF29:  [],
        transacciones:     [],
        changelog:         [],
      }
      setAllData(p => ({ ...p, [year]: fresh }))
      try { storage.set(`jet_data_${year}`, JSON.stringify(fresh)) } catch { }
    }
    if (action === 'deleteYear') {
      const newYears = years.filter(y => y !== year)
      if (newYears.length === 0) return
      storage.delete(`jet_data_${year}`)
      const newCurrent = newYears[newYears.length - 1]
      setYears(newYears)
      setCurrentYear(newCurrent)
      setAllData(p => { const copy = { ...p }; delete copy[year]; return copy })
      saveConfig({ years: newYears, currentYear: newCurrent })
    }
  }

  // ── Bitacora: detecta cambios y agrega entradas (via services/bitacora.js) ──
  const withChangelog = (prevData, newData) => {
    const entries = detectChanges(prevData, newData)
    if (entries.length === 0) return newData
    const changelog = appendEntries(newData.changelog, entries)
    return { ...newData, changelog }
  }

  const handleDataChange = (newData) => {
    const prevData = allData[currentYear] || {}
    const withLog = withChangelog(prevData, newData)
    const ventasRecalc = recalcVentasMensuales(
      withLog.ventas_reg     || [],
      withLog.importaciones  || [],
      withLog.regime         || '14d8',
      withLog.gastos_manuales || [],
      withLog.honorarios      || [],
      currentYear
    )
    const finalData = { ...withLog, ventas: ventasRecalc }
    setAllData(p => ({ ...p, [currentYear]: finalData }))
    try { storage.set(`jet_data_${currentYear}`, JSON.stringify(finalData)) } catch { }
  }

  // Normaliza claves antiguas antes de pasar data a cualquier componente
  const rawData = allData[currentYear] || makeSampleData(currentYear)
  const data    = { ...rawData, regime: normalizarRegimen(rawData.regime) }
  const regime  = data.regime

  const navGroups = {}
  NAV.forEach(item => {
    const g = item.group || '__root'
    if (!navGroups[g]) navGroups[g] = []
    navGroups[g].push(item)
  })

  if (loading) return (
    <div style={{ height: '100vh', background: isDark ? DARK.bg : LIGHT.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Inter',sans-serif" }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
            <div style={{ width: 52, height: 52, borderRadius: 14, background: '#12283d', display: 'grid', placeItems: 'center' }}>
              <Ship size={27} color="#e07b39" />
            </div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 26, color: isDark ? DARK.textPrimary : LIGHT.textPrimary, letterSpacing: -0.5 }}>Gestión Importadora</div>
          </div>
          <div style={{ color: isDark ? DARK.textGhost : LIGHT.textGhost, fontSize: 13 }}>Cargando…</div>
        </div>
      </div>
    </div>
  )

  const currentNavItem = NAV.find(n => n.id === mod)

  return (
    <ThemeCtx.Provider value={{ t, isDark }}>
      <div style={{ display: 'flex', height: '100vh', background: t.bg, fontFamily: "'Inter','Segoe UI',sans-serif", color: t.textPrimary, overflow: 'hidden' }}>
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&family=JetBrains+Mono:wght@400;700&display=swap');
          *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
          ::-webkit-scrollbar { width: 4px; height: 4px; }
          ::-webkit-scrollbar-track { background: transparent; }
          ::-webkit-scrollbar-thumb { background: ${isDark ? '#162135' : '#cbd5e1'}; border-radius: 2px; }
          input:focus, textarea:focus { outline: none; }
          input::placeholder, textarea::placeholder { color: ${t.textFaint}; }
          button { font-family: inherit; }
          @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
          @media print {
            aside { display: none !important; }
            header { display: none !important; }
            .no-print { display: none !important; }
            main { padding: 0 !important; margin: 0 !important; overflow: visible !important; }
            body { background: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            * { color: #1a1a1a !important; border-color: #ddd !important; }
            table { break-inside: avoid; }
            div[style*="borderRadius"] { break-inside: avoid; }
          }
        `}</style>

        {/* ══════ SIDEBAR ══════ */}
        <aside style={{ width: 232, background: t.bgSidebar, borderRight: `1px solid ${t.borderSide}`, display: 'flex', flexDirection: 'column', flexShrink: 0 }}>

          <div style={{ padding: '14px 17px 13px', borderBottom: `1px solid ${t.borderSide}` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
              <div style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 10, background: isDark ? '#0a1626' : '#12283d', display: 'grid', placeItems: 'center' }}>
                <Ship size={19} color="#e07b39" />
              </div>
              <div>
                <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 15, color: t.textPrimary, letterSpacing: -0.3, lineHeight: 1.05 }}>Gestión</div>
                <div style={{ fontSize: 9, color: t.textMuted, marginTop: 3, letterSpacing: 0.8, textTransform: 'uppercase' }}>Importadora · EIRL</div>
              </div>
            </div>
          </div>

          <nav style={{ flex: 1, overflowY: 'auto', padding: '5px 9px' }}>
            {Object.entries(navGroups).map(([group, items]) => (
              <div key={group} style={{ marginBottom: 2 }}>
                {group !== '__root' && (
                  <div style={{ fontSize: 9, fontWeight: 700, color: t.textXGhost, letterSpacing: 1.7, textTransform: 'uppercase', padding: '10px 7px 3px' }}>{group}</div>
                )}
                {items.map(item => {
                  const Icon = ICON_MAP[item.icon] || LayoutDashboard
                  const active = mod === item.id
                  return (
                    <div key={item.id} onClick={() => setMod(item.id)}
                      style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '8px 9px', borderRadius: 8, cursor: 'pointer', marginBottom: 1, background: active ? t.accentBg : 'transparent', transition: 'all .13s', position: 'relative' }}
                      onMouseEnter={e => { if (!active) e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)' }}
                      onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent' }}>
                      <Icon size={14} color={active ? t.accentText : t.textGhost} />
                      <span style={{ fontSize: 12, color: active ? t.accentText2 : t.textMuted, fontWeight: active ? 700 : 400, flex: 1 }}>{item.label}</span>
                      {item.phase && !active && (
                        <span style={{ fontSize: 8.5, color: t.textXGhost, background: isDark ? '#0a1525' : '#f1f5f9', padding: '1px 5px', borderRadius: 4, fontWeight: 600 }}>F{item.phase}</span>
                      )}
                      {active && <div style={{ width: 2.5, height: 15, background: '#e07b39', borderRadius: 2, position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)' }} />}
                    </div>
                  )
                })}
              </div>
            ))}
          </nav>

          {/* ── Selector año — dropdown limpio ── */}
          <div style={{ padding: '11px 12px', borderTop: `1px solid ${t.borderSide}` }}>
            <div style={{ fontSize: 8.5, fontWeight: 700, color: t.textXGhost, letterSpacing: 1.6, textTransform: 'uppercase', marginBottom: 6 }}>Año Tributario</div>
            <div style={{ position: 'relative' }}>
              <button onClick={() => setShowYearDrop(!showYearDrop)}
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 9, border: `1px solid ${t.accentBorder}`, background: t.accentBg, color: t.accentText, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: "'JetBrains Mono',monospace" }}>
                <span>{currentYear}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ fontSize: 9, opacity: 0.6, fontFamily: "'Inter',sans-serif", fontWeight: 400 }}>{years.length} año(s)</span>
                  {showYearDrop ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </div>
              </button>

              {showYearDrop && (
                <div style={{ position: 'absolute', bottom: '100%', left: 0, right: 0, marginBottom: 4, background: t.bgPanel, border: `1px solid ${t.border}`, borderRadius: 10, overflow: 'hidden', zIndex: 100, boxShadow: `0 -12px 32px ${isDark ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.12)'}` }}>
                  <div style={{ maxHeight: 180, overflowY: 'auto' }}>
                    {[...years].sort((a, b) => b - a).map(y => (
                      <div key={y} onClick={() => switchYear(y)}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 13px', cursor: 'pointer', background: y === currentYear ? t.accentBg : 'transparent', transition: 'background .12s' }}
                        onMouseEnter={e => { if (y !== currentYear) e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)' }}
                        onMouseLeave={e => { if (y !== currentYear) e.currentTarget.style.background = 'transparent' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ width: 6, height: 6, borderRadius: '50%', background: y === currentYear ? '#e07b39' : t.textXXGhost }} />
                          <span style={{ fontSize: 13, fontWeight: y === currentYear ? 700 : 400, color: y === currentYear ? t.accentText : t.textSecond, fontFamily: "'JetBrains Mono',monospace" }}>{y}</span>
                        </div>
                        {y === currentYear && (
                          <span style={{ fontSize: 9.5, background: 'rgba(224,123,57,0.15)', color: '#f0915a', padding: '2px 7px', borderRadius: 5, fontWeight: 700 }}>ACTIVO</span>
                        )}
                      </div>
                    ))}
                  </div>
                  <div style={{ borderTop: `1px solid ${t.border}` }}>
                    <div onClick={() => { setShowYearDrop(false); setShowAddYear(true) }}
                      style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 13px', cursor: 'pointer', transition: 'background .12s' }}
                      onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      <Plus size={13} color="#e07b39" />
                      <span style={{ fontSize: 12.5, color: '#e07b39', fontWeight: 600 }}>Agregar año tributario</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* ══════ MAIN ══════ */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <header style={{ height: 52, background: t.bgSidebar, borderBottom: `1px solid ${t.borderSide}`, display: 'flex', alignItems: 'center', padding: '0 20px', gap: 13, flexShrink: 0 }}>
            <div style={{ flex: 1 }}>
              <span style={{ fontSize: 14.5, fontWeight: 800, color: t.textPrimary, letterSpacing: -0.3 }}>{currentNavItem?.label || 'Dashboard'}</span>
              <span style={{ fontSize: 11.5, color: t.textXXGhost, marginLeft: 8 }}>/ {currentYear}</span>
            </div>

            {/* Indicadores económicos */}
            <div onClick={recargarIndicadores} title="Click para actualizar indicadores"
              style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>

              {/* USD */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 8, border: `1px solid ${isDark ? 'rgba(6,182,212,0.2)' : 'rgba(8,145,178,0.2)'}`, background: isDark ? 'rgba(6,182,212,0.05)' : 'rgba(8,145,178,0.06)' }}>
                {usdLoading
                  ? <RefreshCw size={9} color={t.cyan} style={{ animation: 'spin 1s linear infinite' }} />
                  : <span style={{ fontSize: 9.5, color: t.cyan, fontWeight: 700, letterSpacing: 0.5 }}>USD</span>}
                <span style={{ fontSize: 12, fontWeight: 700, color: t.textSecond, fontFamily: "'JetBrains Mono',monospace" }}>
                  {usdRate ? `$${usdRate.toLocaleString('de-DE')}` : '—'}
                </span>
              </div>

              {/* UTM */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 8, border: `1px solid ${isDark ? 'rgba(31,138,155,0.2)' : 'rgba(79,70,229,0.2)'}`, background: isDark ? 'rgba(31,138,155,0.05)' : 'rgba(238,242,255,0.6)' }}>
                <span style={{ fontSize: 9.5, color: isDark ? '#3ba9ba' : '#4f46e5', fontWeight: 700, letterSpacing: 0.5 }}>UTM</span>
                <span style={{ fontSize: 12, fontWeight: 700, color: t.textSecond, fontFamily: "'JetBrains Mono',monospace" }}>
                  ${utmRate ? utmRate.toLocaleString('de-DE') : '—'}
                </span>
              </div>

              {/* UF */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 8, border: `1px solid ${isDark ? 'rgba(245,158,11,0.2)' : 'rgba(180,83,9,0.2)'}`, background: isDark ? 'rgba(245,158,11,0.05)' : 'rgba(254,243,199,0.6)' }}>
                <span style={{ fontSize: 9.5, color: isDark ? '#d9b45e' : '#b45309', fontWeight: 700, letterSpacing: 0.5 }}>UF</span>
                <span style={{ fontSize: 12, fontWeight: 700, color: t.textSecond, fontFamily: "'JetBrains Mono',monospace" }}>
                  ${ufRate ? ufRate.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}
                </span>
              </div>

              {usdFecha && <span style={{ fontSize: 9, color: t.textFaint }}>{usdFecha}</span>}
            </div>

            {/* Regime */}
            <div style={{ position: 'relative' }}>
              <button onClick={() => setShowRegDrop(!showRegDrop)}
                style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 8, border: '1px solid',
                  borderColor: regime === '14d8' ? (isDark ? '#162d5f' : '#f3a977') : regime === '14d3' ? (isDark ? '#064e3b' : '#6ee7b7') : (isDark ? '#7c2d12' : '#fcd34d'),
                  background:  regime === '14d8' ? (isDark ? 'rgba(224,123,57,0.1)' : 'rgba(219,234,254,0.8)') : regime === '14d3' ? (isDark ? 'rgba(46,158,107,0.08)' : 'rgba(209,250,229,0.8)') : (isDark ? 'rgba(124,45,18,0.12)' : 'rgba(254,243,199,0.8)'),
                  color: regime === '14d8' ? t.accentText : regime === '14d3' ? (isDark ? '#3fb985' : '#065f46') : t.yellow,
                  fontSize: 10.5, fontWeight: 600, cursor: 'pointer' }}>
                <Globe size={10} />
                {regime === '14d8' ? 'Transparente 14D8' : regime === '14d3' ? 'General 14D3' : 'Semi-Integrado 14A'}
                <ChevronDown size={9} />
              </button>
              {showRegDrop && (
                <div style={{ position: 'absolute', top: 36, right: 0, background: t.bgPanel, border: `1px solid ${t.border}`, borderRadius: 12, overflow: 'hidden', width: 280, zIndex: 200, boxShadow: `0 24px 50px ${isDark ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.12)'}` }}>
                  <div style={{ padding: '8px 14px', fontSize: 8.5, color: t.textXGhost, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', borderBottom: `1px solid ${t.border}` }}>Régimen Tributario AT {currentYear + 1}</div>
                  {[
                    ['14d8', 'Pro-Pyme Transparente',  `Art. 14D N°8 · Sin IDPC · PPM ${(tasaPPM('14d8', 0, currentYear) * 100).toFixed(3)}%`],
                    ['14d3', 'Pro-Pyme General',        `Art. 14D N°3 · IDPC ${(tasaIDPC('14d3', currentYear) * 100).toFixed(1)}% · PPM ${(tasaPPM('14d3', 0, currentYear) * 100).toFixed(3)}%`],
                    ['14a',  'Semi-Integrado',           'Art. 14A · IDPC 27% · Crédito 65%'],
                  ].map(([id, lbl, desc]) => (
                    <div key={id} onClick={() => { changeRegime(id); setShowRegDrop(false) }}
                      style={{ padding: '10px 14px', cursor: 'pointer', background: regime === id ? t.accentBg : 'transparent', transition: 'background .12s', borderLeft: regime === id ? `3px solid ${t.accentText}` : '3px solid transparent' }}
                      onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)'}
                      onMouseLeave={e => e.currentTarget.style.background = regime === id ? t.accentBg : 'transparent'}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: regime === id ? t.accentText : t.textSecond, marginBottom: 2 }}>{lbl}</div>
                      <div style={{ fontSize: 10, color: t.textFaint }}>{desc}</div>
                    </div>
                  ))}
                  <div style={{ padding: '8px 14px', borderTop: `1px solid ${t.border}`, fontSize: 10, color: t.textXGhost, lineHeight: 1.5 }}>
                    Tasas AT{currentYear + 1} · Circ. N°53 SII · Ley 21.755
                  </div>
                </div>
              )}
            </div>

            {/* Tema */}
            <button onClick={toggleTheme}
              aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              style={{ width: 33, height: 33, borderRadius: 8, border: `1px solid ${t.border}`, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              title={isDark ? 'Modo claro' : 'Modo oscuro'}
              onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              {isDark ? <Sun size={14} color="#d9b45e" /> : <Moon size={14} color="#1f8a9b" />}
            </button>

            {/* Bell */}
            <div style={{ position: 'relative' }}>
              <button aria-label="Notificaciones" title="Notificaciones" style={{ width: 33, height: 33, borderRadius: 8, border: `1px solid ${t.border}`, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Bell size={14} color={t.textGhost} />
              </button>
              <div style={{ position: 'absolute', top: 8, right: 8, width: 5, height: 5, borderRadius: '50%', background: '#ef4444', border: `1px solid ${t.bgSidebar}` }} />
            </div>

            {/* User */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 10px', borderRadius: 8, border: `1px solid ${t.border}` }}>
              <div style={{ width: 25, height: 25, borderRadius: 7, background: 'linear-gradient(135deg,#c75f1e,#177a89)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, color: 'white' }}>{(data.empresa?.razonSocial || 'Mi Importadora').trim().charAt(0).toUpperCase()}</div>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: t.textSecond, lineHeight: 1 }}>{data.empresa?.razonSocial || 'Mi Importadora'}</div>
                <div style={{ fontSize: 8.5, color: t.textXGhost, marginTop: 1 }}>EIRL · {currentYear}</div>
              </div>
            </div>
          </header>

          {/* Save error banner */}
          {saveError && (
            <div style={{ padding: '8px 20px', background: isDark ? 'rgba(239,68,68,0.12)' : '#fef2f2', borderBottom: `1px solid rgba(239,68,68,0.3)`, display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#ef4444', flexShrink: 0 }} />
              <span style={{ color: '#f87171', fontWeight: 600 }}>Error al guardar:</span>
              <span style={{ color: isDark ? '#fca5a5' : '#dc2626', flex: 1 }}>{saveError}</span>
              <button onClick={() => setSaveError(null)} style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', fontSize: 16, padding: '0 4px' }}>
                <X size={14} />
              </button>
            </div>
          )}

          {/* Storage quota alert */}
          {(() => {
            const usage = storage.getUsage()
            if (usage.percentUsed < 80) return null
            const isHigh = usage.percentUsed >= 90
            return (
              <div style={{ padding: '6px 20px', background: isHigh ? (isDark ? 'rgba(239,68,68,0.10)' : '#fef2f2') : (isDark ? 'rgba(245,158,11,0.08)' : '#fffbeb'), borderBottom: `1px solid ${isHigh ? 'rgba(239,68,68,0.25)' : 'rgba(245,158,11,0.25)'}`, display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5 }}>
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: isHigh ? '#ef4444' : '#c9a14a', flexShrink: 0 }} />
                <span style={{ color: isHigh ? '#f87171' : '#c9a14a', fontWeight: 600 }}>
                  Almacenamiento al {usage.percentUsed.toFixed(0)}%
                </span>
                <span style={{ color: isDark ? '#94a3b8' : '#64748b' }}>
                  ({usage.usedMB.toFixed(1)} MB) — Exporta un respaldo desde Configuración.
                </span>
              </div>
            )
          })()}

          <main style={{ flex: 1, overflowY: 'auto', padding: '18px 20px', background: t.bg }}>
           {(() => {
             const st = getYearParamStatus(currentYear)
             if (st.configured) return null
             return (
               <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 13px', marginBottom: 14, borderRadius: 10, border: `1px solid ${t.yellow}`, background: isDark ? 'rgba(201,161,74,0.10)' : 'rgba(201,161,74,0.10)', color: t.textSecond, fontSize: 12 }}>
                 <AlertTriangle size={15} color={t.yellow} style={{ flexShrink: 0 }} />
                 <span>
                   El año <strong>{currentYear}</strong> no tiene parámetros tributarios oficiales cargados — se usan valores provisionales{st.ref ? ` basados en ${st.ref}` : ''}. Verifica tasas y tramos (IGC/UTM/UTA) antes de presentar declaraciones.
                 </span>
               </div>
             )
           })()}
           <React.Suspense fallback={<LazyFallback t={t} />}>
           <ModuleErrorBoundary key={mod + '-' + currentYear} t={t}>
            {mod === 'dashboard'     && <Dashboard     data={data} currentYear={currentYear} allData={allData} years={years} t={t} isDark={isDark} usdRate={usdRate} utmRate={utmRate} />}
            {mod === 'inventario'    && <Inventario    data={data} currentYear={currentYear} onDataChange={handleDataChange} t={t} isDark={isDark} />}
            {mod === 'importaciones' && <Importaciones data={data} currentYear={currentYear} onDataChange={handleDataChange} t={t} isDark={isDark} usdRate={usdRate} />}
            {mod === 'ventas'        && <Ventas        data={data} currentYear={currentYear} onDataChange={handleDataChange} t={t} isDark={isDark} />}
            {mod === 'libros'        && <Libros        data={data} currentYear={currentYear} t={t} isDark={isDark} />}
            {mod === 'contabilidad'  && <Contabilidad  data={data} currentYear={currentYear} onDataChange={handleDataChange} t={t} isDark={isDark} />}
            {mod === 'f29'           && <F29           key={currentYear} data={data} currentYear={currentYear} onDataChange={handleDataChange} t={t} isDark={isDark} />}
            {mod === 'f22'           && <F22 key={currentYear+'-empresa'} data={data} currentYear={currentYear} utmDic={utmRate} initialTab="empresa" t={t} isDark={isDark} allData={allData} onDataChange={handleDataChange} />}
            {mod === 'igc_dueño'     && <F22 key={currentYear+'-dueno'}   data={data} currentYear={currentYear} utmDic={utmRate} initialTab="dueño"   t={t} isDark={isDark} allData={allData} onDataChange={handleDataChange} />}
            {mod === 'rentabilidad'  && <Rentabilidad data={data} currentYear={currentYear} t={t} isDark={isDark} />}
            {mod === 'honorarios'    && <Honorarios   data={data} currentYear={currentYear} onDataChange={handleDataChange} t={t} isDark={isDark} />}
            {mod === 'retiros'      && <Retiros      data={data} currentYear={currentYear} onDataChange={handleDataChange} t={t} isDark={isDark} />}
            {mod === 'calendario'    && <Calendario   data={data} currentYear={currentYear} t={t} isDark={isDark} />}
            {mod === 'finanzas'      && <Finanzas data={data} currentYear={currentYear} utmDic={utmRate} onDataChange={handleDataChange} t={t} isDark={isDark} />}
            {mod === 'proyecciones'  && <Proyecciones data={data} currentYear={currentYear} allData={allData} years={years} utmDic={utmRate} t={t} isDark={isDark} />}
            {mod === 'dj'            && <DeclaracionesJuradas data={data} currentYear={currentYear} t={t} isDark={isDark} />}
            {mod === 'gastos_op'    && <GastosOperativos data={data} currentYear={currentYear} onDataChange={handleDataChange} t={t} isDark={isDark} />}
            {mod === 'activos_fijos' && <ActivosFijos data={data} currentYear={currentYear} onDataChange={handleDataChange} t={t} isDark={isDark} />}
            {mod === 'plan_cuentas' && <PlanCuentas data={data} currentYear={currentYear} onDataChange={handleDataChange} t={t} isDark={isDark} />}
            {mod === 'auditoria'    && <Auditoria data={data} currentYear={currentYear} allData={allData} years={years} onDataChange={handleDataChange} t={t} isDark={isDark} />}
            {mod === 'configuracion' && <Configuracion data={data} currentYear={currentYear} allData={allData} years={years} onDataChange={handleDataChange} onConfigChange={handleConfigChange} utmRate={utmRate} t={t} isDark={isDark} />}
            {!['dashboard','inventario','importaciones','ventas','libros','contabilidad','f29','f22','igc_dueño','rentabilidad','honorarios','retiros','calendario','finanzas','proyecciones','dj','gastos_op','activos_fijos','plan_cuentas','auditoria','configuracion'].includes(mod) && <ModulePlaceholder modId={mod} t={t} isDark={isDark} />}
           </ModuleErrorBoundary>
           </React.Suspense>
          </main>
        </div>

        {/* Modal nuevo año */}
        {showAddYear && (
          <div onClick={() => { setShowAddYear(false); setYearErr('') }} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300, backdropFilter: 'blur(6px)' }}>
            <div onClick={e => e.stopPropagation()} style={{ background: t.bgPanel, border: `1px solid ${t.border}`, borderRadius: 18, padding: 28, width: 330, boxShadow: '0 40px 80px rgba(0,0,0,0.5)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontWeight: 800, fontSize: 16, color: t.textPrimary }}>Nuevo Año Tributario</span>
                <button onClick={() => { setShowAddYear(false); setYearErr('') }} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: t.textFaint, padding: 4 }}><X size={14} /></button>
              </div>
              <p style={{ fontSize: 12, color: t.textFaint, marginBottom: 18, lineHeight: 1.65 }}>Se creará una base de datos contable independiente para el nuevo año tributario.</p>
              <input value={newYear} onChange={e => { setNewYear(e.target.value); setYearErr('') }}
                placeholder="Ej: 2026"
                style={{ width: '100%', padding: '10px 13px', borderRadius: 9, border: `1px solid ${yearErr ? '#ef4444' : t.borderInput}`, background: t.bgInput, color: t.textPrimary, fontSize: 14, marginBottom: 6, fontFamily: "'JetBrains Mono',monospace", outline: 'none' }}
                onKeyDown={e => e.key === 'Enter' && addYear()} />
              {yearErr ? <div style={{ fontSize: 11, color: '#f87171', marginBottom: 8 }}>{yearErr}</div> : <div style={{ height: 14, marginBottom: 8 }} />}
              <button onClick={addYear}
                style={{ width: '100%', padding: '10px', borderRadius: 9, background: 'linear-gradient(135deg,#c75f1e,#177a89)', border: 'none', color: 'white', fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}
                onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
                onMouseLeave={e => e.currentTarget.style.opacity = '1'}>
                Crear año {newYear || '—'}
              </button>
            </div>
          </div>
        )}

        {showRegDrop && <div onClick={() => setShowRegDrop(false)} style={{ position: 'fixed', inset: 0, zIndex: 100 }} />}
        {showYearDrop && <div onClick={() => setShowYearDrop(false)} style={{ position: 'fixed', inset: 0, zIndex: 90 }} />}
      </div>
    </ThemeCtx.Provider>
  )
}
