import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import DeclarationsListTab from "@/components/declarations/DeclarationsListTab.jsx";
import { computeKPI, loadRuleCollection } from "@/lib/rules.js";
import { RULES_KEY, TEAM_KEY } from "@/lib/store.js";
import { resetStorageClientForTests, updateCachedItem } from "@/lib/storageClient.js";

// Test tab Danh sách tờ khai mới (design 7.1, task C3). Mock đúng ranh giới mạng: client
// declarationsApi — tab phải đi qua useDeclarationsPage, một request khi mount, không bao giờ
// gọi legacy decl_rows_v1 (không fetch nào khác ngoài getPage của client).

const { getPage, getSyncStatus } = vi.hoisted(() => ({ getPage: vi.fn(), getSyncStatus: vi.fn() }));

vi.mock("../src/components/declarations/declarationsApi.js", () => ({
  createDeclarationsApi: () => ({
    getPage,
    getDetail: vi.fn(),
    bulk: vi.fn(),
    patchLicenses: vi.fn(),
    review: vi.fn(),
    unreview: vi.fn(),
    deleteRows: vi.fn(),
    restoreRows: vi.fn(),
    getSyncStatus,
    runSync: vi.fn(),
  }),
}));

const makeRow = (overrides = {}) => ({
  so_tk: "309247361200",
  branch: "HCM",
  key: "309247361200_HCM",
  declared_at: "2026-12-04",
  date: "2026-12-04",
  mst: "2601016417",
  company_name: "CÔNG TY TNHH SJG VINA",
  customs_type_code: "E42",
  item_count: 50,
  license_count: 1,
  co_line_count: 0,
  staff_name_snapshot: "Đỗ Thị Lan",
  team_name_snapshot: "Tổ 3",
  reviewed: true,
  ...overrides,
});

const makePage = (overrides = {}) => ({
  ok: true,
  period: { from: "2026-12-01", to: "2026-12-31", ignored: false },
  total: 2,
  page: 1,
  pageSize: 50,
  rows: [makeRow(), makeRow({ key: "b_HCM", so_tk: "108888278440", declared_at: "2026-12-03", date: "2026-12-03" })],
  strip: { total: 2761, noStaff: 24, noTeam: 0, stale: 12, late: 14, unreviewed: 310 },
  options: {
    staff: ["Đỗ Thị Lan"],
    teams: ["Tổ 3"],
    types: ["E42"],
    offices: [
      { code: "18A3", name: "HQ Bắc Ninh" },
      { code: "99ZZ", name: "99ZZ" },
    ],
  },
  ...overrides,
});

const ACCESS_STAFF = {
  canViewList: true,
  canEditRows: true,
  canHardDelete: false,
  canUploadFile: true,
  canSyncEcus: false,
  canViewHistory: true,
  canViewAllHistory: false,
  canManageSources: false,
  canManageAlerts: false,
  canReviewRows: true,
  visibleTabs: ["list", "import", "history"],
};

const ACCESS_GUEST = {
  ...ACCESS_STAFF,
  canEditRows: false,
  canReviewRows: false,
  canUploadFile: false,
  visibleTabs: ["list"],
};

const renderTab = (props = {}) =>
  render(
    <DeclarationsListTab
      access={ACCESS_STAFF}
      refreshToken={0}
      canOpenImport
      onOpenImport={vi.fn()}
      {...props}
    />,
  );

beforeEach(() => {
  getPage.mockReset();
  getPage.mockImplementation(() => Promise.resolve(makePage()));
  window.history.replaceState(null, "", "/?tab=import&sub=list");
});

afterEach(() => {
  cleanup();
});

