import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'pwa-icon.svg'],
      manifest: {
        name: 'GridArena — Multiplayer Strategy Arcade',
        short_name: 'GridArena',
        description: 'Ranked Classic & Ultimate Tic-Tac-Toe with live Elo, Gold economy, and offline AI.',
        theme_color: '#faf8f5',
        background_color: '#faf8f5',
        display: 'standalone',
        icons: [
          {
            src: 'pwa-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.destination === 'document',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'gridarena-pages',
              networkTimeoutSeconds: 4,
            },
          },
        ],
      },
    }),
  ],
});
