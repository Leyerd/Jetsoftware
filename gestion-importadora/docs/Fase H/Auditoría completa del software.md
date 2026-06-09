# Auditoría Completa del Software — Gestión Importadora v1.0

**Fecha:** 3 de abril de 2026
**Auditor:** Claude (Auditoría automatizada)
**Alcance:** Revisión exhaustiva de fórmulas, lógica de módulos, coherencia cruzada y evaluación profesional

---

## 1. Resumen Ejecutivo

Gestión Importadora es un software de gestión tributaria y contable para PYMES chilenas (específicamente EIRL que importan desde China y revenden en MercadoLibre Chile). Tras una auditoría exhaustiva de todos los módulos, fórmulas y flujos de datos:

| Aspecto | Calificación | Observación |
|---------|-------------|-------------|
| **Fórmulas tributarias** | ✅ Correctas | Todas alineadas con legislación vigente |
| **Coherencia entre módulos** | ✅ Sólida | Flujo Ventas → F29 → F22 consistente |
| **Cálculos IVA** | ✅ Correcto | 19/119 para boletas, 19% para facturas |
| **PPM** | ✅ Correcto | Tasas correctas por régimen + Ley 21.755 |
| **IDPC** | ✅ Correcto | Tasas diferenciadas 14D8/14D3/14A |
| **IGC** | ✅ Correcto | 8 tramos actualizados |
| **Manejo de datos** | ✅ Robusto | IndexedDB + localStorage con migración |
| **Nivel profesional** | ⚠️ Parcial | Ver sección 8 |

---

## 2. Verificación de Fórmulas por Módulo

### 2.1 Ventas (`Ventas.jsx` + `calcVenta`)

| Fórmula | Implementación | Base Legal | Estado |
|---------|---------------|------------|--------|
| IVA Débito | `total * 19 / 119` | Art. 14 DL 825 (IVA incluido en boleta) | ✅ |
| Base Neta | `total - ivaDebito` | Art. 15 DL 825 | ✅ |
| Comisión ML | `total * (comisionPct / 100)` | Tarifas ML Chile 2025 | ✅ |
| Comisión Extra | `comisionExtra` (CLP directo) | N/A — cargos operativos | ✅ |
| Ingreso Neto | `total - comision - comisionExtra` | Lógica contable | ✅ |
| Utilidad Bruta | `ingresoNeto - costo` | Art. 30 LIR (costo de ventas) | ✅ |
| Margen | `utilidad / ingresoNeto * 100` | Indicador estándar | ✅ |

**Observaciones:**
- La extracción IVA con `19/119` es correcta para boletas electrónicas (precio incluye IVA).
- El CPP (Costo Promedio Ponderado) se calcula correctamente en `recalcCPP()` dentro de constants.js conforme al Art. 30 LIR.
- Las Notas de Crédito (devoluciones) generan montos negativos que se propagan correctamente al F29.

### 2.2 Importaciones (`Importaciones.jsx` + `calcImportacion`)

| Fórmula | Implementación | Base Legal | Estado |
|---------|---------------|------------|--------|
| CIF | `FOB + flete + seguro` | Valoración Aduanera OMC | ✅ |
| Arancel | `CIF * tasaArancel / 100` | Arancel Aduanero Nacional | ✅ |
| Base IVA Import | `CIF + arancel` | Art. 11 DL 825 | ✅ |
| IVA Crédito | `baseIVA * 0.19` | Art. 23 DL 825 | ✅ |
| Costo Total | `FOB + flete + seguro + arancel + IVA + gastos` | NIC 2 / Art. 30 LIR | ✅ |
| Costo Unitario | `costoTotal / unidades` | CPP | ✅ |

**Observaciones:**
- El IVA de importación se calcula sobre CIF + arancel, no sobre CIF solo. Esto es correcto.
- El IVA importación alimenta correctamente `ivaCredito` en el F29 del mes correspondiente.

### 2.3 F29 — Declaración Mensual (`F29.jsx`)

| Campo | Fórmula | Base Legal | Estado |
|-------|---------|------------|--------|
| IVA Débito (línea 20) | Suma ivaDebito ventas del mes | Art. 64 DL 825 | ✅ |
| IVA Crédito (línea 21) | Suma ivaCredito importaciones del mes | Art. 23 DL 825 | ✅ |
| Remanente anterior (línea 22) | Crédito sobrante del mes anterior | Art. 26 DL 825 | ✅ |
| IVA a pagar (línea 89) | `max(0, débito - crédito - remanente)` | Art. 64 DL 825 | ✅ |
| PPM (línea 90) | `ingresos * tasaPPM(régimen)` | Art. 84(a) LIR | ✅ |
| Total a pagar | `ivaAPagar + ppm + retHonorarios` | F29 SII | ✅ |

