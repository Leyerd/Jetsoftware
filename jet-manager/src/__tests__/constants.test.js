// ══════════════════════════════════════════════════════════════════════
// TESTS UNITARIOS — Lógica Tributaria Chile
// Verifica cálculos de IDPC, PPM, IGC, CPP, RAI/SAC/REX, etc.
// Fuentes: Ley 21.210, Ley 21.755, Circular N°53 SII, Art. 14/30/31/33bis/52 LIR
// ══════════════════════════════════════════════════════════════════════
import { describe, it, expect } from 'vitest'
import {
  calcIDPC, tasaIDPC, tasaPPM, calcPPM,
  calcIGC, TRAMOS_IGC_UTA,
  calcRAI, calcSAC, calcREX,
  calcCPP,
  calcArrastrePerdidas,
  calcCreditoArt33bis,
  calcCorreccionMonetaria,
  tasaRetencionHonorarios,
  normalizarRegimen,
  factorCreditoIDPC,
  recalcVentasMensuales,
  formatCLP,
  calcGastosOperativos,
} from '../constants.js'

// ─── calcIDPC ───────────────────────────────────────────────────────
describe('calcIDPC — Impuesto de Primera Categoría', () => {
  // 14D8: Siempre 0%
  it('14D8: IDPC = 0 para cualquier RLI', () => {
    expect(calcIDPC('14d8', 10000000, 2026)).toBe(0)
    expect(calcIDPC('14d8', 0, 2026)).toBe(0)
    expect(calcIDPC('14d8', -5000000, 2026)).toBe(0)
  })

  // 14D3: 12.5% AT2025-2027
  it('14D3: IDPC = 12.5% para AT2026', () => {
    expect(calcIDPC('14d3', 10000000, 2026)).toBe(1250000)
  })
  it('14D3: IDPC = 12.5% para AT2027', () => {
    expect(calcIDPC('14d3', 10000000, 2027)).toBe(1250000)
  })
  it('14D3: IDPC = 15% para AT2028', () => {
    expect(calcIDPC('14d3', 10000000, 2028)).toBe(1500000)
  })
  it('14D3: IDPC = 25% para AT2029+', () => {
    expect(calcIDPC('14d3', 10000000, 2029)).toBe(2500000)
    expect(calcIDPC('14d3', 10000000, 2035)).toBe(2500000)
  })
  it('14D3: RLI negativa → IDPC = 0', () => {
    expect(calcIDPC('14d3', -5000000, 2026)).toBe(0)
  })
  it('14D3: RLI = 0 → IDPC = 0', () => {
    expect(calcIDPC('14d3', 0, 2026)).toBe(0)
  })

  // 14A: 27%
  it('14A: IDPC = 27%', () => {
    expect(calcIDPC('14a', 10000000, 2026)).toBe(2700000)
  })
  it('14A: RLI negativa → 0', () => {
    expect(calcIDPC('14a', -1000000)).toBe(0)
  })
})

// ─── tasaIDPC ───────────────────────────────────────────────────────
describe('tasaIDPC — Tasa IDPC por régimen y año', () => {
  it('14D8 = 0 siempre', () => expect(tasaIDPC('14d8')).toBe(0))
  it('14D3 2026 = 0.125', () => expect(tasaIDPC('14d3', 2026)).toBe(0.125))
  it('14D3 2028 = 0.15', () => expect(tasaIDPC('14d3', 2028)).toBe(0.15))
  it('14D3 2029 = 0.25', () => expect(tasaIDPC('14d3', 2029)).toBe(0.25))
  it('14A = 0.27', () => expect(tasaIDPC('14a')).toBe(0.27))
})

