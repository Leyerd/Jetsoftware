// ══════════════════════════════════════════════════════════════════════
// ML API — Funciones para interactuar con la API de MercadoLibre
// Usado por el Cloudflare Worker para obtener ordenes y enviar PDFs
// ══════════════════════════════════════════════════════════════════════

const ML_API = 'https://api.mercadolibre.com'

export async function getOrder(orderId, accessToken) {
  const res = await fetch(`${ML_API}/orders/${orderId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!res.ok) throw new Error(`ML getOrder ${orderId}: ${res.status}`)
  return res.json()
}

export async function getItemInfo(itemId, accessToken) {
  const res = await fetch(`${ML_API}/items/${itemId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!res.ok) throw new Error(`ML getItem ${itemId}: ${res.status}`)
  return res.json()
}

export async function getBuyerInfo(buyerId, accessToken) {
  const res = await fetch(`${ML_API}/users/${buyerId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!res.ok) return null // buyer info is optional
  return res.json()
}

// Enviar mensaje con PDF adjunto al chat de la orden
export async function sendMessageWithPDF(orderId, packId, pdfBlob, filename, accessToken) {
  // ML Messages API v2 — send attachment to order chat
  const resourceId = packId || orderId

  // Step 1: Upload attachment
  const formData = new FormData()
  formData.append('file', pdfBlob, filename)

  const uploadRes = await fetch(
    `${ML_API}/messages/attachments?tag=post_sale`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: formData,
    }
  )
  if (!uploadRes.ok) {
    const err = await uploadRes.text().catch(() => '')
    throw new Error(`ML upload attachment: ${uploadRes.status} — ${err}`)
  }
  const attachment = await uploadRes.json()

  // Step 2: Send message with attachment reference
  const msgRes = await fetch(
    `${ML_API}/messages/packs/${resourceId}/sellers`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: { user_id: 'me' },
        to: { resource: 'orders', resource_id: orderId },
        text: `Adjunto su documento tributario electrónico (DTE). Gracias por su compra.`,
        attachments: [{ id: attachment.id, filename }],
      }),
    }
  )
  if (!msgRes.ok) {
    const err = await msgRes.text().catch(() => '')
    throw new Error(`ML send message: ${msgRes.status} — ${err}`)
  }

  return { success: true, messageId: (await msgRes.json()).id }
}

// Refresh ML access token
export async function refreshToken(refreshToken, clientId, clientSecret) {
  const res = await fetch('https://api.mercadolibre.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
    }),
  })
  if (!res.ok) throw new Error(`Token refresh failed: ${res.status}`)
  return res.json()
}
