// ══════════════════════════════════════════════════════════════════════
// IMPORT PREVIEW — Diff visual antes de sobreescribir datos
// Muestra comparacion lado a lado: datos actuales vs archivo importado
// Incluye warnings de validacion y auto-backup antes de confirmar
// ══════════════════════════════════════════════════════════════════════

import React, { useState } from 'react'
import { AlertCircle, CheckCircle2, ArrowRight, Shield, ChevronDown, ChevronUp, X } from 'lucide-react'
import { DARK } from '../theme.js'

const DELTA_COLORS = {
  added:   { bg: 'rgba(16,185,129,0.08)', border: 'rgba(16,185,129,0.25)', text: '#34d399' },
  removed: { bg: 'rgba(239,68,68,0.08)',  border: 'rgba(239,68,68,0.25)',  text: '#f87171' },
  changed: { bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.25)', text: '#fbbf24' },
  same:    { bg: 'transparent',           border: 'transparent',           text: null },
}

function DeltaBadge({ delta, tc }) {
  if (delta === 0) return <span style={{ fontSize: 11, color: tc.textGhost }}>sin cambios</span>
  const positive = delta > 0
  return (
    <span style={{
      fontSize: 11, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace",
      color: positive ? '#34d399' : '#f87171',
    }}>
      {positive ? '+' : ''}{delta}
    </span>
  )
}

