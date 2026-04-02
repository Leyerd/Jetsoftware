// ══════════════════════════════════════════════════════════════════════
// UTILIDADES DE VALIDACIÓN — Jet Manager
// Validación centralizada para formularios, RUT y datos
// ══════════════════════════════════════════════════════════════════════

// ─── Validación numérica genérica ───────────────────────────────────
// Retorna { valid, value, error }
export const validateNumber = (value, opts = {}) => {
  const { min, max, required = false, integer = false, label = 'Este campo' } = opts
  const raw = String(value).trim()

  if (raw === '' || raw === null || raw === undefined) {
    if (required) return { valid: false, value: 0, error: `${label} es obligatorio` }
    return { valid: true, value: 0, error: null }
  }

  const parsed = integer ? parseInt(raw, 10) : parseFloat(raw)

  if (isNaN(parsed)) {
    return { valid: false, value: 0, error: `${label} debe ser un número válido` }
  }

  if (integer && !Number.isInteger(parsed)) {
    return { valid: false, value: 0, error: `${label} debe ser un número entero` }
  }

  if (min !== undefined && parsed < min) {
    return { valid: false, value: parsed, error: `${label} no puede ser menor a ${min}` }
  }

  if (max !== undefined && parsed > max) {
    return { valid: false, value: parsed, error: `${label} no puede ser mayor a ${max}` }
  }

  return { valid: true, value: parsed, error: null }
}

// ─── Validación de campo requerido ──────────────────────────────────
export const validateRequired = (value, label = 'Este campo') => {
  const trimmed = String(value || '').trim()
  if (!trimmed) return { valid: false, error: `${label} es obligatorio` }
  return { valid: true, error: null }
}

// ─── Validación de email ────────────────────────────────────────────
export const validateEmail = (email) => {
  if (!email || !email.trim()) return { valid: true, error: null }
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!regex.test(email.trim())) return { valid: false, error: 'Email no válido' }
  return { valid: true, error: null }
}

// ─── Validación de rango de fecha ───────────────────────────────────
export const validateDateRange = (date, minDate, maxDate) => {
  if (!date) return { valid: true, error: null }
  const d = new Date(date + 'T12:00:00')
  if (isNaN(d.getTime())) return { valid: false, error: 'Fecha no válida' }
  if (minDate && d < new Date(minDate + 'T00:00:00')) return { valid: false, error: `Fecha mínima: ${minDate}` }
  if (maxDate && d > new Date(maxDate + 'T23:59:59')) return { valid: false, error: `Fecha máxima: ${maxDate}` }
  return { valid: true, error: null }
}

// ─── Validación de RUT chileno (Módulo 11) ──────────────────────────
// Verifica dígito verificador según algoritmo oficial del SII
export const validarRUT = (rut) => {
  if (!rut) return { valid: false, error: 'RUT es obligatorio', formatted: '' }

  // Limpiar: solo números y K
  const clean = String(rut).replace(/[^0-9kK]/g, '').toUpperCase()

  if (clean.length < 2) return { valid: false, error: 'RUT demasiado corto', formatted: clean }

  const body = clean.slice(0, -1)
  const dvProvided = clean.slice(-1)

  // El cuerpo debe ser numérico
  if (!/^\d+$/.test(body)) return { valid: false, error: 'RUT contiene caracteres inválidos', formatted: clean }

  // Rango válido de RUT: mínimo 1.000.000 para personas, empresas desde ~50.000.000
  const bodyNum = parseInt(body, 10)
  if (bodyNum < 1000000) return { valid: false, error: 'RUT fuera de rango válido', formatted: formatRUT(clean) }

  // Algoritmo módulo 11
  let sum = 0
  let multiplier = 2
  for (let i = body.length - 1; i >= 0; i--) {
    sum += parseInt(body[i], 10) * multiplier
    multiplier = multiplier === 7 ? 2 : multiplier + 1
  }
  const remainder = 11 - (sum % 11)
  let dvExpected
  if (remainder === 11) dvExpected = '0'
  else if (remainder === 10) dvExpected = 'K'
  else dvExpected = String(remainder)

  if (dvProvided !== dvExpected) {
    return { valid: false, error: `Dígito verificador incorrecto (esperado: ${dvExpected})`, formatted: formatRUT(clean) }
  }

  return { valid: true, error: null, formatted: formatRUT(clean) }
}

// ─── Formato RUT chileno (XX.XXX.XXX-D) ────────────────────────────
export const formatRUT = (rut) => {
  const clean = String(rut || '').replace(/[^0-9kK]/g, '').toUpperCase()
  if (clean.length < 2) return clean
  const body = clean.slice(0, -1)
  const dv   = clean.slice(-1)
  return body.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + dv
}

// ─── Estilos de error para campos ───────────────────────────────────
// Uso: aplicar al style del input cuando hay error
export const errorBorderStyle = (hasError) => hasError ? { borderColor: '#ef4444' } : {}

// Componente inline de mensaje de error (para usar en JSX)
// Uso: {error && <ErrorMsg msg={error} />}
export const errorMsgStyle = { fontSize: 10.5, color: '#ef4444', marginTop: 3 }
