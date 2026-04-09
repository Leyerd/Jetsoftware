// ═════════���════════════════════════════���═══════════════════════════════
// TESTS — Motor Tributario Versionado (taxParams.js)
// Verifica que la tabla declarativa resuelve correctamente por año
// y que las transiciones entre periodos son consistentes.
// ══════════��═══════════════���════════════════════════════════��══════════
import { describe, it, expect } from 'vitest'
import { getParam, getParamsForYear, getConfiguredYears } from '../tax/taxParams.js'
import {
  calcIDPC, tasaIDPC, tasaPPM, calcPPM,
  factorCreditoIDPC, tasaRetencionHonorarios,
} from '../constants.js'

// ─── getParam resolucion por año ────────────────────────────────────
describe('getParam — resolucion de parametros por año', () => {
  it('retorna parametro exacto para año configurado', () => {
    expect(getParam(2026, 'idpc_14d3')).toBe(0.125)
    expect(getParam(2028, 'idpc_14d3')).toBe(0.15)
  })

  it('años anteriores al minimo configurado usan el mas antiguo', () => {
    expect(getParam(2020, 'retencion_honorarios')).toBe(0.1375) // usa 2024
    expect(getParam(2023, 'retencion_honorarios')).toBe(0.1375)
  })

  it('años posteriores al maximo configurado usan default', () => {
    expect(getParam(2030, 'idpc_14d3')).toBe(0.25) // default definitiva
    expect(getParam(2050, 'ppm_14d3_low')).toBe(0.0025)
  })

  it('retorna todos los parametros para un año', () => {
    const params = getParamsForYear(2026)
    expect(params.idpc_14d3).toBe(0.125)
    expect(params.retencion_honorarios).toBe(0.1525)
    expect(params.ppm_14d8_low).toBe(0.002)
  })

  it('getConfiguredYears retorna años ordenados sin default', () => {
    const years = getConfiguredYears()
    expect(years).toContain(2024)
    expect(years).toContain(2028)
    expect(years.includes('default')).toBe(false)
    expect(years).toEqual([...years].sort((a, b) => a - b))
  })
})

// ─── Transiciones IDPC multi-año ────────���───────────────────────────
describe('Transiciones IDPC por año tributario', () => {
  const rli = 10_000_000

  it('14D3: 12.5% en 2025-2027, 15% en 2028, 25% en 2029+', () => {
    expect(calcIDPC('14d3', rli, 2025)).toBe(1_250_000)
    expect(calcIDPC('14d3', rli, 2026)).toBe(1_250_000)
    expect(calcIDPC('14d3', rli, 2027)).toBe(1_250_000)
    expect(calcIDPC('14d3', rli, 2028)).toBe(1_500_000)
    expect(calcIDPC('14d3', rli, 2029)).toBe(2_500_000)
    expect(calcIDPC('14d3', rli, 2035)).toBe(2_500_000) // definitiva
  })

  it('14D8: siempre 0% sin importar año', () => {
    for (const y of [2024, 2026, 2028, 2030]) {
      expect(calcIDPC('14d8', rli, y)).toBe(0)
    }
  })

  it('14A: siempre 27% sin importar año', () => {
    for (const y of [2024, 2026, 2028, 2030]) {
      expect(calcIDPC('14a', rli, y)).toBe(2_700_000)
    }
  })
})

