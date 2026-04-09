import { useState, useMemo } from 'react'
import {
  BookOpen, ChevronDown, Download, FileText,
  ArrowUpRight, ArrowDownRight, Search, Filter,
  ShoppingCart, Package, Ship, Info, CheckCircle2,
  ChevronLeft, ChevronRight, Layers, BarChart3,
} from 'lucide-react'
import { MESES_FULL, formatCLP } from './constants.js'
import { DARK } from './theme.js'
import { generateCSV, downloadCSV as downloadCSVUtil } from './utils/csvExport.js'

// ─── NOTAS LEGALES ────────────────────────────────────────────────
// Libro de Ventas: Art. 74 D.L. 825 (IVA) — registra boletas, facturas y NC/ND emitidas
// Libro de Compras: Art. 59 D.L. 825 — registra facturas recibidas de proveedores
//
// Crédito IVA en importaciones: Toda importación formal que pasa por Aduana chilena
// genera una Declaración de Ingreso (DIN) con IVA de importación acreditable,
// independiente de la plataforma de origen (Alibaba, AliExpress, DHgate, etc.).
// El IVA de importación pagado en la DIN es crédito fiscal recuperable.
//
// Formato legal SII: Folio, RUT emisor/receptor, razón social, fecha, monto neto,
// IVA, monto total, tipo de documento.
//
// Para EIRL Pro-Pyme: el libro puede llevarse en formato simplificado.

const TIPOS_DOC_VENTA = [
  { code: 39,  label: 'Boleta Electrónica',           afecta: true  },
  { code: 33,  label: 'Factura Electrónica',           afecta: true  },
  { code: 61,  label: 'Nota de Crédito Electrónica',   afecta: false },
  { code: 56,  label: 'Nota de Débito Electrónica',    afecta: false },
  { code: 41,  label: 'Boleta No Afecta/Exenta',       afecta: false },
]

const TIPOS_DOC_COMPRA = [
  { code: 33,  label: 'Factura Electrónica',           credito: true  },
  { code: 61,  label: 'Nota de Crédito Electrónica',   credito: false },
  { code: 56,  label: 'Nota de Débito Electrónica',    credito: false },
  { code: 46,  label: 'Factura de Compra',             credito: true  },
  { code: 52,  label: 'Liquidación Factura',           credito: true  },
]

// Construye el Libro de Ventas desde ventas_reg
const buildLibroVentas = (ventas_reg, productos) => {
  return (ventas_reg || [])
    .filter(v => v.estado === 'completada' || v.estado === 'devuelta')
    .map(v => {
      const prod   = (productos || []).find(p => p.id === v.productoId)
      const esNC   = v.estado === 'devuelta'
      const tipoDoc = esNC ? 61 : (v.tipoDocumento === 'factura' ? 33 : v.tipoDocumento === 'nd_emitida' ? 56 : 39)
      const neto   = Math.round((v.total || 0) * 100 / 119)
      const iva    = (v.total || 0) - neto
      return {
        id:           v.id,
        fecha:        v.fecha,
        tipoDoc,
        tipoLabel:    TIPOS_DOC_VENTA.find(t => t.code === tipoDoc)?.label || '',
        folio:        v.nroOrden || `VTA-${v.id}`,
        razonSocial:  v.canal === 'MercadoLibre' ? 'MercadoLibre Chile S.A.' : 'Consumidor Final',
        rutEmisor:    v.canal === 'MercadoLibre' ? '76.354.771-K' : '00.000.000-0',
        montoNeto:    esNC ? -neto  : neto,
        iva:          esNC ? -iva   : iva,
        montoTotal:   esNC ? -(v.total || 0) : (v.total || 0),
        afecta:       !esNC,
        productoNombre: prod?.nombre || 'Producto',
        unidades:     v.unidades,
        canal:        v.canal,
        _tipo:        'venta',
      }
    })
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
}

// Construye el Libro de Compras desde importaciones
const buildLibroCompras = (importaciones) => {
  return (importaciones || [])
    .filter(i => i.estado === 'recibido')
    .map(i => {
      // Toda importación con estado 'recibido' pasó por aduana → tiene DIN → IVA acreditable
      // El campo i.sinDIN permite marcar excepciones (ej: compras menores sin despacho formal)
      const tieneDIN    = !i.sinDIN  // por defecto true para importaciones formales
      const ivaCredito  = tieneDIN ? (i.aduana?.ivaImp || 0) : 0
      const neto        = (i.totalCLP || 0) - ivaCredito
      return {
        id:           i.id,
        fecha:        i.fecha,
        tipoDoc:      33,
        tipoLabel:    tieneDIN ? 'DIN — Declaración de Ingreso' : 'Sin DIN (sin crédito)',
        folio:        `IMP-${i.id}`,
        razonSocial:  i.proveedor,
        rutProveedor: '00.000.000-0',
        montoNeto:    neto,
        iva:          ivaCredito,
        montoTotal:   i.totalCLP || 0,
        credito:      tieneDIN,
        plataforma:   i.plataforma,
        unidades:     i.unidades,
        _tipo:        'compra',
      }
    })
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
}

