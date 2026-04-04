export const MESES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
export const MESES_FULL = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

export const formatCLP = (n) => {
  if (n === undefined || n === null || isNaN(n)) return '$0'
  const abs = Math.abs(Math.round(n))
  return (n < 0 ? '-$' : '$') + abs.toLocaleString('de-DE')
}

export const pct = (n) => `${n >= 0 ? '+' : ''}${Number(n).toFixed(1)}%`

// ══════════════════════════════════════════════════════════════════════
// TASAS TRIBUTARIAS — AUDITADAS MARZO 2026
// Fuentes: Circular N°53 SII, Ley 21.210, Ley 21.755, Art. 14 LIR
// ══════════════════════════════════════════════════════════════════════

// Regímenes disponibles:
//   '14d8' = ProPyme Transparente (Art. 14D N°8) — empresa exenta IDPC
//   '14d3' = ProPyme General      (Art. 14D N°3) — IDPC 12,5% AT2026-2027
//   '14a'  = Semi-Integrado       (Art. 14A)      — IDPC 27%, restitución 35%
//
// MIGRACIÓN desde versiones anteriores:
//   'transparente' → '14d8'
//   'general'      → '14d3'

export const REGIMENES = {
  '14d8': { label: 'Pro-Pyme Transparente', labelCorto: '14D8', desc: 'Sin IDPC — utilidad tributa directo en IGC del dueño' },
  '14d3': { label: 'Pro-Pyme General',      labelCorto: '14D3', desc: 'IDPC 12,5% (AT2026-27) — dueño tributa sobre retiros' },
  '14a':  { label: 'Semi-Integrado',        labelCorto: '14A',  desc: 'IDPC 27% — crédito parcial 65% para el dueño' },
}

// Normaliza claves antiguas para retrocompatibilidad
export const normalizarRegimen = (r) => {
  if (r === 'transparente') return '14d8'
  if (r === 'general')      return '14d3'
  return r || '14d8'
}

// ─── TASA IDPC (Impuesto de Primera Categoría) ─────────────────────
// 14D8: exento (0%)
// 14D3: 12,5% AT2026-2027 (Ley 21.755 + Circular N°53), 15% AT2028, 25% definitiva (Ley 21.210)
// 14A:  27% (Art. 14A LIR)
export const calcIDPC = (regime, rli, año = new Date().getFullYear()) => {
  const r = normalizarRegimen(regime)
  if (r === '14d8') return 0
  if (r === '14d3') {
    const tasa = año <= 2027 ? 0.125 : año === 2028 ? 0.15 : 0.25
    return Math.round(Math.max(0, rli) * tasa)
  }
  if (r === '14a')  return Math.round(Math.max(0, rli) * 0.27)
  return 0
}

export const tasaIDPC = (regime, año = new Date().getFullYear()) => {
  const r = normalizarRegimen(regime)
  if (r === '14d8') return 0
  if (r === '14d3') return año <= 2027 ? 0.125 : año === 2028 ? 0.15 : 0.25
  if (r === '14a')  return 0.27
  return 0
}

// ─── FACTOR DE CRÉDITO IDPC para el dueño ─────────────────────────
// 14D3 AT2026-2027: factor = tasa / (1 - tasa) = 0,125/0,875 = 0,142857
// 14A:  crédito = IDPC × 65% (Art. 56 N°3 LIR — semi-integrado)
export const factorCreditoIDPC = (regime, año = new Date().getFullYear()) => {
  const r = normalizarRegimen(regime)
  if (r === '14d8') return 0
  if (r === '14d3') {
    const t = tasaIDPC('14d3', año)
    return t / (1 - t)  // 0,142857 para 12,5%
  }
  if (r === '14a')  return 0.65  // crédito parcial semi-integrado
  return 0
}

