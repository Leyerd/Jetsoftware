# Mejoras Pendientes — Fase I

**Fecha:** 4 de abril de 2026
**Base:** Resultado de la implementacion de Fase H+ (P0-P2) + requerimientos adicionales del usuario

---

## Resumen de lo implementado en Fase H+

### Requerimientos del usuario (100% completados)
- [x] Acceso directo de escritorio (start-jet-manager.bat + .vbs + stop)
- [x] Autoguardado local configurable (File System Access API, intervalo y carpeta seleccionable)
- [x] Backup en la nube (Google Drive OAuth, intervalo configurable)

### P0 — Correcciones Criticas (completado)
- [x] P0.1 Tests de componentes React (132 tests: constants, validation, App, Ventas, F29, Auditoria)
- [x] P0.2 Validacion reforzada (validateDate, sanitizeString, sanitizeObject, validateYearMatch)
- [x] P0.3 Manejo de errores en persistencia (retry con backoff, onError callback, verificacion post-save)

### P1 — Mejoras Importantes (completado)
- [x] P1.1 Integracion MercadoLibre API (OAuth, syncOrders, mapeo, deduplicacion)
- [x] P1.2 Libro de compras y ventas electronico (CSV formato SII en Libros.jsx)
- [x] P1.3 Exportacion para contador (PDF multi-pagina con accountantExport.js)
- [x] P1.4 Multi-ano mejorado (carryOverYear: inventario, IVA remanente, perdida acumulada)

### P2 — Mejoras Deseables (completado con gaps)
- [x] P2.1 Dashboard mejorado (KPIs, alertas stock/Pro-Pyme, charts YoY, calendario tributario, top productos, salud financiera)
- [x] P2.2 Modulo de gastos operativos (GastosOperativos.jsx: CRUD, categorias Art. 31, KPIs)
- [x] P2.3 Honorarios mejorados (multi-prestador, retencion automatica, DJ 1879 borrador, impacto RLI)
- [x] P2.4 Configuracion categorias ML (editable en Configuracion, agregar/eliminar, restaurar defaults)
- [x] P2.5 Reportes PDF mejorados (watermark "SIMULACION" en F29/F22, Estado de Resultados PDF, footer disclaimer)

---

## Gaps y mejoras pendientes de Fase H+

Estos items fueron parcialmente implementados o tienen integraciones incompletas que deben resolverse antes de avanzar a P3.

### CRITICO — Integracion de Gastos Operativos en calculos financieros

**Problema:** El modulo `GastosOperativos.jsx` existe y funciona como CRUD independiente, pero sus datos (`data.gastos_operativos`) **no estan integrados** en los calculos financieros del sistema. Los modulos financieros aun usan solo `data.gastos_manuales` (el sistema anterior).

**Archivos a modificar:**

| Archivo | Que falta |
|---------|-----------|
| `F22.jsx` | Incluir `gastos_operativos` deducibles en el calculo de RLI (linea 94) |
| `Contabilidad.jsx` | Sumar `gastos_operativos` a los gastos operacionales del Estado de Resultados |
| `Auditoria.jsx` | Incluir `gastos_operativos` en las verificaciones de integridad y calculo RLI |
| `Finanzas.jsx` | Incluir en el analisis de flujo de caja y gastos totales |
| `Calendario.jsx` | Considerar gastos operativos en las alertas tributarias |
| `DeclaracionesJuradas.jsx` | Incluir en resumen de gastos deducibles |
| `Configuracion.jsx` (linea ~572) | El resumen de datos muestra `gastos_manuales` pero no `gastos_operativos` |

**Decision a tomar:** Determinar si `gastos_operativos` reemplaza a `gastos_manuales` (migrar datos) o si coexisten (sumar ambos en los calculos). Recomendacion: coexistir y mostrar ambos, ya que `gastos_manuales` puede tener datos historicos.

### Historial de cambios de tasas ML (P2.4 incompleto)

El roadmap solicita "Historial de cambios de tasas" para las comisiones ML. Actualmente se pueden editar las tasas en Configuracion, pero no se guarda un registro de cuando se cambiaron. Esto es relevante para auditoria (una tasa aplicada a una venta de marzo no deberia cambiar retroactivamente si se modifica la tasa en junio).

### MercadoLibreSync.jsx / MercadoLibreConfig.jsx (planificados pero no creados)

El plan original proponia componentes separados para la UI de sincronizacion y configuracion ML. En la implementacion actual, la config ML esta integrada directamente en `Configuracion.jsx` y el boton de sync esta en `Ventas.jsx`. Esto funciona pero podria beneficiarse de un componente dedicado si la logica crece.

### Tests de F22.jsx (P0.1 incompleto)

El roadmap pedia tests especificos para F22 (calculo anual, creditos, tramos IGC). Se crearon tests para App, Ventas, F29, Auditoria y validation, pero no hay un `F22.test.jsx` dedicado.

### Cobertura de tests limitada

Se tienen 132 tests (vs 89 originales), pero la cobertura de componentes es basica (renderizado + props). Faltan tests de interaccion mas profundos:
- Registro y edicion de ventas (flujo completo con modal)
- Bloqueo/desbloqueo de F29 y su efecto en datos
- Devoluciones y su impacto en stock e IVA
- Importacion/exportacion de backups
- Flujo OAuth de MercadoLibre (mock de window.open)

