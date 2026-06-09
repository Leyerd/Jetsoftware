import { describe, it, expect } from 'vitest'
import { calcDepreciacion } from '../calc/depreciacion.js'

describe('calcDepreciacion — Art. 31 N°5 LIR', () => {
  const base = { valorAdquisicion: 600000, vidaUtilAnos: 6, fechaAdquisicion: '2023-01-15' }

  it('normal (lineal): depAnual = valor / vida', () => {
    const r = calcDepreciacion({ ...base, metodoDepreciacion: 'normal' }, 2026)
    expect(r.depAnual).toBe(100000)        // 600000 / 6
    expect(r.anosTranscurridos).toBe(3)    // 2026 - 2023
    expect(r.depAcumulada).toBe(300000)    // 100000 × 3
    expect(r.valorLibro).toBe(300000)
    expect(r.totalmenteDepreciado).toBe(false)
  })

  it('normal: la depreciación acumulada nunca supera el valor de adquisición', () => {
    const r = calcDepreciacion({ ...base, metodoDepreciacion: 'normal' }, 2035)
    expect(r.depAcumulada).toBe(600000)
    expect(r.valorLibro).toBe(0)
    expect(r.totalmenteDepreciado).toBe(true)
  })

  it('acelerada: vida útil reducida a 1/3', () => {
    const r = calcDepreciacion({ ...base, metodoDepreciacion: 'acelerada' }, 2024)
    expect(r.depAnual).toBe(300000)        // 600000 / floor(6/3)=2
    expect(r.depAcumulada).toBe(300000)    // 300000 × 1
    expect(r.valorLibro).toBe(300000)
  })

  it('instantánea: 100% en el año de adquisición', () => {
    const r = calcDepreciacion({ ...base, metodoDepreciacion: 'instantanea' }, 2023)
    expect(r.depAnual).toBe(600000)
    expect(r.depAcumulada).toBe(600000)    // gasto inmediato, mismo año
    expect(r.valorLibro).toBe(0)
    expect(r.totalmenteDepreciado).toBe(true)
  })

  it('instantánea: sin depreciar si aún no se adquiere (año futuro)', () => {
    const r = calcDepreciacion({ ...base, metodoDepreciacion: 'instantanea' }, 2022)
    expect(r.depAcumulada).toBe(0)
    expect(r.valorLibro).toBe(600000)
  })

  it('método por defecto es normal', () => {
    const r = calcDepreciacion({ ...base }, 2024)
    expect(r.depAnual).toBe(100000)
  })
})
