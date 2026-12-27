import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HqAgencyCatalogTab from "../src/components/hq-agency-catalog/HqAgencyCatalogTab.jsx";
import { toast } from "@/shared/toast";
import { requestV4Json } from "@/lib/v4WriteRequest.js";

vi.mock("@/lib/v4WriteRequest.js", () => ({ requestV4Json: vi.fn() }));

vi.mock("@/shared/toast", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const catalogItems = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    taxCode: "0999000021",
    fullName: "Công ty TNHH FC LOGISTICS Việt Nam",
    shortName: "",
    label: "FC LOGISTICS",
    usageCount: 0,
    needsReview: false,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    taxCode: "0999000022",
    fullName: "Công ty G&B",
    shortName: "G&B",
    label: "G&B",
    usageCount: 2,
    needsReview: false,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    taxCode: "",
    fullName: "",
    shortName: "FCL",
    label: "FCL",
    usageCount: 1,
    needsReview: true,
  },
];

const company = (mst, over = {}) => ({
  mst, company: `Công ty ${mst}`, personImport: "", personExport: "", m0: 0, m1: 0, d90: 0, lastDate: "", otherAgencies: [], ...over,
});

// Tổng quan (spec agency-machine-triage L1): 3 đại lý trong danh mục + KORNET đang gán nhưng chưa có.
const overview = {
  today: "2026-12-21",
  agencies: [
    { ...catalogItems[1], inCatalog: true, machines: [], companies: [
      company("0100000001", { company: "Công ty An Phát", personImport: "Nguyễn Văn Học", m0: 5, m1: 3, d90: 12, lastDate: "2026-12-18" }),
      company("0100000002", { company: "Công ty Bình Minh", personImport: "Phạm Văn Tuấn", otherAgencies: ["KORNET"] }),
    ] },
    { ...catalogItems[2], inCatalog: true, machines: [], companies: [company("0100000003", { d90: 2 })] },
    { ...catalogItems[0], inCatalog: true, machines: [], companies: [] },
    { id: null, label: "KORNET", fullName: "", taxCode: "", shortName: "KORNET", inCatalog: false, needsReview: true, machines: [{ pc: "KORNET-PC", kind: "pending", declarations: 40 }],
      companies: [company("0100000002", { company: "Công ty Bình Minh", otherAgencies: ["G&B"] })] },
  ],
  suggestions: [{ mst: "0100000009", company: "Công ty Vinmanutech", agencyText: "FEG", agencies: ["FEG"], d90: 4, personImport: "" }],
};

function makeApi(overrides = {}) {
  return {
    list: vi.fn().mockResolvedValue({ items: catalogItems }),
    overview: vi.fn().mockResolvedValue(overview),
    seedInUse: vi.fn().mockResolvedValue({ added: 1 }),
    saveBinding: vi.fn().mockResolvedValue({}),
    addBinding: vi.fn().mockResolvedValue({}),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    ...overrides,
  };
}

async function renderTab({ api = makeApi(), canEdit = true } = {}) {
  const view = render(<HqAgencyCatalogTab currentUser={null} canEdit={canEdit} api={api} />);
  await screen.findByRole("button", { name: /^FC LOGISTICS/ });
  return { api, ...view };
}

const agencyList = () => screen.getAllByRole("group", { name: "Danh sách đại lý" }).at(-1);
const listLabels = () => within(agencyList()).getAllByRole("button").map((button) => button.textContent.split(/\d+ DN/)[0]);
const selectAgency = (label) => fireEvent.click(within(agencyList()).getByRole("button", { name: new RegExp(`^${label.replace(/[&]/g, "\\$&")}`) }));

beforeEach(() => {
  window.history.replaceState({}, "", "/?tab=mst-hq&mstTab=hq");
  vi.clearAllMocks();
});

afterEach(cleanup);

