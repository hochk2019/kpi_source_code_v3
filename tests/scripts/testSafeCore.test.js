import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  LOCK_HELD_EXIT_CODE,
  acquireLock,
  aggregateResults,
  appendNodeOption,
  buildListArgs,
  buildVitestArgs,
  chunkFiles,
  decideForks,
  formatPartitionLine,
  formatShardLine,
  isPidAlive,
  lockHeldMessage,
  matchesVitestFilters,
  normalizeListedFiles,
  parseSafeArgs,
  parseVitestSummary,
  partitionTestFiles,
  planGroupShards,
  readLock,
  releaseLock,
  resolveRunPlan,
} from "../../scripts/lib/testSafeCore.mjs";

const ESC = String.fromCharCode(27);
const PASS_LOG = [
  " RUN  v2.1.9 E:/GPT/kpi_source_code_v4",
  "",
  " ✓ tests/a.test.js (3 tests) 12ms",
  " ✓ tests/b.test.jsx (2 tests | 1 skipped) 40ms",
  "",
  " Test Files  2 passed (2)",
  "      Tests  4 passed | 1 skipped (5)",
  "   Start at  10:00:00",
  "   Duration  2.31s (transform 100ms, setup 0ms, collect 200ms, tests 52ms)",
].join("\n");
const FAIL_LOG = [
  ` ${ESC}[31m❯${ESC}[39m tests/c.test.jsx (2 tests | 1 failed) 30ms`,
  "console.log: FAIL not a test path",
  ` ${ESC}[41m${ESC}[1m FAIL ${ESC}[22m${ESC}[49m tests/c.test.jsx > suite > breaks`,
  " FAIL  tests/c.test.jsx > suite > breaks again",
  " FAIL  tests/server-v4/d.test.ts [ tests/server-v4/d.test.ts ]",
  "",
  ` ${ESC}[2m Test Files ${ESC}[22m ${ESC}[1m${ESC}[31m2 failed${ESC}[39m${ESC}[22m | 10 passed | 1 skipped (13)`,
  "      Tests  1 failed | 50 passed | 3 skipped | 1 todo (55)",
  "     Errors  1 error",
  "   Duration  9.10s",
].join("\n");

describe("parseSafeArgs", () => {
  it("đọc chế độ, --shards/--forks (hai dạng), bỏ `--`, giữ bộ lọc", () => {
    expect(parseSafeArgs(["frontend", "--shards=3", "--forks", "2", "--", "tests/importWorkspace"])).toEqual({
      mode: "frontend",
      shards: 3,
      forks: 2,
      filters: ["tests/importWorkspace"],
      errors: [],
    });
    expect(parseSafeArgs(["frontend", "server"]).filters).toEqual(["server"]);
  });

  it("báo lỗi tham số sai", () => {
    expect(parseSafeArgs([]).errors[0]).toContain("Thiếu chế độ");
    expect(parseSafeArgs(["server", "--shards", "0"]).errors[0]).toContain("--shards");
    expect(parseSafeArgs(["server", "--shards"]).errors[0]).toContain("trống");
    expect(parseSafeArgs(["frontend", "-t", "x"]).errors[0]).toContain("không hỗ trợ: -t");
    expect(parseSafeArgs(["build", "tests/x"]).errors[0]).toContain("build không nhận bộ lọc");
  });
});

describe("resolveRunPlan", () => {
  it("mặc định frontend 4 lô, server 2 lô, rest 2 lô, all = server → frontend → rest, forks theo CPU", () => {
    expect(resolveRunPlan(parseSafeArgs(["frontend"]), {}, 8)).toMatchObject({
      forks: 4,
      minFreeMb: 3072,
      groups: [{ group: "frontend", shards: 4 }],
      needsPartition: false,
    });
    expect(resolveRunPlan(parseSafeArgs(["all"]), {}, 8)).toMatchObject({
      groups: [
        { group: "server", shards: 2 },
        { group: "frontend", shards: 4 },
        { group: "rest", shards: 2 },
      ],
      needsPartition: true,
    });
    expect(resolveRunPlan(parseSafeArgs(["rest"]), {}, 8)).toMatchObject({
      groups: [{ group: "rest", shards: 2 }],
      needsPartition: true,
    });
    expect(resolveRunPlan(parseSafeArgs(["build"]), {}, 8).groups).toEqual([]);
  });

  it("env và cờ ghi đè (cờ thắng env)", () => {
    const env = { VITEST_MAX_FORKS: "2", TEST_SAFE_MIN_FREE_MB: "1024" };
    expect(resolveRunPlan(parseSafeArgs(["server", "--shards", "1"]), env, 8)).toMatchObject({
      forks: 2,
      minFreeMb: 1024,
      groups: [{ group: "server", shards: 1 }],
    });
    expect(resolveRunPlan(parseSafeArgs(["server", "--forks=3"]), env, 8).forks).toBe(3);
  });
});

