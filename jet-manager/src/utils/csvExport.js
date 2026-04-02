// ══════════════════════════════════════════════════════════════════════
// UTILIDADES CSV — Jet Manager
// Generación de archivos CSV para Libros SII, DJ 1879, DJ 1947
// ══════════════════════════════════════════════════════════════════════

// ─── Generar string CSV con escape correcto ─────────────────────────
export const generateCSV = (headers, rows, separator = ';') => {
  const escape = (val) => {
    const str = String(val ?? '')
    // Si contiene separador, comillas o salto de línea, envolver en comillas
    if (str.includes(separator) || str.includes('"') || str.includes('\n')) {
      return '"' + str.replace(/"/g, '""') + '"'
    }
    return str
  }

  const lines = [
    headers.map(escape).join(separator),
    ...rows.map(row => row.map(escape).join(separator)),
  ]

  return lines.join('\r\n')
}

// ─── Descargar CSV como archivo ─────────────────────────────────────
export const downloadCSV = (content, filename) => {
  // BOM para que Excel reconozca UTF-8 correctamente
  const bom = '\uFEFF'
  const blob = new Blob([bom + content], { type: 'text/csv;charset=utf-8' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href     = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
