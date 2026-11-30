import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Guard bề mặt cho tab "Đại lý HQ" (mst-assignment-periods D8, R11): màu và hiệu ứng phải đi qua
// ds-* tokens, không quay lại raw palette Tailwind, dark mode thủ công, blur nền, gradient
// trang trí hoặc transition-all.
const FILES = [
  'src/components/HQAgencyManager.tsx',
  'src/components/hq-agency-manager/HQAgencyManagerControls.jsx',
  'src/components/hq-agency-manager/HQAgencyTable.jsx',
];

const PROHIBITED_PATTERNS = [
  // Raw palette ở mọi utility màu — phải dùng --ds-text-*, --ds-surface-*, --ds-border-*,
  // --ds-success/warning/info/destructive(-soft|-text), --ds-accent*.
  /\b(?:text|bg|border|ring|divide|placeholder|decoration|from|via|to)-(?:slate|gray|zinc|neutral|teal|emerald|green|amber|yellow|red|rose|sky|blue|indigo|violet|purple)-\d/,
  /\bbg-white\b/,
  /\bbg-black\b/,
  // Anti-pattern của direction design-system.
  /dark:/,
  /backdrop-blur/,
  /bg-gradient-/,
  /transition-all/,
  /#[0-9a-fA-F]{3,8}\b/,
];

describe('Đại lý HQ surface tokens (mst-assignment-periods D8)', () => {
  for (const file of FILES) {
    describe(file, () => {
      const source = readFileSync(resolve(__dirname, '..', file), 'utf8');
      for (const pattern of PROHIBITED_PATTERNS) {
        it(`không chứa anti-pattern ${pattern.source}`, () => {
          expect(source).not.toMatch(pattern);
        });
      }
    });
  }
});