function YearCard({ yearDiff, tc, isDark }) {
  const [expanded, setExpanded] = useState(false)
  const { year, inCurrent, inImport, currentRegime, importRegime, diffs } = yearDiff

  const isNewYear = !inCurrent && inImport
  const isRemovedYear = inCurrent && !inImport
  const hasChanges = diffs.some(d => d.delta !== 0) || (currentRegime !== importRegime && importRegime)

  const cardStyle = isNewYear ? DELTA_COLORS.added
    : isRemovedYear ? DELTA_COLORS.removed
    : hasChanges ? DELTA_COLORS.changed
    : DELTA_COLORS.same

  return (
    <div style={{
      background: cardStyle.bg || (isDark ? '#060c1a' : '#f8fafc'),
      border: `1px solid ${cardStyle.border || tc.border}`,
      borderRadius: 10, overflow: 'hidden', marginBottom: 8,
    }}>
      <button onClick={() => setExpanded(!expanded)} style={{
        width: '100%', padding: '10px 14px', display: 'flex', alignItems: 'center',
        justifyContent: 'space-between', background: 'transparent', border: 'none', cursor: 'pointer',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 16, fontWeight: 800, color: cardStyle.text || tc.textPrimary }}>
            {year}
          </span>
          {isNewYear && <span style={{ fontSize: 10, fontWeight: 700, color: '#34d399', background: 'rgba(16,185,129,0.12)', padding: '2px 8px', borderRadius: 4 }}>NUEVO</span>}
          {isRemovedYear && <span style={{ fontSize: 10, fontWeight: 700, color: '#f87171', background: 'rgba(239,68,68,0.12)', padding: '2px 8px', borderRadius: 4 }}>NO INCLUIDO</span>}
          {!isNewYear && !isRemovedYear && !hasChanges && <span style={{ fontSize: 10, color: tc.textGhost }}>sin cambios</span>}
        </div>
        {expanded ? <ChevronUp size={14} color={tc.textFaint} /> : <ChevronDown size={14} color={tc.textFaint} />}
      </button>

      {expanded && (
        <div style={{ padding: '0 14px 12px' }}>
          {/* Regime change */}
          {importRegime && currentRegime !== importRegime && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontSize: 12 }}>
              <span style={{ color: tc.textFaint }}>Regimen:</span>
              <span style={{ color: '#f87171', fontWeight: 600 }}>{currentRegime || '(vacío)'}</span>
              <ArrowRight size={12} color={tc.textGhost} />
              <span style={{ color: '#34d399', fontWeight: 600 }}>{importRegime}</span>
            </div>
          )}

          {/* Entity diffs table */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 70px 70px 60px', gap: '2px 8px', fontSize: 11.5 }}>
            <div style={{ fontWeight: 700, color: tc.textGhost, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.6, paddingBottom: 4 }}>Entidad</div>
            <div style={{ fontWeight: 700, color: tc.textGhost, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.6, textAlign: 'right', paddingBottom: 4 }}>Actual</div>
            <div style={{ fontWeight: 700, color: tc.textGhost, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.6, textAlign: 'right', paddingBottom: 4 }}>Importar</div>
            <div style={{ fontWeight: 700, color: tc.textGhost, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.6, textAlign: 'right', paddingBottom: 4 }}>Delta</div>

            {diffs.map(d => (
              <React.Fragment key={d.key}>
                <div style={{ color: tc.textFaint, padding: '3px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>{d.label}</div>
                <div style={{ color: tc.textMuted, fontFamily: "'JetBrains Mono',monospace", textAlign: 'right', padding: '3px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>
                  {d.currentCount}
                </div>
                <div style={{ color: tc.textSecond, fontFamily: "'JetBrains Mono',monospace", fontWeight: 600, textAlign: 'right', padding: '3px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>
                  {d.importCount}
                </div>
                <div style={{ textAlign: 'right', padding: '3px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>
                  <DeltaBadge delta={d.delta} tc={tc} />
                </div>
              </React.Fragment>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default function ImportPreview({ diff, validation, summary, exportDate, onConfirm, onCancel, onAutoBackup, t, isDark }) {
  const tc = t || DARK
  const [autoBackupDone, setAutoBackupDone] = useState(false)
  const [autoBackupLoading, setAutoBackupLoading] = useState(false)
  const [showWarnings, setShowWarnings] = useState(false)

  const warnings = validation?.warnings || []
  const hasWarnings = warnings.length > 0

  const totalChanges = diff.reduce((acc, yd) => {
    const yearChanges = yd.diffs.reduce((s, d) => s + Math.abs(d.delta), 0)
    if (!yd.inCurrent && yd.inImport) return acc + 1
    return acc + (yearChanges > 0 ? 1 : 0)
  }, 0)

  const handleAutoBackup = async () => {
    if (!onAutoBackup) return
    setAutoBackupLoading(true)
    try {
      await onAutoBackup()
      setAutoBackupDone(true)
    } catch { /* ignore */ }
    setAutoBackupLoading(false)
  }

  return (
    <div onClick={onCancel} style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 300, backdropFilter: 'blur(6px)',
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        background: tc.bgPanel, border: `1px solid ${tc.border}`, borderRadius: 18,
        width: 540, maxHeight: '85vh', display: 'flex', flexDirection: 'column',
        boxShadow: '0 40px 80px rgba(0,0,0,0.6)',
      }}>
        {/* Header */}
        <div style={{ padding: '20px 24px 0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, color: tc.textPrimary }}>Confirmar importacion</div>
              <div style={{ fontSize: 11.5, color: tc.textFaint, marginTop: 2 }}>
                Archivo del {exportDate ? new Date(exportDate).toLocaleDateString('es-CL') : 'fecha desconocida'}
                {' '}&mdash; {summary.years.length} año{summary.years.length !== 1 ? 's' : ''}, {totalChanges} con cambios
              </div>
            </div>
            <button onClick={onCancel} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}>
              <X size={18} color={tc.textFaint} />
            </button>
          </div>

          {/* Warnings banner */}
          {hasWarnings && (
            <div style={{ marginTop: 12 }}>
              <button onClick={() => setShowWarnings(!showWarnings)} style={{
                width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px',
                background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.2)',
                borderRadius: 8, cursor: 'pointer', textAlign: 'left',
              }}>
                <AlertCircle size={14} color="#fbbf24" />
                <span style={{ flex: 1, fontSize: 12, color: isDark ? '#fbbf24' : '#92400e', fontWeight: 600 }}>
                  {warnings.length} advertencia{warnings.length !== 1 ? 's' : ''} de validacion
                </span>
                {showWarnings ? <ChevronUp size={13} color="#fbbf24" /> : <ChevronDown size={13} color="#fbbf24" />}
              </button>
              {showWarnings && (
                <div style={{ maxHeight: 120, overflowY: 'auto', padding: '8px 12px', fontSize: 11, color: isDark ? '#fbbf24' : '#92400e', lineHeight: 1.6 }}>
                  {warnings.slice(0, 20).map((w, i) => <div key={i}>- {w}</div>)}
                  {warnings.length > 20 && <div style={{ fontWeight: 600 }}>...y {warnings.length - 20} mas</div>}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Year-by-year diff */}
        <div style={{ padding: '14px 24px', overflowY: 'auto', flex: 1 }}>
          {diff.map(yd => (
            <YearCard key={yd.year} yearDiff={yd} tc={tc} isDark={isDark} />
          ))}
        </div>

        {/* Footer actions */}
        <div style={{ padding: '14px 24px 20px', borderTop: `1px solid ${tc.border}` }}>
          {/* Auto-backup before import */}
          {onAutoBackup && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <Shield size={14} color={autoBackupDone ? '#34d399' : tc.textFaint} />
              {autoBackupDone ? (
                <span style={{ fontSize: 12, color: '#34d399', fontWeight: 600 }}>Respaldo de seguridad creado</span>
              ) : (
                <button onClick={handleAutoBackup} disabled={autoBackupLoading} style={{
                  background: 'none', border: 'none', cursor: autoBackupLoading ? 'wait' : 'pointer',
                  fontSize: 12, color: tc.accentText, fontWeight: 600, padding: 0, textDecoration: 'underline',
                }}>
                  {autoBackupLoading ? 'Creando respaldo...' : 'Crear respaldo de seguridad antes de importar'}
                </button>
              )}
            </div>
          )}

          <div style={{
            background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.2)',
            borderRadius: 8, padding: '8px 12px', fontSize: 11.5, color: isDark ? '#fbbf24' : '#92400e', lineHeight: 1.5, marginBottom: 14,
          }}>
            <strong>Atencion:</strong> Esto reemplazara todos los datos de los anos incluidos en el archivo.
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={onCancel} style={{
              flex: 1, padding: '10px', borderRadius: 8, background: 'transparent',
              border: `1px solid ${tc.border}`, color: tc.textMuted, fontSize: 13, cursor: 'pointer',
            }}>
              Cancelar
            </button>
            <button onClick={onConfirm} style={{
              flex: 1, padding: '10px', borderRadius: 8,
              background: 'linear-gradient(135deg,#1d4ed8,#0891b2)',
              border: 'none', color: 'white', fontSize: 13, fontWeight: 700, cursor: 'pointer',
            }}>
              Confirmar importacion
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
