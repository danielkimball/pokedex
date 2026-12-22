import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { VitePWA } from 'vite-plugin-pwa'

/** Asked for with CORS, so the same copy works in an <img> and when painted onto a card. */
const pictures = (cacheName: string, urlPattern: RegExp, maxEntries: number) => ({
  urlPattern,
  handler: 'CacheFirst' as const,
  options: {
    cacheName,
    fetchOptions: { mode: 'cors' as const, credentials: 'omit' as const },
    cacheableResponse: { statuses: [200] },
    expiration: { maxEntries, maxAgeSeconds: 60 * 60 * 24 * 365, purgeOnQuotaError: true },
  },
})

export default defineConfig({
  server: {
    host: true,
    port: 5173,
    strictPort: true,
  },
  plugins: [
    react(),
    basicSsl(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['pokeball.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Pokedex',
        short_name: 'Pokedex',
        description: 'Your Pokemon from every Gen 1 to 4 save, as a living Pokedex and card binder',
        theme_color: '#d3122e',
        background_color: '#d3122e',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          {
            src: '/pwa-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/pwa-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/pwa-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        importScripts: ['/sw-handover.js'],
        globIgnores: ['sw-handover.js'],
        // The app itself, blank card stock and energy icons. Pictures from other
        // sites are kept as they are first seen.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
        runtimeCaching: [
          pictures('pokemon-sprites', /^https:\/\/raw\.githubusercontent\.com\/PokeAPI\/sprites\/.*/, 3000),
          pictures('card-scans', /^https:\/\/assets\.tcgdex\.net\/.*/, 1200),
        ],
      },
    }),
  ],
})