// ─── TASA PPM (Pago Provisional Mensual) ──────────────────────────
// Circular N°53 SII + Ley 21.755 + Art. 84 a) LIR
//
// ⚠ IMPORTANTE: 14D8 y 14D3 tienen tasas DISTINTAS.
//   La rebaja transitoria de Ley 21.755 aplica SOLO al N°3 letra D (14D3),
//   NO al N°8 (14D8), porque 14D8 no paga IDPC.
//
// 14D8 Transparente — tasas PERMANENTES (Art. 84 a) LIR, SII "Tipos de Regímenes"):
//   0,2% (≤50.000 UF ingresos anuales) / 0,5% (>50.000 UF)
//
// 14D3 ProPyme General — con rebaja transitoria (Ley 21.755 / Circular N°53):
//   AC 2025-2027 (rebajadas): 0,125% (≤50.000 UF) / 0,25% (>50.000 UF)
//   AC 2028+    (permanentes): 0,25%  (≤50.000 UF) / 0,50% (>50.000 UF)
//
// 14A Semi-Integrado — tasa referencial:
//   1,5% como estimación base (Art. 84 a) LIR).
//   En la práctica, el SII puede determinar una tasa distinta basada en
//   la relación IDPC/ingresos brutos del año anterior (Art. 84 a) inc. 2).
export const calcPPM = (regime, ingresosMes = 0, ingresosAnualesUF = 0, year = new Date().getFullYear()) => {
  const tasa = tasaPPM(regime, ingresosAnualesUF, year)
  return Math.round(ingresosMes * tasa)
}

export const tasaPPM = (regime, ingresosAnualesUF = 0, year = new Date().getFullYear()) => {
  const r = normalizarRegimen(regime)

  // 14D8 Transparente: tasas permanentes — SIN rebaja transitoria
  if (r === '14d8') {
    return ingresosAnualesUF > 50000 ? 0.005 : 0.002
  }

  // 14D3 ProPyme General: rebaja transitoria Ley 21.755 (AC 2025-2027)
  if (r === '14d3') {
    if (year >= 2025 && year <= 2027) {
      return ingresosAnualesUF > 50000 ? 0.0025 : 0.00125
    }
    // AC 2028+: tasas permanentes Art. 84 a) LIR
    return ingresosAnualesUF > 50000 ? 0.005 : 0.0025
  }

  // 14A Semi-Integrado: 1,5% referencial (variable por determinación SII)
  return 0.015
}

// ─── RAI (Registro de Rentas Afectas a Impuestos) ───────────────
// Art. 14 LIR — Solo aplica a 14D3 y 14A (no aplica a 14D8 Transparente)
// RAI controla las utilidades acumuladas pendientes de tributación con IGC
export const calcRAI = (rli, idpc, retiros, raiApertura = 0) => {
  const raiCierre = raiApertura + rli - idpc - retiros
  // retiroAfecto: parte del retiro que tributa con IGC (máx = utilidades disponibles en RAI)
  const utilidadesDisponibles = Math.max(0, raiApertura + rli - idpc)
  const retiroAfecto = Math.min(retiros, utilidadesDisponibles)
  return { raiApertura, raiCierre, retiroAfecto }
}

// ─── SAC (Saldo Acumulado de Créditos) ──────────────────────────
// Art. 14 LIR — Créditos IDPC acumulados disponibles para el dueño
// 14D3: 100% integrado (sin obligación de restitución)
// 14A:  65% crédito parcial (con obligación de restitución del 35%)
export const calcSAC = (regime, idpc, retiroAfecto, raiApertura, sacApertura = 0, year = new Date().getFullYear()) => {
  const r = normalizarRegimen(regime)
  // Créditos imputados proporcionalmente a los retiros afectos
  const creditoUsado = raiApertura > 0
    ? Math.round(sacApertura * (retiroAfecto / raiApertura))
    : 0
  const sacCierre = sacApertura + idpc - creditoUsado
  const tipoCredito = r === '14d3' ? 'sin_restitucion' : 'con_restitucion'
  const factor = factorCreditoIDPC(regime, year)
  return { sacApertura, sacCierre, creditoUsado, tipoCredito, factorCredito: factor }
}

// ─── REX (Registro de Rentas Exentas e Ingresos No Renta) ──────────
// Art. 14 LIR — Rentas que el dueño puede retirar sin tributar en IGC
// Incluye: ingresos no constitutivos de renta (INR), rentas exentas de IGC
// Orden de imputación de retiros: 1° RAI → 2° REX → 3° Capital
export const calcREX = (regime, retiros, retiroAfecto, rexApertura = 0, incrementoREX = 0) => {
  // Retiros imputados a REX: lo que excede RAI se imputa a REX (sin tributar)
  const retiroExcesoRAI = Math.max(0, retiros - retiroAfecto)
  const retiroREX = Math.min(retiroExcesoRAI, rexApertura + incrementoREX)
  const rexCierre = Math.max(0, rexApertura + incrementoREX - retiroREX)
  return { rexApertura, rexCierre, retiroREX, incrementoREX }
}

