// ══════════════════════════════════════════════════════════════════════
// LIBREDTE PROVIDER — Integracion con LibreDTE (libredte.cl)
// Wrapper REST sobre la libreria PHP de facturacion electronica.
// Docs: https://libredte.cl/
// ══════════════════════════════════════════════════════════════════════

import { DTE_STATUS } from './dteProvider.js'

const DEFAULT_API_URL = 'https://libredte.cl/api'

let _config = null

const headers = () => {
  // LibreDTE usa autenticacion por hash (usuario:password en base64)
  const auth = _config?.apiHash
    || (_config?.apiUser && _config?.apiPass
      ? btoa(`${_config.apiUser}:${_config.apiPass}`)
      : '')
  return {
    'Content-Type': 'application/json',
    'Authorization': `Basic ${auth}`,
  }
}

const apiCall = async (method, path, body = null) => {
  const url = `${_config?.apiUrl || DEFAULT_API_URL}${path}`
  const opts = { method, headers: headers() }
  if (body) opts.body = JSON.stringify(body)

  const res = await fetch(url, opts)
  if (!res.ok) {
    const errBody = await res.text().catch(() => '')
    throw new Error(`LibreDTE ${method} ${path}: ${res.status} — ${errBody}`)
  }
  return res.json()
}

const mapStatus = (apiStatus) => {
  const map = {
    aceptado:   DTE_STATUS.ACCEPTED,
    rechazado:  DTE_STATUS.REJECTED,
    reparo:     DTE_STATUS.SENT,
    anulado:    DTE_STATUS.CANCELLED,
    enviado:    DTE_STATUS.SENT,
    error:      DTE_STATUS.ERROR,
  }
  return map[apiStatus] || DTE_STATUS.PENDING
}

// Transforma payload generico al formato LibreDTE
const toLibreDTEFormat = (dtePayload) => ({
  Encabezado: {
    IdDoc: {
      TipoDTE:     dtePayload.tipo,
      FchEmis:     dtePayload.fecha,
    },
    Emisor: {
      RUTEmisor:   dtePayload.emisor.rut,
      RznSoc:      dtePayload.emisor.razonSocial,
      GiroEmis:    dtePayload.emisor.giro,
      DirOrigen:   dtePayload.emisor.direccion,
      CmnaOrigen:  dtePayload.emisor.comuna,
    },
    Receptor: {
      RUTRecep:    dtePayload.receptor.rut,
      RznSocRecep: dtePayload.receptor.razonSocial,
      GiroRecep:   dtePayload.receptor.giro,
      DirRecep:    dtePayload.receptor.direccion,
      CmnaRecep:   dtePayload.receptor.comuna,
    },
    Totales: {
      MntNeto: dtePayload.montos.neto,
      IVA:     dtePayload.montos.iva,
      MntTotal: dtePayload.montos.total,
    },
  },
  Detalle: dtePayload.detalle.map(d => ({
    NmbItem:  d.nombre,
    QtyItem:  d.cantidad,
    PrcItem:  d.precio,
  })),
  Referencia: dtePayload.referencia?.length ? dtePayload.referencia.map((r, i) => ({
    NroLinRef: i + 1,
    TpoDocRef: dtePayload.tipo,
    FolioRef:  r.folio,
    FchRef:    r.fecha,
    CodRef:    r.tipo === 'anula' ? 1 : 0,
  })) : undefined,
})

const libreDteProvider = {
  name: 'libredte',

  configure(config) {
    _config = {
      apiUrl:      config.apiUrl || DEFAULT_API_URL,
      apiHash:     config.apiHash || null,
      apiUser:     config.apiUser || null,
      apiPass:     config.apiPass || null,
      rutEmpresa:  config.rutEmpresa,
    }
  },

  async emit(dtePayload) {
    if (!_config) throw new Error('LibreDTE no configurada')
    const rut = _config.rutEmpresa?.replace(/[.-]/g, '') || ''

    const body = toLibreDTEFormat(dtePayload)
    const data = await apiCall('POST', `/dte/documentos/emitir`, body)

    return {
      success:  true,
      folio:    data.folio,
      trackId:  `${rut}-${dtePayload.tipo}-${data.folio}`,
      status:   DTE_STATUS.SENT,
      raw:      data,
    }
  },

  async getStatus(trackId) {
    // trackId format: RUT-TIPO-FOLIO
    const [rut, tipo, folio] = trackId.split('-')
    const data = await apiCall('GET', `/dte/dte_emitidos/estado/${tipo}/${folio}/${rut}`)
    return {
      status:   mapStatus(data.estado),
      detail:   data.detalle_estado || '',
      raw:      data,
    }
  },

  async getPDF(trackId) {
    const [rut, tipo, folio] = trackId.split('-')
    const url = `${_config?.apiUrl || DEFAULT_API_URL}/dte/dte_emitidos/pdf/${tipo}/${folio}/${rut}`
    const res = await fetch(url, { headers: headers() })
    if (!res.ok) throw new Error(`Error obteniendo PDF: ${res.status}`)
    return await res.blob()
  },

  async cancel(trackId, reason = '') {
    const [rut, tipo, folio] = trackId.split('-')
    const data = await apiCall('POST', `/dte/dte_emitidos/anular/${tipo}/${folio}/${rut}`, { motivo: reason })
    return { success: true, raw: data }
  },

  async testConnection() {
    try {
      if (!_config) return { valid: false, message: 'LibreDTE no configurada' }
      const rut = _config.rutEmpresa?.replace(/[.-]/g, '') || ''
      const data = await apiCall('GET', `/dte/contribuyentes/${rut}`)
      return {
        valid:   true,
        message: `Conectado — ${data.razon_social || 'Contribuyente verificado'}`,
      }
    } catch (err) {
      return { valid: false, message: err.message }
    }
  },
}

export default libreDteProvider
