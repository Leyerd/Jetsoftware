# Mejoras Diferidas — Fase J

**Fecha:** 4 de abril de 2026
**Origen:** Items de `Mejoras pendientes — Fase I.md` que requieren recursos externos o refactorizaciones mayores

---

## P3.1 Integracion SII (Semi-automatica)

**Objetivo:** Pre-llenar formularios SII, generar XML/CSV para importar en sii.cl, y validacion cruzada.

**Dependencia externa:** Schemas XML y especificaciones CSV oficiales de cada formulario SII (F29, F22, DJ 1879, DJ 1947, DJ 1948).

**Como obtenerlo:**
1. Consultar la documentacion tecnica del SII: https://www.sii.cl/desarrolladores/
2. Descargar los DTD/XSD de los formularios electronicos en la seccion "Documentacion tecnica DTE"
3. Para F29 CSV: el formato esta documentado en la seccion "Declaracion y Pago de Impuestos" > "Formularios" > "Formato de archivo"
4. Para DJ: seccion "Declaraciones Juradas" > "Formato de archivos CSV"

**Implementacion sugerida:**
- Crear `src/utils/siiExport.js` con funciones `generateF29CSV(data, mes)`, `generateF22XML(data, year)`, `generateDJ1947CSV(data, year)`
- Agregar boton "Descargar para SII" en F29.jsx, F22.jsx, y DeclaracionesJuradas.jsx
- Agregar links directos a las paginas SII relevantes (ya parcialmente implementado en F22.jsx)
- Funcionalidad "pegar datos del SII" para comparar contra lo calculado

**Esfuerzo estimado:** 3-4 semanas

---

## P3.2 Multiples Contribuyentes

**Objetivo:** Soporte para multiples RUTs con datos completamente separados, dashboard consolidado para contadores, y sistema de permisos.

**Dependencia:** Refactorizacion mayor del modelo de datos. Actualmente todo esta bajo un unico namespace en storage (prefix `jet::data::{year}`).

**Como obtenerlo:**
1. Disenar nuevo schema de storage: `jet::{rut}::data::{year}` como patron de namespace
2. Crear componente de selector de contribuyente (RUT)
3. Migrar datos existentes al nuevo namespace (migration script)
4. Agregar `src/services/contributors.js` para CRUD de contribuyentes
5. Definir roles: `admin` (todo), `vista` (solo lectura), `contador` (lectura + exportar)

**Implementacion sugerida:**
- Refactorizar `storage.js` para aceptar un `contributorId` (RUT) como parametro
- Modificar `App.jsx` para gestionar estado de contribuyente activo
- Crear `ContributorSelector.jsx` componente
- Dashboard consolidado: nueva vista que muestra KPIs de todos los contribuyentes

**Esfuerzo estimado:** 4-6 semanas

---

## P3.3 Facturacion Electronica Basica

**Objetivo:** Emitir boletas/facturas electronicas desde Gestión Importadora via API de proveedor autorizado.

**Dependencia externa:** Cuenta con proveedor de facturacion electronica + API key.

**Como obtenerlo:**
1. **Bsale** (recomendado para EIRL):
   - Registrarse en https://www.bsale.cl
   - Plan basico desde ~$15.000 CLP/mes
   - Documentacion API: https://api.bsale.io
   - Solicitar API key desde el panel de administracion

2. **Nubox** (alternativa):
   - Registrarse en https://www.nubox.com
   - Plan facturacion electronica
   - API REST disponible

3. **HaulmerSign / Acepta** (otras opciones):
   - Proveedores autorizados por SII
   - Verificar en https://www.sii.cl/factura_electronica/

**Implementacion sugerida:**
- Crear `src/services/facturacion.js` con integracion a la API seleccionada
- Agregar boton "Emitir DTE" en Ventas.jsx al registrar una venta
- Almacenar folio y estado del DTE en `ventas_reg[].dte`
- Crear `src/modules/Facturacion.jsx` para ver DTEs emitidos

