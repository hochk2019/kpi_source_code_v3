import { mergeConfig } from 'vite';
import baseConfig from './vite.config.js';
import { defineConfig } from 'vitest/config';

export default mergeConfig(
  baseConfig,
  defineConfig({
    test: {
      include: ['tests/**/*.test.jsx', 'tests/**/*.test.js', 'tests/**/*.test.tsx'],
      exclude: [
        'tests/server.*.test.js',
        'tests/server-v4/**',
        'tests/scripts/**',
        'tests/check-server.test.mjs',
        'tests/checkServerRetirement.test.js',
        'tests/e2e.*.test.jsx',
        'tests/automation.flows.test.js',
        'tests/apps*.test.js',
        'tests/backendEntrypointPlan.test.js',
        'tests/bootstrapAccountPasswords.test.js',
        'tests/businessSnapshotSqlite.test.js',
        '.codex_tmp/**',
      ],
      environment: 'jsdom',
      environmentMatchGlobs: [
        // Test logic thuần (tests/*.test.js) chạy môi trường node — dựng jsdom cho mỗi file tốn ~0,5 s.
        // File .test.js cần DOM tự ghi `// @vitest-environment jsdom` ở dòng đầu (chú thích file thắng cấu hình).
        ['tests/*.test.js', 'node'],
      ],
      setupFiles: ['./vitest.setup.js'],
    },
  })
);
