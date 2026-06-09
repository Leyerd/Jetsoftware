// ══════════════════════════════════════════════════════════════════════
// EXPORTACIÓN PARA CONTADOR — Gestión Importadora
// Genera un PDF resumen con toda la información que necesita un contador
// ══════════════════════════════════════════════════════════════════════
import { jsPDF } from 'jspdf'
import { formatCLP, MESES_FULL, MESES } from '../constants.js'

function addWatermark(doc) {
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  doc.setFontSize(40)
  doc.setTextColor(220, 220, 220)
  doc.text('SIMULACIÓN', pageW / 2, pageH / 2, { align: 'center', angle: 45 })
}

function addPageNumber(doc, num) {
  const pageW = doc.internal.pageSize.getWidth()
  doc.setFontSize(8)
  doc.setTextColor(150)
  doc.text(`Página ${num}`, pageW - 14, doc.internal.pageSize.getHeight() - 8, { align: 'right' })
}

function addHeader(doc, empresa, title) {
  const pageW = doc.internal.pageSize.getWidth()
  doc.setFontSize(8)
  doc.setTextColor(120)
  doc.text('Gestión Importadora — Exportación para Contador', 14, 10)
  doc.text(`Generado: ${new Date().toLocaleDateString('es-CL')}`, pageW - 14, 10, { align: 'right' })
  doc.setDrawColor(200)
  doc.line(14, 13, pageW - 14, 13)

  let y = 18
  doc.setFontSize(9)
  doc.setTextColor(60)
  if (empresa.razonSocial) { doc.text(empresa.razonSocial, 14, y); y += 4 }
  if (empresa.rut) { doc.text(`RUT: ${empresa.rut}`, 14, y); y += 4 }

  doc.setFontSize(14)
  doc.setTextColor(20)
  doc.text(title, 14, y + 2)
  return y + 10
}

function simpleTable(doc, y, headers, rows, colWidths) {
  const startX = 14
  doc.setFontSize(8)

  // Header
  doc.setFillColor(240, 240, 240)
  doc.rect(startX, y - 3, colWidths.reduce((a, b) => a + b, 0), 6, 'F')
  doc.setTextColor(60)
  doc.setFont(undefined, 'bold')
  let x = startX
  headers.forEach((h, i) => { doc.text(h, x + 1, y); x += colWidths[i] })
  y += 6

  // Rows
  doc.setFont(undefined, 'normal')
  doc.setTextColor(30)
  rows.forEach(row => {
    if (y > 270) { doc.addPage(); y = 20 }
    x = startX
    row.forEach((cell, i) => { doc.text(String(cell ?? ''), x + 1, y); x += colWidths[i] })
    y += 5
  })
  return y
}

