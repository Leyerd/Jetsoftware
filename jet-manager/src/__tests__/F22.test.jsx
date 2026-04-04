// ══════════════════════════════════════════════════════════════════════
// TESTS — F22.jsx (cálculos RLI, IDPC, IGC, arrastre pérdidas, PPM)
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

import F22 from '../F22.jsx'

const makeData = (overrides = {}) => ({
  regime: '14d8',
  ventas: Array(12).fill({ ingresos: 0, egresos: 0, ivaDebito: 0, ivaCredito: 0, ppm: 0, utilidad: 0 }),
  ventas_reg: [],
  importaciones: [],
  gastos_manuales: [],
  gastos_operativos: [],
  honorarios: [],
  productos: [],
  declaracionesF29: [],
  retiros_dueno: [],
  activos_fijos: [],
  empresa: { razonSocial: 'Test EIRL', rut: '12.345.678-9' },
  ...overrides,
})

// ─── Renderizado básico ──────────────────────────────────────────────
describe('F22 — Renderizado básico', () => {
  it('renderiza sin crash', () => {
    render(<F22 data={makeData()} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    expect(screen.getByText(/Formulario 22/i)).toBeInTheDocument()
  })

  it('muestra el régimen tributario 14D8', () => {
    const { container } = render(<F22 data={makeData({ regime: '14d8' })} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    expect(container.textContent).toMatch(/Pro-Pyme Transparente|14D8/)
  })

  it('muestra el régimen tributario 14D3', () => {
    const { container } = render(<F22 data={makeData({ regime: '14d3' })} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    expect(container.textContent).toMatch(/Pro-Pyme General|14D3/)
  })

  it('muestra sección RLI', () => {
    const { container } = render(<F22 data={makeData()} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    expect(container.textContent).toMatch(/Renta Líquida Imponible|RLI/)
  })

  it('muestra botón de exportar PDF', () => {
    const { container } = render(<F22 data={makeData()} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    expect(container.textContent).toMatch(/PDF/)
  })
})

// ─── Cálculos RLI ───────────────────────────────────────────────────
describe('F22 — Cálculos RLI', () => {
  it('RLI = 0 con datos vacíos', () => {
    const { container } = render(<F22 data={makeData()} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    // RLI should be $0 displayed somewhere
    expect(container.textContent).toMatch(/\$\s*0/)
  })

  it('RLI = ingresos - CMV con solo ventas', () => {
    const data = makeData({
      ventas_reg: [
        { id: 1, estado: 'completada', ingresoNeto: 1000000, costo: 400000, comision: 100000, ivaDebito: 159664, fecha: '2026-03-15' },
      ],
    })
    const { container } = render(<F22 data={data} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    // Utilidad bruta = 1M - 400K = 600K, RLI = 600K (sin gastos)
    expect(container.textContent).toMatch(/600\.000/)
  })

  it('RLI descuenta gastos_manuales', () => {
    const data = makeData({
      ventas_reg: [
        { id: 1, estado: 'completada', ingresoNeto: 1000000, costo: 400000, comision: 100000, ivaDebito: 159664, fecha: '2026-03-15' },
      ],
      gastos_manuales: [
        { id: 1, descripcion: 'Arriendo', categoria: 'Arriendo', monto: 200000, fecha: '2026-03-01' },
      ],
    })
    const { container } = render(<F22 data={data} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    // RLI = 600K - 200K = 400K
    expect(container.textContent).toMatch(/400\.000/)
  })

  it('RLI descuenta gastos_operativos deducibles', () => {
    const data = makeData({
      ventas_reg: [
        { id: 1, estado: 'completada', ingresoNeto: 1000000, costo: 400000, comision: 100000, ivaDebito: 159664, fecha: '2026-03-15' },
      ],
      gastos_operativos: [
        { id: 1, categoria: 'arriendo', monto: 150000, fecha: '2026-03-01', deducible: true },
      ],
    })
    const { container } = render(<F22 data={data} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    // RLI = 600K - 150K = 450K
    expect(container.textContent).toMatch(/450\.000/)
  })

  it('RLI NO descuenta gastos_operativos no deducibles', () => {
    const data = makeData({
      ventas_reg: [
        { id: 1, estado: 'completada', ingresoNeto: 1000000, costo: 400000, comision: 100000, ivaDebito: 159664, fecha: '2026-03-15' },
      ],
      gastos_operativos: [
        { id: 1, categoria: 'otros', monto: 150000, fecha: '2026-03-01', deducible: false },
      ],
    })
    const { container } = render(<F22 data={data} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    // RLI = 600K (no deducible no se resta)
    expect(container.textContent).toMatch(/600\.000/)
  })

  it('RLI combina gastos_manuales + gastos_operativos + honorarios', () => {
    const data = makeData({
      ventas_reg: [
        { id: 1, estado: 'completada', ingresoNeto: 2000000, costo: 800000, comision: 200000, ivaDebito: 319328, fecha: '2026-06-15' },
      ],
      gastos_manuales: [
        { id: 1, descripcion: 'Arriendo', categoria: 'Arriendo', monto: 100000, fecha: '2026-06-01' },
      ],
      gastos_operativos: [
        { id: 1, categoria: 'marketing', monto: 50000, fecha: '2026-06-01', deducible: true },
      ],
      honorarios: [
        { id: 1, proveedor: 'Contador', monto: 50000, fecha: '2026-06-01' },
      ],
    })
    const { container } = render(<F22 data={data} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    // Utilidad bruta = 2M - 800K = 1.2M
    // Gastos deducibles = 100K + 50K + 50K = 200K
    // RLI = 1.2M - 200K = 1M
    expect(container.textContent).toMatch(/1\.000\.000/)
  })

  it('no duplica flete/aduana en RLI (ya incluidos en CMV via CPP)', () => {
    const data = makeData({
      ventas_reg: [
        { id: 1, estado: 'completada', ingresoNeto: 1000000, costo: 600000, comision: 100000, ivaDebito: 159664, fecha: '2026-03-15' },
      ],
      importaciones: [
        { id: 1, estado: 'recibido', totalCLP: 600000, fleteCLP: 100000, aduanaCLP: 50000, otrosCLP: 30000, fecha: '2026-02-01' },
      ],
    })
    const { container } = render(<F22 data={data} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    // Utilidad bruta = 1M - 600K = 400K
    // Gastos deducibles = 0 (flete/aduana/otros ya en CMV, no se suman)
    // RLI = 400K
    expect(container.textContent).toMatch(/400\.000/)
  })
})

// ─── IDPC por régimen ───────────────────────────────────────────────
describe('F22 — IDPC por régimen', () => {
  const makeVenta = (ingresoNeto, costo) => ({
    ventas_reg: [{ id: 1, estado: 'completada', ingresoNeto, costo, comision: 0, ivaDebito: 0, fecha: '2026-06-01' }],
  })

  it('14D8: IDPC = 0 (empresa no paga)', () => {
    const data = makeData({ ...makeVenta(10000000, 4000000), regime: '14d8' })
    const { container } = render(<F22 data={data} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    // En 14D8 el IDPC es $0 — la empresa no paga impuesto
    expect(container.textContent).toMatch(/IDPC.*\$\s*0/)
    expect(container.textContent).toMatch(/Sin IDPC/)
  })

  it('14D3: IDPC = RLI × 12.5% (2026)', () => {
    // RLI = 10M - 4M = 6M → IDPC = 6M * 12.5% = 750K
    const data = makeData({ ...makeVenta(10000000, 4000000), regime: '14d3' })
    const { container } = render(<F22 data={data} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    expect(container.textContent).toMatch(/750\.000/)
  })

  it('14A: IDPC = RLI × 27%', () => {
    // RLI = 10M - 4M = 6M → IDPC = 6M * 27% = 1.620.000
    const data = makeData({ ...makeVenta(10000000, 4000000), regime: '14a' })
    const { container } = render(<F22 data={data} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    expect(container.textContent).toMatch(/1\.620\.000/)
  })
})

// ─── Arrastre de pérdidas ───────────────────────────────────────────
describe('F22 — Arrastre de pérdidas', () => {
  it('pérdida acumulada absorbe RLI positiva', () => {
    const data = makeData({
      ventas_reg: [{ id: 1, estado: 'completada', ingresoNeto: 1000000, costo: 400000, comision: 0, ivaDebito: 0, fecha: '2026-06-01' }],
      perdida_acumulada: 300000,
    })
    const { container } = render(<F22 data={data} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    // RLI bruta = 600K, pérdida = 300K → RLI neta = 300K
    expect(container.textContent).toMatch(/300\.000/)
  })

  it('pérdida mayor a RLI deja RLI neta en 0', () => {
    const data = makeData({
      ventas_reg: [{ id: 1, estado: 'completada', ingresoNeto: 500000, costo: 200000, comision: 0, ivaDebito: 0, fecha: '2026-06-01' }],
      perdida_acumulada: 500000,
    })
    const { container } = render(<F22 data={data} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    // RLI bruta = 300K, pérdida = 500K → absorción = 300K → RLI neta = 0
    expect(container.textContent).toMatch(/\$\s*0/)
  })
})

// ─── PPM Acumulado ──────────────────────────────────────────────────
describe('F22 — PPM acumulado', () => {
  it('suma PPM de declaraciones F29', () => {
    const data = makeData({
      ventas_reg: [{ id: 1, estado: 'completada', ingresoNeto: 5000000, costo: 2000000, comision: 0, ivaDebito: 0, fecha: '2026-06-01' }],
      declaracionesF29: [
        { mes: 1, bloqueado: true, ppm: 10000, ivaDebito: 0, ivaCredito: 0 },
        { mes: 2, bloqueado: true, ppm: 15000, ivaDebito: 0, ivaCredito: 0 },
        { mes: 3, bloqueado: true, ppm: 12000, ivaDebito: 0, ivaCredito: 0 },
      ],
    })
    const { container } = render(<F22 data={data} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    // PPM acumulado = 10K + 15K + 12K = 37K
    expect(container.textContent).toMatch(/37\.000/)
  })
})

// ─── Crédito IDPC ──────────────────────────────────────────────────
describe('F22 — Crédito IDPC contra IGC', () => {
  it('14D8: sin crédito IDPC (empresa no pagó)', () => {
    const data = makeData({
      regime: '14d8',
      ventas_reg: [{ id: 1, estado: 'completada', ingresoNeto: 5000000, costo: 2000000, comision: 0, ivaDebito: 0, fecha: '2026-06-01' }],
    })
    const { container } = render(<F22 data={data} currentYear={2026} utmDic={67000} onDataChange={vi.fn()} t={null} isDark={true} allData={{}} />)
    // En 14D8 no hay sección de crédito IDPC
    expect(container.textContent).not.toMatch(/Crédito IDPC/)
  })
})
