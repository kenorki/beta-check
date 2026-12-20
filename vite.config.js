import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ command, isPreview }) => ({
  // GitHub Pages serves the app from /beta-check/.
  base: command === 'build' || isPreview ? '/beta-check/' : '/',
  plugins: [
    react(),
    VitePWA({
      // New versions download in the background and take over on the next open.
      registerType: 'autoUpdate',
      manifest: {
        name: 'Beta Check',
        short_name: 'Beta Check',
        description: 'Bouldering video analysis: foot slips, readjusts, hip drift, bent arms.',
        theme_color: '#121212',
        background_color: '#121212',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        // Precache everything, including the ~14 MB wasm and ~6 MB model, for offline use at the gym.
        globPatterns: ['**/*.{js,css,html,png,wasm,task}'],
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
      },
    }),
  ],
  // host: true lets a phone on the same Wi-Fi open the dev server.
  server: { host: true },
}));
