import { describe, it, expect } from 'vitest'
import { getConfiguredYears, isYearConfigured, getYearParamStatus } from '../tax/taxParams.js'

describe('estado de parámetros tributarios por año', () => {
  const years = getConfiguredYears()
  const min = years[0]
  const max = years[years.length - 1]

  it('hay al menos un año configurado y vienen ordenados', () => {
    expect(years.length).toBeGreaterThan(0)
    expect([...years].sort((a, b) => a - b)).toEqual(years)
  })

  it('un año configurado se reporta como exacto', () => {
    expect(isYearConfigured(min)).toBe(true)
    expect(getYearParamStatus(min)).toEqual({ configured: true, source: 'exacto', ref: min })
  })

  it('año futuro no configurado → provisional (default), referenciando el último', () => {
    const futuro = max + 50
    expect(isYearConfigured(futuro)).toBe(false)
    const st = getYearParamStatus(futuro)
    expect(st.configured).toBe(false)
    expect(st.source).toBe('default')
    expect(st.ref).toBe(max)
  })

  it('año histórico anterior al mínimo → usa el más antiguo', () => {
    const st = getYearParamStatus(min - 50)
    expect(st.configured).toBe(false)
    expect(st.source).toBe('historico')
    expect(st.ref).toBe(min)
  })
})
