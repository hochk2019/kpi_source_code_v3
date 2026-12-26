import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import ReportViewer from "@/components/ReportViewer.tsx";

import { DECL_KEY, KPI_ADJUSTMENTS_KEY, RULES_KEY } from "@/lib/store.js";

import { DEFAULT_RULES } from "@/lib/rules.js";

import { clearStorageCache, setItem as sharedSetItem } from "@/lib/storageClient.js";

import { installMockApi } from "./helpers/mockApi.js";

const REPORT_PREFS_STORAGE_KEY = "kpi_report_viewer_prefs_v1";

function ensureTestGlobals() {
  if (!globalThis.ResizeObserver) {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}

        unobserve() {}

        disconnect() {}
      }
    );
  }
}

beforeEach(() => {
  window.history.replaceState({}, "", "/");
  clearStorageCache();
  ensureTestGlobals();
  installMockApi();
  window.localStorage.setItem(
    REPORT_PREFS_STORAGE_KEY,
    JSON.stringify({
      quickRange: "all_time",
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("ReportViewer", () => {
  it("hiển thị dashboard tổng quan và dữ liệu nhân viên theo quy tắc hiện hành", async () => {
    const rows = [
      {
        date: "2024-08-01",
        so_tk: "10234567890",
        loai_hinh: "E11",
        num_items: 10,
        licenses: 1,
        nhan_vien: "Phương",
        team: "Team 1",
        mst: "0101234567",
        cong_ty: "Công ty A",
      },
      {
        date: "2024-08-05",
        so_tk: "30234567890",
        loai_hinh: "B11",
        num_items: 15,
        licenses: 2,
        nhan_vien: "Tuấn",
        team: "Team 2",
        mst: "0201234567",
        cong_ty: "Công ty B",
      },
    ];

    const rules = JSON.parse(JSON.stringify(DEFAULT_RULES));
    rules.name = "Rules tháng 8";
    rules.applyFrom = "2024-08-01";

    await sharedSetItem(DECL_KEY, JSON.stringify(rows));
    await sharedSetItem(RULES_KEY, JSON.stringify(rules));
    await sharedSetItem(
      KPI_ADJUSTMENTS_KEY,
      JSON.stringify([
        {
          id: "adj-test-1",
          category: "support_fixed",
          month: "2024-08",
          staffName: "Phương",
          teamName: "Team 1",
          quantity: 1,
          unitPoints: 5,
          totalPoints: 5,
          status: "approved",
          references: ["10234567890"],
          note: "Hỗ trợ thông quan",
          createdAt: "2024-08-02T00:00:00Z",
          updatedAt: "2024-08-02T00:00:00Z",
          history: [],
        },
      ])
    );

    render(<ReportViewer />);

    // Overview mac dinh: tong quan so luong to khai hien thi ngay
    expect((await screen.findAllByText(/tờ khai/i)).length).toBeGreaterThan(0);

    // Ten rule va dong thong tin gop (so to khai + khoang ngay dd/mm/yyyy) nam trong popover "Tuy chon"
    // (cng-3eqm: gop Thong tin bao cao vao Bo quy tac KPI, bo dong trung)
    fireEvent.click(screen.getByRole("button", { name: /tùy chọn/i }));
    expect((await screen.findAllByText(/Rules tháng 8/)).length).toBeGreaterThan(0);
    // Dong gop "so to khai • tu ngay → den ngay" hien trong popover; dinh dang dd/mm/yyyy chinh xac
    // duoc ghim o test cap unit reportingPanels.test.jsx (ky all_time khong bien nen ngay hien "…")
    expect(await screen.findByText(/tờ khai •/)).toBeTruthy();

    // Chuyen sang view Theo nhan vien de kiem du lieu nhan vien
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Theo nhân viên" }), { button: 0 });
    expect((await screen.findAllByText("Phương")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Team 1").length).toBeGreaterThan(0);

    // Chuyen sang view Diem cong tru (spec adjustments-tab-redo, y tuong B): chi tiet nguoi dau danh sach.
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Điểm cộng trừ" }), { button: 0 });
    const recentTable = await screen.findByRole("table", { name: "Phiếu gần nhất của Phương" });
    expect(within(recentTable).getAllByRole("row")).toHaveLength(2);
    expect(screen.getByText("1 phiếu đã duyệt")).toBeTruthy();
  });

  it('nhãn bộ đang áp dụng trong ô chọn quy tắc kết thúc bằng (theo ngày tờ khai)', async () => {
    const legacyRules = JSON.parse(JSON.stringify(DEFAULT_RULES));
    legacyRules.id = "legacy-kpi";
    legacyRules.name = "Legacy KPI";
    legacyRules.version = 3;

    const otherRules = JSON.parse(JSON.stringify(DEFAULT_RULES));
    otherRules.id = "other-kpi";
    otherRules.name = "Other KPI";
    otherRules.version = 1;

    await sharedSetItem(
      RULES_KEY,
      JSON.stringify({
        version: 2,
        activeId: "legacy-kpi",
        sets: [legacyRules, otherRules],
      })
    );

    render(<ReportViewer />);

    fireEvent.click(screen.getByRole("button", { name: /tùy chọn/i }));
    const ruleSelect = await screen.findByLabelText(/bộ quy tắc kpi/i);
    const options = Array.from(ruleSelect.querySelectorAll("option"));
    const active = options.find((o) => o.value === "legacy-kpi");
    const inactive = options.find((o) => o.value === "other-kpi");
    expect(active.textContent).toMatch(/ \(theo ngày tờ khai\)$/);
    expect(inactive.textContent).not.toContain("theo ngày tờ khai");
  });

  it("dùng reporting view cho cả baseline khi người dùng chọn rule khác rule đang áp dụng", async () => {
    const legacyRules = JSON.parse(JSON.stringify(DEFAULT_RULES));
    legacyRules.id = "legacy-kpi";
    legacyRules.name = "Legacy KPI";
    legacyRules.applyFrom = "2024-08-01";

    const boostedRules = JSON.parse(JSON.stringify(DEFAULT_RULES));
    boostedRules.id = "boosted-kpi";
    boostedRules.name = "Boosted KPI";
    boostedRules.applyFrom = "2024-08-15";

    await sharedSetItem(
      RULES_KEY,
      JSON.stringify({
        version: 2,
        activeId: "legacy-kpi",
        sets: [legacyRules, boostedRules],
      })
    );

    window.localStorage.setItem(
      REPORT_PREFS_STORAGE_KEY,
      JSON.stringify({
        quickRange: "all_time",
        ruleId: "boosted-kpi",
      })
    );

    const fetchMock = installMockApi();

    render(<ReportViewer />);

    await waitFor(() => {
      const viewCalls = fetchMock.mock.calls.filter(([url]) => String(url).includes("/api/v4/reporting/view"));
      expect(viewCalls.length).toBeGreaterThanOrEqual(2);
    });

    const summaryCalls = fetchMock.mock.calls.filter(([url]) => String(url).includes("/api/v4/reporting/summary"));
    expect(summaryCalls).toHaveLength(0);
  });

  it("gắn shell semantics rõ ràng cho panel điều khiển và lịch gửi báo cáo", async () => {
    await sharedSetItem(
      DECL_KEY,
      JSON.stringify([
        {
          date: "2024-08-01",
          so_tk: "10234567890",
          loai_hinh: "E11",
          num_items: 10,
          licenses: 1,
          nhan_vien: "Phương",
          team: "Team 1",
          mst: "0101234567",
          cong_ty: "Công ty A",
        },
      ])
    );
    await sharedSetItem(RULES_KEY, JSON.stringify(DEFAULT_RULES));

    render(<ReportViewer currentUser={{ role: "admin", username: "admin", permissions: { reportsSchedule: true, accountManage: true } }} />);

    expect((await screen.findAllByRole("group", { name: /điều khiển báo cáo kpi/i })).length).toBeGreaterThan(0);
    expect(screen.queryByRole("tab", { name: "Lịch gửi báo cáo" })).toBeNull();
    expect(screen.queryByRole("region", { name: /lịch gửi báo cáo kpi/i })).toBeNull();
  });

  it("bấm Tải lại chỉ làm mới báo cáo đúng kỳ, không tải decl_rows_v1", async () => {
    await sharedSetItem(RULES_KEY, JSON.stringify(DEFAULT_RULES));
    window.localStorage.setItem(
      REPORT_PREFS_STORAGE_KEY,
      JSON.stringify({
        quickRange: "custom",
        from: "2026-11-01",
        to: "2026-11-30",
      }),
    );

    const fetchMock = installMockApi();
    render(<ReportViewer />);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) => String(url).includes("/api/v4/reporting/view")),
      ).toBe(true);
    });

    const reloadButton = await screen.findByRole("button", { name: "Tải lại" });
    await waitFor(() => {
      expect(reloadButton).not.toBeDisabled();
    });

    const callsBeforeReload = fetchMock.mock.calls.length;
    fireEvent.click(reloadButton);

    await waitFor(() => {
      const newCalls = fetchMock.mock.calls.slice(callsBeforeReload);
      const viewCalls = newCalls.filter(([url]) => String(url).includes("/api/v4/reporting/view"));
      expect(viewCalls.length).toBeGreaterThan(0);
      expect(
        viewCalls.some(([url]) => {
          const text = String(url);
          return text.includes("2026-11-01") && text.includes("2026-11-30");
        }),
      ).toBe(true);
    });

    const newCalls = fetchMock.mock.calls.slice(callsBeforeReload);
    const storageCalls = newCalls.filter(([url]) => String(url).includes("/api/v4/shared-sync/storage/"));
    expect(storageCalls.length).toBeGreaterThan(0);
    for (const [url] of storageCalls) {
      expect(String(url)).not.toContain(DECL_KEY);
    }
  });

  it("tách report workspace thành insight, drill-down và lịch gửi theo thứ tự đọc mobile-first", async () => {
    await sharedSetItem(
      DECL_KEY,
      JSON.stringify([
        {
          date: "2024-08-01",
          so_tk: "10234567890",
          loai_hinh: "E11",
          num_items: 10,
          licenses: 1,
          nhan_vien: "Phương",
          team: "Team 1",
          mst: "0101234567",
          cong_ty: "Công ty A",
        },
      ])
    );
    await sharedSetItem(RULES_KEY, JSON.stringify(DEFAULT_RULES));

    render(<ReportViewer currentUser={{ role: "admin", username: "admin", permissions: { reportsSchedule: true, accountManage: true } }} />);

    // Layout 5 view: moi view render panel tuong ung (spec ui-refresh-2026 task 2.2)
    // Overview mac dinh: khoi ghi chu da bo (report-page-upgrade B3, D5)
    // cng-y4hj: "Cach tinh diem" + "Sao chep lien ket" khong con la nut rieng tren hang;
    // chung nam trong popover "Tuy chon" gop 3 nut thanh 1
    expect(screen.queryByRole("region", { name: /ghi chú báo cáo kpi/i })).toBeNull();
    expect(document.getElementById("report-viewer-notes")).toBeNull();
    expect(screen.queryByRole("button", { name: "Cách tính điểm" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Sao chép liên kết" })).toBeNull();
    expect(await screen.findByRole("button", { name: /tùy chọn/i })).toBeTruthy();
    expect((await screen.findAllByRole("group", { name: /điều khiển báo cáo kpi/i })).length).toBeGreaterThan(0);

    // View Theo to doi: explorer region + anchor
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Theo tổ đội" }), { button: 0 });
    expect((await screen.findAllByRole("region", { name: /khám phá phạm vi báo cáo kpi/i })).length).toBeGreaterThan(0);
    expect(document.getElementById("report-viewer-explorer")).toBeTruthy();
    expect(document.getElementById("report-viewer-notes")).toBeNull();
    expect(screen.queryByRole("tab", { name: "Lịch gửi báo cáo" })).toBeNull();
    expect(document.getElementById("report-viewer-schedule")).toBeNull();
  });
});
