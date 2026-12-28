import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AssistantWidget from "@/components/ai-assistant/AssistantWidget.jsx";
import { createAssistantApi } from "@/components/ai-assistant/assistantApi.js";

afterEach(cleanup);
beforeEach(() => window.sessionStorage.clear());

const pattern = {
  id: "a",
  version: "v1",
  kind: "operator",
  mst: "0999001234",
  title: "Làm hộ",
  context: "Nhập cho Cty An",
  choice: "Bình",
  count: 8,
  total: 8,
  eligible: true,
  examples: [{ day: "2026-12-10", label: "Tờ 123" }],
  matches: [],
  matchCount: 0,
};
const snapshot = {
  from: "2026-12-01",
  to: "2026-12-25",
  patterns: [
    pattern,
    { ...pattern, id: "b", kind: "payer", title: "Thuê qua đại lý", mst: "123", choice: "FCL" },
  ],
  trends: [{ title: "Sản lượng", detail: "Giảm 30%", level: "warning" }],
};
function createApi(status = {}) {
  return {
    status: async () => ({
      canUse: true,
      localAvailable: true,
      learningAvailable: true,
      ...status,
    }),
    briefing: async () => null,
    learning: vi.fn(async () => snapshot),
    chat: vi.fn(),
  };
}
async function open(api) {
  const view = render(<AssistantWidget userKey="admin" api={api} />);
  fireEvent.click(await screen.findByRole("button", { name: "Trợ lý AI" }));
  return view;
}
function ask(value) {
  fireEvent.change(screen.getByLabelText("Câu hỏi cho trợ lý"), { target: { value } });
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
}
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));

