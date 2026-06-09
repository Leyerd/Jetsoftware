// ══════════════════════════════════════════════════════════════════════
// UTILIDADES CSV — Gestión Importadora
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

// ─── Libro Electrónico de Ventas (formato SII) ────────────────────
// Columnas: Tipo DTE, N° Documento, Fecha, RUT Cliente, Razón Social, Neto, IVA, Total
export const generateLibroVentasSII = (ventas, mes, año) => {
  const headers = ['Tipo DTE', 'N° Documento', 'Fecha Docto.', 'RUT Cliente', 'Razón Social', 'Monto Neto', 'IVA', 'Monto Total']
  const ventasMes = ventas.filter(v => {
    const d = new Date(v.fecha + 'T12:00:00')
    return d.getMonth() + 1 === mes && d.getFullYear() === año && v.estado !== 'devuelta'
  })

  const rows = ventasMes.map((v, i) => {
    const total = (v.precioVenta || 0) * (v.unidades || 1)
    const iva = Math.round(total * 19 / 119)
    const neto = total - iva
    const tipo = (v.tipoDocumento === 'factura') ? '33' : (v.tipoDocumento === 'nota_credito') ? '61' : '39' // 39=boleta, 33=factura, 61=NC
    return [tipo, v.nroOrden || String(i + 1), v.fecha || '', '', 'Consumidor Final', neto, iva, total]
  })

  // Totales
  const totNeto = rows.reduce((a, r) => a + (r[5] || 0), 0)
  const totIva = rows.reduce((a, r) => a + (r[6] || 0), 0)
  const totTotal = rows.reduce((a, r) => a + (r[7] || 0), 0)
  rows.push(['', '', '', '', 'TOTALES', totNeto, totIva, totTotal])

  return generateCSV(headers, rows)
}

// ─── Libro Electrónico de Compras (formato SII) ───────────────────
// Columnas: Tipo DTE, N° Documento, Fecha, RUT Proveedor, Razón Social, Neto, IVA, Total
export const generateLibroComprasSII = (importaciones, gastos, mes, año) => {
  const headers = ['Tipo DTE', 'N° Documento', 'Fecha Docto.', 'RUT Proveedor', 'Razón Social/Proveedor', 'Monto Neto', 'IVA', 'Monto Total']
  const rows = []

  // Importaciones del mes
  const impMes = (importaciones || []).filter(imp => {
    const d = new Date((imp.fecha || '') + 'T12:00:00')
    return d.getMonth() + 1 === mes && d.getFullYear() === año
  })

  impMes.forEach((imp, i) => {
    const cifArancel = (imp.totalCLP || 0) - (imp.ivaImport || 0)
    const iva = imp.ivaImport || Math.round(cifArancel * 0.19)
    rows.push(['DIN', imp.din || String(i + 1), imp.fecha || '', '', imp.proveedor || 'Proveedor Importación', cifArancel, iva, cifArancel + iva])
  })

  // Gastos con factura del mes
  const gastosMes = (gastos || []).filter(g => {
    const d = new Date((g.fecha || '') + 'T12:00:00')
    return d.getMonth() + 1 === mes && d.getFullYear() === año && g.tipoDoc
  })

  gastosMes.forEach(g => {
    const total = g.monto || 0
    const iva = g.tieneIva ? Math.round(total * 19 / 119) : 0
    const neto = total - iva
    rows.push([g.tipoDoc || '33', g.nroDoc || '', g.fecha || '', g.rutProveedor || '', g.proveedor || g.concepto || '', neto, iva, total])
  })

  // Totales
  const totNeto = rows.reduce((a, r) => a + (r[5] || 0), 0)
  const totIva = rows.reduce((a, r) => a + (r[6] || 0), 0)
  const totTotal = rows.reduce((a, r) => a + (r[7] || 0), 0)
  rows.push(['', '', '', '', 'TOTALES', totNeto, totIva, totTotal])

  return generateCSV(headers, rows)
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
