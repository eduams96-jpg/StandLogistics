import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: __dirname,
  base: '/v2/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@models': path.resolve(__dirname, '../public/modules'),
    },
  },
  build: {
    outDir: path.resolve(__dirname, '../public/v2'),
    emptyOutDir: true,
    sourcemap: false,
  },
});
