#!/usr/bin/env node
// Chạy test/build nặng ít tốn bộ nhớ: vitest chia lô tuần tự (--shard), giới hạn fork,
// kiểm RAM trống trước mỗi lô, khóa .tmp/heavy-run.lock chống chạy chồng, log ra file.
// Nhóm rest = file của config mặc định không thuộc server/frontend (tính bằng `vitest list --filesOnly`).
// Dùng: node scripts/run-tests-safe.mjs <frontend|server|rest|all|build> [--shards N] [--forks N] [-- bộ lọc...]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as core from "./lib/testSafeCore.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCK_PATH = process.env.TEST_SAFE_LOCK_PATH
  ? path.resolve(process.env.TEST_SAFE_LOCK_PATH)
  : path.join(ROOT, ".tmp", "heavy-run.lock");
const VITEST_BIN = path.join(ROOT, "node_modules", "vitest", "vitest.mjs");
const VITE_BIN = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
const SAMPLE_MS = 5000;
const WAIT_MEMORY_MS = 60000;
const BUILD_HEAP_OPTION = "--max-old-space-size=4096";

const memory = { min: os.freemem(), stepMin: os.freemem() };
let currentChild = null;
let lockHeld = false;

const rel = (p) => path.relative(ROOT, p).replaceAll("\\", "/");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sampleMemory() {
  const free = os.freemem();
  memory.min = Math.min(memory.min, free);
  memory.stepMin = Math.min(memory.stepMin, free);
  return free;
}

function releaseLock() {
  if (!lockHeld) return;
  lockHeld = false;
  core.releaseLock(LOCK_PATH, process.pid);
}

function killChildTree() {
  const child = currentChild;
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill("SIGTERM");
}

function onSignal(signal) {
  console.log(`\nNhận ${signal}: dừng tiến trình con và xóa khóa.`);
  killChildTree();
  releaseLock();
  process.exit(130);
}

function runLogged(command, args, { env, logPath, shell = false }) {
  return new Promise((resolve) => {
    const out = fs.createWriteStream(logPath);
    out.write(`$ ${command} ${args.join(" ")}\n\n`);
    const started = Date.now();
    const options = { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true, shell };
    const child = spawn(command, args, options);
    currentChild = child;
    child.stdout.pipe(out, { end: false });
    child.stderr.pipe(out, { end: false });
    let settled = false;
    const finish = (exitCode, note) => {
      if (settled) return;
      settled = true;
      currentChild = null;
      if (note) out.write(`\n${note}\n`);
      out.end(() => resolve({ exitCode, ms: Date.now() - started }));
    };
    child.on("error", (error) => finish(1, `Không chạy được lệnh: ${error.message}`));
    child.on("close", (code, signal) => finish(code ?? 1, signal ? `Bị dừng bởi ${signal}` : ""));
  });
}

/** Dưới ngưỡng: chờ tối đa 60 giây; vẫn thấp thì trả lowMemory để chạy 1 fork. */
async function waitForMemory(label, minFreeMb) {
  let free = sampleMemory();
  if (free / core.MB >= minFreeMb) return free;
  console.log(`[${label}] Cảnh báo: RAM trống ${core.formatGb(free)} < ngưỡng ${minFreeMb} MB, chờ tối đa 60 giây...`);
  const until = Date.now() + WAIT_MEMORY_MS;
  while (Date.now() < until && free / core.MB < minFreeMb) {
    await sleep(SAMPLE_MS);
    free = sampleMemory();
  }
  if (free / core.MB < minFreeMb) {
    console.log(`[${label}] Cảnh báo: RAM vẫn thấp (${core.formatGb(free)}), chạy tiếp với 1 tiến trình con.`);
  }
  return free;
}

async function listConfigFiles(name, config, runDir) {
  const jsonPath = path.join(runDir, `list-${name}.json`);
  const logPath = path.join(runDir, `list-${name}.log`);
  const run = await runLogged(process.execPath, [VITEST_BIN, ...core.buildListArgs({ config, jsonPath })], {
    env: process.env,
    logPath,
  });
  if (run.exitCode !== 0 || !fs.existsSync(jsonPath)) throw new Error(`vitest list (${config}) lỗi, xem ${rel(logPath)}`);
  return core.normalizeListedFiles(JSON.parse(fs.readFileSync(jsonPath, "utf8")), ROOT);
}

