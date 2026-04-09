// ══════════════════════════════════════════════════════════════════════
// CIERRE CHECKLIST — Checklist pre-bloqueo F29
// Verifica condiciones minimas antes de permitir bloquear un mes.
// ══════════════════════════════════════════════════════════════════════
import { useMemo, useState } from 'react'
import { CheckCircle2, AlertTriangle, XCircle, Lock, Info } from 'lucide-react'
import { formatCLP } from '../constants.js'

const checkItems = (data, mes, year) => {
  const ventas_reg = data.ventas_reg || []
  const importaciones = data.importaciones || []
  const honorarios = data.honorarios || []
  const gastos_operativos = data.gastos_operativos || []
  const productos = data.productos || []
  const ventasMes = data.ventas || []
  const mesDatos = ventasMes.find(v => v.mes === mes)

  // Ventas del mes completadas
  const ventasDelMes = ventas_reg.filter(v => {
    const m = new Date(v.fecha + 'T12:00:00').getMonth() + 1
    return m === mes
  })
  const ventasPendientes = ventasDelMes.filter(v => v.estado === 'pendiente')

  // Importaciones recibidas sin DIN
  const impsRecibidas = importaciones.filter(i => {
    const m = new Date(i.fecha + 'T12:00:00').getMonth() + 1
    return m === mes && i.estado === 'recibido'
  })
  const impsSinDIN = impsRecibidas.filter(i => !i.sinDIN && !i.numeroDIN && !i.dinNumber)

  // Stock negativo
  const stockNeg = productos.filter(p => (p.stock || 0) < 0)

  // Honorarios del mes con retencion
  const honMes = honorarios.filter(h => {
    const m = new Date(h.fecha + 'T12:00:00').getMonth() + 1
    return m === mes
  })
  const honSinRet = honMes.filter(h => !h.retencion || h.retencion <= 0)

  // Ingresos del mes
  const ingMes = mesDatos?.ingresos || 0

  return [
    {
      id: 'ventas_ok',
      label: 'Ventas del mes registradas',
      detail: ventasPendientes.length > 0
        ? `${ventasPendientes.length} venta(s) aún pendientes`
        : `${ventasDelMes.length} venta(s) completadas`,
      pass: ventasPendientes.length === 0,
      critical: false,
    },
    {
      id: 'importaciones_din',
      label: 'Importaciones con DIN asignado',
      detail: impsSinDIN.length > 0
        ? `${impsSinDIN.length} importación(es) recibida(s) sin DIN`
        : `${impsRecibidas.length} importación(es) con DIN`,
      pass: impsSinDIN.length === 0,
      critical: false,
    },
    {
      id: 'stock_ok',
      label: 'Sin stock negativo',
      detail: stockNeg.length > 0
        ? `${stockNeg.length} producto(s): ${stockNeg.map(p => p.sku || p.nombre).join(', ')}`
        : `${productos.length} productos con stock válido`,
      pass: stockNeg.length === 0,
      critical: true,
    },
    {
      id: 'honorarios_ret',
      label: 'Honorarios con retención',
      detail: honSinRet.length > 0
        ? `${honSinRet.length} honorario(s) sin retención calculada`
        : honMes.length > 0 ? `${honMes.length} honorario(s) con retención` : 'Sin honorarios este mes',
      pass: honSinRet.length === 0,
      critical: false,
    },
    {
      id: 'ingresos_ok',
      label: 'Ingresos del mes registrados',
      detail: ingMes > 0
        ? `Ingresos netos: ${formatCLP(ingMes)}`
        : 'Sin ingresos registrados este mes',
      pass: true, // Informativo, no bloquea
      critical: false,
    },
  ]
}

export default function CierreChecklist({ data, mes, year, onConfirm, onCancel, t }) {
  const tc = t
  const [overrideConfirm, setOverrideConfirm] = useState(false)
  const items = useMemo(() => checkItems(data, mes, year), [data, mes, year])

  const allPassed = items.every(i => i.pass)
  const hasCritical = items.some(i => !i.pass && i.critical)
  const canProceed = allPassed || (overrideConfirm && !hasCritical)

  return (
    <div style={{
      background: tc.bgPanel, borderRadius: 12, padding: 20,
      border: `1px solid ${tc.border}`, maxWidth: 480,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <Lock size={18} style={{ color: tc.accentText }} />
        <span style={{ fontSize: 14, fontWeight: 700, color: tc.textPrimary }}>
          Checklist de cierre — Mes {mes}/{year}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
        {items.map(item => (
          <div key={item.id} style={{
            display: 'flex', alignItems: 'flex-start', gap: 8, padding: '8px 10px',
            borderRadius: 8, background: item.pass
              ? 'rgba(16,185,129,0.08)'
              : item.critical ? 'rgba(239,68,68,0.08)' : 'rgba(245,158,11,0.08)',
          }}>
            {item.pass
              ? <CheckCircle2 size={16} style={{ color: '#10b981', flexShrink: 0, marginTop: 1 }} />
              : item.critical
                ? <XCircle size={16} style={{ color: '#ef4444', flexShrink: 0, marginTop: 1 }} />
                : <AlertTriangle size={16} style={{ color: '#f59e0b', flexShrink: 0, marginTop: 1 }} />
            }
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: tc.textPrimary }}>{item.label}</div>
              <div style={{ fontSize: 10.5, color: tc.textMuted, marginTop: 2 }}>{item.detail}</div>
            </div>
          </div>
        ))}
      </div>

      {!allPassed && !hasCritical && (
        <label style={{
          display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px',
          borderRadius: 8, background: 'rgba(245,158,11,0.06)', marginBottom: 12,
          cursor: 'pointer', fontSize: 11.5, color: tc.textMuted,
        }}>
          <input type="checkbox" checked={overrideConfirm}
            onChange={e => setOverrideConfirm(e.target.checked)} />
          Entiendo las advertencias y deseo bloquear de todas formas
        </label>
      )}

      {hasCritical && (
        <div style={{
          padding: '8px 10px', borderRadius: 8, background: 'rgba(239,68,68,0.06)',
          marginBottom: 12, fontSize: 11, color: '#ef4444', display: 'flex', alignItems: 'center', gap: 6,
        }}>
          <Info size={14} />
          Hay errores críticos que deben corregirse antes de bloquear.
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button onClick={onCancel} style={{
          padding: '8px 16px', borderRadius: 8, border: `1px solid ${tc.border}`,
          background: 'transparent', color: tc.textSecond, fontSize: 12, cursor: 'pointer',
        }}>Cancelar</button>
        <button onClick={onConfirm} disabled={!canProceed} style={{
          padding: '8px 16px', borderRadius: 8, border: 'none',
          background: canProceed ? tc.accentText : tc.borderFaint,
          color: canProceed ? '#fff' : tc.textFaint, fontSize: 12, fontWeight: 600,
          cursor: canProceed ? 'pointer' : 'not-allowed',
        }}>
          <Lock size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
          Bloquear mes
        </button>
      </div>
    </div>
  )
}
