import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

// Guard bề mặt cho màn hình mst-periods: toàn bộ màu/hiệu ứng phải đi qua ds-* tokens,
// không quay lại raw palette Tailwind, dark mode thủ công, blur nền hoặc transition-all.
const root = resolve(__dirname, '../src/components/mst-periods');

const collectSourceFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) return collectSourceFiles(path);
    return /\.(jsx?|tsx?)$/.test(entry.name) ? [path] : [];
  });

const files = collectSourceFiles(root);

const PROHIBITED_PATTERNS = [
  // Chữ/nền/viền trung tính hardcode — phải dùng --ds-text-*, --ds-surface-*, --ds-border-*.
  /\b(?:dark:)?(?:hover:)?text-gray-\d/,
  /\b(?:dark:)?(?:hover:)?bg-gray-\d/,
  /\b(?:dark:)?border-gray-\d/,
  /\b(?:dark:)?(?:hover:)?(?:text|bg|border)-slate-/,
  // Màu trạng thái hardcode — phải dùng --ds-success/warning/info/destructive(-soft|-text).
  /\b(?:dark:)?(?:hover:)?text-(?:emerald|amber|sky|blue|red)-\d/,
  /\b(?:dark:)?(?:hover:)?bg-(?:emerald|amber|sky|blue|red)-\d/,
  /\b(?:dark:)?border-(?:emerald|amber|sky|blue|red)-\d/,
  // Anti-pattern của direction design-system.
  /dark:/,
  /backdrop-blur/,
  /transition-all/,
  /#[0-9a-fA-F]{3,8}\b/,
];

describe('mst-periods surface tokens (mst-assignment-periods D7)', () => {
  it('thư mục mst-periods tồn tại và có file nguồn', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    const relative = file.replace(`${root}\\`, '').replace(`${root}/`, '');
    describe(relative, () => {
      const source = readFileSync(file, 'utf8');
      for (const pattern of PROHIBITED_PATTERNS) {
        it(`không chứa anti-pattern ${pattern.source}`, () => {
          expect(source).not.toMatch(pattern);
        });
      }
    });
  }
});
