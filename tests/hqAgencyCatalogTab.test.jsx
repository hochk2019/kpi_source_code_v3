import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HqAgencyCatalogTab from "../src/components/hq-agency-catalog/HqAgencyCatalogTab.jsx";
import { toast } from "@/shared/toast";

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

function makeApi(overrides = {}) {
  return {
    list: vi.fn().mockResolvedValue({ items: catalogItems }),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    ...overrides,
  };
}

async function renderTab({ api = makeApi(), canEdit = true } = {}) {
  const view = render(<HqAgencyCatalogTab currentUser={null} canEdit={canEdit} api={api} />);
  await screen.findByText("FC LOGISTICS");
  return { api, ...view };
}

function dataRows(container) {
  return [...container.querySelectorAll("tbody tr")].filter((row) => !row.querySelector("td[colspan]"));
}

beforeEach(() => {
  window.history.replaceState({}, "", "/?tab=mst-hq&mstTab=hq");
  vi.clearAllMocks();
});

afterEach(cleanup);

describe("HqAgencyCatalogTab", () => {
  it("hiển thị 3 dòng, một nhãn cần bổ sung và thông báo đúng số lượng", async () => {
    const { container } = await renderTab();
    expect(dataRows(container)).toHaveLength(3);
    expect(screen.getAllByText("Cần bổ sung")).toHaveLength(1);
    expect(screen.getByText("1 đại lý cần bổ sung MST hoặc tên đầy đủ.")).toBeTruthy();
  });

  it("lọc chỉ các đại lý cần bổ sung và đổi hành động thành Xem tất cả", async () => {
    const { container } = await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Chỉ xem các đại lý này" }));
    expect(dataRows(container)).toHaveLength(1);
    expect(screen.getByText("FCL")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Xem tất cả" })).toBeTruthy();
  });

  it("tìm fc logis chỉ còn dòng phù hợp", async () => {
    const { container } = await renderTab();
    fireEvent.change(screen.getByPlaceholderText("Tìm theo tên, tên viết tắt hoặc MST"), {
      target: { value: "fc logis" },
    });
    expect(dataRows(container)).toHaveLength(1);
    expect(screen.getByText("FC LOGISTICS")).toBeTruthy();
    expect(screen.queryByText("G&B")).toBeNull();
  });

  it("canEdit=false không có Thêm đại lý, Sửa hoặc Xóa", async () => {
    await renderTab({ canEdit: false });
    expect(screen.queryByRole("button", { name: /Thêm đại lý/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Sửa" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Xóa" })).toBeNull();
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

  it("thêm hợp lệ gọi create một lần, toast đúng, reload và đóng dialog", async () => {
    const api = makeApi({
      create: vi.fn().mockResolvedValue({
        item: { ...catalogItems[0], id: "44444444-4444-4444-8444-444444444444", label: "FC LOGISTICS" },
      }),
    });
    api.list.mockClear();
    await renderTab({ api });
    api.list.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Thêm đại lý" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("MST đại lý"), { target: { value: "0999000099" } });
    fireEvent.change(within(dialog).getByLabelText("Tên đại lý"), { target: { value: "Công ty TNHH ZZ-TEST Một Việt Nam" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Thêm đại lý" }));

    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Đã thêm đại lý FC LOGISTICS", { prefix: false }));
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(1));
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
    const row = screen.getByText("G&B").closest("tr");
    fireEvent.click(within(row).getByRole("button", { name: "Sửa" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByLabelText("Tên viết tắt").disabled).toBe(true);
    expect(within(dialog).getByText(/Đại lý đang gán cho 2 MST/)).toBeTruthy();
  });

  it("xóa đại lý chưa gán sau xác nhận gọi remove một lần và toast đúng", async () => {
    const api = makeApi({ remove: vi.fn().mockResolvedValue({ ok: true }) });
    await renderTab({ api });
    const row = screen.getByText("FC LOGISTICS").closest("tr");
    fireEvent.click(within(row).getByRole("button", { name: "Xóa" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Xóa đại lý" }));
    await waitFor(() => expect(api.remove).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Đã xóa đại lý FC LOGISTICS", { prefix: false }));
  });

  it("đại lý đang gán hiện thông báo chặn xóa và không có nút/request xóa", async () => {
    const api = makeApi();
    await renderTab({ api });
    const row = screen.getByText("G&B").closest("tr");
    fireEvent.click(within(row).getByRole("button", { name: "Xóa" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/Đại lý đang gán cho 2 MST/)).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Xóa đại lý" })).toBeNull();
    expect(api.remove).not.toHaveBeenCalled();
  });

  it("lỗi tải danh mục hiện thông báo và Thử lại gọi reload", async () => {
    const api = makeApi({ list: vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValue({ items: catalogItems }) });
    render(<HqAgencyCatalogTab currentUser={null} canEdit api={api} />);
    expect(await screen.findByText("Không tải được danh mục đại lý.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await screen.findByText("FC LOGISTICS");
    expect(api.list).toHaveBeenCalledTimes(2);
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
