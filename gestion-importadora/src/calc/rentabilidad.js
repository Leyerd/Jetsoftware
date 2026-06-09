// ── Indicadores de rentabilidad ─────────────────────────────────────────────
// Funciones puras extraídas de Rentabilidad.jsx.

// Margen bruto en % = (ingresos - costo) / ingresos × 100
export const margenBruto = (ingresosNetos, costoTotal) =>
  ingresosNetos > 0 ? ((ingresosNetos - costoTotal) / ingresosNetos) * 100 : 0

// ROI en % = (ingreso - costo) / costo × 100
export const roi = (ingresoReal, costoLote) =>
  costoLote > 0 ? ((ingresoReal - costoLote) / costoLote) * 100 : 0

// Valorización de inventario = stock × costo de referencia (CPP o último costo)
export const valorizacionInventario = (stock, costoRef) =>
  (stock || 0) * (costoRef || 0)

// Precio mínimo para alcanzar un margen objetivo descontando la comisión.
// precio × (1 - comisión) × (1 - margenObjetivo)  ≥  costoUnit
// margenObjetivo por defecto 0.20 (20%).
export const precioMinimoMargen = (costoUnit, comisionPct, margenObjetivo = 0.20) =>
  costoUnit > 0 && comisionPct < 100
    ? Math.ceil(costoUnit / ((1 - comisionPct / 100) * (1 - margenObjetivo)))
    : 0
