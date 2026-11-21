// Hồi quy 14.1: chặn client tự ghép VITE_API_BASE (vd. :6000) bỏ qua dev proxy → ERR_UNSAFE_PORT.
// Chỉ src/auth/localAuth.js (buildUrl/fetchWithAuth) được đọc VITE_API_BASE.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = join(process.cwd(), 'src');
const CODE = /\.(jsx?|tsx?|mjs)$/;
const IS_TEST = /\.(test|spec)\.[jt]sx?$/;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (CODE.test(name) && !IS_TEST.test(name)) out.push(full);
  }
  return out;
}

const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const files = walk(ROOT).map((f) => ({ rel: relative(process.cwd(), f).split(sep).join('/'), code: stripComments(readFileSync(f, 'utf8')) }));

describe('API base chỉ có một nguồn (buildUrl)', () => {
  it('chỉ src/auth/localAuth.js đọc VITE_API_BASE', () => {
    const readers = files.filter((f) => /VITE_API_BASE/.test(f.code)).map((f) => f.rel);
    expect(readers).toEqual(['src/auth/localAuth.js']);
  });

  it('không fetch tới URL tuyệt đối có cổng cố định (vd. http://127.0.0.1:6000)', () => {
    const hits = files
      .filter((f) => /\bfetch\w*\(\s*[`'"]https?:\/\/[^/`'"]+:\d+/.test(f.code))
      .map((f) => f.rel);
    expect(hits).toEqual([]);
  });
});