// ─── TASA RETENCIÓN HONORARIOS (Ley 21.133) ────────────────────────
// Tasa progresiva de retención para boletas de honorarios (Segunda Categoría)
// 2024: 13,75% · 2025: 14,5% · 2026: 15,25% · 2027: 16% · 2028+: 17%
export const tasaRetencionHonorarios = (año = new Date().getFullYear()) => {
  if (año <= 2024) return 0.1375
  if (año === 2025) return 0.145
  if (año === 2026) return 0.1525
  if (año === 2027) return 0.16
  return 0.17  // 2028+ definitiva
}

// ─── CPP (Costo Promedio Ponderado) — Art. 30 LIR ──────────────────
// Método estándar en Chile. LIFO prohibido (SII + NIC 2/IFRS).
// Una vez elegido, debe mantenerse mínimo 5 años comerciales.
export const calcCPP = (stockActual, cppActual, unidadesNuevas, costoUnitarioNuevo) => {
  const totalUnidades = (stockActual || 0) + (unidadesNuevas || 0)
  if (totalUnidades <= 0) return 0
  return Math.round(((stockActual || 0) * (cppActual || 0) + (unidadesNuevas || 0) * (costoUnitarioNuevo || 0)) / totalUnidades)
}

// ─── CORRECCIÓN MONETARIA SIMPLIFICADA (Art. 14D N°3 LIR) ───────────
// Para Pro-Pyme General: el capital propio tributario se reajusta por IPC anual.
// La corrección monetaria simplificada consiste en reajustar el capital propio
// al inicio del ejercicio por la variación del IPC entre inicio y cierre.
// Si el CPT reajustado > CPT nominal → se genera un cargo (aumento de RLI)
// Si el CPT reajustado < CPT nominal → se genera un abono (disminución de RLI)
export const calcCorreccionMonetaria = (capitalPropioInicio, ipcVariacion = 0) => {
  const reajuste = Math.round((capitalPropioInicio || 0) * ipcVariacion)
  return {
    capitalInicio: capitalPropioInicio || 0,
    ipcVariacion,
    reajuste,
    capitalReajustado: (capitalPropioInicio || 0) + reajuste,
  }
}

// ─── TRAMOS IGC (Impuesto Global Complementario) ──────────────────
// Art. 52 LIR — Tramos en UTA (Unidad Tributaria Anual = UTM dic × 12)
// Estos tramos son permanentes (última actualización: Ley 21.210)
// Se expresan en UTA, NO en CLP, por lo que son independientes del año
export const TRAMOS_IGC_UTA = [
  { desde: 0,    hasta: 13.5,     tasa: 0,     rebaja: 0     },  // Exento
  { desde: 13.5, hasta: 30,       tasa: 0.04,  rebaja: 0.54  },  // 4%
  { desde: 30,   hasta: 50,       tasa: 0.08,  rebaja: 1.74  },  // 8%
  { desde: 50,   hasta: 70,       tasa: 0.135, rebaja: 4.49  },  // 13.5%
  { desde: 70,   hasta: 90,       tasa: 0.23,  rebaja: 11.14 },  // 23%
  { desde: 90,   hasta: 120,      tasa: 0.304, rebaja: 17.80 },  // 30.4%
  { desde: 120,  hasta: 310,      tasa: 0.35,  rebaja: 23.32 },  // 35%
  { desde: 310,  hasta: Infinity, tasa: 0.40,  rebaja: 38.82 },  // 40%
]

// ─── Calcula IGC dado renta anual en CLP ─────────────────────────
// utmDic: UTM del mes de diciembre del año tributario declarado
export const calcIGC = (rentaAnualCLP, utmDic) => {
  if (!utmDic || !rentaAnualCLP) return { impuesto: 0, tramo: TRAMOS_IGC_UTA[0], rentaUTA: 0, UTA: 0 }
  const UTA       = utmDic * 12
  const rentaUTA  = rentaAnualCLP / UTA
  const tramo     = TRAMOS_IGC_UTA.find(t => rentaUTA >= t.desde && rentaUTA < t.hasta)
                    || TRAMOS_IGC_UTA[TRAMOS_IGC_UTA.length - 1]
  const impuesto  = Math.max(0, Math.round(rentaAnualCLP * tramo.tasa - tramo.rebaja * UTA))
  return { impuesto, tramo, rentaUTA, UTA }
}

// ─── DESCRIPCIÓN RÉGIMEN para UI ──────────────────────────────────
export const labelRegimen = (regime) => {
  const r = normalizarRegimen(regime)
  return REGIMENES[r]?.label || 'Régimen no definido'
}
export const labelCortaRegimen = (regime) => {
  const r = normalizarRegimen(regime)
  return REGIMENES[r]?.labelCorto || '?'
}