// ─── PLAN DE CUENTAS SIMPLIFICADO (Pro-Pyme) ────────────────────
const PLAN_CUENTAS = {
  '1100': { nombre: 'Caja', tipo: 'Activo' },
  '1200': { nombre: 'Inventario', tipo: 'Activo' },
  '1300': { nombre: 'Cuentas por Cobrar', tipo: 'Activo' },
  '1400': { nombre: 'PPM por Recuperar', tipo: 'Activo' },
  '2100': { nombre: 'IVA Débito Fiscal', tipo: 'Pasivo' },
  '2200': { nombre: 'IVA Crédito Fiscal', tipo: 'Pasivo' },
  '2300': { nombre: 'Cuentas por Pagar', tipo: 'Pasivo' },
  '2400': { nombre: 'Retenciones por Pagar', tipo: 'Pasivo' },
  '3100': { nombre: 'Capital', tipo: 'Patrimonio' },
  '3200': { nombre: 'Resultado del Ejercicio', tipo: 'Patrimonio' },
  '4100': { nombre: 'Ingresos por Ventas', tipo: 'Ingreso' },
  '5100': { nombre: 'Costo de Ventas (CMV)', tipo: 'Costo' },
  '6100': { nombre: 'Gastos Operacionales', tipo: 'Gasto' },
  '6200': { nombre: 'Comisiones MercadoLibre', tipo: 'Gasto' },
  '6300': { nombre: 'Honorarios', tipo: 'Gasto' },
}

// Genera asientos contables automáticos desde las operaciones
const buildLibroDiario = (data) => {
  const asientos = []
  let correlativo = 1

  // Ventas completadas → Débito Caja / Crédito Ventas + IVA
  ;(data.ventas_reg || []).filter(v => v.estado === 'completada').forEach(v => {
    const prod = (data.productos || []).find(p => p.id === v.productoId)
    asientos.push({
      id: correlativo++, fecha: v.fecha, tipo: 'Venta',
      glosa: `Venta ${prod?.nombre || 'Producto'} ×${v.unidades} — ${v.canal || ''}`,
      lineas: [
        { cuenta: '1100', nombre: 'Caja', debe: v.ingresoNeto || 0, haber: 0 },
        { cuenta: '6200', nombre: 'Comisiones ML', debe: v.comision || 0, haber: 0 },
        { cuenta: '4100', nombre: 'Ingresos por Ventas', debe: 0, haber: v.neto || 0 },
        { cuenta: '2100', nombre: 'IVA Débito Fiscal', debe: 0, haber: v.ivaDebito || 0 },
      ],
    })
    // Asiento de costo
    if (v.costo > 0) {
      asientos.push({
        id: correlativo++, fecha: v.fecha, tipo: 'Costo',
        glosa: `CMV ${prod?.nombre || 'Producto'} ×${v.unidades}`,
        lineas: [
          { cuenta: '5100', nombre: 'Costo de Ventas', debe: v.costo, haber: 0 },
          { cuenta: '1200', nombre: 'Inventario', debe: 0, haber: v.costo },
        ],
      })
    }
  })

  // Importaciones recibidas → Débito Inventario / Crédito Caja + IVA Crédito
  ;(data.importaciones || []).filter(i => i.estado === 'recibido').forEach(i => {
    const ivaImp = !i.sinDIN ? (i.aduana?.ivaImp || 0) : 0
    const costoNeto = (i.totalCLP || 0) - ivaImp
    asientos.push({
      id: correlativo++, fecha: i.fecha, tipo: 'Importación',
      glosa: `Importación ${i.proveedor} — ${i.unidades} uds vía ${i.plataforma || ''}`,
      lineas: [
        { cuenta: '1200', nombre: 'Inventario', debe: costoNeto, haber: 0 },
        ...(ivaImp > 0 ? [{ cuenta: '2200', nombre: 'IVA Crédito Fiscal', debe: ivaImp, haber: 0 }] : []),
        { cuenta: '1100', nombre: 'Caja', debe: 0, haber: i.totalCLP || 0 },
      ],
    })
  })

  // Gastos manuales
  ;(data.gastos_manuales || []).forEach(g => {
    asientos.push({
      id: correlativo++, fecha: g.fecha, tipo: 'Gasto',
      glosa: `${g.descripcion} (${g.categoria || 'General'})`,
      lineas: [
        { cuenta: '6100', nombre: 'Gastos Operacionales', debe: g.monto, haber: 0 },
        { cuenta: '1100', nombre: 'Caja', debe: 0, haber: g.monto },
      ],
    })
  })

  // Honorarios
  ;(data.honorarios || []).forEach(h => {
    asientos.push({
      id: correlativo++, fecha: h.fecha, tipo: 'Honorario',
      glosa: `Honorarios ${h.proveedor} — ${h.descripcion || ''}`,
      lineas: [
        { cuenta: '6300', nombre: 'Honorarios', debe: h.monto, haber: 0 },
        { cuenta: '1100', nombre: 'Caja', debe: 0, haber: h.neto || (h.monto - (h.retencion || 0)) },
        { cuenta: '2400', nombre: 'Retenciones por Pagar', debe: 0, haber: h.retencion || 0 },
      ],
    })
  })

  return asientos.sort((a, b) => new Date(a.fecha) - new Date(b.fecha))
}

