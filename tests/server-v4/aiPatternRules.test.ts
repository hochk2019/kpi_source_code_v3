import { expect, it } from "vitest";
import {
  patternsFor,
  decidePattern,
} from "../../server-v4/src/modules/ai-assistant/aiPatternRules.js";
const id = "a".repeat(64);
const sample = {
  id,
  kind: "payer" as const,
  mst: "0999000001",
  title: "Bên thuê",
  context: "Nhập",
  choice: "Trực tiếp",
  count: 5,
  total: 5,
  eligible: true,
  examples: [],
};
const at = "2027-01-01T08:00:00Z";
const candidates = ["2026-12-31", "2027-01-01", "2027-01-02"].map((day, i) => ({
  day,
  enrolled: day + "T08:00:00Z",
  key: i + "_A",
  no: String(i),
  patternId: id,
}));
const history = { patterns: [sample], candidates, from: "2027-01-01", to: "2027-01-03" };
it("còn tờ chưa xử lý sau nhóm 10 tờ đầu", () => {
  const more = Array.from({ length: 11 }, (_, i) => ({
    ...candidates[2],
    no: String(i),
    key: i + "_A",
  }));
  expect(patternsFor({ ...history, candidates: more }, [saved])[0].matches).toHaveLength(11);
});
const saved = {
  pattern: sample,
  decision: { by: "admin", at, status: "approved" as const, minCount: 5 },
  revision: "a",
};
it("đổi ngưỡng không làm mất tờ sau lần duyệt ban đầu", async () => {
  let payload = saved;
  const pool = {
    query: async (_sql: string, values: string[]) => {
      payload = JSON.parse(values[2]);
      return { rowCount: 1 };
    },
  } as never;
  const version = patternsFor(history, [saved])[0].version;
  await decidePattern(pool, history, [saved], "admin", {
    id,
    version,
    action: "approve",
    minCount: 6,
  });
  expect(payload.decision.minCount).toBe(6);
  expect(payload.decision).toMatchObject({ activeFrom: at });
});
it("chỉ gợi ý tờ mới sau duyệt, không đưa dữ liệu thô về trình duyệt", () => {
  expect(patternsFor(history, [])[0].matchCount).toBe(0);
  const p = patternsFor(history, [saved])[0];
  expect(p.matches).toEqual([
    { no: "2", day: "2027-01-02", href: expect.stringContaining("payers=1&payerNo=2") },
  ]);
  expect(p.matchCount).toBe(1);
  expect(
    patternsFor(history, [{ ...saved, decision: { ...saved.decision, minCount: 6 } }])[0].matches,
  ).toEqual([]);
  expect(
    patternsFor(history, [{ ...saved, decision: { ...saved.decision, status: "paused" } }])[0]
      .matches,
  ).toEqual([]);
});
it("tự ngừng khi có ý kiến trái chiều hoặc hết lịch sử, vẫn cho quản lý quyết định", () => {
  const stale = patternsFor({ ...history, patterns: [{ ...sample, total: 6, eligible: false }] }, [
    saved,
  ])[0];
  expect(stale.matchCount).toBe(0);
  expect(stale.version).not.toBe(patternsFor(history, [saved])[0].version);
  expect(patternsFor({ ...history, patterns: [] }, [saved])[0]).toMatchObject({
    eligible: false,
    count: 0,
    matchCount: 0,
    decision: saved.decision,
  });
});
it("chỉ duyệt phiên bản vừa xem, không nhận dữ liệu đề xuất tự gửi, chặn ghi đè đồng thời", async () => {
  const version = patternsFor(history, [])[0].version;
  const body = { id, version, action: "approve", minCount: 5 };
  const pool = { query: async () => ({ rowCount: 0 }) } as never;
  const run = (request: unknown) => decidePattern(pool, history, [], "admin", request);
  expect(await run({ ...body, choice: "Khác" })).toBe("invalid");
  expect(await run({ ...body, minCount: 4 })).toBe("invalid");
  expect(await run({ ...body, version: "b".repeat(64) })).toBe("stale");
  expect(await run(body)).toBe("stale");
});
