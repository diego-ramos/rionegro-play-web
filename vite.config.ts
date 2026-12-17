import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const useHttps = mode === 'https';
  const loaded = loadEnv(mode, '.', 'VITE_');
  const devApiTarget = (
    loaded.VITE_DEV_API_TARGET ||
    loaded.VITE_API_BASE_URL ||
    'http://localhost:8080'
  ).replace(/\/+$/, '');

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(useHttps ? [basicSsl()] : []),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg'],
        manifest: {
          name: 'Rionegro Play — Piloto Torneo IMER',
          short_name: 'Rionegro Play',
          description: 'Ecosistema en tiempo real del piloto Torneo IMER',
          theme_color: '#16325C',
          background_color: '#020617',
          display: 'standalone',
          start_url: '/',
          icons: [
            {
              src: 'favicon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        },
      }),
    ],
    server: {
      port: 5173,
      host: true,
      proxy: {
        '/api': {
          target: devApiTarget,
          changeOrigin: true,
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              proxyReq.removeHeader('origin');
            });
          },
        },
      },
    },
  };
});