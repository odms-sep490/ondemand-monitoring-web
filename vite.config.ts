import { defineConfig } from 'vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss(), viteStaticCopy({
    targets: ['cmaps', 'standard_fonts', 'wasm', 'iccs'].map(dir => ({
      src: 'node_modules/pdfjs-dist/' + dir + '/*', dest: 'pdf-assets/' + dir, rename: { stripBase: true },
    })),
  })],
  server: {
    // The dev S3 bucket allows PUT from localhost:5173 only. Avoid silent port fallback.
    port: 5173,
    strictPort: true,
    watch: {
      // Editors and generators may emit changes before a file is fully written.
      awaitWriteFinish: { stabilityThreshold: 200, pollInterval: 50 },
    },
  },
  resolve: {
    alias: {
      '@noble/hashes/sha2.js': new URL(
        'node_modules/@noble/hashes/sha2.js',
        import.meta.url,
      ).pathname,
      '@noble/hashes/utils.js': new URL(
        'node_modules/@noble/hashes/utils.js',
        import.meta.url,
      ).pathname,
    },
  },
  test: {
    // Keep jsdom/Ant Design workers within a local 16 GB machine's memory.
    maxWorkers: 2,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // antd/leaflet-heavy page tests routinely pass in ~1s alone but exceed the
    // 5s default when several workers compete for CPU.
    testTimeout: 20000,
    exclude: ['**/node_modules/**', '.claude/**', 'e2e/**'],
    env: {
      // Pin the timezone so date/weekday tests behave the same locally (VN)
      // and on UTC CI runners.
      TZ: 'Asia/Ho_Chi_Minh',
      VITE_USE_MOCK_API: 'true',
      VITE_REAL_API_ROUTES: '',
    },
  },
})
