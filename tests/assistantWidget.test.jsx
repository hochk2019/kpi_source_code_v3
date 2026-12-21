import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AssistantWidget } from "@/components/ai-assistant/AssistantWidget.jsx";

// spec ai-assistant: pop-up trợ lý — chỉ hiện khi có quyền, hỏi đáp, thẻ xác nhận, thẻ ghi nhớ, bản tin.
afterEach(cleanup);
beforeEach(() => {
  window.sessionStorage.clear();
  window.history.replaceState({}, "", "/?tab=reports&view=companies&range=custom&from=2026-12-01&to=2026-12-31");
});

const REPLY = {
  id: "m2", role: "assistant", helpful: null, connectionName: "Chính",
  text: "**KOMOS** giảm 47 → 15 tờ.\n- [Mở danh sách](/?tab=reports&view=companies)",
  steps: [{ label: "Đọc doanh nghiệp kỳ 01/12/2026–31/12/2026 (lọc: giảm)" }],
  cards: [
    { type: "learning", id: "l1", kind: "note", title: "", body: "KOMOS tạm dừng đến hết 01/2027.", status: "pending" },
    { type: "action", id: "a1", kind: "assign_mst", from: "2026-12-01", status: "pending", rows: [{ mst: "02", company: "CÔNG TY B", person: "Nguyễn Thị Hằng", team: "Tổ 2" }] },
  ],
};

function createApi(overrides = {}) {
  return {
    status: vi.fn(async () => ({ canUse: true, canManage: true, configured: true, briefingUnread: true })),
    chat: vi.fn(async () => ({ conversationId: "c1", message: REPLY })),
    conversation: vi.fn(async () => ({ messages: [] })),
    feedback: vi.fn(async () => ({ helpful: true })),
    confirmAction: vi.fn(async () => ({ status: "done", created: 1 })),
    cancelAction: vi.fn(async () => ({ status: "cancelled" })),
    briefing: vi.fn(async () => ({ briefing: { content: "**Bản tin sáng 21/12**\n- 13 tờ chưa gán.", readAt: "" } })),
    refreshBriefing: vi.fn(async () => ({ briefing: { content: "Bản tin mới", readAt: "" } })),
    readBriefing: vi.fn(async () => ({ read: true })),
    reviewLearning: vi.fn(async () => ({ learning: {} })),
    ...overrides,
  };
}
async function openPanel(api) {
  render(<AssistantWidget userKey="admin" api={api} />);
  fireEvent.click(await screen.findByRole("button", { name: /Trợ lý AI/ }));
  return screen.findByRole("dialog", { name: "Trợ lý KPI" });
}

