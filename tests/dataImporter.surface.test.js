import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

// Guard tinh cho task 3.1 ui-refresh-2026: be mat To khai (dataImporter) tung hardcode
// palette Tailwind kem cap dark: thu cong — vo dark mode, lac tong direction C.
// Test nay chan raw palette quay lai tren TOAN BO thu muc dataImporter va buoc dung ds-* tokens.
const dir = resolve(__dirname, '../src/components/dataImporter');
const files = readdirSync(dir).filter((f) => /\.(jsx?|tsx?)$/.test(f));

const RAW_PALETTE_PATTERNS = [
  // Chữ/nền/viền xám trung tính — phải dùng --ds-text-*, --ds-surface-*, --ds-border-*
  /\b(?:dark:)?(?:hover:)?text-gray-\d/,
  /\b(?:dark:)?(?:hover:)?bg-gray-\d/,
  /\b(?:dark:)?border-gray-\d/,
  /\b(?:dark:)?(?:hover:)?(?:text|bg|border)-slate-/,
  // Màu trạng thái hardcode — phải dùng --ds-success/warning/info/destructive(-soft|-text)
  /\b(?:dark:)?(?:hover:)?text-(?:emerald|amber|sky|blue|red)-\d/,
  /\b(?:dark:)?(?:hover:)?bg-(?:emerald|amber|sky|blue|red)-\d/,
  /\b(?:dark:)?border-(?:emerald|amber|sky|blue|red)-\d/,
  /\bdecoration-(?:red|emerald|amber|blue)-\d/,
  // Anti-pattern direction C
  /backdrop-blur/,
  /transition-all/,
];

describe('dataImporter surface tokens (ui-refresh-2026 task 3.1)', () => {
  it('thư mục dataImporter tồn tại và có file nguồn', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    describe(file, () => {
      const source = readFileSync(resolve(dir, file), 'utf8');
      for (const pattern of RAW_PALETTE_PATTERNS) {
        it(`không chứa raw palette ${pattern.source}`, () => {
          expect(source).not.toMatch(pattern);
        });
      }
    });
  }
});
