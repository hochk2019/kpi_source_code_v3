import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Chặn tái phát (design §"Chặn tái phát", yêu cầu 2.27): năm khóa dưới không được ghi qua
// shared-sync nữa. Mỗi nhóm (D, A, B, C) khi ship thêm khóa, tên hằng và khối nối dây của mình
// vào ba danh sách "đang áp dụng" bên dưới.
const ALL_GUARDED_KEYS = ['kpi_adjustments_v1', 'kpi_rules_v2', 'mst_rows_v2', 'mst_history_v1', 'ui_layout_config_v1'];
const ALL_GUARDED_IDENTIFIERS = [
  'KPI_ADJUSTMENTS_KEY', 'RULES_KEY', 'MST_KEY', 'MST_HISTORY_KEY', 'UI_LAYOUT_KEY',
  'rulesKey', 'mstKey', 'mstHistoryKey', 'uiLayoutKey',
];
// Khối lệnh trong storeRuntime.js mà design yêu cầu không còn nhận setItem/removeItem.
const ALL_WIRED_BLOCKS = [
  'createKpiAdjustmentStore', 'createRulesPersistenceStore', 'createMSTAssignmentStore', 'configureImportColumnConfigRuntime',
];

// Danh sách đang áp dụng: ban đầu rỗng, mỗi nhóm thêm khi ship.
const GUARDED_KEYS = ['ui_layout_config_v1', 'kpi_adjustments_v1', 'kpi_rules_v2', 'mst_rows_v2', 'mst_history_v1'];
const GUARDED_IDENTIFIERS = ['UI_LAYOUT_KEY', 'uiLayoutKey', 'KPI_ADJUSTMENTS_KEY', 'RULES_KEY', 'rulesKey', 'MST_KEY', 'MST_HISTORY_KEY', 'mstKey', 'mstHistoryKey'];
const WIRED_BLOCKS = ['configureImportColumnConfigRuntime', 'createKpiAdjustmentStore', 'createRulesPersistenceStore', 'createMSTAssignmentStore'];

const SRC_DIR = path.resolve(__dirname, '..', 'src');
const STORE_RUNTIME = path.join(SRC_DIR, 'lib', 'storeRuntime.js');
const SAMPLE_FILE = path.resolve(__dirname, '.tmp-v4-save-paths-guard-sample.js');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function buildSetItemPattern(keys, identifiers) {
  if (!keys.length && !identifiers.length) return null;
  const quoted = keys.flatMap((key) => ["'", '"', '`'].map((q) => `${q}${escapeRegex(key)}${q}`));
  const targets = [...identifiers.map((id) => `${escapeRegex(id)}\\b`), ...quoted];
  return new RegExp(`\\b(setItem|removeItem)\\(\\s*(${targets.join('|')})\\s*[,)]`);
}

function buildUrlPattern(keys) {
  if (!keys.length) return null;
  return new RegExp(`shared-sync/storage/(${keys.map(escapeRegex).join('|')})\\b`);
}

function listSourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listSourceFiles(full, out);
    else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function findHits(files, pattern) {
  if (!pattern) return [];
  const hits = [];
  for (const file of files) {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, i) => {
      if (pattern.test(line)) hits.push(`${path.relative(SRC_DIR, file)}:${i + 1}: ${line.trim()}`);
    });
  }
  return hits;
}

// Đoạn từ `name({` tới `})` khớp ngoặc nhọn; null nếu không thấy hoặc ngoặc không cân.
function extractCallBlock(source, name) {
  const match = new RegExp(`\\b${escapeRegex(name)}\\(\\s*\\{`).exec(source);
  if (!match) return null;
  let depth = 0;
  for (let i = match.index + match[0].length - 1; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        const close = /^\s*\)/.exec(source.slice(i + 1));
        return close ? source.slice(match.index, i + 1 + close[0].length) : null;
      }
    }
  }
  return null;
}

