# Auditoría integral Gestión Importadora (técnica, contable, administrativa, inventario y financiera)

## ✅ ESTADO: TODAS LAS RECOMENDACIONES IMPLEMENTADAS (2026-04-01)

> **Todas las correcciones y mejoras recomendadas en esta auditoría fueron implementadas:**
>
> - ✅ **Hallazgo D (PPM 14D8 vs 14D3):** Tasas PPM separadas por régimen. 14D8 = 0.2%/0.5% permanente (sin rebaja transitoria). 14D3 = 0.125%/0.25% rebaja transitoria 2025-2027. 14A = 1.5% marcado como referencial.
> - ✅ **Hallazgo E (Hardcode Proyecciones):** Proyecciones.jsx usa `tasaPPM()` centralizada desde constants.js (no hardcode).
> - ✅ **Hallazgo F (PPM 14A variable):** Marcado como referencial con nota visible en F29 y comentarios en código.
> - ✅ **Hallazgo H (Art. 33 bis simplificado):** Documentadas las limitaciones en constants.js + warning UI en ActivosFijos.jsx.
> - ✅ **Prioridad 0 — Disclaimers:** Pantallas estimativas (Finanzas, Proyecciones, F22, Dashboard) tienen disclaimers legales visibles.
> - ✅ **Prioridad 1 — Tests unitarios:** 89 tests en `__tests__/constants.test.js` cubriendo IDPC, PPM, IGC, CPP, RAI/SAC/REX, arrastre pérdidas, Art. 33 bis, corrección monetaria, honorarios.
> - ✅ **Bugs corregidos:** Dashboard crash (`importaciones` → `data.importaciones`), Auditoría IVA (`totalAPagar` → `ivaAPagar`).
>
> Documento de referencia para el siguiente ciclo: `docs/PLAN-MEJORAS-V2.md`

---

**Fecha:** 2026-03-27 (UTC)
**Alcance:** revisión del software descomprimido desde `jet-manager.zip` (código fuente en `jet-manager/src`) y contraste normativo con fuentes oficiales del SII y normativa asociada.
**Objetivo:** verificar si la lógica de cálculo es correcta y consolidar riesgos + mejoras recomendadas.

---

## 1) Metodología aplicada

1. **Inspección técnica del código** en módulos críticos:
   - `src/constants.js` (motor de reglas tributarias)
   - `src/F29.jsx`, `src/F22.jsx`, `src/Finanzas.jsx`, `src/Proyecciones.jsx`
   - `src/Importaciones.jsx`, `src/Ventas.jsx`, `src/Libros.jsx`, `src/ActivosFijos.jsx`
2. **Contraste normativo** contra fuentes oficiales y confiables (SII y textos legales publicados en SII).
3. **Clasificación de hallazgos** por severidad e impacto de negocio/tributario.
4. **Integración** de riesgos técnicos + recomendaciones del análisis anterior.

---

## 2) Fuentes normativas y referencias externas usadas

### Fuentes oficiales SII (primarias)

- **Circular N°53 de 03-09-2025 (SII)**: rebaja transitoria IDPC/PPM para régimen ProPyme N°3 letra D art. 14 LIR (Ley 21.755).  
  URL: https://www.sii.cl/normativa_legislacion/circulares/2025/circu53.pdf
- **Regímenes Tributarios SII (Modernización)**: características de 14D3, 14D8, 14A; tasas PPM y naturaleza del régimen.  
  URL: https://www.sii.cl/destacados/modernizacion/tipos_regimenes_mt.html
- **Circular N°62 de 11-11-2025 (SII)**: tramos y rebajas de tabla progresiva (referencia art. 43 y vínculo con reforma Ley 21.210).  
  URL: https://www.sii.cl/normativa_legislacion/circulares/2025/circu62.pdf
- **Ley sobre Impuesto a las Ventas y Servicios (texto en SII)** para tasa IVA del art. 14.  
  URL: https://www.sii.cl/normativa_legislacion/sobreventasyservicios.pdf
- **SII noticia oficial (26-12-2025)** sobre retención de honorarios 2026 (15,25%) y progresión hasta 17% en 2028.  
  URL: https://www.sii.cl/noticias/2025/261225noti01smn.htm
- **Ayudas SII F29 / plazos** (20 con pago, 28 sin movimiento; referencias históricas del día 12 según modalidad).  
  URL: https://www.sii.cl/ayudas/nuevos_contribuyentes/boleta-honorarios.html

### Nota de confiabilidad
- Se privilegió documentación oficial SII + textos legales publicados por SII.
- Donde la norma exige casuística adicional (p.ej. Art. 33 bis), se marca explícitamente **“validación adicional requerida”**.

