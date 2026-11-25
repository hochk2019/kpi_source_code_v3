// Phần thuần (test được) của scripts/run-tests-safe.mjs: đọc tham số, chia lô,
// chia file thành 3 nhóm server/frontend/rest, quyết định số fork theo RAM,
// phân tích tóm tắt vitest, khóa chống chạy chồng.
import fs from "node:fs";
import path from "node:path";
import { cpuCount, defaultMaxForks } from "./vitestPoolOptions.mjs";

export const MODES = ["frontend", "server", "rest", "all", "build"];
export const DEFAULT_SHARDS = { frontend: 4, server: 2, rest: 2 };
export const DEFAULT_CONFIG = "vite.config.js";
export const FRONTEND_CONFIG = "vitest.frontend.config.mjs";
export const SERVER_TARGET = "tests/server-v4";
export const DEFAULT_MIN_FREE_MB = 3072;
export const LOCK_HELD_EXIT_CODE = 2;
export const MB = 1024 * 1024;

function intOrNull(value, min) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= min ? n : null;
}

/** argv: phần sau `node run-tests-safe.mjs`, ví dụ ["frontend", "--shards", "2", "--", "tests/x"]. */
export function parseSafeArgs(argv) {
  const out = { mode: null, shards: null, forks: null, filters: [], errors: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--") continue;
    const flag = arg.match(/^--(shards|forks)(?:=(.*))?$/);
    if (flag) {
      const raw = flag[2] ?? argv[(i += 1)];
      const n = intOrNull(raw, 1);
      if (n === null) out.errors.push(`--${flag[1]} phải là số nguyên >= 1 (nhận: ${raw ?? "trống"})`);
      else out[flag[1]] = n;
      continue;
    }
    if (arg.startsWith("-")) {
      out.errors.push(`Tham số không hỗ trợ: ${arg} (chỉ có --shards N, --forks N, bộ lọc file)`);
      continue;
    }
    if (!out.mode && MODES.includes(arg)) out.mode = arg;
    else out.filters.push(arg);
  }
  if (!out.mode) out.errors.push(`Thiếu chế độ: ${MODES.join(" | ")}`);
  if (out.mode === "build" && out.filters.length) out.errors.push("Chế độ build không nhận bộ lọc file");
  return out;
}

export function resolveRunPlan(parsed, env = {}, cpus = cpuCount()) {
  const forks = parsed.forks ?? intOrNull(env.VITEST_MAX_FORKS, 1) ?? defaultMaxForks(cpus);
  const minFreeMb = intOrNull(env.TEST_SAFE_MIN_FREE_MB, 0) ?? DEFAULT_MIN_FREE_MB;
  const names = { all: ["server", "frontend", "rest"], build: [] }[parsed.mode] ?? [parsed.mode];
  const groups = names.map((group) => ({ group, shards: parsed.shards ?? DEFAULT_SHARDS[group] }));
  const needsPartition = names.includes("rest");
  return { mode: parsed.mode, forks, minFreeMb, groups, filters: parsed.filters, needsPartition };
}

/**
 * Tham số cho `node node_modules/vitest/vitest.mjs ...` của một lô.
 * server/frontend chia lô bằng `--shard`; rest chạy đúng danh sách `files` bằng config mặc định
 * (môi trường theo environmentMatchGlobs như `pnpm test:all`), `exclude` chặn file lọt qua luật chuỗi con.
 */
export function buildVitestArgs({ group, index, count, filters = [], files = [], exclude = [] }) {
  const tail = [`--shard=${index}/${count}`, "--passWithNoTests"];
  if (group === "frontend") return ["run", "--config", FRONTEND_CONFIG, ...filters, ...tail];
  if (group === "server") {
    const targets = filters.length ? filters : [SERVER_TARGET];
    return ["run", ...targets, "--environment", "node", ...tail];
  }
  if (group === "rest") {
    if (!files.length) throw new Error("Lô rest cần danh sách file");
    return ["run", "--config", DEFAULT_CONFIG, ...files, ...exclude.flatMap((f) => ["--exclude", f])];
  }
  throw new Error(`Nhóm test không hỗ trợ: ${group}`);
}

/** Tham số `vitest list` chỉ in danh sách file (JSON ghi ra `jsonPath`). */
export function buildListArgs({ config, jsonPath }) {
  return ["list", "--filesOnly", "--config", config, `--json=${jsonPath}`];
}

const toPosix = (value) => String(value ?? "").replaceAll("\\", "/");

/** JSON của `vitest list --filesOnly --json` → đường dẫn tương đối kiểu posix, không trùng, đã sắp xếp. */
export function normalizeListedFiles(entries, root) {
  const base = `${toPosix(root).replace(/\/+$/, "")}/`.toLowerCase();
  const files = (Array.isArray(entries) ? entries : [])
    .map((entry) => toPosix(typeof entry === "string" ? entry : entry?.file))
    .filter(Boolean)
    .map((file) => (file.toLowerCase().startsWith(base) ? file.slice(base.length) : file));
  return [...new Set(files)].sort();
}