// ─── tasaPPM ────────────────────────────────────────────────────────
describe('tasaPPM — Tasa PPM (Circular N°53 SII + Ley 21.755)', () => {
  // 14D8 Transparente: tasas PERMANENTES (sin rebaja transitoria)
  it('14D8 2025 ≤50kUF → 0.2% (permanente)', () => expect(tasaPPM('14d8', 0, 2025)).toBe(0.002))
  it('14D8 2025 >50kUF → 0.5% (permanente)', () => expect(tasaPPM('14d8', 60000, 2025)).toBe(0.005))
  it('14D8 2026 ≤50kUF → 0.2% (permanente)', () => expect(tasaPPM('14d8', 0, 2026)).toBe(0.002))
  it('14D8 2028 ≤50kUF → 0.2% (permanente)', () => expect(tasaPPM('14d8', 0, 2028)).toBe(0.002))
  it('14D8 2028 >50kUF → 0.5% (permanente)', () => expect(tasaPPM('14d8', 60000, 2028)).toBe(0.005))
  it('14D8 2030 ≤50kUF → 0.2% (permanente)', () => expect(tasaPPM('14d8', 0, 2030)).toBe(0.002))

  // 14D3 ProPyme General: rebaja transitoria 2025-2027
  it('14D3 2025 ≤50kUF → 0.125% (rebaja transitoria)', () => expect(tasaPPM('14d3', 0, 2025)).toBe(0.00125))
  it('14D3 2027 ≤50kUF → 0.125% (rebaja transitoria)', () => expect(tasaPPM('14d3', 40000, 2027)).toBe(0.00125))
  it('14D3 2027 >50kUF → 0.25% (rebaja transitoria)', () => expect(tasaPPM('14d3', 60000, 2027)).toBe(0.0025))

  // 14D3 tasas permanentes desde 2028
  it('14D3 2028 ≤50kUF → 0.25% (permanente)', () => expect(tasaPPM('14d3', 0, 2028)).toBe(0.0025))
  it('14D3 2028 >50kUF → 0.50% (permanente)', () => expect(tasaPPM('14d3', 60000, 2028)).toBe(0.005))
  it('14D3 2029 ≤50kUF → 0.25% (permanente)', () => expect(tasaPPM('14d3', 0, 2029)).toBe(0.0025))

  // 14A siempre 1.5% referencial
  it('14A cualquier año → 1.5%', () => {
    expect(tasaPPM('14a', 0, 2025)).toBe(0.015)
    expect(tasaPPM('14a', 0, 2030)).toBe(0.015)
  })

  // Verificar que 14D8 ≠ 14D3 en período transitorio
  it('14D8 ≠ 14D3 en 2026 (regímenes diferenciados)', () => {
    expect(tasaPPM('14d8', 0, 2026)).not.toBe(tasaPPM('14d3', 0, 2026))
    expect(tasaPPM('14d8', 0, 2026)).toBe(0.002)    // permanente
    expect(tasaPPM('14d3', 0, 2026)).toBe(0.00125)   // rebaja transitoria
  })
})

// ─── calcPPM ────────────────────────────────────────────────────────
describe('calcPPM — Monto PPM mensual', () => {
  it('PPM 14D8 = ingresos × 0.2%', () => {
    expect(calcPPM('14d8', 1000000, 0, 2026)).toBe(2000) // 0.2% permanente
  })
  it('PPM 14D3 = ingresos × 0.125% (rebaja transitoria 2026)', () => {
    expect(calcPPM('14d3', 1000000, 0, 2026)).toBe(1250) // 0.125% rebajada
  })
  it('PPM con ingresos 0 = 0', () => {
    expect(calcPPM('14d8', 0, 0, 2026)).toBe(0)
  })
})