describe("buildVitestArgs", () => {
  it("frontend dùng vitest.frontend.config.mjs + shard + bộ lọc", () => {
    expect(buildVitestArgs({ group: "frontend", index: 2, count: 4, filters: ["tests/x"] })).toEqual([
      "run", "--config", "vitest.frontend.config.mjs", "tests/x", "--shard=2/4", "--passWithNoTests",
    ]);
  });

  it("server mặc định tests/server-v4 môi trường node; bộ lọc thay thư mục mặc định", () => {
    expect(buildVitestArgs({ group: "server", index: 1, count: 2 })).toEqual([
      "run", "tests/server-v4", "--environment", "node", "--shard=1/2", "--passWithNoTests",
    ]);
    expect(buildVitestArgs({ group: "server", index: 1, count: 1, filters: ["tests/server-v4/a"] })[1]).toBe(
      "tests/server-v4/a",
    );
    expect(() => buildVitestArgs({ group: "x", index: 1, count: 1 })).toThrow("không hỗ trợ");
  });

  it("rest chạy đúng danh sách file bằng vite.config.js, kèm --exclude, không --shard/--passWithNoTests", () => {
    expect(buildVitestArgs({ group: "rest", files: ["tests/a.test.ts"], exclude: ["tests/a.test.tsx"] })).toEqual([
      "run", "--config", "vite.config.js", "tests/a.test.ts", "--exclude", "tests/a.test.tsx",
    ]);
    expect(() => buildVitestArgs({ group: "rest", files: [] })).toThrow("cần danh sách file");
  });

  it("vitest list chỉ in file ra JSON", () => {
    expect(buildListArgs({ config: "vite.config.js", jsonPath: "out/list.json" })).toEqual([
      "list", "--filesOnly", "--config", "vite.config.js", "--json=out/list.json",
    ]);
  });
});

describe("chia nhóm server/frontend/rest", () => {
  const ALL = [
    "tests/server-v4/a.test.js",
    "tests/server-v4/b.test.ts",
    "tests/ui.test.jsx",
    "tests/ui.test.js",
    "tests/props.test.ts",
    "tests/scripts/x.test.js",
    "tests/server.seed.test.js",
    "tests/check.test.mjs",
  ];
  const FRONTEND = ["tests/ui.test.jsx", "tests/ui.test.js"];

  it("normalizeListedFiles: bỏ gốc repo (không phân biệt hoa thường), posix, bỏ trùng, sắp xếp", () => {
    const entries = [
      { file: "E:/GPT/repo/tests/b.test.js" },
      { file: "e:\\GPT\\repo\\tests\\a.test.ts" },
      { file: "E:/GPT/repo/tests/b.test.js" },
      "E:/GPT/repo/tests/c.test.jsx",
      {},
    ];
    expect(normalizeListedFiles(entries, "E:\\GPT\\repo")).toEqual([
      "tests/a.test.ts",
      "tests/b.test.js",
      "tests/c.test.jsx",
    ]);
    expect(normalizeListedFiles(null, "E:/x")).toEqual([]);
  });

  it("matchesVitestFilters theo luật chuỗi con của vitest", () => {
    expect(matchesVitestFilters("tests/a.test.jsx", ["tests/a.test.js"])).toBe(true);
    expect(matchesVitestFilters("tests/Server-V4/a.test.js", ["./tests/server-v4"])).toBe(true);
    expect(matchesVitestFilters("tests\\b.test.js", ["tests/b"])).toBe(true);
    expect(matchesVitestFilters("tests/b.test.js", ["tests/a"])).toBe(false);
  });

  it("3 nhóm không trùng, tổng bằng số file của config mặc định", () => {
    const p = partitionTestFiles({ all: ALL, frontend: FRONTEND });
    expect(p.ok).toBe(true);
    expect(p.server).toEqual(["tests/server-v4/a.test.js", "tests/server-v4/b.test.ts"]);
    expect(p.rest).toEqual(["tests/props.test.ts", "tests/scripts/x.test.js", "tests/server.seed.test.js", "tests/check.test.mjs"]);
    expect(p.server.length + p.frontend.length + p.rest.length).toBe(ALL.length);
    expect(new Set([...p.server, ...p.frontend, ...p.rest]).size).toBe(ALL.length);
    expect(formatPartitionLine(p)).toBe(
      "Phân nhóm (vitest list --filesOnly): config mặc định 8 file = server 2 + frontend 2 + rest 4",
    );
  });

  it("lệch khi frontend trùng server hoặc có file config mặc định không thấy", () => {
    const overlap = partitionTestFiles({ all: ALL, frontend: [...FRONTEND, "tests/server-v4/a.test.js"] });
    expect(overlap).toMatchObject({ ok: false, overlap: ["tests/server-v4/a.test.js"] });
    const unknown = partitionTestFiles({ all: ALL, frontend: [...FRONTEND, "tests/ghost.test.js"] });
    expect(unknown).toMatchObject({ ok: false, unknown: ["tests/ghost.test.js"] });
    expect(formatPartitionLine(unknown)).toContain("| LỆCH");
  });

  it("chunkFiles chia đều đoạn liên tiếp, không đoạn rỗng", () => {
    expect(chunkFiles(["a", "b", "c", "d", "e"], 2)).toEqual([["a", "b"], ["c", "d", "e"]]);
    expect(chunkFiles(["a"], 3)).toEqual([["a"]]);
    expect(chunkFiles([], 2)).toEqual([]);
  });

  it("planGroupShards rest: mỗi file đúng một lô, --exclude file khác lọt qua chuỗi con", () => {
    const all = ["tests/a.test.ts", "tests/a.test.tsx", "tests/b.test.js", "tests/c.test.mjs"];
    const partition = partitionTestFiles({ all, frontend: ["tests/a.test.tsx"] });
    const shards = planGroupShards({ group: "rest", shards: 2 }, { partition });
    expect(shards.map((s) => s.files)).toEqual([["tests/a.test.ts"], ["tests/b.test.js", "tests/c.test.mjs"]]);
    expect(shards[0]).toMatchObject({ index: 1, count: 2 });
    expect(shards[0].args).toEqual(["run", "--config", "vite.config.js", "tests/a.test.ts", "--exclude", "tests/a.test.tsx"]);
    expect(shards[1].args).not.toContain("--exclude");
    expect(shards.flatMap((s) => s.files).sort()).toEqual(partition.rest);

    const filtered = planGroupShards({ group: "rest", shards: 2 }, { partition, filters: ["tests/b"] });
    expect(filtered.map((s) => s.files)).toEqual([["tests/b.test.js"]]);
    expect(planGroupShards({ group: "rest", shards: 2 }, { partition, filters: ["nope"] })).toEqual([]);
    expect(() => planGroupShards({ group: "rest", shards: 2 })).toThrow("partitionTestFiles");
  });

  it("planGroupShards server/frontend dùng --shard", () => {
    const shards = planGroupShards({ group: "server", shards: 2 });
    expect(shards.map((s) => [s.index, s.count, s.args.at(-2)])).toEqual([
      [1, 2, "--shard=1/2"],
      [2, 2, "--shard=2/2"],
    ]);
  });
});