**Tasas PPM verificadas:**

| Régimen | Tasa | Fuente | Estado |
|---------|------|--------|--------|
| 14D8 (Pro-Pyme Transparente) | 0.2% | Circ. N°53 SII, Art. 84(a) | ✅ |
| 14D3 (Pro-Pyme General) | 0.125% | Ley 21.755, AC 2025-2027 | ✅ |
| 14A (Semi-Integrado) | 1.5% | Art. 84(a) LIR tasa base | ✅ |

**Observaciones:**
- El sistema de bloqueo/desbloqueo de F29 es correcto: impide modificar declaraciones ya presentadas al SII.
- El remanente de IVA crédito se arrastra correctamente mes a mes.
- La retención de honorarios (13% transitorio Ley 21.133) está implementada.

### 2.4 F22 — Declaración Anual (`F22.jsx`)

| Cálculo | Fórmula | Base Legal | Estado |
|---------|---------|------------|--------|
| Ingresos brutos | Suma ventas completadas del año | Art. 29 LIR | ✅ |
| Costos directos | Suma costos venta del año | Art. 30 LIR | ✅ |
| Gastos | Remuneraciones + honorarios + comisiones | Art. 31 LIR | ✅ |
| RLI (Renta Líq. Imponible) | `ingresos - costos - gastos` | Art. 33 LIR | ✅ |
| IDPC 14D8 | 0% (transparente) | Art. 14D N°8 LIR | ✅ |
| IDPC 14D3 | 12.5% (transitorio 2025) | Ley 21.210, Art. 14D N°3 | ✅ |
| IDPC 14A | 27% | Art. 14A LIR | ✅ |
| IGC | 8 tramos progresivos en UTA | Art. 52 LIR | ✅ |
| Crédito PPM | PPM pagados durante el año | Art. 93 LIR | ✅ |
| Pérdidas anteriores | Arrastre ilimitado | Art. 31 N°3 LIR | ✅ |

**Tramos IGC verificados (AT 2025-2026):**
| Tramo | Desde (UTA) | Hasta (UTA) | Tasa |
|-------|-------------|-------------|------|
| 1 | 0 | 13.5 | 0% |
| 2 | 13.5 | 30 | 4% |
| 3 | 30 | 50 | 8% |
| 4 | 50 | 70 | 13.5% |
| 5 | 70 | 90 | 23% |
| 6 | 90 | 120 | 30.4% |
| 7 | 120 | 310 | 35% |
| 8 | 310+ | ∞ | 40% |

**Observaciones:**
- Los 8 tramos IGC están correctamente implementados en `calcIGC()`.
- La función `calcIDPC()` diferencia correctamente entre los tres regímenes.
- El crédito por IDPC en régimen 14A (65%) está implementado en `creditoIDPC_14A()`.
- RAI/SAC/REX se calculan para regímenes 14D3 y 14A (no aplican en 14D8).

### 2.5 Proyecciones (`Proyecciones.jsx`)

| Aspecto | Estado |
|---------|--------|
| Extrapolación lineal 12 meses | ✅ |
| IDPC proyectado usa `calcIDPC()` dinámico | ✅ (corregido en Fase G) |
| Estimación PPM anual | ✅ |
| Indicadores de rentabilidad | ✅ |

### 2.6 Inventario (`Inventario.jsx`)

| Aspecto | Estado |
|---------|--------|
| CPP (Costo Promedio Ponderado) | ✅ Recalculado en cada importación |
| Control de stock | ✅ Descuenta en venta, repone en devolución |
| Historial de movimientos | ✅ Trazabilidad completa |
| Alertas stock mínimo | ✅ |
| Mermas/bajas (`handleBaja`) | ✅ Implementado |

### 2.7 Motor Tributario (`constants.js`)

| Función | Propósito | Verificación |
|---------|-----------|-------------|
| `tasaPPM(regime, override, year)` | Tasa PPM por régimen | ✅ Diferencia 14D8/14D3/14A con año |
| `calcIDPC(regime, rli, year)` | IDPC según régimen | ✅ 0%/12.5%/27% |
| `calcIGC(baseImponible, utaAnual)` | IGC 8 tramos | ✅ Progresivo correcto |
| `creditoIDPC_14A(idpc)` | Crédito 65% integrado | ✅ |
| `recalcCPP(productos, importaciones)` | CPP Art. 30 LIR | ✅ |
| `recalcVentasMensuales(...)` | Consolidación mensual | ✅ |

