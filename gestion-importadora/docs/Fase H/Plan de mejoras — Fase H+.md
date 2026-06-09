# Plan de Mejoras — Fase H en adelante

**Fecha:** 3 de abril de 2026
**Objetivo:** Roadmap de mejoras priorizadas para llevar Gestión Importadora a nivel de herramienta contable profesional

---

## Prioridades

| Nivel | Significado | Timeframe |
|-------|-------------|-----------|
| **P0** | Crítico — impacto en integridad de datos | 1-2 semanas |
| **P1** | Importante — mejora significativa de flujo | 1 mes |
| **P2** | Deseable — mejora UX y eficiencia | 2-3 meses |
| **P3** | Largo plazo — features estratégicos | 3-6 meses |
| **P4** | Visión futura — transformación del producto | 6-12 meses |

---

## P0 — Correcciones Críticas

### P0.1 Tests de Componentes React

**Estado actual:** Solo hay 89 tests del motor tributario en `constants.test.js`.

**Necesidad:** Tests para:
- `Ventas.jsx`: Registro, edición, devolución, cálculo de comisiones
- `F29.jsx`: Bloqueo/desbloqueo, checklist, cálculos mensuales
- `F22.jsx`: Cálculo anual, créditos, tramos IGC
- `Auditoria.jsx`: Las 10 verificaciones de integridad
- `App.jsx`: `withChangelog()`, `handleDataChange()`

**Estimación:** 3-5 días

### P0.2 Validación de Datos de Entrada Reforzada

**Problema:** Aunque `validateNumber()` existe, no todos los inputs la usan consistentemente.

**Mejora:**
- Validar fechas (no futuras para ventas/importaciones ya completadas)
- Validar que el año de la fecha coincida con `currentYear`
- Validar RUT cuando se implemente facturación
- Sanitizar strings (notas, nombres) contra XSS en backups importados

### P0.3 Manejo de Errores en Persistencia

**Mejora:**
- Retry automático en caso de fallo de IndexedDB (cuota excedida)
- Notificación visible al usuario cuando un guardado falla
- Verificación de integridad post-guardado

---

## P1 — Mejoras Importantes

### P1.1 Integración API MercadoLibre — Registro Automático de Ventas

**Prioridad máxima del roadmap estratégico.**

#### Arquitectura Propuesta

```
┌─────────────────────────────────────────────────────┐
│                  Gestión Importadora (Frontend)              │
│                                                      │
│  ┌──────────┐    ┌─────────────┐    ┌────────────┐ │
│  │ Ventas   │◄───│ ML Sync     │◄───│ ML Auth    │ │
│  │ Module   │    │ Module      │    │ OAuth 2.0  │ │
│  └──────────┘    └──────┬──────┘    └─────┬──────┘ │
│                         │                  │         │
└─────────────────────────┼──────────────────┼─────────┘
                          │                  │
                ┌─────────▼──────────────────▼─────────┐
                │       MercadoLibre API v3             │
                │                                       │
                │  GET /orders (ventas)                 │
                │  GET /orders/{id}/items               │
                │  GET /shipments/{id}                  │
                │  GET /users/me (seller info)          │
                │  GET /items/{id} (product info)       │
                └───────────────────────────────────────┘
```

#### Flujo de Sincronización

1. **Autenticación OAuth 2.0**:
   - Registrar app en ML Developers (`https://developers.mercadolibre.cl`)
   - Obtener `client_id` y `client_secret`
   - Flujo: `Authorization Code` → `access_token` + `refresh_token`
   - Almacenar tokens cifrados en localStorage

2. **Sincronización de Ventas**:
   ```
   GET /orders/search?seller={seller_id}&order.status=paid
     &order.date_created.from={fecha_inicio}
     &order.date_created.to={fecha_fin}
   ```
   - Traer ventas pagadas del período seleccionado
   - Mapear campos ML → campos Gestión Importadora:
     | ML API | Gestión Importadora |
     |--------|-------------|
     | `order.total_amount` | `precioVenta` |
     | `order.items[].quantity` | `unidades` |
     | `order.items[].sale_fee` | `comision` (comisión ML) |
     | `order.shipping.cost` | `comisionExtra` (si lo absorbe el vendedor) |
     | `order.date_created` | `fecha` |
     | `order.id` | `nroOrden` |
     | `order.status` | `estado` |

