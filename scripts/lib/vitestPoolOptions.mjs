// Giới hạn số tiến trình con vitest (pool forks) và heap mỗi tiến trình.
// Dùng trong vite.config.js (khối `test`) và scripts/run-tests-safe.mjs.
//
// Ghi chú vitest 2.1.x (resolveConfig, createForksPool):
//   maxThreads = poolOptions.forks.maxForks ?? config.maxWorkers ?? (CPU - 1)
//   minThreads = poolOptions.forks.minForks ?? config.minWorkers ?? (CPU - 1)
// Đặt giới hạn ở `maxWorkers`/`minWorkers` (không ở poolOptions.forks.maxForks) để
// CLI `--maxWorkers=N` vẫn ghi đè được; env `VITEST_MAX_FORKS` vitest tự map vào
// poolOptions.forks.maxForks (ưu tiên cao nhất). `minWorkers: 1` tránh lỗi
// "minThreads and maxThreads must not conflict" khi chỉ truyền `--maxWorkers`.
import os from "node:os";

export const DEFAULT_FORK_HEAP_MB = 2048;

export function cpuCount() {
  return typeof os.availableParallelism === "function" ? os.availableParallelism() : os.cpus().length;
}

export function defaultMaxForks(cpus = cpuCount()) {
  const n = Number.isFinite(cpus) ? Math.floor(cpus / 2) : 1;
  return Math.max(1, Math.min(4, n));
}

function parseIntOrNull(value, min) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= min ? n : null;
}

/**
 * @param {Record<string, string | undefined>} env
 * @param {number} [cpus]
 * @returns {{ maxWorkers: number | undefined, minWorkers: number, execArgv: string[] }}
 * CI (env.CI) không có env ghi đè: giữ mặc định của vitest (maxWorkers undefined, không giới hạn heap).
 */
export function resolveVitestWorkerLimits(env = process.env, cpus = cpuCount()) {
  const ci = Boolean(env.CI);
  const explicitForks = parseIntOrNull(env.VITEST_MAX_FORKS, 1);
  const maxWorkers = explicitForks ?? (ci ? undefined : defaultMaxForks(cpus));
  const explicitHeap = parseIntOrNull(env.VITEST_FORK_HEAP_MB, 0);
  const heapMb = explicitHeap ?? (ci ? 0 : DEFAULT_FORK_HEAP_MB);
  return {
    maxWorkers,
    minWorkers: 1,
    execArgv: heapMb > 0 ? [`--max-old-space-size=${heapMb}`] : [],
  };
}
