import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as requests from "@/lib/v4WriteRequest.js";

// Mock đúng boundary API của tab: overview tải bảng, detail tải panel. Không mock component con.
const getOverviewMock = vi.hoisted(() => vi.fn());
const getDetailMock = vi.hoisted(() => vi.fn());

vi.mock("@/components/mst-periods/mstPeriodsApi.js", () => ({
  createMstPeriodsApi: () => ({
    getOverview: getOverviewMock,
    getDetail: getDetailMock,
  }),
}));

import MstPeriodsTab from "@/components/mst-periods/MstPeriodsTab.jsx";

const MST = "0101234567";

const OVERVIEW_ITEM = {
  mst: MST,
  company: "Công ty Playwright",
  state: "partial",
  missing: "export",
  current: {
    effective_from: "2026-07-15",
    effective_to: "",
    person_import: "Lê Thị Mai",
    person_export: "",
    team: "Tổ 2",
  },
  latest: {
    effective_from: "2026-07-15",
    effective_to: "",
    person_import: "Lê Thị Mai",
    person_export: "",
    team: "Tổ 2",
  },
  periodCount: 2,
  origin: "manual",
  lastChangedAt: "2026-07-20T08:00:00.000Z",
  lastChangedBy: "admin",
  agency: null,
  declarations: { total: 9, unassigned: 0, firstDate: "2026-01-05", lastDate: "2026-07-20" },
};

const DETAIL = {
  mst: MST,
  company: "Công ty Playwright",
  state: "partial",
  missing: "export",
  periods: [
    {
      mst: MST,
      company: "Công ty Playwright",
      person_import: "Lê Thị Mai",
      person_export: "",
      team: "Tổ 2",
      effective_from: "2026-07-15",
      effective_to: "",
      status: "partial",
      origin: "manual",
      declarations: { total: 4, unassigned: 1, mismatch: 0 },
    },
    {
      mst: MST,
      company: "Công ty Playwright",
      person_import: "Nguyễn Thị Hương",
      person_export: "Trần Văn Minh",
      team: "Tổ 1",
      effective_from: "2026-01-01",
      effective_to: "2026-06-30",
      status: "assigned",
      origin: "manual",
      declarations: { total: 2, unassigned: 0, mismatch: 0 },
    },
  ],
  gaps: [{ from: "2026-07-01", to: "2026-07-14", declarations: 3 }],
  agency: null,
  suggested: { agency: null, company: "Công ty Playwright" },
  history: [
    {
      id: "mst-evt-2",
      mst: MST,
      field: "person_import",
      from: "",
      to: "Lê Thị Mai",
      actor: "admin",
      timestamp: "2026-07-20T09:12:00.000Z",
      type: "update",
      rowKey: `${MST}__2026-07-15__`,
    },
    {
      id: "mst-evt-1",
      mst: MST,
      field: "origin",
      from: "",
      to: "import:file",
      actor: "import-job",
      timestamp: "2026-01-03T02:00:00.000Z",
      type: "create",
      rowKey: `${MST}__2026-01-01__2026-06-30`,
    },
  ],
};

const buildOverview = () => ({
  items: [OVERVIEW_ITEM],
  counts: { total: 1, assigned: 0, partial: 1, pending: 0, expired: 0, conflict: 0 },
  unassignedDeclarations: 0,
  unknownTaxCodes: 0,
  today: "2026-11-28",
});

const setUrl = (url) => {
  window.history.replaceState({}, "", url);
};

const searchParams = () => new URLSearchParams(window.location.search);

beforeEach(() => {
  setUrl("/?tab=mst-hq");
  getOverviewMock.mockReset();
  getDetailMock.mockReset();
  getOverviewMock.mockResolvedValue(buildOverview());
  getDetailMock.mockResolvedValue(DETAIL);
});

afterEach(cleanup);

const renderTab = (props = {}) => render(<MstPeriodsTab currentUser={{ username: "admin" }} canEdit {...props} />);

