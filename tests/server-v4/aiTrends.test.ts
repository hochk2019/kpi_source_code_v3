import { afterEach, expect, it, vi } from "vitest";
import { readTrends } from "../../server-v4/src/modules/ai-assistant/aiTrends.js";
import { AiService } from "../../server-v4/src/modules/ai-assistant/aiService.js";
import { createMemoryAiStore } from "../../server-v4/src/modules/ai-assistant/aiStore.js";
import { getPermissionTemplate } from "../../packages/domain/src/accountRoles.js";

const admin = {
  role: "admin",
  username: "admin",
  name: "An",
  permissions: getPermissionTemplate("admin"),
};
const today = "2027-01-01";
const now = () => new Date("2026-12-31T17:03:00Z");
afterEach(() => vi.useRealTimers());
const mockPool = (previous = 140) => ({
  query: vi.fn(async (sql: string) => {
    if (sql.includes("declarations"))
      return {
        rows: [
          {
            recent: false,
            mst: "0999000001",
            out: false,
            person: "A riêng",
            n: previous,
            missing: 0,
            mismatch: 0,
            pending: 0,
          },
          {
            recent: true,
            mst: "0999000001",
            out: false,
            person: "B riêng",
            n: 210,
            missing: 2,
            mismatch: 10,
            pending: 3,
          },
        ],
      };
    return { rows: [{ n: 1 }] };
  }),
});
it("so sánh đủ hai tuần và chỉ xuất số tổng hợp ra ngoài", async () => {
  const pool = mockPool();
  const { trends, facts } = await readTrends(pool as never, today);
  expect(pool.query).toHaveBeenCalledWith(expect.stringContaining("declarations"), [
    "2026-12-18",
    "2026-12-25",
    today,
  ]);
  expect(trends[0].detail).toContain("50%");
  expect(trends[0].level).toBe("warning");
  expect(trends.some((t) => t.detail.includes("B riêng"))).toBe(true);
  expect(JSON.stringify(facts)).not.toMatch(/0999000001|riêng/);
  expect(trends.some((t) => t.href?.includes("flags=mismatch"))).toBe(true);
});
it("không suy diễn tỷ lệ hoặc chuyển người khi kỳ trước trống", async () => {
  const { trends } = await readTrends(mockPool(0) as never, today);
  expect(trends[0].detail).not.toMatch(/%|Infinity|NaN/);
  expect(trends.some((t) => t.detail.includes("B riêng"))).toBe(false);
});
async function serviceWith(fetchImpl: typeof fetch) {
  const store = createMemoryAiStore();
  await store.saveConnection(
    {
      id: "1",
      name: "API",
      enabled: true,
      apiKeySealed: "",
      model: "test",
      sortOrder: 1,
      baseUrl: "https://example.invalid",
    },
    "admin",
  );
  const service = new AiService({
    store,
    now,
    learning: { pool: mockPool() as never, teamsReader: { readTeamRoster: async () => ({}) } },
    fetchImpl: fetchImpl as never,
    readReport: vi.fn(),
  });
  return { store, service };
}
it("chỉ chọn thứ tự ưu tiên theo yêu cầu, không cho AI gọi công cụ hoặc nhận dữ liệu gốc", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now());
  const fetchImpl = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { role: "assistant", content: '["mismatch","missing"]' } }],
          usage: { prompt_tokens: 15, completion_tokens: 5 },
        }),
      ),
  );
  const { store, service } = await serviceWith(fetchImpl);
  await expect(service.explainTrends({ ...admin, role: "staff" })).rejects.toMatchObject({
    status: 403,
  });
  expect(fetchImpl).not.toHaveBeenCalled();
  const analysis = await service.explainTrends(admin);
  expect(analysis).toMatchObject({
    external: true,
    text: expect.stringContaining("10 tờ lệch người làm"),
  });
  expect(analysis.text.indexOf("10 tờ lệch người làm")).toBeLessThan(analysis.text.indexOf("2 tờ chưa gán"));
  expect(JSON.stringify(fetchImpl.mock.calls)).not.toMatch(/0999000001|riêng|tool_choice/);
  expect(await store.tokensSince("2020-01-01")).toBe(20);
  await store.writeSettings({ ...(await store.readSettings()), dailyQuestionLimit: 1 }, "admin");
  await expect(
    service.chat(admin, { message: "Kiểm tra", context: { local: true } }),
  ).rejects.toMatchObject({ status: 429 });
  expect((await service.explainTrends(admin)).external).toBe(false);
  await store.writeSettings(
    { ...(await store.readSettings()), dailyQuestionLimit: 80, monthlyTokenBudget: 1 },
    "admin",
  );
  expect((await service.explainTrends(admin)).external).toBe(false);
  expect(fetchImpl).toHaveBeenCalledOnce();
});

it.each([
  'Phiếu chờ tăng 500% và do trưởng tổ chậm duyệt.',
  '["unavailable"]',
  '["mismatch","mismatch"]',
  '["mismatch","missing","pending","shifts"]',
])("dùng hướng dẫn nội bộ nếu AI trả lời ngoài danh sách việc đủ căn cứ (%s)", async (content) => {
  const { service } = await serviceWith(async () => new Response(JSON.stringify({
    choices: [{ message: { role: "assistant", content } }],
  })));
  const result = await service.explainTrends(admin);
  expect(result.external).toBe(false);
  expect(result.text).toContain("10 tờ lệch người làm");
  expect(result.text).not.toMatch(/500%|do trưởng tổ/);
});
it("khi mất kết nối, trả về hướng dẫn nội bộ", async () => {
  const { service } = await serviceWith(async () => {
    throw Error("offline");
  });
  expect(await service.explainTrends(admin)).toMatchObject({
    external: false,
    text: expect.stringContaining("tờ"),
  });
});