describe("DeclarationsListTab — tải trang", () => {
  it("giữ yêu cầu mở tờ từ gợi ý trong lúc máy chủ đang xác minh quyền", async () => {
    window.history.replaceState(null, "", "/?tab=import&importTab=list&payers=1&payerNo=100000000123");
    const view = renderTab({access:ACCESS_GUEST,signedIn:false});
    expect(screen.queryByRole("dialog", {name:"Xác nhận bên thuê"})).toBeNull();
    view.rerender(<DeclarationsListTab access={ACCESS_STAFF} signedIn />);
    const dialog = await screen.findByRole("dialog", {name:"Xác nhận bên thuê"});
    expect(screen.getByLabelText("Tìm tờ chờ xác nhận").value).toBe("100000000123");
    fireEvent.keyDown(dialog,{key:"Escape",code:"Escape"});
    await waitFor(()=>expect(window.location.search).not.toContain("payerNo"));
  });
  it("liên kết bên thuê mở đúng hộp thoại rồi bỏ dấu mở khi đóng, giữ bộ lọc", async () => {
    window.history.replaceState(null, "", "/?tab=import&importTab=list&payers=1&payerMst=0999000021&type=A11");
    renderTab();
    const dialog = await screen.findByRole("dialog", {name:"Xác nhận bên thuê"});
    fireEvent.keyDown(dialog, {key:"Escape",code:"Escape"});
    await waitFor(()=>expect(window.location.search).not.toContain("payers="));
    expect(window.location.search).not.toContain("payerMst");
    expect(window.location.search).toContain("type=A11");
  });
  it("khách không mở được bên thuê bằng đường dẫn trực tiếp", async () => {
    window.history.replaceState(null, "", "/?tab=import&importTab=list&payers=1");
    renderTab({access:ACCESS_GUEST,signedIn:false});
    await waitFor(()=>expect(getPage).toHaveBeenCalled());
    expect(screen.queryByRole("dialog", {name:"Xác nhận bên thuê"})).toBeNull();
  });
  it("mount gọi đúng một request getPage và không request nào cho decl_rows_v1", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    expect(getPage).toHaveBeenCalledTimes(1);
    const legacyCalls = fetchSpy.mock.calls.filter(([url]) => String(url).includes("decl_rows"));
    expect(legacyCalls.length).toBe(0);
    fetchSpy.mockRestore();
  });

  it("đang tải: có skeleton rows, không có câu empty nào", async () => {
    getPage.mockImplementation(() => new Promise(() => {}));
    const { container } = renderTab();
    await waitFor(() => {
      expect(container.querySelectorAll("[data-testid='decl-skeleton-row']").length).toBe(10);
    });
    expect(screen.queryByText(/chưa có tờ khai/)).toBeNull();
    expect(screen.queryByText(/khớp bộ lọc/)).toBeNull();
  });

  it("tải xong hiện hàng dữ liệu", async () => {
    renderTab();
    await waitFor(() => expect(screen.getByText("04/12/2026")).toBeTruthy());
    expect(screen.getAllByText("CÔNG TY TNHH SJG VINA").length).toBeGreaterThan(0);
  });
});