// ─── calcIGC ────────────────────────────────────────────────────────
describe('calcIGC — Impuesto Global Complementario (Art. 52 LIR)', () => {
  const UTM_DIC = 69542 // UTM diciembre 2025 aprox

  it('Renta 0 → IGC 0', () => {
    const r = calcIGC(0, UTM_DIC)
    expect(r.impuesto).toBe(0)
  })

  it('Renta en tramo exento (<13.5 UTA) → IGC 0', () => {
    const UTA = UTM_DIC * 12
    const renta = UTA * 10 // 10 UTA, dentro del tramo exento
    const r = calcIGC(renta, UTM_DIC)
    expect(r.impuesto).toBe(0)
    expect(r.tramo.tasa).toBe(0)
  })

  it('Renta en tramo 4% (13.5-30 UTA)', () => {
    const UTA = UTM_DIC * 12
    const renta = UTA * 20 // 20 UTA
    const r = calcIGC(renta, UTM_DIC)
    expect(r.tramo.tasa).toBe(0.04)
    expect(r.impuesto).toBeGreaterThan(0)
  })

  it('Renta alta en tramo 40% (>310 UTA)', () => {
    const UTA = UTM_DIC * 12
    const renta = UTA * 400 // 400 UTA
    const r = calcIGC(renta, UTM_DIC)
    expect(r.tramo.tasa).toBe(0.40)
    expect(r.impuesto).toBeGreaterThan(0)
  })

  it('Sin UTM → IGC 0', () => {
    const r = calcIGC(50000000, 0)
    expect(r.impuesto).toBe(0)
  })

  it('8 tramos en TRAMOS_IGC_UTA', () => {
    expect(TRAMOS_IGC_UTA.length).toBe(8)
  })
})

// ─── tasaRetencionHonorarios ────────────────────────────────────────
describe('tasaRetencionHonorarios — Ley 21.133', () => {
  it('2024 → 13.75%', () => expect(tasaRetencionHonorarios(2024)).toBe(0.1375))
  it('2025 → 14.5%', () => expect(tasaRetencionHonorarios(2025)).toBe(0.145))
  it('2026 → 15.25%', () => expect(tasaRetencionHonorarios(2026)).toBe(0.1525))
  it('2027 → 16%', () => expect(tasaRetencionHonorarios(2027)).toBe(0.16))
  it('2028 → 17% (definitiva)', () => expect(tasaRetencionHonorarios(2028)).toBe(0.17))
  it('2030 → 17% (se mantiene)', () => expect(tasaRetencionHonorarios(2030)).toBe(0.17))
})

// ─── calcCPP ────────────────────────────────────────────────────────
describe('calcCPP — Costo Promedio Ponderado (Art. 30 LIR)', () => {
  it('Caso normal: stock 100@$5000 + 50@$6000', () => {
    const cpp = calcCPP(100, 5000, 50, 6000)
    expect(cpp).toBe(Math.round((100 * 5000 + 50 * 6000) / 150))
  })

  it('Stock 0 + nuevas unidades', () => {
    const cpp = calcCPP(0, 0, 100, 3000)
    expect(cpp).toBe(3000)
  })

  it('Sin unidades nuevas → mantiene CPP', () => {
    const cpp = calcCPP(50, 4000, 0, 0)
    expect(cpp).toBe(4000)
  })

  it('Todo en 0 → retorna 0', () => {
    expect(calcCPP(0, 0, 0, 0)).toBe(0)
  })

  it('Unidades negativas protección → retorna 0', () => {
    expect(calcCPP(-10, 5000, 0, 0)).toBe(0)
  })
})

// ─── calcRAI ────────────────────────────────────────────────────────
describe('calcRAI — Registro de Rentas Afectas', () => {
  it('RAI normal: apertura 0, RLI positiva', () => {
    const r = calcRAI(10000000, 1250000, 3000000, 0)
    expect(r.raiCierre).toBe(10000000 - 1250000 - 3000000)
    expect(r.retiroAfecto).toBe(3000000)
  })

  it('Retiro mayor que utilidades disponibles', () => {
    const r = calcRAI(5000000, 625000, 10000000, 0)
    expect(r.retiroAfecto).toBe(4375000) // máx = rli - idpc
  })

  it('RLI negativa, no hay retiro afecto', () => {
    const r = calcRAI(-1000000, 0, 500000, 0)
    expect(r.retiroAfecto).toBe(0)
  })

  it('Con RAI apertura', () => {
    const r = calcRAI(5000000, 625000, 2000000, 3000000)
    expect(r.raiCierre).toBe(3000000 + 5000000 - 625000 - 2000000)
  })
})

