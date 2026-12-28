import React from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Mock ở boundary API (mstPeriodsApi): tab chỉ đọc qua createMstPeriodsApi().getOverview().
const getOverviewMock = vi.hoisted(() => vi.fn());

vi.mock("@/components/mst-periods/mstPeriodsApi.js", () => ({
  createMstPeriodsApi: () => ({
    getOverview: getOverviewMock,
  }),
}));

vi.mock("@/components/hq-agency-catalog/HqAgencyCatalogTab.jsx", () => ({
  default: () => <div data-testid="hq-agency-stub" />,
}));

vi.mock("@/components/layout/PageLayout", () => ({
  PageLayout: ({ children }) => <div>{children}</div>,
}));

vi.mock("@/components/designSystem/primitives", () => ({
  PermissionBanner: ({ title }) => <div data-testid="permission-banner">{title}</div>,
}));

import MstPeriodsTab from "@/components/mst-periods/MstPeriodsTab.jsx";
import MstHqContainer from "@/components/MstHqContainer";

const ASSIGNED_ITEM = {
  mst: "0101234567",
  company: "Công ty Playwright",
  state: "assigned",
  missing: null,
  current: {
    effective_from: "2026-01-01",
    effective_to: "",
    person_import: "Nguyễn Thị Hương",
    person_export: "Trần Văn Minh",
    team: "Tổ 1",
  },
  latest: {
    effective_from: "2026-01-01",
    effective_to: "",
    person_import: "Nguyễn Thị Hương",
    person_export: "Trần Văn Minh",
    team: "Tổ 1",
  },
  periodCount: 1,
  origin: "manual",
  lastChangedAt: "2026-11-20T08:00:00.000Z",
  lastChangedBy: "admin",
  agency: { agents: ["Đại lý A"], company: "Công ty Playwright" },
  declarations: { total: 12, unassigned: 0, firstDate: "2026-01-05", lastDate: "2026-11-20" },
};

const PENDING_ITEM = {
  mst: "0999000012",
  company: "Công ty Chờ Gán",
  state: "pending",
  missing: null,
  current: { effective_from: "", effective_to: "", person_import: "", person_export: "", team: "" },
  latest: { effective_from: "", effective_to: "", person_import: "", person_export: "", team: "" },
  periodCount: 1,
  origin: "import",
  lastChangedAt: null,
  lastChangedBy: null,
  agency: null,
  declarations: { total: 3, unassigned: 3, firstDate: "2026-01-03", lastDate: "2026-02-01" },
};

const EXPIRED_ITEM = {
  mst: "0106923505",
  company: "Công ty Hết Hạn",
  state: "expired",
  missing: null,
  current: null,
  latest: {
    effective_from: "2026-01-01",
    effective_to: "2026-06-30",
    person_import: "Vũ Đức Thắng",
    person_export: "Đỗ Thị Lan",
    team: "Tổ 3",
  },
  periodCount: 2,
  origin: "manual",
  lastChangedAt: "2026-11-01T08:00:00.000Z",
  lastChangedBy: "admin",
  agency: { agents: ["Đại lý Sao Mai", "Đại lý Hoàng Long"], company: "Công ty Hết Hạn" },
  declarations: { total: 7, unassigned: 2, firstDate: "2026-01-11", lastDate: "2026-05-20" },
};

const buildOverview = (overrides = {}) => ({
  items: [ASSIGNED_ITEM, PENDING_ITEM, EXPIRED_ITEM],
  counts: { total: 3, assigned: 1, partial: 0, pending: 1, expired: 1, conflict: 0 },
  unassignedDeclarations: 5,
  unknownTaxCodes: 0,
  today: "2026-11-28",
  ...overrides,
});

const setUrl = (url) => {
  window.history.replaceState({}, "", url);
};

const searchParams = () => new URLSearchParams(window.location.search);

beforeEach(() => {
  setUrl("/?tab=mst-hq");
  getOverviewMock.mockReset();
  getOverviewMock.mockResolvedValue(buildOverview());
});

afterEach(cleanup);

const renderTab = (props = {}) => render(<MstPeriodsTab currentUser={{ username: "admin" }} canEdit {...props} />);

const waitForRows = async () => {
  await waitFor(() => {
    expect(screen.getByRole("row", { name: /0101234567/ })).toBeTruthy();
  });
};

const dataRows = () => {
  const table = screen.getByRole("table");
  return within(table).getAllByRole("row").slice(1);
};

