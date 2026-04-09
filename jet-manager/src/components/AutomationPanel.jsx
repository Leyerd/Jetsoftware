// ══════════════════════════════════════════════════════════════════════
// AUTOMATION PANEL — Config y monitoreo del webhook ML → DTE
// Se embebe en Configuracion.jsx dentro de la seccion MercadoLibre
// ══════════════════════════════════════════════════════════════════════

import React, { useState, useEffect } from 'react'
import { Zap, CheckCircle2, AlertCircle, RefreshCw, Loader2, Globe, Server, FileText } from 'lucide-react'
import { DARK } from '../theme.js'
import {
  loadWebhookConfig, saveWebhookConfig, isWebhookConfigured,
  getWebhookHealth, getWebhookStatus,
} from '../services/webhookStatus.js'

export default function AutomationPanel({ t, isDark }) {
  const tc = t || DARK
  const [workerUrl, setWorkerUrl] = useState(() => loadWebhookConfig()?.workerUrl || '')
  const [health, setHealth] = useState(null)
  const [status, setStatus] = useState(null)
  const [checking, setChecking] = useState(false)
  const [msg, setMsg] = useState('')

  const saveConfig = () => {
    saveWebhookConfig({ workerUrl: workerUrl.replace(/\/+$/, '') })
    setMsg('Configuracion guardada')
    setTimeout(() => setMsg(''), 2500)
  }

  const checkHealth = async () => {
    setChecking(true)
    try {
      const h = await getWebhookHealth()
      setHealth(h)
      if (h.healthy) {
        const s = await getWebhookStatus()
        setStatus(s)
      }
    } catch (err) {
      setHealth({ healthy: false, message: err.message })
    }
    setChecking(false)
  }

  useEffect(() => {
    if (isWebhookConfigured()) checkHealth()
  }, [])

  const webhookUrl = workerUrl ? `${workerUrl}/webhook/ml` : ''

  return (
    <div style={{ borderTop: `1px solid ${tc.border}`, paddingTop: 16, marginTop: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <Zap size={14} color="#f59e0b" />
        <span style={{ fontSize: 13, fontWeight: 700, color: tc.textPrimary }}>
          Automatizacion ML → DTE
        </span>
        {health && (
          <span style={{
            fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 4,
            background: health.healthy ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
            color: health.healthy ? '#34d399' : '#f87171',
          }}>
            {health.healthy ? 'ACTIVO' : 'INACTIVO'}
          </span>
        )}
      </div>

      <div style={{
        background: isDark ? 'rgba(245,158,11,0.06)' : 'rgba(254,249,195,0.4)',
        border: `1px solid ${isDark ? 'rgba(245,158,11,0.15)' : '#fde68a'}`,
        borderRadius: 9, padding: '10px 14px', fontSize: 11.5,
        color: isDark ? '#fbbf24' : '#92400e', lineHeight: 1.6, marginBottom: 14,
      }}>
        <strong>Flujo automatico:</strong> ML notifica orden pagada → Worker obtiene datos →
        Emite boleta/factura al SII → Descarga PDF → Adjunta al chat del comprador.
        <br /><strong>Requisito:</strong> Despliega el Worker con <code>cd backend/webhook && npx wrangler deploy</code>
      </div>

      {/* Worker URL */}
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>
          URL del Worker
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input value={workerUrl} onChange={e => setWorkerUrl(e.target.value)}
            placeholder="https://jet-manager-ml-webhook.tu-cuenta.workers.dev"
            style={{
              flex: 1, padding: '9px 12px', borderRadius: 8,
              border: `1px solid ${tc.borderInput}`, background: tc.bgInput,
              color: tc.textPrimary, fontSize: 12, fontFamily: "'JetBrains Mono',monospace",
              outline: 'none',
            }}
          />
          <button onClick={saveConfig} style={{
            display: 'flex', alignItems: 'center', gap: 5, padding: '9px 14px', borderRadius: 8,
            background: 'linear-gradient(135deg,#1d4ed8,#0891b2)', border: 'none',
            color: 'white', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
          }}>
            Guardar
          </button>
          <button onClick={checkHealth} disabled={checking} style={{
            display: 'flex', alignItems: 'center', gap: 5, padding: '9px 14px', borderRadius: 8,
            background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)',
            color: '#34d399', fontSize: 12, fontWeight: 700, cursor: checking ? 'wait' : 'pointer', whiteSpace: 'nowrap',
          }}>
            {checking ? <Loader2 size={12} /> : <RefreshCw size={12} />} Verificar
          </button>
        </div>
        {msg && <div style={{ fontSize: 11.5, color: '#34d399', marginTop: 4 }}>{msg}</div>}
      </div>

      {/* Webhook URL for ML config */}
      {webhookUrl && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: tc.textFaint, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 }}>
            URL Webhook para MercadoLibre
          </div>
          <div style={{
            padding: '8px 12px', borderRadius: 8,
            background: isDark ? '#060c1a' : '#f1f5f9',
            border: `1px solid ${tc.border}`,
            fontSize: 12, fontFamily: "'JetBrains Mono',monospace", color: tc.accentText,
            wordBreak: 'break-all',
          }}>
            {webhookUrl}
          </div>
          <div style={{ fontSize: 10.5, color: tc.textGhost, marginTop: 3 }}>
            Configura esta URL en developers.mercadolibre.cl → Webhooks → Topic: orders_v2
          </div>
        </div>
      )}

      {/* Status details */}
      {status && (
        <div style={{
          background: isDark ? '#060c1a' : '#f8fafc',
          border: `1px solid ${tc.border}`, borderRadius: 10, padding: '12px 16px', marginTop: 8,
        }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 16px', fontSize: 11.5 }}>
            {[
              ['Proveedor DTE',   status.config?.provider || '—'],
              ['API Key',         status.config?.hasApiKey ? 'Configurada' : 'Falta'],
              ['Token ML',        status.config?.hasMLToken ? 'Configurado' : 'Falta'],
              ['Empresa',         status.config?.empresa || '—'],
              ['Ordenes procesadas', status.ordersProcessed ?? '—'],
              ['KV habilitado',   status.config?.hasKV ? 'Si' : 'No'],
            ].map(([k, v]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: `1px solid ${tc.borderFaint}` }}>
                <span style={{ color: tc.textFaint }}>{k}</span>
                <span style={{ fontWeight: 600, color: tc.textSecond }}>{v}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
