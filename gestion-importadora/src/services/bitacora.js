// ══════════════════════════════════════════════════════════════════════
// BITACORA AUDITABLE — Servicio centralizado de trazabilidad
// Registra todos los cambios criticos con timestamp, tipo y severidad.
// Almacena en data.changelog[] (cap 1000 entradas).
// ══════════════════════════════════════════════════════════════════════

export const SEVERITY = {
  INFO:     'info',
  WARN:     'warn',
  CRITICAL: 'critical',
}

export const EVENT_TYPES = {
  // F29
  F29_BLOQUEADA:     'f29_bloqueada',
  F29_DESBLOQUEADA:  'f29_desbloqueada',
  F29_PAGADA:        'f29_pagada',

  // Regimen
  REGIME_CHANGED:    'regime_changed',

  // Ventas
  VENTA_CREATED:     'venta_created',
  VENTA_DELETED:     'venta_deleted',
  VENTA_DEVOLUCION:  'venta_devolucion',

  // Importaciones
  IMPORT_ESTADO:     'import_estado_changed',

  // Gastos
  GASTO_CREATED:     'gasto_created',
  GASTO_DELETED:     'gasto_deleted',

  // Honorarios
  HONORARIO_CREATED: 'honorario_created',
  HONORARIO_DELETED: 'honorario_deleted',

  // Retiros
  RETIRO_CREATED:    'retiro_created',

  // Backup
  BACKUP_EXPORTED:   'backup_exported',
  BACKUP_IMPORTED:   'backup_imported',

  // Datos
  YEAR_CREATED:      'year_created',
  YEAR_DELETED:      'year_deleted',
  DATA_IMPORT_LARGE: 'data_import_large',

  // Configuracion
  ML_CONFIG_CHANGED: 'ml_config_changed',
  COMISION_CHANGED:  'comision_rate_changed',
}

const SEVERITY_MAP = {
  [EVENT_TYPES.F29_BLOQUEADA]:     SEVERITY.WARN,
  [EVENT_TYPES.F29_DESBLOQUEADA]:  SEVERITY.WARN,
  [EVENT_TYPES.F29_PAGADA]:        SEVERITY.INFO,
  [EVENT_TYPES.REGIME_CHANGED]:    SEVERITY.CRITICAL,
  [EVENT_TYPES.VENTA_CREATED]:     SEVERITY.INFO,
  [EVENT_TYPES.VENTA_DELETED]:     SEVERITY.WARN,
  [EVENT_TYPES.VENTA_DEVOLUCION]:  SEVERITY.WARN,
  [EVENT_TYPES.IMPORT_ESTADO]:     SEVERITY.INFO,
  [EVENT_TYPES.GASTO_CREATED]:     SEVERITY.INFO,
  [EVENT_TYPES.GASTO_DELETED]:     SEVERITY.WARN,
  [EVENT_TYPES.HONORARIO_CREATED]: SEVERITY.INFO,
  [EVENT_TYPES.HONORARIO_DELETED]: SEVERITY.WARN,
  [EVENT_TYPES.RETIRO_CREATED]:    SEVERITY.INFO,
  [EVENT_TYPES.BACKUP_EXPORTED]:   SEVERITY.INFO,
  [EVENT_TYPES.BACKUP_IMPORTED]:   SEVERITY.CRITICAL,
  [EVENT_TYPES.YEAR_CREATED]:      SEVERITY.INFO,
  [EVENT_TYPES.YEAR_DELETED]:      SEVERITY.CRITICAL,
  [EVENT_TYPES.DATA_IMPORT_LARGE]: SEVERITY.WARN,
  [EVENT_TYPES.ML_CONFIG_CHANGED]: SEVERITY.INFO,
  [EVENT_TYPES.COMISION_CHANGED]:  SEVERITY.WARN,
}

const MAX_ENTRIES = 1000

// Crea una entrada de bitacora
export const createEntry = (type, detail = '', extra = {}) => ({
  ts:       new Date().toISOString(),
  type,
  severity: SEVERITY_MAP[type] || SEVERITY.INFO,
  detail,
  ...extra,
})

// Agrega entrada(s) al changelog existente, respetando el cap
export const appendEntries = (changelog = [], entries = []) => {
  const arr = Array.isArray(entries) ? entries : [entries]
  return [...changelog, ...arr].slice(-MAX_ENTRIES)
}

