// ══════════════════════════════════════════════════════════════════════
// TESTS — Backup Schema Validation (deep entity validation)
// ══════════════════════════════════════════════════════════════════════
import { describe, it, expect } from 'vitest'
import { validateBackupSchema, summarizeBackup, diffBackup, sanitizeBackup } from '../utils/backupSchema.js'

const validBackup = () => ({
  version: '1.0',
  exportDate: '2025-06-01T12:00:00Z',
  appName: 'Gestión Importadora',
  years: [2025],
  currentYear: 2025,
  data: {
    2025: {
      regime: '14d8',
      ventas: Array(12).fill({ ingresos: 0, ivaDebito: 0 }),
      productos: [
        { id: 1, nombre: 'Producto A', sku: 'SKU-001', stock: 10, costoUSD: 15 },
      ],
      importaciones: [
        { id: 1, proveedor: 'China Corp', costoUSD: 500, estado: 'recibida' },
      ],
      ventas_reg: [
        { fecha: '2025-03-15', total: 119000, canal: 'MercadoLibre' },
      ],
      gastos_operativos: [
        { fecha: '2025-01-10', monto: 50000, categoria: 'arriendo' },
      ],
      honorarios: [
        { fecha: '2025-02-01', bruto: 1000000, retencion: 145000, rut: '12345678-9' },
      ],
      retiros_dueno: [
        { fecha: '2025-03-01', monto: 200000 },
      ],
    },
  },
})

describe('Backup Schema — Structure Validation', () => {
  it('valida un backup correcto', () => {
    const result = validateBackupSchema(validBackup())
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('rechaza null/undefined', () => {
    expect(validateBackupSchema(null).valid).toBe(false)
    expect(validateBackupSchema(undefined).valid).toBe(false)
  })

  it('rechaza sin data', () => {
    const b = validBackup()
    delete b.data
    const r = validateBackupSchema(b)
    expect(r.valid).toBe(false)
    expect(r.errors.some(e => e.includes('data'))).toBe(true)
  })

  it('rechaza sin years', () => {
    const b = validBackup()
    delete b.years
    const r = validateBackupSchema(b)
    expect(r.valid).toBe(false)
  })

  it('rechaza year declarado sin datos', () => {
    const b = validBackup()
    b.years.push(2024) // no data for 2024
    const r = validateBackupSchema(b)
    expect(r.valid).toBe(false)
    expect(r.errors.some(e => e.includes('2024'))).toBe(true)
  })

  it('rechaza regimen invalido', () => {
    const b = validBackup()
    b.data[2025].regime = 'inventado'
    const r = validateBackupSchema(b)
    expect(r.valid).toBe(false)
    expect(r.errors.some(e => e.includes('régimen'))).toBe(true)
  })

  it('rechaza ventas con length != 12', () => {
    const b = validBackup()
    b.data[2025].ventas = [1, 2, 3]
    const r = validateBackupSchema(b)
    expect(r.valid).toBe(false)
  })
})

describe('Backup Schema — Deep Entity Validation', () => {
  it('detecta producto sin id', () => {
    const b = validBackup()
    b.data[2025].productos.push({ nombre: 'X', sku: 'Y' }) // no id
    const r = validateBackupSchema(b)
    expect(r.valid).toBe(false)
    expect(r.errors.some(e => e.includes('sin "id"'))).toBe(true)
  })

  it('warn para producto con stock no entero', () => {
    const b = validBackup()
    b.data[2025].productos[0].stock = 3.5
    const r = validateBackupSchema(b)
    expect(r.warnings.some(w => w.includes('stock'))).toBe(true)
  })

  it('detecta venta sin fecha', () => {
    const b = validBackup()
    b.data[2025].ventas_reg.push({ total: 100 }) // no fecha
    const r = validateBackupSchema(b)
    expect(r.valid).toBe(false)
  })

  it('warn para venta sin canal', () => {
    const b = validBackup()
    b.data[2025].ventas_reg = [{ fecha: '2025-01-01', total: 100 }] // no canal
    const r = validateBackupSchema(b)
    expect(r.warnings.some(w => w.includes('canal'))).toBe(true)
  })

  it('warn para importacion con estado desconocido', () => {
    const b = validBackup()
    b.data[2025].importaciones[0].estado = 'inventado'
    const r = validateBackupSchema(b)
    expect(r.warnings.some(w => w.includes('estado desconocido'))).toBe(true)
  })

  it('detecta gasto sin monto', () => {
    const b = validBackup()
    b.data[2025].gastos_operativos.push({ fecha: '2025-01-01', categoria: 'x' }) // no monto
    const r = validateBackupSchema(b)
    expect(r.valid).toBe(false)
  })

  it('detecta retiro sin monto', () => {
    const b = validBackup()
    b.data[2025].retiros_dueno.push({ fecha: '2025-01-01' }) // no monto
    const r = validateBackupSchema(b)
    expect(r.valid).toBe(false)
  })

  it('detecta honorario sin monto bruto', () => {
    const b = validBackup()
    b.data[2025].honorarios.push({ fecha: '2025-01-01', rut: '11111111-1' }) // no bruto
    const r = validateBackupSchema(b)
    expect(r.valid).toBe(false)
  })
})

describe('Backup — diffBackup', () => {
  it('detecta year nuevo en import', () => {
    const current = { 2025: { productos: [{ id: 1 }] } }
    const years = [2025]
    const importJson = { years: [2025, 2024], data: { 2025: { productos: [] }, 2024: { productos: [{ id: 1 }] } } }
    const diff = diffBackup(current, years, importJson)
    expect(diff.length).toBe(2)
    const y2024 = diff.find(d => String(d.year) === '2024')
    expect(y2024.inCurrent).toBe(false)
    expect(y2024.inImport).toBe(true)
  })

  it('calcula deltas correctamente', () => {
    const current = { 2025: { productos: [1, 2, 3], ventas_reg: [1, 2] } }
    const importJson = { years: [2025], data: { 2025: { productos: [1], ventas_reg: [1, 2, 3, 4] } } }
    const diff = diffBackup(current, [2025], importJson)
    const y = diff.find(d => Number(d.year) === 2025)
    const prodDiff = y.diffs.find(d => d.key === 'productos')
    const ventaDiff = y.diffs.find(d => d.key === 'ventas_reg')
    expect(prodDiff.delta).toBe(-2) // 1 - 3
    expect(ventaDiff.delta).toBe(2) // 4 - 2
  })
})

describe('Backup — summarizeBackup', () => {
  it('resume correctamente', () => {
    const b = validBackup()
    const s = summarizeBackup(b)
    expect(s.years).toEqual([2025])
    expect(s.totalProductos).toBe(1)
    expect(s.totalImportaciones).toBe(1)
    expect(s.totalVentas).toBe(1)
    expect(s.regimes).toContain('14d8')
  })
})

describe('Backup — sanitizeBackup', () => {
  it('escapa HTML en strings', () => {
    const b = { data: { 2025: { productos: [{ nombre: '<script>alert(1)</script>' }] } } }
    const sanitized = sanitizeBackup(b)
    expect(sanitized.data[2025].productos[0].nombre).not.toContain('<script>')
    expect(sanitized.data[2025].productos[0].nombre).toContain('&lt;script&gt;')
  })

  it('no modifica numeros', () => {
    const b = { data: { 2025: { total: 12345 } } }
    const sanitized = sanitizeBackup(b)
    expect(sanitized.data[2025].total).toBe(12345)
  })
})
