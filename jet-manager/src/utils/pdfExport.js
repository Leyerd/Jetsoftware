// ══════════════════════════════════════════════════════════════════════
// UTILIDADES PDF — Jet Manager
// Generación de documentos PDF para F29, F22 y reportes
// Usa jsPDF (A4, orientación portrait)
// ══════════════════════════════════════════════════════════════��═══════
import { jsPDF } from 'jspdf'

// ─── Crear instancia PDF base con header ─────���──────────────────────
export const createJetPDF = ({ title, subtitle, empresa = {}, year }) => {
  const doc = new jsPDF('p', 'mm', 'a4')
  const pageW = doc.internal.pageSize.getWidth()

  // Header
  doc.setFontSize(8)
  doc.setTextColor(120)
  doc.text('Jet Manager — Sistema Contable EIRL Chile', 14, 12)
  doc.text(`Generado: ${new Date().toLocaleDateString('es-CL')}`, pageW - 14, 12, { align: 'right' })

  // Línea separadora
  doc.setDrawColor(200)
  doc.line(14, 15, pageW - 14, 15)

  // Datos empresa
  let y = 22
  if (empresa.razonSocial || empresa.rut) {
    doc.setFontSize(10)
    doc.setTextColor(40)
    if (empresa.razonSocial) { doc.text(empresa.razonSocial, 14, y); y += 5 }
    if (empresa.rut) { doc.text(`RUT: ${empresa.rut}`, 14, y); y += 5 }
    if (empresa.giro) { doc.text(empresa.giro, 14, y); y += 5 }
    y += 2
  }

  // Título del documento
  doc.setFontSize(16)
  doc.setTextColor(20)
  doc.text(title, 14, y)
  y += 6
  if (subtitle) {
    doc.setFontSize(10)
    doc.setTextColor(100)
    doc.text(subtitle, 14, y)
    y += 4
  }
  if (year) {
    doc.setFontSize(10)
    doc.setTextColor(100)
    doc.text(`Año Tributario: ${year}`, 14, y)
    y += 4
  }
  y += 4

  return { doc, y, pageW }
}

// ─── Agregar tabla simple ───────────────────────────────────────────
export const addTableToPDF = (doc, { headers, rows, startY, colWidths, pageW }) => {
  const margin = 14
  const availW = (pageW || 210) - margin * 2
  const cols = headers.length
  const defaultW = availW / cols
  const widths = colWidths || headers.map(() => defaultW)

  let y = startY
  const rowH = 7
  const pageH = doc.internal.pageSize.getHeight()

  // Header
  doc.setFillColor(240, 240, 245)
  doc.rect(margin, y, availW, rowH, 'F')
  doc.setFontSize(8)
  doc.setTextColor(80)
  let x = margin + 2
  headers.forEach((h, i) => {
    doc.text(String(h), x, y + 5)
    x += widths[i]
  })
  y += rowH

  // Rows
  doc.setTextColor(30)
  rows.forEach((row) => {
    if (y + rowH > pageH - 20) {
      doc.addPage()
      y = 20
    }
    x = margin + 2
    doc.setFontSize(8)
    row.forEach((cell, i) => {
      const txt = String(cell ?? '')
      // Right-align numbers (cells starting with $ or digits)
      if (/^[\-$\d]/.test(txt) && i > 0) {
        doc.text(txt, x + widths[i] - 4, y + 5, { align: 'right' })
      } else {
        doc.text(txt.substring(0, 50), x, y + 5)
      }
      x += widths[i]
    })
    // Subtle line
    doc.setDrawColor(230)
    doc.line(margin, y + rowH, margin + availW, y + rowH)
    y += rowH
  })

  return y + 4
}

// ─── Agregar sección guía SII ───────────────────────────────────────
export const addSIIGuide = (doc, steps, startY) => {
  let y = startY
  const pageH = doc.internal.pageSize.getHeight()

  if (y + 20 > pageH - 20) { doc.addPage(); y = 20 }

  doc.setFontSize(11)
  doc.setTextColor(30)
  doc.text('Guia para declarar en sii.cl', 14, y)
  y += 7

  doc.setFontSize(8)
  doc.setTextColor(60)
  steps.forEach((step, i) => {
    if (y + 6 > pageH - 20) { doc.addPage(); y = 20 }
    doc.text(`${i + 1}. ${step}`, 16, y)
    y += 5
  })

  return y
}

// ─── Descargar PDF ──────────────────────────────────────────────────
export const downloadPDF = (doc, filename) => {
  doc.save(filename)
}