// Genera Libro Mayor (resumen por cuenta)
const buildLibroMayor = (asientos) => {
  const cuentas = {}
  asientos.forEach(a => {
    a.lineas.forEach(l => {
      if (!cuentas[l.cuenta]) cuentas[l.cuenta] = { cuenta: l.cuenta, nombre: l.nombre, debe: 0, haber: 0, movimientos: 0 }
      cuentas[l.cuenta].debe  += l.debe
      cuentas[l.cuenta].haber += l.haber
      cuentas[l.cuenta].movimientos++
    })
  })
  return Object.values(cuentas)
    .map(c => ({ ...c, saldo: c.debe - c.haber }))
    .sort((a, b) => a.cuenta.localeCompare(b.cuenta))
}

// ─── EXPORTACIÓN CSV FORMATO SII ──────────────────────────────────
// Formato basado en especificación SII para carga masiva de Libro de Compras y Ventas
// Refs: Res. Ex. N°45/2003 SII, formato IECV (Información Electrónica de Compras y Ventas)

const downloadCSV = (filename, csvContent) => {
  // BOM para UTF-8 en Excel
  const bom = '\uFEFF'
  const blob = new Blob([bom + csvContent], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}

const exportarLibroVentasCSV = (filas, year, empresa) => {
  const rut = empresa?.rut || '00.000.000-0'
  const header = 'Tipo Doc;Folio;Fecha;RUT Receptor;Razón Social;Monto Exento;Monto Neto;IVA;Monto Total'
  const rows = filas.map(f => {
    const fecha = f.fecha ? f.fecha.split('-').reverse().join('/') : ''
    return `${f.tipoDoc};${f.folio};${fecha};${f.rutEmisor || ''};${(f.razonSocial || '').replace(/;/g, ',')};0;${f.montoNeto};${f.iva};${f.montoTotal}`
  })
  const csv = [header, ...rows].join('\n')
  downloadCSV(`libro-ventas-${year}-${rut.replace(/\./g, '')}.csv`, csv)
}

const exportarLibroComprasCSV = (filas, year, empresa) => {
  const rut = empresa?.rut || '00.000.000-0'
  const header = 'Tipo Doc;Folio;Fecha;RUT Proveedor;Razón Social;Monto Exento;Monto Neto;IVA Recuperable;IVA No Recuperable;Monto Total'
  const rows = filas.map(f => {
    const fecha = f.fecha ? f.fecha.split('-').reverse().join('/') : ''
    const ivaRecup = f.credito ? f.iva : 0
    const ivaNoRecup = f.credito ? 0 : f.iva
    return `${f.tipoDoc};${f.folio};${fecha};${f.rutProveedor || ''};${(f.razonSocial || '').replace(/;/g, ',')};0;${f.montoNeto};${ivaRecup};${ivaNoRecup};${f.montoTotal}`
  })
  const csv = [header, ...rows].join('\n')
  downloadCSV(`libro-compras-${year}-${rut.replace(/\./g, '')}.csv`, csv)
}

const exportarLibroDiarioCSV = (asientos, year) => {
  const header = 'N°;Fecha;Tipo;Glosa;Cuenta;Nombre Cuenta;Debe;Haber'
  const rows = []
  asientos.forEach(a => {
    a.lineas.forEach(l => {
      rows.push(`${a.id};${a.fecha};${a.tipo};${(a.glosa || '').replace(/;/g, ',')};${l.cuenta};${l.nombre};${l.debe};${l.haber}`)
    })
  })
  const csv = [header, ...rows].join('\n')
  downloadCSV(`libro-diario-${year}.csv`, csv)
}

const exportarLibroMayorCSV = (cuentas, year) => {
  const header = 'Cuenta;Nombre;Tipo;Movimientos;Total Debe;Total Haber;Saldo'
  const rows = cuentas.map(c => {
    const info = PLAN_CUENTAS[c.cuenta] || {}
    return `${c.cuenta};${c.nombre};${info.tipo || ''};${c.movimientos};${c.debe};${c.haber};${c.saldo}`
  })
  const csv = [header, ...rows].join('\n')
  downloadCSV(`libro-mayor-${year}.csv`, csv)
}

// ─── EXPORTACIÓN CSV FORMATO SII (via csvExport utility) ────────────
const exportarLibroVentasSII = (filas, year, empresa) => {
  const headers = ['Tipo Doc', 'Folio', 'Fecha', 'RUT Cliente', 'Razon Social', 'Monto Neto', 'IVA', 'Monto Total']
  const rows = filas.map(f => {
    const fecha = f.fecha ? f.fecha.split('-').reverse().join('/') : ''
    return [f.tipoDoc, f.folio, fecha, f.rutEmisor || '', f.razonSocial || '', f.montoNeto, f.iva, f.montoTotal]
  })
  const csv = generateCSV(headers, rows)
  const rut = (empresa?.rut || '00.000.000-0').replace(/\./g, '')
  downloadCSVUtil(csv, `libro-ventas-sii-${year}-${rut}.csv`)
}

const exportarLibroComprasSII = (filas, year, empresa) => {
  const headers = ['Tipo Doc', 'Folio', 'Fecha', 'RUT Proveedor', 'Razon Social', 'Monto Neto', 'IVA Credito', 'Monto Total']
  const rows = filas.map(f => {
    const fecha = f.fecha ? f.fecha.split('-').reverse().join('/') : ''
    return [f.tipoDoc, f.folio, fecha, f.rutProveedor || '', f.razonSocial || '', f.montoNeto, f.credito ? f.iva : 0, f.montoTotal]
  })
  const csv = generateCSV(headers, rows)
  const rut = (empresa?.rut || '00.000.000-0').replace(/\./g, '')
  downloadCSVUtil(csv, `libro-compras-sii-${year}-${rut}.csv`)
}

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────
export default function Libros({ data, currentYear, t, isDark }) {
  const tc = t || DARK
  const [tabActivo, setTabActivo]   = useState('ventas')
  const [mesActivo, setMesActivo]   = useState(0)  // 0 = todos los meses
  const [busqueda, setBusqueda]     = useState('')
  const [showMesDrop, setShowMesDrop] = useState(false)
  const [showExportDrop, setShowExportDrop] = useState(false)

  const libroVentas  = useMemo(() => buildLibroVentas(data.ventas_reg, data.productos),   [data.ventas_reg, data.productos])
  const libroCompras = useMemo(() => buildLibroCompras(data.importaciones),               [data.importaciones])
  const libroDiario  = useMemo(() => buildLibroDiario(data), [data.ventas_reg, data.importaciones, data.gastos_manuales, data.honorarios])
  const libroMayor   = useMemo(() => buildLibroMayor(libroDiario), [libroDiario])

  const filas = tabActivo === 'ventas' ? libroVentas : libroCompras

  const filasFiltradas = useMemo(() => {
    let arr = [...filas]
    if (mesActivo > 0) arr = arr.filter(f => new Date(f.fecha + 'T12:00:00').getMonth() + 1 === mesActivo)
    if (busqueda.trim()) {
      const b = busqueda.toLowerCase()
      arr = arr.filter(f =>
        (f.razonSocial || '').toLowerCase().includes(b) ||
        (f.folio || '').toLowerCase().includes(b) ||
        (f.tipoLabel || '').toLowerCase().includes(b)
      )
    }
    return arr
  }, [filas, mesActivo, busqueda])

  // Totales del período filtrado
  const totales = useMemo(() => ({
    neto:    filasFiltradas.reduce((a, f) => a + (f.montoNeto || 0), 0),
    iva:     filasFiltradas.reduce((a, f) => a + (f.iva || 0), 0),
    total:   filasFiltradas.reduce((a, f) => a + (f.montoTotal || 0), 0),
    credito: filasFiltradas.filter(f => f.credito || f.afecta).reduce((a, f) => a + (f.iva || 0), 0),
  }), [filasFiltradas])

  // Resumen por mes para el año
  const resumenMeses = useMemo(() => {
    return MESES_FULL.map((mes, i) => {
      const mesNum = i + 1
      const ventasMes   = libroVentas.filter(f => new Date(f.fecha + 'T12:00:00').getMonth() + 1 === mesNum)
      const comprasMes  = libroCompras.filter(f => new Date(f.fecha + 'T12:00:00').getMonth() + 1 === mesNum)
      const debitoIVA   = ventasMes.reduce((a, f) => a + (f.iva || 0), 0)
      const creditoIVA  = comprasMes.filter(f => f.credito).reduce((a, f) => a + (f.iva || 0), 0)
      return { mes, mesNum, debitoIVA, creditoIVA, saldo: debitoIVA - creditoIVA, nVentas: ventasMes.length, nCompras: comprasMes.length }
    }).filter(m => m.nVentas > 0 || m.nCompras > 0)
  }, [libroVentas, libroCompras])

  const s = { card: { background: tc.bgCard, border: `1px solid ${tc.border}`, borderRadius: 14 } }

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 21, fontWeight: 800, color: tc.textPrimary, letterSpacing: -0.5, marginBottom: 4 }}>
            Libros Contables
          </h1>
          <p style={{ fontSize: 12.5, color: tc.textFaint }}>
            {currentYear} · Generado automáticamente desde ventas e importaciones registradas
          </p>
        </div>
        <div style={{ position: 'relative' }}>
          <button onClick={() => setShowExportDrop(!showExportDrop)} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 10, border: `1px solid ${tc.border}`, background: tc.bgCard, color: tc.accentText, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            <Download size={13} /> Exportar CSV <ChevronDown size={10} />
          </button>
          {showExportDrop && (
            <div style={{ position: 'absolute', top: 42, right: 0, background: tc.bgPanel, border: `1px solid ${tc.border}`, borderRadius: 12, overflow: 'hidden', width: 240, zIndex: 100, boxShadow: '0 12px 30px rgba(0,0,0,0.35)' }}>
              {[
                ['Libro de Ventas', () => exportarLibroVentasCSV(libroVentas, currentYear, data.empresa)],
                ['Libro de Compras', () => exportarLibroComprasCSV(libroCompras, currentYear, data.empresa)],
                ['Libro Diario', () => exportarLibroDiarioCSV(libroDiario, currentYear)],
                ['Libro Mayor', () => exportarLibroMayorCSV(libroMayor, currentYear)],
                ['Libro Ventas — CSV SII', () => exportarLibroVentasSII(libroVentas, currentYear, data.empresa)],
                ['Libro Compras — CSV SII', () => exportarLibroComprasSII(libroCompras, currentYear, data.empresa)],
              ].map(([lbl, fn]) => (
                <div key={lbl} onClick={() => { fn(); setShowExportDrop(false) }}
                  style={{ padding: '10px 15px', fontSize: 12.5, cursor: 'pointer', color: tc.textSecond, display: 'flex', alignItems: 'center', gap: 8, transition: 'background .12s' }}
                  onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                  <FileText size={12} color={tc.textFaint} /> {lbl}
                </div>
              ))}
              <div style={{ borderTop: `1px solid ${tc.border}`, padding: '8px 15px', fontSize: 10.5, color: tc.textXGhost }}>
                Formato CSV separado por ; · UTF-8 con BOM
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Nota legal */}
      <div style={{ background: isDark ? 'rgba(37,99,235,0.05)' : 'rgba(219,234,254,0.4)', border: `1px solid ${isDark ? 'rgba(37,99,235,0.12)' : '#bfdbfe'}`, borderRadius: 10, padding: '9px 14px', marginBottom: 14, display: 'flex', gap: 9 }}>
        <Info size={13} color={tc.accentText} style={{ flexShrink: 0, marginTop: 1 }} />
        <div style={{ fontSize: 11.5, color: isDark ? '#93c5fd' : '#1d4ed8', lineHeight: 1.65 }}>
          <strong>Libro de Ventas:</strong> Registra boletas y facturas emitidas. IVA débito = 19% incluido en precio de venta.<br />
          <strong>Libro de Compras:</strong> Toda importación formal que pasa por Aduana chilena genera una <strong>DIN (Declaración de Ingreso)</strong> con IVA de importación acreditable como <strong>crédito fiscal</strong>, independiente de la plataforma (Alibaba, AliExpress, etc.).
        </div>
      </div>

      {/* Tabs + Filtros */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        {/* Tabs */}
        <div style={{ display: 'flex', borderRadius: 10, border: `1px solid ${tc.border}`, overflow: 'hidden' }}>
          {[['ventas', 'Ventas', ShoppingCart], ['compras', 'Compras', Ship], ['diario', 'Diario', Layers], ['mayor', 'Mayor', BarChart3]].map(([id, lbl, Ic]) => (
            <button key={id} onClick={() => setTabActivo(id)} style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px',
              border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 700,
              background: tabActivo === id ? tc.accentBg : tc.bgCard,
              color:      tabActivo === id ? tc.accentText : tc.textMuted,
              transition: 'all .15s' }}>
              <Ic size={14} /> {lbl}
            </button>
          ))}
        </div>

        {/* Filtro mes */}
        <div style={{ position: 'relative' }}>
          <button onClick={() => setShowMesDrop(!showMesDrop)} style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 9,
            border: `1px solid ${mesActivo > 0 ? '#3b82f6' : tc.borderInput}`,
            background: mesActivo > 0 ? tc.accentBg : tc.bgCard,
            color: mesActivo > 0 ? tc.accentText : tc.textMuted, fontSize: 12, cursor: 'pointer' }}>
            <Filter size={12} />
            {mesActivo === 0 ? 'Todos los meses' : MESES_FULL[mesActivo - 1]}
            <ChevronDown size={11} />
          </button>
          {showMesDrop && (
            <div style={{ position: 'absolute', top: 38, left: 0, background: tc.bgPanel, border: `1px solid ${tc.border}`, borderRadius: 10, zIndex: 50, width: 190, maxHeight: 280, overflowY: 'auto', boxShadow: '0 12px 30px rgba(0,0,0,0.3)' }}>
              {[{ num: 0, label: 'Todos los meses' }, ...MESES_FULL.map((m, i) => ({ num: i + 1, label: m }))].map(({ num, label }) => (
                <div key={num} onClick={() => { setMesActivo(num); setShowMesDrop(false) }}
                  style={{ padding: '8px 13px', fontSize: 12.5, cursor: 'pointer',
                    color: mesActivo === num ? tc.accentText : tc.textMuted,
                    background: mesActivo === num ? tc.accentBg : 'transparent' }}>
                  {label}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Buscador */}
        <div style={{ position: 'relative', flex: 1, maxWidth: 280 }}>
          <Search size={12} color={tc.textFaint} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
          <input value={busqueda} onChange={e => setBusqueda(e.target.value)}
            placeholder="Buscar proveedor, folio..."
            style={{ width: '100%', padding: '8px 12px 8px 29px', borderRadius: 8, border: `1px solid ${tc.borderInput}`, background: tc.bgInput, color: tc.textPrimary, fontSize: 12.5, outline: 'none', fontFamily: "'Plus Jakarta Sans',sans-serif" }}
            onFocus={e => e.target.style.borderColor = '#3b82f6'}
            onBlur={e  => e.target.style.borderColor = tc.borderInput}
          />
        </div>

        <div style={{ marginLeft: 'auto', fontSize: 11.5, color: tc.textFaint }}>
          {filasFiltradas.length} registro(s)
        </div>
      </div>

      {/* ═══ LIBRO DIARIO ═══ */}
      {tabActivo === 'diario' && (
        <div style={{ ...s.card, overflow: 'hidden', marginBottom: 14 }}>
          <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Libro Diario — {currentYear}</div>
            <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Registro cronológico de asientos contables generados automáticamente</div>
          </div>
          {libroDiario.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center' }}>
              <Layers size={36} color={isDark ? '#162135' : '#e2e8f0'} style={{ marginBottom: 12 }} />
              <div style={{ fontSize: 14, color: tc.textFaint, fontWeight: 600 }}>Sin asientos contables</div>
              <div style={{ fontSize: 12, color: tc.textGhost, marginTop: 4 }}>Registra ventas, importaciones o gastos para generar asientos</div>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              {libroDiario.map(a => (
                <div key={a.id} style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}` }}>
                  <div style={{ padding: '10px 16px', display: 'flex', gap: 14, alignItems: 'center', background: isDark ? 'rgba(255,255,255,0.01)' : 'rgba(0,0,0,0.01)' }}>
                    <span style={{ fontSize: 11, fontFamily: "'JetBrains Mono',monospace", color: tc.textGhost, minWidth: 30 }}>#{a.id}</span>
                    <span style={{ fontSize: 12, color: tc.textFaint, minWidth: 80 }}>{a.fecha}</span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: a.tipo === 'Venta' ? '#3b82f6' : a.tipo === 'Importación' ? '#10b981' : a.tipo === 'Costo' ? '#f59e0b' : '#8b5cf6', background: a.tipo === 'Venta' ? 'rgba(59,130,246,0.08)' : a.tipo === 'Importación' ? 'rgba(16,185,129,0.08)' : a.tipo === 'Costo' ? 'rgba(245,158,11,0.08)' : 'rgba(139,92,246,0.08)', padding: '2px 8px', borderRadius: 5 }}>{a.tipo}</span>
                    <span style={{ fontSize: 12.5, color: tc.textSecond, fontWeight: 600, flex: 1 }}>{a.glosa}</span>
                  </div>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <tbody>
                      {a.lineas.map((l, li) => (
                        <tr key={li} style={{ borderBottom: li < a.lineas.length - 1 ? `1px solid ${isDark ? '#080f1a' : '#f8fafc'}` : 'none' }}>
                          <td style={{ padding: '5px 16px 5px 56px', fontSize: 11, fontFamily: "'JetBrains Mono',monospace", color: tc.textGhost, width: 50 }}>{l.cuenta}</td>
                          <td style={{ padding: '5px 10px', fontSize: 12, color: tc.textMuted }}>{l.nombre}</td>
                          <td style={{ padding: '5px 14px', fontSize: 12, fontFamily: "'JetBrains Mono',monospace", textAlign: 'right', color: l.debe > 0 ? '#3b82f6' : tc.textGhost, width: 110 }}>{l.debe > 0 ? formatCLP(l.debe) : ''}</td>
                          <td style={{ padding: '5px 14px', fontSize: 12, fontFamily: "'JetBrains Mono',monospace", textAlign: 'right', color: l.haber > 0 ? '#10b981' : tc.textGhost, width: 110 }}>{l.haber > 0 ? formatCLP(l.haber) : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}
          {libroDiario.length > 0 && (
            <div style={{ padding: '12px 16px', borderTop: `1px solid ${tc.borderFaint}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 11.5, color: tc.textFaint }}>{libroDiario.length} asiento(s)</span>
              <div style={{ display: 'flex', gap: 18 }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 10, color: tc.textGhost }}>Total Debe</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#3b82f6', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(libroDiario.reduce((a, e) => a + e.lineas.reduce((s, l) => s + l.debe, 0), 0))}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 10, color: tc.textGhost }}>Total Haber</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#10b981', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(libroDiario.reduce((a, e) => a + e.lineas.reduce((s, l) => s + l.haber, 0), 0))}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══ LIBRO MAYOR ═══ */}
      {tabActivo === 'mayor' && (
        <div style={{ ...s.card, overflow: 'hidden', marginBottom: 14 }}>
          <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Libro Mayor — {currentYear}</div>
            <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Resumen de movimientos por cuenta contable</div>
          </div>
          {libroMayor.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center' }}>
              <BarChart3 size={36} color={isDark ? '#162135' : '#e2e8f0'} style={{ marginBottom: 12 }} />
              <div style={{ fontSize: 14, color: tc.textFaint, fontWeight: 600 }}>Sin cuentas registradas</div>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                    {['Cuenta', 'Nombre', 'Tipo', 'Movimientos', 'Debe', 'Haber', 'Saldo'].map(h => (
                      <th key={h} style={{ padding: '10px 14px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, textAlign: h === 'Cuenta' || h === 'Nombre' || h === 'Tipo' ? 'left' : 'right', background: isDark ? '#06101e' : '#f8fafc' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {libroMayor.map(c => {
                    const info = PLAN_CUENTAS[c.cuenta] || {}
                    const tipoColor = info.tipo === 'Activo' ? '#3b82f6' : info.tipo === 'Pasivo' ? '#f59e0b' : info.tipo === 'Patrimonio' ? '#8b5cf6' : info.tipo === 'Ingreso' ? '#10b981' : '#f87171'
                    return (
                      <tr key={c.cuenta} style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}` }}
                        onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                        <td style={{ padding: '10px 14px', fontSize: 12, fontFamily: "'JetBrains Mono',monospace", color: tc.textSecond, fontWeight: 600 }}>{c.cuenta}</td>
                        <td style={{ padding: '10px 14px', fontSize: 12.5, fontWeight: 600, color: tc.textPrimary }}>{c.nombre}</td>
                        <td style={{ padding: '10px 14px' }}>
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: tipoColor, background: tipoColor + '12', padding: '2px 7px', borderRadius: 4 }}>{info.tipo || 'N/A'}</span>
                        </td>
                        <td style={{ padding: '10px 14px', fontSize: 12, color: tc.textFaint, textAlign: 'right' }}>{c.movimientos}</td>
                        <td style={{ padding: '10px 14px', fontSize: 12.5, fontFamily: "'JetBrains Mono',monospace", textAlign: 'right', color: '#3b82f6' }}>{formatCLP(c.debe)}</td>
                        <td style={{ padding: '10px 14px', fontSize: 12.5, fontFamily: "'JetBrains Mono',monospace", textAlign: 'right', color: '#10b981' }}>{formatCLP(c.haber)}</td>
                        <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace", textAlign: 'right', color: c.saldo >= 0 ? tc.textPrimary : '#f87171' }}>{formatCLP(c.saldo)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {libroMayor.length > 0 && (
            <div style={{ padding: '12px 16px', borderTop: `1px solid ${tc.borderFaint}`, display: 'flex', justifyContent: 'flex-end', gap: 18 }}>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 10, color: tc.textGhost }}>Σ Debe</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#3b82f6', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(libroMayor.reduce((a, c) => a + c.debe, 0))}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 10, color: tc.textGhost }}>Σ Haber</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#10b981', fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(libroMayor.reduce((a, c) => a + c.haber, 0))}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Botón Exportar CSV SII */}
      {(tabActivo === 'ventas' || tabActivo === 'compras') && filas.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
          <button
            onClick={() => tabActivo === 'ventas'
              ? exportarLibroVentasSII(libroVentas, currentYear, data.empresa)
              : exportarLibroComprasSII(libroCompras, currentYear, data.empresa)
            }
            style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '8px 16px', borderRadius: 9,
              border: '1px solid rgba(16,185,129,0.35)', background: 'transparent',
              color: '#10b981', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
              transition: 'all .15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(16,185,129,0.08)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
          >
            <Download size={13} /> Exportar CSV SII
          </button>
        </div>
      )}

      {/* Tabla principal (Ventas/Compras) */}
      {(tabActivo === 'ventas' || tabActivo === 'compras') && <><div style={{ ...s.card, overflow: 'hidden', marginBottom: 14 }}>
        {filasFiltradas.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center' }}>
            <BookOpen size={36} color={isDark ? '#162135' : '#e2e8f0'} style={{ marginBottom: 12 }} />
            <div style={{ fontSize: 14, color: tc.textFaint, fontWeight: 600, marginBottom: 6 }}>
              {filas.length === 0
                ? `No hay registros en el Libro de ${tabActivo === 'ventas' ? 'Ventas' : 'Compras'}`
                : 'Sin resultados para ese filtro'}
            </div>
            <div style={{ fontSize: 12, color: tc.textGhost }}>
              {filas.length === 0 && tabActivo === 'ventas' && 'Registra ventas en el módulo Ventas para ver el libro'}
              {filas.length === 0 && tabActivo === 'compras' && 'Las importaciones recibidas aparecen aquí automáticamente'}
            </div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                  {['Fecha', 'Tipo doc.', 'Folio / ID', tabActivo === 'ventas' ? 'Cliente / Canal' : 'Proveedor', 'Monto neto', 'IVA', 'Total', tabActivo === 'compras' ? 'Crédito' : 'Estado'].map(h => (
                    <th key={h} style={{ padding: '10px 14px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, textAlign: 'left', background: isDark ? '#06101e' : '#f8fafc', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filasFiltradas.map(f => (
                  <tr key={`${f._tipo}-${f.id}`}
                    style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}`, transition: 'background .12s' }}
                    onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>

                    <td style={{ padding: '10px 14px', fontSize: 12, color: tc.textFaint }}>{f.fecha}</td>

                    <td style={{ padding: '10px 14px' }}>
                      <span style={{ fontSize: 11.5, color: tc.textMuted, background: isDark ? '#0d1c30' : '#f1f5f9', padding: '2px 8px', borderRadius: 5 }}>
                        DTE {f.tipoDoc}
                      </span>
                      <div style={{ fontSize: 10, color: tc.textGhost, marginTop: 2 }}>{f.tipoLabel}</div>
                    </td>

                    <td style={{ padding: '10px 14px' }}>
                      <span style={{ fontSize: 12, fontFamily: "'JetBrains Mono',monospace", color: tc.textSecond }}>{f.folio}</span>
                    </td>

                    <td style={{ padding: '10px 14px' }}>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: tc.textPrimary }}>{f.razonSocial}</div>
                      {f.productoNombre && <div style={{ fontSize: 10, color: tc.textGhost, marginTop: 1 }}>{f.productoNombre} ×{f.unidades}</div>}
                      {f.plataforma && <div style={{ fontSize: 10, color: tc.textGhost, marginTop: 1 }}>{f.plataforma}</div>}
                    </td>

                    <td style={{ padding: '10px 14px', fontFamily: "'JetBrains Mono',monospace", fontSize: 12.5, color: tc.textMuted, textAlign: 'right' }}>
                      {formatCLP(f.montoNeto)}
                    </td>

                    <td style={{ padding: '10px 14px', fontFamily: "'JetBrains Mono',monospace", fontSize: 12.5, textAlign: 'right', color: tabActivo === 'ventas' ? '#3b82f6' : (f.credito ? '#10b981' : tc.textGhost) }}>
                      {formatCLP(f.iva)}
                    </td>

                    <td style={{ padding: '10px 14px', fontFamily: "'JetBrains Mono',monospace", fontSize: 13, fontWeight: 700, textAlign: 'right', color: f.montoTotal < 0 ? '#f87171' : tc.textPrimary }}>
                      {formatCLP(f.montoTotal)}
                    </td>

                    <td style={{ padding: '10px 14px' }}>
                      {tabActivo === 'compras' ? (
                        f.credito
                          ? <span style={{ fontSize: 11, color: '#10b981', background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.2)', padding: '2px 8px', borderRadius: 5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <CheckCircle2 size={10} /> Crédito IVA
                            </span>
                          : <span style={{ fontSize: 11, color: '#f59e0b', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)', padding: '2px 8px', borderRadius: 5 }}>
                              Sin crédito
                            </span>
                      ) : (
                        f.afecta
                          ? <span style={{ fontSize: 11, color: '#3b82f6', background: 'rgba(37,99,235,0.08)', padding: '2px 8px', borderRadius: 5 }}>Afecta IVA</span>
                          : <span style={{ fontSize: 11, color: tc.textGhost, background: isDark ? '#0d1c30' : '#f1f5f9', padding: '2px 8px', borderRadius: 5 }}>NC/Exenta</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pie de tabla con totales */}
        {filasFiltradas.length > 0 && (
          <div style={{ padding: '12px 16px', borderTop: `1px solid ${tc.borderFaint}`, display: 'flex', justifyContent: 'flex-end', gap: 22, flexWrap: 'wrap' }}>
            {[
              ['Base neta', totales.neto, tc.textSecond],
              ['IVA ' + (tabActivo === 'ventas' ? 'débito' : 'crédito'), totales.iva, '#3b82f6'],
              ['Total', totales.total, tc.textPrimary],
            ].map(([lbl, val, color]) => (
              <div key={lbl} style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 10, color: tc.textGhost, marginBottom: 2 }}>{lbl}</div>
                <div style={{ fontSize: 14, fontWeight: 800, color, fontFamily: "'JetBrains Mono',monospace" }}>{formatCLP(val)}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Resumen mensual */}
      {resumenMeses.length > 0 && (
        <div style={{ ...s.card, overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: `1px solid ${tc.borderFaint}` }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: tc.textPrimary }}>Resumen IVA por mes — {currentYear}</div>
            <div style={{ fontSize: 11, color: tc.textFaint, marginTop: 2 }}>Débito (ventas) vs Crédito (compras con factura)</div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${tc.borderFaint}` }}>
                  {['Mes', 'Ventas', 'Compras', 'IVA Débito', 'IVA Crédito', 'Saldo IVA', 'Resultado'].map(h => (
                    <th key={h} style={{ padding: '9px 14px', fontSize: 10, fontWeight: 700, color: tc.textGhost, textTransform: 'uppercase', letterSpacing: 0.8, textAlign: 'left', background: isDark ? '#06101e' : '#f8fafc' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {resumenMeses.map(m => (
                  <tr key={m.mesNum}
                    style={{ borderBottom: `1px solid ${isDark ? '#0a1525' : '#f1f5f9'}`, cursor: 'pointer', transition: 'background .12s' }}
                    onClick={() => { setMesActivo(m.mesNum); setTabActivo('ventas') }}
                    onMouseEnter={e => e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.018)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <td style={{ padding: '10px 14px', fontSize: 12.5, fontWeight: 600, color: tc.textPrimary }}>{m.mes}</td>
                    <td style={{ padding: '10px 14px', fontSize: 12, color: tc.textFaint }}>{m.nVentas} reg.</td>
                    <td style={{ padding: '10px 14px', fontSize: 12, color: tc.textFaint }}>{m.nCompras} reg.</td>
                    <td style={{ padding: '10px 14px', fontSize: 12.5, fontFamily: "'JetBrains Mono',monospace", color: '#3b82f6' }}>{formatCLP(m.debitoIVA)}</td>
                    <td style={{ padding: '10px 14px', fontSize: 12.5, fontFamily: "'JetBrains Mono',monospace", color: '#10b981' }}>{formatCLP(m.creditoIVA)}</td>
                    <td style={{ padding: '10px 14px', fontSize: 12.5, fontFamily: "'JetBrains Mono',monospace", color: m.saldo > 0 ? '#f87171' : '#34d399' }}>{formatCLP(m.saldo)}</td>
                    <td style={{ padding: '10px 14px' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: m.saldo > 0 ? '#f87171' : '#34d399', background: m.saldo > 0 ? 'rgba(239,68,68,0.08)' : 'rgba(16,185,129,0.08)', padding: '2px 9px', borderRadius: 5 }}>
                        {m.saldo > 0 ? `Pagar ${formatCLP(m.saldo)}` : 'Remanente'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </>}

      {showMesDrop && <div onClick={() => setShowMesDrop(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />}
      {showExportDrop && <div onClick={() => setShowExportDrop(false)} style={{ position: 'fixed', inset: 0, zIndex: 90 }} />}
    </div>
  )
}
