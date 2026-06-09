# Contexto Empresarial — JET EIRL

## Identidad de la Empresa

- **Nombre:** JET (Empresa Individual de Responsabilidad Limitada — EIRL)
- **País:** Chile
- **Giro:** Importación de productos desde China y reventa en Chile
- **Canales de venta:** Mercado Libre Chile (principal), potencialmente otros marketplaces
- **Canales de compra:** Alibaba, AliExpress, proveedores directos en Shenzhen/Guangzhou/Yiwu
- **Dueño:** Persona natural, único propietario (EIRL = sin socios)

## Modelo de Negocio

```
Proveedor China → Importación marítima/aérea → Aduana Chile (TLC 0% + IVA 19%)
→ Almacenamiento local → Publicación en MercadoLibre → Venta al consumidor final
```

### Flujo Financiero Típico
1. **Compra:** Pago en USD al proveedor chino (Alibaba/AliExpress)
2. **Logística:** Flete internacional + seguro (en USD)
3. **Aduana:** CIF × 0% ad valorem (TLC Chile-China) + CIF × 19% IVA importación
4. **Internación:** Costo total unitario = (producto + flete + seguro + aduana) / unidades
5. **Venta:** Precio en CLP via MercadoLibre (boleta o factura)
6. **Comisión ML:** 11-16% según categoría del producto
7. **IVA:** Débito (ventas) - Crédito (importaciones con DIN) = IVA a pagar mensual

### Categorías de Productos
Electrónica, Accesorios Auto, Hogar, Iluminación, Juguetes, Deportes, Ropa, Herramientas, Belleza, Mascotas, Cocina.

## Régimen Tributario

### Actual: Pro-Pyme Transparente (Art. 14D N°8 LIR)
- **IDPC:** 0% (empresa exenta)
- **IGC:** 100% de la RLI se atribuye al dueño, tributa directo en su IGC personal
- **PPM:** 0.2% de ingresos brutos (tasa permanente Art. 84 a) LIR — la rebaja Ley 21.755 aplica solo a 14D3, no a 14D8)
- **Contabilidad:** Simplificada, base caja (ingresos percibidos - gastos pagados)
- **Límite:** Ingresos anuales ≤ 75.000 UF

### Transición Futura Posible: Pro-Pyme General (Art. 14D N°3 LIR)
- **Cuándo:** Si el dueño quiere diferir tributación personal (no retirar 100% utilidades)
- **IDPC:** 12.5% (AC 2025-2027), 15% (AC 2028), 25% (AC 2029+)
- **Crédito IDPC:** 100% imputable al IGC del dueño
- **Registros:** Requiere RAI, SAC, REX

### Régimen General (Art. 14A LIR) — Solo si escala mucho
- **IDPC:** 27%, crédito 65%
- **No recomendado** para una EIRL típica salvo que supere 75.000 UF anuales

## Obligaciones Tributarias

### Mensuales
- **F29:** Declaración y pago de IVA + PPM + retención honorarios. Vence día 12 (papel) / 20 (online)

### Anuales
- **F22 Empresa:** Declaración de renta (abril del año siguiente)
- **F22 Dueño (IGC):** Declaración personal del dueño (abril)
- **DJ 1879:** Retenciones de honorarios (antes del 27 de marzo)
- **DJ 1947:** Atribución de rentas Pro-Pyme Transparente (marzo)

## Objetivo del Software

### Visión
Gestión Importadora debe administrar la empresa en su **totalidad**, reemplazando la necesidad de un contador tradicional. Debe ser capaz de:

1. **Gestionar inventario** completo (stock, CPP, alertas, categorías)
2. **Registrar importaciones** con cálculo automático de costos de internación
3. **Registrar ventas** con IVA, comisiones ML, y control de stock
4. **Llevar la contabilidad** (Balance, Estado de Resultados, Flujo de Caja)
5. **Generar F29 mensual** con IVA, PPM y retención de honorarios pre-calculados
6. **Generar F22 anual** para empresa y dueño con IGC por tramos
7. **Hacer proyecciones** tributarias y financieras
8. **Manejar los 3 regímenes tributarios** (14D8, 14D3, 14A) con cambio dinámico
9. **Exportar/importar** base de datos completa como respaldo

### Principios de Diseño
- **Autonomía total:** El dueño no necesita contador para operar
- **Cumplimiento SII:** Todas las fórmulas deben ser correctas según la normativa vigente
- **Escalabilidad temporal:** Sin años hardcodeados, funciona para cualquier año tributario
- **Simplicidad:** Interfaz limpia, dark mode, navegación por sidebar con módulos agrupados

## Stack Técnico

- **Frontend:** React 18 + Vite 5
- **UI:** Inline CSS-in-JS, lucide-react icons, recharts para gráficos
- **Persistencia:** localStorage del navegador (prefijo `jet::`)
- **API externa:** mindicador.cl para USD, UTM, UF en tiempo real
- **No hay backend** — 100% client-side
- **Build:** `npm run dev` (desarrollo) / `npm run build` (producción)

## Legislación Aplicable

- **DL 825:** Ley del IVA (19%)
- **LIR Art. 14:** Regímenes tributarios (14A, 14D N°3, 14D N°8)
- **LIR Art. 30:** Costo Promedio Ponderado (CPP) para inventarios
- **LIR Art. 31 N°3:** Arrastre de pérdidas tributarias
- **LIR Art. 33 bis:** Crédito por inversión en activo fijo
- **LIR Art. 52:** Tramos IGC
- **LIR Art. 84:** Pagos Provisionales Mensuales (PPM)
- **Ley 21.133:** Retención progresiva de honorarios
- **Ley 21.210:** Modernización tributaria (regímenes Pro-Pyme)
- **Ley 21.755:** Rebaja transitoria IDPC y PPM para Pro-Pyme (AC 2025-2027)
- **Circular N°53 SII:** Instrucciones Ley 21.755
- **TLC Chile-China (2006):** 0% ad valorem para productos clasificados
