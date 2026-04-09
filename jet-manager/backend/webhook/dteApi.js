// ══════════════════════════════════════════════════════════════════════
// DTE API — Emision de DTE desde el Cloudflare Worker
// Soporta SimpleAPI y LibreDTE. Construye payload desde orden ML.
// ══════════════════════════════════════════════════════════════════════

// Construir payload DTE desde una orden de MercadoLibre
export function buildDTEFromOrder(order, empresa) {
  const item = order.order_items?.[0] || {}
  const buyer = order.buyer || {}
  const total = order.total_amount || 0
  const neto = Math.round(total / 1.19)
  const iva = total - neto

  return {
    tipo:   39, // Boleta electrónica por defecto para ML
    fecha:  (order.date_created || new Date().toISOString()).split('T')[0],
    emisor: {
      rut:          empresa.rut,
      razon_social: empresa.razonSocial,
      giro:         empresa.giro,
      direccion:    empresa.direccion,
      comuna:       empresa.comuna,
    },
    receptor: {
      rut:          '66666666-6', // Boleta: RUT genérico
      razon_social: `${buyer.first_name || ''} ${buyer.last_name || ''}`.trim() || 'Comprador ML',
    },
    detalle: [{
      nombre:   item.item?.title || 'Producto MercadoLibre',
      cantidad: item.quantity || 1,
      precio:   Math.round((item.unit_price || total) / (item.quantity || 1)),
    }],
    montos: { neto, iva, total },
  }
}

// Emitir DTE via SimpleAPI
async function emitSimpleAPI(payload, apiKey, apiUrl) {
  const url = apiUrl || 'https://api.simpleapi.cl/api/v1'
  const res = await fetch(`${url}/dte/emitir`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      tipo_dte:    payload.tipo,
      fecha:       payload.fecha,
      emisor:      payload.emisor,
      receptor:    payload.receptor,
      detalle:     payload.detalle,
      montos:      payload.montos,
    }),
  })
  if (!res.ok) {
    const err = await res.text().catch(() => '')
    throw new Error(`SimpleAPI emit: ${res.status} — ${err}`)
  }
  return res.json()
}

// Emitir DTE via LibreDTE
async function emitLibreDTE(payload, apiHash, apiUrl) {
  const url = apiUrl || 'https://libredte.cl/api'
  const res = await fetch(`${url}/dte/documentos/emitir`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${apiHash}`,
    },
    body: JSON.stringify({
      Encabezado: {
        IdDoc: { TipoDTE: payload.tipo, FchEmis: payload.fecha },
        Emisor: {
          RUTEmisor: payload.emisor.rut,
          RznSoc: payload.emisor.razon_social,
          GiroEmis: payload.emisor.giro,
          DirOrigen: payload.emisor.direccion,
          CmnaOrigen: payload.emisor.comuna,
        },
        Receptor: {
          RUTRecep: payload.receptor.rut,
          RznSocRecep: payload.receptor.razon_social,
        },
        Totales: {
          MntNeto: payload.montos.neto,
          IVA: payload.montos.iva,
          MntTotal: payload.montos.total,
        },
      },
      Detalle: payload.detalle.map(d => ({
        NmbItem: d.nombre,
        QtyItem: d.cantidad,
        PrcItem: d.precio,
      })),
    }),
  })
  if (!res.ok) {
    const err = await res.text().catch(() => '')
    throw new Error(`LibreDTE emit: ${res.status} — ${err}`)
  }
  return res.json()
}

// Main emit function — routes to the configured provider
export async function emitDTE(payload, env) {
  const provider = env.DTE_PROVIDER || 'simpleapi'

  if (provider === 'simpleapi') {
    return emitSimpleAPI(payload, env.DTE_API_KEY, env.DTE_API_URL)
  } else if (provider === 'libredte') {
    return emitLibreDTE(payload, env.DTE_API_KEY, env.DTE_API_URL)
  }
  throw new Error(`Unknown DTE provider: ${provider}`)
}

// Get PDF from provider
export async function getDTEPdf(trackId, env) {
  const provider = env.DTE_PROVIDER || 'simpleapi'
  const baseUrl = env.DTE_API_URL || (provider === 'simpleapi'
    ? 'https://api.simpleapi.cl/api/v1'
    : 'https://libredte.cl/api')

  const authHeader = provider === 'simpleapi'
    ? { Authorization: `Bearer ${env.DTE_API_KEY}` }
    : { Authorization: `Basic ${env.DTE_API_KEY}` }

  const pdfPath = provider === 'simpleapi'
    ? `/dte/${trackId}/pdf`
    : `/dte/dte_emitidos/pdf/${trackId}`

  const res = await fetch(`${baseUrl}${pdfPath}`, { headers: authHeader })
  if (!res.ok) throw new Error(`DTE PDF fetch: ${res.status}`)
  return res.blob()
}