describe("MstPeriodsTab — danh sách read-only (D2)", () => {
  it("lọc riêng MST chỉ dịch vụ, giữ URL và loại khỏi gán hàng loạt", async () => {
    const user = userEvent.setup();
    getOverviewMock.mockResolvedValue(buildOverview({
      items: [
        PENDING_ITEM,
        { ...PENDING_ITEM, mst: "0999000013", state: "not_required", declarations: { total: 0, unassigned: 0 } },
        { ...PENDING_ITEM, mst: "0999000014", state: "review" },
      ],
      counts: { total: 3, pending: 1, not_required: 1, review: 1 },
    }));
    renderTab();
    const all = await screen.findByRole("checkbox", { name: "Chọn tất cả" });
    await user.click(all);
    expect(screen.getByText("Đã chọn 1 MST")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Chọn 0999000012" }).checked).toBe(true);
    for (const [label, state, mst] of [
      ["Không cần gán", "not_required", "0999000013"],
      ["Cần kiểm tra", "review", "0999000014"],
    ]) {
      const button = screen.getByRole("button", { name: `Lọc: ${label}, 1 MST` });
      await user.click(button);
      expect(searchParams().get("state")).toBe(state);
      expect(button.getAttribute("aria-pressed")).toBe("true");
      expect(dataRows()).toHaveLength(1);
      const row = within(dataRows()[0]);
      expect(row.getByText(mst)).toBeTruthy();
      expect(row.getByText(label)).toBeTruthy();
      expect(row.getByRole("checkbox").disabled).toBe(true);
      expect(row.queryByRole("button", { name: "Gán cho MST" })).toBeNull();
      expect(row.getByRole("button", { name: "Xem hồ sơ" })).toBeTruthy();
      expect(all.disabled).toBe(true);
    }
  });

  it("overview 3 mục → 3 hàng; cột đúng thứ tự R7.1 và đúng nội dung", async () => {
    renderTab();
    await waitForRows();

    expect(dataRows()).toHaveLength(3);

    const headerCells = within(screen.getByRole("table")).getAllByRole("columnheader");
    expect(headerCells.map((cell) => cell.textContent)).toEqual([
      "",
      "MST",
      "Công ty",
      "Phụ trách nhập",
      "Phụ trách xuất",
      "Tổ",
      "Trạng thái",
      "Áp dụng từ",
      "Giai đoạn",
      "Tờ khai",
      "Bên thuê / đại lý",
      "Thao tác",
    ]);

    const thead = screen.getByRole("table").querySelector("thead");
    expect(thead.className).toContain("bg-ds-surface-muted");

    const assignedRow = screen.getByRole("row", { name: /0101234567/ });
    expect(within(assignedRow).getByText("Công ty Playwright")).toBeTruthy();
    expect(within(assignedRow).getByText("Nguyễn Thị Hương")).toBeTruthy();
    expect(within(assignedRow).getByText("Trần Văn Minh")).toBeTruthy();
    expect(within(assignedRow).getByText("Tổ 1")).toBeTruthy();
    expect(within(assignedRow).getByText("Đã gán")).toBeTruthy();
    expect(within(assignedRow).getByText("01/01/2026")).toBeTruthy();
    expect(within(assignedRow).getByText("12")).toBeTruthy();
    expect(within(assignedRow).getByText("Đại lý A")).toBeTruthy();

    const pendingRow = screen.getByRole("row", { name: /0999000012/ });
    expect(within(pendingRow).getByText("Chờ gán")).toBeTruthy();
    expect(within(pendingRow).getByText("Từ đầu")).toBeTruthy();
    expect(within(pendingRow).getByText("Chưa có đại lý")).toBeTruthy();
    expect(within(pendingRow).getByText("3 chưa gán")).toBeTruthy();

    const expiredRow = screen.getByRole("row", { name: /0106923505/ });
    expect(within(expiredRow).getByText("Hết giai đoạn")).toBeTruthy();
    // expired: current null → hiện người của giai đoạn mới nhất; nhiều đại lý nối ", "
    expect(within(expiredRow).getByText("Vũ Đức Thắng")).toBeTruthy();
    expect(within(expiredRow).getByText("Đại lý Sao Mai, Đại lý Hoàng Long")).toBeTruthy();
  });

  it("bấm Chờ gán trên strip → chỉ còn hàng pending, URL có state=pending, aria-pressed=true", async () => {
    renderTab();
    await waitForRows();

    const stripButton = screen.getByRole("button", { name: "Lọc: Chờ gán, 1 MST" });
    expect(stripButton.getAttribute("aria-pressed")).toBe("false");

    await userEvent.click(stripButton);

    await waitFor(() => {
      expect(dataRows()).toHaveLength(1);
    });
    expect(screen.getByRole("row", { name: /0999000012/ })).toBeTruthy();
    expect(searchParams().get("state")).toBe("pending");
    expect(stripButton.getAttribute("aria-pressed")).toBe("true");
  });

  it("nút strip có accessible name 'Lọc: {label}, {n} MST'", async () => {
    renderTab();
    await waitForRows();

    expect(screen.getByRole("button", { name: "Lọc: Tất cả, 3 MST" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lọc: Chờ gán, 1 MST" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lọc: Thiếu người, 0 MST" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lọc: Hết giai đoạn, 1 MST" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lọc: Xung đột, 0 MST" })).toBeTruthy();
  });

  it("gõ tìm kiếm → hàng được lọc và URL có q=", async () => {
    renderTab();
    await waitForRows();

    const search = screen.getByRole("searchbox");
    await userEvent.type(search, "playwright");

    await waitFor(() => {
      expect(dataRows()).toHaveLength(1);
    });
    expect(screen.getByRole("row", { name: /0101234567/ })).toBeTruthy();
    expect(searchParams().get("q")).toBe("playwright");
  });

  it("mở trang với ?state=pending&q=abc → áp dụng ngay từ render đầu", async () => {
    setUrl("/?tab=mst-hq&state=pending&q=abc");
    renderTab();

    // Ngay render đầu (chưa tải xong): ô tìm kiếm đã mang giá trị từ URL.
    expect(screen.getByRole("searchbox").value).toBe("abc");

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Lọc: Chờ gán, 1 MST" }).getAttribute("aria-pressed")).toBe("true");
    });
    // q=abc không khớp mục nào → trạng thái rỗng có lọc.
    expect(screen.getByText("Không có MST khớp bộ lọc.")).toBeTruthy();
  });

  it("unknownTaxCodes=24 → hiện notice '24 MST trong tờ khai chưa có trong danh sách.'", async () => {
    getOverviewMock.mockResolvedValue(buildOverview({ unknownTaxCodes: 24 }));
    renderTab();
    await waitForRows();

    expect(screen.getByText("24 MST trong tờ khai chưa có trong danh sách.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Quét MST từ tờ khai" })).toBeTruthy();
  });

  it("unknownTaxCodes=0 → không có notice", async () => {
    renderTab();
    await waitForRows();

    expect(screen.queryByText(/MST trong tờ khai chưa có trong danh sách/)).toBeNull();
  });

  it("đang tải hiện 'Đang tải…'; lỗi hiện câu lỗi và nút Tải lại gọi lại API", async () => {
    let resolveFirst;
    getOverviewMock.mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }));
    renderTab();

    expect(screen.getByText("Đang tải…")).toBeTruthy();

    resolveFirst(buildOverview());
    await waitForRows();
    expect(screen.queryByText("Đang tải…")).toBeNull();
  });

  it("API lỗi → câu lỗi tiếng Việt; bấm Tải lại gọi lại API và hiện dữ liệu", async () => {
    getOverviewMock.mockReset();
    getOverviewMock
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce(buildOverview());
    renderTab();

    await waitFor(() => {
      expect(screen.getByText("Không tải được danh sách gán MST. Kiểm tra mạng rồi bấm Tải lại.")).toBeTruthy();
    });

    await userEvent.click(screen.getByRole("button", { name: "Tải lại" }));

    expect(getOverviewMock).toHaveBeenCalledTimes(2);
    await waitForRows();
  });

  it("không có mục nào → empty state 'Chưa có MST nào.'", async () => {
    getOverviewMock.mockResolvedValue(buildOverview({ items: [], counts: { total: 0, assigned: 0, partial: 0, pending: 0, expired: 0, conflict: 0 } }));
    renderTab();

    await waitFor(() => {
      expect(screen.getByText("Chưa có MST nào.")).toBeTruthy();
    });
  });

  it("lọc không khớp → 'Không có MST khớp bộ lọc.' và nút Xóa bộ lọc khôi phục", async () => {
    renderTab();
    await waitForRows();

    await userEvent.type(screen.getByRole("searchbox"), "khong-khop-gi-het");
    await waitFor(() => {
      expect(screen.getByText("Không có MST khớp bộ lọc.")).toBeTruthy();
    });

    await userEvent.click(screen.getByRole("button", { name: "Xóa bộ lọc" }));

    await waitFor(() => {
      expect(dataRows()).toHaveLength(3);
    });
    expect(searchParams().get("q")).toBeNull();
  });

  it("bấm vào hàng hoặc nhấn Enter trên hàng → URL có mst= của hàng đó", async () => {
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: /0101234567/ });
    const cell = within(row).getByText("Công ty Playwright");
    await userEvent.click(cell);

    expect(searchParams().get("mst")).toBe("0101234567");

    fireEvent.keyDown(row, { key: "Enter" });
    expect(searchParams().get("mst")).toBe("0101234567");
  });

  it("canEdit=false → vẫn đủ hàng, không có checkbox nào, không nút Thêm MST", async () => {
    renderTab({ canEdit: false });
    await waitForRows();

    expect(dataRows()).toHaveLength(3);
    expect(document.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Thêm MST" })).toBeNull();
  });
});

describe("MstHqContainer — tab điều khiển bằng URL", () => {
  it("URL có mstTab=hq → hiện tab Đại lý HQ; không còn tab Lịch sử", async () => {
    setUrl("/?tab=mst-hq&mstTab=hq");
    render(<MstHqContainer currentUser={null} canManageMst canManageHq />);

    expect(screen.getByTestId("hq-agency-stub")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Lịch sử/ })).toBeNull();
    expect(screen.queryByRole("tab", { name: /Lịch sử/ })).toBeNull();
  });
});