---

## 3) Dictamen ejecutivo (resumen)

## Veredicto general

**Gestión Importadora es funcionalmente sólido como herramienta operativa**, pero en la capa tributaria hay diferencias relevantes entre implementación y norma vigente que pueden generar desviaciones en el cálculo, especialmente en:

1. **PPM por régimen 14D8/14D3 y por período** (hallazgo crítico).  
2. **Supuestos simplificados en proyecciones tributarias** (hallazgo alto).  
3. **Crédito art. 33 bis modelado de forma fija (4%)** sin parametrización por condiciones normativas (hallazgo alto).  
4. **Regla del retiro “seguro” (80%) como heurística de gestión, no norma tributaria** (hallazgo medio, pero alto riesgo de interpretación por usuario).

**Conclusión práctica:** la base tributaria está bien encaminada, pero no se recomienda tratar el sistema como “cálculo fiscal definitivo” hasta corregir los desvíos y agregar validaciones automáticas contra normativa anual.

---

## 4) Matriz de contraste normativo (cálculo vs SII)

## 4.1 IDPC / Regímenes (14D3, 14D8, 14A)

### Hallazgo A — Rebaja transitoria IDPC 14D3
- **Código:** `calcIDPC` y `tasaIDPC` consideran 12,5% (AC 2025-2027), 15% (AC 2028), luego 25%.
- **Fuente SII:** Circular 53 confirma 12,5% en AC 2025-2027 y 15% en AC 2028 para N°3 letra D.
- **Veredicto:** ✅ **Correcto** para 14D3 en términos de tasa temporal.
- **Riesgo residual:** bajo, siempre que exista mantenimiento para cambios legales futuros.

### Hallazgo B — 14D8 exento de IDPC
- **Código:** 14D8 retorna IDPC=0.
- **Fuente SII:** régimen transparente está liberado de IDPC.
- **Veredicto:** ✅ **Correcto**.

### Hallazgo C — 14A al 27%
- **Código:** 14A = 27%.
- **Fuente SII:** régimen general/semi-integrado en 27%.
- **Veredicto:** ✅ **Correcto**.

---

## 4.2 PPM (punto más delicado)

### Hallazgo D — Función `tasaPPM` en `constants.js`
- **Código actual:**
  - Aplica lógica común a 14D8 y 14D3.
  - Usa 0,125%/0,25% en 2025-2027; luego 0,25%/0,5%.
- **Contraste SII:**
  - Circular 53: rebaja transitoria de PPM **solo** aplica al **N°3 letra D** (14D3), no al 14D8.
  - SII “Tipos de Regímenes”: 14D8 tiene PPM fija de **0,2%** (<=50.000 UF) y 0,5% (>50.000 UF).
- **Veredicto:** ❌ **Incorrecto / no conforme** para 14D8 y para elegibilidad de rebaja transitoria.
- **Impacto:** alto (F29, proyecciones, flujo de caja, impuestos estimados).

### Hallazgo E — Hardcode en `Proyecciones.jsx`
- **Código actual:** `ppmRate = 0.00125` para 14D8/14D3 y 0.015 para 14A.
- **Problema:** ignora umbral UF 50.000, vigencia temporal y diferencias entre 14D8/14D3.
- **Fuente SII:** Circular 53 + página de regímenes.
- **Veredicto:** ❌ **Incorrecto** (modelo simplificado que induce error).
- **Impacto:** alto en decisiones de planificación tributaria.

### Hallazgo F — PPM 14A fijo 1,5%
- **Código actual:** para 14A devuelve 1,5% fijo.
- **Fuente SII:** en régimen general (semi-integrado), el PPM es **variable** determinado anualmente.
- **Veredicto:** ⚠️ **Parcial / simplificación no normativa**.
- **Impacto:** medio-alto en estimaciones.

---

## 4.3 Créditos y registros empresariales

### Hallazgo G — Factor de crédito IDPC 14D3
- **Código:** factor = tasa / (1 - tasa), 0,142857 para 12,5%.
- **Fuente SII:** Circular 53 define exactamente ese factor para 2025-2027.
- **Veredicto:** ✅ **Correcto**.

### Hallazgo H — Art. 33 bis modelado fijo al 4% con tope 500 UTM
- **Código:** `calcCreditoArt33bis` aplica 4% del valor de adquisición con tope 500 UTM.
- **Fuente SII:** Circular 53 confirma interacción del 33 bis con tasas transitorias y límites asociados al impuesto que habría gravado la base en transparentes; además, la aplicación real tiene condiciones/segmentaciones que no están parametrizadas aquí.
- **Veredicto:** ⚠️ **Parcial** (aproximación útil, no motor normativo completo).
- **Impacto:** alto para contribuyentes que usarán el crédito como cifra de declaración.

