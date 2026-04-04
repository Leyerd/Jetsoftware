import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/__tests__/setup.js',
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo-full.png', 'logo-plane.png', 'logo-light.png'],
      manifest: {
        name: 'Jet Manager — Sistema Contable EIRL Chile',
        short_name: 'Jet Manager',
        description: 'Sistema contable para EIRL Chile — IVA, PPM, F29, F22, inventario, importaciones',
        theme_color: '#060c1a',
        background_color: '#060c1a',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'logo-plane.png', sizes: '192x192', type: 'image/png' },
          { src: 'logo-full.png',  sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024, // 3 MB
        globPatterns: ['**/*.{js,css,html,png,svg,ico}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/mindicador\.cl\/api/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'indicadores-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 86400 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 31536000 },
            },
          },
        ],
      },
    }),
  ],
})