// ─── Recalcula ventas mensuales desde datos reales ────────────────
export const recalcVentasMensuales = (ventas_reg = [], importaciones = [], regime = '14d8', gastos_manuales = [], honorarios = [], year = new Date().getFullYear()) => {
  const r        = normalizarRegimen(regime)
  const ppmRate  = tasaPPM(r, 0, year)

  const meses = Array.from({ length: 12 }, (_, i) => ({
    mes: i + 1, ingresos: 0, egresos: 0,
    ivaDebito: 0, ivaCredito: 0,               // KEEP for backward compat
    ivaCredCompras: 0, ivaCredImportaciones: 0, // Split by source
    cantBoletas: 0, netoBoletas: 0, debitoBoletas: 0,         // Doc type ventas
    cantFacturas: 0, netoFacturas: 0, debitoFacturas: 0,      // Doc type ventas
    cantNCEmitidas: 0, netoNCEmitidas: 0, debitoNCEmitidas: 0, // Notas de crédito
    cantNDEmitidas: 0, netoNDEmitidas: 0, debitoNDEmitidas: 0, // Notas de débito
    cantImportacionesDIN: 0, netoCIFImportaciones: 0,          // Doc type compras
    utilidad: 0, ppm: 0,
  }))

  // Ventas completadas → ingresos, IVA débito + aggregation by tipoDocumento
  ;(ventas_reg || []).filter(v => v.estado === 'completada').forEach(v => {
    const mesIdx = new Date(v.fecha + 'T12:00:00').getMonth()
    if (mesIdx >= 0 && mesIdx < 12) {
      const m = meses[mesIdx]
      const neto = v.ingresoNeto || 0
      const iva  = v.ivaDebito   || 0
      m.ingresos  += neto
      m.ivaDebito += iva

      const tipo = v.tipoDocumento || 'boleta'
      if (tipo === 'factura') {
        m.cantFacturas  += 1
        m.netoFacturas  += neto
        m.debitoFacturas += iva
      } else if (tipo === 'nc_emitida') {
        m.cantNCEmitidas  += 1
        m.netoNCEmitidas  += neto
        m.debitoNCEmitidas += iva
      } else if (tipo === 'nd_emitida') {
        m.cantNDEmitidas  += 1
        m.netoNDEmitidas  += neto
        m.debitoNDEmitidas += iva
      } else {
        // 'boleta' (default)
        m.cantBoletas  += 1
        m.netoBoletas  += neto
        m.debitoBoletas += iva
      }
    }
  })

  // Importaciones recibidas → egresos, IVA crédito (solo si tiene DIN — importación formal)
  ;(importaciones || []).filter(i => i.estado === 'recibido').forEach(imp => {
    const mesIdx = new Date(imp.fecha + 'T12:00:00').getMonth()
    if (mesIdx >= 0 && mesIdx < 12) {
      const m = meses[mesIdx]
      m.egresos += imp.totalCLP || 0
      const ivaImp = imp.aduana?.ivaImp || 0

      if (imp.sinDIN) {
        // sinDIN: IVA no recuperable → gasto deducible (se suma a egresos)
        m.egresos += ivaImp
      } else {
        // Con DIN: IVA crédito fiscal recuperable
        m.ivaCredImportaciones += ivaImp
        m.cantImportacionesDIN += 1
        m.netoCIFImportaciones += imp.aduana?.cif || 0
      }
    }
  })

  // Gastos manuales → egresos
  ;(gastos_manuales || []).forEach(g => {
    const mesIdx = new Date(g.fecha + 'T12:00:00').getMonth()
    if (mesIdx >= 0 && mesIdx < 12) {
      meses[mesIdx].egresos += g.monto || 0
    }
  })

  // Honorarios pagados → egresos deducibles (monto bruto, Art. 31 N°1 LIR)
  ;(honorarios || []).forEach(h => {
    const mesIdx = new Date(h.fecha + 'T12:00:00').getMonth()
    if (mesIdx >= 0 && mesIdx < 12) {
      meses[mesIdx].egresos += h.monto || 0
    }
  })

  // Utilidad, PPM y ivaCredito backward-compat (sum of both sources)
  meses.forEach(m => {
    m.ivaCredito = m.ivaCredCompras + m.ivaCredImportaciones
    m.utilidad = m.ingresos - m.egresos
    m.ppm = Math.round(m.ingresos * ppmRate)
  })

  return meses
}

