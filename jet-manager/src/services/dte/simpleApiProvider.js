// ══════════════════════════════════════════════════════════════════════
// SIMPLE API PROVIDER — Integracion con SimpleAPI (simpleapi.cl)
// REST API para emision de DTE. 500 consultas gratuitas/mes.
// Docs: https://www.simpleapi.cl/docs
// ══════════════════════════════════════════════════════════════════════

import { DTE_STATUS } from './dteProvider.js'

const DEFAULT_API_URL = 'https://api.simpleapi.cl/api/v1'

let _config = null

const headers = () => ({
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${_config?.apiKey || ''}`,
})

const apiCall = async (method, path, body = null) => {
  const url = `${_config?.apiUrl || DEFAULT_API_URL}${path}`
  const opts = { method, headers: headers() }
  if (body) opts.body = JSON.stringify(body)

  const res = await fetch(url, opts)
  if (!res.ok) {
    const errBody = await res.text().catch(() => '')
    throw new Error(`SimpleAPI ${method} ${path}: ${res.status} — ${errBody}`)
  }
  return res.json()
}

// Mapea estado de SimpleAPI a nuestro DTE_STATUS
const mapStatus = (apiStatus) => {
  const map = {
    emitido:    DTE_STATUS.SENT,
    aceptado:   DTE_STATUS.ACCEPTED,
    rechazado:  DTE_STATUS.REJECTED,
    anulado:    DTE_STATUS.CANCELLED,
    pendiente:  DTE_STATUS.PENDING,
    error:      DTE_STATUS.ERROR,
  }
  return map[apiStatus] || DTE_STATUS.PENDING
}

// Transforma nuestro payload generico al formato esperado por SimpleAPI
const toSimpleAPIFormat = (dtePayload) => ({
  tipo_dte:   dtePayload.tipo,
  fecha:      dtePayload.fecha,
  emisor: {
    rut:            dtePayload.emisor.rut,
    razon_social:   dtePayload.emisor.razonSocial,
    giro:           dtePayload.emisor.giro,
    direccion:      dtePayload.emisor.direccion,
    comuna:         dtePayload.emisor.comuna,
  },
  receptor: {
    rut:            dtePayload.receptor.rut,
    razon_social:   dtePayload.receptor.razonSocial,
    giro:           dtePayload.receptor.giro,
    direccion:      dtePayload.receptor.direccion,
    comuna:         dtePayload.receptor.comuna,
  },
  detalle: dtePayload.detalle.map(d => ({
    nombre:     d.nombre,
    cantidad:   d.cantidad,
    precio:     d.precio,
  })),
  montos: {
    neto:   dtePayload.montos.neto,
    iva:    dtePayload.montos.iva,
    total:  dtePayload.montos.total,
  },
  referencias: dtePayload.referencia?.map(r => ({
    tipo:   r.tipo,
    folio:  r.folio,
    fecha:  r.fecha,
  })) || [],
})

const simpleApiProvider = {
  name: 'simpleapi',

  configure(config) {
    _config = {
      apiKey:     config.apiKey,
      apiUrl:     config.apiUrl || DEFAULT_API_URL,
      rutEmpresa: config.rutEmpresa,
    }
  },

  async emit(dtePayload) {
    if (!_config?.apiKey) throw new Error('SimpleAPI no configurada: falta API key')

    const body = toSimpleAPIFormat(dtePayload)
    const data = await apiCall('POST', '/dte/emitir', body)

    return {
      success:  true,
      folio:    data.folio || data.numero,
      trackId:  data.track_id || data.id || String(data.folio),
      status:   mapStatus(data.estado || 'emitido'),
      raw:      data,
    }
  },

  async getStatus(trackId) {
    const data = await apiCall('GET', `/dte/${trackId}/estado`)
    return {
      status:   mapStatus(data.estado),
      detail:   data.detalle || data.glosa || '',
      raw:      data,
    }
  },

  async getPDF(trackId) {
    const url = `${_config?.apiUrl || DEFAULT_API_URL}/dte/${trackId}/pdf`
    const res = await fetch(url, { headers: headers() })
    if (!res.ok) throw new Error(`Error obteniendo PDF: ${res.status}`)
    return await res.blob()
  },

  async cancel(trackId, reason = '') {
    const data = await apiCall('POST', `/dte/${trackId}/anular`, { motivo: reason })
    return { success: true, raw: data }
  },

  async testConnection() {
    try {
      if (!_config?.apiKey) return { valid: false, message: 'Falta API key' }
      const data = await apiCall('GET', '/cuenta/info')
      return {
        valid:   true,
        message: `Conectado — Plan: ${data.plan || 'Gratis'}, Consultas: ${data.consultas_restantes ?? '?'}/mes`,
      }
    } catch (err) {
      return { valid: false, message: err.message }
    }
  },
}

export default simpleApiProvider