---

## 4.4 IGC y tramos

### Hallazgo I — Tramos IGC en UTA
- **Código:** usa tramos 13,5 / 30 / 50 / 70 / 90 / 120 / 310 y rebajas 0,54 / 1,74 / 4,49 / 11,14 / 17,80 / 23,32 / 38,82.
- **Fuente SII:** Circular 62 contiene tabla con esos umbrales y rebajas.
- **Veredicto:** ✅ **Correcto** a nivel de estructura de tramos.

### Hallazgo J — Modelo de base IGC en proyecciones y finanzas
- **Código:** en `Proyecciones` usa supuestos 70% retiros (14D3) y 50% (14A); en `Finanzas` para 14D3/14A usa retiros efectivos.
- **Evaluación:** correcto como simulación de gestión, pero **no equivale** a determinación tributaria cerrada.
- **Veredicto:** ⚠️ **Parcial** (válido como estimador, no como cierre fiscal).

---

## 4.5 IVA, ventas, importaciones y libros

### Hallazgo K — IVA en ventas (19/119)
- **Código:** `calcVenta` separa IVA desde precio bruto con 19/119.
- **Normativa:** coherente con tasa general art. 14 LIVA (19%).
- **Veredicto:** ✅ **Correcto** para el caso estándar de precio IVA incluido.

### Hallazgo L — IVA importación y ad-valorem
- **Código:** `Importaciones` calcula ad-valorem sobre CIF y luego IVA sobre (CIF + ad-valorem).
- **Evaluación:** fórmula estándar de importación está bien representada para escenario general; hay casuísticas aduaneras/regímenes especiales no modeladas.
- **Veredicto:** ⚠️ **Parcial** (bueno para operación pyme típica; incompleto para casos especiales).

### Hallazgo M — F29 plazos (12/20/28)
- **Código:** UI muestra vencimientos diferenciados 12, 20 y 28.
- **Fuente SII:** ayudas y FAQ muestran 20 (con pago por internet) y 28 (sin movimiento), con referencias históricas/operativas al día 12 por modalidad.
- **Veredicto:** ✅ **Razonable**, pero requiere parametrización por tipo de contribuyente/modalidad vigente para evitar falsos avisos.

---

## 5) Auditoría técnico-contable por dominio

## 5.1 Técnica de software

### Fortalezas
- Arquitectura SPA clara con módulos funcionales definidos.
- Capa de persistencia desacoplada (`storage`) y `ErrorBoundary` global + por módulo.
- Centralización de reglas en `constants.js` (mejor que dispersión total).

### Debilidades
- Lógica tributaria crítica mezclada con UI en múltiples archivos grandes.
- Ausencia de test suite automatizada.
- Dependencia completa de `localStorage` (riesgo de continuidad).
- Tasas/hitos normativos hardcodeados sin motor de vigencia por período mensual.

---

## 5.2 Contable y tributaria

### Fortalezas
- Cobertura amplia: F29, F22, libros, IGC, honorarios, regímenes, PPM, RAI/SAC/REX.
- Buen uso de agregación mensual a partir de operaciones reales (`ventas_reg`, `importaciones`, etc.).

### Riesgos
- Error material en PPM 14D8 y simplificaciones de proyecciones.
- Crédito 33 bis modelado de forma simplificada.
- Riesgo de que usuarios interpreten paneles “estimativos” como cálculo oficial definitivo.

---

## 5.3 Administración de empresa (gestión)

### Fortalezas
- Dashboard útil para control operativo.
- Módulo de configuración con respaldo/exportación.
- Módulo de auditoría para detectar inconsistencias internas.

### Riesgos
- Sin flujo formal de aprobación/cierre contable (cierres mensuales con trazabilidad).
- Sin bitácora inmutable de cambios (auditoría forense limitada).
- Sin perfiles/roles de usuario (separación de funciones).

---

## 5.4 Inventario

### Fortalezas
- Modelo de costo promedio ponderado (CPP).
- Integración entre importaciones y costos.
- Alertas de stock y señales operativas.

### Riesgos
- No hay control avanzado por lote/serie ni valorización multicriterio completa.
- Sin conciliación automática inventario físico vs sistema.
- Riesgo de distorsión de CMV si faltan controles de ajustes/mermas.

---

## 5.5 Financiera

### Fortalezas
- Módulo de retiros y proyección tributaria personal.
- Visualización de flujo y riesgo de descapitalización.

### Riesgos
- “Retiro seguro” 80% es heurística, no norma.
- Proyecciones dependen de supuestos lineales/simplificados.
- Posible sobreconfianza del usuario si no se distingue claramente “estimado” vs “obligación tributaria legal”.