/** Luật lọc file của vitest 2.1 CLI: file khớp nếu chứa bộ lọc (chuỗi con, không phân biệt hoa thường). */
export function matchesVitestFilters(file, filters) {
  const target = toPosix(file).toLowerCase();
  return filters.some((filter) => target.includes(toPosix(filter).replace(/^\.\//, "").toLowerCase()));
}

/**
 * Chia file của config mặc định thành 3 nhóm không trùng:
 * server = file khớp `tests/server-v4`, frontend = danh sách của vitest.frontend.config.mjs, rest = phần còn lại.
 * ok = false khi server và frontend trùng file hoặc frontend có file config mặc định không thấy.
 */
export function partitionTestFiles({ all, frontend }) {
  const allSet = new Set(all);
  const frontendSet = new Set(frontend);
  const server = all.filter((file) => matchesVitestFilters(file, [SERVER_TARGET]));
  const serverSet = new Set(server);
  const rest = all.filter((file) => !serverSet.has(file) && !frontendSet.has(file));
  const overlap = server.filter((file) => frontendSet.has(file));
  const unknown = frontend.filter((file) => !allSet.has(file));
  const counted = server.length + frontend.length + rest.length;
  const ok = overlap.length === 0 && unknown.length === 0 && counted === all.length;
  return { total: all.length, all, server, frontend, rest, overlap, unknown, ok };
}

/** Chia đều thành tối đa `count` đoạn liên tiếp, không đoạn rỗng. */
export function chunkFiles(files, count) {
  const n = Math.max(0, Math.min(count, files.length));
  return Array.from({ length: n }, (_, i) =>
    files.slice(Math.floor((i * files.length) / n), Math.floor(((i + 1) * files.length) / n)),
  );
}

/**
 * Các lô của một nhóm: [{ index, count, args, files? }].
 * rest: lấy partition.rest (lọc theo bộ lọc nếu có), chia đoạn, mỗi lô --exclude các file khác
 * của config mặc định mà tên chứa tên file của lô (vd. `a.test.js` khớp cả `a.test.jsx`).
 */
export function planGroupShards({ group, shards }, { filters = [], partition = null } = {}) {
  if (group !== "rest") {
    return Array.from({ length: shards }, (_, i) => ({
      index: i + 1,
      count: shards,
      args: buildVitestArgs({ group, index: i + 1, count: shards, filters }),
    }));
  }
  if (!partition) throw new Error("Nhóm rest cần kết quả partitionTestFiles");
  const files = filters.length ? partition.rest.filter((f) => matchesVitestFilters(f, filters)) : partition.rest;
  const chunks = chunkFiles(files, shards);
  return chunks.map((chunk, i) => {
    const own = new Set(chunk);
    const exclude = partition.all.filter((f) => !own.has(f) && matchesVitestFilters(f, chunk));
    return { index: i + 1, count: chunks.length, files: chunk, args: buildVitestArgs({ group, files: chunk, exclude }) };
  });
}

export function formatPartitionLine(partition) {
  const { total, server, frontend, rest, ok } = partition;
  return (
    `Phân nhóm (vitest list --filesOnly): config mặc định ${total} file = server ${server.length} + ` +
    `frontend ${frontend.length} + rest ${rest.length}${ok ? "" : " | LỆCH"}`
  );
}

/** RAM thấp hơn ngưỡng (sau khi đã chờ) thì chỉ chạy 1 fork. */
export function decideForks({ freeMb, minFreeMb, forks }) {
  const lowMemory = freeMb < minFreeMb;
  return { forks: lowMemory ? 1 : forks, lowMemory };
}

export function appendNodeOption(existing, option) {
  const current = String(existing ?? "").trim();
  return current ? `${current} ${option}` : option;
}

const ANSI_PATTERN = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*[A-Za-z]`, "g");

function parseCountLine(text, label) {
  // Lấy lần xuất hiện cuối (khối tóm tắt nằm cuối log, console của test nằm trước).
  const line = [...text.matchAll(new RegExp(`^\\s*${label}\\s+(.+)$`, "gm"))].at(-1);
  if (!line) return null;
  const counts = { passed: 0, failed: 0, skipped: 0, todo: 0, total: 0 };
  for (const m of line[1].matchAll(/(\d+)\s+(passed|failed|skipped|todo)/g)) counts[m[2]] = Number(m[1]);
  const total = line[1].match(/\((\d+)\)/);
  counts.total = total ? Number(total[1]) : counts.passed + counts.failed + counts.skipped + counts.todo;
  return counts;
}

/** Đọc khối tóm tắt cuối log vitest (reporter mặc định). */
export function parseVitestSummary(rawText) {
  const text = String(rawText ?? "").replace(ANSI_PATTERN, "");
  const files = parseCountLine(text, "Test Files");
  const tests = parseCountLine(text, "Tests");
  const errorsMatch = text.match(/^\s*Errors\s+(\d+)\s+errors?/m);
  const duration = text.match(/^\s*Duration\s+(\S+)/m);
  const failLines = text.matchAll(/^\s*FAIL\s+(\S+\.(?:test|spec)\.[cm]?[jt]sx?)\b/gm);
  const failedFiles = [...new Set([...failLines].map((m) => m[1]))];
  return {
    found: Boolean(files),
    noTests: /No test files found/.test(text),
    files: files ?? { passed: 0, failed: 0, skipped: 0, todo: 0, total: 0 },
    tests: tests ?? { passed: 0, failed: 0, skipped: 0, todo: 0, total: 0 },
    errors: errorsMatch ? Number(errorsMatch[1]) : 0,
    duration: duration ? duration[1] : null,
    failedFiles,
  };
}

export function isShardPassed(result) {
  const s = result.summary;
  return result.exitCode === 0 && s.files.failed === 0 && s.tests.failed === 0 && s.errors === 0;
}

export function formatGb(bytes) {
  return `${(bytes / 1024 / MB).toFixed(1)} GB`;
}

export function formatShardLine(result) {
  const { summary: s } = result;
  const status = isShardPassed(result) ? "PASS" : "FAIL";
  const exit = result.exitCode === 0 ? "" : ` | exit ${result.exitCode}`;
  const errors = s.errors ? ` | ${s.errors} lỗi ngoài test` : "";
  return [
    `[${result.label}] ${status}`,
    `file ${s.files.passed} pass, ${s.files.failed} fail, ${s.files.skipped} skip`,
    `test ${s.tests.passed} pass, ${s.tests.failed} fail, ${s.tests.skipped} skip`,
    `${(result.ms / 1000).toFixed(1)} s`,
    `forks ${result.forks}`,
    `RAM trống thấp nhất ${formatGb(result.minFree)}${exit}${errors}`,
    result.logPath,
  ].join(" | ");
}

export function aggregateResults(results) {
  const total = {
    shards: results.length,
    files: { passed: 0, failed: 0, skipped: 0, total: 0 },
    tests: { passed: 0, failed: 0, skipped: 0, total: 0 },
    ms: 0,
    minFree: Infinity,
    failedFiles: [],
    failedLogs: [],
  };
  for (const r of results) {
    for (const key of ["files", "tests"]) {
      for (const k of ["passed", "failed", "skipped", "total"]) total[key][k] += r.summary[key][k];
    }
    total.ms += r.ms;
    total.minFree = Math.min(total.minFree, r.minFree);
    total.failedFiles.push(...r.summary.failedFiles);
    if (!isShardPassed(r)) total.failedLogs.push(r.logPath);
  }
  total.failedFiles = [...new Set(total.failedFiles)];
  total.passed = total.failedLogs.length === 0;
  return total;
}

export function runTimestamp(date = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
}

export function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

export function readLock(lockPath) {
  try {
    const data = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

/**
 * Tạo khóa nguyên tử (flag "wx"). Khóa của PID còn sống → { ok: false, holder }.
 * Khóa của PID đã chết hoặc hỏng → xóa rồi tạo lại, trả staleHolder.
 */
export function acquireLock(lockPath, { pid = process.pid, label = "", now = new Date(), alive = isPidAlive } = {}) {
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  const body = `${JSON.stringify({ pid, label, startedAt: now.toISOString() })}\n`;
  let staleHolder = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      fs.writeFileSync(lockPath, body, { flag: "wx" });
      return { ok: true, staleHolder };
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    const holder = readLock(lockPath);
    if (holder && holder.pid !== pid && alive(holder.pid)) return { ok: false, holder };
    staleHolder = holder ?? { pid: null };
    fs.rmSync(lockPath, { force: true });
  }
  return { ok: false, holder: readLock(lockPath) ?? { pid: null } };
}

/** Chỉ xóa khóa nếu đúng PID đang giữ. */
export function releaseLock(lockPath, pid = process.pid) {
  const holder = readLock(lockPath);
  if (!holder || holder.pid !== pid) return false;
  fs.rmSync(lockPath, { force: true });
  return true;
}

export function lockHeldMessage(holder, lockPath) {
  const since = holder?.startedAt ? `, bắt đầu ${holder.startedAt}` : "";
  const what = holder?.label ? `, ${holder.label}` : "";
  return (
    `Đang có lượt test nặng khác chạy (PID ${holder?.pid ?? "?"}${since}${what}). ` +
    `Chờ lượt đó xong; nếu PID đó không phải lượt test thì xóa ${lockPath}.`
  );
}
