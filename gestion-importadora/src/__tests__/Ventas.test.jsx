// ══════════════════════════════════════════════════════════════════════
// TESTS — Ventas.jsx (calcVenta, registro, devoluciones, comisiones)
// ══════════════════════════════════════════════════════════════════════
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import React from 'react'
import { calcVenta, DEFAULT_COMISIONES_ML, loadComisionesML } from '../Ventas.jsx'

// Mock storage for loadComisionesML
vi.mock('../storage.js', () => ({
  storage: {
    get: vi.fn(() => null),
    set: vi.fn(),
    delete: vi.fn(),
    onError: vi.fn(() => () => {}),
  },
}))

vi.mock('../services/mercadolibre.js', () => ({
  isMLConnected: vi.fn(() => false),
  syncOrders: vi.fn(),
  deduplicateVentas: vi.fn(),
}))

// ─── calcVenta (unit tests) ────────────────────────────────────────
describe('calcVenta — Cálculos de venta', () => {
  it('calcula IVA débito correctamente (19/119 sobre total)', () => {
    const r = calcVenta({ precioVenta: 11900, comisionPct: 0, costoUnitario: 0, unidades: 1 })
    expect(r.ivaDebito).toBe(1900)
    expect(r.neto).toBe(10000)
    expect(r.total).toBe(11900)
  })

  it('calcula comisión ML sobre el total', () => {
    const r = calcVenta({ precioVenta: 10000, comisionPct: 13, costoUnitario: 0, unidades: 1 })
    expect(r.comision).toBe(1300) // 13% de 10000
    expect(r.ingresoNeto).toBe(8700) // 10000 - 1300
  })

  it('calcula utilidad correctamente', () => {
    const r = calcVenta({ precioVenta: 10000, comisionPct: 10, costoUnitario: 3000, unidades: 2 })
    // total = 20000, comision = 2000, ingresoNeto = 18000, costo = 6000, utilidad = 12000
    expect(r.total).toBe(20000)
    expect(r.comision).toBe(2000)
    expect(r.costo).toBe(6000)
    expect(r.utilidad).toBe(12000)
  })

  it('maneja comisionExtra (CLP fijo)', () => {
    const r = calcVenta({ precioVenta: 10000, comisionPct: 0, costoUnitario: 0, unidades: 1, comisionExtra: 500 })
    expect(r.ingresoNeto).toBe(9500) // 10000 - 0 - 500
  })

  it('maneja unidades = 0 gracefully', () => {
    const r = calcVenta({ precioVenta: 10000, comisionPct: 10, costoUnitario: 5000, unidades: 0 })
    expect(r.total).toBe(0)
    expect(r.costo).toBe(0)
  })

  it('comisión 0% cuando canal no es ML', () => {
    const r = calcVenta({ precioVenta: 50000, comisionPct: 0, costoUnitario: 10000, unidades: 1 })
    expect(r.comision).toBe(0)
    expect(r.ingresoNeto).toBe(50000)
  })
})

// ─── DEFAULT_COMISIONES_ML ─────────────────────────────────────────
describe('DEFAULT_COMISIONES_ML', () => {
  it('tiene las categorías esperadas', () => {
    expect(DEFAULT_COMISIONES_ML['Electrónica']).toBe(13)
    expect(DEFAULT_COMISIONES_ML['Ropa y Accesorios']).toBe(16)
    expect(DEFAULT_COMISIONES_ML['Herramientas']).toBe(11)
    expect(DEFAULT_COMISIONES_ML['Otro']).toBe(13)
  })

  it('tiene al menos 10 categorías', () => {
    expect(Object.keys(DEFAULT_COMISIONES_ML).length).toBeGreaterThanOrEqual(10)
  })
})

// ─── loadComisionesML ──────────────────────────────────────────────
import { storage } from '../storage.js'

describe('loadComisionesML', () => {
  it('retorna defaults cuando no hay data guardada', () => {
    storage.get.mockReturnValue(null)
    const result = loadComisionesML()
    expect(result).toEqual(DEFAULT_COMISIONES_ML)
  })

  it('retorna data guardada cuando existe', () => {
    const custom = { 'Test': 5, 'Otro': 10 }
    storage.get.mockReturnValue({ value: JSON.stringify(custom) })
    const result = loadComisionesML()
    expect(result).toEqual(custom)
  })
})
