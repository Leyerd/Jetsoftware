import { describe, it, expect } from 'vitest'
import { margenBruto, roi, valorizacionInventario, precioMinimoMargen } from '../calc/rentabilidad.js'

describe('margenBruto', () => {
  it('(ingresos - costo) / ingresos × 100', () => {
    expect(margenBruto(1000, 600)).toBe(40)
  })
  it('ingresos 0 → 0 (evita división por cero)', () => {
    expect(margenBruto(0, 600)).toBe(0)
  })
  it('margen negativo cuando el costo supera el ingreso', () => {
    expect(margenBruto(1000, 1500)).toBe(-50)
  })
})

describe('roi', () => {
  it('(ingreso - costo) / costo × 100', () => {
    expect(roi(1500, 1000)).toBe(50)
  })
  it('costo 0 → 0', () => {
    expect(roi(100, 0)).toBe(0)
  })
})

describe('valorizacionInventario', () => {
  it('stock × costo de referencia', () => {
    expect(valorizacionInventario(10, 2500)).toBe(25000)
  })
  it('valores nulos → 0', () => {
    expect(valorizacionInventario(undefined, 2500)).toBe(0)
    expect(valorizacionInventario(10, null)).toBe(0)
  })
})

describe('precioMinimoMargen', () => {
  it('precio mínimo para 20% de margen con 13% de comisión', () => {
    // ceil(800 / ((1 - 0.13) × 0.80)) = ceil(800 / 0.696) = 1150
    expect(precioMinimoMargen(800, 13, 0.20)).toBe(1150)
  })
  it('comisión ≥ 100% → 0', () => {
    expect(precioMinimoMargen(800, 100, 0.20)).toBe(0)
  })
  it('costo 0 → 0', () => {
    expect(precioMinimoMargen(0, 13, 0.20)).toBe(0)
  })
  it('margen objetivo configurable (50%)', () => {
    // ceil(700 / ((1 - 0) × 0.50)) = ceil(1400) = 1400
    expect(precioMinimoMargen(700, 0, 0.50)).toBe(1400)
  })
})
