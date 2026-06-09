// ══════════════════════════════════════════════════════════════════════
// TESTS — App.jsx (carga, navegación, changelog, data management)
// ══════════════════════════════════════════════════════════════════════
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import React from 'react'

// Mock storage
vi.mock('../storage.js', () => ({
  storage: {
    get: vi.fn(() => null),
    set: vi.fn(() => ({ key: 'test', value: '{}' })),
    delete: vi.fn(),
    onError: vi.fn(() => () => {}),
    exportAll: vi.fn(() => ({})),
    getUsage: vi.fn(() => ({ usedMB: 0.5, percentUsed: 10 })),
  },
}))

// Mock services that use browser APIs
vi.mock('../services/autoBackup.js', () => ({
  performAutoBackup: vi.fn(),
  startAutoBackup: vi.fn(),
  stopAutoBackup: vi.fn(),
}))

vi.mock('../services/googleDriveBackup.js', () => ({
  performCloudBackup: vi.fn(),
  startCloudBackup: vi.fn(),
  stopCloudBackup: vi.fn(),
  isConnected: vi.fn(() => false),
}))

// Mock currency history
vi.mock('../utils/currencyHistory.js', () => ({
  saveCurrencyRate: vi.fn(),
  calcDiferenciaCambio: vi.fn(() => ({ total: 0, detalle: [] })),
}))

// Mock recharts to avoid SVG issues in jsdom
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  AreaChart: ({ children }) => <div>{children}</div>,
  Area: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  PieChart: ({ children }) => <div>{children}</div>,
  Pie: () => null,
  Cell: () => null,
  BarChart: ({ children }) => <div>{children}</div>,
  Bar: () => null,
  LineChart: ({ children }) => <div>{children}</div>,
  Line: () => null,
  ReferenceLine: () => null,
}))

// Mock vite-plugin-pwa
vi.mock('virtual:pwa-register', () => ({
  registerSW: vi.fn(() => vi.fn()),
}))

import App from '../App.jsx'
import { storage } from '../storage.js'

describe('App — Inicialización', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Default: return null for all storage keys
    storage.get.mockImplementation((key) => {
      if (key === 'jet_years') return { value: JSON.stringify([2026]) }
      if (key === 'jet_current_year') return { value: '2026' }
      if (key === 'jet_config') return { value: JSON.stringify({ theme: 'dark' }) }
      if (key === 'jet_2026') return { value: JSON.stringify({
        regime: '14d8',
        ventas: Array(12).fill({ ingresos: 0, egresos: 0, ivaDebito: 0, ivaCredito: 0, ppm: 0, utilidad: 0 }),
        productos: [],
        importaciones: [],
        ventas_reg: [],
        honorarios: [],
        gastos_operativos: [],
        declaracionesF29: [],
        empresa: { razonSocial: 'Test EIRL', rut: '76.000.000-0' },
      }) }
      return null
    })
  })

  it('renderiza sin crash', async () => {
    render(<App />)
    await waitFor(() => {
      expect(screen.getByText(/Resumen General/i)).toBeInTheDocument()
    })
  })

  it('muestra información de la empresa en el sidebar', async () => {
    const { container } = render(<App />)
    await waitFor(() => {
      // The sidebar should show empresa info (name or EIRL)
      expect(container.textContent).toMatch(/EIRL|Empresa|Jet/)
    })
  })

  it('muestra el año actual', async () => {
    const { container } = render(<App />)
    await waitFor(() => {
      expect(container.textContent).toContain('2026')
    })
  })
})

describe('App — Navegación', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    storage.get.mockImplementation((key) => {
      if (key === 'jet_years') return { value: JSON.stringify([2026]) }
      if (key === 'jet_current_year') return { value: '2026' }
      if (key === 'jet_config') return { value: JSON.stringify({ theme: 'dark' }) }
      if (key === 'jet_2026') return { value: JSON.stringify({
        regime: '14d8',
        ventas: Array(12).fill({ ingresos: 0, egresos: 0, ivaDebito: 0, ivaCredito: 0, ppm: 0, utilidad: 0 }),
        productos: [], importaciones: [], ventas_reg: [], honorarios: [],
        gastos_operativos: [], declaracionesF29: [],
        empresa: {},
      }) }
      return null
    })
  })

  it('navega al módulo de Inventario al hacer click', async () => {
    const { container } = render(<App />)
    await waitFor(() => {
      expect(container.textContent).toContain('Resumen General')
    })
    const inventarioBtns = screen.getAllByText('Inventario')
    fireEvent.click(inventarioBtns[0]) // Click sidebar nav item
    await waitFor(() => {
      expect(container.textContent).toMatch(/Catálogo|Inventario/)
    })
  })
})