// ─── Arrastre de Pérdidas Tributarias (Art. 31 N°3 LIR) ──────────
// Las pérdidas tributarias se arrastran indefinidamente hasta su absorción total.
// Se reajustan por variación del IPC entre el cierre del ejercicio de la pérdida
// y el cierre del ejercicio en que se imputan.
export const calcArrastrePerdidas = (rliActual, perdidaAcumuladaAnterior = 0, ipcVariacion = 0) => {
  // Reajustar pérdida acumulada por IPC
  const perdidaReajustada = Math.round(perdidaAcumuladaAnterior * (1 + ipcVariacion))

  if (rliActual <= 0) {
    // Año con pérdida: se suma a la pérdida acumulada
    return {
      rliDespuesAbsorcion: 0,
      perdidaAbsorbida: 0,
      nuevaPerdidaAcumulada: perdidaReajustada + Math.abs(rliActual),
      hayPerdida: true,
    }
  }

  // Año con utilidad: se absorbe pérdida acumulada
  const absorcion = Math.min(rliActual, perdidaReajustada)
  return {
    rliDespuesAbsorcion: rliActual - absorcion,
    perdidaAbsorbida: absorcion,
    nuevaPerdidaAcumulada: Math.max(0, perdidaReajustada - rliActual),
    hayPerdida: false,
  }
}

// ─── Crédito Art. 33 bis — Inversión en Activo Fijo ──────────────
// Simplificación: calcula 4% fijo del valor de adquisición.
// Tope: 500 UTM de diciembre del año respectivo.
//
// ⚠ Limitaciones NO modeladas en esta implementación:
//   - Solo aplica a contribuyentes con renta efectiva y contabilidad completa
//   - El 4% es para ingresos anuales ≤ 25.000 UF; entre 25.000-100.000 UF
//     el crédito se reduce proporcionalmente (no modelado)
//   - No distingue activos nuevos vs usados (usados tienen restricciones)
//   - Condición de permanencia: el activo debe mantenerse mínimo 3 años
//     (Art. 33 bis inc. 3°), de lo contrario se pierde el crédito
//   - El crédito se aplica contra IDPC o IGC según régimen:
//     14D8: contra IGC del dueño | 14D3/14A: contra IDPC primero
//   - No modela el crédito del 6% para ingresos < 25.000 UF con
//     activos nuevos (beneficio adicional para micro/pequeña empresa)
export const calcCreditoArt33bis = (activosFijos = [], year, utmDic) => {
  if (!utmDic) return 0
  // Only assets acquired in the current year
  const adquisiciones = activosFijos.filter(a => {
    const yearAdq = new Date(a.fechaAdquisicion + 'T12:00:00').getFullYear()
    return yearAdq === year
  })
  const totalValor = adquisiciones.reduce((a, af) => a + (af.valorAdquisicion || 0), 0)
  const credito = Math.round(totalValor * 0.04)
  const maxCredito = Math.round(500 * utmDic)
  return Math.min(credito, maxCredito)
}