describe("decideForks / appendNodeOption", () => {
  it("RAM dưới ngưỡng thì 1 fork", () => {
    expect(decideForks({ freeMb: 2000, minFreeMb: 3072, forks: 4 })).toEqual({ forks: 1, lowMemory: true });
    expect(decideForks({ freeMb: 8000, minFreeMb: 3072, forks: 4 })).toEqual({ forks: 4, lowMemory: false });
  });

  it("nối NODE_OPTIONS", () => {
    expect(appendNodeOption(undefined, "--max-old-space-size=4096")).toBe("--max-old-space-size=4096");
    expect(appendNodeOption(" --trace-warnings ", "--x")).toBe("--trace-warnings --x");
  });
});

describe("parseVitestSummary", () => {
  it("đọc tóm tắt lô pass", () => {
    expect(parseVitestSummary(PASS_LOG)).toEqual({
      found: true,
      noTests: false,
      files: { passed: 2, failed: 0, skipped: 0, todo: 0, total: 2 },
      tests: { passed: 4, failed: 0, skipped: 1, todo: 0, total: 5 },
      errors: 0,
      duration: "2.31s",
      failedFiles: [],
    });
  });

  it("đọc lô fail có mã màu, lấy file fail duy nhất, bỏ dòng FAIL không phải file test", () => {
    const s = parseVitestSummary(FAIL_LOG);
    expect(s.files).toEqual({ passed: 10, failed: 2, skipped: 1, todo: 0, total: 13 });
    expect(s.tests).toEqual({ passed: 50, failed: 1, skipped: 3, todo: 1, total: 55 });
    expect(s.errors).toBe(1);
    expect(s.failedFiles).toEqual(["tests/c.test.jsx", "tests/server-v4/d.test.ts"]);
  });

  it("log không có tóm tắt (lô rỗng / crash)", () => {
    const s = parseVitestSummary("No test files found, exiting with code 0");
    expect(s).toMatchObject({ found: false, noTests: true, failedFiles: [] });
    expect(s.files.total).toBe(0);
  });
});

