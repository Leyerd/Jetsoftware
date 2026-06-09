# 🚀 Gestión Importadora — Sistema Contable EIRL Chile

Software de gestión contable para empresa importadora EIRL.

---

## ✅ Requisitos previos

Solo necesitas tener instalado **Node.js** en tu computador.

👉 Descárgalo en: https://nodejs.org/es  
   (Elige la versión **LTS** — la recomendada para la mayoría)

Para verificar que lo tienes instalado, abre una terminal y escribe:
```
node --version
```
Debería mostrar algo como: `v20.x.x`

---

## 📦 Instalación y primer arranque

### Paso 1 — Descomprime el archivo
Extrae la carpeta `jet-manager` en cualquier lugar de tu computador  
(por ejemplo: `C:\Users\TuNombre\jet-manager` en Windows)

### Paso 2 — Abre una terminal en la carpeta del proyecto

**Windows:**
- Abre la carpeta `jet-manager` en el explorador de archivos
- Haz clic en la barra de direcciones, escribe `cmd` y presiona Enter

**Mac/Linux:**
- Abre Terminal
- Navega a la carpeta: `cd ~/jet-manager`

### Paso 3 — Instala las dependencias (solo la primera vez)
```
npm install
```
Este comando descarga todas las librerías necesarias. Tarda 1-2 minutos.

### Paso 4 — Arranca el sistema
```
npm run dev
```

### Paso 5 — Abre en el navegador
Aparecerá un mensaje como:
```
  VITE v5.x.x  ready in XXX ms
  ➜  Local:   http://localhost:5173/
```
Abre tu navegador y ve a: **http://localhost:5173**

¡Listo! Gestión Importadora está funcionando. 🎉

---

## 💾 ¿Dónde se guardan los datos?

Los datos se guardan automáticamente en tu navegador usando **localStorage**.  
- No necesitas internet para usar el sistema
- Los datos persisten aunque cierres el navegador
- Los datos son locales — nadie más tiene acceso a ellos
- Para ver/limpiar los datos: F12 → Application → Local Storage → localhost

---

## 🔄 Uso diario

Cada vez que quieras usar Gestión Importadora:
1. Abre una terminal en la carpeta `jet-manager`
2. Ejecuta: `npm run dev`
3. Abre: http://localhost:5173

Para detener el servidor: presiona `Ctrl + C` en la terminal.

---

## 📋 Estado del desarrollo

| Módulo | Estado |
|--------|--------|
| Dashboard principal | ✅ Fase 1 — Completado |
| Gestión de Inventario | 🔄 Fase 2 — Próximamente |
| Importaciones | 🔄 Fase 3 — Próximamente |
| Ventas | 🔄 Fase 3 — Próximamente |
| Formulario 29 (IVA) | 🔄 Fase 4 — Próximamente |
| Contabilidad General | 🔄 Fase 5 — Próximamente |
| Formulario 22 (Renta) | 🔄 Fase 6 — Próximamente |
| Análisis de Rentabilidad | 🔄 Fase 7 — Próximamente |
| Mis Finanzas (Dueño) | 🔄 Fase 8 — Próximamente |

---

## 🛠️ Comandos útiles

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Inicia el servidor de desarrollo |
| `npm run build` | Genera versión optimizada para producción |
| `npm run preview` | Previsualiza la versión de producción |

---

Desarrollado para Empresa Jet — EIRL · Chile · 2025
