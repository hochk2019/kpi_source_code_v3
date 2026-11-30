import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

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

  it("giai đoạn có unassigned=1 → hiện '1 chưa gán'", async () => {
    setUrl(`/?tab=mst-hq&mst=${MST}`);
    renderTab();

    const dialog = await screen.findByRole("dialog", { name: new RegExp(MST) });
    expect(await within(dialog).findByText("1 chưa gán")).toBeTruthy();
  });

  it("history entries mới nhất trước, nhãn field đúng copy và nguồn import Excel rõ chữ", async () => {
    setUrl(`/?tab=mst-hq&mst=${MST}`);
    renderTab();

    const dialog = await screen.findByRole("dialog", { name: new RegExp(MST) });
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
  });
});
