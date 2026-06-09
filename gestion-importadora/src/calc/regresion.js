// ── Regresión lineal (mínimos cuadrados) para proyecciones ──────────────────
// Función pura extraída de Proyecciones.jsx.

export const linearReg = (points) => {
  const n = points.length
  if (n < 2) return { slope: 0, intercept: points[0]?.y || 0 }
  let sx = 0, sy = 0, sxy = 0, sxx = 0
  points.forEach(p => { sx += p.x; sy += p.y; sxy += p.x * p.y; sxx += p.x * p.x })
  const denom = n * sxx - sx * sx
  if (denom === 0) return { slope: 0, intercept: sy / n }
  const slope = (n * sxy - sx * sy) / denom
  const intercept = (sy - slope * sx) / n
  return { slope, intercept }
}

// Evalúa la recta de regresión en x.
export const proyectar = (reg, x) => reg.slope * x + reg.intercept
