import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

// **Validates: Requirements 8.1, 8.4, 8.5**
const ROOT = resolve(__dirname, '../src/components/importWorkspace');

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

const files = listFiles(ROOT).filter((f) => /\.(tsx?|jsx?)$/.test(f));
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('importWorkspace responsive (bảng breakpoint)', () => {
  it('TabsList cuộn ngang, trigger h-11 md:h-9', () => {
    const src = read('ImportWorkspacePage.tsx');
    expect(src).toMatch(/<TabsList[\s\S]*?overflow-x-auto/);
    expect(src).toMatch(/TRIGGER_CLASS =[\s\S]*?h-11[\s\S]*?md:h-9/);
  });

  it('stepper: ol hidden sm:flex, progressbar sm:hidden', () => {
    const src = read('importWizard/ImportWizardStepper.tsx');
    expect(src).toMatch(/<ol[^>]*className="[^"]*\bhidden\b[^"]*\bsm:flex\b/);
    expect(src).toMatch(/role="progressbar"[\s\S]*?sm:hidden/);
  });

  it('footer wizard: sticky bottom-0, sm:static, nút chính h-11 sm:h-9', () => {
    const src = read('importWizard/ImportWizardFooter.tsx');
    expect(src).toMatch(/sticky bottom-0/);
    expect(src).toMatch(/sm:static/);
    expect(src).toMatch(/className="h-11 sm:h-9"/);
  });

  it('mọi <table>/<Table> nằm trong phần tử overflow-x-auto', () => {
    const withTable = files.filter((f) => /<table[\s>]|<Table[\s>]/.test(readFileSync(f, 'utf8')));
    expect(withTable.length).toBeGreaterThanOrEqual(2);
    for (const f of withTable) {
      const src = readFileSync(f, 'utf8');
      const idx = src.search(/<table[\s>]|<Table[\s>]/);
      const before = src.slice(0, idx);
      const lastDiv = before.lastIndexOf('<div');
      expect(lastDiv, f).toBeGreaterThanOrEqual(0);
      expect(before.slice(lastDiv), f).toContain('overflow-x-auto');
    }
  });

  it('thẻ thống kê grid-cols-2 md:grid-cols-3 lg:grid-cols-6', () => {
    expect(read('importWizard/ImportPreviewSummary.tsx')).toContain('grid-cols-2 md:grid-cols-3 lg:grid-cols-6');
  });

  it('lịch sử: bảng hidden md:block, danh sách thẻ md:hidden', () => {
    const src = read('history/ImportHistoryTable.tsx');
    expect(src).toMatch(/className="hidden overflow-x-auto md:block"/);
    expect(src).toMatch(/<ul className="[^"]*\bmd:hidden\b/);
  });

  it('bảng kiểm tra ẩn cột Loại hình dưới xl', () => {
    expect(read('importWizard/ImportPreviewTable.tsx')).toContain('hidden xl:table-cell');
  });
});

describe('importWorkspace giảm chuyển động và phong cách', () => {
  it('animate-* luôn có tiền tố motion-safe:', () => {
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/(\S*)animate-(spin|pulse|bounce|ping)/g)) {
        expect(m[1], `${f}: ${m[0]}`).toBe('motion-safe:');
      }
    }
  });

  it('spinner chỉ dùng motion-safe:animate-spin', () => {
    for (const f of files) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/(?<!motion-safe:)animate-spin/);
    }
  });

  it('transition chỉ transition-colors và duration 150–250ms', () => {
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/\btransition(?:-[a-z]+)?\b/g)) {
        expect(m[0], f).toBe('transition-colors');
      }
      for (const m of src.matchAll(/\bduration-(\d+)\b/g)) {
        const ms = Number(m[1]);
        expect(ms, f).toBeGreaterThanOrEqual(150);
        expect(ms, f).toBeLessThanOrEqual(250);
      }
    }
  });

  it('không có backdrop-blur, bg-gradient, bg-black', () => {
    for (const f of files) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/backdrop-blur|bg-gradient|bg-black/);
    }
  });

  it('App.css có khối prefers-reduced-motion: reduce', () => {
    const css = readFileSync(resolve(__dirname, '../src/App.css'), 'utf8');
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  });
});
