// ══════════════════════════════════════════════════════════════════════
// TESTS — F29.jsx (cálculos IVA, PPM, bloqueo/desbloqueo)
// ══════════════════════════════════════════════════════════════════════
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import React from 'react'

vi.mock('../storage.js', () => ({
  storage: {
    get: vi.fn(() => null),
    set: vi.fn(),
    delete: vi.fn(),
    onError: vi.fn(() => () => {}),
  },
}))

vi.mock('../utils/pdfExport.js', () => ({
  createJetPDF: vi.fn(() => ({
    doc: { addPage: vi.fn(), text: vi.fn(), setFontSize: vi.fn(), setTextColor: vi.fn(), setFillColor: vi.fn(), rect: vi.fn(), setDrawColor: vi.fn(), line: vi.fn(), setFont: vi.fn(), getNumberOfPages: vi.fn(() => 1), setPage: vi.fn(), internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 } }, save: vi.fn() },
    y: 50,
    pageW: 210,
  })),
  addTableToPDF: vi.fn(() => 100),
  addSIIGuide: vi.fn(() => 150),
  downloadPDF: vi.fn(),
  finalizeAllPages: vi.fn(),
}))

import F29 from '../F29.jsx'

const makeData = (overrides = {}) => ({
  regime: '14d8',
  ventas: Array(12).fill({ ingresos: 0, egresos: 0, ivaDebito: 0, ivaCredito: 0, ppm: 0, utilidad: 0 }),
  ventas_reg: [],
  importaciones: [],
  honorarios: [],
  gastos_operativos: [],
  productos: [],
  declaracionesF29: [],
  empresa: { razonSocial: 'Test EIRL' },
  ...overrides,
})

describe('F29 — Renderizado básico', () => {
  it('renderiza sin crash', () => {
    render(<F29 data={makeData()} currentYear={2026} onDataChange={vi.fn()} t={null} isDark={true} />)
    expect(screen.getByText(/Formulario 29/i)).toBeInTheDocument()
  })

  it('muestra el régimen tributario', () => {
    const { container } = render(<F29 data={makeData({ regime: '14d8' })} currentYear={2026} onDataChange={vi.fn()} t={null} isDark={true} />)
    expect(container.textContent).toMatch(/Pro-Pyme Transparente|14D8/)
  })

  it('muestra campos de IVA', () => {
    const { container } = render(<F29 data={makeData()} currentYear={2026} onDataChange={vi.fn()} t={null} isDark={true} />)
    expect(container.textContent).toMatch(/IVA/)
  })

  it('muestra botón de exportar PDF', () => {
    const { container } = render(<F29 data={makeData()} currentYear={2026} onDataChange={vi.fn()} t={null} isDark={true} />)
    expect(container.textContent).toMatch(/PDF/)
  })
})
