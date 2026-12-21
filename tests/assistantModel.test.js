import { describe, expect, it } from "vitest";

import { AI_PRESETS, describePage, parseAssistantText } from "../src/components/ai-assistant/assistantModel.js";

// spec ai-assistant: phần thuần của pop-up trợ lý.
describe("describePage", () => {
  it("trang báo cáo: tên trang, mục và kỳ tự chọn", () => {
    expect(describePage("?tab=reports&view=companies&range=custom&from=2026-12-01&to=2026-12-31")).toEqual({
      page: "Báo cáo KPI · Theo doanh nghiệp", from: "2026-12-01", to: "2026-12-31",
    });
  });
  it("kỳ không phải ngày hợp lệ thì bỏ; trang khác; thiếu tab", () => {
    expect(describePage("?tab=reports&from=abc&to=2026-12-31")).toEqual({ page: "Báo cáo KPI · Tổng quan" });
    expect(describePage("?tab=mst-hq&mstTab=machines")).toEqual({ page: "Gán MST và Đại lý" });
    expect(describePage("")).toEqual({ page: "Báo cáo KPI · Tổng quan" });
  });
});

describe("parseAssistantText", () => {
  it("đoạn văn, in đậm, gạch đầu dòng, liên kết nội bộ", () => {
    const blocks = parseAssistantText("**KOMOS** giảm 47 → 15 tờ.\n\n- Xem [danh sách](/?tab=reports&view=companies)\n- Dòng **hai**\n\nHết.");
    expect(blocks).toEqual([
      { type: "p", parts: [{ text: "KOMOS", bold: true }, { text: " giảm 47 → 15 tờ." }] },
      { type: "ul", items: [
        [{ text: "Xem " }, { text: "danh sách", href: "/?tab=reports&view=companies" }],
        [{ text: "Dòng " }, { text: "hai", bold: true }],
      ] },
      { type: "p", parts: [{ text: "Hết." }] },
    ]);
  });
  it("liên kết ra ngoài hoặc javascript: chỉ còn là chữ; tiêu đề markdown bỏ dấu #", () => {
    expect(parseAssistantText("## Tiêu đề\nXem [đây](https://evil.test) và [kia](javascript:alert(1))")).toEqual([
      { type: "p", parts: [{ text: "Tiêu đề" }] },
      { type: "p", parts: [{ text: "Xem đây và kia" }] },
    ]);
  });
  it("rỗng", () => {
    expect(parseAssistantText("")).toEqual([]);
    expect(parseAssistantText(null)).toEqual([]);
  });
});

describe("AI_PRESETS", () => {
  it("có sẵn các nhà cung cấp phổ biến, gồm DeepSeek, GLM, Kimi, Qwen, MiniMax và 9router", () => {
    expect(AI_PRESETS.map((item) => item.id)).toEqual(["gemini", "openai", "openrouter", "deepseek", "glm", "kimi", "qwen", "minimax", "9router", "custom"]);
    for (const preset of AI_PRESETS.filter((item) => item.id !== "custom")) expect(preset.baseUrl).toMatch(/^https?:\/\//);
    expect(AI_PRESETS.find((item) => item.id === "deepseek").baseUrl).toBe("https://api.deepseek.com/v1");
  });
});