describe("DeclarationsListTab — dải số", () => {
  it("tab Danh sách không tự render dòng đồng bộ — đã nâng lên hàng tab workspace (R5.3: thu gọn phía trên bảng)", async () => {
    getSyncStatus.mockResolvedValue({ ok: true, supported: true, enabled: false, running: false, health: "off" });
    renderTab();
    await waitFor(() => expect(screen.getByRole("button", { name: "Lọc: chưa gán nhân viên" })).toBeTruthy());
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText(/Đồng bộ tự động đang tắt\./)).toBeNull();
  });

  it("số lớn hơn 0 là nút toggle với accessible name 'Lọc: …' và aria-pressed", async () => {
    renderTab();
    await waitFor(() => expect(screen.getByRole("button", { name: "Lọc: chưa gán nhân viên" })).toBeTruthy());
    const button = screen.getByRole("button", { name: "Lọc: chưa gán nhân viên" });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: "Lọc: về muộn" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lọc: cần đối chiếu" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lọc: chưa rà soát" })).toBeTruthy();
  });

  it("số 0 là text thường không phải nút", async () => {
    renderTab();
    await waitFor(() => expect(screen.getByRole("button", { name: "Lọc: về muộn" })).toBeTruthy());
    // noTeam = 0 trong fixture: không có nút 'Lọc: chưa gán tổ' nhưng vẫn thấy chữ
    expect(screen.queryByRole("button", { name: "Lọc: chưa gán tổ" })).toBeNull();
    expect(screen.getByText(/chưa gán tổ/)).toBeTruthy();
  });

  it("bấm một số đặt flag vào URL và gọi request mới", async () => {
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Lọc: chưa gán nhân viên" }));
    await waitFor(() => expect(window.location.search).toContain("flags=noStaff"));
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2));
    expect(getPage.mock.calls[1][0].flags).toContain("noStaff");
  });

  it("bấm lại nút đang bật gỡ flag khỏi URL", async () => {
    window.history.replaceState(null, "", "/?tab=import&flags=noStaff");
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    const button = screen.getByRole("button", { name: "Lọc: chưa gán nhân viên" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button);
    await waitFor(() => expect(window.location.search).not.toContain("flags=noStaff"));
  });
});

describe("DeclarationsListTab — nút tháng", () => {
  it("Tháng trước đặt month vào URL và tải lại", async () => {
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Tháng trước" }));
    await waitFor(() => expect(window.location.search).toMatch(/month=\d{4}-\d{2}/));
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2));
  });

  it("đang ở tháng hiện tại: nút Tháng sau bị khóa", async () => {
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    const next = screen.getByRole("button", { name: "Tháng sau" });
    expect(next.disabled).toBe(true);
  });

  it("ở tháng quá khứ: Tháng sau mở và bấm tiến một tháng", async () => {
    window.history.replaceState(null, "", "/?tab=import&month=2026-10");
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    const next = screen.getByRole("button", { name: "Tháng sau" });
    expect(next.disabled).toBe(false);
    fireEvent.click(next);
    await waitFor(() => expect(window.location.search).toContain("month=2026-11"));
  });
});

