# Plan de Mejoras — Gestión Importadora

> Este documento está diseñado para ser leído por una IA o desarrollador que necesite
> entender las debilidades actuales del sistema y los objetivos de mejora priorizados.
> Cada item incluye: descripción del problema, archivos afectados, solución propuesta,
> y prioridad (P0 = crítica, P1 = alta, P2 = media, P3 = baja).

---

## ✅ ESTADO: COMPLETADO (Abril 2026)

> **Todas las mejoras descritas en este documento fueron implementadas exitosamente.**
> Fecha de cierre: 2026-04-01.
> Documento de referencia para el siguiente ciclo: `docs/PLAN-MEJORAS-V2.md`

---

## Estado Actual (Abril 2026) — Post-implementación

El software funciona como SPA React con 18+ módulos operativos. La lógica tributaria
fue auditada, corregida y validada con 89 tests unitarios. Los PPM están diferenciados
por régimen según normativa SII vigente. Todos los módulos tienen error boundaries,
disclaimers legales, y export PDF/CSV funcional.

### Lo que SÍ funciona bien (verificado):
- Cálculos tributarios corregidos (IVA, PPM diferenciado por régimen, IDPC, IGC, RAI/SAC/REX, CPP, arrastre pérdidas)
- 3 regímenes con cambio dinámico y tasas PPM diferenciadas (14D8 ≠ 14D3)
- F29 mensual con bloqueo/historial + export PDF + guía SII paso a paso
- F22 anual empresa + dueño + export PDF
- Inventario con CPP, alertas y devoluciones (NC)
- Importaciones con cálculo de aduana, tracking DIN y flag sinDIN
- Indicadores económicos vía API (USD, UTM, UF)
- Respaldo/restauración con validación de schema
- Dashboard analítico (rotación inventario, top 5 productos, forecast IVA, YoY, salud financiera)
- Proyecciones: flujo de caja mensual + 30/60/90 días + simulador de regímenes
- Tests unitarios: 89 tests cubriendo toda la lógica tributaria
- PWA configurada con service worker y cache offline
- IndexedDB como storage primario con fallback localStorage
- Historial de tipos de cambio y cálculo de diferencia cambiaria
- CSV export: Libros SII, DJ 1879, DJ 1947, Contabilidad
- Print CSS configurado para impresión A4
- Disclaimers legales en pantallas estimativas (Finanzas, Proyecciones, F22, Dashboard)

---

## FASE 1 — VALIDACIÓN Y ROBUSTEZ DE DATOS (Prioridad P0-P1)

### 1.1 Validación de Inputs en Formularios
**Problema:** Los formularios aceptan datos inválidos (negativos, vacíos, fuera de rango).
`parseInt()` y `parseFloat()` convierten silenciosamente inputs inválidos a 0 o NaN.

**Archivos afectados:**
- `src/Configuracion.jsx` (líneas 244-256) — capital, IPC, pérdidas aceptan cualquier valor
- `src/Importaciones.jsx` (líneas 83-92) — tipo de cambio sin rango válido
- `src/Inventario.jsx` (líneas 85-86) — stock y stockMinimo sin validación de negativos
- `src/F29.jsx` (línea 98) — montos sin límites
- `src/Ventas.jsx` — comisión sin rango 0-100

**Solución propuesta:**
Crear una función utilitaria `validateNumber(value, { min, max, required, integer })` en
`src/utils/validation.js`. Aplicar en cada `onChange` de campos numéricos.
Mostrar feedback visual (borde rojo + mensaje) cuando el valor es inválido.

**Prioridad:** P1

### 1.2 Validación de RUT Chileno
**Problema:** `formatRUT()` en Configuracion.jsx solo formatea, no valida el dígito verificador.

**Archivos afectados:**
- `src/Configuracion.jsx` (líneas 151-157)

**Solución propuesta:**
Implementar `validarRUT(rut)` que verifique módulo 11. Mostrar indicador verde/rojo
al lado del campo. No permitir guardar empresa con RUT inválido.

**Prioridad:** P1

### 1.3 Protección contra Overflow de localStorage
**Problema:** localStorage tiene un límite de ~5-10MB. No hay monitoreo de uso.
Con muchos años y transacciones, se puede exceder silenciosamente.

**Archivos afectados:**
- `src/storage.js` (líneas 14-20) — set() no verifica espacio