describe("formatShardLine / aggregateResults", () => {
  const GB = 1024 ** 3;
  const pass = { label: "frontend 1/2", exitCode: 0, ms: 1500, forks: 4, minFree: 6 * GB, logPath: "a.log", summary: parseVitestSummary(PASS_LOG) };
  const fail = { label: "frontend 2/2", exitCode: 1, ms: 2500, forks: 1, minFree: 3.5 * GB, logPath: "b.log", summary: parseVitestSummary(FAIL_LOG) };

  it("một dòng tóm tắt mỗi lô", () => {
    expect(formatShardLine(pass)).toBe(
      "[frontend 1/2] PASS | file 2 pass, 0 fail, 0 skip | test 4 pass, 0 fail, 1 skip | 1.5 s | forks 4 | RAM trống thấp nhất 6.0 GB | a.log",
    );
    expect(formatShardLine(fail)).toContain("[frontend 2/2] FAIL");
    expect(formatShardLine(fail)).toContain("exit 1 | 1 lỗi ngoài test");
  });

  it("lô exit != 0 dù không có test fail vẫn tính là fail", () => {
    const crashed = { ...pass, exitCode: 1, logPath: "c.log" };
    expect(aggregateResults([pass, crashed])).toMatchObject({ passed: false, failedLogs: ["c.log"], failedFiles: [] });
  });

  it("cộng tổng, RAM thấp nhất, danh sách file fail", () => {
    const total = aggregateResults([pass, fail]);
    expect(total).toMatchObject({
      shards: 2,
      files: { passed: 12, failed: 2, skipped: 1, total: 15 },
      tests: { passed: 54, failed: 1, skipped: 4, total: 60 },
      ms: 4000,
      minFree: 3.5 * GB,
      failedFiles: ["tests/c.test.jsx", "tests/server-v4/d.test.ts"],
      failedLogs: ["b.log"],
      passed: false,
    });
  });
});

describe("khóa .tmp/heavy-run.lock", () => {
  let dir;
  let lockPath;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "test-safe-lock-"));
    lockPath = join(dir, "nested", "heavy-run.lock");
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const deadPid = () => spawnSync(process.execPath, ["-e", ""]).pid;

  it("tạo khóa ghi PID + thời gian; khóa của PID còn sống chặn lượt khác", () => {
    const now = new Date("2026-11-21T10:00:00.000Z");
    expect(acquireLock(lockPath, { pid: process.pid, label: "frontend", now })).toEqual({ ok: true, staleHolder: null });
    expect(readLock(lockPath)).toEqual({ pid: process.pid, label: "frontend", startedAt: now.toISOString() });
    const second = acquireLock(lockPath, { pid: 999999 });
    expect(second.ok).toBe(false);
    expect(second.holder.pid).toBe(process.pid);
    expect(lockHeldMessage(second.holder, ".tmp/heavy-run.lock")).toContain(
      `Đang có lượt test nặng khác chạy (PID ${process.pid}`,
    );
  });

  it("khóa của PID đã chết hoặc file hỏng thì tự xóa rồi lấy khóa", () => {
    const pid = deadPid();
    expect(isPidAlive(pid)).toBe(false);
    acquireLock(lockPath, { pid });
    const taken = acquireLock(lockPath, { pid: process.pid });
    expect(taken).toEqual({ ok: true, staleHolder: expect.objectContaining({ pid }) });
    expect(readLock(lockPath).pid).toBe(process.pid);

    writeFileSync(lockPath, "not json");
    expect(acquireLock(lockPath, { pid: process.pid + 1, alive: () => true })).toMatchObject({ ok: true });
  });

  it("chỉ xóa khóa khi đúng PID giữ khóa", () => {
    acquireLock(lockPath, { pid: process.pid });
    expect(releaseLock(lockPath, process.pid + 1)).toBe(false);
    expect(existsSync(lockPath)).toBe(true);
    expect(releaseLock(lockPath, process.pid)).toBe(true);
    expect(existsSync(lockPath)).toBe(false);
    expect(releaseLock(lockPath, process.pid)).toBe(false);
  });

  it("script thoát mã 2 ngay khi khóa đang bị PID sống giữ", () => {
    const held = join(dir, "held.lock");
    writeFileSync(held, JSON.stringify({ pid: process.pid, label: "frontend", startedAt: "x" }));
    const script = resolve(__dirname, "../../scripts/run-tests-safe.mjs");
    const run = spawnSync(process.execPath, [script, "frontend"], {
      env: { ...process.env, TEST_SAFE_LOCK_PATH: held },
      encoding: "utf8",
      timeout: 15000,
    });
    expect(run.status).toBe(LOCK_HELD_EXIT_CODE);
    expect(run.stderr).toContain(`Đang có lượt test nặng khác chạy (PID ${process.pid}`);
    expect(readFileSync(held, "utf8")).toContain(`"pid":${process.pid}`);
  });
});
