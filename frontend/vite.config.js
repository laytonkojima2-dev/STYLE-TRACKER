import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const { CODESPACE_NAME, GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN } = process.env;
const previewHost = CODESPACE_NAME && GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN
  ? `${CODESPACE_NAME}-5173.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}`
  : null;

export default defineConfig({
  plugins: [react()],
  server: {
    allowedHosts: previewHost ? [previewHost] : [],
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        configure(proxy) {
          proxy.on('error', (error, _request, response) => {
            if (error.code !== 'ECONNREFUSED' || !response?.writeHead || response.headersSent || response.writableEnded) return;

            response.writeHead(503, { 'Content-Type': 'application/json' });
            response.end(JSON.stringify({
              detail: 'The Style Tracker API is unavailable. Start the backend on port 8000 and try again.',
            }));
          });
        },
      },
    },
  },
});
