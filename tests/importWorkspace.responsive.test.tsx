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

  // Màu thương hiệu ghi đè --ds-accent-strong (vd. amber #d97706 = 3.18:1 trên trắng),
  // nên chữ của mục đang chọn phải dùng text-ds-text-primary; nhận diện bằng gạch chân/viền + đậm.
  it('tab đang chọn: chữ text-ds-text-primary, gạch chân accent, không dùng accent-strong', () => {
    const src = read('ImportWorkspacePage.tsx');
    const trigger = src.match(/TRIGGER_CLASS =([\s\S]*?);/)![1];
    expect(trigger).toContain('data-[state=active]:text-ds-text-primary');
    expect(trigger).toContain('data-[state=active]:border-b-2');
    expect(trigger).toContain('data-[state=active]:border-ds-accent');
    expect(trigger).toContain('data-[state=active]:font-semibold');
    expect(trigger).not.toContain('accent-strong');
  });

  it('menu Cấu hình nguồn: mục đang chọn có viền trái accent, chữ text-ds-text-primary', () => {
    const src = read('settings/ImportSettingsTab.tsx');
    expect(src).toContain("'border-ds-accent bg-ds-accent-soft font-semibold text-ds-text-primary'");
    expect(src).toMatch(/aria-current=\{id === section \? 'page' : undefined\}/);
  });

  it('không chữ nào trong importWorkspace dùng text-ds-accent-strong trừ icon', () => {
    for (const f of files) {
      for (const line of readFileSync(f, 'utf8').split('\n')) {
        if (!line.includes('text-ds-accent-strong')) continue;
        expect(line, f).toMatch(/<(LoaderCircle|[A-Z]\w*Icon)\b|aria-hidden="true"/);
      }
    }
  });

  // --ds-success (#059669) = 3.77:1 và --ds-warning (#d97706) = 3.18:1 trên nền trắng, dưới 4.5:1 cho chữ thường;
  // chữ phải dùng biến thể *-text. Màu nền/viền (bg-, border-) không bị ảnh hưởng.
  it('chữ không dùng text-ds-success / text-ds-warning (phải dùng *-text)', () => {
    const offenders: string[] = [];
    for (const f of files) {
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          if (/\btext-ds-(success|warning)(?![\w-])/.test(line)) offenders.push(`${f}:${index + 1}`);
        });
    }
    expect(offenders).toEqual([]);
    expect(read('settings/EcusConnectionForm.tsx')).toContain("'text-sm text-ds-success-text'");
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
