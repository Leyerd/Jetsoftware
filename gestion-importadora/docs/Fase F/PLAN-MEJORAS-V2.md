# Plan de Mejoras V2 — Gestión Importadora

**Fecha:** 2026-04-02
**Versión anterior:** `PLAN-DE-MEJORAS.md` (completado), `Mejoras chatgpt.md` (completado)
**Alcance:** Evaluación de producción + roadmap de mejoras para el siguiente ciclo

---

## 1. Evaluación: ¿Está listo para uso real?

### Veredicto: SI, con reservas documentadas

Gestión Importadora **está listo para uso operativo real** como herramienta principal de gestión
de JET EIRL. El software cubre el 100% del ciclo contable-tributario de una EIRL
importadora chilena y puede usarse para:

- Gestionar inventario, importaciones y ventas del día a día
- Preparar declaraciones F29 mensuales (con guía paso a paso para sii.cl)
- Preparar declaraciones F22 anuales (empresa + dueño IGC)
- Generar DJ 1879 y DJ 1947 en formato CSV
- Analizar rentabilidad, proyecciones y flujo de caja
- Respaldar y restaurar la base de datos completa

### Lo que SÍ se puede confiar (verificado con 89 tests + auditoría normativa):

| Área | Estado | Detalle |
|------|--------|---------|
| IVA 19% (Art. 14 DL 825) | ✅ Correcto | Débito 19/119, crédito por importaciones con DIN |
| IDPC por régimen | ✅ Correcto | 14D8=0%, 14D3=12.5% (AT2026-2027), 14A=27% |
| PPM por régimen | ✅ Correcto | 14D8=0.2% permanente, 14D3=0.125% rebajada, 14A=1.5% ref. |
| IGC tramos UTA | ✅ Correcto | 8 tramos Art. 52 LIR con rebajas Circular N°62 |
| CPP inventario | ✅ Correcto | Art. 30 LIR, costo promedio ponderado |
| RAI/SAC/REX | ✅ Correcto | Art. 14 LIR, orden de imputación de retiros |
| Arrastre pérdidas | ✅ Correcto | Art. 31 N°3 LIR con reajuste IPC |
| Retención honorarios | ✅ Correcto | Ley 21.133: 15.25% (2026), progresiva hasta 17% |
| Factor crédito IDPC | ✅ Correcto | 14D3: tasa/(1-tasa), 14A: 65% parcial |

### Reservas y limitaciones conocidas (documentadas en la app con disclaimers):

| Limitación | Impacto | Mitigación |
|------------|---------|------------|
| Art. 33 bis simplificado (4% fijo) | Bajo para EIRL típica | Warning visible en UI + comentarios en código |
| PPM 14A es referencial (1.5%) | Medio si se usa 14A | Nota en F29 advierte verificar en sii.cl |
| Retiro seguro 80% es heurística | Bajo (gestión, no norma) | Disclaimer amarillo en Finanzas |
| Proyecciones son estimaciones | Medio | Disclaimer legal prominente en Proyecciones |
| IGC para 14D3/14A basado en retiros del sistema | Medio si hay otros ingresos | Disclaimer en F22 personal |
| Sin contabilidad formal completa | Bajo para 14D8 simplificado | Nota en Contabilidad que sugiere contador |
| Validación de inputs es en submit, no real-time | Bajo | Funciona, pero UX mejorable |

### Recomendación práctica para el dueño:

1. **Usar Gestión Importadora como herramienta principal** para el día a día y preparación de declaraciones
2. **Contrastar con la propuesta de F22 del SII** en abril (el SII pre-llena datos)
3. **Consultar contador** solo para situaciones excepcionales (cambio de régimen, auditoría SII, etc.)
4. **Respaldar mensualmente** la base de datos desde Configuración

---

## 2. Arquitectura actual (verificada)