export function exportarParaContador({ data, currentYear, allData }) {
  const doc = new jsPDF('p', 'mm', 'a4')
  const empresa = data.empresa || {}
  let pageNum = 1

  // ── Página 1: Resumen General ──────────────────────────────
  let y = addHeader(doc, empresa, `Resumen Anual ${currentYear}`)
  addWatermark(doc)

  doc.setFontSize(10)
  doc.setTextColor(40)
  doc.text(`Régimen: ${data.regime === '14d8' ? 'Pro-Pyme Transparente (14D8)' : data.regime === '14d3' ? 'Pro-Pyme General (14D3)' : 'Semi-Integrado (14A)'}`, 14, y)
  y += 8

  // Resumen Ventas Anual
  const ventasMes = data.ventas || []
  const totalIngresos = ventasMes.reduce((a, v) => a + (v.ingresos || 0), 0)
  const totalIvaDebito = ventasMes.reduce((a, v) => a + (v.ivaDebito || 0), 0)
  const totalIvaCredito = ventasMes.reduce((a, v) => a + (v.ivaCredito || 0), 0)
  const totalPPM = ventasMes.reduce((a, v) => a + (v.ppm || 0), 0)

  doc.setFontSize(11)
  doc.setFont(undefined, 'bold')
  doc.text('Resumen Tributario Anual', 14, y); y += 6

  const summaryRows = [
    ['Ingresos brutos anuales', formatCLP(totalIngresos)],
    ['IVA Débito anual', formatCLP(totalIvaDebito)],
    ['IVA Crédito anual', formatCLP(totalIvaCredito)],
    ['IVA neto (a pagar)', formatCLP(totalIvaDebito - totalIvaCredito)],
    ['PPM acumulado', formatCLP(totalPPM)],
    ['Productos en catálogo', String((data.productos || []).length)],
    ['Ventas registradas', String((data.ventas_reg || []).length)],
    ['Importaciones', String((data.importaciones || []).length)],
  ]

  y = simpleTable(doc, y, ['Concepto', 'Valor'], summaryRows, [100, 60])
  y += 5

  // ── Página 2: Ventas Mensuales ─────────────────────────────
  doc.addPage(); pageNum++; addWatermark(doc)
  y = addHeader(doc, empresa, `Ventas Mensuales ${currentYear}`)

  const ventasHeaders = ['Mes', 'Ingresos', 'IVA Déb.', 'IVA Créd.', 'PPM', 'Utilidad']
  const ventasRows = ventasMes.map(v => [
    MESES[(v.mes || 1) - 1],
    formatCLP(v.ingresos || 0),
    formatCLP(v.ivaDebito || 0),
    formatCLP(v.ivaCredito || 0),
    formatCLP(v.ppm || 0),
    formatCLP(v.utilidad || 0),
  ])
  y = simpleTable(doc, y, ventasHeaders, ventasRows, [22, 30, 30, 30, 30, 30])

  // ── Página 3: Balance de Inventario ────────────────────────
  if ((data.productos || []).length > 0) {
    doc.addPage(); pageNum++; addWatermark(doc)
    y = addHeader(doc, empresa, `Inventario ${currentYear}`)

    const prodHeaders = ['SKU', 'Producto', 'Stock', 'CPP', 'Valor Stock']
    const prodRows = (data.productos || []).map(p => [
      p.sku || '',
      (p.nombre || '').substring(0, 25),
      String(p.stockActual || p.stock || 0),
      formatCLP(p.costoCPP || 0),
      formatCLP((p.costoCPP || 0) * (p.stockActual || p.stock || 0)),
    ])
    y = simpleTable(doc, y, prodHeaders, prodRows, [25, 55, 18, 35, 35])
  }

  // ── Página 4: Declaraciones F29 ────────────────────────────
  const f29s = (data.declaracionesF29 || []).filter(d => d.bloqueado)
  if (f29s.length > 0) {
    doc.addPage(); pageNum++; addWatermark(doc)
    y = addHeader(doc, empresa, `Declaraciones F29 — ${currentYear}`)

    const f29Headers = ['Mes', 'IVA Débito', 'IVA Crédito', 'PPM', 'Total a pagar', 'Pagada']
    const f29Rows = f29s.map(d => [
      MESES[(d.mes || 1) - 1],
      formatCLP(d.ivaDebito || 0),
      formatCLP(d.ivaCredito || 0),
      formatCLP(d.ppm || 0),
      formatCLP((d.ivaDebito || 0) - (d.ivaCredito || 0) + (d.ppm || 0)),
      d.pagada ? 'Sí' : 'No',
    ])
    y = simpleTable(doc, y, f29Headers, f29Rows, [22, 28, 28, 28, 33, 18])
  }

  // Footer disclaimer
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    addPageNumber(doc, i)
    doc.setFontSize(7)
    doc.setTextColor(160)
    doc.text('SIMULACIÓN — Este documento no es oficial. Sujeto a revisión del contador.', 14, doc.internal.pageSize.getHeight() - 8)
  }

  doc.save(`gestion-importadora-contador-${currentYear}.pdf`)
}
