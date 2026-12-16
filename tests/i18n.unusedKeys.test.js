import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Khóa trong src/lib/i18n.js phải được mã sản xuất trích dẫn đúng nguyên văn,
// hoặc nằm dưới tiền tố lắp động t(`prefix.${...}`). Khóa chỉ còn trong test
// hoặc không còn chỗ gọi nào là câu chữ chết — UI mới viết thẳng tiếng Việt.
const ROOT = resolve(__dirname, '..');
const I18N = join(ROOT, 'src/lib/i18n.js');
const SCAN_DIRS = ['src', 'packages', 'apps', 'server-v4'];
const EXTS = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs']);
const DEAD_PREFIX = /^(ai|backup|audit|health|account)\./;
const SKIP_DIRS = new Set(['node_modules', 'dist', '.tmp']);

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(full, out);
    else if (EXTS.has(extname(name))) out.push(full);
  }
  return out;
}

function normalize(file) {
  return file.replaceAll('\\', '/');
}

function loadCatalog() {
  const i18nPath = normalize(I18N);
  const keys = [...readFileSync(I18N, 'utf8').matchAll(/^\s*'([a-zA-Z][\w.]*)'\s*:/gm)].map((m) => m[1]);
  const quoted = new Set();
  const dynamicPrefixes = new Set();
  for (const dir of SCAN_DIRS) {
    for (const file of walk(join(ROOT, dir))) {
      if (normalize(file) === i18nPath) continue;
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/(['"`])([a-zA-Z][\w.]*)\1/g)) quoted.add(match[2]);
      for (const match of text.matchAll(/\bt\(\s*`([a-zA-Z][\w.]*)\.\$\{/g)) {
        dynamicPrefixes.add(`${match[1]}.`);
      }
    }
  }
  return { keys, quoted, dynamicPrefixes };
}

const catalog = loadCatalog();

function isReferenced(key) {
  if (catalog.quoted.has(key)) return true;
  for (const prefix of catalog.dynamicPrefixes) {
    if (key.startsWith(prefix)) return true;
  }
  return false;
}

describe('i18n — khóa không dùng', () => {
  it('mọi khóa còn lại được mã sản xuất gọi, hoặc nằm dưới tiền tố lắp động', () => {
    const unused = catalog.keys.filter((key) => !isReferenced(key));
    expect(unused).toEqual([]);
  });

  it('không còn khóa chết của các màn đã bỏ: ai, backup, audit, health, account', () => {
    expect(catalog.keys.filter((key) => DEAD_PREFIX.test(key))).toEqual([]);
  });
});