```
18+ módulos JSX
├── Dashboard (analítico: rotación, top 5, forecast IVA, YoY, salud financiera)
├── Inventario (CPP, alertas, categorías, proveedores)
├── Importaciones (aduana TLC, DIN, sinDIN, tipos de cambio)
├── Ventas (ML comisiones, NC/devoluciones, tipos documento)
├── Libros (Compras/Ventas SII, diario, mayor, CSV export)
├── Contabilidad (Balance, EERR, Flujo de Caja, gastos)
├── F29 (IVA + PPM + retención hon., PDF export, guía SII)
├── F22 (empresa + dueño IGC, 3 regímenes, PDF export)
├── Honorarios (retención Ley 21.133, DJ 1879)
├── Calendario (vencimientos F29, DJ, F22)
├── Rentabilidad (margen producto, ROI lote, punto equilibrio)
├── Finanzas (retiro seguro, IGC proyectado, patrimonio)
├── Proyecciones (flujo caja, 30/60/90, tributaria, simulador regímenes)
├── Declaraciones Juradas (DJ 1879, DJ 1947, DJ 1948, CSV)
├── Activos Fijos (3 métodos depreciación, Art. 33 bis)
├── Plan de Cuentas (GL account codes)
├── Auditoría (10 checks integridad, stats, export DB)
└── Configuración (empresa, régimen, API, backup/restore)

Infraestructura:
├── constants.js (motor tributario centralizado, 482+ líneas)
├── storage.js (IndexedDB + localStorage fallback + migración)
├── theme.js (dark/light, 44 tokens por tema)
├── utils/validation.js (números, RUT módulo 11, fechas)
├── utils/pdfExport.js (jsPDF A4 con header empresa)
├── utils/csvExport.js (CSV con BOM UTF-8, escape correcto)
├── utils/backupSchema.js (validación de respaldo importado)
├── utils/currencyHistory.js (historial TC, diferencia cambio)
├── __tests__/constants.test.js (89 tests tributarios)
└── PWA: vite-plugin-pwa + manifest + service worker
```

---

## 3. Mejoras propuestas — Ciclo V2

### FASE 1 — UX y Robustez (Prioridad P1)

#### 1.1 Validación en tiempo real (onChange)
**Estado actual:** La validación existe (`utils/validation.js`) y se aplica al guardar formularios.
**Mejora:** Aplicar validación en cada `onChange` para feedback inmediato (borde rojo + mensaje
mientras el usuario escribe). Actualmente el usuario solo ve errores al presionar "Guardar".

**Archivos:** Configuracion.jsx, Importaciones.jsx, Inventario.jsx, Ventas.jsx, Honorarios.jsx
**Esfuerzo:** Medio (refactor de handlers onChange en cada form)
**Prioridad:** P1

#### 1.2 Indicador visual de almacenamiento en Configuración
**Estado actual:** `storage.getUsage()` existe y calcula bytes, pero no se muestra prominentemente en UI.
**Mejora:** Agregar barra de progreso visual en Configuración mostrando uso de IndexedDB/localStorage
con colores verde/amarillo/rojo según porcentaje.

**Archivos:** Configuracion.jsx
**Esfuerzo:** Bajo
**Prioridad:** P2

#### 1.3 Notificaciones push del Calendario
**Estado actual:** Calendario.jsx muestra vencimientos pero no envía recordatorios.
**Mejora:** Usar la API de Notifications del navegador (ya PWA) para recordar:
- F29 vence en 3 días (día 17 del mes)
- DJ 1879 vence en 7 días (20 de marzo)
- F22 vence en 7 días (mediados de abril)

**Archivos:** Calendario.jsx, App.jsx (solicitar permiso de notificaciones)
**Esfuerzo:** Medio
**Prioridad:** P2

---

### FASE 2 — Integridad de datos (Prioridad P1-P2)

#### 2.1 Cierre mensual contable
**Problema:** No hay concepto de "cierre" mensual. Los datos de meses pasados pueden editarse
libremente, lo que puede alterar F29 ya declarados.
**Mejora:** Agregar botón "Cerrar mes" que:
1. Bloquea edición de ventas/importaciones/gastos del mes cerrado
2. Toma snapshot de los totales al momento del cierre
3. Permite reapertura con confirmación explícita
4. Muestra indicador visual de meses cerrados vs abiertos

**Archivos:** Nuevo campo `mesesCerrados[]` en data, validación en Ventas/Importaciones/Contabilidad
**Esfuerzo:** Alto
**Prioridad:** P1

#### 2.2 Bitácora de cambios (audit trail)
**Problema:** No hay registro de quién/cuándo cambió qué dato. Si un número se modifica
accidentalmente, no hay forma de rastrear el cambio.
**Mejora:** Agregar array `changelog[]` en data que registre:
`{ fecha, modulo, accion, campo, valorAnterior, valorNuevo }`
Mostrar en módulo Auditoría como pestaña "Historial de cambios".

**Archivos:** storage.js (interceptar set), Auditoria.jsx (nueva pestaña)
**Esfuerzo:** Alto
**Prioridad:** P2

#### 2.3 Conciliación inventario físico vs sistema
**Problema:** No hay forma de registrar un conteo físico y comparar con el stock del sistema.
**Mejora:** Agregar función "Toma de inventario" en Inventario.jsx:
1. Listar todos los productos con campo "cantidad física"
2. Calcular diferencias (sistema vs físico)
3. Generar ajustes automáticos (merma/sobrante)
4. Registrar como gasto deducible si es merma

