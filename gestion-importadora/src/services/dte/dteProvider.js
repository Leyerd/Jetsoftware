// ══════════════════════════════════════════════════════════════════════
// DTE PROVIDER — Interfaz base para proveedores de facturacion
// Cada proveedor (SimpleAPI, LibreDTE, etc.) implementa estos metodos.
// ══════════════════════════════════════════════════════════════════════

export const DTE_TYPES = {
  BOLETA:        39,
  FACTURA:       33,
  NOTA_CREDITO:  61,
  NOTA_DEBITO:   56,
  BOLETA_EXENTA: 41,
}

export const DTE_STATUS = {
  PENDING:   'pending',
  SENT:      'sent',      // enviado al SII
  ACCEPTED:  'accepted',  // aceptado por SII
  REJECTED:  'rejected',  // rechazado por SII
  CANCELLED: 'cancelled', // anulado
  ERROR:     'error',
}

export const DTE_LABELS = {
  [DTE_TYPES.BOLETA]:        'Boleta Electrónica',
  [DTE_TYPES.FACTURA]:       'Factura Electrónica',
  [DTE_TYPES.NOTA_CREDITO]:  'Nota de Crédito Electrónica',
  [DTE_TYPES.NOTA_DEBITO]:   'Nota de Débito Electrónica',
  [DTE_TYPES.BOLETA_EXENTA]: 'Boleta Exenta Electrónica',
}

// Mapeo del campo tipoDocumento de ventas_reg -> DTE type code
export const mapTipoDocToDTE = (tipoDoc) => {
  const map = {
    boleta:      DTE_TYPES.BOLETA,
    factura:     DTE_TYPES.FACTURA,
    nc_emitida:  DTE_TYPES.NOTA_CREDITO,
    nd_emitida:  DTE_TYPES.NOTA_DEBITO,
  }
  return map[tipoDoc] || DTE_TYPES.BOLETA
}

// Construye el payload DTE a partir de una venta de Gestión Importadora
export const buildDTEPayload = (venta, empresa, tipoDTE = null) => {
  const tipo = tipoDTE || mapTipoDocToDTE(venta.tipoDocumento)
  const neto = Math.round(venta.neto || venta.total / 1.19)
  const iva  = Math.round(venta.ivaDebito || venta.total - neto)

  return {
    tipo,
    folio:       null, // assigned by provider
    fecha:       venta.fecha,
    emisor: {
      rut:          empresa.rut || '',
      razonSocial:  empresa.razonSocial || '',
      giro:         empresa.giro || '',
      direccion:    empresa.direccion || '',
      comuna:       empresa.comuna || '',
    },
    receptor: {
      rut:          venta.rutCliente || '66666666-6', // generico para boletas
      razonSocial:  venta.nombreCliente || 'Cliente Genérico',
      giro:         venta.giroCliente || '',
      direccion:    venta.direccionCliente || '',
      comuna:       venta.comunaCliente || '',
    },
    detalle: [{
      nombre:    venta.productoNombre || venta.producto || 'Producto',
      cantidad:  venta.unidades || 1,
      precio:    Math.round((venta.precioVenta || venta.total) / (venta.unidades || 1)),
    }],
    montos: {
      neto,
      iva,
      total: venta.total || neto + iva,
    },
    referencia: venta.nroOrden ? [{
      tipo:  venta.tipoDocumento === 'nc_emitida' ? 'anula' : 'referencia',
      folio: venta.nroOrden,
      fecha: venta.fecha,
    }] : [],
  }
}

// Interfaz base — cada provider exporta un objeto con estos metodos
export const createProviderInterface = () => ({
  name: 'base',

  // Configura credenciales del proveedor
  // config: { apiKey, apiUrl, rutEmpresa, ... }
  configure:  (config) => { throw new Error('Not implemented') },

  // Emite un DTE. Retorna { success, folio, trackId, status, raw }
  emit:       (dtePayload) => { throw new Error('Not implemented') },

  // Consulta estado de un DTE. Retorna { status, detail }
  getStatus:  (trackId) => { throw new Error('Not implemented') },

  // Obtiene PDF del DTE. Retorna Blob o URL
  getPDF:     (trackId) => { throw new Error('Not implemented') },

  // Anula un DTE. Retorna { success }
  cancel:     (trackId, reason) => { throw new Error('Not implemented') },

  // Verifica que las credenciales son validas. Retorna { valid, message }
  testConnection: () => { throw new Error('Not implemented') },
})
