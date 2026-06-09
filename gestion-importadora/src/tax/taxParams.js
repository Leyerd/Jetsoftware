// ══════════════════════════════════════════════════════════════════════
// TABLA DECLARATIVA DE PARAMETROS TRIBUTARIOS — VERSIONADA POR AÑO
// Fuentes: Circular N°53 SII, Ley 21.210, Ley 21.755, Art. 14 LIR, Ley 21.133
//
// Para agregar un nuevo año tributario: solo agrega una nueva entrada
// con las tasas vigentes. No es necesario modificar funciones de calculo.
// ══════════════════════════════════════════════════════════════════════

const TAX_PARAMS = {
  // ── AT 2024 y anteriores ────────────────────────────────
  2024: {
    idpc_14d8: 0,
    idpc_14d3: 0.125,
    idpc_14a:  0.27,
    ppm_14d8_low:  0.002,
    ppm_14d8_high: 0.005,
    ppm_14d3_low:  0.00125,
    ppm_14d3_high: 0.0025,
    ppm_14a: 0.015,
    credito_14a: 0.65,
    retencion_honorarios: 0.1375,
  },

  // ── AT 2025 ─────────────────────────────────────────────
  2025: {
    // IDPC (Art. 14 LIR)
    idpc_14d8: 0,
    idpc_14d3: 0.125,   // Ley 21.755 transitoria
    idpc_14a:  0.27,

    // PPM 14D8 (Art. 84a LIR — permanentes)
    ppm_14d8_low:  0.002,   // <= 50.000 UF
    ppm_14d8_high: 0.005,   // >  50.000 UF

    // PPM 14D3 (Ley 21.755 / Circ. N°53 — rebajadas)
    ppm_14d3_low:  0.00125, // <= 50.000 UF
    ppm_14d3_high: 0.0025,  // >  50.000 UF

    // PPM 14A (Art. 84a LIR — referencial)
    ppm_14a: 0.015,

    // Credito 14A (Art. 56 N°3 LIR)
    credito_14a: 0.65,

    // Retencion honorarios (Ley 21.133)
    retencion_honorarios: 0.145,
  },

  // ── AT 2026 ─────────────────────────────────────────────
  2026: {
    idpc_14d8: 0,
    idpc_14d3: 0.125,
    idpc_14a:  0.27,
    ppm_14d8_low:  0.002,
    ppm_14d8_high: 0.005,
    ppm_14d3_low:  0.00125,
    ppm_14d3_high: 0.0025,
    ppm_14a: 0.015,
    credito_14a: 0.65,
    retencion_honorarios: 0.1525,
  },

  // ── AT 2027 ─────────────────────────────────────────────
  2027: {
    idpc_14d8: 0,
    idpc_14d3: 0.125,
    idpc_14a:  0.27,
    ppm_14d8_low:  0.002,
    ppm_14d8_high: 0.005,
    ppm_14d3_low:  0.00125,
    ppm_14d3_high: 0.0025,
    ppm_14a: 0.015,
    credito_14a: 0.65,
    retencion_honorarios: 0.16,
  },

  // ── AT 2028 (transicion) ────────────────────────────────
  2028: {
    idpc_14d8: 0,
    idpc_14d3: 0.15,     // Transicion Ley 21.210
    idpc_14a:  0.27,
    ppm_14d8_low:  0.002,
    ppm_14d8_high: 0.005,
    ppm_14d3_low:  0.0025,  // Tasas permanentes Art. 84a
    ppm_14d3_high: 0.005,
    ppm_14a: 0.015,
    credito_14a: 0.65,
    retencion_honorarios: 0.17,
  },

  // ── AT 2029+ (definitivas) ──────────────────────────────
  default: {
    idpc_14d8: 0,
    idpc_14d3: 0.25,     // Ley 21.210 definitiva
    idpc_14a:  0.27,
    ppm_14d8_low:  0.002,
    ppm_14d8_high: 0.005,
    ppm_14d3_low:  0.0025,
    ppm_14d3_high: 0.005,
    ppm_14a: 0.015,
    credito_14a: 0.65,
    retencion_honorarios: 0.17,
  },
}

// Obtiene un parametro para un año dado.
// Resolucion: año exacto → si año < minimo configurado usa el minimo → sino usa default
export const getParam = (year, key) => {
  // Año exacto configurado
  if (TAX_PARAMS[year]) return TAX_PARAMS[year][key] ?? TAX_PARAMS.default[key]

  // Para años anteriores al minimo configurado, usar el mas antiguo
  const configuredYears = Object.keys(TAX_PARAMS).filter(k => k !== 'default').map(Number).sort((a, b) => a - b)
  const minYear = configuredYears[0]
  if (minYear && year < minYear) return TAX_PARAMS[minYear][key] ?? TAX_PARAMS.default[key]

  // Para años posteriores al maximo configurado, usar default (tasas definitivas)
  return TAX_PARAMS.default[key]
}

// Obtiene todos los parametros para un año
export const getParamsForYear = (year) => {
  return { ...TAX_PARAMS.default, ...(TAX_PARAMS[year] || {}) }
}

// Lista años explicitamente configurados (para UI/tests)
export const getConfiguredYears = () => {
  return Object.keys(TAX_PARAMS).filter(k => k !== 'default').map(Number).sort((a, b) => a - b)
}

// ¿El año tiene parámetros tributarios propios configurados?
export const isYearConfigured = (year) => Boolean(TAX_PARAMS[year])

// Estado de los parámetros para un año — permite avisar en la UI cuando se
// están usando valores provisionales (extrapolados) en vez de oficiales.
export const getYearParamStatus = (year) => {
  if (TAX_PARAMS[year]) return { configured: true, source: 'exacto', ref: year }
  const ys = getConfiguredYears()
  if (ys.length === 0) return { configured: false, source: 'default', ref: null }
  if (year < ys[0]) return { configured: false, source: 'historico', ref: ys[0] }
  return { configured: false, source: 'default', ref: ys[ys.length - 1] }
}

export default TAX_PARAMS