**Esfuerzo estimado:** 3-4 semanas (despues de tener cuenta activa)

---

## P3.4 Conciliacion Bancaria

**Objetivo:** Importar cartola bancaria (CSV/OFX) y hacer matching automatico con transacciones de Gestión Importadora.

**Dependencia externa:** Formatos CSV especificos de cada banco chileno (varian por institucion).

**Como obtenerlo:**
1. Descargar cartola de ejemplo en formato CSV/Excel de cada banco:
   - **BancoEstado:** Mi Banco > Productos > Cuenta Corriente > Cartola historica > Exportar CSV
   - **Banco de Chile:** Mi Banco > Cuentas > Cartola > Descargar Excel
   - **Santander:** Cuentas > Estado de cuenta > Exportar
   - **BCI:** Banca Internet > Cuentas > Cartola > CSV
   - **Itau/Scotiabank:** Similar via banca en linea

2. Analizar la estructura de cada CSV (columnas, formato de fecha, moneda)
3. Crear parsers especificos por banco

**Implementacion sugerida:**
- Crear `src/utils/bankParsers.js` con parsers por banco (BancoEstado, Chile, Santander, BCI)
- Crear `src/modules/ConciliacionBancaria.jsx`:
  - Upload de archivo CSV
  - Auto-deteccion de banco por header
  - Matching automatico: pagos ML (referencia), pagos F29 (SII), transferencias
  - UI para resolver movimientos no conciliados
  - Saldo real vs saldo contable

**Esfuerzo estimado:** 2-3 semanas (mas 1 semana por cada banco adicional)

---

## P3.5 Analisis de Rentabilidad por Producto (modulo dedicado)

**Objetivo:** Modulo completo de analisis por SKU con rentabilidad, rotacion, y sugerencias de pricing.

**Dependencia:** Ningun recurso externo — los datos ya existen. Es desarrollo interno.

**Nota:** El Dashboard ya tiene "Top 5 Mayor Utilidad" y alertas de stock. Este modulo es una extension profunda.

**Implementacion sugerida:**
- Crear `src/modules/RentabilidadProducto.jsx` (complementa Rentabilidad.jsx existente)
- Calculos por SKU: ventas - costoCPP - comisionML - flete proporcional
- Rotacion de inventario individual: `ventas_unidades / stock_promedio`
- Ranking de productos mas/menos rentables
- Sugerencia de precio minimo: `costoCPP / (1 - margenObjetivo - comisionPct/100)`
- Graficos de tendencia por producto (Recharts)

**Esfuerzo estimado:** 2 semanas

---

## P4.1 Modo SaaS (Cloud)

**Objetivo:** Backend con autenticacion, datos cifrados en la nube, acceso multi-dispositivo.

**Dependencia externa:** Infraestructura de backend y hosting.

**Como obtenerlo:**
1. **Backend:**
   - Node.js con Express o Fastify
   - Base de datos: PostgreSQL (Supabase, Neon, o self-hosted)
   - Autenticacion: Firebase Auth, Auth0, o Supabase Auth
2. **Hosting:**
   - Railway (desde $5/mes): https://railway.app
   - Render (free tier disponible): https://render.com
   - Vercel (frontend) + Supabase (backend): combo popular
3. **Migracion:** Adaptar storage.js para usar REST API en lugar de IndexedDB

**Esfuerzo estimado:** 8-12 semanas

---

## P4.2 Inteligencia Artificial

**Objetivo:** Prediccion de ventas, deteccion de anomalias, sugerencias de optimizacion fiscal, chatbot tributario.

**Dependencia externa:** API de modelo de IA.

**Como obtenerlo:**
1. **Anthropic Claude API:**
   - Registrarse en https://console.anthropic.com
   - API key con creditos (modelo claude-sonnet-4-6 para balance costo/calidad)
   - Uso: chatbot tributario, clasificacion de gastos, analisis de patrones
2. **OpenAI API** (alternativa):
   - https://platform.openai.com
3. **Modelos locales** (sin costo recurrente):
   - Transformers.js para prediccion de ventas basica

