// ══════════════════════════════════════════════════════════════════════
// TESTS — Cross-Reconciliation (src/utils/reconciliation.js)
// Verifica checks mensuales y anuales de consistencia entre módulos
// ══════════════════════════════════════════════════════════════════════
import { describe, it, expect } from 'vitest'
import {
  checkVentasVsF29Debito,
  checkImportacionesVsF29Credito,
  checkPPMConsistency,
  checkHonorariosRetencion,
  checkStockNoNegativo,
  checkImportacionesDIN,
  runMonthlyChecks,
  runAnnualChecks,
  getReconciliationSummary,
} from '../utils/reconciliation.js'

const makeData = (overrides = {}) => ({
  regime: '14d8',
  ventas: Array(12).fill(null).map(() => ({ ingresos: 100000, ivaDebito: 19000 })),
  ventas_reg: [
    { id: 1, fecha: '2025-03-15', estado: 'completada', total: 119000, ivaDebito: 19000, neto: 100000, canal: 'MercadoLibre', tipoDocumento: 'boleta' },
  ],
  importaciones: [
    { id: 1, estado: 'recibido', costoUSD: 500, din: '1234567890', costoCLP: 200000 },
  ],
  declaracionesF29: Array(12).fill(null).map((_, i) => ({
    bloqueado: i < 3,
    ivaDebito: i < 3 ? 19000 : 0,
    ivaCredito: i < 3 ? 5000 : 0,
    ppm: i < 3 ? 250 : 0,
    debito: i < 3 ? 19000 : 0,
    credito: i < 3 ? 5000 : 0,
  })),
  productos: [
    { id: 1, nombre: 'Producto A', stock: 10, stockMinimo: 5 },
    { id: 2, nombre: 'Producto B', stock: 3, stockMinimo: 5 },
  ],
  honorarios: [
    { bruto: 1000000, retencion: 137500, fecha: '2025-02-10', rut: '12345678-9' },
  ],
  gastos_operativos: [
    { monto: 50000, fecha: '2025-01-15', categoria: 'arriendo', tieneDocumento: true },
  ],
  ...overrides,
})

describe('Cross-Reconciliation — Monthly Checks', () => {
  it('runMonthlyChecks retorna array de checks', () => {
    const data = makeData()
    const checks = runMonthlyChecks(data, 1, 2025) // enero
    expect(Array.isArray(checks)).toBe(true)
    expect(checks.length).toBeGreaterThan(0)
    checks.forEach(c => {
      expect(c).toHaveProperty('label')
      expect(c).toHaveProperty('severity')
      expect(['ok', 'warn', 'fail']).toContain(c.severity)
    })
  })

  it('checkVentasVsF29Debito retorna resultado valido', () => {
    const data = makeData()
    const result = checkVentasVsF29Debito(data, 1) // enero
    expect(result).toHaveProperty('label')
    expect(result).toHaveProperty('severity')
    expect(['ok', 'warn', 'fail']).toContain(result.severity)
  })

  it('checkStockNoNegativo detecta stock negativo', () => {
    const data = makeData({
      productos: [
        { id: 1, nombre: 'Negativo', stock: -5 },
      ],
    })
    const result = checkStockNoNegativo(data)
    expect(result.pass).toBe(false)
    expect(result.severity).toBe('fail')
  })

  it('checkStockNoNegativo pasa con stock positivo', () => {
    const data = makeData({
      productos: [
        { id: 1, nombre: 'OK', stock: 10 },
      ],
    })
    const result = checkStockNoNegativo(data)
    expect(result.pass).toBe(true)
    expect(result.severity).toBe('ok')
  })
})

describe('Cross-Reconciliation — Annual Checks', () => {
  it('runAnnualChecks retorna array de checks', () => {
    const data = makeData()
    const checks = runAnnualChecks(data, 2025)
    expect(Array.isArray(checks)).toBe(true)
    checks.forEach(c => {
      expect(c).toHaveProperty('label')
      expect(c).toHaveProperty('severity')
    })
  })

  it('checkImportacionesDIN detecta importaciones sin DIN', () => {
    const data = makeData({
      importaciones: [
        { id: 1, estado: 'recibido' },                      // no DIN fields
        { id: 2, estado: 'recibido', numeroDIN: '1234567' }, // has DIN
      ],
    })
    const result = checkImportacionesDIN(data)
    expect(result.pass).toBe(false)
    expect(result.severity).toBe('warn')
  })

  it('checkHonorariosRetencion detecta retencion incorrecta', () => {
    const data = makeData({
      honorarios: [
        { monto: 1000000, retencion: 50000, fecha: '2025-05-01' }, // 5% instead of ~14.5%
      ],
    })
    const result = checkHonorariosRetencion(data, 2025)
    expect(result.pass).toBe(false)
    expect(result.severity).toBe('warn')
  })
})

describe('Cross-Reconciliation — Summary', () => {
  it('getReconciliationSummary calcula score correctamente', () => {
    const checks = [
      { label: 'A', pass: true,  severity: 'ok' },
      { label: 'B', pass: true,  severity: 'ok' },
      { label: 'C', pass: false, severity: 'warn' },
      { label: 'D', pass: false, severity: 'fail' },
    ]
    const summary = getReconciliationSummary(checks)
    expect(summary.total).toBe(4)
    expect(summary.passed).toBe(2)
    expect(summary.warnings).toBe(1)
    expect(summary.failures).toBe(1)
    expect(summary.score).toBe(50) // 2/4 = 50%
  })

  it('getReconciliationSummary con array vacio = 100', () => {
    const summary = getReconciliationSummary([])
    expect(summary.score).toBe(100)
    expect(summary.total).toBe(0)
  })
})
