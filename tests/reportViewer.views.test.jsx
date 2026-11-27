import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

vi.mock("@/components/reporting/useReportViewerReadModel.js", () => ({
  default: () => ({
    report: mockReport,
    reportLoading: false,
    reportError: "",
    reloading: false,
    baselineSummary: null,
    handleReloadData: vi.fn(),
    bumpVersion: vi.fn(),
    version: 0,
    scheduleReadModel: { items: [], total: 0, aggregateStatus: null },
  }),
}));

vi.mock("@/components/reporting/useReportViewerActions.js", () => ({
  default: () => ({
    scheduleDraft: {},
    editingScheduleId: null,
    exporting: false,
    handleScheduleFieldChange: vi.fn(),
    handleToggleScheduleFormat: vi.fn(),
    handleToggleDeliveryChannel: vi.fn(),
    handleEditSchedule: vi.fn(),
    handleResetScheduleForm: vi.fn(),
    handleSaveSchedule: vi.fn(),
    handleDeleteSchedule: vi.fn(),
    handleExportStaffAll: vi.fn(),
    handleExportStaffDetail: vi.fn(),
    handleExportTeamAll: vi.fn(),
    handleExportTeamDetail: vi.fn(),
  }),
}));

vi.mock("@/components/reporting/useReportViewerTemplates.js", () => ({
  default: () => ({
    templates: [],
    selectedTemplateId: "",
    appliedTemplate: null,
    appliedTemplateUpdatedAt: null,
    templateBusy: false,
    templateSaving: false,
    handleSelectTemplate: vi.fn(),
    handleApplySelectedTemplate: vi.fn(),
    handleSaveTemplateAsNew: vi.fn(),
    handleOverwriteSelectedTemplate: vi.fn(),
    handleDeleteSelectedTemplate: vi.fn(),
    handleRefreshTemplates: vi.fn(),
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
  ReportingSchedulePanel: () => <div data-testid="schedule-panel" />,
}));

vi.mock("@/components/reporting/ReportingScopeExplorerPanel.jsx", () => ({
  // Mock-seam trung thực: hiển thị đúng dữ liệu bảng doanh nghiệp mà ReportViewer
  // truyền xuống, để test kiểm chứng logic lọc/dead-mode ở tầng ReportViewer
  // mà không re-test rendering bên trong section.
  ReportingScopeExplorerPanel: (props) => (
    <div data-testid="explorer-panel" data-scope={props.scope}>
      {(props.filteredCompanySummaryStaff || []).map((row) => (
        <span key={row.mst} data-testid="company-row-stub">{row.cong_ty}</span>
      ))}
    </div>
  ),
}));

vi.mock("@/components/reporting/ReportingAdjustmentsPanel.jsx", () => ({
  ReportingAdjustmentsPanel: () => <div data-testid="adjustments-panel" />,
}));

vi.mock("@/components/reporting/ReportViewerExportMenu", () => ({
  ReportViewerExportMenu: () => <div data-testid="export-menu" />,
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
  return render(<ReportViewer currentUser={{ role: "admin" }} {...props} />);
}

describe("ReportViewer — 5 view theo URL", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/");
  });

  it("khong co view param -> hien thi overview", () => {
    renderWithUrl("");
    expect(screen.getByTestId("report-view-overview")).toBeTruthy();
    expect(screen.queryByTestId("explorer-panel")).toBeNull();
  });

  it("view=teams -> hien thi explorer voi scope team", () => {
    renderWithUrl("&view=teams");
    expect(screen.getByTestId("explorer-panel").getAttribute("data-scope")).toBe("team");
    expect(screen.queryByTestId("report-view-overview")).toBeNull();
  });

  it("view=staff -> hien thi explorer voi scope staff", () => {
    renderWithUrl("&view=staff");
    expect(screen.getByTestId("explorer-panel").getAttribute("data-scope")).toBe("staff");
  });

  it("view=adjustments -> hien thi panel diem cong tru", () => {
    renderWithUrl("&view=adjustments");
    expect(screen.getByTestId("adjustments-panel")).toBeTruthy();
    expect(screen.queryByTestId("explorer-panel")).toBeNull();
  });

  it("view=schedule voi admin -> hien thi panel lich va export audit nhung", async () => {
    renderWithUrl("&view=schedule");
    expect(screen.getByTestId("schedule-panel")).toBeTruthy();
    expect(await screen.findByTestId("export-audit-report")).toBeTruthy();
  });

  it("view=schedule voi khach -> fallback ve overview", () => {
    window.history.replaceState({}, "", "/?tab=reports&view=schedule");
    render(<ReportViewer currentUser={null} />);
    expect(screen.getByTestId("report-view-overview")).toBeTruthy();
    expect(screen.queryByTestId("schedule-panel")).toBeNull();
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
    expect(screen.getByTestId("explorer-panel").getAttribute("data-scope")).toBe("team");
    expect(screen.getByTestId("controls-from").textContent).toBe("2026-10-05");
  });

  it("khach khong nhin thay tab Lich gui bao cao", () => {
    window.history.replaceState({}, "", "/?tab=reports");
    render(<ReportViewer currentUser={null} />);
    expect(screen.queryByRole("tab", { name: "Lịch gửi báo cáo" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Tổng quan" })).toBeTruthy();
  });
});

describe("ReportViewer — task 2.5 tích hợp doanh nghiệp", () => {
  const COMPANY_ROWS = [
    { cong_ty: "Công ty An Phát", mst: "0101234567", staff: "An", team: "Team X", decls: 8, kpi: 40, loai_hinh: "E31" },
    { cong_ty: "Công ty Bình Minh", mst: "0107654321", staff: "Bình", team: "Team Y", decls: 5, kpi: 25, loai_hinh: "B11" },
  ];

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
    mockDeclRows.rows = [];
    mockRefreshDeclRows.mockClear();
  });

  afterEach(() => {
    mockReport.companies.rows = [];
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

  it("view staff summary hiển thị bảng doanh nghiệp có dữ liệu (regression mode company chết)", () => {
    renderWithUrl("&view=staff");
    expect(screen.getByText("Công ty An Phát")).toBeTruthy();
    expect(screen.getByText("Công ty Bình Minh")).toBeTruthy();
  });

  it("click công ty ở overview chuyển sang view staff, chỉ còn dòng của MST đó", () => {
    seedCompanyInsightsInPeriod();
    renderWithUrl("");
    const row = screen
      .getAllByTestId("ranked-row-name")
      .find((el) => el.textContent.includes("An Phát"));
    fireEvent.click(row);
    expect(screen.getByTestId("explorer-panel").getAttribute("data-scope")).toBe("staff");
    expect(screen.getByText("Công ty An Phát")).toBeTruthy();
    expect(screen.queryByText("Công ty Bình Minh")).toBeNull();
  });

  it("sau click-through có chip lọc MST; bấm xoá khôi phục đủ các dòng", () => {
    seedCompanyInsightsInPeriod();
    renderWithUrl("");
    const row = screen
      .getAllByTestId("ranked-row-name")
      .find((el) => el.textContent.includes("An Phát"));
    fireEvent.click(row);
    const clearButton = screen.getByRole("button", { name: /xoá lọc doanh nghiệp/i });
    expect(clearButton).toBeTruthy();
    fireEvent.click(clearButton);
    expect(screen.getByText("Công ty An Phát")).toBeTruthy();
    expect(screen.getByText("Công ty Bình Minh")).toBeTruthy();
  });
});
