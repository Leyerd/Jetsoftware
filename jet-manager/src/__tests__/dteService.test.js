// ══════════════════════════════════════════════════════════════════════
// TESTS — DTE Service (provider interface, payload builder, folio tracker)
// ══════════════════════════════════════════════════════════════════════
import { describe, it, expect, vi } from 'vitest'
import {
  DTE_TYPES, DTE_STATUS, DTE_LABELS,
  mapTipoDocToDTE, buildDTEPayload,
} from '../services/dte/dteProvider.js'

// Mock storage for folioTracker
vi.mock('../storage.js', () => ({
  storage: {
    get: vi.fn(() => null),
    set: vi.fn(),
    delete: vi.fn(),
  },
}))

import { registerFolio, getLastFolio, detectGaps, getFolioSummary } from '../services/dte/folioTracker.js'

describe('DTE Types', () => {
  it('define tipos DTE correctos', () => {
    expect(DTE_TYPES.BOLETA).toBe(39)
    expect(DTE_TYPES.FACTURA).toBe(33)
    expect(DTE_TYPES.NOTA_CREDITO).toBe(61)
    expect(DTE_TYPES.NOTA_DEBITO).toBe(56)
    expect(DTE_TYPES.BOLETA_EXENTA).toBe(41)
  })

  it('define labels para todos los tipos', () => {
    expect(DTE_LABELS[39]).toContain('Boleta')
    expect(DTE_LABELS[33]).toContain('Factura')
    expect(DTE_LABELS[61]).toContain('Crédito')
  })

  it('mapTipoDocToDTE mapea correctamente', () => {
    expect(mapTipoDocToDTE('boleta')).toBe(39)
    expect(mapTipoDocToDTE('factura')).toBe(33)
    expect(mapTipoDocToDTE('nc_emitida')).toBe(61)
    expect(mapTipoDocToDTE('nd_emitida')).toBe(56)
    expect(mapTipoDocToDTE('desconocido')).toBe(39) // default boleta
  })
})

describe('DTE Payload Builder', () => {
  const venta = {
    fecha: '2025-03-15',
    total: 119000,
    neto: 100000,
    ivaDebito: 19000,
    unidades: 2,
    precioVenta: 59500,
    productoNombre: 'Widget X',
    tipoDocumento: 'boleta',
    nroOrden: '12345',
  }

  const empresa = {
    rut: '76.123.456-7',
    razonSocial: 'Mi Empresa EIRL',
    giro: 'Importación y venta',
    direccion: 'Calle 123',
    comuna: 'Santiago',
  }

  it('construye payload correcto para boleta', () => {
    const payload = buildDTEPayload(venta, empresa)
    expect(payload.tipo).toBe(39)
    expect(payload.fecha).toBe('2025-03-15')
    expect(payload.emisor.rut).toBe('76.123.456-7')
    expect(payload.emisor.razonSocial).toBe('Mi Empresa EIRL')
    expect(payload.montos.total).toBe(119000)
    expect(payload.montos.neto).toBe(100000)
    expect(payload.montos.iva).toBe(19000)
    expect(payload.detalle).toHaveLength(1)
    expect(payload.detalle[0].nombre).toBe('Widget X')
    expect(payload.detalle[0].cantidad).toBe(2)
  })

  it('construye payload para factura', () => {
    const ventaFactura = { ...venta, tipoDocumento: 'factura' }
    const payload = buildDTEPayload(ventaFactura, empresa)
    expect(payload.tipo).toBe(33)
  })

  it('permite override de tipo DTE', () => {
    const payload = buildDTEPayload(venta, empresa, DTE_TYPES.NOTA_CREDITO)
    expect(payload.tipo).toBe(61)
  })

  it('usa receptor generico para boletas sin cliente', () => {
    const payload = buildDTEPayload(venta, empresa)
    expect(payload.receptor.rut).toBe('66666666-6')
  })

  it('incluye referencia si hay nroOrden', () => {
    const payload = buildDTEPayload(venta, empresa)
    expect(payload.referencia).toHaveLength(1)
    expect(payload.referencia[0].folio).toBe('12345')
  })

  it('no incluye referencia sin nroOrden', () => {
    const ventaSinOrden = { ...venta, nroOrden: '' }
    const payload = buildDTEPayload(ventaSinOrden, empresa)
    expect(payload.referencia).toHaveLength(0)
  })

  it('calcula neto/iva desde total si faltan', () => {
    const ventaSimple = { fecha: '2025-01-01', total: 119000, tipoDocumento: 'boleta' }
    const payload = buildDTEPayload(ventaSimple, empresa)
    expect(payload.montos.neto).toBe(100000)
    expect(payload.montos.iva).toBe(19000)
  })
})

describe('Folio Tracker', () => {
  it('getLastFolio retorna 0 sin datos', () => {
    expect(getLastFolio(39)).toBe(0)
  })

  it('getFolioSummary retorna array', () => {
    const summary = getFolioSummary()
    expect(Array.isArray(summary)).toBe(true)
  })

  it('detectGaps retorna array vacio sin datos', () => {
    const gaps = detectGaps(39)
    expect(gaps).toEqual([])
  })
})

describe('DTE Status', () => {
  it('define estados correctos', () => {
    expect(DTE_STATUS.PENDING).toBe('pending')
    expect(DTE_STATUS.ACCEPTED).toBe('accepted')
    expect(DTE_STATUS.REJECTED).toBe('rejected')
    expect(DTE_STATUS.CANCELLED).toBe('cancelled')
    expect(DTE_STATUS.ERROR).toBe('error')
  })
})