// ─── calcSAC ────────────────────────────────────────────────────────
describe('calcSAC — Saldo Acumulado de Créditos', () => {
  it('14D3: sin restitución, 100% crédito', () => {
    const r = calcSAC('14d3', 1250000, 2000000, 5000000, 500000, 2026)
    expect(r.tipoCredito).toBe('sin_restitucion')
    expect(r.sacCierre).toBeGreaterThanOrEqual(0)
  })

  it('14A: con restitución, factor 65%', () => {
    const r = calcSAC('14a', 2700000, 3000000, 10000000, 1000000, 2026)
    expect(r.tipoCredito).toBe('con_restitucion')
    expect(r.factorCredito).toBe(0.65)
  })

  it('14D8: no aplica', () => {
    const r = calcSAC('14d8', 0, 0, 0, 0, 2026)
    expect(r.sacCierre).toBe(0)
    expect(r.creditoUsado).toBe(0)
  })
})

// ─── calcREX ────────────────────────────────────────────────────────
describe('calcREX — Registro de Rentas Exentas', () => {
  it('Retiros dentro de RAI → REX intacto', () => {
    const r = calcREX('14d3', 3000000, 3000000, 500000, 0)
    expect(r.retiroREX).toBe(0)
    expect(r.rexCierre).toBe(500000)
  })

  it('Retiros exceden RAI → se imputan a REX', () => {
    const r = calcREX('14d3', 5000000, 2000000, 1000000, 0)
    // exceso = 5000000 - 2000000 = 3000000, imputable a REX = min(3000000, 1000000) = 1000000
    expect(r.retiroREX).toBe(1000000)
    expect(r.rexCierre).toBe(0)
  })

  it('Con incremento REX', () => {
    const r = calcREX('14d3', 0, 0, 500000, 200000)
    expect(r.rexCierre).toBe(700000)
  })
})

// ─── calcArrastrePerdidas ───────────────────────────────────────────
describe('calcArrastrePerdidas — Art. 31 N°3 LIR', () => {
  it('Año con pérdida: acumula', () => {
    const r = calcArrastrePerdidas(-3000000, 0, 0)
    expect(r.hayPerdida).toBe(true)
    expect(r.nuevaPerdidaAcumulada).toBe(3000000)
    expect(r.rliDespuesAbsorcion).toBe(0)
  })

  it('Año con utilidad: absorbe pérdida', () => {
    const r = calcArrastrePerdidas(5000000, 2000000, 0)
    expect(r.hayPerdida).toBe(false)
    expect(r.perdidaAbsorbida).toBe(2000000)
    expect(r.rliDespuesAbsorcion).toBe(3000000)
    expect(r.nuevaPerdidaAcumulada).toBe(0)
  })

  it('Pérdida reajustada por IPC', () => {
    const r = calcArrastrePerdidas(10000000, 5000000, 0.045) // IPC 4.5%
    const perdidaReaj = Math.round(5000000 * 1.045) // 5225000
    expect(r.perdidaAbsorbida).toBe(perdidaReaj)
    expect(r.rliDespuesAbsorcion).toBe(10000000 - perdidaReaj)
  })

  it('Pérdida mayor que utilidad: queda remanente', () => {
    const r = calcArrastrePerdidas(2000000, 5000000, 0)
    expect(r.hayPerdida).toBe(false)
    expect(r.perdidaAbsorbida).toBe(2000000)
    expect(r.nuevaPerdidaAcumulada).toBe(3000000)
  })
})

