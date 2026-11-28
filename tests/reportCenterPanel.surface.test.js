import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Guard tinh cho cng-s0fn: ReportCenterPanel la be mat bao toan bo khu vuc bao cao.
// Theme Lumina Ivory cu tung hardcode bg-white/60 + bg-indigo-600 (vo dark mode, vi pham
// rule no-default-indigo). Test nay chan raw palette quay lai va buoc dung ds-* tokens.
const source = readFileSync(
  resolve(__dirname, '../src/components/workflows/ReportCenterPanel.jsx'),
  'utf8',
);

const RAW_PALETTE_PATTERNS = [
  /bg-white\//,
  /bg-indigo/,
  /text-indigo/,
  /text-gray-/,
  /bg-gray-/,
  /border-gray-/,
  /ring-gray/,
  /backdrop-blur/,
  /shadow-indigo/,
];

describe('ReportCenterPanel surface tokens (cng-s0fn)', () => {
  for (const pattern of RAW_PALETTE_PATTERNS) {
    it(`không chứa raw palette ${pattern.source}`, () => {
      expect(source).not.toMatch(pattern);
    });
  }

  it('dùng ds-* tokens cho bề mặt và chữ', () => {
    expect(source).toMatch(/--ds-text-/);
    expect(source).toMatch(/--ds-border-/);
  });

  it('không còn copy tiếng Anh của theme cũ', () => {
    expect(source).not.toMatch(/Report Center/);
    expect(source).not.toMatch(/Audit Trail/);
    expect(source).not.toMatch(/Drill-down/);
  });
});
