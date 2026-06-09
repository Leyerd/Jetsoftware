# Auditoría exhaustiva Fase G — Gestión Importadora

**Fecha:** 2026-04-02 (UTC)  
**Solicitante:** dueño de JET EIRL  
**Objetivo del análisis:** determinar en profundidad el estado real del software, su lógica interna y si ya puede operar como herramienta profesional alineada con los objetivos de negocio.

---

## 1) Alcance revisado

Se auditó:

- Código fuente completo (`src/*.jsx`, `src/*.js`), aprox. **14.6k líneas**.
- Documentación de estrategia/objetivos:
  - `docs/CONTEXTO-EMPRESA.md`
  - `docs/PLAN-DE-MEJORAS.md`
- Estado de compilación y entregabilidad (`npm install`, `npm run build`).

---

## 2) Resumen ejecutivo (respuesta directa)

## ¿Ya está para uso profesional?

**Respuesta corta:** **Aún no al nivel “reemplaza contador al 100%”** para operación profesional sin supervisión externa.

## ¿Está usable hoy?

**Sí, como sistema operativo interno avanzado** (registro, control, proyección y soporte de declaración), **con condiciones**:
1. uso con revisión contable/tributaria final,
2. controles manuales adicionales,
3. priorizar correcciones P0/P1 antes de depender totalmente para cumplimiento formal.

## Veredicto general de madurez

- **Madurez funcional:** Alta (muchos módulos operativos y flujo end-to-end)
- **Madurez tributaria normativa:** Media (hay fortalezas, pero persisten inconsistencias críticas de parametrización)
- **Madurez técnica para producción:** Media-baja (sin tests, sin CI, persistencia sólo en localStorage, build no reproducible en este entorno)
- **Aptitud profesional autónoma total:** **No todavía**

---

## 3) Contraste entre “objetivo empresarial” y estado real

El objetivo declarado es “administrar la empresa en su totalidad, reemplazando contador tradicional”. Ese objetivo está explícito en contexto de negocio. Hoy el producto avanza fuerte hacia eso, pero aún no cumple totalmente ese estándar de responsabilidad profesional por cuatro brechas estructurales:

1. **Brecha normativa parametrizable** (tasas/reglas y mensajes aún con supuestos discutibles).
2. **Brecha de aseguramiento de calidad** (sin pruebas automatizadas de motor fiscal).
3. **Brecha de resiliencia de datos** (localStorage sin control de cuota ni backend/DB transaccional).
4. **Brecha de gobernanza operativa** (sin trazabilidad robusta de cambios, sin roles, sin cierre formal auditable).

---

## 4) Hallazgos críticos (impacto alto)

## H1 — Inconsistencia entre narrativa y cálculo de PPM

- En `docs/PLAN-DE-MEJORAS.md` se afirma que la lógica tributaria está “correcta para los 3 regímenes”.
- Sin embargo, en `src/constants.js` y `src/Proyecciones.jsx` persisten supuestos de PPM homogéneos/hardcodeados que no reflejan correctamente todos los matices operativos por régimen y período.

**Impacto:** puede alterar proyecciones tributarias, caja y recomendaciones de retiro.

## H2 — Hardcodes y mensajes temporales todavía presentes

- `docs/PLAN-DE-MEJORAS.md` declara que se eliminaron hardcodes de años/UTM.
- En código y textos UI aún hay referencias temporales específicas (AT 2026, UTM_DIC_2025, tasas/mensajes cerrados), lo que contradice parcialmente esa afirmación.

**Impacto:** riesgo de desactualización silenciosa en ciclos tributarios siguientes.

## H3 — Estado “profesional” sin test suite

- No se detectan pruebas unitarias (`__tests__`, `*.spec`, `*.test`) para motor fiscal.
- En un sistema de cálculo tributario, esto es una brecha mayor de control.

**Impacto:** regresiones no detectadas ante cambios de fórmula o UI.

## H4 — Persistencia sólo localStorage

- La capa `storage.js` es simple y efectiva, pero no tiene control de espacio, checksum, transaccionalidad ni recuperación avanzada.

**Impacto:** pérdida/corrupción de datos en escenarios de uso intensivo o mantenimiento de navegador.

## H5 — Build no reproducible en este entorno

- `npm run build` falla por binario `vite` (permiso) y dependencia nativa faltante de Rollup en este entorno.
- Aunque puede ser específico del empaquetado local, para nivel profesional se requiere pipeline reproducible y estable.

**Impacto:** riesgo de despliegue/integración y mantenimiento.

---

## 5) Fortalezas reales (muy relevantes)

1. **Cobertura funcional amplia y coherente**: inventario, importaciones, ventas, libros, F29, F22, IGC dueño, auditoría, configuración, finanzas y proyecciones.
2. **Modelo operacional bien aterrizado para EIRL importadora**: flujo China→aduana→stock→venta→impuestos.
3. **Motor tributario centralizado** en `constants.js` (buena base para evolucionar a `tax-engine`).
4. **Experiencia de usuario consistente** y utilizable por no técnicos.
5. **Exportaciones CSV implementadas** en libros/contabilidad, útil para operación diaria.

---

## 6) Evaluación por dominio

## 6.1 Técnico de software

**Estado:** 6.5/10

- ✅ Arquitectura modular por dominio.
- ✅ Error boundaries y flujo de datos centralizado.
- ⚠️ Componentes muy grandes (mantenibilidad limitada).
- ❌ Sin tests/CI.
- ❌ Persistencia local sin tolerancia fuerte a fallas.

## 6.2 Contable/tributario

**Estado:** 7/10

