// ── Depreciación de activos fijos (Art. 31 N°5 LIR) ─────────────────────────
// Métodos: 'normal' (lineal), 'acelerada' (vida útil / 3) e 'instantánea' (100%).
// Función pura extraída de ActivosFijos.jsx para poder testearla.

export const calcDepreciacion = (activo, currentYear) => {
  const val  = activo.valorAdquisicion || 0
  const vida = activo.vidaUtilAnos || 1
  const met  = activo.metodoDepreciacion || 'normal'
  const yearAdq = new Date(activo.fechaAdquisicion + 'T12:00:00').getFullYear()
  const anosTranscurridos = Math.max(0, currentYear - yearAdq)
  const adquirido = currentYear >= yearAdq

  let depAnual, depAcumulada
  if (met === 'instantanea') {
    // Gasto inmediato: 100% del valor se deprecia en el año de adquisición.
    depAnual = val
    depAcumulada = adquirido ? val : 0
  } else {
    depAnual = met === 'acelerada'
      ? Math.ceil(val / Math.max(1, Math.floor(vida / 3)))
      : Math.ceil(val / vida)
    depAcumulada = Math.min(val, depAnual * anosTranscurridos)
  }

  const valorLibro = val - depAcumulada
  const totalmenteDepreciado = valorLibro <= 0

  return { depAnual, depAcumulada, valorLibro, anosTranscurridos, totalmenteDepreciado }
}
