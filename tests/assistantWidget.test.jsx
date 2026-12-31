import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AssistantWidget } from "@/components/ai-assistant/AssistantWidget.jsx";
import { asksAboutOperations } from "@/components/ai-assistant/assistantModel.js";

// spec ai-assistant: pop-up trợ lý — chỉ hiện khi có quyền, hỏi đáp, thẻ xác nhận, thẻ ghi nhớ, bản tin.
afterEach(cleanup);
beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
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
  it("phân biệt câu hỏi vận hành và số liệu KPI", () => {
    expect(asksAboutOperations("Có bao nhiêu tờ khai bị lệch?")).toBe(true);
    expect(asksAboutOperations("Báo cáo đã được gửi chưa?")).toBe(true);
    expect(asksAboutOperations("Báo cáo KPI nhân viên")).toBe(false);
    expect(asksAboutOperations("Làm thế nào để đồng bộ ECUS?")).toBe(false);
    expect(asksAboutOperations("Hướng dẫn sao lưu dữ liệu")).toBe(false);
    expect(asksAboutOperations("Cài lịch gửi báo cáo ở đâu?")).toBe(false);
    expect(asksAboutOperations("Sao lưu gần nhất khi nào?")).toBe(true);
    expect(asksAboutOperations("Tình trạng đồng bộ ECUS hiện nay như thế nào?")).toBe(true);
    expect(asksAboutOperations("Mình cần làm gì khi đồng bộ ECUS lỗi?")).toBe(false);
    expect(asksAboutOperations("Cách xử lý tờ khai bị lệch?")).toBe(false);
    expect(asksAboutOperations("Soạn email gửi báo cáo KPI cho khách lúc 15h")).toBe(false);
    expect(asksAboutOperations("Dịch câu đồng bộ ECUS sang tiếng Anh")).toBe(false);
  });
  it("thiếu quyền vận hành thì không trả thay bằng tổng KPI", async () => {
    const api=createApi({status:async()=>({canUse:true,localAvailable:true,configured:false})});
    await openPanel(api);
    fireEvent.change(screen.getByLabelText("Câu hỏi cho trợ lý"), {target:{value:"Đồng bộ ECUS xong chưa?"}});
    fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
    expect(await screen.findByText(/Bản tin vận hành chưa khả dụng/)).toBeTruthy();
    expect(api.chat).not.toHaveBeenCalled();
  });
  it("mở bản tin từ câu hỏi vận hành, làm mới khi một nguồn lỗi và không gọi AI", async () => {
    const api = createApi({
      status: async () => ({canUse:true, localAvailable:true, operationsAvailable:true, configured:false}),
      operations: vi.fn().mockRejectedValueOnce(new Error("private")).mockResolvedValue({
        checkedAt:"2026-12-21T02:00:00Z", items:[
          {id:"mismatch",title:"Tờ lệch",detail:"5 tờ cần xem",level:"warning",href:"/?tab=import&flags=mismatch",action:"Mở danh sách lệch"},
          {id:"sync",title:"ECUS",detail:"Chưa đọc được",level:"unknown",href:"/?tab=import",action:"Xem đồng bộ"}
        ],
      }),
    });
    await openPanel(api);
    fireEvent.change(screen.getByLabelText("Câu hỏi cho trợ lý"), {target:{value:"ECUS đã đồng bộ chưa?"}});
    fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
    expect(await screen.findByText(/Chưa tải được bản tin vận hành/)).toBeTruthy();
    fireEvent.click(screen.getByText("Tải lại"));
    expect(await screen.findByText("5 tờ cần xem")).toBeTruthy();
    expect(screen.getByText(/Kiểm tra lúc.*21\/12\/2026/)).toBeTruthy();
    expect(screen.getByText("Chưa đọc được")).toBeTruthy();
    expect(screen.getByRole("link",{name:"Mở danh sách lệch"}).getAttribute("href")).toBe("/?tab=import&flags=mismatch");
    expect(screen.queryByText("private")).toBeNull();
    expect(api.chat).not.toHaveBeenCalled();
    const link = screen.getByRole("link",{name:"Mở danh sách lệch"});
    link.addEventListener("click",e=>e.preventDefault());
    fireEvent.click(link);
    expect(screen.queryByRole("dialog",{name:"Trợ lý KPI"})).toBeNull();
    expect(JSON.parse(window.sessionStorage.getItem("kpi_assistant_state_v1")).open).toBe(false);
  });
  it("mặc định bật AI, cuộc mới giữ lựa chọn, gợi ý theo quyền và xóa mục khác vẫn giữ bản nháp", async()=>{
    const api=createApi({
      status:async()=>({canUse:true,localAvailable:true,configured:true,scope:"Tổ phụ trách — A"}),
      notes:async()=>({notes:[{id:"1",body:"Mục cũ",scope:"private",own:true}]}),
      removeNote:async()=>({notes:[]}),
    });
    await openPanel(api);
    const opt=screen.getByLabelText(/Dùng kết nối AI/);
    expect(opt.checked).toBe(true);
    expect(screen.getByText(/nhận nguyên văn câu hỏi/i)).toBeTruthy();
    fireEvent.click(opt);
    fireEvent.click(screen.getByText("Cuộc mới"));
    expect(opt.checked).toBe(false);
    expect(screen.queryByText(/khách nào giảm/i)).toBeNull();
    fireEvent.click(screen.getByText("Sổ tay"));
    await screen.findByText("Mục cũ");
    fireEvent.change(screen.getByLabelText("Ghi nhớ mới"),{target:{value:"Đang viết"}});
    fireEvent.click(screen.getByText("Xóa ghi nhớ"));
    await waitFor(()=>expect(screen.queryByText("Mục cũ")).toBeNull());
    expect(screen.getByLabelText("Ghi nhớ mới").value).toBe("Đang viết");
  });
  it("ghi nhớ lựa chọn riêng khi đổi tài khoản và tải trang, có thể theo lại mặc định chung", async () => {
    const api = createApi({ status: async () => ({ canUse: true, localAvailable: true, configured: true, externalDefault: false }) });
    const view = render(<AssistantWidget userKey="lan" api={api} />);
    const open = async () => {
      fireEvent.click(await screen.findByRole("button", { name: /Trợ lý AI/ }));
      return screen.findByLabelText(/Dùng kết nối AI/);
    };
    const opt = await open();
    expect(opt.checked).toBe(false);
    fireEvent.click(opt);
    fireEvent.click(screen.getByText("Cuộc mới"));
    expect(opt.checked).toBe(true);
    view.rerender(<AssistantWidget userKey="khac" api={api} />);
    expect((await open()).checked).toBe(false);
    cleanup();
    window.sessionStorage.clear();
    render(<AssistantWidget userKey="lan" api={api} />);
    const restored = await open();
    expect(restored.checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Dùng mặc định/ }));
    expect(restored.checked).toBe(false);
    expect(screen.queryByRole("button", { name: /Dùng mặc định/ })).toBeNull();
  });
  it("áp dụng ngay mặc định mới, ưu tiên lựa chọn riêng đến khi đặt lại", async () => {
    const api = createApi({ status: async () => ({ canUse: true, configured: true, localAvailable: true }) });
    await openPanel(api);
    const opt = screen.getByLabelText(/Dùng kết nối AI/);
    const updateDefault = (externalDefault) => {
      fireEvent(window, new CustomEvent("kpi:assistant-default", { detail: { externalDefault } }));
    };
    expect(opt.checked).toBe(true);
    updateDefault(false);
    expect(opt.checked).toBe(false);
    fireEvent.click(opt);
    updateDefault(true);
    updateDefault(false);
    expect(opt.checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Dùng mặc định (tắt)" }));
    expect(opt.checked).toBe(false);
  });
  it("khi trình duyệt chặn lưu vẫn tắt được AI và gửi yêu cầu nội bộ", async () => {
    const api = createApi({ status: async () => ({ canUse: true, localAvailable: true, configured: true }) });
    const blocked = vi.spyOn(window, "localStorage", "get").mockImplementation(() => { throw new Error("blocked"); });
    try {
      await openPanel(api);
      fireEvent.click(screen.getByLabelText(/Dùng kết nối AI/));
      expect(screen.getByText(/chỉ áp dụng trong lần mở này/i)).toBeTruthy();
      fireEvent.change(screen.getByLabelText("Câu hỏi cho trợ lý"), { target: { value: "Ai dẫn đầu hôm nay?" } });
      fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
      await waitFor(() => expect(api.chat).toHaveBeenCalledOnce());
      expect(api.chat.mock.calls[0][0].context.local).toBe(true);
      expect(api.chat.mock.calls[0][0].context.external).not.toBe(true);
    } finally {
      blocked.mockRestore();
    }
  });
  it("hỏi hướng dẫn khi đang lọc vẫn tới trò chuyện, dữ liệu lọc tra nội bộ", async () => {
    window.history.replaceState({}, "", "/?tab=import&mst=0100000001");
    const api = createApi({
      status: async () => ({ canUse: true, localAvailable: true, configured: true, operationsAvailable: true }),
      chat: vi.fn(async () => ({ conversationId: "c2", message: { id: "a", role: "assistant", text: "Mở trang Tờ khai." } })),
    });
    await openPanel(api);
    expect(screen.getByText(/tra cứu nội bộ theo bộ lọc/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Câu hỏi cho trợ lý"), { target: { value: "Đồng bộ ECUS như thế nào?" } });
    fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
    expect(await screen.findByText("Mở trang Tờ khai.")).toBeTruthy();
    expect(screen.queryByText(/Kỳ nguồn/)).toBeNull();
    expect(api.chat.mock.calls[0][0].context).toMatchObject({ local: true, external: true, filters: { mst: "0100000001" } });
  });
  it("tra cứu nội bộ khi chưa cấu hình AI, giữ MST, không lộ sổ tay giữa tài khoản", async()=>{
    window.history.replaceState({}, "", "/?tab=mst-hq&mst=0100000001&q=ABC");
    const api=createApi({status:async()=>({canUse:true,localAvailable:true,configured:false,scope:"Cá nhân — An"}),
      notes:async()=>({notes:[{id:"1",body:"Nội dung riêng",scope:"private",own:true}]})});
    await openPanel(api);
    fireEvent.click(screen.getByText("Sổ tay"));
    expect(await screen.findByText("Nội dung riêng")).toBeTruthy();
    fireEvent.click(screen.getByText("Sổ tay"));
    fireEvent.change(screen.getByLabelText("Câu hỏi cho trợ lý"),{target:{value:"KPI"}});
    fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
    await waitFor(()=>expect(api.chat).toHaveBeenCalledWith(expect.objectContaining({context:expect.objectContaining({local:true,filters:{mst:"0100000001",q:"ABC"}})})));
  });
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

  it("A05: đang xem phiếu tháng 01 thì gửi kỳ đó và hiện ngày nguồn cạnh câu trả lời", async () => {
    window.history.replaceState({}, "", "/?tab=adjustments&month=2026-01");
    const api = createApi({
      chat: vi.fn(async () => ({ conversationId: "c1", period: { from: "2026-01-01", to: "2026-01-31" }, message: { ...REPLY, text: "Tháng 01 có 4 phiếu.", cards: [], steps: [] } })),
    });
    const dialog = await openPanel(api);
    fireEvent.change(within(dialog).getByLabelText("Câu hỏi cho trợ lý"), { target: { value: "Kỳ này có bao nhiêu phiếu?" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Gửi câu hỏi" }));
    expect(await within(dialog).findByText("Tháng 01 có 4 phiếu.")).toBeTruthy();
    expect(api.chat).toHaveBeenCalledWith({ conversationId: undefined, message: "Kỳ này có bao nhiêu phiếu?", context: { page: "Điểm cộng trừ", from: "2026-01-01", to: "2026-01-31", external: true } });
    expect(within(dialog).getByText("Kỳ nguồn: 01/01/2026–31/01/2026")).toBeTruthy();
  });

  it("hỏi: gửi kèm trang và kỳ đang xem; hiện các bước, chữ đậm, liên kết nội bộ; khen hữu ích", async () => {
    const api = createApi();
    const dialog = await openPanel(api);
    fireEvent.change(within(dialog).getByLabelText("Câu hỏi cho trợ lý"), { target: { value: "Khách nào giảm?" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Gửi câu hỏi" }));
    expect(await within(dialog).findByText("KOMOS")).toBeTruthy();
    expect(api.chat).toHaveBeenCalledWith({ conversationId: undefined, message: "Khách nào giảm?", context: { page: "Báo cáo KPI · Theo doanh nghiệp", from: "2026-12-01", to: "2026-12-31", external: true } });
    expect(within(dialog).getByText("Đọc doanh nghiệp kỳ 01/12/2026–31/12/2026 (lọc: giảm)")).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: "Mở danh sách" }).getAttribute("href")).toBe("/?tab=reports&view=companies");
    expect(within(dialog).getByText("qua Chính")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Hữu ích" }));
    expect(api.feedback).toHaveBeenCalledWith("m2", true);
    expect(await within(dialog).findByText("Đã ghi nhận: hữu ích")).toBeTruthy();

    api.chat.mockResolvedValueOnce({ conversationId: "c1", message: { ...REPLY, id: "m4" } });
    fireEvent.change(within(dialog).getByLabelText("Câu hỏi cho trợ lý"), { target: { value: "tiếp" } });
    fireEvent.keyDown(within(dialog).getByLabelText("Câu hỏi cho trợ lý"), { key: "Enter" });
    await waitFor(() => expect(api.chat).toHaveBeenCalledTimes(2));
    expect(api.chat.mock.calls[1][0].conversationId).toBe("c1");
  });

  it("A02: mất mạng khi đánh giá thì chưa ghi nhận, có nút thử lại; gửi lại thành công mới hiện đã ghi nhận", async () => {
    let fail = true;
    const api = createApi({
      feedback: vi.fn(async () => {
        if (fail) throw new Error("Mất kết nối.");
        return { helpful: true };
      }),
    });
    const dialog = await openPanel(api);
    fireEvent.click(within(dialog).getByRole("button", { name: "Còn tờ khai nào chưa gán nhân viên?" }));
    expect(await within(dialog).findByText("KOMOS")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Hữu ích" }));
    expect(await within(dialog).findByText("Mất kết nối.")).toBeTruthy();
    expect(within(dialog).queryByText("Đã ghi nhận: hữu ích")).toBeNull();
    fail = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Thử lại đánh giá" }));
    expect(await within(dialog).findByText("Đã ghi nhận: hữu ích")).toBeTruthy();
    expect(api.feedback).toHaveBeenCalledTimes(2);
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

  it("A01: xác nhận lỗi mạng thì thử lại theo trạng thái máy chủ, không báo đã gán khi chưa xong", async () => {
    let fail = true;
    const api = createApi({
      confirmAction: vi.fn(async () => {
        if (fail) throw new Error("Mất kết nối.");
        return { status: "done", created: 1 };
      }),
    });
    const dialog = await openPanel(api);
    fireEvent.click(within(dialog).getByRole("button", { name: "Còn tờ khai nào chưa gán nhân viên?" }));
    fireEvent.click(await within(dialog).findByRole("button", { name: "Xác nhận gán 1 doanh nghiệp" }));
    expect(await within(dialog).findByText("Mất kết nối.")).toBeTruthy();
    expect(within(dialog).queryByText(/Đã gán 1 doanh nghiệp\./)).toBeNull();
    fail = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Thử lại xác nhận" }));
    expect(await within(dialog).findByText(/Đã gán 1 doanh nghiệp\./)).toBeTruthy();
    expect(api.confirmAction).toHaveBeenCalledTimes(2);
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

describe("AssistantWidget — A03 bỏ phản hồi muộn", () => {
  it("bấm Cuộc mới khi câu hỏi chưa trả lời: phản hồi muộn không gắn lại cuộc cũ", async () => {
    let release;
    const pending = new Promise((resolve) => { release = resolve; });
    const api = createApi({
      chat: vi.fn(async () => {
        await pending;
        return { conversationId: "c-old", message: { ...REPLY, id: "late", text: "Câu trả lời muộn", cards: [] } };
      }),
    });
    const dialog = await openPanel(api);
    fireEvent.change(within(dialog).getByLabelText("Câu hỏi cho trợ lý"), { target: { value: "hỏi chậm" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Gửi câu hỏi" }));
    expect(await within(dialog).findByText("hỏi chậm")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cuộc mới" }));
    expect(within(dialog).queryByText("hỏi chậm")).toBeNull();
    release();
    await waitFor(() => expect(api.chat).toHaveBeenCalledTimes(1));
    expect(within(dialog).queryByText("Câu trả lời muộn")).toBeNull();
    fireEvent.change(within(dialog).getByLabelText("Câu hỏi cho trợ lý"), { target: { value: "hỏi mới" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Gửi câu hỏi" }));
    await waitFor(() => expect(api.chat).toHaveBeenCalledTimes(2));
    expect(api.chat.mock.calls[1][0].conversationId).toBeUndefined();
  });

  it("bấm Cuộc mới khi đang tải lại hội thoại: tin cũ không chèn vào cuộc mới", async () => {
    window.sessionStorage.setItem("kpi_assistant_state_v1", JSON.stringify({ user: "admin", open: true, conversationId: "c9" }));
    let release;
    const pending = new Promise((resolve) => { release = resolve; });
    const api = createApi({
      conversation: vi.fn(async () => {
        await pending;
        return { messages: [{ id: "u1", role: "user", text: "câu cũ" }] };
      }),
    });
    render(<AssistantWidget userKey="admin" api={api} />);
    const dialog = await screen.findByRole("dialog", { name: "Trợ lý KPI" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cuộc mới" }));
    release();
    await waitFor(() => expect(api.conversation).toHaveBeenCalledWith("c9"));
    expect(within(dialog).queryByText("câu cũ")).toBeNull();
  });

  it("đổi tài khoản khi câu hỏi chưa trả lời: bỏ phản hồi của tài khoản trước", async () => {
    let release;
    const pending = new Promise((resolve) => { release = resolve; });
    const api = createApi({
      chat: vi.fn(async () => {
        await pending;
        return { conversationId: "c-old", message: { ...REPLY, id: "late", text: "Câu trả lời muộn", cards: [] } };
      }),
    });
    const view = render(<AssistantWidget userKey="admin" api={api} />);
    fireEvent.click(await screen.findByRole("button", { name: /Trợ lý AI/ }));
    const dialog = await screen.findByRole("dialog", { name: "Trợ lý KPI" });
    fireEvent.change(within(dialog).getByLabelText("Câu hỏi cho trợ lý"), { target: { value: "hỏi chậm" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Gửi câu hỏi" }));
    expect(await within(dialog).findByText("hỏi chậm")).toBeTruthy();
    view.rerender(<AssistantWidget userKey="nguoikhac" api={api} />);
    release();
    await waitFor(() => expect(api.status).toHaveBeenCalled());
    expect(screen.queryByText("Câu trả lời muộn")).toBeNull();
  });
});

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
