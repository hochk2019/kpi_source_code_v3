import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import {
  hardDeleteDeclRows,
  markDeclRowsReviewed,
  pushImportLog,
  restoreDeclRows,
  setData,
  softDeleteDeclRows,
  unmarkDeclRowsReviewed,
  updateDeclRowFields,
  upsertHQAgencies,
} from '../src/lib/storeRuntime.js';

const SRC_DIR = path.resolve(__dirname, '..', 'src');
const FORBIDDEN_URL = /\/shared-sync\/storage\/(decl_rows_v1|import_logs_v1)/;
const FORBIDDEN_SETITEM = /\bsetItem\(\s*(DECL_KEY|LOG_KEY|'decl_rows_v1'|"decl_rows_v1"|`decl_rows_v1`|'import_logs_v1'|"import_logs_v1"|`import_logs_v1`)\s*[,)]/;

function listSourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listSourceFiles(full, out);
    else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function findForbiddenWrites(files) {
  const hits = [];
  for (const file of files) {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, i) => {
      if (FORBIDDEN_SETITEM.test(line)) hits.push(`${path.relative(SRC_DIR, file)}:${i + 1}: ${line.trim()}`);
    });
  }
  return hits;
}

function forbiddenPuts(fetchSpy) {
  return fetchSpy.mock.calls.filter(([url, opts]) => {
    const target = typeof url === 'string' ? url : String(url?.url ?? url);
    return String(opts?.method ?? 'GET').toUpperCase() === 'PUT' && FORBIDDEN_URL.test(target);
  });
}

async function swallow(fn) {
  try {
    await fn();
  } catch {
    // Lỗi nghiệp vụ không liên quan; chỉ quan sát request mạng.
  }
}

describe('declWritePathGuard (Property 6)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('static: no setItem to decl_rows_v1 / import_logs_v1 in src', () => {
    expect(findForbiddenWrites(listSourceFiles(SRC_DIR))).toEqual([]);
  });

  it('static: detector flags forbidden patterns', () => {
    const tmp = path.join(SRC_DIR, '..', 'tests', '.tmp-guard-sample.js');
    fs.writeFileSync(tmp, "setItem('decl_rows_v1', [])\nsetItem(DECL_KEY, x)\nsetItem(LOG_KEY, y)\n");
    try {
      expect(findForbiddenWrites([tmp])).toHaveLength(3);
    } finally {
      fs.unlinkSync(tmp);
    }
  });

  it('property: migrated write paths never PUT decl_rows_v1 / import_logs_v1', async () => {
    // **Validates: Requirements 7.6**
    vi.spyOn(console, 'debug').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response('{}', { status: 200 }));
    const keyArb = fc.stringMatching(/^[0-9]{3,10}_[0-9A-Za-z]{0,3}$/);
    await fc.assert(
      fc.asyncProperty(
        fc.array(keyArb, { minLength: 1, maxLength: 50 }),
        fc.record({ agency: fc.string(), note: fc.string(), nhanh: fc.string() }),
        async (keys, patch) => {
          await swallow(() => updateDeclRowFields(keys[0], patch, { actor: 't' }));
          await swallow(() => softDeleteDeclRows(keys, { actor: 't' }));
          await swallow(() => hardDeleteDeclRows(keys, { actor: 't' }));
          await swallow(() => restoreDeclRows(keys, { actor: 't' }));
          await swallow(() => markDeclRowsReviewed(keys, { actor: 't' }));
          await swallow(() => unmarkDeclRowsReviewed(keys, { actor: 't' }));
          await swallow(() => upsertHQAgencies([{ mst: keys[0].split('_')[0], name: patch.agency }], { actor: 't' }));
          await swallow(() => setData(keys.map((k) => ({ so_tk: k, ...patch }))));
          pushImportLog({ msg: patch.note, updatedDeclarations: keys });
          expect(forbiddenPuts(fetchSpy)).toHaveLength(0);
        },
      ),
      { numRuns: 200 },
    );
  });
});
