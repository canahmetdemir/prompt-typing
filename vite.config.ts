import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin, ProxyOptions } from 'vite';
import { defineConfig } from 'vitest/config';

// NVIDIA geçidinin geliştirme karşılığı; yayında Caddyfile yapar.
const relay: Record<string, ProxyOptions> = {
  '^/relay/nvidia/v1/(models|chat/completions)$': {
    target: 'https://integrate.api.nvidia.com',
    changeOrigin: true,
    rewrite: (path: string) => path.replace('/relay/nvidia', ''),
    configure: (proxy) => {
      proxy.on('proxyReq', (request) => {
        for (const name of ['cookie', 'origin', 'referer']) request.removeHeader(name);
      });
    },
  },
};

/** Geliştirmede geçit hep açıktır. */
const relayStatus = (): Plugin => {
  const answer: Plugin['configureServer'] = (server) => {
    server.middlewares.use('/relay/status', (_request, response) => {
      response.setHeader('content-type', 'application/json');
      response.setHeader('cache-control', 'no-store');
      response.end('{"nvidia":true}');
    });
  };
  return { name: 'relay-status', configureServer: answer, configurePreviewServer: answer as Plugin['configurePreviewServer'] };
};

export default defineConfig({
  plugins: [
    svelte(),
    relayStatus(),
    // Kayıt ve güncelleme bildirimi src/app'indir (workbox-window).
    // Manifest ve simgeler public/ altında elle tutulur.
    VitePWA({
      strategies: 'generateSW',
      registerType: 'prompt',
      injectRegister: null,
      manifest: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,json,woff2,svg,png,ico,webmanifest}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/licenses\//, /^\/relay\//],
      },
    }),
  ],
  build: { assetsInlineLimit: 0 },
  server: { port: 5173, strictPort: true, proxy: relay },
  preview: { port: 4173, strictPort: true, proxy: relay },
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
});