---

## 3. Coherencia entre Módulos

### 3.1 Flujo de Datos Principal

```
Importaciones → IVA Crédito → F29 (línea 21) ✅
Importaciones → CPP → Costo en Ventas ✅
Ventas → IVA Débito → F29 (línea 20) ✅
Ventas → Ingresos → PPM (F29 línea 90) ✅
F29 (12 meses) → F22 (acumulado anual) ✅
F29 PPM pagados → F22 crédito PPM ✅
Ventas Ingresos → F22 línea 103 ✅
Ventas Costos → F22 línea 106 ✅
Configuración Régimen → PPM/IDPC/IGC correctos ✅
```

### 3.2 Verificaciones de Integridad (Auditoría)

Las 10 verificaciones automáticas de `Auditoria.jsx`:

| # | Verificación | Estado |
|---|-------------|--------|
| 1 | Ventas: IVA = 19/119 del total | ✅ |
| 2 | IVA: Débito - Crédito = Lo declarado en F29 | ✅ (corregido: compara por mes, solo F29 bloqueados) |
| 3 | Importaciones: IVA = 19% de (CIF + Arancel) | ✅ |
| 4 | IVA crédito matches importaciones | ✅ |
| 5 | Remanente mes anterior correcto | ✅ |
| 6 | Ingresos anuales F22 matches ventas | ✅ |
| 7 | IGC bien calculado | ✅ |
| 8 | PPM coherente | ✅ (corregido: compara solo meses con F29 bloqueado) |
| 9 | PPM acumulado F22 matches F29 | ✅ |
| 10 | Stock no negativo | ✅ |

### 3.3 Puntos de Coherencia Verificados

- **Régimen → Tasas**: Cambiar régimen en configuración propaga correctamente a PPM, IDPC e IGC.
- **Año → UTM/UTA**: Los valores UTM del año correcto se usan en cada módulo.
- **Devoluciones → NC**: Generan montos negativos que reducen IVA débito, ingresos y utilidad.
- **Bloqueo F29 → F22**: Solo F29 bloqueados se consideran "oficiales" para la declaración anual.
- **Changelog**: Todos los cambios críticos (bloqueo/desbloqueo F29, cambio de régimen) quedan registrados.

---

## 4. Bugs Corregidos en esta Auditoría

### 4.1 Verificación #2 IVA — Diferencia $487.038 (CORREGIDO)
- **Causa raíz**: Comparaba IVA de TODAS las ventas vs solo F29 con estado `pagada`.
- **Fix**: Compara solo contra F29 `bloqueados`, por mes, con advertencia para meses sin F29.

### 4.2 Verificación #8 PPM — Esperado $13.050 vs Declarado $8.156 (CORREGIDO)
- **Causa raíz**: PPM esperado se calculaba sobre TODAS las ventas, pero declarado solo sumaba F29 existentes.
- **Fix**: Calcula PPM esperado solo para meses con F29 bloqueado.

### 4.3 F22 UTM_DIC_2025 — ReferenceError (CORREGIDO)
- **Causa raíz**: Variable `UTM_DIC_2025` nunca definida. Si `utmDic` prop era null, crasheaba.
- **Fix**: `utmDic || 0` con banner de advertencia visual.

### 4.4 ErrorBoundary — localStorage.clear() destructivo (CORREGIDO)
- **Causa raíz**: Borraba TODO el localStorage del origin.
- **Fix**: Solo borra claves `jet::*` con confirmación previa.

### 4.5 Proyecciones IDPC hardcodeado (CORREGIDO)
- **Causa raíz**: Usaba tasas IDPC fijas en vez de `calcIDPC()`.
- **Fix**: Usa `calcIDPC(regime, rliAnual, currentYear)`.

### 4.6 MOD_INFO PPM texto incorrecto (CORREGIDO)
- **Causa raíz**: Agrupaba 14D8 y 14D3 con misma tasa.
- **Fix**: Texto diferenciado con tasas correctas.

---

## 5. Funcionalidades Implementadas