export const makeSampleData = (year) => {
  // Catálogo de productos de ejemplo con costos reales de importaciones previas
  const productos = [
    { id:1, nombre:'Audífonos Bluetooth TWS Pro', sku:'ELEC-001', stock:50, precioVenta:18990, categoria:'Electrónica',    alerta:false, stockMinimo:5,  costoCPP:5983, ultimoCostoTotal:5983, historial:[], proveedor:'Shenzhen Tech Co. Ltd' },
    { id:2, nombre:'Soporte Celular Auto 360°',   sku:'AUTO-001', stock:120,precioVenta:5990,  categoria:'Accesorios Auto',alerta:false, stockMinimo:5,  costoCPP:1532, ultimoCostoTotal:1532, historial:[], proveedor:'Guangzhou Accessories' },
    { id:3, nombre:'Cargador Inalámbrico 15W',    sku:'ELEC-002', stock:8,  precioVenta:14990, categoria:'Electrónica',    alerta:true,  stockMinimo:10, costoCPP:null, ultimoCostoTotal:null, historial:[], proveedor:'Yiwu Wholesale Ltd.' },
    { id:4, nombre:'Organizador Escritorio Bambú',sku:'HOGAR-001',stock:31, precioVenta:9990,  categoria:'Hogar',          alerta:false, stockMinimo:5,  costoCPP:null, ultimoCostoTotal:null, historial:[], proveedor:'' },
    { id:5, nombre:'Tira LED RGB 5m c/Control',   sku:'ILUM-001', stock:5,  precioVenta:7490,  categoria:'Iluminación',    alerta:true,  stockMinimo:8,  costoCPP:null, ultimoCostoTotal:null, historial:[], proveedor:'' },
  ]

  // Importaciones de ejemplo (2 recibidas con costos reales calculados)
  const importaciones = [
    { id:1, productoId:1, proveedor:'Shenzhen Tech Co. Ltd', plataforma:'Alibaba',    fecha:`${year}-02-15`, unidades:50,  moneda:'USD', precioUnitario:4.50, tipoCambio:950, flete:35, seguro:5, productoCLP:213750, fleteCLP:33250, seguroCLP:4750, aduanaCLP:47833, aduana:{adValorem:0, ivaImp:47833, cif:251750}, otrosCLP:0, totalCLP:299583, costoUnitario:5992, adValoremPct:0, aduanaAuto:true, estado:'recibido', notas:'' },
    { id:2, productoId:2, proveedor:'Guangzhou Accessories', plataforma:'AliExpress', fecha:`${year}-03-08`, unidades:120, moneda:'USD', precioUnitario:1.15, tipoCambio:960, flete:20, seguro:3, productoCLP:132480, fleteCLP:19200, seguroCLP:2880, aduanaCLP:29366, aduana:{adValorem:0, ivaImp:29366, cif:154560}, otrosCLP:0, totalCLP:183926, costoUnitario:1533, adValoremPct:0, aduanaAuto:true, estado:'recibido', notas:'' },
    { id:3, productoId:3, proveedor:'Yiwu Wholesale Ltd.',   plataforma:'Alibaba',    fecha:`${year}-04-20`, unidades:80,  moneda:'USD', precioUnitario:3.70, tipoCambio:945, flete:28, seguro:4, productoCLP:279720, fleteCLP:26460, seguroCLP:3780, aduanaCLP:58892, aduana:{adValorem:0, ivaImp:58892, cif:309960}, otrosCLP:0, totalCLP:368852, costoUnitario:4611, adValoremPct:0, aduanaAuto:true, estado:'en_transito', notas:'' },
  ]

  // Sin ventas registradas — el usuario las ingresa manualmente
  const ventas_reg = []

  // Ventas mensuales calculadas desde datos reales (sin inventar nada)
  const ventas = recalcVentasMensuales(ventas_reg, importaciones, '14d8')

  return {
    year,
    regime: '14d8',
    ventas,
    productos,
    importaciones,
    ventas_reg,
    transacciones: [],
    activos_fijos: [],
    perdida_acumulada: 0,
    changelog: [],
  }
}

export const NAV = [
  { id: 'dashboard',      label: 'Dashboard',          icon: 'LayoutDashboard', group: null },
  { id: 'inventario',     label: 'Inventario',          icon: 'Package',         group: 'Operaciones' },
  { id: 'importaciones',  label: 'Importaciones',       icon: 'Ship',            group: 'Operaciones' },
  { id: 'ventas',         label: 'Ventas',              icon: 'ShoppingCart',    group: 'Operaciones' },
  { id: 'libros',         label: 'Libro Ctas.',         icon: 'BookOpen',        group: 'Contabilidad' },
  { id: 'contabilidad',   label: 'Cont. General',       icon: 'Layers',          group: 'Contabilidad' },
  { id: 'f29',            label: 'Form. 29 — IVA',      icon: 'FileText',        group: 'Tributario' },
  { id: 'honorarios',     label: 'Honorarios',           icon: 'Users',           group: 'Tributario' },
  { id: 'calendario',     label: 'Calendario',          icon: 'Calendar',        group: 'Tributario' },
  { id: 'f22',            label: 'Form. 22 — Renta',    icon: 'FileText',        group: 'Tributario' },
  { id: 'igc_dueño',      label: 'IGC — Dueño EIRL',   icon: 'User',            group: 'Tributario' },
  { id: 'dj',             label: 'Decl. Juradas',       icon: 'FileText',        group: 'Tributario' },
  { id: 'rentabilidad',   label: 'Rentabilidad',        icon: 'TrendingUp',      group: 'Análisis' },
  { id: 'finanzas',       label: 'Mis Finanzas',        icon: 'Wallet',          group: 'Análisis' },
  { id: 'proyecciones',   label: 'Proyecciones',        icon: 'TrendingUp',      group: 'Análisis' },
  { id: 'gastos_op',      label: 'Gastos Operativos',   icon: 'Receipt',         group: 'Operaciones' },
  { id: 'activos_fijos',  label: 'Activos Fijos',       icon: 'Package',         group: 'Operaciones' },
  { id: 'plan_cuentas',   label: 'Plan de Cuentas',     icon: 'BookOpen',        group: 'Contabilidad' },
  { id: 'auditoria',      label: 'Auditoría',           icon: 'FileText',        group: 'Sistema' },
  { id: 'configuracion',  label: 'Configuración',       icon: 'Settings',        group: 'Sistema' },
]

