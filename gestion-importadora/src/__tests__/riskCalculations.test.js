// ══════════════════════════════════════════════════════════════════════
// TESTS — Risk Calculations (src/utils/riskCalculations.js)
// ══════════════════════════════════════════════════════════════════════
import { describe, it, expect } from 'vitest'
import {
  assessRisks, getRiskLabel, RISK_LEVEL,
  checkF29Compliance, checkStockRisk, checkIVABalance,
  checkHonorariosRetention, checkPPMBalance,
} from '../utils/riskCalculations.js'

const makeData = (overrides = {}) => ({
  regime: '14d8',
  ventas_reg: [
    { id: 1, estado: 'completada', total: 119000, neto: 100000, ivaDebito: 19000 },
  ],
  declaracionesF29: Array(12).fill(null).map((_, i) => ({
    bloqueado: i < 6,
    ivaDebito: 19000,
    ivaCredito: 5000,
    ppm: 250,
    debito: 19000,
    credito: 5000,
  })),
  productos: [
    { id: 1, nombre: 'A', stock: 10 },
  ],
  honorarios: [],
  gastos_operativos: [],
  ingresos_pasivos: 0,
  ...overrides,
})

describe('Risk — assessRisks', () => {
  it('retorna risks array y score', () => {
    const { risks, score } = assessRisks(makeData(), 2025, 67000)
    expect(Array.isArray(risks)).toBe(true)
    expect(typeof score).toBe('number')
    expect(score).toBeGreaterThanOrEqual(0)
    expect(score).toBeLessThanOrEqual(100)
  })

  it('sin problemas = score alto', () => {
    const data = makeData({
      declaracionesF29: Array(12).fill(null).map(() => ({ bloqueado: true, ivaDebito: 19000, debito: 19000, ppm: 250 })),
    })
    const { score } = assessRisks(data, 2025, 67000)
    expect(score).toBeGreaterThanOrEqual(70)
  })
})

describe('Risk — F29 Compliance', () => {
  it('detecta meses sin declarar', () => {
    const data = makeData({
      declaracionesF29: Array(12).fill(null).map((_, i) => ({
        bloqueado: i < 2, // only Jan and Feb declared
      })),
    })
    // Running for 2025, but checking depends on current date
    const result = checkF29Compliance(data, 2024) // past year = all 12 months
    expect(result).not.toBeNull()
    expect(result.level).toBe(RISK_LEVEL.HIGH)
    expect(result.id).toBe('f29_missing')
  })

  it('null si todos declarados', () => {
    const data = makeData({
      declaracionesF29: Array(12).fill({ bloqueado: true }),
    })
    const result = checkF29Compliance(data, 2024)
    expect(result).toBeNull()
  })
})

describe('Risk — Stock', () => {
  it('detecta stock negativo', () => {
    const data = makeData({
      productos: [
        { id: 1, nombre: 'Negativo', stock: -3 },
      ],
    })
    const result = checkStockRisk(data)
    expect(result).not.toBeNull()
    expect(result.level).toBe(RISK_LEVEL.HIGH)
  })

  it('null si stock OK', () => {
    const result = checkStockRisk(makeData())
    expect(result).toBeNull()
  })
})

describe('Risk — IVA Balance', () => {
  it('detecta diferencia IVA grande', () => {
    const data = makeData({
      declaracionesF29: Array(12).fill({ ivaDebito: 100000, debito: 100000 }),
      ventas_reg: [{ estado: 'completada', ivaDebito: 19000 }],
    })
    const result = checkIVABalance(data)
    expect(result).not.toBeNull()
    expect(['medium', 'high']).toContain(result.level)
  })
})

describe('Risk — Honorarios Retention', () => {
  it('detecta retencion incorrecta', () => {
    const data = makeData({
      honorarios: [
        { bruto: 1000000, retencion: 50000 }, // 5% instead of ~14.5%
      ],
    })
    const result = checkHonorariosRetention(data, 2025)
    expect(result).not.toBeNull()
  })

  it('null sin honorarios', () => {
    const result = checkHonorariosRetention(makeData(), 2025)
    expect(result).toBeNull()
  })
})

describe('Risk — getRiskLabel', () => {
  it('score 100 = Excelente', () => {
    expect(getRiskLabel(100).label).toBe('Excelente')
  })

  it('score 75 = Bueno', () => {
    expect(getRiskLabel(75).label).toBe('Bueno')
  })

  it('score 50 = Atención', () => {
    expect(getRiskLabel(50).label).toBe('Atención')
  })

  it('score 20 = Crítico', () => {
    expect(getRiskLabel(20).label).toBe('Crítico')
  })
})
