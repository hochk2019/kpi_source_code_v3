import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---- Mock read model (tang mang) ----
const mockReport = {
  meta: {},
  summary: { decls: 10, kpi: 20.5, import: 6, export: 4, companyCount: 3 },
  trend: { series: [], comparison: null },
  adjustments: { totalPoints: 2, approvedCount: 1, pendingCount: 1, list: [], total: 0 },
  range: { from: "2026-11-01", to: "2026-11-30" },
  rules: {},
  companies: { rows: [], groups: [] },
  staff: { list: [], byKey: new Map() },
  teams: { list: [], byKey: new Map() },
};

const mockDeclRows = vi.hoisted(() => ({ rows: [] }));
const mockReadModelCalls = vi.hoisted(() => []);
const mockPreviousReport = vi.hoisted(() => ({ current: null }));
const mockViewerActionHandlers = vi.hoisted(() => ({
  handleExportStaffAll: vi.fn(),
  handleExportStaffDetail: vi.fn(),
}));

vi.mock("@/components/reporting/useReportViewerReadModel.js", () => ({
  default: (args) => {
    mockReadModelCalls.push(args);
    return {
      report: mockReport,
      reportLoading: false,
      reportError: "",
      reloading: false,
      baselineSummary: null,
      handleReloadData: vi.fn(),
      bumpVersion: vi.fn(),
      version: 0,
      scheduleReadModel: { items: [], total: 0, aggregateStatus: null },
    };
  },
}));

vi.mock("@/components/reporting/useReportViewerActions.js", () => ({
  default: () => ({
    scheduleDraft: {},
    editingScheduleId: null,
    scheduleSaving: false,
    exporting: false,
    handleScheduleFieldChange: vi.fn(),
    handleToggleScheduleFormat: vi.fn(),
    handleToggleDeliveryChannel: vi.fn(),
    handleEditSchedule: vi.fn(),
    handleResetScheduleForm: vi.fn(),
    handleSaveSchedule: vi.fn(),
    handleDeleteSchedule: vi.fn(),
    handleExportStaffAll: mockViewerActionHandlers.handleExportStaffAll,
    handleExportStaffDetail: mockViewerActionHandlers.handleExportStaffDetail,
    handleExportTeamAll: vi.fn(),
    handleExportTeamDetail: vi.fn(),
  }),
}));

// ---- Mock cac panel con nang thanh stub co testid ----
vi.mock("@/components/reporting/ReportingPanels.tsx", () => ({
  ReportingControlsPanel: (props) => (
    <div data-testid="controls-panel">
      <button type="button" data-testid="doi-tu-ngay" onClick={() => props.onFromChange("2026-10-05")}>doi</button>
      <span data-testid="controls-from">{props.from}</span>
    </div>
  ),
}));

vi.mock("@/components/reporting/schedule/ScheduleView.jsx", () => ({
  ScheduleView: () => <div data-testid="schedule-view" />,
}));


vi.mock("@/components/reporting/ReportViewerExportMenu", () => ({
  ReportViewerExportMenu: (props) => (
    <div data-testid="export-menu" data-view={props.view} />
  ),
}));

vi.mock("@/components/ExportAuditReport", () => ({
  default: () => <div data-testid="export-audit-report" />,
}));

const mockRefreshDeclRows = vi.hoisted(() => vi.fn().mockResolvedValue([]));

vi.mock("@/lib/storeRuntime.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getDeclRows: () => mockDeclRows.rows,
    refreshDeclRowsFromServer: mockRefreshDeclRows,
  };
});

vi.mock("@/designSystem/hooks.js", () => ({
  useChartPalette: () => [],
}));

vi.mock("@/lib/storageClient.js", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, subscribe: () => () => {} };
});

vi.mock("@/lib/rules.js", () => ({
  loadRules: () => [],
  loadRuleSets: () => ({ list: [], activeId: "" }),
}));

import ReportViewer from "@/components/ReportViewer.tsx";

afterEach(cleanup);

function renderWithUrl(search, props = {}) {
  window.history.replaceState({}, "", `/?tab=reports${search}`);
  return render(<ReportViewer currentUser={{ role: "admin", permissions: { reportsSchedule: true, accountManage: true } }} {...props} />);
}

function getStaffDetailDialog() {
  return screen.getByRole("dialog", { name: /Chi tiết nhân viên:/ });
}

function queryStaffDetailDialog() {
  return screen.queryByRole("dialog", { name: /Chi tiết nhân viên:/ });
}