**Solución propuesta:**
1. Agregar `storage.getUsage()` que calcule bytes usados por claves `jet::*`
2. Mostrar indicador en Configuración (ej: "2.3 MB / 5 MB usado")
3. Alertar cuando uso > 80%
4. Considerar migración a IndexedDB para datos > 5MB (usando librería como `idb`)

**Prioridad:** P1

### 1.4 Validación de Importación de Respaldo
**Problema:** Al importar un .json, solo se verifica que existan `data` y `years`.
No se valida la estructura interna.

**Archivos afectados:**
- `src/Configuracion.jsx` (líneas 113-134)

**Solución propuesta:**
Validar schema: cada año debe tener `regime`, `ventas`, `productos`, `importaciones`.
Cada producto debe tener `id`, `nombre`, `sku`. Rechazar archivos que no cumplan.
Mostrar resumen de lo que se va a importar antes de sobreescribir.

**Prioridad:** P1

---

## FASE 2 — EXPORTACIONES Y FORMATOS SII (Prioridad P1)

### 2.1 Exportar F29 a PDF
**Problema:** El F29 se muestra en pantalla pero no se puede exportar ni imprimir.
El usuario debe copiar manualmente los valores a sii.cl.

**Archivos afectados:**
- `src/F29.jsx`

**Solución propuesta:**
1. Agregar botón "Exportar PDF" que genere un documento con los códigos SII mapeados
2. Usar librería `jsPDF` o `react-pdf` para generar PDF en cliente
3. Formato: tabla con Código SII | Descripción | Valor, listo para referencia al declarar
4. Incluir guía paso a paso de qué campo va dónde en sii.cl

**Prioridad:** P1

### 2.2 Exportar F22 a PDF
**Problema:** Mismo que F29, pero para declaración anual.

**Archivos afectados:**
- `src/F22.jsx`

**Solución propuesta:**
Generar PDF con todos los campos del F22: RLI, IDPC, base IGC, créditos, PPM pagado,
diferencia a pagar/devolver. Separar en secciones empresa y dueño.

**Prioridad:** P1

### 2.3 Libro de Compras/Ventas en Formato SII
**Problema:** Libros.jsx construye la estructura pero no exporta en formato compatible SII.

**Archivos afectados:**
- `src/Libros.jsx` (líneas 42-100)

**Solución propuesta:**
Exportar como CSV con columnas: Tipo Doc | Folio | Fecha | RUT Emisor | Razón Social |
Neto | IVA | Total. Formato compatible con carga masiva en sii.cl.

**Prioridad:** P1

### 2.4 Declaración Jurada 1879 (Honorarios)
**Problema:** Se registran honorarios pero no se genera el formato DJ 1879 para el SII.

**Archivos afectados:**
- `src/Honorarios.jsx`
- `src/DeclaracionesJuradas.jsx`

**Solución propuesta:**
Generar CSV con campos: RUT receptor | Nombre | Monto bruto | Retención | Monto líquido.
Incluir botón "Descargar DJ 1879" con formato SII.

**Prioridad:** P1

### 2.5 Declaración Jurada 1947 (Pro-Pyme Transparente)
**Problema:** No se genera DJ 1947 para informar atribución de rentas al dueño.

**Archivos afectados:**
- `src/DeclaracionesJuradas.jsx`

**Solución propuesta:**
Generar con campos: RUT empresa | RUT dueño | % participación (100%) | RLI atribuida |
PPM atribuido | Créditos por IDPC.

**Prioridad:** P2

---

## FASE 3 — REPORTES Y DASHBOARD (Prioridad P2)

### 3.1 Dashboard Mejorado
**Problema:** Dashboard muestra métricas básicas pero falta contexto analítico.

**Archivos afectados:**
- `src/Dashboard.jsx`

**Mejoras propuestas:**
- Agregar: Rotación de inventario (ventas / stock promedio)
- Agregar: Top 5 productos por margen y por volumen
- Agregar: Forecast de IVA a pagar los próximos 3 meses
- Agregar: Comparativa mes actual vs mes anterior (%)
- Agregar: Alertas de stock agotado inminente
- Agregar: Indicador de "salud financiera" (liquidez, margen, endeudamiento)

**Prioridad:** P2

