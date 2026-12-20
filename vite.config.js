import { defineConfig } from 'vite'

import react from '@vitejs/plugin-react'

import tailwindcss from '@tailwindcss/vite'

import path from 'path'

import { fileURLToPath } from 'node:url'

import process from 'node:process'

import { manualChunks } from './src/build/chunkStrategy.js'

import { buildManifestPlugin } from './src/build/buildManifestPlugin.js'
import { resolveVitestWorkerLimits } from './scripts/lib/vitestPoolOptions.mjs'



const __dirname = fileURLToPath(new URL('.', import.meta.url))
const vitestLimits = resolveVitestWorkerLimits(process.env)



// https://vite.dev/config/

export default defineConfig({

  server: {

    host: true,
    watch: {
      // Thư mục không phải source: đổi file ở đây (bằng chứng Playwright, script cutover,
      // spec, tài liệu) không được làm Vite reload toàn trang. KHÔNG thêm tests/, server-v4/,
      // apps/, packages/: vitest dùng chung config này và cần watch các thư mục đó.
      ignored: [
        '**/data/**',
        '**/*.sqlite*',
        '**/backend-log.txt',
        '**/evidence/**',
        '**/.cutover/**',
        '**/.kiro/**',
        '**/.tmp/**',
        '**/.beads/**',
        '**/.codegraph/**',
        '**/.super-agents/**',
        '**/docs/**',
        '**/reports/**',
        '**/reviews/**',
        '**/test-results/**',
        '**/playwright-report/**',
        '**/*.log'
      ]
    },

    proxy: {

      '/api': {

        target:
          process.env.VITE_API_PROXY_TARGET ||
          process.env.VITE_API_BASE ||
          'http://localhost:5000',

        changeOrigin: true,

        xfwd: true,

      },

    },

  },

  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'strip-shebang',
      transform(code, _id) {
        if (code.startsWith('#!')) {
          return { code: code.replace(/^#!.*/, ''), map: null };
        }
      },
    },
    buildManifestPlugin(),
  ],

  resolve: {

    alias: {

      "@": path.resolve(__dirname, "./src"),

    },

  },

  build: {

    rollupOptions: {

      output: {

        manualChunks,

      },

    },

    chunkSizeWarningLimit: 1024,

  },

  test: {

    environment: 'jsdom',

    pool: 'forks',

    // Giới hạn tiến trình con + heap để chạy cục bộ không làm đơ máy (task 9.1).
    // Ghi đè: VITEST_MAX_FORKS, VITEST_FORK_HEAP_MB (0 = bỏ giới hạn heap), CLI --maxWorkers.
    maxWorkers: vitestLimits.maxWorkers,

    minWorkers: vitestLimits.minWorkers,

    poolOptions: { forks: { execArgv: vitestLimits.execArgv } },

    testTimeout: 15000,

    setupFiles: './vitest.setup.js',

    environmentMatchGlobs: [
      ['tests/server.*.test.js', 'node'],
      ['tests/server-v4/**', 'node'],
      ['tests/scripts/**', 'node'],
      ['tests/apps*', 'node'],
      ['tests/backendEntrypointPlan*', 'node'],
      ['tests/bootstrapAccountPasswords*', 'node'],
      ['tests/businessSnapshotSqlite*', 'node'],
      ['tests/check-server*', 'node'],
      ['tests/checkServerRetirement*', 'node'],
      // Test logic thuần (tests/*.test.js) chạy môi trường node — dựng jsdom cho mỗi file tốn ~0,5 s.
      // File .test.js cần DOM tự ghi `// @vitest-environment jsdom` ở dòng đầu (chú thích file thắng cấu hình).
      ['tests/*.test.js', 'node'],
    ],

    // `.tmp/**`: probe/nháp tạm (vd. .tmp/review15) không chạy cùng bộ test chính.
    exclude: ['tests/playwright/**', 'node_modules/**', 'dist/**', '.codex_tmp/**', '.tmp/**'],

  },

})

