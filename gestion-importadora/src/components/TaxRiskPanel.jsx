// ══════════════════════════════════════════════════════════════════════
// TAX RISK PANEL — Panel visual de riesgos tributarios
// Muestra score, riesgos detectados y recomendaciones
// Embebido en Dashboard.jsx
// ══════════════════════════════════════════════════════════════════════

import { useMemo } from 'react'
import { AlertCircle, CheckCircle2, Shield, ChevronRight } from 'lucide-react'
import { DARK } from '../theme.js'
import { assessRisks, getRiskLabel, getRiskColor, RISK_LEVEL } from '../utils/riskCalculations.js'

const LEVEL_ICONS = {
  [RISK_LEVEL.LOW]:      CheckCircle2,
  [RISK_LEVEL.MEDIUM]:   AlertCircle,
  [RISK_LEVEL.HIGH]:     AlertCircle,
  [RISK_LEVEL.CRITICAL]: Shield,
}

const LEVEL_LABELS = {
  [RISK_LEVEL.LOW]:      'Bajo',
  [RISK_LEVEL.MEDIUM]:   'Medio',
  [RISK_LEVEL.HIGH]:     'Alto',
  [RISK_LEVEL.CRITICAL]: 'Critico',
}

export default function TaxRiskPanel({ data, currentYear, utmRate, t, isDark }) {
  const tc = t || DARK

  const { risks, score } = useMemo(
    () => assessRisks(data, currentYear, utmRate),
    [data, currentYear, utmRate]
  )

  const riskLabel = getRiskLabel(score)

  // Score ring (SVG arc)
  const radius = 36
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference * (1 - score / 100)

  return (
    <div style={{
      background: tc.bgCard, border: `1px solid ${tc.border}`,
      borderRadius: 14, padding: '18px 20px', height: '100%',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Shield size={15} color={riskLabel.color} />
          <span style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary }}>
            Riesgo Tributario
          </span>
        </div>
        <span style={{
          fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4,
          background: `${riskLabel.color}18`, color: riskLabel.color,
        }}>
          {riskLabel.label}
        </span>
      </div>

      {/* Score ring + summary */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 16 }}>
        <div style={{ position: 'relative', width: 84, height: 84, flexShrink: 0 }}>
          <svg width="84" height="84" viewBox="0 0 84 84">
            <circle cx="42" cy="42" r={radius}
              fill="none" stroke={isDark ? '#0d1c30' : '#e2e8f0'} strokeWidth="6" />
            <circle cx="42" cy="42" r={radius}
              fill="none" stroke={riskLabel.color} strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              transform="rotate(-90 42 42)"
              style={{ transition: 'stroke-dashoffset 0.6s ease' }}
            />
          </svg>
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center',
          }}>
            <div style={{ fontSize: 20, fontWeight: 800, fontFamily: "'JetBrains Mono',monospace", color: riskLabel.color }}>
              {score}
            </div>
            <div style={{ fontSize: 9, color: tc.textGhost, marginTop: -2 }}>/ 100</div>
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          {risks.length === 0 ? (
            <div style={{ fontSize: 12, color: '#3fb985', fontWeight: 600 }}>
              <CheckCircle2 size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Sin riesgos detectados
            </div>
          ) : (
            <div style={{ fontSize: 12, color: tc.textFaint }}>
              <span style={{ fontWeight: 700, color: tc.textSecond }}>{risks.length}</span> riesgo{risks.length !== 1 ? 's' : ''} detectado{risks.length !== 1 ? 's' : ''}
              {risks.some(r => r.level === RISK_LEVEL.CRITICAL) && (
                <span style={{ color: '#fb7185', fontWeight: 700 }}> — {risks.filter(r => r.level === RISK_LEVEL.CRITICAL).length} critico(s)</span>
              )}
            </div>
          )}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            {[RISK_LEVEL.CRITICAL, RISK_LEVEL.HIGH, RISK_LEVEL.MEDIUM, RISK_LEVEL.LOW].map(level => {
              const count = risks.filter(r => r.level === level).length
              if (count === 0) return null
              const c = getRiskColor(level)
              return (
                <span key={level} style={{
                  fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 4,
                  background: c.bg, border: `1px solid ${c.border}`, color: c.text,
                }}>
                  {count} {LEVEL_LABELS[level]}
                </span>
              )
            })}
          </div>
        </div>
      </div>

      {/* Risk items */}
      {risks.length > 0 && (
        <div style={{ maxHeight: 200, overflowY: 'auto' }}>
          {risks.map((risk, i) => {
            const c = getRiskColor(risk.level)
            const Ic = LEVEL_ICONS[risk.level] || AlertCircle
            return (
              <div key={risk.id || i} style={{
                padding: '10px 12px', marginBottom: 6,
                background: c.bg, border: `1px solid ${c.border}`, borderRadius: 8,
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                  <Ic size={14} color={c.text} style={{ marginTop: 1, flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: c.text, marginBottom: 3 }}>
                      {risk.title}
                    </div>
                    <div style={{ fontSize: 11, color: tc.textFaint, lineHeight: 1.5, marginBottom: 4 }}>
                      {risk.detail}
                    </div>
                    <div style={{ fontSize: 10.5, color: tc.textMuted, fontStyle: 'italic' }}>
                      <ChevronRight size={10} style={{ verticalAlign: 'middle' }} /> {risk.recommendation}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
