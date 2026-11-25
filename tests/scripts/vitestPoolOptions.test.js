import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  DEFAULT_FORK_HEAP_MB,
  defaultMaxForks,
  resolveVitestWorkerLimits,
} from "../../scripts/lib/vitestPoolOptions.mjs";
import playwrightConfig from "../../playwright.config.mjs";
import playwrightRuntimeConfig from "../../playwright.runtime.config.mjs";

describe("defaultMaxForks", () => {
  it("lấy max(1, min(4, floor(CPU/2)))", () => {
    expect(defaultMaxForks(8)).toBe(4);
    expect(defaultMaxForks(16)).toBe(4);
    expect(defaultMaxForks(6)).toBe(3);
    expect(defaultMaxForks(3)).toBe(1);
    expect(defaultMaxForks(1)).toBe(1);
    expect(defaultMaxForks(Number.NaN)).toBe(1);
  });
});

describe("resolveVitestWorkerLimits", () => {
  it("cục bộ: giới hạn fork + heap 2048 MB, minWorkers 1", () => {
    expect(resolveVitestWorkerLimits({}, 8)).toEqual({
      maxWorkers: 4,
      minWorkers: 1,
      execArgv: [`--max-old-space-size=${DEFAULT_FORK_HEAP_MB}`],
    });
  });

  it("env VITEST_MAX_FORKS và VITEST_FORK_HEAP_MB ghi đè (0 = bỏ heap)", () => {
    const limits = resolveVitestWorkerLimits({ VITEST_MAX_FORKS: "2", VITEST_FORK_HEAP_MB: "0" }, 8);
    expect(limits).toEqual({ maxWorkers: 2, minWorkers: 1, execArgv: [] });
    expect(resolveVitestWorkerLimits({ VITEST_FORK_HEAP_MB: "3072" }, 8).execArgv).toEqual([
      "--max-old-space-size=3072",
    ]);
  });

  it("giá trị env sai bị bỏ qua, dùng mặc định", () => {
    expect(resolveVitestWorkerLimits({ VITEST_MAX_FORKS: "abc" }, 8).maxWorkers).toBe(4);
    expect(resolveVitestWorkerLimits({ VITEST_MAX_FORKS: "0" }, 8).maxWorkers).toBe(4);
  });

  it("CI không ghi đè: giữ mặc định vitest (không giới hạn fork/heap)", () => {
    expect(resolveVitestWorkerLimits({ CI: "true" }, 8)).toEqual({
      maxWorkers: undefined,
      minWorkers: 1,
      execArgv: [],
    });
    expect(resolveVitestWorkerLimits({ CI: "true", VITEST_MAX_FORKS: "3" }, 8).maxWorkers).toBe(3);
  });
});

describe("cấu hình dùng giới hạn", () => {
  it("vite.config.js khối test đọc resolveVitestWorkerLimits", () => {
    const src = readFileSync(resolve(__dirname, "../../vite.config.js"), "utf8");
    expect(src).toContain("resolveVitestWorkerLimits(process.env)");
    expect(src).toMatch(/maxWorkers:\s*vitestLimits\.maxWorkers/);
    expect(src).toMatch(/minWorkers:\s*vitestLimits\.minWorkers/);
    expect(src).toMatch(/forks:\s*\{\s*execArgv:\s*vitestLimits\.execArgv/);
  });

  it("Playwright cục bộ 1 worker, CI giữ mặc định", () => {
    const expected = process.env.CI ? undefined : 1;
    expect(playwrightConfig.workers).toBe(expected);
    expect(playwrightRuntimeConfig.workers).toBe(expected);
  });
});
