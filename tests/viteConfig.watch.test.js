// Hồi quy 14.7: Vite dev reload toàn trang khi file trong evidence/, .cutover/... đổi.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const src = readFileSync(resolve(__dirname, '../vite.config.js'), 'utf8');
const block = src.match(/watch:\s*\{[\s\S]*?ignored:\s*\[([\s\S]*?)\]/);
const ignored = block ? [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];

describe('vite.config.js server.watch.ignored', () => {
  it('bỏ qua thư mục không phải source', () => {
    for (const dir of ['evidence', '.cutover', '.kiro', 'docs', 'test-results', 'playwright-report']) {
      expect(ignored, dir).toContain(`**/${dir}/**`);
    }
  });

  it('giữ các mục cũ', () => {
    expect(ignored).toEqual(expect.arrayContaining(['**/data/**', '**/*.sqlite*', '**/backend-log.txt']));
  });

  it('không bỏ qua thư mục vitest cần watch', () => {
    for (const dir of ['tests', 'src', 'server-v4', 'apps', 'packages', 'shared']) {
      expect(ignored.some((g) => g.includes(`/${dir}/`) || g.startsWith(`${dir}/`)), dir).toBe(false);
    }
  });
});

const testExcludeBlock = src.match(/test:\s*\{[\s\S]*?exclude:\s*\[([\s\S]*?)\]/);
const testExclude = testExcludeBlock ? [...testExcludeBlock[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];

describe('vite.config.js test.exclude', () => {
  it('bỏ qua .tmp/** và giữ các mục cũ', () => {
    expect(testExclude).toEqual(
      expect.arrayContaining(['.tmp/**', 'node_modules/**', 'dist/**', 'tests/playwright/**', '.codex_tmp/**']),
    );
  });
});