export const MOD_INFO = {
  inventario: {
    label: 'Gestión de Inventario',
    desc: 'Control de stock, SKU automático, precios de compra/venta y alertas de reposición.',
    features: ['Alta/baja de productos con SKU', 'Control de stock y alertas de reposición', 'Precio en USD/CNY con conversión CLP', 'Historial de movimientos por producto'],
  },
  importaciones: {
    label: 'Gestión de Importaciones',
    desc: 'Registro completo de órdenes desde Alibaba/AliExpress con cálculo automático de aduana y costo total de internación por unidad.',
    features: ['Registro por proveedor y plataforma', 'Tipo de cambio USD/CLP automático', 'Cálculo automático aduana (TLC China 0% + IVA 19%)', 'Costo real por unidad importada (CLP)', 'Estados: Ordenado → En tránsito → Recibido'],
  },
  ventas: {
    label: 'Gestión de Ventas',
    desc: 'Registro de ventas con cálculo automático de comisiones ML, IVA débito y control de stock.',
    features: ['Registro ventas MercadoLibre', 'Comisión ML configurable por categoría', 'Cálculo automático IVA débito (19/119)', 'Historial ventas por producto/mes'],
  },
  libros: {
    label: 'Libro de Compras / Ventas',
    desc: 'Registro contable oficial de compras y ventas con IVA según normativa del SII.',
    features: ['Libro de Compras con IVA crédito', 'Libro de Ventas con IVA débito', 'Exportación formato SII', 'Cuadre automático de saldos'],
  },
  contabilidad: {
    label: 'Contabilidad General',
    desc: 'Balance, Estado de Resultados, Flujo de Caja y Gastos para los 3 regímenes tributarios.',
    features: ['Balance General', 'Estado de Resultados mensual/anual', 'Flujo de Caja real', 'Gastos manuales deducibles', 'IDPC según régimen (12,5% / 27% / 0%)'],
  },
  f29: {
    label: 'Formulario 29 — IVA Mensual',
    desc: 'Declaración mensual de IVA con cálculo automático y PPM correcto por régimen (Circ. N°53 SII).',
    features: ['IVA débito/crédito calculado automáticamente', 'PPM: 14D8 0,2% / 14D3 0,125% (AC2025-27) / 14A 1,5% — Circ. N°53 SII + Ley 21.755', 'Remanente arrastrado período anterior', 'Historial de declaraciones por mes', 'Guía paso a paso para sii.cl'],
  },
  f22: {
    label: 'Formulario 22 — Renta Anual Empresa',
    desc: '14D8: empresa no paga IDPC. 14D3: IDPC 12,5% (AT2026). 14A: IDPC 27% semi-integrado.',
    features: [
      '14D8 Transparente: RLI atribuida al dueño ($0 empresa)',
      '14D3 General: IDPC 12,5% (AT2026-2027) — crédito 100% para dueño',
      '14A Semi-integrado: IDPC 27% — crédito 65% para dueño',
      'Guía paso a paso para declarar en sii.cl',
    ],
  },
  igc_dueño: {
    label: 'IGC — F22 Personal del Dueño',
    desc: 'F22 personal del dueño. Base IGC según régimen. PPM abono automático. Tramos UTA 2026.',
    features: [
      '14D8: base IGC = 100% RLI atribuida por empresa',
      '14D3: base IGC = retiros + crédito IDPC total',
      '14A: base IGC = retiros + crédito IDPC 65%',
      'Tramos IGC en UTA (UTM dic 2025 × 12 = $834.504)',
      'Guía paso a paso para declarar en sii.cl',
    ],
  },
  rentabilidad: {
    label: 'Análisis de Rentabilidad',
    desc: 'Margen por producto, ROI por lote, punto de equilibrio y simulador de precios.',
    features: ['Margen bruto y neto por producto', 'ROI por lote de importación', 'Punto de equilibrio con barra de progreso', 'Simulador de precio mínimo de venta'],
  },
  finanzas: {
    label: 'Mis Finanzas — Dueño EIRL',
    desc: 'Retiro seguro anual calculado según régimen, IGC proyectado y separación de patrimonio.',
    features: ['Retiro máximo seguro = RLI × 80% − IGC − IVA pendiente', 'Semáforo retiro vs RLI', 'Proyección IGC a pagar en abril', 'Alerta separación de patrimonios'],
  },
  configuracion: {
    label: 'Configuración del Sistema',
    desc: 'Datos de empresa, 3 regímenes tributarios, exportar/importar BD y respaldos.',
    features: ['Datos empresa EIRL y RUT', 'Selector 3 regímenes: 14D8 / 14D3 / 14A', 'Tipo de cambio USD/CLP automático vía API', 'Exportar / importar base de datos completa'],
  },
  gastos_operativos: {
    label: 'Gastos Operativos',
    desc: 'Registro de gastos deducibles según Art. 31 LIR para el cálculo correcto del RLI.',
    features: ['Categorías: arriendo, servicios, transporte, insumos, marketing', 'Clasificación deducible/no deducible', 'Integración con F22 línea 107', 'Resumen mensual y anual'],
  },
}