describe("DeclarationsListTab — chọn kỳ (tuần/tháng/quý/năm/khoảng ngày)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 7, 9, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const openPicker = async () => {
    fireEvent.click(screen.getByRole("button", { name: /^Chọn kỳ/ }));
    // vitest.setup.js mock Popover thành div (Radix thật mang role="dialog" + aria-label "Chọn kỳ").
    const content = await screen.findByTestId("mock-popover-content");
    expect(content.getAttribute("aria-label")).toBe("Chọn kỳ");
    return within(content);
  };

  it("nút kỳ hiện nhãn tháng đang xem và mở danh sách lọc nhanh", async () => {
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: /^Chọn kỳ/ }).textContent).toContain("Tháng 12/2026");
    const picker = await openPicker();
    for (const label of ["Tháng này", "Tháng trước", "Quý này", "Quý trước", "Năm nay", "Năm trước", "Tất cả"]) {
      expect(picker.getByRole("button", { name: label })).toBeTruthy();
    }
    expect(picker.getByRole("button", { name: "Tháng này" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("chọn Quý này: URL thành khoảng ngày của quý, nhãn Quý 4/2026, mũi tên đi theo quý", async () => {
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    const picker = await openPicker();
    fireEvent.click(picker.getByRole("button", { name: "Quý này" }));
    await waitFor(() => expect(window.location.search).toContain("range=custom"));
    expect(window.location.search).toContain("from=2026-10-01");
    expect(window.location.search).toContain("to=2026-12-31");
    await waitFor(() => expect(screen.getByRole("button", { name: /^Chọn kỳ/ }).textContent).toContain("Quý 4/2026"));
    expect(screen.getByRole("button", { name: "Quý sau" }).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Quý trước" }));
    await waitFor(() => expect(window.location.search).toContain("from=2026-07-01"));
    expect(window.location.search).toContain("to=2026-09-30");
  });

  it("chọn Tất cả: range=all, nhãn Mọi thời gian, không còn mũi tên", async () => {
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    const picker = await openPicker();
    fireEvent.click(picker.getByRole("button", { name: "Tất cả" }));
    await waitFor(() => expect(window.location.search).toContain("range=all"));
    await waitFor(() => expect(screen.getByRole("button", { name: /^Chọn kỳ/ }).textContent).toContain("Mọi thời gian"));
    expect(screen.queryByRole("button", { name: "Tháng trước" })).toBeNull();
  });

  it("mở link range=all (thông báo về muộn): nhãn là Mọi thời gian, không phải tháng hiện tại", async () => {
    window.history.replaceState(null, "", "/?tab=import&importTab=list&range=all&flags=late");
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: /^Chọn kỳ/ }).textContent).toContain("Mọi thời gian");
  });

  it("khoảng ngày tự chọn: Áp dụng ghi from/to, nhãn dd/mm/yyyy – dd/mm/yyyy", async () => {
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    const picker = await openPicker();
    fireEvent.change(picker.getByLabelText("Từ ngày"), { target: { value: "2026-11-03" } });
    fireEvent.change(picker.getByLabelText("Đến ngày"), { target: { value: "2026-11-20" } });
    fireEvent.click(picker.getByRole("button", { name: "Áp dụng khoảng ngày" }));
    await waitFor(() => expect(window.location.search).toContain("from=2026-11-03"));
    expect(window.location.search).toContain("to=2026-11-20");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^Chọn kỳ/ }).textContent).toContain("03/11/2026 – 20/11/2026"),
    );
  });

  it("khoảng ngày sai: báo lỗi cạnh ô, không đổi URL", async () => {
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    const picker = await openPicker();
    fireEvent.change(picker.getByLabelText("Từ ngày"), { target: { value: "2026-11-20" } });
    fireEvent.change(picker.getByLabelText("Đến ngày"), { target: { value: "2026-11-03" } });
    fireEvent.click(picker.getByRole("button", { name: "Áp dụng khoảng ngày" }));
    expect(picker.getByText("Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.")).toBeTruthy();
    expect(window.location.search).not.toContain("range=custom");
  });
});

describe("DeclarationsListTab — tìm số tờ khai bỏ qua kỳ", () => {
  it("máy chủ báo period.ignored: hiện câu Đang tìm trong mọi thời gian", async () => {
    getPage.mockImplementation(() =>
      Promise.resolve(makePage({ period: { from: "2026-12-01", to: "2026-12-31", ignored: true } })),
    );
    window.history.replaceState(null, "", "/?tab=import&q=309247");
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Đang tìm trong mọi thời gian.")).toBeTruthy();
  });

  it("tìm trong kỳ bình thường: không có câu đó", async () => {
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("Đang tìm trong mọi thời gian.")).toBeNull();
  });
});