| Funcionalidad | Módulo | Estado |
|--------------|--------|--------|
| Registro de ventas con IVA automático | Ventas | ✅ |
| Comisiones ML por categoría | Ventas | ✅ |
| Comisión extra (cargos adicionales) | Ventas | ✅ (nuevo) |
| Devoluciones con Nota de Crédito | Ventas | ✅ |
| Importaciones con cálculo aduanero | Importaciones | ✅ |
| CPP (Costo Promedio Ponderado) | Inventario | ✅ |
| Control de stock con historial | Inventario | ✅ |
| Mermas y bajas de inventario | Inventario | ✅ |
| F29 mensual con IVA + PPM + honorarios | F29 | ✅ |
| Bloqueo/desbloqueo de declaraciones | F29 | ✅ |
| Checklist pre-bloqueo F29 | F29 | ✅ (nuevo) |
| Badges estimación/oficial | F29 + F22 | ✅ (nuevo) |
| F22 anual con IDPC + IGC | F22 | ✅ |
| Crédito PPM en F22 | F22 | ✅ |
| Proyecciones a 12 meses | Proyecciones | ✅ |
| 10 verificaciones de integridad | Auditoría | ✅ |
| Changelog/bitácora de cambios | Auditoría | ✅ (nuevo) |
| Backup/restore con validación | Storage | ✅ |
| PWA offline | main.jsx | ✅ |
| Modo claro/oscuro | Theme | ✅ |

---

## 6. Seguridad y Persistencia

| Aspecto | Implementación | Estado |
|---------|---------------|--------|
| Datos en IndexedDB | JetManagerDB con migración | ✅ |
| Backup en localStorage | Clave `jet::` prefijada | ✅ |
| Schema validation (backup) | `backupSchema.js` con tipos y rangos | ✅ |
| ErrorBoundary selectivo | Solo borra datos Gestión Importadora | ✅ |
| Sin envío a servidores externos | Datos 100% locales | ✅ |
| Cuota de almacenamiento | `getUsage()` con alertas | ✅ |

---

## 7. Suite de Tests

- **89 tests** en `constants.test.js` — todos pasan
- Cobertura: Motor tributario (PPM, IDPC, IGC, IVA, CPP, recalcVentasMensuales)
- **Falta**: Tests de componentes React (F29, F22, Ventas, Auditoría)
- **Falta**: Tests de integración end-to-end

---

## 8. Evaluación Profesional: ¿Puede reemplazar a un contador?

### 8.1 Lo que hace bien (nivel profesional)

1. **Fórmulas tributarias correctas**: Todas las tasas, tramos y cálculos están alineados con la legislación chilena vigente (LIR, DL 825, Ley 21.755, Ley 21.210).
2. **Flujo de datos coherente**: El camino Ventas → F29 → F22 es consistente y auditable.
3. **10 verificaciones automáticas**: Detectan inconsistencias que un humano podría pasar por alto.
4. **Registro de cambios**: Trazabilidad de acciones críticas (bloqueos, cambios de régimen).
5. **Devoluciones con NC**: Manejo correcto de notas de crédito y reversión de stock/IVA.
6. **CPP correcto**: Valorización de inventario conforme al Art. 30 LIR.

### 8.2 Lo que NO reemplaza de un contador

1. **No genera DTE (Documentos Tributarios Electrónicos)**: No emite boletas ni facturas. El usuario debe usar SII o un sistema de facturación autorizado.
2. **No presenta declaraciones al SII**: Solo calcula los montos. El usuario debe ingresar manualmente al portal SII.
3. **No maneja múltiples contribuyentes**: Diseñado para una sola EIRL.
4. **No tiene libro de compra/venta SII**: No genera los libros electrónicos obligatorios.
5. **No conecta con bancos**: No concilia movimientos bancarios.
6. **Sin firma electrónica SII**: No puede firmar documentos tributarios.
7. **Juicio profesional**: Situaciones complejas (reorganizaciones, operaciones con partes relacionadas, etc.) requieren criterio contable experto.

### 8.3 Veredicto

> **Gestión Importadora es una herramienta de apoyo contable de alta calidad**, adecuada para que un micro-empresario (EIRL en régimen Pro-Pyme) **prepare** sus declaraciones con confianza. Sin embargo, **no reemplaza completamente a un contador** porque:
>
> - No genera documentos tributarios electrónicos
> - No interactúa directamente con el SII
> - No cubre situaciones tributarias complejas
>
> **Recomendación**: Usar Gestión Importadora como herramienta principal de gestión y cálculo, y consultar a un contador para revisión anual (F22) y situaciones atípicas.

---

## 9. Métricas del Software

| Métrica | Valor |
|---------|-------|
| Líneas de código (aprox.) | ~12,000 |
| Módulos principales | 8 (Ventas, Importaciones, Inventario, F29, F22, Proyecciones, Auditoría, Config) |
| Tests automatizados | 89 |
| Fórmulas tributarias verificadas | 25+ |
| Verificaciones de integridad | 10 |
| Regímenes soportados | 3 (14D8, 14D3, 14A) |
| Tecnología | React 18 + Vite 5 + IndexedDB |
| Datos personales en nube | 0 (100% local) |