// ── Deteccion automatica de cambios entre estados ───────────────────
// Compara prevData vs newData y genera entradas de bitacora
export const detectChanges = (prevData, newData) => {
  const entries = []
  const ts = new Date().toISOString()

  // F29 block/unblock/paid
  const prevF29 = prevData?.declaracionesF29 || []
  const newF29  = newData?.declaracionesF29 || []
  for (const nf of newF29) {
    const pf = prevF29.find(p => p.mes === nf.mes && (p.año || p.ano) === (nf.año || nf.ano))
    if (!pf) continue
    if (nf.bloqueada && !pf.bloqueada) {
      entries.push(createEntry(EVENT_TYPES.F29_BLOQUEADA, `F29 ${nf.mes}/${nf.año || nf.ano} bloqueada`))
    }
    if (!nf.bloqueada && pf.bloqueada) {
      entries.push(createEntry(EVENT_TYPES.F29_DESBLOQUEADA, `F29 ${nf.mes}/${nf.año || nf.ano} desbloqueada`))
    }
    if (nf.pagada && !pf.pagada) {
      entries.push(createEntry(EVENT_TYPES.F29_PAGADA, `F29 ${nf.mes}/${nf.año || nf.ano} marcada como pagada`))
    }
  }

  // Cambio de regimen
  if (prevData?.regime && newData?.regime && prevData.regime !== newData.regime) {
    entries.push(createEntry(EVENT_TYPES.REGIME_CHANGED,
      `Régimen cambiado: ${prevData.regime} → ${newData.regime}`))
  }

  // Ventas creadas/eliminadas
  const prevVentas = prevData?.ventas_reg || []
  const newVentas  = newData?.ventas_reg || []
  if (newVentas.length > prevVentas.length) {
    const diff = newVentas.length - prevVentas.length
    entries.push(createEntry(EVENT_TYPES.VENTA_CREATED, `${diff} venta(s) registrada(s)`))
  }
  if (newVentas.length < prevVentas.length) {
    const diff = prevVentas.length - newVentas.length
    entries.push(createEntry(EVENT_TYPES.VENTA_DELETED, `${diff} venta(s) eliminada(s)`))
  }

  // Devoluciones
  const prevDev = prevVentas.filter(v => v.estado === 'devuelta').length
  const newDev  = newVentas.filter(v => v.estado === 'devuelta').length
  if (newDev > prevDev) {
    entries.push(createEntry(EVENT_TYPES.VENTA_DEVOLUCION, `${newDev - prevDev} devolución(es) registrada(s)`))
  }

  // Importaciones cambio de estado
  const prevImps = prevData?.importaciones || []
  const newImps  = newData?.importaciones || []
  for (const ni of newImps) {
    const pi = prevImps.find(p => p.id === ni.id)
    if (pi && pi.estado !== ni.estado) {
      entries.push(createEntry(EVENT_TYPES.IMPORT_ESTADO,
        `Importación #${ni.id}: ${pi.estado} → ${ni.estado}`))
    }
  }

  // Gastos operativos
  const prevGastos = prevData?.gastos_operativos || []
  const newGastos  = newData?.gastos_operativos || []
  if (newGastos.length > prevGastos.length) {
    entries.push(createEntry(EVENT_TYPES.GASTO_CREATED,
      `${newGastos.length - prevGastos.length} gasto(s) registrado(s)`))
  }
  if (newGastos.length < prevGastos.length) {
    entries.push(createEntry(EVENT_TYPES.GASTO_DELETED,
      `${prevGastos.length - newGastos.length} gasto(s) eliminado(s)`))
  }

  // Honorarios
  const prevHon = prevData?.honorarios || []
  const newHon  = newData?.honorarios || []
  if (newHon.length > prevHon.length) {
    entries.push(createEntry(EVENT_TYPES.HONORARIO_CREATED,
      `${newHon.length - prevHon.length} honorario(s) registrado(s)`))
  }
  if (newHon.length < prevHon.length) {
    entries.push(createEntry(EVENT_TYPES.HONORARIO_DELETED,
      `${prevHon.length - newHon.length} honorario(s) eliminado(s)`))
  }

  // Retiros
  const prevRet = prevData?.retiros_dueno || []
  const newRet  = newData?.retiros_dueno || []
  if (newRet.length > prevRet.length) {
    entries.push(createEntry(EVENT_TYPES.RETIRO_CREATED,
      `${newRet.length - prevRet.length} retiro(s) registrado(s)`))
  }

  return entries
}

// ── Labels para UI ──────────────────────────────────────────────────
export const EVENT_LABELS = {
  [EVENT_TYPES.F29_BLOQUEADA]:     'F29 bloqueada',
  [EVENT_TYPES.F29_DESBLOQUEADA]:  'F29 desbloqueada',
  [EVENT_TYPES.F29_PAGADA]:        'F29 pagada',
  [EVENT_TYPES.REGIME_CHANGED]:    'Cambio de régimen',
  [EVENT_TYPES.VENTA_CREATED]:     'Venta registrada',
  [EVENT_TYPES.VENTA_DELETED]:     'Venta eliminada',
  [EVENT_TYPES.VENTA_DEVOLUCION]:  'Devolución',
  [EVENT_TYPES.IMPORT_ESTADO]:     'Importación actualizada',
  [EVENT_TYPES.GASTO_CREATED]:     'Gasto registrado',
  [EVENT_TYPES.GASTO_DELETED]:     'Gasto eliminado',
  [EVENT_TYPES.HONORARIO_CREATED]: 'Honorario registrado',
  [EVENT_TYPES.HONORARIO_DELETED]: 'Honorario eliminado',
  [EVENT_TYPES.RETIRO_CREATED]:    'Retiro registrado',
  [EVENT_TYPES.BACKUP_EXPORTED]:   'Respaldo exportado',
  [EVENT_TYPES.BACKUP_IMPORTED]:   'Respaldo importado',
  [EVENT_TYPES.YEAR_CREATED]:      'Año creado',
  [EVENT_TYPES.YEAR_DELETED]:      'Año eliminado',
  [EVENT_TYPES.DATA_IMPORT_LARGE]: 'Importación masiva',
  [EVENT_TYPES.ML_CONFIG_CHANGED]: 'Config ML modificada',
  [EVENT_TYPES.COMISION_CHANGED]:  'Tasa comisión modificada',
}

export const SEVERITY_COLORS = {
  [SEVERITY.INFO]:     '#e07b39',
  [SEVERITY.WARN]:     '#c9a14a',
  [SEVERITY.CRITICAL]: '#ef4444',
}