// ─── calcCreditoArt33bis ────────────────────────────────────────────
describe('calcCreditoArt33bis — Crédito Inversión Activo Fijo', () => {
  const UTM_DIC = 69542

  it('4% del valor de adquisición', () => {
    const activos = [{ fechaAdquisicion: '2026-03-15', valorAdquisicion: 10000000 }]
    const credito = calcCreditoArt33bis(activos, 2026, UTM_DIC)
    expect(credito).toBe(400000) // 4% de 10M
  })

  it('Tope 500 UTM', () => {
    const activos = [{ fechaAdquisicion: '2026-01-10', valorAdquisicion: 2000000000 }] // 2 billones
    const credito = calcCreditoArt33bis(activos, 2026, UTM_DIC)
    expect(credito).toBe(Math.round(500 * UTM_DIC))
  })

  it('Solo activos del año en curso', () => {
    const activos = [
      { fechaAdquisicion: '2025-06-01', valorAdquisicion: 5000000 },
      { fechaAdquisicion: '2026-06-01', valorAdquisicion: 3000000 },
    ]
    const credito = calcCreditoArt33bis(activos, 2026, UTM_DIC)
    expect(credito).toBe(120000) // 4% de 3M solamente
  })

  it('Sin activos → 0', () => {
    expect(calcCreditoArt33bis([], 2026, UTM_DIC)).toBe(0)
  })

  it('Sin UTM → 0', () => {
    expect(calcCreditoArt33bis([{ fechaAdquisicion: '2026-01-01', valorAdquisicion: 5000000 }], 2026, 0)).toBe(0)
  })
})

// ─── calcCorreccionMonetaria ────────────────────────────────────────
describe('calcCorreccionMonetaria — Régimen 14D3', () => {
  it('Capital reajustado = capital × (1 + IPC)', () => {
    const r = calcCorreccionMonetaria(10000000, 0.045)
    expect(r.capitalReajustado).toBe(10450000)
    expect(r.reajuste).toBe(450000)
  })

  it('IPC 0 → sin cambio', () => {
    const r = calcCorreccionMonetaria(10000000, 0)
    expect(r.capitalReajustado).toBe(10000000)
    expect(r.reajuste).toBe(0)
  })

  it('Capital 0 → todo 0', () => {
    const r = calcCorreccionMonetaria(0, 0.05)
    expect(r.capitalReajustado).toBe(0)
  })
})

// ─── normalizarRegimen ──────────────────────────────────────────────
describe('normalizarRegimen — Migración claves legado', () => {
  it('"transparente" → "14d8"', () => expect(normalizarRegimen('transparente')).toBe('14d8'))
  it('"general" → "14d3"', () => expect(normalizarRegimen('general')).toBe('14d3'))
  it('"14d8" → "14d8"', () => expect(normalizarRegimen('14d8')).toBe('14d8'))
  it('"14a" → "14a"', () => expect(normalizarRegimen('14a')).toBe('14a'))
  it('null → "14d8" (default)', () => expect(normalizarRegimen(null)).toBe('14d8'))
  it('undefined → "14d8"', () => expect(normalizarRegimen(undefined)).toBe('14d8'))
})

// ─── factorCreditoIDPC ──────────────────────────────────────────────
describe('factorCreditoIDPC', () => {
  it('14D8 → 0 (no hay crédito)', () => expect(factorCreditoIDPC('14d8')).toBe(0))
  it('14D3 2026 → 0.142857 (12.5% / 87.5%)', () => {
    expect(factorCreditoIDPC('14d3', 2026)).toBeCloseTo(0.142857, 4)
  })
  it('14A → 0.65 (crédito parcial)', () => expect(factorCreditoIDPC('14a')).toBe(0.65))
})