/** Danh sách file của config mặc định và frontend → 3 nhóm; in một dòng, lệch thì in file lệch. */
async function resolvePartition(runDir) {
  const all = await listConfigFiles("default", core.DEFAULT_CONFIG, runDir);
  const frontend = await listConfigFiles("frontend", core.FRONTEND_CONFIG, runDir);
  const partition = core.partitionTestFiles({ all, frontend });
  console.log(core.formatPartitionLine(partition));
  if (partition.overlap.length) console.log(`Trùng server/frontend:\n${partition.overlap.map((f) => `  - ${f}`).join("\n")}`);
  if (partition.unknown.length) {
    console.log(`File frontend không có trong config mặc định:\n${partition.unknown.map((f) => `  - ${f}`).join("\n")}`);
  }
  return partition;
}

async function runVitestGroup(group, plan, runDir, partition) {
  const results = [];
  const shards = core.planGroupShards(group, { filters: plan.filters, partition });
  if (!shards.length) console.log(`[${group.group}] không có file nào khớp bộ lọc, bỏ qua.`);
  for (const { index, count, args: vitestArgs } of shards) {
    const label = `${group.group} ${index}/${count}`;
    const free = await waitForMemory(label, plan.minFreeMb);
    const { forks } = core.decideForks({ freeMb: free / core.MB, minFreeMb: plan.minFreeMb, forks: plan.forks });
    const logPath = path.join(runDir, `${group.group}-shard-${index}.log`);
    memory.stepMin = os.freemem();
    const run = await runLogged(process.execPath, [VITEST_BIN, ...vitestArgs], {
      env: { ...process.env, VITEST_MAX_FORKS: String(forks) },
      logPath,
    });
    sampleMemory();
    const summary = core.parseVitestSummary(fs.readFileSync(logPath, "utf8"));
    const result = { label, group: group.group, index, count, forks, ...run, minFree: memory.stepMin, summary, logPath: rel(logPath) };
    console.log(core.formatShardLine(result));
    results.push(result);
  }
  return results;
}

function printGroupTotal(name, results) {
  const t = core.aggregateResults(results);
  console.log(
    `=== Tổng ${name}: ${t.passed ? "PASS" : "FAIL"} | ${t.shards} lô | ` +
      `file ${t.files.passed} pass, ${t.files.failed} fail, ${t.files.skipped} skip (${t.files.total}) | ` +
      `test ${t.tests.passed} pass, ${t.tests.failed} fail, ${t.tests.skipped} skip (${t.tests.total}) | ` +
      `${(t.ms / 1000).toFixed(1)} s | RAM trống thấp nhất ${core.formatGb(t.minFree)}`,
  );
  return t;
}

function pnpmCommand(args) {
  const execPath = process.env.npm_execpath;
  if (execPath && /\.(c|m)?js$/.test(execPath)) return [process.execPath, [execPath, ...args], false];
  // Node >= 20 không spawn được .cmd khi thiếu shell; args là hằng số nên shell an toàn.
  return ["pnpm", args, process.platform === "win32"];
}

async function runBuild(plan, runDir) {
  const heapEnv = { ...process.env, NODE_OPTIONS: core.appendNodeOption(process.env.NODE_OPTIONS, BUILD_HEAP_OPTION) };
  const passed = [];
  const steps = [
    { name: "build:server-v4", cmd: pnpmCommand(["run", "build:server-v4"]), env: process.env, runIf: () => true },
    { name: "vite build", cmd: [process.execPath, [VITE_BIN, "build"]], env: heapEnv, runIf: () => passed[0] },
    // vite build xóa dist/ (gồm dist/server-v4) nên build server-v4 lại, kể cả khi vite build lỗi.
    { name: "build:server-v4 (lại)", cmd: pnpmCommand(["run", "build:server-v4"]), env: process.env, runIf: () => passed[0] },
  ];
  for (const [i, step] of steps.entries()) {
    if (!step.runIf()) break;
    const label = `build ${i + 1}/${steps.length} ${step.name}`;
    await waitForMemory(label, plan.minFreeMb);
    const logPath = path.join(runDir, `build-step-${i + 1}.log`);
    memory.stepMin = os.freemem();
    const [command, args, shell] = step.cmd;
    const run = await runLogged(command, args, { env: step.env, logPath, shell });
    sampleMemory();
    passed.push(run.exitCode === 0);
    console.log(
      `[${label}] ${passed[i] ? "PASS" : `FAIL | exit ${run.exitCode}`} | ${(run.ms / 1000).toFixed(1)} s | ` +
        `RAM trống thấp nhất ${core.formatGb(memory.stepMin)} | ${rel(logPath)}`,
    );
  }
  return passed.length === steps.length && passed.every(Boolean);
}

