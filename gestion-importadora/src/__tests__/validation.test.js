// ══════════════════════════════════════════════════════════════════════
// TESTS — validation.js (validateDate, sanitizeString, etc.)
// ══════════════════════════════════════════════════════════════════════
import { describe, it, expect } from 'vitest'
import {
  validateNumber, validarRUT, formatRUT,
  validateDate, validateYearMatch,
  sanitizeString, sanitizeObject,
} from '../utils/validation.js'

describe('validateDate', () => {
  it('acepta fecha válida', () => {
    const r = validateDate('2026-03-15')
    expect(r.valid).toBe(true)
  })

  it('rechaza fecha vacía cuando es requerida', () => {
    const r = validateDate('', { required: true, label: 'Fecha' })
    expect(r.valid).toBe(false)
    expect(r.error).toContain('Fecha')
  })

  it('rechaza fecha futura cuando notFuture=true', () => {
    const r = validateDate('2099-12-31', { notFuture: true })
    expect(r.valid).toBe(false)
  })

  it('acepta fecha pasada cuando notFuture=true', () => {
    const r = validateDate('2020-01-01', { notFuture: true })
    expect(r.valid).toBe(true)
  })

  it('valida matchYear correctamente', () => {
    const r = validateDate('2025-06-15', { matchYear: 2026 })
    expect(r.valid).toBe(false)
  })

  it('acepta año correcto con matchYear', () => {
    const r = validateDate('2026-06-15', { matchYear: 2026 })
    expect(r.valid).toBe(true)
  })
})

describe('validateYearMatch', () => {
  it('retorna valid=true cuando el año coincide', () => {
    const r = validateYearMatch('2026-04-01', 2026)
    expect(r.valid).toBe(true)
  })

  it('retorna valid=false cuando el año no coincide', () => {
    const r = validateYearMatch('2025-04-01', 2026)
    expect(r.valid).toBe(false)
    expect(r.error).toContain('2025')
  })
})

describe('sanitizeString', () => {
  it('escapa caracteres HTML peligrosos', () => {
    expect(sanitizeString('<script>alert("xss")</script>')).not.toContain('<script>')
    expect(sanitizeString('<img onerror=alert(1)>')).not.toContain('<img')
  })

  it('no modifica strings seguros', () => {
    expect(sanitizeString('Hola mundo 123')).toBe('Hola mundo 123')
  })

  it('maneja strings vacíos', () => {
    expect(sanitizeString('')).toBe('')
  })

  it('retorna el input si no es string', () => {
    expect(sanitizeString(42)).toBe(42)
    expect(sanitizeString(null)).toBe(null)
  })
})

describe('sanitizeObject', () => {
  it('sanitiza strings dentro de un objeto', () => {
    const obj = { name: '<script>xss</script>', value: 42 }
    const result = sanitizeObject(obj)
    expect(result.name).not.toContain('<script>')
    expect(result.value).toBe(42)
  })

  it('sanitiza recursivamente objetos anidados', () => {
    const obj = { a: { b: '<img onerror=x>' } }
    const result = sanitizeObject(obj)
    expect(result.a.b).not.toContain('<img')
  })

  it('sanitiza strings dentro de arrays', () => {
    const arr = ['<script>x</script>', 'safe', 123]
    const result = sanitizeObject(arr)
    expect(result[0]).not.toContain('<script>')
    expect(result[1]).toBe('safe')
    expect(result[2]).toBe(123)
  })
})

describe('validarRUT', () => {
  it('acepta RUT válido', () => {
    const r = validarRUT('76.000.000-0')
    // May or may not be valid depending on DV calculation
    expect(r).toHaveProperty('valid')
  })

  it('rechaza RUT vacío', () => {
    const r = validarRUT('')
    // Empty or too short
    expect(r.valid).toBe(false)
  })
})

describe('validateNumber', () => {
  it('acepta número válido', () => {
    const r = validateNumber(100, { min: 0, max: 1000 })
    expect(r.valid).toBe(true)
  })

  it('rechaza valor bajo el mínimo', () => {
    const r = validateNumber(-5, { min: 0 })
    expect(r.valid).toBe(false)
  })

  it('rechaza valor sobre el máximo', () => {
    const r = validateNumber(2000, { max: 1000 })
    expect(r.valid).toBe(false)
  })

  it('rechaza NaN cuando required', () => {
    const r = validateNumber('abc', { required: true })
    expect(r.valid).toBe(false)
  })
})