// ─── Transiciones PPM multi-año ───��─────────────────────────────────
describe('Transiciones PPM por año tributario', () => {
  it('14D3 low: 0.125% en 2025-2027, 0.25% en 2028+', () => {
    expect(tasaPPM('14d3', 0, 2025)).toBe(0.00125)
    expect(tasaPPM('14d3', 0, 2027)).toBe(0.00125)
    expect(tasaPPM('14d3', 0, 2028)).toBe(0.0025)
    expect(tasaPPM('14d3', 0, 2029)).toBe(0.0025)
  })

  it('14D3 high: 0.25% en 2025-2027, 0.5% en 2028+', () => {
    expect(tasaPPM('14d3', 60000, 2026)).toBe(0.0025)
    expect(tasaPPM('14d3', 60000, 2028)).toBe(0.005)
  })

  it('14D8: permanente sin importar año', () => {
    expect(tasaPPM('14d8', 0, 2025)).toBe(0.002)
    expect(tasaPPM('14d8', 0, 2030)).toBe(0.002)
    expect(tasaPPM('14d8', 60000, 2026)).toBe(0.005)
  })

  it('14A: siempre 1.5%', () => {
    for (const y of [2024, 2027, 2030]) {
      expect(tasaPPM('14a', 0, y)).toBe(0.015)
    }
  })

  it('calcPPM multiplica ingresos por tasa', () => {
    expect(calcPPM('14d8', 1_000_000, 0, 2026)).toBe(2_000)
    expect(calcPPM('14d3', 1_000_000, 0, 2026)).toBe(1_250)
    expect(calcPPM('14a',  1_000_000, 0, 2026)).toBe(15_000)
  })
})

// ─── Transiciones Retencion Honorarios ──────────��───────────────────
describe('Transiciones retencion honorarios por año', () => {
  it('progresiva: 13.75% → 14.5% → 15.25% → 16% → 17%', () => {
    expect(tasaRetencionHonorarios(2024)).toBe(0.1375)
    expect(tasaRetencionHonorarios(2025)).toBe(0.145)
    expect(tasaRetencionHonorarios(2026)).toBe(0.1525)
    expect(tasaRetencionHonorarios(2027)).toBe(0.16)
    expect(tasaRetencionHonorarios(2028)).toBe(0.17)
  })

  it('definitiva 17% para 2029+', () => {
    expect(tasaRetencionHonorarios(2029)).toBe(0.17)
    expect(tasaRetencionHonorarios(2040)).toBe(0.17)
  })
})

// ─── Factor credito IDPC multi-año ────────��─────────────────────────
describe('Factor credito IDPC transiciones', () => {
  it('14D3 2026: factor = 0.125 / 0.875 = 0.142857...', () => {
    const f = factorCreditoIDPC('14d3', 2026)
    expect(f).toBeCloseTo(0.142857, 4)
  })

  it('14D3 2028: factor = 0.15 / 0.85 = 0.176470...', () => {
    const f = factorCreditoIDPC('14d3', 2028)
    expect(f).toBeCloseTo(0.176470, 4)
  })

  it('14D3 2029+: factor = 0.25 / 0.75 = 0.333...', () => {
    const f = factorCreditoIDPC('14d3', 2029)
    expect(f).toBeCloseTo(0.333333, 4)
  })

  it('14A: siempre 0.65', () => {
    expect(factorCreditoIDPC('14a', 2026)).toBe(0.65)
    expect(factorCreditoIDPC('14a', 2030)).toBe(0.65)
  })

  it('14D8: siempre 0', () => {
    expect(factorCreditoIDPC('14d8', 2026)).toBe(0)
  })
})

// ─── Boundary: año exacto en limites de transicion ──────────────────
describe('Boundary tests — limites de transicion', () => {
  it('2027 es el ultimo año con IDPC 12.5% para 14D3', () => {
    expect(tasaIDPC('14d3', 2027)).toBe(0.125)
    expect(tasaIDPC('14d3', 2028)).toBe(0.15)
  })

  it('2028 es transicion unica (15%) para 14D3', () => {
    expect(tasaIDPC('14d3', 2028)).toBe(0.15)
    expect(tasaIDPC('14d3', 2029)).toBe(0.25)
  })

  it('PPM 14D3 cambia en 2028', () => {
    expect(tasaPPM('14d3', 0, 2027)).toBe(0.00125)
    expect(tasaPPM('14d3', 0, 2028)).toBe(0.0025)
  })

  it('Retencion honorarios cambia cada año 2024-2028', () => {
    const tasas = [2024, 2025, 2026, 2027, 2028].map(tasaRetencionHonorarios)
    // Cada tasa debe ser mayor que la anterior
    for (let i = 1; i < tasas.length; i++) {
      expect(tasas[i]).toBeGreaterThan(tasas[i - 1])
    }
  })
})