**Esfuerzo estimado:** 6-8 semanas (chatbot basico: 2 semanas, prediccion: 4 semanas)

---

## P4.3 Marketplace de Integraciones

**Objetivo:** Conectar con Shopify, WooCommerce, bancos, SII, correos, AliExpress.

**Dependencia externa:** Cuenta de desarrollador en cada plataforma.

**Como obtenerlo:**

| Plataforma | URL Registro | API Docs |
|-----------|-------------|----------|
| Shopify | partners.shopify.com | shopify.dev/api |
| WooCommerce | woo.com (WP plugin) | woocommerce.github.io/woocommerce-rest-api-docs |
| BancoEstado | Contactar gerencia comercial | No hay API publica (usar CSV) |
| SII | sii.cl/desarrolladores | Ver P3.1 |
| Correos de Chile | correos.cl/api | API de tracking |
| Chilexpress | developers.chilexpress.cl | API REST |
| AliExpress | portals.aliexpress.com | Open API |
| Alibaba | open.1688.com | Open API |

**Esfuerzo estimado:** 2-3 semanas por integracion

---

## P4.4 App Movil

**Objetivo:** Registrar ventas, escanear boletas con OCR, notificaciones push, dashboard simplificado.

**Dependencia externa:** Setup de proyecto mobile.

**Como obtenerlo:**
1. **Opcion A — PWA mejorada** (menor esfuerzo):
   - Optimizar el responsive actual
   - Service Worker para offline sync (Background Sync API)
   - Push notifications via Web Push API
   - Agregar boton de camara para OCR (Tesseract.js client-side)

2. **Opcion B — React Native** (app nativa):
   - Crear proyecto con `npx react-native init JetManagerMobile`
   - Reutilizar logica de constants.js y calculos
   - Usar react-native-camera + ML Kit para OCR
   - Push notifications nativas

**Esfuerzo estimado:** PWA: 3-4 semanas. React Native: 8-12 semanas.

---

## Deuda Tecnica Diferida

### Cifrado de tokens ML OAuth
- **Estado actual:** Tokens en texto plano en localStorage (`jet_ml_tokens`)
- **Solucion:** Web Crypto API (SubtleCrypto) para cifrar antes de guardar
- **Implementacion:** En `src/services/mercadolibre.js`, cifrar con AES-GCM usando una clave derivada
- **Esfuerzo:** 1 dia

### Migracion CSS inline a modulos
- **Estado actual:** Todo el styling es inline (CSS-in-JS objects)
- **Solucion:** CSS Modules o Tailwind CSS
- **Riesgo:** Alto — 19 componentes con cientos de estilos inline
- **Esfuerzo:** 2-3 semanas (migracion gradual)

### Service Worker para offline sync
- **Estado actual:** PWA configurada pero sin background sync
- **Solucion:** Background Sync API para sincronizar ML orders cuando hay conexion
- **Implementacion:** En `vite.config.js` PWA config, agregar runtimeCaching con Background Sync
- **Esfuerzo:** 3-4 dias

---

## Orden de prioridad sugerido para Fase J

```
INMEDIATO (sin dependencias externas)
└── P3.5 Rentabilidad por producto (datos ya existen)

CORTO PLAZO (requiere obtener recursos)
├── P3.1 SII Integration (descargar schemas de sii.cl)
├── Cifrado tokens ML (Web Crypto API, 1 dia)
└── P3.4 Conciliacion bancaria (descargar cartolas de ejemplo)

MEDIO PLAZO (requiere cuentas/contratos)
├── P3.3 Facturacion electronica (cuenta Bsale/Nubox)
└── P3.2 Multiples contribuyentes (refactor interno)

LARGO PLAZO
├── P4.1 SaaS (infraestructura cloud)
├── P4.2 IA (API key Anthropic/OpenAI)
├── P4.4 App movil (PWA o React Native)
├── P4.3 Marketplace (cuentas de desarrollador)
└── CSS migration (refactor gradual)
```