async function main() {
  const parsed = core.parseSafeArgs(process.argv.slice(2));
  if (parsed.errors.length) {
    for (const message of parsed.errors) console.error(`Lỗi tham số: ${message}`);
    return 1;
  }
  const plan = core.resolveRunPlan(parsed, process.env);
  const lock = core.acquireLock(LOCK_PATH, { label: `${plan.mode} ${parsed.filters.join(" ")}`.trim() });
  if (!lock.ok) {
    console.error(core.lockHeldMessage(lock.holder, rel(LOCK_PATH)));
    return core.LOCK_HELD_EXIT_CODE;
  }
  lockHeld = true;
  if (lock.staleHolder) console.log(`Đã xóa khóa cũ của PID ${lock.staleHolder.pid ?? "?"} (không còn chạy).`);
  for (const signal of ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"]) process.on(signal, () => onSignal(signal));

  const runDir = path.join(ROOT, ".tmp", "test-runs", `${core.runTimestamp()}-${plan.mode}`);
  fs.mkdirSync(runDir, { recursive: true });
  const sampler = setInterval(sampleMemory, SAMPLE_MS);
  sampler.unref();
  console.log(
    `Chạy an toàn: ${plan.mode} | forks tối đa ${plan.forks} | ngưỡng RAM ${plan.minFreeMb} MB | ` +
      `RAM trống ${core.formatGb(os.freemem())}/${core.formatGb(os.totalmem())} | log ${rel(runDir)}`,
  );

  if (plan.mode === "build") {
    const ok = await runBuild(plan, runDir);
    console.log(`=== Build: ${ok ? "PASS" : "FAIL"} | RAM trống thấp nhất ${core.formatGb(memory.min)}`);
    return ok ? 0 : 1;
  }

  const partition = plan.needsPartition ? await resolvePartition(runDir) : null;
  if (partition && !partition.ok) return 1;

  const all = [];
  for (const group of plan.groups) {
    const results = await runVitestGroup(group, plan, runDir, partition);
    printGroupTotal(group.group, results);
    all.push(...results);
  }
  const total = plan.groups.length > 1 ? printGroupTotal("tất cả", all) : core.aggregateResults(all);
  const counts = partition && { total: partition.total, server: partition.server.length, frontend: partition.frontend.length, rest: partition.rest.length };
  fs.writeFileSync(path.join(runDir, "summary.json"), `${JSON.stringify({ plan, partition: counts, total, shards: all }, null, 2)}\n`);
  if (total.failedFiles.length) console.log(`File fail:\n${total.failedFiles.map((f) => `  - ${f}`).join("\n")}`);
  if (!total.passed && !total.failedFiles.length) console.log(`Lô fail (xem log): ${total.failedLogs.join(", ")}`);
  if (total.files.total === 0) {
    console.log("Không tìm thấy file test nào khớp bộ lọc.");
    return 1;
  }
  // Lượt all không bộ lọc phải chạy đủ mọi file của config mặc định.
  const missed = plan.mode === "all" && !plan.filters.length && total.files.total !== partition.total;
  if (missed) console.log(`Số file đã chạy (${total.files.total}) khác số file của config mặc định (${partition.total}).`);
  console.log(`RAM trống thấp nhất toàn lượt: ${core.formatGb(memory.min)} | log: ${rel(runDir)}`);
  return total.passed && !missed ? 0 : 1;
}

main()
  .then((code) => {
    releaseLock();
    process.exit(code);
  })
  .catch((error) => {
    console.error(error);
    killChildTree();
    releaseLock();
    process.exit(1);
  });
process.on("exit", releaseLock);
