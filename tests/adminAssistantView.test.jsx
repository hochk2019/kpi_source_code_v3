import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const confirmMock = vi.fn(async () => true);
vi.mock("@/hooks/useAppDialog", () => ({ useAppDialog: () => ({ confirm: confirmMock, alert: vi.fn() }) }));
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/shared/toast.js", () => ({ toast: toastMock }));

import AdminAssistantView from "@/components/admin/assistant/AdminAssistantView.jsx";

// spec ai-assistant: Quản trị → Trợ lý AI.
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const DATA = {
  settings: { monthlyTokenBudget: 3000000, dailyQuestionLimit: 80, learningApproval: "admin", briefingEnabled: true, briefingHour: 7 },
  connections: [{ id: "c1", name: "Gemini (Google)", baseUrl: "https://g.test/v1", model: "g-flash", sortOrder: 1, enabled: true, hasKey: true }],
  learnings: [
    { id: "l1", kind: "note", title: "", body: "KOMOS tạm dừng đến hết 01/2027.", status: "pending", createdBy: "lead", uses: 0, helpful: 0 },
    { id: "l2", kind: "skill", title: "Khách giảm theo tuần", body: "So với cùng kỳ.", status: "approved", createdBy: "admin", uses: 14, helpful: 13 },
  ],
  usage: { monthTokens: 600000, byUser: [{ username: "admin", questions: 12, tokens: 600000 }] },
};
function createApi(overrides = {}) {
  return {
    admin: vi.fn(async () => structuredClone(DATA)),
    saveSettings: vi.fn(async (patch) => ({ settings: patch })),
    saveConnection: vi.fn(async () => ({ connection: {} })),
    deleteConnection: vi.fn(async () => ({ deleted: true })),
    testConnection: vi.fn(async () => ({ ok: true, ms: 840, reply: "xong" })),
    models: vi.fn(async () => ({ models: ["deepseek-chat", "deepseek-reasoner"] })),
    reviewLearning: vi.fn(async () => ({ learning: {} })),
    deleteLearning: vi.fn(async () => ({ deleted: true })),
    ...overrides,
  };
}
const section = (name) => screen.findByRole("region", { name }).catch(() => screen.getByLabelText(name));