3. **Matching de Productos**:
   - Vincular `ML item_id` con `productoId` de Gestión Importadora
   - Pantalla de mapeo inicial (manual o por SKU)
   - Creación automática de productos nuevos si no hay match

4. **Comisiones Reales vs Estimadas**:
   - ML API devuelve la comisión real cobrada por venta
   - Reemplazar la estimación por categoría con el valor real
   - Mostrar desglose: comisión venta + costo envío + impuestos ML

5. **Sincronización Periódica**:
   - Botón "Sincronizar con MercadoLibre" en módulo Ventas
   - Opción de sincronización automática cada X horas (Service Worker)
   - Indicador de última sincronización

#### Consideraciones Técnicas

- **CORS**: La API ML permite llamadas desde frontend con `access_token`.
- **Rate limits**: 10,000 requests/hora (suficiente para PYME).
- **Refresh token**: Implementar renovación automática antes de expiración.
- **Offline**: Guardar cache de última sincronización para modo offline.
- **Conflictos**: Ventas manuales vs ML — detectar duplicados por `nroOrden`.

#### Estimación: 2-3 semanas

---

### P1.2 Libro de Compras y Ventas Electrónico

**Necesidad legal:** Todo contribuyente debe mantener libros de compra y venta.

**Implementación:**
- Generar libro de ventas mensual (boletas + facturas emitidas)
- Generar libro de compras mensual (facturas de proveedores + DIN importación)
- Exportar en formato CSV compatible con SII
- Columnas: fecha, tipo DTE, N° documento, RUT contraparte, neto, IVA, total

### P1.3 Exportación de Datos para Contador

**Mejora:** Botón "Exportar para mi contador" que genere:
- Resumen mensual en PDF o Excel
- Libro de compras y ventas
- Cálculo F29 pre-llenado
- Estado de resultados acumulado
- Balance de inventario

### P1.4 Multi-año Mejorado

**Problema actual:** El cambio de año resetea datos. No hay vista comparativa.

**Mejora:**
- Comparación año vs año (ventas, utilidad, IVA)
- Gráfico de tendencia multi-año
- Arrastre automático de inventario y remanente IVA al cambiar de año

---

## P2 — Mejoras Deseables

### P2.1 Dashboard / Panel Principal

**Actualmente no existe.** El usuario entra directo a módulos.

**Propuesta:**
- KPIs del mes actual: ventas, IVA a pagar, PPM, utilidad
- Alertas: stock bajo, F29 pendientes de bloquear, UTM faltante
- Gráfico de ventas últimos 6 meses
- Calendario tributario (fechas de pago F29, F22)

### P2.2 Gastos Operativos

**Faltante:** No hay módulo para registrar gastos deducibles (Art. 31 LIR).

**Implementación:**
- Registro de gastos: arriendo, servicios, transporte, insumos, etc.
- Clasificación por tipo (necesario para F22 línea 107)
- Documentos de respaldo (número factura proveedor)
- Integración con F22 como gastos deducibles

### P2.3 Honorarios Mejorados

**Actual:** Solo un campo de retención en F29.

**Mejora:**
- Registro de boletas de honorarios recibidas
- Cálculo automático de retención (13% transitorio)
- Resumen anual para DJ 1879 (informativa)
- Modelo para múltiples prestadores de servicios

### P2.4 Configuración de Categorías ML

**Mejora:**
- Permitir al usuario actualizar tasas de comisión ML
- Agregar categorías personalizadas
- Historial de cambios de tasas

### P2.5 Reportes PDF

**Mejora:**
- Exportar F29 como PDF simulando formato SII
- Exportar F22 como PDF
- Exportar estado de resultados mensual/anual
- Marca de agua "Simulación — No es documento oficial"

---

## P3 — Largo Plazo

### P3.1 Integración SII (Semi-automática)

**Concepto:** No interactuar directamente con SII (requiere firma electrónica y certificación), pero:
- Pre-llenar formularios en formato compatible
- Generar archivos XML/CSV para importar en SII
- Link directo a las páginas SII relevantes
- Validación cruzada con datos SII (manual — pegar datos del SII y comparar)

