import { Clock, ChevronRight, BarChart3 } from 'lucide-react'
import { NAV, MOD_INFO } from './constants.js'
import { DARK } from './theme.js'
import * as Icons from 'lucide-react'

export default function ModulePlaceholder({ modId, t, isDark }) {
  const tc = t || DARK
  const info = MOD_INFO[modId] || {}
  const navItem = NAV.find(n => n.id === modId)
  const Icon = navItem?.icon ? (Icons[navItem.icon] || BarChart3) : BarChart3

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 'calc(100vh - 140px)', textAlign: 'center', padding: 40 }}>
      <div style={{ width: 88, height: 88, borderRadius: 22, background: 'rgba(224,123,57,0.07)', border: '1px solid rgba(224,123,57,0.16)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24, boxShadow: '0 0 50px rgba(224,123,57,0.07)' }}>
        <Icon size={38} color="#e07b39" />
      </div>
      <h2 style={{ fontSize: 25, fontWeight: 800, color: tc.textPrimary, marginBottom: 10, letterSpacing: -0.5 }}>{info.label}</h2>
      <p style={{ fontSize: 13.5, color: tc.textMuted, maxWidth: 420, lineHeight: 1.75, marginBottom: 20 }}>{info.desc}</p>
      {info.phase && (
        <div style={{ background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.18)', borderRadius: 8, padding: '6px 16px', marginBottom: 28, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <Clock size={12} color="#c9a14a" />
          <span style={{ fontSize: 12, color: '#d9b45e', fontWeight: 600, letterSpacing: 0.3 }}>Fase {info.phase} del plan de desarrollo</span>
        </div>
      )}
      <div style={{ background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14, padding: '22px 30px', textAlign: 'left', maxWidth: 400, width: '100%' }}>
        <div style={{ fontSize: 9.5, fontWeight: 700, color: tc.textGhost, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 14 }}>Funcionalidades planificadas</div>
        {(info.features || []).map((f, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 11, marginBottom: 10 }}>
            <div style={{ width: 22, height: 22, borderRadius: 6, background: 'rgba(224,123,57,0.09)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <ChevronRight size={11} color="#e07b39" />
            </div>
            <span style={{ fontSize: 12.5, color: tc.textMuted }}>{f}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