// ─── recalcVentasMensuales ──────────────────────────────────────────
describe('recalcVentasMensuales', () => {
  it('Sin datos → 12 meses con valores 0', () => {
    const meses = recalcVentasMensuales([], [], '14d8', [], [])
    expect(meses.length).toBe(12)
    meses.forEach(m => {
      expect(m.ingresos).toBe(0)
      expect(m.egresos).toBe(0)
      expect(m.ivaDebito).toBe(0)
      expect(m.ppm).toBe(0)
    })
  })

  it('Venta completada suma ingresos e IVA', () => {
    const ventas = [{
      estado: 'completada', fecha: '2026-03-15',
      neto: 100000, ingresoNeto: 100000, ivaDebito: 19000,
      tipoDocumento: 'boleta',
    }]
    const meses = recalcVentasMensuales(ventas, [], '14d8', [], [], 2026)
    expect(meses[2].ingresos).toBe(100000) // Marzo = index 2
    expect(meses[2].ivaDebito).toBe(19000)
  })

  it('Importación recibida suma egresos e IVA crédito', () => {
    const imps = [{
      estado: 'recibido', fecha: '2026-01-20',
      totalCLP: 500000,
      aduana: { cif: 400000, ivaImp: 76000 },
    }]
    const meses = recalcVentasMensuales([], imps, '14d8', [], [], 2026)
    expect(meses[0].egresos).toBe(500000) // Enero
    expect(meses[0].ivaCredImportaciones).toBe(76000)
  })

  it('Honorarios se suman a egresos', () => {
    const honorarios = [{ fecha: '2026-06-10', monto: 300000 }]
    const meses = recalcVentasMensuales([], [], '14d8', [], honorarios, 2026)
    expect(meses[5].egresos).toBe(300000) // Junio
  })

  it('PPM se calcula correctamente (14D8 tasa permanente 0.2%)', () => {
    const ventas = [{
      estado: 'completada', fecha: '2026-01-15',
      neto: 1000000, ingresoNeto: 1000000, ivaDebito: 190000,
      tipoDocumento: 'boleta',
    }]
    const meses = recalcVentasMensuales(ventas, [], '14d8', [], [], 2026)
    // PPM = ingresos × 0.002 (tasa permanente 14D8)
    expect(meses[0].ppm).toBe(Math.round(1000000 * 0.002))
  })
})

// ─── formatCLP ──────────────────────────────────────────────────────
describe('formatCLP', () => {
  it('Formato positivo', () => expect(formatCLP(1500000)).toBe('$1.500.000'))
  it('Formato negativo', () => expect(formatCLP(-500000)).toBe('-$500.000'))
  it('Cero', () => expect(formatCLP(0)).toBe('$0'))
  it('NaN → $0', () => expect(formatCLP(NaN)).toBe('$0'))
  it('undefined → $0', () => expect(formatCLP(undefined)).toBe('$0'))
})

// ─── calcGastosOperativos ───────────────────────────────────────────
describe('calcGastosOperativos — Helper gastos operativos Art. 31', () => {
  it('retorna 0 con data vacía', () => {
    expect(calcGastosOperativos({})).toBe(0)
  })

  it('retorna 0 con array vacío', () => {
    expect(calcGastosOperativos({ gastos_operativos: [] })).toBe(0)
  })

  it('suma todos los gastos cuando soloDeducibles=false', () => {
    const data = {
      gastos_operativos: [
        { id: 1, monto: 100000, deducible: true },
        { id: 2, monto: 50000, deducible: false },
        { id: 3, monto: 75000, deducible: true },
      ],
    }
    expect(calcGastosOperativos(data)).toBe(225000)
  })

  it('solo suma deducibles cuando soloDeducibles=true', () => {
    const data = {
      gastos_operativos: [
        { id: 1, monto: 100000, deducible: true },
        { id: 2, monto: 50000, deducible: false },
        { id: 3, monto: 75000, deducible: true },
      ],
    }
    expect(calcGastosOperativos(data, { soloDeducibles: true })).toBe(175000)
  })

  it('trata deducible=undefined como deducible (default)', () => {
    const data = {
      gastos_operativos: [
        { id: 1, monto: 100000 },
        { id: 2, monto: 50000, deducible: false },
      ],
    }
    expect(calcGastosOperativos(data, { soloDeducibles: true })).toBe(100000)
  })

  it('ignora montos undefined/null', () => {
    const data = {
      gastos_operativos: [
        { id: 1, monto: undefined },
        { id: 2, monto: null },
        { id: 3, monto: 50000 },
      ],
    }
    expect(calcGastosOperativos(data)).toBe(50000)
  })
})
