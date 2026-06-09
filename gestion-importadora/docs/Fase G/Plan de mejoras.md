# Plan de Mejoras V2 + Auditoría Exhaustiva Fase F (Unificado)

**Fecha:** 2026-04-02  
**Estado:** Documento maestro (reemplaza el plan previo)  
**Objetivo:** unir diagnóstico técnico-profesional + backlog de mejoras priorizadas, con evidencia concreta (archivo + línea/contexto) para ejecutar correcciones.

---

## 1) Dictamen ejecutivo

Gestión Importadora está **fuerte a nivel funcional** (módulos operativos completos), pero **aún no** alcanza estándar de autonomía profesional total (reemplazo completo de control externo) por brechas técnicas y normativas que se detallan abajo.

### Veredicto operativo
- ✅ **Go condicionado:** usar como sistema principal de operación diaria con control profesional final.
- ❌ **No-Go autónomo total:** no usar todavía como única fuente definitiva para cumplimiento tributario sin revisión.

---

## 2) Hallazgos críticos con evidencia exacta (archivo + línea)

## H-01 — Lógica PPM inconsistente por régimen

### Evidencia
- `src/constants.js`:
  - Comentario declara rebaja para “todos los Pro-Pyme” y fija tasas 14D8/14D3 homogéneas (`0.125/0.25` transitorio; `0.25/0.5` permanente).  
  - Bloque clave: **líneas 77-104**.
- `src/Proyecciones.jsx`:
  - Hardcode de `ppmRate` (`0.00125` para 14D8/14D3 y `0.015` para 14A), ignorando umbral UF/régimen/periodo.  
  - Línea clave: **77**.

### Impacto
- Distorsión en proyecciones tributarias, flujo de caja e indicadores de retiro/planificación.

### Acción correctiva
1. Centralizar PPM en una sola función normativa por régimen y período.
2. Eliminar hardcodes de `Proyecciones.jsx`.
3. Agregar tests de regresión por año comercial.

**Prioridad:** P0

---

## H-02 — Contradicción entre documentos y estado real (hardcodes)

### Evidencia
- `docs/PLAN-DE-MEJORAS.md` anterior afirmaba eliminación de hardcodes (`años/UTM`) en su estado actual.
- `src/F22.jsx` mantiene fallback temporal: `const UTM_DIC = utmDic || UTM_DIC_2025` (línea **70**).
- `docs/CONTEXTO-EMPRESA.md` mantiene supuestos específicos de PPM/fechas (ej. línea **36** para 14D8 al 0.125%).

### Impacto
- Riesgo de obsolescencia silenciosa y decisiones sobre datos no actualizados.

### Acción correctiva
1. Eliminar referencias temporales fijas en cálculos y descripciones operativas.
2. Crear “tabla de parámetros vigentes por año/periodo” con versionado.

**Prioridad:** P0

---

## H-03 — Importación de respaldo con validación insuficiente

### Evidencia
- `src/Configuracion.jsx` (líneas **113-130**): sólo valida `json.data` y `json.years`, luego sobrescribe datos.

### Impacto
- Riesgo de importar estructuras inválidas/corruptas.

### Acción correctiva
1. Validación de schema por entidad (`empresa`, `productos`, `ventas_reg`, `importaciones`, `declaracionesF29`, etc.).
2. Pantalla de previsualización antes de sobreescribir.
3. Backup automático previo a importación.

**Prioridad:** P1

---

## H-04 — Persistencia en localStorage sin control de cuota ni resiliencia

### Evidencia
- `src/storage.js` (líneas **14-20**): `set()` sin medición de uso ni manejo de cuota.
- `src/storage.js` (líneas **31-38**): `list()` existe, pero no hay gestión de capacidad.

### Impacto
- Riesgo de pérdida de datos por límite de almacenamiento del navegador.

### Acción correctiva
1. Implementar `getUsage()` y alertas de umbral (80/90%).
2. Migración progresiva a IndexedDB (`idb`) manteniendo API de `storage.js`.

**Prioridad:** P1

---

## H-05 — Sin suite de tests ni pipeline CI

### Evidencia
- No existen archivos de pruebas (`__tests__`, `*.spec`, `*.test`) en `src/`.
- `package.json` no define script `test`.

### Impacto
- Alto riesgo de regresiones silenciosas en fórmulas tributarias.

### Acción correctiva
1. Instalar Vitest.
2. Cobertura mínima para `constants.js` y casos por régimen/año.
3. CI (lint + test + build).

**Prioridad:** P0

---

## H-06 — Build no reproducible en este entorno

### Evidencia
- `npm run build` falla por permisos de `vite` y dependencia nativa de rollup en entorno Linux actual.

### Impacto
- Riesgo de despliegue/release no confiable.

### Acción correctiva
1. Normalizar lockfile/plataforma.
2. Verificar pipeline en entorno limpio (CI Linux) y documentar prerequisitos.