describe('v4SavePathsWriteGuard (Property 4, yêu cầu 2.27)', () => {
  const sourceFiles = listSourceFiles(SRC_DIR);

  it('static: không có setItem/removeItem với khóa đang chặn trong src', () => {
    expect(findHits(sourceFiles, buildSetItemPattern(GUARDED_KEYS, GUARDED_IDENTIFIERS))).toEqual([]);
  });

  it('static: không có URL shared-sync/storage/<khóa đang chặn> trong src', () => {
    expect(findHits(sourceFiles, buildUrlPattern(GUARDED_KEYS))).toEqual([]);
  });

  it('static: khối nối dây trong storeRuntime.js không nhận setItem/removeItem', () => {
    const source = fs.readFileSync(STORE_RUNTIME, 'utf8');
    const violations = WIRED_BLOCKS.flatMap((name) => {
      const block = extractCallBlock(source, name);
      if (block === null) return [`${name}: không tìm thấy khối lệnh`];
      return /\b(setItem|removeItem)\b/.test(block) ? [`${name}: còn setItem/removeItem`] : [];
    });
    expect(violations).toEqual([]);
  });

  // v4-save-paths 9.1: cả năm khóa đã ship; danh sách đang áp dụng phải đủ như design, không được rút bớt.
  it('danh sách chặn đầy đủ năm khóa, tên hằng và khối nối dây của design', () => {
    expect([...GUARDED_KEYS].sort()).toEqual([...ALL_GUARDED_KEYS].sort());
    expect([...GUARDED_IDENTIFIERS].sort()).toEqual([...ALL_GUARDED_IDENTIFIERS].sort());
    expect([...WIRED_BLOCKS].sort()).toEqual([...ALL_WIRED_BLOCKS].sort());
  });

  it('các module của năm khóa không còn gọi setItem', () => {
    const libDir = path.join(SRC_DIR, 'lib');
    const files = [
      ...listSourceFiles(path.join(libDir, 'kpiAdjustments')),
      ...['mstAssignments.js', 'rules.js', 'rulesMutations.js', 'rulesPersistence.js', 'importColumnConfig.js'].map((name) => path.join(libDir, name)),
    ];
    expect(files.length).toBeGreaterThanOrEqual(6);
    expect(findHits(files, /setItem\(/)).toEqual([]);
  });

  it('tự kiểm: bộ dò bắt đủ 7 mẫu cấm', () => {
    const samples = [
      "setItem('kpi_rules_v2', x)",
      'setItem(MST_KEY, x)',
      'removeItem(mstHistoryKey)',
      'setItem("ui_layout_config_v1", x)',
      'setItem(`kpi_adjustments_v1`, x)',
      "fetch('/api/v4/shared-sync/storage/mst_rows_v2')",
      'setItem(RULES_KEY)',
    ];
    fs.writeFileSync(SAMPLE_FILE, `${samples.join('\n')}\nsetItem('team_roster_v1', x)\nsetItem(MST_KEYS, x)\n`);
    try {
      const setItemHits = findHits([SAMPLE_FILE], buildSetItemPattern(ALL_GUARDED_KEYS, ALL_GUARDED_IDENTIFIERS));
      const urlHits = findHits([SAMPLE_FILE], buildUrlPattern(ALL_GUARDED_KEYS));
      expect(setItemHits).toHaveLength(6);
      expect(urlHits).toHaveLength(1);
      expect(setItemHits.length + urlHits.length).toBe(7);
    } finally {
      fs.unlinkSync(SAMPLE_FILE);
    }
    expect(fs.existsSync(SAMPLE_FILE)).toBe(false);
  });

  it('tự kiểm: danh sách rỗng thì không có mẫu', () => {
    expect(buildSetItemPattern([], [])).toBeNull();
    expect(buildUrlPattern([])).toBeNull();
  });

  it('tự kiểm: extractCallBlock khớp ngoặc lồng', () => {
    const source = 'foo();\nconst store = createThing({\n  a: { b: () => { return 1; } },\n  c: 2,\n});\nother({ x: 1 });\n';
    expect(extractCallBlock(source, 'createThing')).toBe('createThing({\n  a: { b: () => { return 1; } },\n  c: 2,\n})');
    expect(extractCallBlock(source, 'missing')).toBeNull();
    expect(extractCallBlock('createThing({ a: 1 ', 'createThing')).toBeNull();
  });

  it('tự kiểm: tìm được mọi khối nối dây của design trong storeRuntime.js', () => {
    const source = fs.readFileSync(STORE_RUNTIME, 'utf8');
    const missing = ALL_WIRED_BLOCKS.filter((name) => extractCallBlock(source, name) === null);
    expect(missing).toEqual([]);
  });
});
