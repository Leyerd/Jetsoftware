import { describe, it, expect } from 'vitest'
import { linearReg, proyectar } from '../calc/regresion.js'

describe('linearReg — regresión lineal (mínimos cuadrados)', () => {
  it('recta perfecta y = 2x', () => {
    const r = linearReg([{ x: 0, y: 0 }, { x: 1, y: 2 }, { x: 2, y: 4 }])
    expect(r.slope).toBeCloseTo(2, 10)
    expect(r.intercept).toBeCloseTo(0, 10)
  })

  it('recta con intercepto y = 3x + 5', () => {
    const r = linearReg([{ x: 1, y: 8 }, { x: 2, y: 11 }, { x: 4, y: 17 }])
    expect(r.slope).toBeCloseTo(3, 10)
    expect(r.intercept).toBeCloseTo(5, 10)
  })

  it('un solo punto → pendiente 0, intercepto = y', () => {
    expect(linearReg([{ x: 5, y: 10 }])).toEqual({ slope: 0, intercept: 10 })
  })

  it('sin puntos → {0, 0}', () => {
    expect(linearReg([])).toEqual({ slope: 0, intercept: 0 })
  })

  it('puntos verticales (denominador 0) → pendiente 0, intercepto = promedio', () => {
    const r = linearReg([{ x: 1, y: 0 }, { x: 1, y: 5 }])
    expect(r.slope).toBe(0)
    expect(r.intercept).toBe(2.5)
  })

  it('proyectar evalúa la recta en x', () => {
    expect(proyectar({ slope: 2, intercept: 1 }, 3)).toBe(7)
  })
})