**Prioridad:** P1

---

## H-07 — Riesgo operativo: borrado total desde ErrorBoundary

### Evidencia
- `src/main.jsx` línea **21**: botón de recuperación ejecuta `localStorage.clear()`.

### Impacto
- Puede eliminar datos no relacionados o respaldos locales si coexisten en mismo origin.

### Acción correctiva
1. Reemplazar por borrado selectivo de claves `jet::`.
2. Confirmación explícita + export de respaldo previo.

**Prioridad:** P1

---

## H-08 — Estado documental de exportaciones desalineado

### Evidencia
- Plan previo marcaba exportación CSV como faltante.
- `src/Libros.jsx` sí exporta CSV en bloque **211-269** (ventas/compras/diario/mayor).

### Impacto
- Backlog inflado o mal priorizado.

### Acción correctiva
1. Marcar items ya implementados como “Done”.
2. Separar “pendiente real” vs “pendiente documental”.

**Prioridad:** P2

---

## 3) Evaluación por dominio (actualizada)

- **Técnico:** 6.5/10 (arquitectura funcional, pero sin tests/CI y con componentes grandes)
- **Contable/tributario:** 7/10 (alta cobertura, pero brechas de PPM y parametrización)
- **Administración:** 7/10 (buena operación, falta trazabilidad y roles)
- **Inventario:** 7.5/10 (CPP y flujo sólido, faltan devoluciones/mermas/lotes)
- **Financiera:** 6.8/10 (útil para gestión, con partes heurísticas)

---

## 4) Objetivo empresarial vs estado actual

Según `docs/CONTEXTO-EMPRESA.md`, el objetivo es autonomía total y cumplimiento SII continuo.

### Estado real hoy
- **Operación diaria integral:** ✅ Sí, mayormente.
- **Cumplimiento autónomo total sin revisión externa:** ⚠️ Parcial.
- **Escalabilidad robusta multi-año/multi-datos:** ⚠️ Parcial.

---

## 5) Backlog unificado (Plan V2 realista)

## Fase F0 — Correcciones críticas de confianza (P0)

1. Unificar cálculo PPM por régimen/período (fuente única).
2. Eliminar hardcodes de PPM en proyecciones.
3. Añadir suite de tests de motor tributario (`constants.js`).
4. Añadir script `test` en `package.json` + CI básica.

**Criterio de salida F0:**
- Todas las rutas que usan PPM consumen motor único.
- Cobertura mínima en fórmulas críticas por régimen y año.

## Fase F1 — Integridad de datos y resiliencia (P1)

1. Validación de schema en importación de backups.
2. Medición de uso/alertas de almacenamiento.
3. Migración a IndexedDB (o estrategia híbrida).
4. Borrado selectivo de `jet::` en recuperación de errores.

**Criterio de salida F1:**
- Cero importaciones corruptas aceptadas.
- Alertas de capacidad visibles al usuario.

## Fase F2 — Cumplimiento y trazabilidad profesional (P1-P2)

1. Modo de cierre mensual (checklist bloqueante antes de “bloquear F29”).
2. Bitácora de cambios (qué cambió, cuándo, por quién/dispositivo).
3. Estados “estimado” vs “declaración oficial” en UI.

**Criterio de salida F2:**
- Auditoría mensual reproducible.
- Menor riesgo de errores por interpretación.

## Fase F3 — Inventario y operación avanzada (P2-P3)

1. Devoluciones completas (reversa stock + NC + efecto IVA).
2. Bajas/mermas con trazabilidad.
3. Reposición inteligente por días de cobertura y lead time.

## Fase F4 — Producto profesional escalable (P3)

1. PWA/offline robusto.
2. Multiusuario/roles.
3. CI/CD completo.

---

## 6) Roadmap 30/60/90 días

### 0-30 días
- Completar F0.
- Iniciar F1 (schema import + alerta de cuota).

### 31-60 días
- Cerrar F1.
- Implementar F2 (modo cierre + bitácora mínima).

### 61-90 días
- F3 + hardening de despliegue.
- Preparar F4 según presupuesto.

---

## 7) Definición de “profesional” para cierre de proyecto

Se considerará “herramienta profesional completa” cuando cumpla simultáneamente:

1. Fórmulas fiscales críticas sin hardcodes y con tests de regresión por año.
2. Pipeline CI estable (lint/test/build).
3. Persistencia resiliente con recuperación y validaciones de respaldo.
4. Trazabilidad de cierres mensuales/anuales.
5. Señalización clara de métricas estimativas vs determinaciones legales.

---

## 8) Decisión final

- **Hoy:** sistema muy avanzado y útil para operación seria asistida.
- **Aún no:** reemplazo total del control profesional externo.
- **Con este plan unificado ejecutado:** sí puede evolucionar a estándar profesional alto en 2-3 sprints.