// ── Categorías de gastos operativos (Art. 31 LIR) ─────────────────
export const CATEGORIAS_GASTOS = [
  { id: 'arriendo', label: 'Arriendo', deducible: true },
  { id: 'servicios', label: 'Servicios básicos', deducible: true },
  { id: 'transporte', label: 'Transporte y envíos', deducible: true },
  { id: 'insumos', label: 'Insumos y materiales', deducible: true },
  { id: 'marketing', label: 'Marketing y publicidad', deducible: true },
  { id: 'software', label: 'Software y herramientas', deducible: true },
  { id: 'contabilidad', label: 'Contabilidad y asesoría', deducible: true },
  { id: 'seguros', label: 'Seguros', deducible: true },
  { id: 'mantencion', label: 'Mantención', deducible: true },
  { id: 'otros', label: 'Otros gastos', deducible: true },
]

// ── Helper: sumar gastos operativos ──────────────────────────────
// soloDeducibles=true → para cálculos de RLI/impuestos (Art. 31 LIR)
// soloDeducibles=false → para flujo de caja (todo gasto efectivamente pagado)
export const calcGastosOperativos = (data, { soloDeducibles = false } = {}) => {
  const ops = data.gastos_operativos || []
  const filtrados = soloDeducibles ? ops.filter(g => g.deducible !== false) : ops
  return filtrados.reduce((a, g) => a + (g.monto || 0), 0)
}

// ── Arrastre de datos entre años ──────────────────────────────────
// Arrastra inventario (productos con stock) y remanente IVA del año anterior
export const carryOverYear = (prevYearData, newYear) => {
  const empty = {
    year: newYear,
    regime: prevYearData?.regime || '14d8',
    empresa: prevYearData?.empresa || {},
    ventas: Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, ingresos: 0, egresos: 0, ivaDebito: 0, ivaCredito: 0, utilidad: 0, ppm: 0 })),
    productos: [], importaciones: [], ventas_reg: [],
    gastos_manuales: [], gastos_operativos: [],
    honorarios: [], retiros_dueno: [],
    declaracionesF29: [], transacciones: [],
    activos_fijos: [], changelog: [],
  }

  if (!prevYearData) return empty

  // Arrastrar productos con stock
  const productos = (prevYearData.productos || []).map(p => ({
    ...p,
    // Mantener stock, CPP, nombre, SKU, categoría
    historial: [], // Resetear historial de movimientos del nuevo año
  }))
  empty.productos = productos

  // Arrastrar activos fijos (actualizando depreciación)
  empty.activos_fijos = (prevYearData.activos_fijos || []).map(a => ({ ...a }))

  // Arrastrar remanente IVA del último mes
  const lastMonth = (prevYearData.ventas || []).find(v => v.mes === 12)
  if (lastMonth) {
    const remanente = (lastMonth.ivaCredito || 0) - (lastMonth.ivaDebito || 0)
    if (remanente > 0) {
      empty.iva_remanente_anterior = remanente
    }
  }

  // Arrastrar pérdida tributaria acumulada
  if (prevYearData.perdida_acumulada) {
    empty.perdida_acumulada = prevYearData.perdida_acumulada
  }

  return empty
}