**Archivos:** Inventario.jsx
**Esfuerzo:** Medio
**Prioridad:** P2

---

### FASE 3 — Funcionalidades de negocio (Prioridad P2)

#### 3.1 Módulo de gastos recurrentes
**Problema:** Gastos mensuales fijos (arriendo bodega, internet, suscripciones) deben ingresarse
manualmente cada mes.
**Mejora:** Permitir definir gastos recurrentes con:
- Monto, categoría, frecuencia (mensual/trimestral/anual)
- Auto-generación al inicio de cada mes
- Editable antes de confirmar

**Archivos:** Contabilidad.jsx o nuevo GastosRecurrentes.jsx
**Esfuerzo:** Medio
**Prioridad:** P2

#### 3.2 Presupuesto anual vs real
**Problema:** No hay forma de definir metas y comparar el rendimiento real vs planificado.
**Mejora:** Agregar pestaña "Presupuesto" en Proyecciones o Dashboard:
- Definir meta mensual de ingresos y tope de egresos
- Mostrar variación % real vs presupuesto
- Semáforo visual (verde si dentro de meta, rojo si excede)

**Archivos:** Proyecciones.jsx o Dashboard.jsx
**Esfuerzo:** Medio
**Prioridad:** P3

#### 3.3 Baja de inventario (write-off)
**Problema:** No hay forma formal de registrar productos dañados, perdidos o vencidos.
**Mejora:** Botón "Dar de baja" en Inventario:
- Motivo: daño / pérdida / obsolescencia / vencimiento
- Cantidad y fecha
- Registrar costo como gasto deducible (Art. 31 N°1 LIR)
- Ajustar stock automáticamente

**Archivos:** Inventario.jsx
**Esfuerzo:** Bajo
**Prioridad:** P2

#### 3.4 Multi-proveedor por producto
**Problema:** Cada producto tiene un solo proveedor. En la práctica, el mismo producto puede
comprarse a distintos proveedores con precios diferentes.
**Mejora:** Cambiar `proveedor` (string) a `proveedores[]` (array) con:
- Nombre, plataforma, precio unitario, lead time estimado
- Selección de proveedor al crear importación

**Archivos:** Inventario.jsx, Importaciones.jsx, data schema
**Esfuerzo:** Alto
**Prioridad:** P3

---

### FASE 4 — Motor tributario avanzado (Prioridad P2-P3)

#### 4.1 Versionado de parámetros normativos
**Problema:** Las tasas y reglas tributarias están hardcodeadas con `if (year <= 2027)`.
Cada cambio legal requiere modificar el código.
**Mejora:** Crear objeto de configuración normativa por año:
```
NORMAS[2026] = { idpc14d3: 0.125, ppm14d8: 0.002, ppm14d3: 0.00125, ... }
NORMAS[2028] = { idpc14d3: 0.15, ppm14d8: 0.002, ppm14d3: 0.0025, ... }
```
Permite agregar años futuros sin tocar la lógica de cálculo.

**Archivos:** constants.js (refactor mayor)
**Esfuerzo:** Alto
**Prioridad:** P2

#### 4.2 Art. 33 bis completo
**Problema:** Actualmente calcula 4% fijo. La norma real tiene escalas por ingreso:
- Ingresos ≤ 25.000 UF: crédito 6% (activos nuevos) o 4%
- Ingresos 25.000-100.000 UF: descuento proporcional
- Condición de permanencia 3 años

**Mejora:** Recibir UF de ingresos como parámetro, aplicar escala correcta,
agregar checkbox "activo nuevo" para el 6%, validar permanencia.

**Archivos:** constants.js (`calcCreditoArt33bis`), ActivosFijos.jsx, F22.jsx
**Esfuerzo:** Medio
**Prioridad:** P3

#### 4.3 PPM variable para 14A
**Problema:** El 1.5% es referencial. En la práctica el SII puede fijar otra tasa.
**Mejora:** Agregar campo editable "Tasa PPM vigente" en Configuración para régimen 14A,
con valor default 1.5% pero modificable por el usuario si el SII le asignó otra.

**Archivos:** Configuracion.jsx, constants.js (leer tasa personalizada de data)
**Esfuerzo:** Bajo
**Prioridad:** P2

---

### FASE 5 — Infraestructura y escalabilidad (Prioridad P3)

