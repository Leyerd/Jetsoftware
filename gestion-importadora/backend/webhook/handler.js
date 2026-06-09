// ══════════════════════════════════════════════════════════════════════
// CLOUDFLARE WORKER — ML Webhook Handler
// Flow: ML order notification → fetch order → emit DTE → get PDF → send to buyer
//
// Deploy: cd backend/webhook && npx wrangler deploy
// Secrets: wrangler secret put ML_CLIENT_ID, ML_CLIENT_SECRET, etc.
// ══════════════════════════════════════════════════════════════════════

import { getOrder, getBuyerInfo, sendMessageWithPDF, refreshToken } from './mlApi.js'
import { buildDTEFromOrder, emitDTE, getDTEPdf } from './dteApi.js'

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)

    // Health check
    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ status: 'ok', ts: new Date().toISOString() }), {
        headers: { 'Content-Type': 'application/json' },
      })
    }

    // ML webhook endpoint
    if (url.pathname === '/webhook/ml' && request.method === 'POST') {
      return handleMLWebhook(request, env, ctx)
    }

    // Manual trigger (for testing)
    if (url.pathname === '/webhook/test' && request.method === 'POST') {
      const body = await request.json()
      return processOrder(body.order_id, env)
    }

    // Webhook status
    if (url.pathname === '/webhook/status') {
      return getStatus(env)
    }

    return new Response('Not Found', { status: 404 })
  },
}

async function handleMLWebhook(request, env, ctx) {
  try {
    const body = await request.json()

    // ML sends notifications for various topics
    // We only care about orders_v2
    if (body.topic !== 'orders_v2') {
      return new Response(JSON.stringify({ ignored: true, topic: body.topic }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    const orderId = body.resource?.match(/\/orders\/(\d+)/)?.[1]
    if (!orderId) {
      return new Response(JSON.stringify({ error: 'No order ID in resource' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    // Process asynchronously — respond to ML immediately
    ctx.waitUntil(processOrder(orderId, env).catch(err => {
      console.error(`Order ${orderId} processing failed:`, err.message)
    }))

    return new Response(JSON.stringify({ accepted: true, orderId }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('Webhook error:', err)
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}

async function processOrder(orderId, env) {
  const accessToken = await getAccessToken(env)

  // 1. Fetch order details
  const order = await getOrder(orderId, accessToken)

  // Only process paid orders
  if (order.status !== 'paid') {
    console.log(`Order ${orderId} status: ${order.status} — skipping`)
    return new Response(JSON.stringify({ skipped: true, reason: 'not paid' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  // Check if already processed (idempotency via KV if available)
  if (env.JET_ML_STATE) {
    const processed = await env.JET_ML_STATE.get(`order:${orderId}`)
    if (processed) {
      return new Response(JSON.stringify({ skipped: true, reason: 'already processed' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
  }

  // 2. Build DTE payload
  const empresa = {
    rut:          env.EMPRESA_RUT,
    razonSocial:  env.EMPRESA_RAZON_SOCIAL,
    giro:         env.EMPRESA_GIRO,
    direccion:    env.EMPRESA_DIRECCION,
    comuna:       env.EMPRESA_COMUNA,
  }
  const dtePayload = buildDTEFromOrder(order, empresa)

  // 3. Emit DTE
  const dteResult = await emitDTE(dtePayload, env)
  const trackId = dteResult.track_id || dteResult.id || String(dteResult.folio)
  console.log(`DTE emitted: folio=${dteResult.folio}, trackId=${trackId}`)

  // 4. Get PDF
  let pdfBlob = null
  try {
    pdfBlob = await getDTEPdf(trackId, env)
  } catch (err) {
    console.error(`PDF fetch failed for ${trackId}:`, err.message)
    // Continue without PDF — DTE is already emitted
  }

  // 5. Send PDF to buyer via ML messages
  if (pdfBlob) {
    try {
      const filename = `DTE-${dteResult.folio || orderId}.pdf`
      await sendMessageWithPDF(
        orderId,
        order.pack_id,
        pdfBlob,
        filename,
        accessToken
      )
      console.log(`PDF sent to buyer for order ${orderId}`)
    } catch (err) {
      console.error(`Message send failed for order ${orderId}:`, err.message)
      // Non-fatal — DTE is emitted, just couldn't send message
    }
  }

  // 6. Mark as processed
  if (env.JET_ML_STATE) {
    await env.JET_ML_STATE.put(`order:${orderId}`, JSON.stringify({
      folio: dteResult.folio,
      trackId,
      processedAt: new Date().toISOString(),
    }), { expirationTtl: 60 * 60 * 24 * 90 }) // 90 days
  }

  const result = {
    success: true,
    orderId,
    folio: dteResult.folio,
    trackId,
    pdfSent: !!pdfBlob,
  }

  return new Response(JSON.stringify(result), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

async function getAccessToken(env) {
  // Try KV-stored token first
  if (env.JET_ML_STATE) {
    const stored = await env.JET_ML_STATE.get('ml_tokens', { type: 'json' })
    if (stored?.access_token && stored.expires_at > Date.now()) {
      return stored.access_token
    }

    // Try refresh
    if (stored?.refresh_token) {
      try {
        const tokens = await refreshToken(
          stored.refresh_token,
          env.ML_CLIENT_ID,
          env.ML_CLIENT_SECRET
        )
        const newStored = {
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
          expires_at: Date.now() + (tokens.expires_in * 1000) - 60000,
        }
        await env.JET_ML_STATE.put('ml_tokens', JSON.stringify(newStored))
        return tokens.access_token
      } catch (err) {
        console.error('Token refresh failed:', err.message)
      }
    }
  }

  // Fallback to env secret
  if (env.ML_ACCESS_TOKEN) return env.ML_ACCESS_TOKEN

  throw new Error('No ML access token available — set ML_ACCESS_TOKEN or store tokens in KV')
}

async function getStatus(env) {
  const config = {
    provider: env.DTE_PROVIDER || 'simpleapi',
    hasApiKey: !!env.DTE_API_KEY,
    hasMLToken: !!env.ML_ACCESS_TOKEN,
    hasKV: !!env.JET_ML_STATE,
    empresa: env.EMPRESA_RAZON_SOCIAL || '(no configurada)',
  }

  let processedCount = 0
  if (env.JET_ML_STATE) {
    // KV doesn't support count, but we can check a few
    const list = await env.JET_ML_STATE.list({ prefix: 'order:', limit: 100 })
    processedCount = list.keys.length
  }

  return new Response(JSON.stringify({
    status: 'running',
    config,
    ordersProcessed: processedCount,
    ts: new Date().toISOString(),
  }), {
    headers: { 'Content-Type': 'application/json' },
  })
}