### P3.2 Múltiples Contribuyentes

**Para contadores que manejan varios clientes:**
- Selector de contribuyente
- Datos separados por RUT
- Dashboard consolidado
- Permisos (admin vs vista)

### P3.3 Facturación Electrónica Básica

**Integración con proveedor de facturación:**
- Conectar con API de facturación electrónica (Bsale, Nubox, o similar)
- Emitir boletas/facturas desde Gestión Importadora
- Recibir confirmación y folio del DTE

### P3.4 Conciliación Bancaria

**Concepto:**
- Importar cartola bancaria (CSV/OFX)
- Matching automático: pagos ML, pagos F29, transferencias
- Identificar movimientos no conciliados
- Saldo real vs saldo contable

### P3.5 Análisis de Rentabilidad por Producto

**Mejora del módulo de inventario:**
- Rentabilidad por SKU (ventas - costo CPP - comisiones)
- Rotación de inventario por producto
- Productos más/menos rentables
- Sugerencias de pricing basadas en márgenes objetivo

---

## P4 — Visión Futura

### P4.1 Modo SaaS (Cloud)

**Transformación:**
- Backend con Node.js/Python + PostgreSQL
- Autenticación de usuarios
- Datos en la nube con cifrado
- Acceso desde múltiples dispositivos
- Backups automáticos

### P4.2 Inteligencia Artificial

**Features potenciales:**
- Predicción de ventas basada en historial + estacionalidad
- Detección de anomalías tributarias
- Sugerencias de optimización fiscal (dentro del marco legal)
- Chatbot para dudas tributarias básicas
- Clasificación automática de gastos

### P4.3 Marketplace de Integraciones

**Conectores:**
- MercadoLibre Chile ← (P1.1, ya planificado)
- Shopify / WooCommerce
- Bsale / Nubox (facturación electrónica)
- Banco Estado / Banco Chile (cartola)
- SII (pre-llenado de formularios)
- Correos de Chile / Chilexpress (tracking)
- AliExpress / Alibaba (importaciones)

### P4.4 App Móvil

**PWA mejorada o app nativa:**
- Registrar ventas desde el celular
- Escanear boletas/facturas con OCR
- Notificaciones de fechas tributarias
- Dashboard simplificado

---

## Resumen de Priorización

```
INMEDIATO (P0)
├── Tests de componentes React
├── Validación reforzada de inputs
└── Manejo de errores en persistencia

CORTO PLAZO (P1) — 1 mes
├── 🌟 API MercadoLibre (registro automático de ventas)
├── Libro de compras/ventas electrónico
├── Exportación para contador
└── Multi-año mejorado

MEDIO PLAZO (P2) — 2-3 meses
├── Dashboard principal
├── Módulo de gastos operativos
├── Honorarios mejorados
├── Configuración categorías ML
└── Reportes PDF

LARGO PLAZO (P3) — 3-6 meses
├── Integración SII semi-automática
├── Múltiples contribuyentes
├── Facturación electrónica
├── Conciliación bancaria
└── Análisis rentabilidad por producto

VISIÓN (P4) — 6-12 meses
├── Modo SaaS (cloud)
├── Inteligencia artificial
├── Marketplace de integraciones
└── App móvil
```

---

## Dependencias Técnicas para P1.1 (MercadoLibre API)

| Requisito | Detalle |
|-----------|---------|
| Cuenta de desarrollador ML | https://developers.mercadolibre.cl |
| App registrada en ML | Obtener `client_id` + `client_secret` |
| Dominio con HTTPS | Para redirect URI de OAuth (puede ser localhost en dev) |
| Permisos API | `read` (orders, items, shipments, users) |
| Almacenamiento de tokens | Cifrado en localStorage o IndexedDB |
| Manejo de expiración | Refresh token cada 6 horas |

---

## Métricas de Éxito

| Mejora | Métrica | Objetivo |
|--------|---------|----------|
| API ML | % ventas registradas automáticamente | >95% |
| Libro compra/venta | Tiempo para generar libro mensual | <30 seg |
| Dashboard | Tiempo para ver estado tributario | <5 seg |
| Tests | Cobertura de código | >80% |
| Gastos | Precisión del cálculo RLI | 100% |