describe("Kinh nghiệm vận hành", () => {
  it("mở thẳng gợi ý từ chuông cho quản trị và bỏ tham số sau khi mở", async () => {
    window.history.replaceState(null, "", "/?aiSuggestions=1&tab=reports");
    try {
      render(<AssistantWidget userKey="admin" api={createApi()} />);
      expect(
        (await screen.findByRole("button", { name: "Gợi ý" })).getAttribute("aria-pressed"),
      ).toBe("true");
      expect(window.location.search).toBe("?tab=reports");
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });
  it("chỉ tải khi mở, hiển thị tỷ lệ và bằng chứng, tìm theo tên không dấu", async () => {
    const api = createApi();
    await open(api);
    expect(api.learning).not.toHaveBeenCalled();
    click("Kinh nghiệm");
    expect(await screen.findByText("Làm hộ")).toBeTruthy();
    expect(screen.getAllByText(/8\/8/).length).toBe(2);
    fireEvent.change(screen.getByLabelText("Tìm kinh nghiệm"), { target: { value: "binh" } });
    expect(screen.queryByText("Thuê qua đại lý")).toBeNull();
    fireEvent.click(screen.getByText("Xem bằng chứng"));
    expect(screen.getByText(/10\/12\/2026/)).toBeTruthy();
  });
  it("mở bằng câu hỏi, thử lại sau lỗi và không giữ kết quả khi đổi người", async () => {
    const api = createApi();
    api.learning.mockRejectedValueOnce(new Error());
    const view = await open(api);
    ask("Cho xem kinh nghiệm vận hành");
    expect(await screen.findByRole("alert")).toBeTruthy();
    click("Tải lại");
    expect(await screen.findByText("Làm hộ")).toBeTruthy();
    view.rerender(
      <AssistantWidget userKey="staff" api={createApi({ learningAvailable: false })} />,
    );
    expect(screen.queryByText("Làm hộ")).toBeNull();
    expect(api.chat).not.toHaveBeenCalled();
  });
  it("không gọi tra cứu hoặc AI bên ngoài khi thiếu quyền", async () => {
    const api = createApi({ learningAvailable: false, configured: true });
    await open(api);
    expect(screen.queryByText("Kinh nghiệm")).toBeNull();
    ask("Kinh nghiệm vận hành");
    expect(api.learning).not.toHaveBeenCalled();
    expect(api.chat).not.toHaveBeenCalled();
  });
  it("đọc đúng nguồn", async () => {
    const request = vi.fn();
    await createAssistantApi({ request }).learning();
    expect(request).toHaveBeenCalledWith("GET", "/api/v4/ai/learning");
  });
  it("đọc xu hướng nội bộ ngay cả khi chưa cấu hình nhà cung cấp", async () => {
    const api = createApi();
    await open(api);
    ask("Xu hướng vận hành?");
    expect(await screen.findByText("Giảm 30%")).toBeTruthy();
    expect(screen.queryByText("Nhờ AI phân tích")).toBeNull();
    expect(api.chat).not.toHaveBeenCalled();
    click("Lịch sử");
    expect(screen.getByText("Làm hộ")).toBeTruthy();
  });
  it("chỉ phân tích ngoài khi bấm, hiển thị lời giải thích dạng văn bản", async () => {
    const explainTrends = vi.fn(async () => ({ text: "Kiểm tra khối lượng.", external: true }));
    const api = { ...createApi({ configured: true }), explainTrends };
    await open(api);
    click("Kinh nghiệm");
    fireEvent.click(await screen.findByText("Xu hướng"));
    expect(explainTrends).not.toHaveBeenCalled();
    click("Nhờ AI phân tích");
    expect(await screen.findByText("Kiểm tra khối lượng.")).toBeTruthy();
    expect(explainTrends).toHaveBeenCalledOnce();
    expect(api.chat).not.toHaveBeenCalled();
    const request = vi.fn();
    await createAssistantApi({ request }).explainTrends();
    expect(request).toHaveBeenCalledWith("POST", "/api/v4/ai/learning/explain", {});
  });
  it("duyệt chỉ gửi quyết định và tải lại để xem gợi ý mới", async () => {
    const api = { ...createApi(), decidePattern: vi.fn(async () => ({ ok: true })) };
    api.learning.mockResolvedValueOnce({
      ...snapshot,
      patterns: [pattern, { ...pattern, id: "xx", count: 4, total: 5, eligible: false }],
    });
    api.learning.mockResolvedValueOnce({
      ...snapshot,
      patterns: [
        {
          ...pattern,
          decision: { status: "approved", minCount: 6, by: "admin", at: "2026-12-27T23:00:00Z" },
          matchCount: 11,
          matches: Array.from({ length: 11 }, (_, i) => ({
            no: String(111 + i),
            day: "2026-12-28",
            href: "/?tab=import&q=" + (111 + i),
          })),
        },
      ],
    });
    await open(api);
    click("Kinh nghiệm");
    fireEvent.change(await screen.findByLabelText("Số lần tối thiểu"), { target: { value: "6" } });
    click("Duyệt gợi ý");
    expect(api.decidePattern).toHaveBeenCalledWith({
      id: "a",
      version: "v1",
      action: "approve",
      minCount: 6,
    });
    expect(await screen.findByText(/admin.*28\/12\/2026/)).toBeTruthy();
    click(/^Gợi ý/);
    expect(screen.getByRole("link", { name: /111/ }).getAttribute("href")).toBe(
      "/?tab=import&q=111",
    );
    expect(screen.queryByRole("link", { name: /121/ })).toBeNull();
    click("Nhóm tờ sau");
    expect(screen.getByRole("link", { name: /121/ }).getAttribute("href")).toBe(
      "/?tab=import&q=121",
    );
    expect(api.learning).toHaveBeenCalledTimes(2);
    const request = vi.fn();
    await createAssistantApi({ request }).decidePattern({ action: "pause" });
    expect(request).toHaveBeenCalledWith("POST", "/api/v4/ai/learning/decision", {
      action: "pause",
    });
  });
  it("xóa quyết định cần xác nhận, báo khi lịch sử đã đổi", async () => {
    const api = {
      ...createApi(),
      decidePattern: vi.fn(async () => {
        throw new Error("Bằng chứng đã đổi. Hãy tải lại.");
      }),
    };
    api.learning.mockResolvedValue({
      ...snapshot,
      patterns: [
        { ...pattern, decision: { status: "paused", minCount: 5, by: "admin", at: "2026-12-10" } },
      ],
    });
    await open(api);
    ask("Gợi ý đã duyệt");
    fireEvent.click(await screen.findByText("Xóa quyết định"));
    expect(api.decidePattern).not.toHaveBeenCalled();
    click("Xác nhận xóa");
    expect(api.decidePattern).toHaveBeenCalledWith({
      id: "a",
      version: "v1",
      action: "delete",
      minCount: 5,
    });
    expect((await screen.findByRole("alert")).textContent).toContain("Bằng chứng đã đổi");
  });
  it("được dừng quy tắc không còn mẫu, không cho duyệt lại khi thiếu bằng chứng", async () => {
    const api = { ...createApi(), decidePattern: vi.fn(async () => ({ ok: true })) };
    api.learning.mockResolvedValue({
      ...snapshot,
      patterns: [
        {
          ...pattern,
          total: 0,
          count: 0,
          examples: [],
          eligible: false,
          decision: { status: "approved", minCount: 9, by: "admin", at: "2026-12-10" },
        },
      ],
    });
    await open(api);
    ask("Gợi ý đã duyệt");
    expect(await screen.findByText(/ít nhất 9 lần/)).toBeTruthy();
    expect(screen.queryByText("Duyệt gợi ý")).toBeNull();
    expect(screen.queryByText(/NaN/)).toBeNull();
    click("Tạm dừng");
    expect(api.decidePattern).toHaveBeenCalledWith({
      id: "a",
      version: "v1",
      action: "pause",
      minCount: 9,
    });
    expect(await screen.findByText("Đã lưu quyết định.")).toBeTruthy();
  });
  it("ngưỡng duyệt luôn nằm trong khoảng 5 đến 100", async () => {
    const api = { ...createApi(), decidePattern: vi.fn(async () => ({ ok: true })) };
    api.learning.mockResolvedValue({ ...snapshot, patterns: [pattern] });
    await open(api);
    click("Kinh nghiệm");
    const input = await screen.findByLabelText("Số lần tối thiểu");
    for (const value of ["4", "101", "9.5"]) {
      fireEvent.change(input, { target: { value } });
      click("Duyệt gợi ý");
      expect(api.decidePattern).not.toHaveBeenCalled();
    }
    fireEvent.change(input, { target: { value: "100" } });
    click("Duyệt gợi ý");
    expect(api.decidePattern).toHaveBeenCalledWith({
      id: "a",
      version: "v1",
      action: "approve",
      minCount: 100,
    });
    expect(await screen.findByText("Đã lưu quyết định.")).toBeTruthy();
  });
});
