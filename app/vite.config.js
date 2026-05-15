import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['sql-wasm-browser.wasm', 'archive.db', 'icons/*.svg', 'icons/*.png'],
      manifest: {
        name: 'The Archivist',
        short_name: 'Archivist',
        description: 'Offline AI Companion for Sacred Literature.',
        theme_color: '#2d1b0e',
        background_color: '#2d1b0e',
        display: 'standalone',
        start_url: '.',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        // Default globPatterns covers the built JS/CSS/HTML. Add the heavy
        // archive payload explicitly so it lands in the precache too.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,wasm,woff2}'],
        // archive.db can grow well past the 2 MB default cap.
        maximumFileSizeToCacheInBytes: 200 * 1024 * 1024,
        // Force the SW to take control on first load so offline works after one visit.
        clientsClaim: true,
        skipWaiting: true
      }
    })
  ],
  optimizeDeps: {
    include: ['sql.js']
  },
  assetsInclude: ['**/*.wasm', '**/*.db']
});