const findRow = () => screen.findByRole("row", { name: new RegExp(MST) });

describe("MstDetailPanel — panel chi tiết MST (D3)", () => {
  it.each([false, true])("lưu Chỉ dịch vụ cập nhật bảng và hồ sơ rỗng giai đoạn, tải lại bị lỗi = %s", async (retry) => {
    const user = userEvent.setup();
    const before = { role: "direct", revision: "1", effectiveFrom: "2026-11-28", opensDeclarations: true, handlesServices: true };
    const after = { ...before, revision: "2", opensDeclarations: false };
    const request = vi.spyOn(requests, "requestV4Json").mockImplementation(async (method, url) => {
      if (url !== "/api/v4/mst-roles/" + MST) throw new Error("Ngoài hồ sơ vai trò");
      const current = method === "PUT" ? after : before;
      return { taxCode: MST, today: before.effectiveFrom, current, canManage: true, history: [current], agencies: [] };
    });
    const empty = { ...DETAIL, state: "pending", missing: null, periods: [], gaps: [] };
    getDetailMock.mockResolvedValueOnce(empty).mockResolvedValue({ ...empty, state: "not_required" });
    getOverviewMock.mockResolvedValueOnce(buildOverview());
    if (retry) getOverviewMock.mockRejectedValueOnce(new Error("Mất kết nối"));
    getOverviewMock.mockResolvedValue({
      ...buildOverview(),
      items: [{ ...OVERVIEW_ITEM, current: null, latest: null, periodCount: 0, state: "not_required", declarations: { total: 0 } }],
      counts: { total: 1, not_required: 1 },
    });
    try {
      renderTab();
      await user.click(await screen.findByRole("checkbox", { name: "Chọn " + MST }));
      await user.click(await findRow());
      const dialog = within(await screen.findByRole("dialog", { name: new RegExp(MST) }));
      await user.click(await dialog.findByRole("tab", { name: "Vai trò và đại lý" }));
      await user.click(await dialog.findByRole("button", { name: "Sửa vai trò" }));
      await user.click(dialog.getByLabelText("Mở tờ khai"));
      await user.click(dialog.getByRole("button", { name: "Lưu vai trò" }));
      expect(await dialog.findByText("Không cần gán")).toBeTruthy();
      expect(dialog.getByText(/Đã lưu vai trò từ ngày/)).toBeTruthy();
      expect(dialog.queryByRole("button", { name: "Chuyển giao" })).toBeNull();
      expect(dialog.queryByRole("button", { name: "Áp dụng lại cho tờ khai" })).toBeNull();
      await user.click(dialog.getByRole("button", { name: "Đóng" }));
      if (retry) {
        const reload = await screen.findByRole("button", { name: "Tải lại" });
        expect(screen.queryByRole("row", { name: new RegExp(MST) })).toBeNull();
        await user.click(reload);
      }
      expect(await screen.findByRole("button", { name: "Lọc: Không cần gán, 1 MST" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Gán nhân viên" })).toBeNull();
      expect(within(await findRow()).queryByText("Từ đầu")).toBeNull();
    } finally {
      request.mockRestore();
    }
  });

  it.each([false, true])("MST chỉ dịch vụ có tờ khai hiện cảnh báo và giữ lịch sử chỉ đọc, quyền sửa %s", async (canEdit) => {
    setUrl(`/?tab=mst-hq&mst=${MST}`);
    getDetailMock.mockResolvedValue({ ...DETAIL, state: "review", missing: null });
    renderTab({ canEdit, currentUser: null });
    const dialog = within(await screen.findByRole("dialog", { name: new RegExp(MST) }));
    expect(await dialog.findByText("Cần kiểm tra")).toBeTruthy();
    expect(dialog.getByText(/chỉ làm dịch vụ nhưng đã có tờ khai/i)).toBeTruthy();
    const link = dialog.getByRole("link", { name: "Tìm tờ khai theo MST" });
    const params = new URL(link.href).searchParams;
    expect(params.get("tab")).toBe("import");
    expect(params.get("q")).toBe(MST);
    expect(params.get("range")).toBe("all");
    expect(dialog.getAllByTestId("mst-period-block")).toHaveLength(2);
    expect(dialog.queryByRole("button", { name: "Gán cho MST" })).toBeNull();
    expect(dialog.queryAllByRole("button", { name: "Sửa giai đoạn" })).toHaveLength(0);
    expect(dialog.queryByRole("button", { name: "Kết thúc giai đoạn" })).toBeNull();
    expect(dialog.queryByRole("button", { name: "Xóa giai đoạn" })).toBeNull();
  });

  it("bấm vào hàng → panel hiện MST, công ty, trạng thái; URL có mst=", async () => {
    const user = userEvent.setup();
    renderTab();
    const row = await findRow();

    await user.click(row);

    expect(searchParams().get("mst")).toBe(MST);
    expect(getDetailMock).toHaveBeenCalledWith(MST);
    const dialog = await screen.findByRole("dialog", { name: new RegExp(MST) });
    expect(within(dialog).getByRole("button", { name: "Đóng" })).toBeTruthy();
    expect(await within(dialog).findByText("Công ty Playwright")).toBeTruthy();
    expect(await within(dialog).findByText("Thiếu người xuất")).toBeTruthy();
  });

  it("mở trang với ?mst= sẵn trong URL → panel mở ngay sau khi detail tải", async () => {
    setUrl(`/?tab=mst-hq&mst=${MST}`);
    renderTab();

    const dialog = await screen.findByRole("dialog", { name: new RegExp(MST) });
    expect(await within(dialog).findByText("Công ty Playwright")).toBeTruthy();
    expect(getDetailMock).toHaveBeenCalledWith(MST);
  });

  it("detail có P2 rồi P1 → hai khối giai đoạn đúng thứ tự với range text", async () => {
    setUrl(`/?tab=mst-hq&mst=${MST}`);
    renderTab();

    const dialog = await screen.findByRole("dialog", { name: new RegExp(MST) });
    await within(dialog).findByText("15/07/2026 → nay");

    const blocks = within(dialog).getAllByTestId("mst-period-block");
    expect(blocks).toHaveLength(2);
    expect(blocks[0].textContent).toContain("15/07/2026 → nay");
    expect(blocks[1].textContent).toContain("01/01/2026 → 30/06/2026");
    expect(within(blocks[0]).getByText("Đang áp dụng")).toBeTruthy();
    expect(within(blocks[0]).getByText("Lê Thị Mai")).toBeTruthy();
    expect(within(blocks[1]).queryByText("Đang áp dụng")).toBeNull();

    // D4/D5 đã nối các action ghi; action re-apply của D5 dùng được ngay (luồng của nó ở tests/mstReapplyDialog.test.jsx).
    expect(within(dialog).getByRole("button", { name: "Chuyển giao" })).toBeEnabled();
    expect(within(dialog).getAllByRole("button", { name: "Sửa giai đoạn" })).toHaveLength(2);
    expect(within(dialog).getAllByRole("button", { name: "Kết thúc giai đoạn" })).toHaveLength(1);
    expect(within(dialog).getAllByRole("button", { name: "Xóa giai đoạn" })).toHaveLength(2);
    expect(within(dialog).getByRole("button", { name: "Áp dụng lại cho tờ khai" })).toBeEnabled();
  });

  it("detail có gap → hiện đúng câu khoảng trống do server tính", async () => {
    setUrl(`/?tab=mst-hq&mst=${MST}`);
    renderTab();

    const dialog = await screen.findByRole("dialog", { name: new RegExp(MST) });
    expect(
      await within(dialog).findByText("Không có người phụ trách: 01/07/2026 → 14/07/2026, 3 tờ khai"),
    ).toBeTruthy();
  });

  it("giai đoạn chưa tới ngày áp dụng được đánh dấu riêng", async () => {
    const future = { ...DETAIL.periods[0], effective_from: "2026-12-01" };
    getDetailMock.mockResolvedValue({ ...DETAIL, periods: [future, ...DETAIL.periods] });
    setUrl(`/?tab=mst-hq&mst=${MST}`);
    renderTab();
    const dialog = within(await screen.findByRole("dialog", { name: new RegExp(MST) }));
    expect(await dialog.findByText("Chờ hiệu lực")).toBeTruthy();
    const blocks = dialog.getAllByTestId("mst-period-block");
    expect(within(blocks[0]).getByText("Từ 01/12/2026")).toBeTruthy();
    expect(within(blocks[0]).queryByText("Đang áp dụng")).toBeNull();
    expect(within(blocks[1]).getByText("Đang áp dụng")).toBeTruthy();
  });

  it("quay lại từ hồ sơ bên thuê về tab vai trò và đọc lại tên bên thuê", async () => {
    const user = userEvent.setup();
    const agency = { taxCode: "0103440965", name: "G&B" };
    const relation = { role: "via_agency", revision: "1", effectiveFrom: "2026-11-28",
      agencyTaxCode: agency.taxCode, agencyName: agency.name, opensDeclarations: true, handlesServices: true };
    const request = vi.spyOn(requests, "requestV4Json").mockImplementation(async (method, url) => {
      if (method === "GET" && url === "/api/v4/mst-roles/" + MST) {
        return { taxCode: MST, today: relation.effectiveFrom, current: relation, history: [relation], agencies: [] };
      }
      if (method === "GET" && url === "/api/v4/mst-roles/" + agency.taxCode) {
        return { taxCode: agency.taxCode, today: relation.effectiveFrom, current: null, history: [], agencies: [] };
      }
      throw new Error("Ngoài hồ sơ vai trò");
    });
    try {
      setUrl(`/?tab=mst-hq&mst=${MST}&mstView=profile`);
      renderTab();
      const panel = within(await screen.findByRole("dialog", { name: new RegExp(MST) }));
      const history = await panel.findByText("Lịch sử vai trò", { selector: "summary" });
      expect(history.parentElement.open).toBe(false);
      await user.click(await panel.findByRole("button", { name: "G&B" }));
      expect(panel.queryByRole("tablist")).toBeNull();
      relation.agencyName = "G&B Việt Nam";
      await user.click(panel.getByRole("button", { name: "Về hồ sơ trước" }));
      const profileTab = panel.getByRole("tab", { name: "Vai trò và đại lý", selected: true });
      expect(document.activeElement).toBe(profileTab);
      expect(await panel.findByRole("button", { name: "G&B Việt Nam" })).toBeTruthy();
      expect(searchParams().get("mstView")).toBe("profile");
    } finally {
      request.mockRestore();
    }
  });

  it("giai đoạn có unassigned=1 → hiện '1 chưa gán'", async () => {
    setUrl(`/?tab=mst-hq&mst=${MST}`);
    renderTab();

    const dialog = await screen.findByRole("dialog", { name: new RegExp(MST) });
    expect(await within(dialog).findByText("1 chưa gán")).toBeTruthy();
  });

  it("history entries mới nhất trước, nhãn field đúng copy và nguồn import Excel rõ chữ", async () => {
    const user = userEvent.setup();
    setUrl(`/?tab=mst-hq&mst=${MST}`);
    renderTab();

    const dialog = await screen.findByRole("dialog", { name: new RegExp(MST) });
    const panel = within(dialog);
    expect(await panel.findByRole("tab", { name: "Phân công", selected: true })).toBeTruthy();
    expect(panel.queryByRole("heading", { name: "Lịch sử thay đổi" })).toBeNull();
    await user.click(panel.getByRole("tab", { name: "Lịch sử" }));
    expect(searchParams().get("mstView")).toBe("history");
    expect(panel.queryByRole("button", { name: "Chuyển giao" })).toBeNull();
    await within(dialog).findByText("Lịch sử thay đổi");

    const text = dialog.textContent;
    expect(text.indexOf("20/07/2026")).toBeGreaterThanOrEqual(0);
    expect(text.indexOf("03/01/2026")).toBeGreaterThanOrEqual(0);
    expect(text.indexOf("20/07/2026")).toBeLessThan(text.indexOf("03/01/2026"));
    expect(text).toContain("Phụ trách nhập đổi từ trống thành Lê Thị Mai");
    expect(text).toContain("Nguồn: Tự thêm từ import Excel");
    expect(text.indexOf("Phụ trách nhập đổi từ trống thành Lê Thị Mai")).toBeLessThan(
      text.indexOf("Nguồn: Tự thêm từ import Excel"),
    );
  });

  it("giữ đúng tab khi mở liên kết và bỏ tham số tab khi đóng hồ sơ", async () => {
    const user = userEvent.setup();
    setUrl(`/?tab=mst-hq&mst=${MST}&mstView=history`);
    renderTab();
    const panel = within(await screen.findByRole("dialog", { name: new RegExp(MST) }));
    expect(await panel.findByRole("tab", { name: "Lịch sử", selected: true })).toBeTruthy();
    await user.click(panel.getByRole("button", { name: "Đóng" }));
    expect(searchParams().has("mstView")).toBe(false);
    await user.click(await findRow());
    expect(await screen.findByRole("tab", { name: "Phân công", selected: true })).toBeTruthy();
  });

  it("Esc → panel đóng, param mst biến mất và focus trở về hàng tương ứng", async () => {
    const user = userEvent.setup();
    renderTab();
    const row = await findRow();
    await user.click(row);
    const dialog = await screen.findByRole("dialog", { name: new RegExp(MST) });
    await within(dialog).findByText("Công ty Playwright");

    // Mô phỏng focus đang ở trong panel như khi Radix focus trap hoạt động trên trình duyệt.
    row.blur();
    expect(document.activeElement).not.toBe(row);

    await user.keyboard("{Escape}");

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: new RegExp(MST) })).toBeNull();
    });
    expect(searchParams().get("mst")).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(row);
    });
  });

  it("detail request lỗi → hiện câu lỗi và nút Tải lại gọi lại API", async () => {
    const user = userEvent.setup();
    getDetailMock
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce(DETAIL);
    setUrl(`/?tab=mst-hq&mst=${MST}`);
    renderTab();

    const dialog = await screen.findByRole("dialog", { name: new RegExp(MST) });
    expect(
      await within(dialog).findByText("Không tải được chi tiết MST. Kiểm tra mạng rồi bấm Tải lại."),
    ).toBeTruthy();

    await user.click(within(dialog).getByRole("button", { name: "Tải lại" }));

    expect(getDetailMock).toHaveBeenCalledTimes(2);
    expect(await within(dialog).findByText("Công ty Playwright")).toBeTruthy();
  });

  it("canEdit=false → panel vẫn đọc được nhưng không có nút action nào", async () => {
    const user = userEvent.setup();
    setUrl(`/?tab=mst-hq&mst=${MST}`);
    renderTab({ canEdit: false });

    const dialog = await screen.findByRole("dialog", { name: new RegExp(MST) });
    await within(dialog).findByText("15/07/2026 → nay");

    for (const name of [
      "Chuyển giao",
      "Sửa giai đoạn",
      "Kết thúc giai đoạn",
      "Xóa giai đoạn",
      "Áp dụng lại cho tờ khai",
      "Gán đại lý…",
    ]) {
      expect(within(dialog).queryAllByRole("button", { name })).toHaveLength(0);
    }
    await user.click(within(dialog).getByRole("tab", { name: "Vai trò và đại lý" }));
    expect(within(dialog).getByRole("region", { name: "Đại lý HQ (KPI)" })).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Gán đại lý…" })).toBeNull();
  });
});