describe("HqAgencyCatalogTab", () => {
  it("cho tài khoản chỉ xem mở hồ sơ vai trò của đại lý có MST", async () => {
    const taxCode = catalogItems[1].taxCode;
    const today = "2026-12-21";
    requestV4Json.mockResolvedValueOnce({
      taxCode, today, isAgency: true, canManage: false, history: [], agencies: [], current: null,
    }).mockResolvedValueOnce({ items: [] });
    render(<HqAgencyCatalogTab currentUser={{ username: "reader" }} canEdit={false} api={makeApi()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Xem vai trò" }));
    const dialog = screen.getByRole("dialog", { name: "Vai trò MST" });
    expect(await within(dialog).findByText("Khách qua đại lý")).toBeTruthy();
    expect(requestV4Json).toHaveBeenCalledWith("GET", "/api/v4/mst-roles/" + taxCode);
    expect(within(dialog).queryByRole("button", { name: "Sửa vai trò" })).toBeNull();
  });
  it("hiện mọi đại lý đang dùng, tách nhóm chưa có trong danh mục, chi tiết đại lý đầu tiên", async () => {
    await renderTab();
    expect(listLabels()).toEqual(["G&B", "FCL", "FC LOGISTICS", "KORNET"]);
    expect(screen.getByText("Đang dùng, chưa có trong danh mục")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "G&B" })).toBeTruthy();
    expect(screen.getByText("Công ty An Phát")).toBeTruthy();
    expect(screen.queryByText("Công ty Bình Minh")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Hiện tất cả" }));
    expect(screen.getByText("Công ty Bình Minh")).toBeTruthy();
    expect(screen.getByText(/cũng dùng KORNET/)).toBeTruthy();
  });

  it("lọc Cần bổ sung chỉ còn đại lý thiếu thông tin hoặc chưa có trong danh mục", async () => {
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Cần bổ sung 2" }));
    expect(listLabels()).toEqual(["FCL", "KORNET"]);
  });

  it("tìm fc logis chỉ còn đại lý phù hợp; tìm theo tên doanh nghiệp cũng ra đại lý", async () => {
    await renderTab();
    fireEvent.change(screen.getByPlaceholderText("Tìm theo tên, tên viết tắt hoặc MST"), { target: { value: "fc logis" } });
    expect(listLabels()).toEqual(["FC LOGISTICS"]);
    fireEvent.change(screen.getByPlaceholderText("Tìm theo tên, tên viết tắt hoặc MST"), { target: { value: "binh minh" } });
    expect(listLabels()).toEqual(["G&B", "KORNET"]);
  });

  it("canEdit=false không có Thêm đại lý, Sửa, Chuyển, Gỡ hay Bổ sung nhanh", async () => {
    await renderTab({ canEdit: false });
    expect(screen.queryByRole("button", { name: /Thêm đại lý/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Sửa đại lý" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Chuyển/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Bổ sung nhanh/ })).toBeNull();
  });

  it("Bổ sung nhanh gọi seedInUse một lần, báo kết quả và tải lại tổng quan", async () => {
    const api = makeApi();
    await renderTab({ api });
    fireEvent.click(screen.getByRole("button", { name: "Bổ sung nhanh cả 1" }));
    await waitFor(() => expect(api.seedInUse).toHaveBeenCalledWith());
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Đã bổ sung 1 đại lý vào danh mục. Điền tên đầy đủ và MST khi có.", { prefix: false }));
    await waitFor(() => expect(api.overview).toHaveBeenCalledTimes(2));
  });

  it("Gán theo tờ khai gán từng doanh nghiệp được gợi ý", async () => {
    const api = makeApi();
    await renderTab({ api });
    fireEvent.click(screen.getByRole("button", { name: "Gán theo tờ khai" }));
    await waitFor(() => expect(api.saveBinding).toHaveBeenCalledWith({ mst: "0100000009", company: "Công ty Vinmanutech", agents: ["FEG"] }));
  });

  it("Chuyển doanh nghiệp sang đại lý khác giữ các đại lý còn lại", async () => {
    const api = makeApi();
    await renderTab({ api });
    fireEvent.click(screen.getByRole("button", { name: "Hiện tất cả" }));
    fireEvent.click(screen.getByRole("button", { name: "Chuyển Công ty An Phát sang đại lý khác" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Đại lý mới"), { target: { value: "FCL" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Chuyển" }));
    await waitFor(() => expect(api.saveBinding).toHaveBeenCalledWith({ mst: "0100000001", company: "Công ty An Phát", agents: ["FCL"] }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Đã chuyển Công ty An Phát sang FCL.", { prefix: false }));
  });

  it("M03: thêm MST đang thuộc đại lý khác gửi lệnh hợp nhất, không thay danh sách", async () => {
    const api = makeApi();
    api.overview.mockResolvedValue({
      ...overview,
      agencies: overview.agencies.map((agency) =>
        agency.label === "FCL"
          ? { ...agency, companies: [company("0100000001", { company: "Công ty An Phát", otherAgencies: ["G&B"] })] }
          : agency,
      ),
    });
    await renderTab({ api });
    selectAgency("FCL");
    fireEvent.click(screen.getByRole("button", { name: "Thêm doanh nghiệp" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("MST doanh nghiệp"), { target: { value: "0100000001" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Thêm" }));
    await waitFor(() => expect(api.addBinding).toHaveBeenCalledWith({ mst: "0100000001", company: "", agent: "FCL" }));
    expect(api.saveBinding).not.toHaveBeenCalled();
  });

  it("Gỡ doanh nghiệp khỏi đại lý cần xác nhận và chỉ gỡ đúng đại lý đó", async () => {
    const api = makeApi();
    await renderTab({ api });
    fireEvent.click(screen.getByRole("button", { name: "Hiện tất cả" }));
    fireEvent.click(screen.getByRole("button", { name: "Gỡ Công ty Bình Minh khỏi đại lý G&B" }));
    const dialog = screen.getByRole("dialog");
    expect(api.saveBinding).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Gỡ" }));
    await waitFor(() => expect(api.saveBinding).toHaveBeenCalledWith({ mst: "0100000002", company: "Công ty Bình Minh", agents: ["KORNET"] }));
  });

  it("đại lý chưa có trong danh mục: nút Bổ sung vào danh mục gửi đúng tên", async () => {
    const api = makeApi();
    await renderTab({ api });
    selectAgency("KORNET");
    expect(screen.getByText(/1 máy truyền tờ khai mang tên đại lý này: KORNET-PC/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Bổ sung vào danh mục" }));
    await waitFor(() => expect(api.seedInUse).toHaveBeenCalledWith(["KORNET"]));
  });

  it("preview tên trên tờ khai từ tên đầy đủ khi không nhập tên viết tắt", async () => {
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Thêm đại lý" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Tên đại lý"), {
      target: { value: "Công ty TNHH FC LOGISTICS Việt Nam" },
    });
    expect(within(dialog).getByTestId("agency-label-preview").textContent).toBe("Tên trên tờ khai: FC LOGISTICS");
  });

  it("MST 123 hiện lỗi inline và không gọi API", async () => {
    const api = makeApi();
    await renderTab({ api });
    fireEvent.click(screen.getByRole("button", { name: "Thêm đại lý" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("MST đại lý"), { target: { value: "123" } });
    fireEvent.change(within(dialog).getByLabelText("Tên đại lý"), { target: { value: "Công ty TNHH FC LOGISTICS Việt Nam" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Thêm đại lý" }));
    expect(await within(dialog).findByText("MST đại lý phải có 10 hoặc 13 chữ số.")).toBeTruthy();
    expect(api.create).not.toHaveBeenCalled();
  });

  it("thêm hợp lệ gọi create một lần, toast đúng, tải lại danh mục và tổng quan, đóng dialog", async () => {
    const api = makeApi({
      create: vi.fn().mockResolvedValue({
        item: { ...catalogItems[0], id: "44444444-4444-4444-8444-444444444444", label: "FC LOGISTICS" },
      }),
    });
    await renderTab({ api });
    api.list.mockClear();
    api.overview.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Thêm đại lý" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("MST đại lý"), { target: { value: "0999000099" } });
    fireEvent.change(within(dialog).getByLabelText("Tên đại lý"), { target: { value: "Công ty TNHH ZZ-TEST Một Việt Nam" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Thêm đại lý" }));

    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Đã thêm đại lý FC LOGISTICS", { prefix: false }));
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(api.overview).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("lỗi server 409 giữ dialog và giá trị, hiện đúng message, không toast", async () => {
    const serverMessage = 'Đã có đại lý dùng tên "FC LOGISTICS" trên tờ khai.';
    const api = makeApi({
      create: vi.fn().mockRejectedValue(Object.assign(new Error(serverMessage), {
        status: 409,
        code: "hq_agency_duplicate_label",
      })),
    });
    await renderTab({ api });
    fireEvent.click(screen.getByRole("button", { name: "Thêm đại lý" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("MST đại lý"), { target: { value: "0999000099" } });
    fireEvent.change(within(dialog).getByLabelText("Tên đại lý"), { target: { value: "Công ty TNHH FC LOGISTICS Việt Nam" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Thêm đại lý" }));

    expect(await within(dialog).findByText(serverMessage)).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(within(dialog).getByLabelText("MST đại lý").value).toBe("0999000099");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("sửa đại lý đang gán cho 2 MST khóa tên viết tắt và hiện ghi chú", async () => {
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Sửa đại lý" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByLabelText("Tên viết tắt").disabled).toBe(true);
    expect(within(dialog).getByText(/Đại lý đang gán cho 2 MST/)).toBeTruthy();
  });

  it("xóa đại lý chưa gán doanh nghiệp nào sau xác nhận gọi remove một lần và toast đúng", async () => {
    const api = makeApi({ remove: vi.fn().mockResolvedValue({ ok: true }) });
    await renderTab({ api });
    selectAgency("FC LOGISTICS");
    fireEvent.click(screen.getByRole("button", { name: "Xóa đại lý" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Xóa đại lý" }));
    await waitFor(() => expect(api.remove).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Đã xóa đại lý FC LOGISTICS", { prefix: false }));
  });

  it("đại lý đang gán doanh nghiệp không có nút Xóa đại lý", async () => {
    const api = makeApi();
    await renderTab({ api });
    expect(screen.getByRole("heading", { name: "G&B" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Xóa đại lý" })).toBeNull();
    expect(api.remove).not.toHaveBeenCalled();
  });

  it("xóa đại lý bị chặn vì còn khách và hiện danh sách MST cần xử lý", async () => {
    const error = Object.assign(new Error("Đại lý còn khách liên kết."), {
      code: "hq_agency_commercial_clients",
      details: { clients: [{ taxCode: "0999000021", name: "Khách đã hẹn" }] },
    });
    await renderTab({ api: makeApi({ remove: vi.fn().mockRejectedValue(error) }) });
    selectAgency("FC LOGISTICS");
    fireEvent.click(screen.getByRole("button", { name: "Xóa đại lý" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Xóa đại lý" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Đại lý còn khách liên kết.");
    expect(within(dialog).getByRole("list", { name: "Khách còn liên kết" })).toHaveTextContent("Khách đã hẹn (0999000021)");
  });

  it("lỗi tải danh mục hiện thông báo và Thử lại gọi reload", async () => {
    const api = makeApi({ list: vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValue({ items: catalogItems }) });
    render(<HqAgencyCatalogTab currentUser={null} canEdit api={api} />);
    expect(await screen.findByText("Không tải được danh mục đại lý.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await waitFor(() => expect(screen.queryByText("Không tải được danh mục đại lý.")).toBeNull());
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it("lỗi tải tổng quan hiện thông báo và Thử lại tải lại tổng quan", async () => {
    const api = makeApi({ overview: vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValue(overview) });
    render(<HqAgencyCatalogTab currentUser={null} canEdit api={api} />);
    expect(await screen.findByText("Không tải được tổng quan đại lý.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await screen.findByRole("button", { name: /^FC LOGISTICS/ });
    expect(api.overview).toHaveBeenCalledTimes(2);
  });

  it("URL agency=new với canEdit=true mở dialog thêm đại lý", async () => {
    window.history.replaceState({}, "", "/?tab=mst-hq&mstTab=hq&agency=new&keep=1");
    await renderTab();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(within(screen.getByRole("dialog")).getAllByText("Thêm đại lý").length).toBeGreaterThan(0);
  });

  it("URL agency=new với canEdit=false bị bỏ qua", async () => {
    window.history.replaceState({}, "", "/?tab=mst-hq&mstTab=hq&agency=new");
    await renderTab({ canEdit: false });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("window focus tải lại danh mục một lần", async () => {
    const api = makeApi();
    await renderTab({ api });
    api.list.mockClear();
    fireEvent.focus(window);
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(1));
  });

  it("đóng dialog thêm từ URL xóa agency và giữ tham số khác", async () => {
    window.history.replaceState({}, "", "/?tab=mst-hq&mstTab=hq&agency=new&keep=1");
    await renderTab();
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Hủy" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const params = new URLSearchParams(window.location.search);
    expect(params.get("agency")).toBeNull();
    expect(params.get("keep")).toBe("1");
    expect(params.get("tab")).toBe("mst-hq");
    expect(params.get("mstTab")).toBe("hq");
  });
});