#### 5.1 CI/CD con GitHub Actions
**Mejora:** Pipeline automático:
- `npm run lint` (agregar ESLint)
- `npx vitest run` (tests)
- `npm run build` (verificar build)
- Deploy automático a GitHub Pages o Netlify

**Esfuerzo:** Medio
**Prioridad:** P3

#### 5.2 TypeScript gradual
**Problema:** Todo el proyecto es JavaScript plano. Los types solo se infieren.
**Mejora:** Migración incremental:
1. Renombrar constants.js → constants.ts (tipos para funciones tributarias)
2. Crear types/data.ts con interfaces para el objeto `data`
3. Ir migrando módulos uno a uno

**Esfuerzo:** Muy alto (largo plazo)
**Prioridad:** P3

#### 5.3 Respaldo automático programado
**Mejora:** Usar service worker para auto-respaldar la DB cada semana:
- Guardar en IndexedDB como snapshot con timestamp
- Mantener últimos 4 respaldos (rotación mensual)
- Mostrar fecha de último respaldo en Configuración
- Alertar si hace más de 30 días sin respaldo

**Archivos:** storage.js, Configuracion.jsx
**Esfuerzo:** Medio
**Prioridad:** P2

#### 5.4 Export a Excel (.xlsx)
**Mejora:** Agregar export a Excel además de CSV para:
- Libros de Compras/Ventas (con formato de moneda CLP)
- Estado de Resultados anual
- Inventario completo
Usar librería `xlsx` o `exceljs` (client-side).

**Archivos:** Nuevos utils, botones en Libros/Contabilidad/Inventario
**Esfuerzo:** Medio
**Prioridad:** P3

---

## 4. Resumen de prioridades V2

| Fase | Items | Prioridad | Impacto |
|------|-------|-----------|---------|
| **Fase 1** — UX y Robustez | 3 items | P1-P2 | Mejor experiencia de uso diario |
| **Fase 2** — Integridad de datos | 3 items | P1-P2 | Previene errores contables y trazabilidad |
| **Fase 3** — Funcionalidades negocio | 4 items | P2-P3 | Operación más completa y eficiente |
| **Fase 4** — Motor tributario | 3 items | P2-P3 | Cumplimiento normativo más preciso |
| **Fase 5** — Infraestructura | 4 items | P2-P3 | Mantenibilidad y escalabilidad |

## 5. Orden de implementación recomendado

```
Prioridad inmediata (próximos 30 días):
  1. Fase 2.1 — Cierre mensual contable (protege datos ya declarados)
  2. Fase 4.3 — PPM variable 14A (campo editable, fácil, alto valor)
  3. Fase 1.1 — Validación onChange real-time (mejor UX)

Prioridad alta (30-60 días):
  4. Fase 3.3 — Baja de inventario (operación diaria)
  5. Fase 2.3 — Conciliación inventario físico
  6. Fase 3.1 — Gastos recurrentes
  7. Fase 5.3 — Respaldo automático

Prioridad media (60-90 días):
  8. Fase 2.2 — Bitácora de cambios
  9. Fase 4.1 — Versionado de parámetros normativos
  10. Fase 1.3 — Notificaciones de vencimientos

Largo plazo (según necesidad):
  11. Fase 5.1 — CI/CD
  12. Fase 3.2 — Presupuesto anual vs real
  13. Fase 4.2 — Art. 33 bis completo
  14. Fase 5.4 — Export Excel
  15. Fase 3.4 — Multi-proveedor
  16. Fase 5.2 — Migración TypeScript
```

---

## 6. Notas para la IA que implemente estas mejoras

1. **Lee primero** `docs/CONTEXTO-EMPRESA.md` para entender el negocio
2. **Lee** `docs/Mejoras chatgpt.md` para la auditoría normativa de referencia
3. **El stack es React 18 + Vite 5** — JavaScript plano, inline styles, no TypeScript
4. **Storage:** IndexedDB primario + localStorage fallback — ver `src/storage.js`
5. **Lógica tributaria centralizada en `src/constants.js`** — NUNCA duplicar cálculos
6. **Props estándar:** `data, currentYear, onDataChange, t (theme), isDark`
7. **Validación existente:** `src/utils/validation.js` — reutilizar, no crear nueva
8. **Tests existentes:** `src/__tests__/constants.test.js` (89 tests) — agregar, no reemplazar
9. **Patrón de disclaimers:** Box amarillo con `AlertCircle` icon — ver Finanzas.jsx como ejemplo
10. **PPM diferenciado:** 14D8 ≠ 14D3 — nunca agruparlos juntos
11. **Verificar build:** `npm run build` + `npx vitest run` después de cada cambio