- ✅ Cobertura conceptual de regímenes, F29/F22 y registros.
- ✅ Cálculos base (IVA, IGC, IDPC, retenciones, RAI/SAC/REX) suficientemente completos para operación guiada.
- ⚠️ PPM/proyecciones y mensajes normativos aún requieren homogenización y validación periódica.
- ⚠️ Falta “modo cierre tributario” con controles previos obligatorios.

## 6.3 Administración de empresa

**Estado:** 7/10

- ✅ Buena visibilidad de operación (dashboard + módulos).
- ✅ Respaldo/restauración y multi-año.
- ⚠️ Sin roles/permiso por usuario.
- ⚠️ Sin bitácora fuerte de cambios para auditoría externa.

## 6.4 Inventario

**Estado:** 7.5/10

- ✅ CPP y sincronía razonable con importaciones/ventas.
- ✅ Alertas de stock mínimo.
- ⚠️ Falta flujo robusto de devoluciones, mermas/bajas y trazabilidad por lote.

## 6.5 Financiera

**Estado:** 6.8/10

- ✅ Módulo de retiros + proyección útil para dueño.
- ✅ Visibilidad de liquidez y carga fiscal estimada.
- ⚠️ Algunas métricas son heurísticas de gestión, no determinaciones legales finales.

---

## 7) Compatibilidad con tu “Fase F” (infraestructura/producción)

Según el plan, Fase 6 (infraestructura) pide tests, PWA, IndexedDB y CI/CD. En el estado auditado:

- **Tests unitarios:** no implementados aún.
- **CI/CD:** no visible.
- **Migración IndexedDB:** no visible.
- **PWA:** no visible.

**Conclusión de Fase F:** la fase está **definida**, pero **no concluida** en los elementos que habilitan nivel profesional robusto.

---

## 8) ¿Cumple tus objetivos hoy?

### Objetivo A — Operar la empresa día a día sin fricción
**Sí, mayormente.** Puedes gestionar inventario/importaciones/ventas y tener visión tributaria/financiera integrada.

### Objetivo B — Cumplimiento tributario confiable sin contador
**Parcial.** Hay soporte fuerte, pero no recomendaría prescindir totalmente de validación profesional externa todavía.

### Objetivo C — Escalar de forma segura en el tiempo
**Parcial-bajo.** Sin tests + localStorage + ausencia de CI implica riesgo acumulativo.

---

## 9) Recomendación profesional (Go / No-Go)

## Go condicionado (recomendado)

Usarlo como **plataforma operativa principal** + **control final mensual/anual por contador** hasta cerrar P0/P1.

## No-Go para autonomía tributaria total

No lo usaría aún como “fuente única definitiva” para declarar sin segunda revisión, debido a brechas de aseguramiento y parametrización.

---

## 10) Plan de cierre para pasar a “herramienta profesional completa”

## Sprint 1 (2 semanas)
1. Corregir/normalizar motor PPM y su consumo en todos los módulos (sin hardcodes).
2. Implementar validaciones de input y schema de importación.
3. Añadir tests unitarios de `constants.js` (mínimo smoke + casos borde).

## Sprint 2 (2-3 semanas)
4. Añadir test de regresión por años (2026, 2027, 2028, 2029).
5. Implementar monitor de uso de almacenamiento + alertas y exportación preventiva.
6. Definir “modo cierre mensual” con checklist bloqueante previo a declaración.

## Sprint 3 (3-4 semanas)
7. Pipeline CI (lint/test/build).
8. Estrategia de persistencia robusta (IndexedDB + backup incremental).
9. Trazabilidad operativa (bitácora de cambios y marcas de auditoría).

---

## 11) Dictamen final

Tu software está **muy avanzado funcionalmente** y ya entrega valor real de negocio.  
Pero si el estándar es “herramienta profesional autónoma total y confiable para cumplimiento tributario”, aún faltan piezas de ingeniería y control.

**Conclusión final:**
- **Sí** está listo para operación seria asistida.
- **No** está listo todavía para reemplazo completo del control profesional externo.
- Con 2-3 sprints de cierre técnico/normativo, puede quedar en nivel profesional alto.

---

## 12) Evidencia específica de errores (archivo + línea/contexto)

1. **PPM homogéneo en `constants.js`**  
   Contexto: bloque `tasaPPM` aplica misma lógica a 14D8 y 14D3 (`if (r === '14d8' || r === '14d3')`).  
   Referencia: `src/constants.js` líneas 93-101.

2. **PPM hardcodeado en `Proyecciones.jsx`**  
   Contexto: `const ppmRate = (regime === '14d8' || regime === '14d3') ? 0.00125 : 0.015`.  
   Referencia: `src/Proyecciones.jsx` línea 77.

3. **Fallback temporal UTM en F22**  
   Contexto: `const UTM_DIC = utmDic || UTM_DIC_2025`.  
   Referencia: `src/F22.jsx` línea 70.

4. **Importación de respaldo con validación mínima**  
   Contexto: sólo valida existencia de `json.data` y `json.years` antes de persistir.  
   Referencia: `src/Configuracion.jsx` líneas 116-124.

5. **Persistencia sin control de cuota**  
   Contexto: `storage.set` escribe directo en `localStorage` sin medición ni alertas de capacidad.  
   Referencia: `src/storage.js` líneas 14-20.

6. **Borrado global de almacenamiento en recuperación de error**  
   Contexto: botón ejecuta `localStorage.clear()`.  
   Referencia: `src/main.jsx` línea 21.

7. **Desalineación documental vs implementación de exportaciones CSV**  
   Contexto: ya existen exportaciones en libros (`downloadCSV`, `exportarLibroVentasCSV`, etc.).  
   Referencia: `src/Libros.jsx` líneas 211-269.

> Nota: para ejecución de mejoras, el documento maestro consolidado quedó en `jet-manager/docs/PLAN-DE-MEJORAS.md` (esta versión reemplaza el plan previo y unifica auditoría + backlog).