describe("AdminAssistantView", () => {
  it("hiện kết nối (không lộ khoá), lượt dùng, điều chờ duyệt; thử kết nối báo thời gian", async () => {
    const api = createApi();
    render(<AdminAssistantView api={api} />);
    expect(await screen.findByText("Gemini (Google)")).toBeTruthy();
    expect(screen.getByText("https://g.test/v1 · g-flash · khoá đã lưu (ẩn)")).toBeTruthy();
    expect(screen.getByText(/Tháng này đã dùng 600\.000 lượt chữ trên 3\.000\.000 \(20%\)/)).toBeTruthy();
    expect(screen.getByText("Có 1 điều trợ lý vừa học đang chờ duyệt.")).toBeTruthy();
    expect(screen.getByText("do admin dạy · dùng 14 lần, 13 lần hữu ích")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử" }));
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith("Kết nối tốt: trả lời sau 0,8 giây.", { prefix: false }));
    expect(api.testConnection).toHaveBeenCalledWith({ id: "c1" });
  });

  it("thêm kết nối DeepSeek: chọn mẫu điền sẵn địa chỉ, tải danh sách mô hình, lưu kèm khoá", async () => {
    const api = createApi();
    render(<AdminAssistantView api={api} />);
    fireEvent.click(await screen.findByRole("button", { name: "Thêm kết nối" }));
    const form = screen.getByRole("form", { name: "Thêm kết nối" });
    fireEvent.change(within(form).getByLabelText("Nhà cung cấp"), { target: { value: "deepseek" } });
    expect(within(form).getByLabelText("Địa chỉ API").value).toBe("https://api.deepseek.com/v1");
    expect(within(form).getByLabelText("Tên kết nối").value).toBe("DeepSeek");
    fireEvent.change(within(form).getByLabelText(/Khoá API/), { target: { value: "sk-abc" } });
    fireEvent.click(within(form).getByRole("button", { name: "Tải danh sách mô hình" }));
    expect(await within(form).findByText(/Có 2 mô hình\./)).toBeTruthy();
    expect(api.models).toHaveBeenCalledWith({ name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "", enabled: true, apiKey: "sk-abc" });
    fireEvent.change(within(form).getByLabelText("Tên mô hình"), { target: { value: "deepseek-chat" } });
    fireEvent.submit(form);
    await waitFor(() => expect(api.saveConnection).toHaveBeenCalledWith({ name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat", enabled: true, apiKey: "sk-abc" }));
    await waitFor(() => expect(api.admin).toHaveBeenCalledTimes(2));
  });

  it("sửa kết nối để trống ô khoá thì không gửi khoá (máy chủ giữ khoá cũ); xoá phải xác nhận", async () => {
    const api = createApi();
    render(<AdminAssistantView api={api} />);
    const connections = await section("Kết nối AI");
    fireEvent.click(within(connections).getByRole("button", { name: "Sửa" }));
    const form = screen.getByRole("form", { name: "Sửa kết nối" });
    expect(within(form).getByLabelText(/Khoá API/).placeholder).toBe("Để trống để giữ khoá đã lưu");
    fireEvent.change(within(form).getByLabelText("Tên mô hình"), { target: { value: "g-pro" } });
    fireEvent.submit(form);
    await waitFor(() => expect(api.saveConnection).toHaveBeenCalledWith({ id: "c1", name: "Gemini (Google)", baseUrl: "https://g.test/v1", model: "g-pro", enabled: true, sortOrder: 1 }));

    confirmMock.mockResolvedValueOnce(false);
    fireEvent.click(within(await section("Kết nối AI")).getByRole("button", { name: "Xoá" }));
    await waitFor(() => expect(confirmMock).toHaveBeenCalled());
    expect(api.deleteConnection).not.toHaveBeenCalled();
    fireEvent.click(within(await section("Kết nối AI")).getByRole("button", { name: "Xoá" }));
    await waitFor(() => expect(api.deleteConnection).toHaveBeenCalledWith("c1"));
  });

  it("mặc định bật AI, quản trị viên tắt được và báo cho cửa sổ trợ lý sau khi lưu", async () => {
    const api = createApi();
    const notify = vi.fn();
    window.addEventListener("kpi:assistant-default", notify);
    try {
      render(<AdminAssistantView api={api} />);
      const option = await screen.findByLabelText(/Bật kết nối AI mặc định/);
      expect(option.checked).toBe(true);
      fireEvent.click(option);
      fireEvent.click(screen.getByRole("button", { name: "Lưu cài đặt" }));
      await waitFor(() => expect(notify).toHaveBeenCalledOnce());
      expect(notify.mock.calls[0][0].detail.externalDefault).toBe(false);
      expect(api.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ externalDefault: false }));
    } finally {
      window.removeEventListener("kpi:assistant-default", notify);
    }
  });

  it("đổi sang chế độ tự duyệt và lưu; duyệt, sửa một điều đã học", async () => {
    const api = createApi();
    render(<AdminAssistantView api={api} />);
    fireEvent.click(await screen.findByLabelText(/Tự duyệt, dùng ngay/));
    fireEvent.click(screen.getByRole("button", { name: "Lưu cài đặt" }));
    await waitFor(() => expect(api.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ learningApproval: "auto", dailyQuestionLimit: 80 })));

    const notes = await section("Sổ tay của trợ lý");
    fireEvent.click(within(notes).getByRole("button", { name: "Duyệt" }));
    await waitFor(() => expect(api.reviewLearning).toHaveBeenCalledWith("l1", { status: "approved" }));
    fireEvent.click(within(await section("Sổ tay của trợ lý")).getByRole("button", { name: "Sửa" }));
    fireEvent.change(screen.getByLabelText("Nội dung"), { target: { value: "KOMOS tạm dừng đến hết 02/2027." } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu nội dung" }));
    await waitFor(() => expect(api.reviewLearning).toHaveBeenLastCalledWith("l1", { body: "KOMOS tạm dừng đến hết 02/2027." }));
  });

  it("lỗi máy chủ hiện thành thông báo; không tải được thì báo lỗi", async () => {
    const api = createApi({ testConnection: vi.fn(async () => { throw new Error("Kết nối chưa dùng được: khoá API không đúng hoặc đã hết hạn (mã 401)."); }) });
    render(<AdminAssistantView api={api} />);
    fireEvent.click(await screen.findByRole("button", { name: "Thử" }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith("Kết nối chưa dùng được: khoá API không đúng hoặc đã hết hạn (mã 401).", { prefix: false }));
    cleanup();
    render(<AdminAssistantView api={createApi({ admin: vi.fn(async () => { throw new Error("Chỉ quản trị viên được cài đặt trợ lý AI."); }) })} />);
    expect(await screen.findByText("Chỉ quản trị viên được cài đặt trợ lý AI.")).toBeTruthy();
  });
});
