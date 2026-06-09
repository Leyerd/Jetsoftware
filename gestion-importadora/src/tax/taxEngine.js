// ══════════════════════════════════════════════════════════════════════
// MOTOR TRIBUTARIO — Wrapper sobre constants.js consumiendo taxParams
//
// Re-exporta funciones de calculo con firmas identicas a constants.js.
// Centraliza acceso a parametros versionados por año.
// ══════════════════════════════════════════════════════════════════════

export { getParam, getParamsForYear, getConfiguredYears } from './taxParams.js'

// Re-export todo de constants.js para conveniencia
export {
  calcIDPC,
  tasaIDPC,
  factorCreditoIDPC,
  calcPPM,
  tasaPPM,
  tasaRetencionHonorarios,
  calcIGC,
  calcCPP,
  calcRAI,
  calcSAC,
  calcREX,
  calcCorreccionMonetaria,
  calcArrastrePerdidas,
  calcCreditoArt33bis,
  calcGastosOperativos,
  recalcVentasMensuales,
  normalizarRegimen,
  REGIMENES,
  TRAMOS_IGC_UTA,
  CATEGORIAS_GASTOS,
} from '../constants.js'