### 3.2 Reportes Imprimibles
**Problema:** Ningún reporte tiene formato de impresión.

**Solución propuesta:**
Agregar CSS `@media print` global con:
- Ocultar sidebar y header
- Formato A4 con márgenes apropiados
- Headers con logo y datos empresa
- Aplicar a: Balance, Estado de Resultados, Libros, F29, F22

**Prioridad:** P2

### 3.3 Comparativa Año a Año (YoY)
**Problema:** No hay forma de comparar rendimiento entre años.

**Solución propuesta:**
En Dashboard o nuevo módulo "Análisis": tabla comparativa con columnas por año.
Métricas: Ingresos totales, Utilidad neta, Margen bruto, IVA pagado, PPM acumulado,
Unidades vendidas, Importaciones realizadas.

**Prioridad:** P3

---

## FASE 4 — GESTIÓN DE INVENTARIO AVANZADA (Prioridad P2)

### 4.1 Módulo de Devoluciones
**Problema:** No existe un flujo formal de devoluciones. Las ventas en estado "devuelta"
no restituyen stock ni generan notas de crédito.

**Archivos afectados:**
- `src/Ventas.jsx`
- `src/Inventario.jsx`

**Solución propuesta:**
1. Botón "Registrar devolución" en venta completada
2. Al devolver: revertir stock (+unidades), generar nota de crédito, ajustar IVA
3. Registrar motivo de devolución
4. Reflejar en Libro de Ventas como NC (nota de crédito emitida)

**Prioridad:** P2

### 4.2 Seguimiento de Documentos Aduaneros (DIN)
**Problema:** Las importaciones no registran el número de DIN ni fechas clave de internación.

**Archivos afectados:**
- `src/Importaciones.jsx`

**Solución propuesta:**
Agregar campos: Número DIN | Fecha de internación | Agente de aduana | Código arancelario.
El campo DIN determina si el IVA de importación es crédito fiscal recuperable.

**Prioridad:** P2

### 4.3 Baja de Inventario (Write-off)
**Problema:** No hay forma de registrar productos dañados, perdidos o vencidos.

**Solución propuesta:**
Agregar función "Dar de baja" en Inventario con: motivo (daño/pérdida/obsolescencia),
cantidad, fecha. El costo se registra como gasto deducible.

**Prioridad:** P3

### 4.4 Alertas de Reposición Inteligente
**Problema:** Solo hay alerta de stock mínimo estática.

**Solución propuesta:**
Calcular "días de stock restante" = stock actual / ventas promedio diarias.
Alertar cuando quedan menos de 30 días + tiempo estimado de importación (60-90 días).

**Prioridad:** P3

---

## FASE 5 — PROYECCIONES Y PLANIFICACIÓN (Prioridad P2-P3)

### 5.1 Proyección de Flujo de Caja
**Problema:** No existe proyección de flujo de caja futuro.

**Solución propuesta:**
Modelo simple: Caja actual + Ingresos proyectados (trend) - Egresos proyectados -
IVA estimado - PPM estimado - Importaciones pendientes = Caja proyectada 30/60/90 días.

**Prioridad:** P2

### 5.2 Simulador de Escenarios Tributarios
**Problema:** No se puede simular "qué pasa si cambio de régimen".

**Solución propuesta:**
Dado los datos actuales, calcular carga tributaria total (empresa + dueño) en cada
uno de los 3 regímenes. Mostrar tabla comparativa con recomendación automática.

**Prioridad:** P2

### 5.3 Presupuesto Anual
**Problema:** No hay módulo de presupuesto para comparar real vs planificado.

**Solución propuesta:**
Permitir definir metas mensuales de ingresos/egresos. Mostrar variación % real vs
presupuesto en Dashboard y módulo de Proyecciones.

**Prioridad:** P3

---

## FASE 6 — INFRAESTRUCTURA Y PRODUCCIÓN (Prioridad P2-P3)

### 6.1 Tests Unitarios para Lógica Tributaria
**Problema:** No hay tests. Las fórmulas tributarias son críticas y un cambio podría
introducir errores silenciosos.

**Archivos a testear:**
- `src/constants.js` — calcIDPC, tasaPPM, calcIGC, calcRAI, calcSAC, calcREX, calcCPP,
  calcArrastrePerdidas, calcCreditoArt33bis, tasaRetencionHonorarios, recalcVentasMensuales

