// ══════════════════════════════════════════════════════════════════════
// INTEGRACIÓN API MERCADOLIBRE — Gestión Importadora
// OAuth 2.0 + Orders + Items + Comisiones reales
// Documentación: https://developers.mercadolibre.cl/es_ar/api-docs
// ══════════════════════════════════════════════════════════════════════

import { storage } from '../storage.js'

const ML_AUTH_URL = 'https://auth.mercadolibre.cl/authorization'
const ML_TOKEN_URL = 'https://api.mercadolibre.com/oauth/token'
const ML_API = 'https://api.mercadolibre.com'

const TOKEN_KEY = 'jet_ml_tokens'
const CONFIG_KEY = 'jet_ml_config'

// ─── Configuración ML ─────────────────────────────────────────────
export function getMLConfig() {
  try {
    const raw = storage.get(CONFIG_KEY)
    return raw?.value ? JSON.parse(raw.value) : null
  } catch { return null }
}

export function saveMLConfig(config) {
  storage.set(CONFIG_KEY, JSON.stringify(config))
}

// ─── Tokens ───────────────────────────────────────────────────────
function getTokens() {
  try {
    const raw = storage.get(TOKEN_KEY)
    return raw?.value ? JSON.parse(raw.value) : null
  } catch { return null }
}

function saveTokens(tokens) {
  storage.set(TOKEN_KEY, JSON.stringify({
    ...tokens,
    saved_at: Date.now(),
  }))
}

export function clearTokens() {
  storage.delete(TOKEN_KEY)
}

export function isMLConnected() {
  const tokens = getTokens()
  return !!tokens?.access_token
}

// ─── OAuth 2.0 — Paso 1: Obtener URL de autorización ─────────────
export function getAuthorizationURL(clientId, redirectUri) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
  })
  return `${ML_AUTH_URL}?${params.toString()}`
}

// ─── OAuth 2.0 — Paso 2: Intercambiar code por tokens ────────────
export async function exchangeCodeForToken(code, clientId, clientSecret, redirectUri) {
  const res = await fetch(ML_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
    }),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message || `Token exchange failed: ${res.status}`)
  }

  const data = await res.json()
  saveTokens({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_in: data.expires_in,
    user_id: data.user_id,
  })
  return data
}

// ─── Refresh token ────────────────────────────────────────────────
async function refreshAccessToken() {
  const tokens = getTokens()
  if (!tokens?.refresh_token) throw new Error('No refresh token available')

  const config = getMLConfig()
  if (!config?.clientId || !config?.clientSecret) throw new Error('ML config missing')

  const res = await fetch(ML_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: tokens.refresh_token,
    }),
  })

  if (!res.ok) throw new Error(`Refresh failed: ${res.status}`)

  const data = await res.json()
  saveTokens({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_in: data.expires_in,
    user_id: tokens.user_id,
  })
  return data.access_token
}

// ─── API call con auto-refresh ────────────────────────────────────
async function mlFetch(path, options = {}) {
  let tokens = getTokens()
  if (!tokens?.access_token) throw new Error('No autenticado con MercadoLibre')

  // Check if token might be expired (saved_at + expires_in)
  const elapsed = (Date.now() - (tokens.saved_at || 0)) / 1000
  if (tokens.expires_in && elapsed > tokens.expires_in - 300) {
    // Token about to expire, refresh
    try {
      tokens.access_token = await refreshAccessToken()
    } catch {
      throw new Error('Sesión expirada. Reconecta con MercadoLibre.')
    }
  }

  const url = path.startsWith('http') ? path : `${ML_API}${path}`
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${tokens.access_token}`,
      ...options.headers,
    },
  })

  if (res.status === 401) {
    // Try refresh once
    try {
      tokens.access_token = await refreshAccessToken()
      const retry = await fetch(url, {
        ...options,
        headers: { Authorization: `Bearer ${tokens.access_token}`, ...options.headers },
      })
      if (!retry.ok) throw new Error(`ML API error: ${retry.status}`)
      return retry.json()
    } catch {
      throw new Error('Sesión expirada. Reconecta con MercadoLibre.')
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message || `ML API error: ${res.status}`)
  }

  return res.json()
}

// ─── Obtener info del vendedor ────────────────────────────────────
export async function getSellerInfo() {
  return mlFetch('/users/me')
}

// ─── Buscar órdenes (ventas) ──────────────────────────────────────
export async function fetchOrders({ dateFrom, dateTo, offset = 0, limit = 50 }) {
  const tokens = getTokens()
  if (!tokens?.user_id) throw new Error('User ID no disponible')

  const params = new URLSearchParams({
    seller: tokens.user_id,
    'order.status': 'paid',
    sort: 'date_desc',
    offset: String(offset),
    limit: String(limit),
  })

  if (dateFrom) params.set('order.date_created.from', dateFrom)
  if (dateTo) params.set('order.date_created.to', dateTo)

  return mlFetch(`/orders/search?${params.toString()}`)
}

// ─── Obtener detalle de una orden ─────────────────────────────────
export async function getOrderDetail(orderId) {
  return mlFetch(`/orders/${orderId}`)
}

// ─── Obtener info de un item (producto ML) ────────────────────────
export async function getItemInfo(itemId) {
  return mlFetch(`/items/${itemId}`)
}

// ─── Mapear orden ML → venta Gestión Importadora ──────────────────────────
export function mapOrderToVenta(order, productoMap = {}) {
  const ventas = []
  for (const item of (order.order_items || [])) {
    const productoId = productoMap[item.item?.id] || null
    const comision = item.sale_fee || 0
    const total = item.full_unit_price * item.quantity

    ventas.push({
      id: `ml_${order.id}_${item.item?.id}`,
      productoId,
      canal: 'MercadoLibre',
      fecha: order.date_created?.substring(0, 10) || '',
      unidades: item.quantity || 1,
      precioVenta: total,
      comisionPct: total > 0 ? ((comision / total) * 100) : 0,
      comisionExtra: 0,
      estado: 'completada',
      nroOrden: String(order.id),
      tipoDocumento: 'boleta',
      notas: `Sync ML · Item: ${item.item?.title || item.item?.id}`,
      origen: 'mercadolibre',
      mlOrderId: order.id,
      mlItemId: item.item?.id,
    })
  }
  return ventas
}

// ─── Sincronización completa ──────────────────────────────────────
export async function syncOrders({ dateFrom, dateTo, productoMap = {} }) {
  const allOrders = []
  let offset = 0
  const limit = 50
  let hasMore = true

  while (hasMore) {
    const result = await fetchOrders({ dateFrom, dateTo, offset, limit })
    const orders = result.results || []
    allOrders.push(...orders)
    offset += limit
    hasMore = orders.length === limit && offset < (result.paging?.total || 0)
  }

  // Map orders to ventas
  const ventas = []
  for (const order of allOrders) {
    ventas.push(...mapOrderToVenta(order, productoMap))
  }

  return { orders: allOrders, ventas, total: allOrders.length }
}

// ─── Deduplicar ventas ML con existentes ──────────────────────────
export function deduplicateVentas(existingVentas, newMLVentas) {
  const existingOrders = new Set(
    existingVentas.filter(v => v.nroOrden).map(v => v.nroOrden)
  )
  return newMLVentas.filter(v => !existingOrders.has(v.nroOrden))
}