---

## 6) Priorización de correcciones (obligatorias vs recomendadas)

## Prioridad 0 — Críticas (antes de uso tributario serio)

1. **Corregir `tasaPPM` por régimen y vigencia real**:
   - 14D3: rebaja transitoria según Ley 21.755/Circular 53.
   - 14D8: mantener esquema propio (0,2% / 0,5% según SII regímenes).
   - 14A: remover fijo 1,5% como “determinación legal” y marcar como estimado o parametrizar tasa variable.
2. **Eliminar hardcodes de PPM en `Proyecciones.jsx`** y consumir un único motor normativo central.
3. **Etiquetar explícitamente pantallas estimativas** con disclaimers más visibles (“No reemplaza determinación tributaria oficial”).

## Prioridad 1 — Alta

4. Crear **tests unitarios tributarios** (IDPC, PPM, IGC, honorarios, RAI/SAC/REX, F29 mensual).
5. Crear **tests de regresión por año comercial** (2025, 2026, 2027, 2028) para evitar errores de vigencia.
6. Parametrizar crédito art. 33 bis con reglas de elegibilidad configurables y tope normativo vigente.

## Prioridad 2 — Media

7. Separar motor tributario a módulo `domain/tax-engine` con versionado de reglas por fecha.
8. Añadir validación de datos de entrada (schema validation) antes de persistir.
9. Implementar bitácora de auditoría (quién, cuándo, qué cambió).

## Prioridad 3 — Evolutiva

10. Soporte multiusuario/roles.
11. Respaldo remoto opcional cifrado.
12. Integraciones semiautomáticas de conciliación (RCV, bancos, etc.).

---

## 7) Plan de implementación recomendado (30/60/90 días)

### 0-30 días
- Corregir PPM 14D8/14D3/14A.
- Ajustar proyecciones para usar función normativa única.
- Agregar pruebas unitarias mínimas de reglas tributarias críticas.

### 31-60 días
- Refactor de lógica fiscal a capa de dominio.
- Versionado de parámetros normativos por período.
- Mejorar UX legal (etiquetas “estimado” / “declaración oficial”).

### 61-90 días
- Auditoría automatizada de consistencia mensual/anual.
- Controles administrativos (cierre mensual, bitácora, permisos).
- Endurecimiento de respaldo/recuperación.

---

## 8) Conclusión final de auditoría

El software **sí tiene una base robusta** y cubre gran parte del ciclo contable/tributario-operativo de una EIRL. Sin embargo, para declarar con confianza en escenarios reales 2026+, requiere corregir de forma prioritaria la lógica de PPM y fortalecer el motor normativo para evitar desalineaciones con SII.

**Diagnóstico final:**
- **Estado funcional:** bueno.
- **Estado normativo tributario:** medio (con brechas relevantes).
- **Estado de control técnico:** medio-bajo por falta de pruebas y gobernanza de reglas.

Si aplicas el plan de corrección propuesto, Gestión Importadora puede pasar de una herramienta operativa sólida a una plataforma tributaria mucho más confiable y auditable.

---

## 9) Verificación de vigencia (actualización al 2026-04-01)

Para responder explícitamente si estas mejoras siguen vigentes “desde este año en adelante”, se revalidó al **1 de abril de 2026** lo siguiente:

1. **IDPC ProPyme General (14D3) 12,5% en AC 2025-2027 y 15% en AC 2028**  
   - Se mantiene vigente según Circular 53 (03-09-2025) y referencias SII asociadas a Ley 21.755.
2. **Retención de honorarios 2026 = 15,25%**  
   - Ratificado por publicación oficial SII del 26-12-2025 y páginas de boletas/honorarios actualizadas en 2026.
3. **PPM de 14D8 y naturaleza variable de 14A**  
   - Se mantiene vigente en la información oficial de regímenes SII: 14D8 con estructura propia y 14A con determinación variable.
4. **No se detectó (al 2026-04-01) una circular posterior que invalide estos hallazgos de PPM**.

### Implicancia

- Las recomendaciones críticas de esta auditoría (corregir PPM por régimen/vigencia, eliminar hardcodes de proyección y separar “estimación” de “determinación legal”) **siguen plenamente vigentes para 2026 en adelante**.
- Para evitar obsolescencia, se recomienda control normativo por hitos:
  - **Enero de cada año:** revisar resoluciones/circulares SII nuevas.
  - **Operación Renta (marzo-abril):** validar tablas, tasas y factores publicados.
  - **AC 2028:** confirmar transición de tasas (especialmente en 14D3 y efectos en proyecciones).