describe("ReportViewer — 5 view theo URL", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/");
  });

  it("khong co view param -> hien thi overview", () => {
    renderWithUrl("");
    expect(screen.getByTestId("report-view-overview")).toBeTruthy();
  });

  it("view=teams -> hien thi view Theo to doi moi, khong qua explorer", () => {
    renderWithUrl("&view=teams");
    expect(screen.getByPlaceholderText(/Tìm tổ đội/)).toBeTruthy();
    expect(screen.queryByTestId("report-view-overview")).toBeNull();
  });

  it("view=staff -> hien thi view Theo nhân viên mới, không qua explorer cũ", () => {
    renderWithUrl("&view=staff");
    expect(screen.getByPlaceholderText(/Gõ hoặc chọn tên nhân viên/)).toBeTruthy();
  });

  it("view=adjustments -> hien thi view diem cong tru moi read-only", () => {
    const onNavigate = vi.fn();
    renderWithUrl("&view=adjustments", { onNavigate });
    expect(screen.getByRole("table", { name: "Bảng điểm cộng trừ" })).toBeTruthy();
    // Dải số thống kê mới (spec report-adjustments-stats) thay strip testid cũ.
    expect(screen.getByText("Điểm cộng")).toBeTruthy();
    expect(screen.getByText("Điểm ròng")).toBeTruthy();

    // Design 5.10: link la the <a> thuong, ky bao cao trong mot thang nen href mang month.
    const link = screen.getByRole("link", { name: /Mở trang Điểm cộng trừ/ });
    expect(link.getAttribute("href")).toBe("?tab=adjustments&month=2026-11");
  });

  it("view=schedule voi admin -> hien thi schedule view moi", () => {
    renderWithUrl("&view=schedule");
    expect(screen.getByTestId("schedule-view")).toBeTruthy();
  });

  it("view=schedule voi khach -> fallback ve overview", () => {
    window.history.replaceState({}, "", "/?tab=reports&view=schedule");
    render(<ReportViewer currentUser={null} />);
    expect(screen.getByTestId("report-view-overview")).toBeTruthy();
    expect(screen.queryByTestId("schedule-view")).toBeNull();
  });

  it("view khong hop le -> fallback ve overview", () => {
    renderWithUrl("&view=xyz");
    expect(screen.getByTestId("report-view-overview")).toBeTruthy();
  });

  it("overview hien thi cac widget tong quan", () => {
    renderWithUrl("");
    expect(screen.getByTestId("key-numbers-strip")).toBeTruthy();
    // Task 2.4: pie/bar cũ được thay bằng hai bảng xếp hạng RankedList.
    expect(screen.getByRole("heading", { name: "Nhân viên dẫn đầu" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Điểm KPI theo tổ đội" })).toBeTruthy();
  });

  it("doi ky ở overview roi chuyen sang teams -> ky duoc giu nguyen", () => {
    renderWithUrl("");
    fireEvent.click(screen.getByTestId("doi-tu-ngay"));
    expect(screen.getByTestId("controls-from").textContent).toBe("2026-10-05");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Theo tổ đội" }), { button: 0 });
    expect(screen.getByPlaceholderText(/Tìm tổ đội/)).toBeTruthy();
    expect(screen.getByTestId("controls-from").textContent).toBe("2026-10-05");
  });

  it("khach khong nhin thay tab Lich gui bao cao", () => {
    window.history.replaceState({}, "", "/?tab=reports");
    render(<ReportViewer currentUser={null} />);
    expect(screen.queryByRole("tab", { name: "Lịch gửi báo cáo" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Tổng quan" })).toBeTruthy();
  });

  it("P7: nhan vien co reportsSchedule nhin thay tab Lich gui bao cao", () => {
    window.history.replaceState({}, "", "/?tab=reports&view=schedule");
    render(<ReportViewer currentUser={{ role: "staff", permissions: { reportsSchedule: true, reportsExport: false, accountManage: false } }} />);
    expect(screen.getByRole("tab", { name: "Lịch gửi báo cáo" })).toBeTruthy();
    expect(screen.getByTestId("schedule-view")).toBeTruthy();
  });

  it("P7: quan ly chi co reportsExport khong nhin thay tab Lich gui bao cao", () => {
    window.history.replaceState({}, "", "/?tab=reports&view=schedule");
    render(<ReportViewer currentUser={{ role: "manager", permissions: { reportsExport: true, reportsSchedule: false, accountManage: false } }} />);
    expect(screen.queryByRole("tab", { name: "Lịch gửi báo cáo" })).toBeNull();
    expect(screen.queryByTestId("schedule-view")).toBeNull();
    expect(screen.getByTestId("report-view-overview")).toBeTruthy();
  });
});

describe("ReportViewer — task 2.5 tích hợp doanh nghiệp", () => {
  const COMPANY_ROWS = [
    { cong_ty: "Công ty An Phát", mst: "0101234567", staff: "An", team: "Team X", decls: 8, kpi: 40, loai_hinh: "E31" },
    { cong_ty: "Công ty Bình Minh", mst: "0107654321", staff: "Bình", team: "Team Y", decls: 5, kpi: 25, loai_hinh: "B11" },
  ];

  function seedStaffForCompanies() {
    const staffList = [
      {
        key: "staff-an",
        name: "An",
        teamLabel: "Team X",
        teamNames: ["Team X"],
        stats: { decls: 2, items: 2, kpi: 40, import: 1, export: 1 },
        adjustmentMetrics: { totalPoints: 0 },
        rows: [
          { so_tk: "TK1", date: "2026-11-05", mst: "0101234567", cong_ty: "Công ty An Phát", nhan_vien: "An", team: "Team X", kpi: 40, num_items: 2 },
          { so_tk: "TK2", date: "2026-11-06", mst: "0107654321", cong_ty: "Công ty Bình Minh", nhan_vien: "An", team: "Team X", kpi: 10, num_items: 1 },
        ],
        companies: [],
      },
      {
        key: "staff-binh",
        name: "Bình",
        teamLabel: "Team Y",
        teamNames: ["Team Y"],
        stats: { decls: 1, items: 1, kpi: 25, import: 1, export: 0 },
        adjustmentMetrics: { totalPoints: 0 },
        rows: [
          { so_tk: "TK3", date: "2026-11-07", mst: "0101234567", cong_ty: "Công ty An Phát", nhan_vien: "Bình", team: "Team Y", kpi: 25, num_items: 1 },
        ],
        companies: [],
      },
    ];
    mockReport.staff.list = staffList;
    mockReport.staff.byKey = new Map(staffList.map((item) => [item.key, item]));
    mockReport.teams.list = [
      { key: "team x", name: "Team X", stats: { decls: 2, kpi: 40 }, members: [], rows: [], companies: [] },
      { key: "team y", name: "Team Y", stats: { decls: 1, kpi: 25 }, members: [], rows: [], companies: [] },
    ];
    mockReport.teams.byKey = new Map(mockReport.teams.list.map((item) => [item.key, item]));
  }

  // Server-side insights: overview đọc companyInsights do read model server trả về
  // (khách cũng nhận được), KHÔNG tính từ rows tờ khai thô trong trình duyệt —
  // vì vậy các test dưới đây cố tình để mockDeclRows rỗng.
  function seedCompanyInsightsInPeriod() {
    mockReport.companyInsights = {
      companies: [
        { mst: "0101234567", name: "Công ty An Phát", decls: 2, isNew: false, kpi: 40 },
        { mst: "0107654321", name: "Công ty Bình Minh", decls: 1, isNew: false, kpi: 25 },
      ],
      companyCount: 2,
      newCompanyCount: 0,
      newCompanies: [],
      loaiHinh: [{ code: "E31", decls: 2 }, { code: "B11", decls: 1 }],
      importCount: 1,
      exportCount: 2,
    };
  }

  beforeEach(() => {
    window.history.replaceState({}, "", "/");
    mockReport.companies.rows = COMPANY_ROWS.map((row) => ({ ...row }));
    mockReport.companies.groups = [];
    seedStaffForCompanies();
    mockDeclRows.rows = [];
    mockRefreshDeclRows.mockClear();
  });

  afterEach(() => {
    mockReport.companies.rows = [];
    mockReport.staff.list = [];
    mockReport.staff.byKey = new Map();
    mockReport.teams.list = [];
    mockReport.teams.byKey = new Map();
    mockDeclRows.rows = [];
    delete mockReport.companyInsights;
  });

  it("không tải rows tờ khai thô về trình duyệt khi mở báo cáo (insights do server tính)", () => {
    seedCompanyInsightsInPeriod();
    renderWithUrl("");
    expect(mockRefreshDeclRows).not.toHaveBeenCalled();
  });

  it("overview hiển thị panel doanh nghiệp từ server insights kể cả khi browser không có rows thô", () => {
    seedCompanyInsightsInPeriod();
    renderWithUrl("");
    const names = screen.getAllByTestId("ranked-row-name").map((el) => el.textContent);
    expect(names.some((text) => text.includes("An Phát"))).toBe(true);
    expect(names.some((text) => text.includes("Bình Minh"))).toBe(true);
  });

  it("link cũ view=staff&by=company rewrite một lần thành view=companies", () => {
    renderWithUrl("&view=staff&by=company");
    const params = new URLSearchParams(window.location.search);
    expect(params.get("view")).toBe("companies");
    expect(params.get("by")).toBeNull();
  });

  it("click công ty ở overview chuyển sang view companies lọc theo MST đó (design 6.2/10)", () => {
    seedCompanyInsightsInPeriod();
    renderWithUrl("");
    const row = screen
      .getAllByTestId("ranked-row-name")
      .find((el) => el.textContent.includes("An Phát"));
    fireEvent.click(row);
    expect(screen.getByLabelText("Tìm doanh nghiệp")).toHaveValue("0101234567");
    const search = decodeURIComponent(window.location.search);
    expect(search.includes("view=companies")).toBe(true);
    expect(search.includes("by=")).toBe(false);
    expect(search.includes("q=0101234567")).toBe(true);
  });

  it("sau click-through, xoá search khôi phục đủ các dòng doanh nghiệp", () => {
    seedCompanyInsightsInPeriod();
    renderWithUrl("");
    const row = screen
      .getAllByTestId("ranked-row-name")
      .find((el) => el.textContent.includes("An Phát"));
    fireEvent.click(row);
    const input = screen.getByLabelText("Tìm doanh nghiệp");
    expect(input).toHaveValue("0101234567");
    fireEvent.change(input, { target: { value: "" } });
    expect(window.location.search.includes("q=")).toBe(false);
    expect(screen.getByTestId("report-companies-view")).toBeTruthy();
  });
});

describe("ReportViewer — task 2.7 view Theo tổ đội", () => {
  const TEAM_FIXTURE = {
    key: "team-1",
    name: "Tổ 1",
    stats: { decls: 100, kpi: 500, licenses: 4, items: 120, co: 2, coLines: 3, import: 60, export: 40 },
    adjustmentMetrics: { totalPoints: 20, entryCount: 2, positive: 1, negative: 1, neutral: 0 },
    adjustmentTotals: [],
    members: [
      { key: "staff-an", name: "An", stats: { decls: 60, kpi: 300 }, adjustmentMetrics: { totalPoints: 0 } },
    ],
    rows: [{ date: "2026-11-03", kpi: 10, so_tk: "TK1" }],
    companies: [],
    licenseSummary: "",
  };

  function seedTeams() {
    mockReport.teams.list = [TEAM_FIXTURE];
    mockReport.teams.byKey = new Map([["team-1", TEAM_FIXTURE]]);
    mockReport.staff.list = [
      { key: "staff-an", name: "An", stats: { decls: 60, kpi: 300 }, adjustmentMetrics: { totalPoints: 0 }, rows: [] },
    ];
    mockReport.staff.byKey = new Map(mockReport.staff.list.map((s) => [s.key, s]));
  }

  beforeEach(() => {
    window.history.replaceState({}, "", "/");
    mockReadModelCalls.length = 0;
    mockPreviousReport.current = null;
    seedTeams();
  });

  afterEach(() => {
    mockReport.teams.list = [];
    mockReport.teams.byKey = new Map();
    mockReport.staff.list = [];
    mockReport.staff.byKey = new Map();
    delete mockReport.previous;
  });

  it("previous nhúng sẵn trong read model chính — cả teams lẫn staff đều không request kỳ trước riêng", () => {
    renderWithUrl("&view=teams");
    expect(mockReadModelCalls.some((args) => args.includePreviousPeriod === true)).toBe(false);
    cleanup();
    mockReadModelCalls.length = 0;
    renderWithUrl("&view=staff");
    expect(mockReadModelCalls.some((args) => args.includePreviousPeriod === true)).toBe(false);
  });

  it("sort mặc định kpi:desc — cột Điểm KPI aria-sort descending, URL sạch", () => {
    renderWithUrl("&view=teams");
    const kpiHeader = screen.getByRole("columnheader", { name: /Điểm KPI/ });
    expect(kpiHeader.getAttribute("aria-sort")).toBe("descending");
    expect(window.location.search.includes("sort=")).toBe(false);
  });

  it("sort=name:asc trên URL -> cột Tổ đội aria-sort ascending", () => {
    renderWithUrl("&view=teams&sort=name:asc");
    const nameHeader = screen.getByRole("columnheader", { name: /Tổ đội/ });
    expect(nameHeader.getAttribute("aria-sort")).toBe("ascending");
  });

  it("click header Tổng điểm -> URL có sort=total:desc, giữ nguyên view param", () => {
    renderWithUrl("&view=teams");
    const totalHeader = screen.getByRole("columnheader", { name: /Tổng điểm/ });
    fireEvent.click(within(totalHeader).getByRole("button"));
    const search = decodeURIComponent(window.location.search);
    expect(search.includes("sort=total:desc")).toBe(true);
    expect(search.includes("view=teams")).toBe(true);
  });

  it("back/forward khôi phục sort từ URL", () => {
    renderWithUrl("&view=teams");
    window.history.pushState({}, "", "/?tab=reports&view=teams&sort=name:asc");
    fireEvent.popState(window);
    const nameHeader = screen.getByRole("columnheader", { name: /Tổ đội/ });
    expect(nameHeader.getAttribute("aria-sort")).toBe("ascending");
  });

  it("click row tổ -> mở chi tiết có members và nút xuất chi tiết", () => {
    renderWithUrl("&view=teams");
    fireEvent.click(screen.getByText("Tổ 1"));
    expect(screen.getByRole("button", { name: /Xuất Excel tổ này/ })).toBeTruthy();
    expect(screen.getByText("An")).toBeTruthy();
  });

  it("mở tổ ghi team=<key> lên địa chỉ để Sao chép liên kết giữ được tổ đang mở (cng-d1z1)", () => {
    renderWithUrl("&view=teams");
    fireEvent.click(screen.getByText("Tổ 1"));
    expect(new URLSearchParams(window.location.search).get("team")).toBe("team-1");
  });

  it("link view=teams&team=<key> mở sẵn chi tiết tổ đó (cng-d1z1)", () => {
    renderWithUrl("&view=teams&team=team-1");
    expect(screen.getByRole("button", { name: /Xuất Excel tổ này/ })).toBeTruthy();
    expect(new URLSearchParams(window.location.search).get("team")).toBe("team-1");
  });

  it("click member trong chi tiết tổ -> chuyển sang view staff với q là người đó và tự mở modal", () => {
    renderWithUrl("&view=teams");
    fireEvent.click(screen.getByText("Tổ 1"));
    fireEvent.click(screen.getByText("An"));
    expect(screen.getByLabelText("Lọc nhanh nhân viên")).toHaveValue("An");
    const dialog = screen.getByRole("dialog", { name: /Chi tiết nhân viên: An/ });
    expect(within(dialog).getByRole("heading", { name: "An" })).toBeTruthy();
    const search = decodeURIComponent(window.location.search);
    expect(search.includes("view=staff")).toBe(true);
    expect(search.includes("q=An")).toBe(true);
  });

  it("có baseline kỳ trước -> cột So với kỳ trước hiển thị phần trăm", () => {
    mockReport.previous = { teams: [{ key: "team-1", kpi: 400 }] };
    renderWithUrl("&view=teams");
    const row = screen.getByText("Tổ 1").closest("tr");
    expect(within(row).getByText("+25,0%")).toBeTruthy();
  });

  it("display=chart trên URL -> không render bảng chính; click Bảng quay lại và xoá param", () => {
    renderWithUrl("&view=teams&display=chart");
    expect(screen.queryByRole("columnheader", { name: /Tổng điểm/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Bảng" }));
    expect(screen.getByRole("columnheader", { name: /Tổng điểm/ })).toBeTruthy();
    expect(window.location.search.includes("display=")).toBe(false);
  });
});

describe("ReportViewer — task 2.8a URL của view Theo nhân viên", () => {
  function seedStaff() {
    const staffList = [
      {
        key: "staff-an",
        name: "An",
        teamLabel: "Team X",
        teamNames: ["Team X"],
        stats: { decls: 2, items: 3, kpi: 50, import: 1, export: 1 },
        adjustmentMetrics: { totalPoints: 0 },
        rows: [
          { so_tk: "TK1", date: "2026-11-05", mst: "0101234567", cong_ty: "Công ty An Phát", nhan_vien: "An", team: "Team X", kpi: 40, num_items: 2 },
          { so_tk: "TK2", date: "2026-11-06", mst: "0107654321", cong_ty: "Công ty Bình Minh", nhan_vien: "An", team: "Team X", kpi: 10, num_items: 1 },
        ],
        companies: [],
      },
      {
        key: "staff-binh",
        name: "Bình",
        teamLabel: "Team Y",
        teamNames: ["Team Y"],
        stats: { decls: 1, items: 1, kpi: 25, import: 1, export: 0 },
        adjustmentMetrics: { totalPoints: 0 },
        rows: [
          { so_tk: "TK3", date: "2026-11-07", mst: "0101234567", cong_ty: "Công ty An Phát", nhan_vien: "Bình", team: "Team Y", kpi: 25, num_items: 1 },
        ],
        companies: [],
      },
    ];
    mockReport.staff.list = staffList;
    mockReport.staff.byKey = new Map(staffList.map((item) => [item.key, item]));
    mockReport.teams.list = [
      { key: "team x", name: "Team X", stats: { decls: 2, kpi: 50 }, members: [], rows: [], companies: [] },
      { key: "team y", name: "Team Y", stats: { decls: 1, kpi: 25 }, members: [], rows: [], companies: [] },
    ];
    mockReport.teams.byKey = new Map(mockReport.teams.list.map((item) => [item.key, item]));
  }

  beforeEach(() => {
    window.history.replaceState({}, "", "/");
    mockViewerActionHandlers.handleExportStaffAll.mockClear();
    mockViewerActionHandlers.handleExportStaffDetail.mockClear();
    seedStaff();
  });

  afterEach(() => {
    mockReport.staff.list = [];
    mockReport.staff.byKey = new Map();
    mockReport.teams.list = [];
    mockReport.teams.byKey = new Map();
  });

  it("q/team/sort trên URL khôi phục đúng trạng thái sau reload", () => {
    renderWithUrl("&view=staff&q=0101234567&team=team%20y&sort=name:asc");
    expect(screen.getByLabelText("Lọc nhanh nhân viên")).toHaveValue("0101234567");
    expect(screen.getByLabelText("Lọc theo tổ đội")).toHaveValue("team y");
    const table = screen.getByRole("table", { name: "Bảng nhân viên" });
    expect(within(table).getByRole("columnheader", { name: /Nhân viên/ })).toHaveAttribute("aria-sort", "ascending");
  });

  it("click header sort cập nhật URL và giữ q/team hiện có", () => {
    renderWithUrl("&view=staff&q=An&team=team%20x");
    const table = screen.getByRole("table", { name: "Bảng nhân viên" });
    const totalHeader = within(table).getByRole("columnheader", { name: /Tổng điểm/ });
    fireEvent.click(within(totalHeader).getByRole("button"));
    const search = decodeURIComponent(window.location.search);
    expect(search.includes("sort=total:desc")).toBe(true);
    const params = new URLSearchParams(window.location.search);
    expect(params.get("q")).toBe("An");
    expect(params.get("team")).toBe("team x");
    expect(params.get("view")).toBe("staff");
  });

  it("chuyển qua lại teams/staff canonical hoá sort theo view đang mở", () => {
    renderWithUrl("&view=teams");
    const teamNameHeader = screen.getByRole("columnheader", { name: /^Tổ đội/ });
    fireEvent.click(within(teamNameHeader).getByRole("button"));
    expect(new URLSearchParams(window.location.search).get("sort")).toBe("name:asc");

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Theo nhân viên" }), { button: 0 });
    let params = new URLSearchParams(window.location.search);
    expect(params.get("view")).toBe("staff");
    expect(params.get("sort")).toBeNull();
    const staffTable = screen.getByRole("table", { name: "Bảng nhân viên" });
    expect(within(staffTable).getByRole("columnheader", { name: /Điểm KPI/ })).toHaveAttribute("aria-sort", "descending");

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Theo tổ đội" }), { button: 0 });
    params = new URLSearchParams(window.location.search);
    expect(params.get("view")).toBe("teams");
    expect(params.get("sort")).toBe("name:asc");
    expect(screen.getByRole("columnheader", { name: /^Tổ đội/ })).toHaveAttribute("aria-sort", "ascending");
  });

  it("click dòng nhân viên mở modal và đưa selection lên URL làm deep-link", () => {
    renderWithUrl("&view=staff");
    const table = screen.getByRole("table", { name: "Bảng nhân viên" });
    fireEvent.click(within(table).getByText("An").closest("tr"));

    const dialog = getStaffDetailDialog();
    expect(within(dialog).getByRole("heading", { name: "An" })).toBeTruthy();
    expect(screen.getByTestId("export-menu").getAttribute("data-view")).toBe("staff");
    expect(decodeURIComponent(window.location.search)).toContain("staff=staff-an");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(queryStaffDetailDialog()).toBeNull();
    expect(decodeURIComponent(window.location.search)).not.toContain("staff=staff-an");
  });


  it("view staff wire export Excel toàn bộ và chi tiết qua handler legacy", () => {
    renderWithUrl("&view=staff");
    fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
    expect(mockViewerActionHandlers.handleExportStaffAll).toHaveBeenCalledTimes(1);

    const table = screen.getByRole("table", { name: "Bảng nhân viên" });
    fireEvent.click(within(table).getByText("An").closest("tr"));
    const dialog = getStaffDetailDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Xuất Excel" }));
    expect(mockViewerActionHandlers.handleExportStaffDetail).toHaveBeenCalledWith(
      mockReport.staff.byKey.get("staff-an"),
    );
  });

  it("đổi sort/search nhưng nhân viên vẫn còn trong kết quả thì modal vẫn mở", () => {
    renderWithUrl("&view=staff");
    const table = screen.getByRole("table", { name: "Bảng nhân viên" });
    fireEvent.click(within(table).getByText("An").closest("tr"));

    const totalHeader = within(table).getByRole("columnheader", { name: /Tổng điểm/ });
    fireEvent.click(within(totalHeader).getByRole("button"));
    expect(getStaffDetailDialog()).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Lọc nhanh nhân viên"), { target: { value: "0107654321" } });
    expect(getStaffDetailDialog()).toBeTruthy();
  });

  it("đổi search làm nhân viên đang chọn bị lọc mất thì modal đóng và export menu quay về tất cả", () => {
    renderWithUrl("&view=staff");
    const table = screen.getByRole("table", { name: "Bảng nhân viên" });
    fireEvent.click(within(table).getByText("An").closest("tr"));
    expect(getStaffDetailDialog()).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Lọc nhanh nhân viên"), { target: { value: "khong-ton-tai" } });
    expect(queryStaffDetailDialog()).toBeNull();
  });

  it("popstate khôi phục q/sort của view staff", () => {
    renderWithUrl("&view=staff");
    window.history.pushState({}, "", "/?tab=reports&view=staff&q=0101234567&sort=name:asc");
    fireEvent.popState(window);
    expect(screen.getByLabelText("Lọc nhanh nhân viên")).toHaveValue("0101234567");
    const table = screen.getByRole("table", { name: "Bảng nhân viên" });
    expect(within(table).getByRole("columnheader", { name: /Nhân viên/ })).toHaveAttribute("aria-sort", "ascending");
  });
});

describe("ReportViewer — task 2.9a URL của view Điểm cộng trừ", () => {
  function createAdjustment(overrides = {}) {
    return {
      id: "adj-1",
      category: "support_misc",
      categoryLabel: "Hỗ trợ khách hàng",
      month: "2026-11",
      status: "approved",
      staffName: "Đào Lan",
      teamName: "Tổ 1",
      totalPoints: 2,
      quantity: 1,
      companyName: "Công ty Ánh Dương",
      taxCode: "0101234567",
      note: "Hỗ trợ thông quan đêm",
      createdAt: "2026-11-05T10:30:00.000Z",
      updatedAt: "2026-11-05T11:00:00.000Z",
      approvedBy: "tp.minh",
      ...overrides,
    };
  }

  beforeEach(() => {
    window.history.replaceState({}, "", "/");
    mockReport.adjustments.list = [
      createAdjustment(),
      createAdjustment({
        id: "adj-2",
        staffName: "Lan Anh",
        totalPoints: 1,
        note: "Hỗ trợ xử lý hồ sơ",
        createdAt: "2026-11-04T10:30:00.000Z",
      }),
      createAdjustment({
        id: "adj-3",
        staffName: "Trần Bình",
        teamName: "Tổ 2",
        totalPoints: 4,
        status: "pending",
        approvedBy: "",
        createdAt: "2026-11-03T10:30:00.000Z",
      }),
    ];
  });

  afterEach(() => {
    mockReport.adjustments.list = [];
  });

  it("q/status/team/sort trên URL khôi phục đúng trạng thái sau reload", () => {
    renderWithUrl("&view=adjustments&q=lan&status=approved&team=T%E1%BB%95%201&sort=points:asc");

    expect(screen.getByLabelText("Tìm nhân viên, lý do hoặc công ty")).toHaveValue("lan");
    expect(screen.getByLabelText("Lọc theo trạng thái")).toHaveValue("approved");
    expect(screen.getByLabelText("Lọc theo tổ đội")).toHaveValue("Tổ 1");
    const table = screen.getByRole("table", { name: "Bảng điểm cộng trừ" });
    expect(within(table).getByRole("columnheader", { name: /Điểm/ })).toHaveAttribute("aria-sort", "ascending");
    const rows = within(table).getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Lan Anh")).toBeTruthy();
    expect(within(rows[1]).getByText("Đào Lan")).toBeTruthy();
    expect(within(table).queryByText("Trần Bình")).toBeNull();
  });

  it("search/filter/sort cập nhật URL và giữ view=adjustments", () => {
    renderWithUrl("&view=adjustments");

    fireEvent.change(screen.getByLabelText("Tìm nhân viên, lý do hoặc công ty"), { target: { value: "lan" } });
    fireEvent.change(screen.getByLabelText("Lọc theo trạng thái"), { target: { value: "approved" } });
    fireEvent.change(screen.getByLabelText("Lọc theo tổ đội"), { target: { value: "Tổ 1" } });
    const table = screen.getByRole("table", { name: "Bảng điểm cộng trừ" });
    fireEvent.click(within(within(table).getByRole("columnheader", { name: /Điểm/ })).getByRole("button"));

    const params = new URLSearchParams(window.location.search);
    expect(params.get("view")).toBe("adjustments");
    expect(params.get("q")).toBe("lan");
    expect(params.get("status")).toBe("approved");
    expect(params.get("team")).toBe("Tổ 1");
    expect(params.get("sort")).toBe("points:desc");
  });

  it("popstate khôi phục q/status/team/sort của view adjustments", () => {
    renderWithUrl("&view=adjustments");
    window.history.pushState({}, "", "/?tab=reports&view=adjustments&q=lan&status=approved&team=T%E1%BB%95%201&sort=points:asc");
    fireEvent.popState(window);

    expect(screen.getByLabelText("Tìm nhân viên, lý do hoặc công ty")).toHaveValue("lan");
    expect(screen.getByLabelText("Lọc theo trạng thái")).toHaveValue("approved");
    expect(screen.getByLabelText("Lọc theo tổ đội")).toHaveValue("Tổ 1");
    const table = screen.getByRole("table", { name: "Bảng điểm cộng trừ" });
    expect(within(table).getByRole("columnheader", { name: /Điểm/ })).toHaveAttribute("aria-sort", "ascending");
  });

  it("chuyển từ staff sang adjustments canonical hoá sort theo view đích", () => {
    renderWithUrl("&view=staff&sort=total:desc");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Điểm cộng trừ" }), { button: 0 });

    const params = new URLSearchParams(window.location.search);
    expect(params.get("view")).toBe("adjustments");
    expect(params.get("sort")).toBeNull();
    const table = screen.getByRole("table", { name: "Bảng điểm cộng trừ" });
    expect(within(table).getByRole("columnheader", { name: /Ngày/ })).toHaveAttribute("aria-sort", "descending");
  });
});

describe("ReportViewer — click-through tu tab Diem cong tru (spec report-adjustments-stats R3)", () => {
  const saved = {};
  beforeEach(() => {
    window.history.replaceState({}, "", "/");
    saved.staffList = mockReport.staff.list;
    saved.staffByKey = mockReport.staff.byKey;
    saved.adjList = mockReport.adjustments.list;
    mockReport.staff.list = [
      { key: "pham quoc bao", name: "Phạm Quốc Bảo", team: "Tổ 2", stats: { decls: 39 }, adjustmentMetrics: { totalPoints: 0 } },
    ];
    mockReport.staff.byKey = new Map(mockReport.staff.list.map((row) => [row.key, row]));
    mockReport.adjustments.list = [
      {
        id: "slip-ct-1",
        category: "correction_staff",
        month: "2026-11",
        status: "approved",
        staffName: "Phạm Quốc Bảo",
        teamName: "Tổ 2",
        totalPoints: -1.5,
        quantity: 1,
      },
    ];
  });
  afterEach(() => {
    mockReport.staff.list = saved.staffList;
    mockReport.staff.byKey = saved.staffByKey;
    mockReport.adjustments.list = saved.adjList;
  });

  it("bam ten nhan vien trong bang loi -> chuyen sang view Theo nhan vien voi dialog mo (click-through)", () => {
    renderWithUrl("&view=adjustments");
    const errorPanel = screen.getByText("Lỗi trên 100 tờ khai").closest("section");
    const staffButton = within(errorPanel).getByRole("button", { name: "Phạm Quốc Bảo" });
    fireEvent.click(staffButton);
    // Spec requirements R3.5: mo dialog cua nguoi do trong view "Theo nhan vien".
    expect(window.location.search).toContain("view=staff");
    expect(window.location.search).toContain("staff=pham+quoc+bao");
    expect(getStaffDetailDialog()).toBeTruthy();
  });
});

describe("ReportViewer — view Theo hai quan (spec hq-office-stats D6)", () => {
  const HQ_OFFICES = [
    {
      maHq: "18A3",
      displayName: "HQ Bắc Ninh",
      decls: 3,
      share: 0.6,
      loaiHinh: [{ code: "B11", decls: 3 }],
      topStaff: { staffKey: "nguyen-van-an", staffName: "Nguyễn Văn An", decls: 2 },
    },
    {
      maHq: "",
      displayName: "Chưa rõ chi cục",
      decls: 2,
      share: 0.4,
      loaiHinh: [{ code: "B11", decls: 2 }],
      topStaff: null,
    },
  ];

  const saved = {};
  beforeEach(() => {
    window.history.replaceState({}, "", "/");
    saved.offices = mockReport.offices;
    saved.staffList = mockReport.staff.list;
    saved.staffByKey = mockReport.staff.byKey;
    mockReport.offices = HQ_OFFICES.map((office) => ({ ...office }));
    mockReport.staff.list = [
      { key: "nguyen-van-an", name: "Nguyễn Văn An", rows: [], companies: [] },
    ];
    mockReport.staff.byKey = new Map(mockReport.staff.list.map((row) => [row.key, row]));
  });

  afterEach(() => {
    mockReport.offices = saved.offices;
    mockReport.staff.list = saved.staffList;
    mockReport.staff.byKey = saved.staffByKey;
  });

  it("view=hq -> hien thi view Theo hai quan, khong render overview", () => {
    renderWithUrl("&view=hq");
    expect(screen.getByTestId("report-hq-view")).toBeTruthy();
    expect(screen.queryByTestId("report-view-overview")).toBeNull();
  });

  it("du lieu offices cua read model chay vao bang: ten chi cuc hien thi", () => {
    renderWithUrl("&view=hq");
    expect(screen.getAllByText("HQ Bắc Ninh").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Chưa rõ chi cục/).length).toBeGreaterThan(0);
  });

  it("tab Theo hai quan xuat hien trong thanh tab cho admin", () => {
    renderWithUrl("");
    expect(screen.getByRole("tab", { name: "Theo hải quan" })).toBeTruthy();
  });

  it("khach van doc duoc view hq (tab hien, view render)", () => {
    window.history.replaceState({}, "", "/?tab=reports&view=hq");
    render(<ReportViewer currentUser={null} />);
    expect(screen.getByRole("tab", { name: "Theo hải quan" })).toBeTruthy();
    expect(screen.getByTestId("report-hq-view")).toBeTruthy();
  });

  it("bam ten nhan vien khai nhieu nhat -> chuyen sang view Theo nhan vien dung nguoi (dung chung co che focus)", () => {
    renderWithUrl("&view=hq");
    fireEvent.click(screen.getByRole("button", { name: "Nguyễn Văn An" }));
    expect(window.location.search).toContain("view=staff");
    expect(window.location.search).toContain("staff=nguyen-van-an");
  });
});
