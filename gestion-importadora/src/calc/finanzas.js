// ── Retiro seguro del dueño (EIRL) ──────────────────────────────────────────
// Funciones puras extraídas de Finanzas.jsx. La idea: el dueño solo debería
// retirar lo que queda tras reservar el 20% de colchón y los impuestos.

// Retiro seguro mensual = 80% de la utilidad del mes − IVA pendiente del mes.
export const retiroSeguroMes = (utilidadMes, ivaPendienteMes) =>
  Math.max(0, Math.round((utilidadMes || 0) * 0.80 - (ivaPendienteMes || 0)))

// Retiro seguro anual = 80% de la RLI − IGC proyectado − IVA total pendiente.
export const retiroSeguroAnual = (rli, igcProyectado, ivaTotalPendiente) =>
  Math.max(0, Math.round((rli || 0) * 0.80 - (igcProyectado || 0) - (ivaTotalPendiente || 0)))

// Lo que aún se puede retirar = retiro seguro anual − ya retirado.
export const disponibleRetiro = (retiroSeguroAnualVal, totalRetirado) =>
  Math.max(0, (retiroSeguroAnualVal || 0) - (totalRetirado || 0))

// Semáforo de retiros según el ratio retirado / RLI.
// verde < 80% ≤ amarillo ≤ 100% < rojo
export const semaforoRetiro = (totalRetirado, rli) => {
  const ratio = rli > 0 ? (totalRetirado / rli) : 0
  return ratio > 1 ? 'rojo' : ratio > 0.8 ? 'amarillo' : 'verde'
}
