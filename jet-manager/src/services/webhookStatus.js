// ══════════════════════════════════════════════════════════════════════
// WEBHOOK STATUS — Monitoreo del Cloudflare Worker desde el cliente
// Lee la URL del worker desde config y consulta /webhook/status
// ══════════════════════════════════════════════════════════════════════

import { storage } from '../storage.js'

const CONFIG_KEY = 'jet_webhook_config'

export const loadWebhookConfig = () => {
  try {
    const raw = storage.get(CONFIG_KEY)
    return raw?.value ? JSON.parse(raw.value) : null
  } catch {
    return null
  }
}

export const saveWebhookConfig = (config) => {
  storage.set(CONFIG_KEY, JSON.stringify(config))
}

export const isWebhookConfigured = () => {
  const cfg = loadWebhookConfig()
  return !!(cfg?.workerUrl)
}

export const getWebhookStatus = async () => {
  const cfg = loadWebhookConfig()
  if (!cfg?.workerUrl) throw new Error('Worker URL no configurada')

  const res = await fetch(`${cfg.workerUrl}/webhook/status`)
  if (!res.ok) throw new Error(`Status check failed: ${res.status}`)
  return res.json()
}

export const getWebhookHealth = async () => {
  const cfg = loadWebhookConfig()
  if (!cfg?.workerUrl) return { healthy: false, message: 'Worker URL no configurada' }

  try {
    const res = await fetch(`${cfg.workerUrl}/health`, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) return { healthy: false, message: `HTTP ${res.status}` }
    const data = await res.json()
    return { healthy: true, message: 'Worker activo', ts: data.ts }
  } catch (err) {
    return { healthy: false, message: err.message }
  }
}

// Trigger manual processing of an order (for testing)
export const triggerManualProcess = async (orderId) => {
  const cfg = loadWebhookConfig()
  if (!cfg?.workerUrl) throw new Error('Worker URL no configurada')

  const res = await fetch(`${cfg.workerUrl}/webhook/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ order_id: orderId }),
  })
  if (!res.ok) throw new Error(`Manual trigger failed: ${res.status}`)
  return res.json()
}
