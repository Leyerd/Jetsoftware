import { describe, it, expect } from 'vitest'
import { retiroSeguroMes, retiroSeguroAnual, disponibleRetiro, semaforoRetiro } from '../calc/finanzas.js'

describe('retiroSeguroMes', () => {
  it('80% de la utilidad − IVA pendiente del mes', () => {
    expect(retiroSeguroMes(1000000, 100000)).toBe(700000)
  })
  it('nunca negativo', () => {
    expect(retiroSeguroMes(100000, 200000)).toBe(0)
  })
})

describe('retiroSeguroAnual', () => {
  it('80% de la RLI − IGC − IVA pendiente', () => {
    expect(retiroSeguroAnual(10000000, 1000000, 500000)).toBe(6500000)
  })
  it('nunca negativo', () => {
    expect(retiroSeguroAnual(1000000, 5000000, 0)).toBe(0)
  })
})

describe('disponibleRetiro', () => {
  it('retiro seguro − ya retirado', () => {
    expect(disponibleRetiro(6500000, 2000000)).toBe(4500000)
  })
  it('nunca negativo', () => {
    expect(disponibleRetiro(1000000, 2000000)).toBe(0)
  })
})

describe('semaforoRetiro', () => {
  it('verde cuando el ratio ≤ 0.8', () => {
    expect(semaforoRetiro(700000, 1000000)).toBe('verde')
    expect(semaforoRetiro(800000, 1000000)).toBe('verde')  // exactamente 0.8
  })
  it('amarillo entre 0.8 y 1.0', () => {
    expect(semaforoRetiro(900000, 1000000)).toBe('amarillo')
    expect(semaforoRetiro(1000000, 1000000)).toBe('amarillo')  // exactamente 1.0
  })
  it('rojo cuando supera la RLI', () => {
    expect(semaforoRetiro(1100000, 1000000)).toBe('rojo')
  })
  it('RLI 0 → verde (sin retiros relevantes)', () => {
    expect(semaforoRetiro(100, 0)).toBe('verde')
  })
})
