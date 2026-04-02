import { useState, useMemo } from 'react'
import {
  BookOpen, Plus, Trash2, Info, Hash, Tag,
  CheckCircle2, Circle, Layers, AlertCircle,
  ChevronDown, X,
} from 'lucide-react'
import { formatCLP } from './constants.js'
import { DARK } from './theme.js'

// ─── NOTAS LEGALES ────────────────────────────────────────────────
// Plan de Cuentas simplificado para EIRL Pro-Pyme según normativa SII.
// Codificación estándar: 1xxx Activo, 2xxx Pasivo, 3xxx Patrimonio,
// 4xxx Ingresos, 5xxx Costos, 6xxx Gastos.
// Las cuentas estándar no pueden eliminarse.
// Cuentas personalizadas se almacenan en data.plan_cuentas_custom.

// ─── Plan de Cuentas Estándar SII ────────────────────────────────
const TIPOS = [
  { key: 'Activo',     prefix: '1', color: '#3b82f6' },
  { key: 'Pasivo',     prefix: '2', color: '#f59e0b' },
  { key: 'Patrimonio', prefix: '3', color: '#8b5cf6' },
  { key: 'Ingreso',    prefix: '4', color: '#10b981' },
  { key: 'Costo',      prefix: '5', color: '#f87171' },
  { key: 'Gasto',      prefix: '6', color: '#ef4444' },
]

const CUENTAS_ESTANDAR = [
  { codigo: '1100', nombre: 'Caja',                  tipo: 'Activo' },
  { codigo: '1110', nombre: 'Banco',                 tipo: 'Activo' },
  { codigo: '1200', nombre: 'Cuentas por Cobrar',    tipo: 'Activo' },
  { codigo: '1300', nombre: 'Inventario',             tipo: 'Activo' },
  { codigo: '1400', nombre: 'PPM por Recuperar',     tipo: 'Activo' },
  { codigo: '1500', nombre: 'Activos Fijos Netos',   tipo: 'Activo' },
  { codigo: '1600', nombre: 'IVA Crédito Fiscal',    tipo: 'Activo' },
  { codigo: '2100', nombre: 'Cuentas por Pagar',     tipo: 'Pasivo' },
  { codigo: '2200', nombre: 'IVA Débito Fiscal',     tipo: 'Pasivo' },
  { codigo: '2300', nombre: 'Retenciones por Pagar', tipo: 'Pasivo' },
  { codigo: '2400', nombre: 'IDPC por Pagar',        tipo: 'Pasivo' },
  { codigo: '2500', nombre: 'Otros Pasivos',          tipo: 'Pasivo' },
  { codigo: '3100', nombre: 'Capital',                tipo: 'Patrimonio' },
  { codigo: '3200', nombre: 'Resultado del Ejercicio',tipo: 'Patrimonio' },
  { codigo: '3300', nombre: 'Utilidades Retenidas',   tipo: 'Patrimonio' },
  { codigo: '3400', nombre: 'Retiros del Dueño',     tipo: 'Patrimonio' },
  { codigo: '4100', nombre: 'Ingresos por Ventas',   tipo: 'Ingreso' },
  { codigo: '4200', nombre: 'Otros Ingresos',         tipo: 'Ingreso' },
  { codigo: '5100', nombre: 'Costo de Ventas CMV',   tipo: 'Costo' },
  { codigo: '5200', nombre: 'Flete Importaciones',   tipo: 'Costo' },
  { codigo: '6100', nombre: 'Gastos Operacionales',  tipo: 'Gasto' },
  { codigo: '6200', nombre: 'Comisiones MercadoLibre',tipo: 'Gasto' },
  { codigo: '6300', nombre: 'Honorarios',             tipo: 'Gasto' },
  { codigo: '6400', nombre: 'Depreciación',           tipo: 'Gasto' },
  { codigo: '6500', nombre: 'Gastos Financieros',    tipo: 'Gasto' },
  { codigo: '6600', nombre: 'Otros Gastos',           tipo: 'Gasto' },
]

// ─── Detectar cuentas con movimiento ─────────────────────────────
const detectarCuentasConMovimiento = (data) => {
  const activas = new Set()
  if ((data.ventas_reg || []).length > 0) {
    activas.add('4100'); activas.add('1100'); activas.add('2200')
    activas.add('5100'); activas.add('1300'); activas.add('6200')
  }
  if ((data.importaciones || []).length > 0) {
    activas.add('1300'); activas.add('5200'); activas.add('1600')
    activas.add('2100')
  }
  if ((data.honorarios || []).length > 0) {
    activas.add('6300'); activas.add('2300')
  }
  if ((data.gastos_manuales || []).length > 0) {
    activas.add('6100')
  }
  if ((data.activos_fijos || []).length > 0) {
    activas.add('1500'); activas.add('6400')
  }
  if ((data.libro_diario || []).length > 0) {
    for (const asiento of data.libro_diario) {
      if (asiento.cuentaDebe) activas.add(asiento.cuentaDebe)
      if (asiento.cuentaHaber) activas.add(asiento.cuentaHaber)
    }
  }
  return activas
}

