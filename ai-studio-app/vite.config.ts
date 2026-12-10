import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The website is only the GUI. Every /api call goes to the Java backend
 * (java/ → ecobox.MainApp), which also serves the built dist/ folder in
 * production. During development Vite proxies /api to that Java server.
 */
const JAVA_BACKEND = process.env.ECOBOX_API ?? 'http://localhost:8765';

/**
 * Browser key for Google Maps, read from the build environment so it never
 * sits in the repository. Vercel supplies GOOGLE_MAPS_API_KEY to the build;
 * forks can set VITE_MAPS_API_KEY instead. Empty = OpenStreetMap fallback.
 */
const MAPS_BROWSER_KEY = process.env.VITE_MAPS_API_KEY ?? process.env.GOOGLE_MAPS_API_KEY ?? '';

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  define: {
    'import.meta.env.VITE_BACKEND_MODE': JSON.stringify(mode === 'java' ? 'java' : 'auto'),
    'import.meta.env.VITE_MAPS_API_KEY': JSON.stringify(MAPS_BROWSER_KEY),
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: JAVA_BACKEND, changeOrigin: true },
    },
  },
  build: {
    target: 'es2022',
    cssMinify: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/motion') || id.includes('node_modules/framer-motion')) return 'motion';
          if (id.includes('node_modules/react')) return 'react';
          return undefined;
        },
      },
    },
  },
}));