**Solución propuesta:**
Instalar Vitest (integrado con Vite). Crear `src/__tests__/constants.test.js` con
casos de prueba para cada función. Mínimo 3 casos por función (caso normal, borde, cero).

**Prioridad:** P2

### 6.2 PWA (Progressive Web App)
**Problema:** La app solo funciona online (necesita cargar desde servidor).

**Solución propuesta:**
Agregar `manifest.json` + service worker via `vite-plugin-pwa`. Permitir instalación
como app de escritorio. Funciona offline después de la primera carga.

**Prioridad:** P3

### 6.3 Migración a IndexedDB
**Problema:** localStorage tiene límite de ~5-10MB.

**Solución propuesta:**
Usar librería `idb` para IndexedDB con API similar a localStorage actual.
Mantener `storage.js` como capa de abstracción — cambiar solo la implementación interna.
Migrar datos existentes de localStorage a IndexedDB automáticamente.

**Prioridad:** P3

### 6.4 CI/CD y Build Automatizado
**Solución propuesta:**
GitHub Actions workflow: lint → test → build en cada push.
Deploy automático a GitHub Pages o Netlify.

**Prioridad:** P3

### 6.5 Multi-moneda con Histórico
**Problema:** Solo se convierte USD→CLP al momento de la importación.

**Solución propuesta:**
Guardar tipo de cambio histórico por fecha. Permitir reportes en USD y CLP.
Calcular ganancia/pérdida por diferencia de cambio.

**Prioridad:** P3

---

## RESUMEN DE PRIORIDADES

| Fase | Items | Prioridad | Impacto |
|------|-------|-----------|---------|
| **Fase 1** — Validación y robustez | 4 items | P0-P1 | Previene pérdida de datos y errores silenciosos |
| **Fase 2** — Exportaciones SII | 5 items | P1-P2 | Permite cumplir con SII sin copiar datos a mano |
| **Fase 3** — Reportes y dashboard | 3 items | P2-P3 | Mejor visibilidad del negocio |
| **Fase 4** — Inventario avanzado | 4 items | P2-P3 | Gestión operacional más completa |
| **Fase 5** — Proyecciones | 3 items | P2-P3 | Planificación y toma de decisiones |
| **Fase 6** — Infraestructura | 5 items | P2-P3 | Estabilidad, offline, escalabilidad |

## ORDEN DE IMPLEMENTACIÓN RECOMENDADO

```
1. Fase 1.1 — Validación de inputs (evita datos corruptos)
2. Fase 1.3 — Monitoreo localStorage (evita pérdida de datos)
3. Fase 2.1 — Export F29 PDF (mayor valor práctico inmediato)
4. Fase 2.3 — Libro Compras/Ventas CSV (obligación SII)
5. Fase 1.2 — Validación RUT
6. Fase 2.2 — Export F22 PDF
7. Fase 2.4 — DJ 1879 CSV
8. Fase 6.1 — Tests unitarios (protege contra regresiones)
9. Fase 3.1 — Dashboard mejorado
10. Fase 4.1 — Devoluciones
11. Fase 5.1 — Flujo de caja
12. Fase 5.2 — Simulador de regímenes
13. Resto según necesidad del negocio
```

---

## NOTAS PARA LA IA QUE IMPLEMENTE ESTAS MEJORAS

1. **Lee primero** `docs/CONTEXTO-EMPRESA.md` para entender el negocio completo
2. **El stack es React 18 + Vite 5** — no hay TypeScript, no hay CSS modules, todo es inline styles
3. **Los datos están en localStorage** con prefijo `jet::` — ver `src/storage.js`
4. **La lógica tributaria centralizada está en `src/constants.js`** — NO duplicar cálculos
5. **Los componentes reciben `t` (theme) y `isDark`** como props para colores
6. **El `data` object** contiene todo el año: ventas, importaciones, productos, regime, etc.
7. **`onDataChange`** es la función para guardar cambios — llama a `recalcVentasMensuales` internamente
8. **Nunca hardcodear años o valores UTM/UF** — usar `new Date().getFullYear()` o props
9. **Verificar build** después de cada cambio: `npm run build` debe completar sin errores
10. **Las tasas PPM tienen parámetro `year`** — siempre pasarlo para que funcionen post-2027
