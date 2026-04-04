// ══════════════════════════════════════════════════════════════════════
// TESTS — backupSchema.js (validación de respaldos importados)
// ══════════════════════════════════════════════════════════════════════
import { describe, it, expect, vi } from 'vitest'
import { validateBackupSchema } from '../utils/backupSchema.js'

vi.mock('../utils/validation.js', () => ({
  sanitizeObject: vi.fn((obj) => obj),
}))

const makeBackup = (overrides = {}) => ({
  years: [2026],
  data: {
    2026: {
      regime: '14d8',
      ventas: Array(12).fill({ ingresos: 0, egresos: 0, ivaDebito: 0, ivaCredito: 0, ppm: 0, utilidad: 0 }),
      ventas_reg: [],
      productos: [],
      importaciones: [],
      gastos_manuales: [],
      gastos_operativos: [],
      honorarios: [],
      declaracionesF29: [],
      retiros_dueno: [],
      activos_fijos: [],
      empresa: { razonSocial: 'Test EIRL' },
    },
  },
  config: {},
  ...overrides,
})

describe('validateBackupSchema — Validación de respaldos', () => {
  it('backup válido pasa sin errores', () => {
    const result = validateBackupSchema(makeBackup())
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('null falla', () => {
    const result = validateBackupSchema(null)
    expect(result.valid).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
  })

  it('objeto vacío falla (sin data ni years)', () => {
    const result = validateBackupSchema({})
    expect(result.valid).toBe(false)
    expect(result.errors).toContainEqual(expect.stringMatching(/data/i))
  })

  it('falta years falla', () => {
    const result = validateBackupSchema({ data: { 2026: {} } })
    expect(result.valid).toBe(false)
    expect(result.errors).toContainEqual(expect.stringMatching(/years/i))
  })

  it('years vacío falla', () => {
    const result = validateBackupSchema({ data: { 2026: {} }, years: [] })
    expect(result.valid).toBe(false)
  })

  it('año declarado sin datos genera error', () => {
    const result = validateBackupSchema({ years: [2026, 2027], data: { 2026: { regime: '14d8' } } })
    expect(result.errors).toContainEqual(expect.stringMatching(/2027/))
  })

  it('régimen inválido genera error', () => {
    const backup = makeBackup()
    backup.data[2026].regime = 'invalido'
    const result = validateBackupSchema(backup)
    expect(result.errors).toContainEqual(expect.stringMatching(/régimen.*invalido/i))
  })

  it('ventas con longitud != 12 genera error', () => {
    const backup = makeBackup()
    backup.data[2026].ventas = Array(6).fill({})
    const result = validateBackupSchema(backup)
    expect(result.errors).toContainEqual(expect.stringMatching(/12/))
  })

  it('producto sin id genera error', () => {
    const backup = makeBackup()
    backup.data[2026].productos = [{ nombre: 'Test', sku: 'SKU-001' }]
    const result = validateBackupSchema(backup)
    expect(result.errors).toContainEqual(expect.stringMatching(/producto.*sin.*id/i))
  })

  it('producto sin nombre genera error', () => {
    const backup = makeBackup()
    backup.data[2026].productos = [{ id: 1, sku: 'SKU-001' }]
    const result = validateBackupSchema(backup)
    expect(result.errors).toContainEqual(expect.stringMatching(/producto.*sin.*nombre/i))
  })

  it('backup multi-año válido', () => {
    const backup = makeBackup()
    backup.years = [2025, 2026]
    backup.data[2025] = { ...backup.data[2026] }
    const result = validateBackupSchema(backup)
    expect(result.valid).toBe(true)
  })
})
