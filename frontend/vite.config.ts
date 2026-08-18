import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  server: {
    proxy: {
      '/api/video': {
        target: 'http://localhost:5001',
        changeOrigin: true,
        ws: false,
        configure: (proxy, _options) => {
          proxy.on('proxyRes', (proxyRes, req, res) => {
            proxyRes.headers['content-type'] =
              'multipart/x-mixed-replace; boundary=frame'
            proxyRes.headers['cache-control'] = 'no-cache'
            proxyRes.headers['access-control-allow-origin'] = '*'
          })
        }
      },
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
      }
    }
  },
});
