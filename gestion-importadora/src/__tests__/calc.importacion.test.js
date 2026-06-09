import { describe, it, expect } from 'vitest'
import { calcAduana } from '../calc/importacion.js'

describe('calcAduana — costeo de importación Chile', () => {
  it('CIF = producto + flete + seguro', () => {
    const r = calcAduana({ productoCLP: 1000000, fleteCLP: 200000, seguroCLP: 50000, adValoremPct: 0 })
    expect(r.cif).toBe(1250000)
  })

  it('TLC Chile-China (0% ad valorem): solo IVA 19% sobre CIF', () => {
    const r = calcAduana({ productoCLP: 1000000, fleteCLP: 200000, seguroCLP: 50000, adValoremPct: 0 })
    expect(r.adValorem).toBe(0)
    expect(r.ivaImp).toBe(237500)   // 1250000 × 0.19
    expect(r.total).toBe(237500)
  })

  it('tasa MFN 6%: ad valorem + IVA sobre (CIF + ad valorem)', () => {
    const r = calcAduana({ productoCLP: 1000000, fleteCLP: 200000, seguroCLP: 50000, adValoremPct: 6 })
    expect(r.adValorem).toBe(75000)        // 1250000 × 0.06
    expect(r.ivaImp).toBe(251750)          // (1250000 + 75000) × 0.19
    expect(r.total).toBe(326750)           // 75000 + 251750
  })

  it('flete y seguro por defecto 0', () => {
    const r = calcAduana({ productoCLP: 1000000 })
    expect(r.cif).toBe(1000000)
    expect(r.ivaImp).toBe(190000)          // 1000000 × 0.19
    expect(r.total).toBe(190000)
  })
})
