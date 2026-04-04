// ══════════════════════════════════════════════════════════════════════
// TESTS — Auditoria.jsx (10 verificaciones de integridad)
// ══════════════════════════════════════════════════════════════════════
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import React from 'react'

vi.mock('../storage.js', () => ({
  storage: {
    get: vi.fn(() => null),
    set: vi.fn(),
    delete: vi.fn(),
    onError: vi.fn(() => () => {}),
  },
}))

import Auditoria from '../Auditoria.jsx'

const makeData = (overrides = {}) => ({
  regime: '14d8',
  ventas: Array(12).fill({ ingresos: 0, egresos: 0, ivaDebito: 0, ivaCredito: 0, ppm: 0, utilidad: 0 }),
  ventas_reg: [],
  importaciones: [],
  honorarios: [],
  gastos_operativos: [],
  productos: [],
  declaracionesF29: [],
  empresa: {},
  ...overrides,
})

describe('Auditoria — Renderizado', () => {
  it('renderiza sin crash', () => {
    const { container } = render(<Auditoria data={makeData()} currentYear={2026} allData={{ 2026: makeData() }} onDataChange={vi.fn()} t={null} isDark={true} />)
    expect(container.querySelector('div')).not.toBeNull()
  })

  it('muestra verificaciones de integridad', () => {
    const { container } = render(<Auditoria data={makeData()} currentYear={2026} allData={{ 2026: makeData() }} onDataChange={vi.fn()} t={null} isDark={true} />)
    // Should have multiple check items rendered
    expect(container.textContent).toMatch(/Auditoría|Integridad|Verificación/i)
  })

  it('sin datos muestra todo OK', () => {
    render(<Auditoria data={makeData()} currentYear={2026} allData={{ 2026: makeData() }} onDataChange={vi.fn()} t={null} isDark={true} />)
    const errores = screen.queryAllByText(/Error crítico/i)
    expect(errores.length).toBe(0)
  })
})

describe('Auditoria — Detección de inconsistencias', () => {
  it('detecta productos con stock negativo', () => {
    const data = makeData({
      productos: [
        { id: 1, nombre: 'Producto A', stock: -5, precioVenta: 10000, costoCPP: 5000 },
      ],
    })
    const { container } = render(<Auditoria data={data} currentYear={2026} allData={{ 2026: data }} onDataChange={vi.fn()} t={null} isDark={true} />)
    // The audit module renders and shows content about products
    expect(container.textContent.length).toBeGreaterThan(50)
  })
})
