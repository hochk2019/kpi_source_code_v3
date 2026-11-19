import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// RV-43: toast dùng chung tự thêm emoji; mọi toast trong importWorkspace phải truyền { prefix: false }.
const ROOT = path.resolve(__dirname, '../src/components/importWorkspace');
const TOAST_CALL = /\btoast\.(success|error|info|warning)\s*\(/g;
const EMOJI = /\p{Extended_Pictographic}/u;
const FORBIDDEN_CLASSES = ['bg-black', 'backdrop-blur', 'bg-gradient'];

const listSources = (dir: string): string[] => {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listSources(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
};

/** Trả về nội dung trong cặp ngoặc của lời gọi, bắt đầu ngay sau dấu "(" mở. */
const extractArgs = (source: string, start: number): string => {
  let depth = 1;
  let quote: string | null = null;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') quote = ch;
    else if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i);
    }
  }
  return source.slice(start);
};

const files = listSources(ROOT);
const read = (file: string) => fs.readFileSync(file, 'utf8');
const rel = (file: string) => path.relative(ROOT, file).replace(/\\/g, '/');

describe('importWorkspace: toast và quy tắc hiển thị (RV-43)', () => {
  it('quét được ít nhất một file nguồn', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it('mọi lời gọi toast.* truyền prefix: false', () => {
    const violations: string[] = [];
    for (const file of files) {
      const source = read(file);
      for (const match of source.matchAll(TOAST_CALL)) {
        const args = extractArgs(source, (match.index ?? 0) + match[0].length);
        if (!/\bprefix\s*:\s*false\b/.test(args)) {
          const line = source.slice(0, match.index).split('\n').length;
          violations.push(`${rel(file)}:${line} ${match[0]}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('không có ký tự emoji', () => {
    const violations = files.filter((file) => EMOJI.test(read(file))).map(rel);
    expect(violations).toEqual([]);
  });

  it('không có lớp bg-black, backdrop-blur, bg-gradient', () => {
    const violations: string[] = [];
    for (const file of files) {
      const source = read(file);
      for (const cls of FORBIDDEN_CLASSES) {
        if (source.includes(cls)) violations.push(`${rel(file)}: ${cls}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('bộ quét phát hiện toast thiếu prefix: false', () => {
    const sample = "toast.error('x', { description: fn(1) });";
    const m = [...sample.matchAll(TOAST_CALL)][0];
    const args = extractArgs(sample, (m.index ?? 0) + m[0].length);
    expect(/\bprefix\s*:\s*false\b/.test(args)).toBe(false);
    const ok = "toast.success('x', { prefix: false });";
    const m2 = [...ok.matchAll(TOAST_CALL)][0];
    expect(/\bprefix\s*:\s*false\b/.test(extractArgs(ok, (m2.index ?? 0) + m2[0].length))).toBe(true);
  });
});