describe("DeclarationsListTab — toolbar", () => {
  it("gõ tìm kiếm đặt q vào URL (sau debounce)", async () => {
    renderTab();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText(/Tìm số tờ khai/), { target: { value: "3092" } });
    await waitFor(() => expect(window.location.search).toContain("q=3092"), { timeout: 1500 });
  });

  it("chọn nhân viên đặt staff vào URL và tải lại", async () => {
    renderTab();
    await waitFor(() => expect(screen.getByText("04/12/2026")).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Nhân viên"), { target: { value: "Đỗ Thị Lan" } });
    await waitFor(() => expect(window.location.search).toContain("staff="));
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2));
  });

  it("chọn loại Nhập khẩu/Xuất khẩu đặt kind vào URL", async () => {
    renderTab();
    await waitFor(() => expect(screen.getByText("04/12/2026")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    fireEvent.change(screen.getByLabelText("Nhập và xuất"), { target: { value: "export" } });
    await waitFor(() => expect(window.location.search).toContain("kind=export"));
  });

  it("nhân viên ở ngoài; tổ, loại hình, chi cục và nhập/xuất nằm trong Bộ lọc", async () => {
    renderTab();
    await waitFor(() => expect(screen.getByText("04/12/2026")).toBeTruthy());
    expect(screen.getByLabelText("Nhân viên")).toBeTruthy();
    expect(screen.queryByLabelText("Tổ")).toBeNull();
    expect(screen.queryByLabelText("Loại hình")).toBeNull();
    expect(screen.queryByLabelText("Cơ quan hải quan")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    expect(screen.getByLabelText("Tổ")).toBeTruthy();
    expect(screen.getByLabelText("Loại hình")).toBeTruthy();
    expect(screen.getByLabelText("Cơ quan hải quan")).toBeTruthy();
    expect(screen.getByLabelText("Nhập và xuất")).toBeTruthy();
  });
});

describe("DeclarationsListTab — lọc chi cục hq (spec hq-office-stats)", () => {
  it("select Cơ quan hải quan: nhãn mã · tên hiển thị; chi cục chưa có trong danh mục chỉ hiện mã", async () => {
    renderTab();
    await waitFor(() => expect(screen.getByText("04/12/2026")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    const select = screen.getByLabelText("Cơ quan hải quan");
    const labels = [...select.querySelectorAll("option")].map((option) => option.textContent);
    expect(labels).toContain("18A3 · HQ Bắc Ninh");
    expect(labels).toContain("99ZZ");
    expect(labels).not.toContain("99ZZ · 99ZZ");
  });

  it("có lựa chọn Chưa rõ chi cục trỏ tới __none__", async () => {
    renderTab();
    await waitFor(() => expect(screen.getByText("04/12/2026")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    const select = screen.getByLabelText("Cơ quan hải quan");
    const option = [...select.querySelectorAll("option")].find((entry) => entry.textContent === "Chưa rõ chi cục");
    expect(option).toBeTruthy();
    expect(option.value).toBe("__none__");
  });

  it("chọn chi cục đặt hq vào URL và tải lại", async () => {
    renderTab();
    await waitFor(() => expect(screen.getByText("04/12/2026")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    fireEvent.change(screen.getByLabelText("Cơ quan hải quan"), { target: { value: "18A3" } });
    await waitFor(() => expect(window.location.search).toContain("hq=18A3"));
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2));
  });

  it("mở deep link hq=18A3: thẻ 18A3 và select trong Bộ lọc hiện đúng chi cục", async () => {
    window.history.replaceState(null, "", "/?tab=import&sub=list&hq=18A3");
    renderTab();
    await waitFor(() => expect(screen.getByText("04/12/2026")).toBeTruthy());
    expect(screen.getByRole("button", { name: "Bộ lọc · 1" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Bỏ lọc 18A3" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc · 1" }));
    expect(screen.getByLabelText("Cơ quan hải quan").value).toBe("18A3");
  });

  it("mở deep link hq=__none__: select hiện Chưa rõ chi cục", async () => {
    window.history.replaceState(null, "", "/?tab=import&sub=list&hq=__none__");
    renderTab();
    await waitFor(() => expect(screen.getByText("04/12/2026")).toBeTruthy());
    expect(screen.getByRole("button", { name: "Bỏ lọc Chưa rõ chi cục" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc · 1" }));
    expect(screen.getByLabelText("Cơ quan hải quan").value).toBe("__none__");
  });

  it("thẻ lọc bỏ một điều kiện; Xoá bộ lọc trên hàng chỉ gỡ điều kiện trong nút Bộ lọc", async () => {
    window.history.replaceState(null, "", "/?tab=import&sub=list&hq=18A3&team=T%E1%BB%95%203&staff=%C4%90%E1%BB%97%20Th%E1%BB%8B%20Lan");
    renderTab();
    await waitFor(() => expect(screen.getByText("04/12/2026")).toBeTruthy());
    expect(screen.getByRole("button", { name: "Bộ lọc · 2" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Bỏ lọc 18A3" }));
    await waitFor(() => expect(window.location.search).not.toContain("hq="));
    expect(window.location.search).toContain("team=");
    expect(window.location.search).toContain("staff=");
    fireEvent.click(screen.getByRole("button", { name: "Xoá bộ lọc" }));
    await waitFor(() => expect(window.location.search).not.toContain("team="));
    expect(window.location.search).toContain("staff=");
  });

  it("Xoá bộ lọc ở bảng trống gỡ cả hq và nhân viên khỏi URL", async () => {
    getPage.mockImplementation(() => Promise.resolve(makePage({ rows: [], total: 0 })));
    window.history.replaceState(null, "", "/?tab=import&sub=list&hq=18A3&staff=%C4%90%E1%BB%97");
    renderTab();
    await waitFor(() => expect(screen.getByText(/khớp bộ lọc/)).toBeTruthy());
    const emptyPanel = screen.getByText(/khớp bộ lọc/).closest("div");
    fireEvent.click(within(emptyPanel).getByRole("button", { name: "Xoá bộ lọc" }));
    await waitFor(() => expect(window.location.search).not.toContain("hq="));
    expect(window.location.search).not.toContain("staff=");
  });
});

describe("DeclarationsListTab — empty states và quyền khách", () => {
  it("tháng không có tờ khai và không lọc: empty month với hai nút", async () => {
    getPage.mockImplementation(() => Promise.resolve(makePage({ rows: [], total: 0 })));
    renderTab();
    await waitFor(() => expect(screen.getByText(/chưa có tờ khai/)).toBeTruthy());
    expect(screen.getByRole("button", { name: "Xem tháng trước" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Nhập dữ liệu" })).toBeTruthy();
  });

  it("có bộ lọc mà không khớp: empty filtered với nút Xoá bộ lọc xoá URL filter", async () => {
    getPage.mockImplementation(() => Promise.resolve(makePage({ rows: [], total: 0 })));
    window.history.replaceState(null, "", "/?tab=import&q=zzzz");
    renderTab();
    await waitFor(() => expect(screen.getByText(/khớp bộ lọc/)).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Xoá bộ lọc" }));
    await waitFor(() => expect(window.location.search).not.toContain("q=zzzz"));
  });

  it("khách không thấy cột checkbox", async () => {
    renderTab({ access: ACCESS_GUEST });
    await waitFor(() => expect(screen.getByText("04/12/2026")).toBeTruthy());
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("người có quyền edit thấy checkbox", async () => {
    renderTab();
    await waitFor(() => expect(screen.getByText("04/12/2026")).toBeTruthy());
    expect(screen.getAllByRole("checkbox").length).toBeGreaterThan(0);
  });
});

describe("DeclarationsListTab — điểm KPI theo bộ quy tắc mới nhất", () => {
  // Lỗi thật (D2): mở thẳng trang Tờ khai khi bộ quy tắc chưa kịp tải về → bảng chốt bộ quy tắc
  // mặc định cho tới khi rời trang, trong khi panel chi tiết đọc bộ quy tắc thật (0,5 ≠ 0,4).
  afterEach(() => {
    resetStorageClientForTests();
  });

  it("bộ quy tắc tải về sau khi bảng đã hiện: ô Điểm tính lại theo bộ quy tắc đó", async () => {
    resetStorageClientForTests();
    getPage.mockImplementation(() =>
      Promise.resolve(
        makePage({
          total: 1,
          rows: [makeRow({ customs_type_code: "E52", loai_hinh: "E52", loaiHinh: "E52", item_count: 2, num_items: 2, license_count: 0 })],
        }),
      ),
    );
    renderTab();
    const rowBefore = (await screen.findByText("309247361200")).closest("tr");
    const defaults = loadRuleCollection();
    const defaultRule = defaults.sets.find((set) => set.id === defaults.activeId) ?? defaults.sets[0];
    const before = computeKPI({ loaiHinh: "E52", num_items: 2 }, defaultRule);

    const collection = JSON.parse(JSON.stringify(defaults));
    const rule = collection.sets.find((set) => set.id === collection.activeId) ?? collection.sets[0];
    const group = Object.values(rule.groups).find((entry) => entry.codes.includes("E52"));
    group.base = 3;
    group.perItem = 1;
    group.tiers = [];
    expect(before).not.toBe(5);
    expect(within(rowBefore).queryByText("5,0")).toBeNull();

    act(() => {
      updateCachedItem(RULES_KEY, collection);
    });

    await waitFor(() => {
      const row = screen.getByText("309247361200").closest("tr");
      expect(within(row).getByText("5,0")).toBeInTheDocument();
    });
  });
});


describe("DeclarationsListTab — tờ khai của quản lý chỉ đếm số tờ (design 4.3)", () => {
  // Roster: Đỗ Thị Lan ở Tổ 3 tới hết 03/12/2026, sang Ban quản lý (kind management) từ 04/12/2026.
  // Tờ khai ngày 04/12 (đang làm quản lý) → điểm 0; tờ khai ngày 03/12 (còn ở Tổ 3) → điểm thường.
  const ROSTER = {
    version: 1,
    teams: [
      { id: "team-ban-quan-ly", name: "Ban quản lý", kind: "management", members: [{ id: "lan", name: "Đỗ Thị Lan" }] },
      { id: "team-t3", name: "Tổ 3", members: [] },
    ],
    memberships: [
      { memberId: "lan", teamId: "team-t3", from: null, to: "2026-12-03" },
      { memberId: "lan", teamId: "team-ban-quan-ly", from: "2026-12-04", to: null },
    ],
  };

  afterEach(() => {
    resetStorageClientForTests();
  });

  // Hai dòng A11 (2 mục hàng) chấm 0,6 điểm theo luật mặc định — đủ để phân biệt với 0,0.
  const scoringRows = [
    makeRow({ customs_type_code: "A11", loai_hinh: "A11", loaiHinh: "A11", num_items: 2, item_count: 2 }),
    makeRow({
      key: "b_HCM",
      so_tk: "108888278440",
      declared_at: "2026-12-03",
      date: "2026-12-03",
      customs_type_code: "A11",
      loai_hinh: "A11",
      loaiHinh: "A11",
      num_items: 2,
      item_count: 2,
    }),
  ];

  it("dòng của quản lý đúng ngày quản lý hiện điểm 0,0; dòng trước khi lên quản lý giữ điểm thường", async () => {
    resetStorageClientForTests();
    updateCachedItem(TEAM_KEY, ROSTER);
    getPage.mockImplementation(() => Promise.resolve(makePage({ rows: scoringRows })));
    renderTab();

    const managerRow = (await screen.findByText("309247361200")).closest("tr");
    expect(within(managerRow).getByText("0,0")).toBeInTheDocument();
    expect(within(managerRow).queryByText("0,6")).toBeNull();

    const normalRow = screen.getByText("108888278440").closest("tr");
    expect(within(normalRow).getByText("0,6")).toBeInTheDocument();
  });

  it("không seed roster quản lý: cả hai dòng đều tính điểm thường (đối chứng)", async () => {
    resetStorageClientForTests();
    getPage.mockImplementation(() => Promise.resolve(makePage({ rows: scoringRows })));
    renderTab();

    const managerRow = (await screen.findByText("309247361200")).closest("tr");
    expect(within(managerRow).getByText("0,6")).toBeInTheDocument();
  });
});