describe("AssistantWidget", () => {
  it("không có quyền dùng hoặc chưa đăng nhập thì không hiện gì", async () => {
    const api = createApi({ status: vi.fn(async () => ({ canUse: false })) });
    const { container } = render(<AssistantWidget userKey="nhanvien" api={api} />);
    await waitFor(() => expect(api.status).toHaveBeenCalled());
    expect(container.innerHTML).toBe("");
    cleanup();
    render(<AssistantWidget userKey="" api={api} />);
    expect(api.status).toHaveBeenCalledTimes(1);
  });

  it("mở pop-up: thấy trang đang xem và bản tin sáng, đánh dấu bản tin đã đọc", async () => {
    const api = createApi();
    const dialog = await openPanel(api);
    expect(within(dialog).getByText("Đang xem: Báo cáo KPI · Theo doanh nghiệp")).toBeTruthy();
    expect(await within(dialog).findByText("Bản tin sáng 21/12")).toBeTruthy();
    await waitFor(() => expect(api.readBriefing).toHaveBeenCalledTimes(1));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("hỏi: gửi kèm trang và kỳ đang xem; hiện các bước, chữ đậm, liên kết nội bộ; khen hữu ích", async () => {
    const api = createApi();
    const dialog = await openPanel(api);
    fireEvent.change(within(dialog).getByLabelText("Câu hỏi cho trợ lý"), { target: { value: "Khách nào giảm?" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Gửi câu hỏi" }));
    expect(await within(dialog).findByText("KOMOS")).toBeTruthy();
    expect(api.chat).toHaveBeenCalledWith({ conversationId: undefined, message: "Khách nào giảm?", context: { page: "Báo cáo KPI · Theo doanh nghiệp", from: "2026-12-01", to: "2026-12-31" } });
    expect(within(dialog).getByText("Đọc doanh nghiệp kỳ 01/12/2026–31/12/2026 (lọc: giảm)")).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: "Mở danh sách" }).getAttribute("href")).toBe("/?tab=reports&view=companies");
    expect(within(dialog).getByText("qua Chính")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Hữu ích" }));
    expect(api.feedback).toHaveBeenCalledWith("m2", true);
    expect(within(dialog).getByText("Đã ghi nhận: hữu ích")).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText("Câu hỏi cho trợ lý"), { target: { value: "tiếp" } });
    fireEvent.keyDown(within(dialog).getByLabelText("Câu hỏi cho trợ lý"), { key: "Enter" });
    await waitFor(() => expect(api.chat).toHaveBeenCalledTimes(2));
    expect(api.chat.mock.calls[1][0].conversationId).toBe("c1");
  });

  it("thẻ làm hộ: chỉ ghi khi bấm xác nhận; thẻ ghi nhớ: quản trị viên duyệt ngay trong pop-up", async () => {
    const api = createApi();
    const dialog = await openPanel(api);
    fireEvent.click(within(dialog).getByRole("button", { name: "Còn tờ khai nào chưa gán nhân viên?" }));
    expect(await within(dialog).findByText("Gán nhân viên phụ trách — cần bạn xác nhận")).toBeTruthy();
    expect(within(dialog).getByText("Hiệu lực từ 01/12/2026. Ghi nhật ký dưới tên bạn.")).toBeTruthy();
    expect(api.confirmAction).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận gán 1 doanh nghiệp" }));
    expect(await within(dialog).findByText(/Đã gán 1 doanh nghiệp\./)).toBeTruthy();
    expect(api.confirmAction).toHaveBeenCalledWith("a1");

    expect(within(dialog).getByText("Chờ quản trị viên duyệt")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Duyệt" }));
    expect(await within(dialog).findByText("Đã áp dụng")).toBeTruthy();
    expect(api.reviewLearning).toHaveBeenCalledWith("l1", { status: "approved" });
  });

  it("máy chủ từ chối việc làm hộ: hiện đúng lý do; người không phải quản trị viên không có nút Duyệt", async () => {
    const api = createApi({
      status: vi.fn(async () => ({ canUse: true, canManage: false, configured: true, briefingUnread: false })),
      briefing: vi.fn(async () => ({ briefing: null })),
      confirmAction: vi.fn(async () => { throw new Error("Không gán được: MST đã có dòng gán."); }),
    });
    const dialog = await openPanel(api);
    fireEvent.click(within(dialog).getByRole("button", { name: SUGGESTION }));
    fireEvent.click(await within(dialog).findByRole("button", { name: "Xác nhận gán 1 doanh nghiệp" }));
    expect(await within(dialog).findByText("Không gán được: MST đã có dòng gán.")).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Duyệt" })).toBeNull();
  });

  it("chưa có kết nối AI: báo rõ và dẫn quản trị viên tới trang cài đặt; lỗi khi hỏi hiện thành lời", async () => {
    const api = createApi({ status: vi.fn(async () => ({ canUse: true, canManage: true, configured: false, briefingUnread: false })), briefing: vi.fn(async () => ({ briefing: null })) });
    const dialog = await openPanel(api);
    expect(within(dialog).getByText("Trợ lý chưa có kết nối AI nên chưa trả lời được.")).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: "Mở cài đặt trợ lý" }).getAttribute("href")).toBe("/?tab=admin&view=assistant");
    cleanup();
    window.sessionStorage.clear();
    const failing = createApi({ chat: vi.fn(async () => { throw new Error("Hôm nay bạn đã hỏi đủ 80 câu."); }) });
    const second = await openPanel(failing);
    fireEvent.change(within(second).getByLabelText("Câu hỏi cho trợ lý"), { target: { value: "hỏi" } });
    fireEvent.click(within(second).getByRole("button", { name: "Gửi câu hỏi" }));
    expect(await within(second).findByText("Hôm nay bạn đã hỏi đủ 80 câu.")).toBeTruthy();
  });
});

const SUGGESTION = "Còn tờ khai nào chưa gán nhân viên?";

describe("AssistantWidget — mở lại sau khi chuyển trang", () => {
  it("bấm liên kết trong câu trả lời làm tải lại ứng dụng: pop-up tự mở lại đúng cuộc trò chuyện", async () => {
    window.sessionStorage.setItem("kpi_assistant_state_v1", JSON.stringify({ user: "admin", open: true, conversationId: "c9" }));
    const api = createApi({ conversation: vi.fn(async () => ({ messages: [{ id: "u1", role: "user", text: "câu cũ" }, { ...REPLY, cards: [] }] })) });
    render(<AssistantWidget userKey="admin" api={api} />);
    const dialog = await screen.findByRole("dialog", { name: "Trợ lý KPI" });
    expect(await within(dialog).findByText("câu cũ")).toBeTruthy();
    expect(api.conversation).toHaveBeenCalledWith("c9");
    cleanup();
    render(<AssistantWidget userKey="nguoikhac" api={createApi()} />);
    await screen.findByRole("button", { name: /Trợ lý AI/ });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