---

## P3 — Largo Plazo (pendiente completo)

Estos items estaban fuera del alcance de Fase H+ pero son el siguiente paso natural.

### P3.1 Integracion SII (Semi-automatica)
- Pre-llenar formularios en formato compatible con SII
- Generar archivos XML/CSV para importar en sii.cl
- Links directos a las paginas SII relevantes
- Validacion cruzada: pegar datos del SII y comparar con Gestión Importadora
- **Dependencia:** Requiere definir contratos de datos para cada formulario SII

### P3.2 Multiples Contribuyentes
- Selector de contribuyente por RUT
- Datos completamente separados por contribuyente
- Dashboard consolidado para contadores
- Sistema de permisos (admin vs vista)
- **Dependencia:** Requiere refactorizar el modelo de datos (actualmente todo esta bajo un solo "namespace" en storage)

### P3.3 Facturacion Electronica Basica
- Conectar con API de proveedor de facturacion (Bsale, Nubox, o similar)
- Emitir boletas/facturas electronicas desde Gestión Importadora
- Recibir folio y timbre del DTE
- **Dependencia:** Requiere cuenta con proveedor de facturacion + API key

### P3.4 Conciliacion Bancaria
- Importar cartola bancaria (CSV/OFX del banco)
- Matching automatico: pagos ML, pagos F29, transferencias
- Identificar movimientos no conciliados
- Saldo real vs saldo contable
- **Dependencia:** Formato CSV varia por banco, necesita parsers por institución

### P3.5 Analisis de Rentabilidad por Producto
- Rentabilidad por SKU: ventas - costo CPP - comisiones - flete proporcional
- Rotacion de inventario individual (ya existe parcialmente en Dashboard)
- Ranking de productos mas/menos rentables
- Sugerencias de pricing basadas en margenes objetivo
- **Nota:** El Dashboard ya tiene "Top 5 Mayor Utilidad" y "Alertas de Stock", pero falta un modulo dedicado con analisis mas profundo

---

## P4 — Vision Futura (pendiente completo)

### P4.1 Modo SaaS (Cloud)
- Backend Node.js/Python + PostgreSQL
- Autenticacion de usuarios con roles
- Datos cifrados en la nube
- Acceso multi-dispositivo
- Backups automaticos del lado del servidor
- **Nota:** El backup a Google Drive implementado en Fase H+ es un primer paso hacia esto

### P4.2 Inteligencia Artificial
- Prediccion de ventas (historial + estacionalidad)
- Deteccion de anomalias tributarias
- Sugerencias de optimizacion fiscal (dentro del marco legal)
- Chatbot para dudas tributarias basicas
- Clasificacion automatica de gastos por categoria

### P4.3 Marketplace de Integraciones
- Shopify / WooCommerce (ademas de ML que ya esta)
- Bsale / Nubox (facturacion)
- Banco Estado / Banco Chile (cartola)
- SII (pre-llenado)
- Correos de Chile / Chilexpress (tracking)
- AliExpress / Alibaba (importaciones)

### P4.4 App Movil
- PWA mejorada o app nativa (React Native)
- Registrar ventas desde el celular
- Escanear boletas/facturas con OCR
- Notificaciones push de fechas tributarias
- Dashboard simplificado

---

## Orden de prioridad recomendado para Fase I

```
INMEDIATO (pre-requisito para todo lo demas)
├── Integrar gastos_operativos en F22, Contabilidad, Auditoria, Finanzas
├── Test de F22.jsx
└── Corregir resumen datos en Configuracion

CORTO PLAZO
├── P3.5 Modulo de rentabilidad por producto (extension natural del Dashboard)
├── P3.1 Integracion SII semi-automatica (pre-llenado XML/CSV)
├── Ampliar cobertura de tests (interacciones, flujos completos)
└── Historial de cambios de tasas ML

MEDIO PLAZO
├── P3.4 Conciliacion bancaria
├── P3.3 Facturacion electronica (via proveedor API)
└── P3.2 Multiples contribuyentes

LARGO PLAZO
├── P4.1 Modo SaaS
├── P4.2 IA
├── P4.3 Marketplace integraciones
└── P4.4 App movil
```

---

## Deuda tecnica identificada

| Item | Descripcion | Impacto |
|------|-------------|---------|
| Chunk size | Bundle principal (~2.4MB) excede el limite recomendado de 500KB | Carga inicial lenta en conexiones lentas |
| Code splitting | No hay lazy loading de modulos — todo se carga al inicio | Se puede resolver con `React.lazy()` + `Suspense` |
| Duplicacion gastos | `gastos_manuales` y `gastos_operativos` coexisten sin integracion clara | Confusion en calculos financieros |
| CSS inline | Todo el styling es inline — dificil de mantener y no permite media queries | Considerar CSS modules o Tailwind para Fase I+ |
| Service Worker | PWA configurada pero no aprovechada para sync offline | ML sync podria funcionar offline con Background Sync API |
| Tokens ML sin cifrar | Los tokens OAuth de MercadoLibre se guardan en texto plano en localStorage | Vulnerabilidad menor (client-side app) pero mejorable |