// ─── Componente principal ────────────────────────────────────────
export default function PlanCuentas({ data, currentYear, onDataChange, t, isDark }) {
  const tc = t || DARK

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ codigo: '', nombre: '', tipo: 'Activo' })
  const [errors, setErrors] = useState({})
  const [filtroTipo, setFiltroTipo] = useState('Todos')
  const [showTipoDrop, setShowTipoDrop] = useState(false)

  const custom = data.plan_cuentas_custom || []
  const todas = useMemo(() => {
    const std = CUENTAS_ESTANDAR.map(c => ({ ...c, esEstandar: true }))
    const cust = custom.map(c => ({ ...c, esEstandar: false }))
    return [...std, ...cust].sort((a, b) => a.codigo.localeCompare(b.codigo))
  }, [custom])

  const cuentasActivas = useMemo(() => detectarCuentasConMovimiento(data), [data])

  const cuentasFiltradas = useMemo(() => {
    if (filtroTipo === 'Todos') return todas
    return todas.filter(c => c.tipo === filtroTipo)
  }, [todas, filtroTipo])

  // ─── KPIs ─────────────────────────────────────────────────────
  const totalCuentas = todas.length
  const conMovimiento = todas.filter(c => cuentasActivas.has(c.codigo)).length
  const totalCustom = custom.length

  // ─── Validación y agregar cuenta ──────────────────────────────
  const validar = () => {
    const e = {}
    if (!/^\d{4}$/.test(form.codigo)) e.codigo = 'Debe ser un código de 4 dígitos'
    else {
      const prefix = form.codigo[0]
      const tipoInfo = TIPOS.find(t => t.key === form.tipo)
      if (tipoInfo && prefix !== tipoInfo.prefix)
        e.codigo = `Código debe empezar con ${tipoInfo.prefix} para ${form.tipo}`
      if (todas.some(c => c.codigo === form.codigo))
        e.codigo = 'Código ya existe'
    }
    if (!form.nombre.trim()) e.nombre = 'Nombre requerido'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const agregarCuenta = () => {
    if (!validar()) return
    const nuevas = [...custom, { codigo: form.codigo, nombre: form.nombre.trim(), tipo: form.tipo }]
    onDataChange({ ...data, plan_cuentas_custom: nuevas })
    setForm({ codigo: '', nombre: '', tipo: 'Activo' })
    setErrors({})
    setShowForm(false)
  }

  const eliminarCuenta = (codigo) => {
    const nuevas = custom.filter(c => c.codigo !== codigo)
    onDataChange({ ...data, plan_cuentas_custom: nuevas })
  }

  // ─── Styles ───────────────────────────────────────────────────
  const cardStyle = {
    background: tc.bgCard, border: `1px solid ${tc.border}`,
    borderRadius: 14, padding: '20px 24px',
  }
  const kpiStyle = {
    ...cardStyle, display: 'flex', alignItems: 'center', gap: 14, flex: 1, minWidth: 180,
  }
  const inputStyle = {
    background: tc.bgInput, border: `1px solid ${tc.borderInput}`,
    borderRadius: 8, padding: '8px 12px', color: tc.textPrimary,
    fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 13, width: '100%',
    outline: 'none',
  }
  const btnPrimary = {
    background: '#1d4ed8', color: '#fff', border: 'none', borderRadius: 8,
    padding: '8px 18px', cursor: 'pointer', fontFamily: "'Plus Jakarta Sans', sans-serif",
    fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6,
  }
  const btnGhost = {
    background: 'transparent', color: tc.textSecond, border: `1px solid ${tc.border}`,
    borderRadius: 8, padding: '8px 14px', cursor: 'pointer',
    fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 13,
    display: 'flex', alignItems: 'center', gap: 6,
  }

  const tipoColor = (tipo) => TIPOS.find(t => t.key === tipo)?.color || tc.textMuted

  // ─── Render ───────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ── Header ─────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <BookOpen size={22} color={tc.accentText} />
          <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 20, fontWeight: 700, color: tc.textPrimary }}>
            Plan de Cuentas
          </span>
        </div>
        <button style={btnPrimary} onClick={() => setShowForm(!showForm)}>
          {showForm ? <X size={15} /> : <Plus size={15} />}
          {showForm ? 'Cancelar' : 'Nueva Cuenta'}
        </button>
      </div>

      {/* ── KPIs ───────────────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
        <div style={kpiStyle}>
          <Layers size={20} color="#3b82f6" />
          <div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 22, fontWeight: 700, color: tc.textPrimary }}>
              {totalCuentas}
            </div>
            <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 12, color: tc.textSecond }}>
              Cuentas Totales
            </div>
          </div>
        </div>
        <div style={kpiStyle}>
          <CheckCircle2 size={20} color="#10b981" />
          <div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 22, fontWeight: 700, color: tc.textPrimary }}>
              {conMovimiento}
            </div>
            <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 12, color: tc.textSecond }}>
              Con Movimiento
            </div>
          </div>
        </div>
        <div style={kpiStyle}>
          <Tag size={20} color="#8b5cf6" />
          <div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 22, fontWeight: 700, color: tc.textPrimary }}>
              {totalCustom}
            </div>
            <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 12, color: tc.textSecond }}>
              Personalizadas
            </div>
          </div>
        </div>
      </div>

      {/* ── Info box ───────────────────────────────────────────── */}
      <div style={{
        ...cardStyle, background: tc.accentBg, borderColor: tc.accentBorder,
        display: 'flex', gap: 12, alignItems: 'flex-start',
      }}>
        <Info size={18} color={tc.accentText} style={{ marginTop: 2, flexShrink: 0 }} />
        <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 13, color: tc.accentText2, lineHeight: 1.6 }}>
          <strong style={{ color: tc.accentText }}>Plan de Cuentas SII</strong><br />
          Plan de Cuentas simplificado para EIRL Pro-Pyme seg&uacute;n normativa SII.<br />
          Las cuentas est&aacute;ndar no pueden eliminarse. Puede agregar cuentas personalizadas.<br />
          Los asientos contables en el Libro Diario usan estas cuentas autom&aacute;ticamente.
        </div>
      </div>

      {/* ── Form nueva cuenta ──────────────────────────────────── */}
      {showForm && (
        <div style={{ ...cardStyle, borderColor: tc.accentBorder }}>
          <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 14, fontWeight: 600, color: tc.textPrimary, marginBottom: 14 }}>
            Nueva Cuenta Personalizada
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            {/* Tipo */}
            <div style={{ position: 'relative', minWidth: 150 }}>
              <label style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 11, color: tc.textSecond, marginBottom: 4, display: 'block' }}>Tipo</label>
              <button
                style={{ ...inputStyle, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}
                onClick={() => setShowTipoDrop(!showTipoDrop)}
              >
                <span style={{ color: tipoColor(form.tipo), fontWeight: 600 }}>{form.tipo}</span>
                <ChevronDown size={14} color={tc.textMuted} />
              </button>
              {showTipoDrop && (
                <div style={{
                  position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 20,
                  background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 8,
                  marginTop: 4, overflow: 'hidden',
                }}>
                  {TIPOS.map(tp => (
                    <div key={tp.key}
                      style={{ padding: '8px 12px', cursor: 'pointer', color: tp.color, fontSize: 13,
                        fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600,
                        background: form.tipo === tp.key ? tc.accentBg : 'transparent',
                      }}
                      onClick={() => { setForm(f => ({ ...f, tipo: tp.key })); setShowTipoDrop(false) }}
                    >
                      {tp.key} ({tp.prefix}xxx)
                    </div>
                  ))}
                </div>
              )}
            </div>
            {/* Código */}
            <div style={{ minWidth: 120 }}>
              <label style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 11, color: tc.textSecond, marginBottom: 4, display: 'block' }}>Código</label>
              <input
                style={{ ...inputStyle, fontFamily: "'JetBrains Mono', monospace" }}
                placeholder="Ej: 1150"
                maxLength={4}
                value={form.codigo}
                onChange={e => setForm(f => ({ ...f, codigo: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
              />
              {errors.codigo && <div style={{ color: '#f87171', fontSize: 11, marginTop: 4, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>{errors.codigo}</div>}
            </div>
            {/* Nombre */}
            <div style={{ flex: 1, minWidth: 200 }}>
              <label style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 11, color: tc.textSecond, marginBottom: 4, display: 'block' }}>Nombre</label>
              <input
                style={inputStyle}
                placeholder="Nombre de la cuenta"
                value={form.nombre}
                onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))}
              />
              {errors.nombre && <div style={{ color: '#f87171', fontSize: 11, marginTop: 4, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>{errors.nombre}</div>}
            </div>
            {/* Botón agregar */}
            <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 1 }}>
              <button style={{ ...btnPrimary, marginTop: 18 }} onClick={agregarCuenta}>
                <Plus size={15} /> Agregar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Filtro por tipo ────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {['Todos', ...TIPOS.map(t => t.key)].map(tp => {
          const isActive = filtroTipo === tp
          const col = tp === 'Todos' ? tc.accentText : tipoColor(tp)
          return (
            <button key={tp} onClick={() => setFiltroTipo(tp)} style={{
              background: isActive ? (tp === 'Todos' ? tc.accentBg : `${col}18`) : 'transparent',
              border: `1px solid ${isActive ? col : tc.border}`,
              borderRadius: 8, padding: '6px 14px', cursor: 'pointer',
              fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 12, fontWeight: 600,
              color: isActive ? col : tc.textMuted,
            }}>
              {tp}
            </button>
          )
        })}
      </div>

      {/* ── Tabla de cuentas ───────────────────────────────────── */}
      {TIPOS.filter(tp => filtroTipo === 'Todos' || filtroTipo === tp.key).map(tp => {
        const cuentasTipo = cuentasFiltradas.filter(c => c.tipo === tp.key)
        if (cuentasTipo.length === 0) return null
        return (
          <div key={tp.key} style={cardStyle}>
            {/* Encabezado grupo */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div style={{
                background: `${tp.color}18`, color: tp.color, borderRadius: 6,
                padding: '4px 10px', fontFamily: "'Plus Jakarta Sans', sans-serif",
                fontSize: 13, fontWeight: 700,
              }}>
                {tp.key}
              </div>
              <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 12, color: tc.textMuted }}>
                {tp.prefix}xxx &middot; {cuentasTipo.length} cuenta{cuentasTipo.length !== 1 ? 's' : ''}
              </span>
            </div>

            {/* Filas */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
              {/* Header fila */}
              <div style={{
                display: 'grid', gridTemplateColumns: '80px 1fr 110px 110px 40px',
                padding: '6px 10px', borderBottom: `1px solid ${tc.border}`,
              }}>
                {['Código', 'Nombre', 'Estado', 'Tipo', ''].map((h, i) => (
                  <span key={i} style={{
                    fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 11,
                    color: tc.textMuted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5,
                  }}>
                    {h}
                  </span>
                ))}
              </div>

              {cuentasTipo.map(cuenta => {
                const activa = cuentasActivas.has(cuenta.codigo)
                return (
                  <div key={cuenta.codigo} style={{
                    display: 'grid', gridTemplateColumns: '80px 1fr 110px 110px 40px',
                    padding: '10px 10px', alignItems: 'center',
                    borderBottom: `1px solid ${tc.borderFaint}`,
                    background: activa ? `${tp.color}06` : 'transparent',
                  }}>
                    {/* Código */}
                    <span style={{
                      fontFamily: "'JetBrains Mono', monospace", fontSize: 13,
                      fontWeight: 600, color: tp.color,
                    }}>
                      {cuenta.codigo}
                    </span>
                    {/* Nombre */}
                    <span style={{
                      fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 13,
                      color: tc.textPrimary,
                    }}>
                      {cuenta.nombre}
                    </span>
                    {/* Estado */}
                    <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      {activa
                        ? <><CheckCircle2 size={13} color="#10b981" /><span style={{ fontSize: 11, color: '#10b981', fontFamily: "'Plus Jakarta Sans', sans-serif" }}>Activa</span></>
                        : <><Circle size={13} color={tc.textMuted} /><span style={{ fontSize: 11, color: tc.textMuted, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>Inactiva</span></>
                      }
                    </span>
                    {/* Badge estándar / personalizada */}
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: 4,
                      background: cuenta.esEstandar ? `${tc.accentBg}` : 'rgba(139,92,246,0.12)',
                      color: cuenta.esEstandar ? tc.accentText : '#8b5cf6',
                      borderRadius: 6, padding: '3px 8px',
                      fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 11, fontWeight: 600,
                      width: 'fit-content',
                    }}>
                      {cuenta.esEstandar ? 'Estándar' : 'Personalizada'}
                    </span>
                    {/* Eliminar (solo custom) */}
                    <div style={{ display: 'flex', justifyContent: 'center' }}>
                      {!cuenta.esEstandar && (
                        <button
                          onClick={() => eliminarCuenta(cuenta.codigo)}
                          style={{
                            background: 'transparent', border: 'none', cursor: 'pointer',
                            color: tc.textMuted, padding: 4, borderRadius: 6,
                            display: 'flex', alignItems: 'center',
                          }}
                          title="Eliminar cuenta personalizada"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
