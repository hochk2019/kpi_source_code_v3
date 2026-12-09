import React from "react";

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  REPORT_PREFS_STORAGE_KEY,
  buildReportTemplatePayload,
  loadReportPreferences,
  sanitizeColumnVisibility,
  sanitizeReportTemplateFilters,
  sanitizeTopStaffVisibleCount,
  sanitizeTrendMonths,
  useReportViewerPreferences,
} from "@/components/reporting/useReportViewerPreferences.js";

describe("useReportViewerPreferences", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("loads stored preferences and normalizes persisted fields", async () => {
    window.localStorage.setItem(
      REPORT_PREFS_STORAGE_KEY,
      JSON.stringify({
        quickRange: "custom",
        from: "2024-08-01",
        to: "2024-08-31",
        scope: "team",
        selectedStaff: "staff-a",
        selectedTeam: "team-a",
        staffSortKey: "decls",
        teamSortKey: "licenses",
        topStaffMetric: "decls",
        topStaffVisibleCount: 20,
        columns: { items: false, co: false, ignored: false },
        ruleId: " boosted-kpi ",
        adjustmentPageSize: 20,
        detailPageSize: 300,
        scheduleCollapsed: true,
      }),
    );

    const { result } = renderHook(() => useReportViewerPreferences());

    expect(result.current.quickRange).toBe("custom");
    expect(result.current.from).toBe("2024-08-01");
    expect(result.current.to).toBe("2024-08-31");
    // scope/selectedStaff là preference của explorer cũ, đã gỡ ở E4: hook không còn expose.
    expect(result.current.scope).toBeUndefined();
    expect(result.current.selectedStaff).toBeUndefined();
    expect(result.current.selectedTeam).toBe("team-a");
    expect(result.current.staffSortKey).toBe("decls");
    expect(result.current.teamSortKey).toBe("licenses");
    expect(result.current.topStaffMetric).toBe("decls");
    expect(result.current.topStaffVisibleCount).toBe(20);
    expect(result.current.columnVisibility.items).toBe(false);
    expect(result.current.columnVisibility.co).toBe(false);
    expect(result.current.exportColumns).toEqual({ items: false, co: false });
    expect(result.current.selectedRuleId).toBe("boosted-kpi");
    expect(result.current.adjustmentPageSize).toBeUndefined();
    expect(result.current.adjustmentPage).toBeUndefined();
    expect(result.current.detailPageSize).toBe(300);
    expect(result.current.scheduleCollapsed).toBeUndefined();
  });

  it("persists sanitized updates for quick range and detail page size without stale adjustment pagination", async () => {
    const { result } = renderHook(() => useReportViewerPreferences());

    act(() => {
      result.current.handleQuickRangeChange("all_time");
    });

    act(() => {
      result.current.handleDetailPageSizeCustomInputChange({ target: { value: "999" } });
    });

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(REPORT_PREFS_STORAGE_KEY) || "{}");
      expect(saved.quickRange).toBe("all_time");
      expect(saved).not.toHaveProperty("adjustmentPageSize");
      expect(saved).not.toHaveProperty("scheduleCollapsed");
      expect(saved.detailPageSize).toBe(500);
    });

    expect(result.current.detailPageSizeMode).toBe("custom");
    expect(result.current.detailPageSize).toBe(500);
    expect(result.current.detailPageSizeCustomInput).toBe("500");
  });

  it("guards invalid localStorage payloads and only keeps known export columns", () => {
    window.localStorage.setItem(REPORT_PREFS_STORAGE_KEY, "{bad json");

    expect(loadReportPreferences()).toEqual({});
    expect(
      sanitizeColumnVisibility({
        items: false,
        licenses: false,
        extra: false,
      }),
    ).toEqual({
      items: false,
      licenses: false,
    });
  });

  it("builds and applies a sanitized report template snapshot", async () => {
    const { result } = renderHook(() => useReportViewerPreferences());

    act(() => {
      result.current.applyTemplateFilters({
        quickRange: "custom",
        from: "2024-09-01",
        to: "2024-09-30",
        scope: "team",
        selectedStaff: "staff-9",
        selectedTeam: "team-2",
        staffSortKey: "decls",
        teamSortKey: "licenses",
        topStaffMetric: "decls",
        topStaffVisibleCount: 20,
        columns: { items: false, licenseCodes: false, ignored: false },
        ruleId: " custom-rule ",
        adjustmentPageSize: 20,
        detailPageSize: 180,
      });
    });

    await waitFor(() => {
      expect(result.current.selectedRuleId).toBe("custom-rule");
    });

    expect(result.current.quickRange).toBe("custom");
    expect(result.current.from).toBe("2024-09-01");
    expect(result.current.to).toBe("2024-09-30");
    // Template cũ còn key scope/selectedStaff vẫn áp dụng không lỗi, nhưng hook bỏ qua chúng (E4).
    expect(result.current.selectedStaff).toBeUndefined();
    expect(result.current.selectedTeam).toBe("team-2");
    expect(result.current.staffSortKey).toBe("decls");
    expect(result.current.teamSortKey).toBe("licenses");
    expect(result.current.topStaffMetric).toBe("decls");
    expect(result.current.topStaffVisibleCount).toBe(20);
    expect(result.current.columnVisibility.items).toBe(false);
    expect(result.current.columnVisibility.licenseCodes).toBe(false);
    expect(result.current.adjustmentPageSize).toBeUndefined();
    expect(result.current.detailPageSize).toBe(180);
    expect(result.current.templatePayload).not.toHaveProperty("adjustmentPageSize");
    expect(result.current.templatePayload).toEqual(
      buildReportTemplatePayload({
        quickRange: "custom",
        from: "2024-09-01",
        to: "2024-09-30",
        selectedTeam: "team-2",
        staffSortKey: "decls",
        teamSortKey: "licenses",
        topStaffMetric: "decls",
        topStaffVisibleCount: 20,
        columns: { items: false, licenseCodes: false },
        ruleId: "custom-rule",
        detailPageSize: 180,
      }),
    );
    expect(result.current.templatePayload).not.toHaveProperty("scope");
    expect(result.current.templatePayload).not.toHaveProperty("selectedStaff");

    const sanitizedTemplate = sanitizeReportTemplateFilters({
      quickRange: "all_time",
      scope: "invalid",
      topStaffVisibleCount: "999",
    });
    expect(sanitizedTemplate).toMatchObject({
      quickRange: "all_time",
      topStaffVisibleCount: "auto",
    });
    expect(sanitizedTemplate).not.toHaveProperty("scope");
    expect(sanitizedTemplate).not.toHaveProperty("selectedStaff");
  });

  it("sanitizeTopStaffVisibleCount: chấp nhận auto/5/10/20/all, giá trị lạ về mặc định auto (report-page-upgrade C2)", () => {
    expect(sanitizeTopStaffVisibleCount("all")).toBe("all");
    expect(sanitizeTopStaffVisibleCount("auto")).toBe("auto");
    expect(sanitizeTopStaffVisibleCount(5)).toBe(5);
    expect(sanitizeTopStaffVisibleCount("10")).toBe(10);
    expect(sanitizeTopStaffVisibleCount(20)).toBe(20);
    expect(sanitizeTopStaffVisibleCount(12)).toBe("auto");
    expect(sanitizeTopStaffVisibleCount(undefined)).toBe("auto");
  });

  it("topStaffVisibleCount: người chưa lưu lựa chọn thấy auto, giá trị 10 đã lưu được giữ", () => {
    const first = renderHook(() => useReportViewerPreferences());
    expect(first.result.current.topStaffVisibleCount).toBe("auto");
    first.unmount();

    window.localStorage.setItem(REPORT_PREFS_STORAGE_KEY, JSON.stringify({ topStaffVisibleCount: 10 }));
    const second = renderHook(() => useReportViewerPreferences());
    expect(second.result.current.topStaffVisibleCount).toBe(10);
    second.unmount();
  });

  it("sanitizeTeamPanelView: bốn chế độ, giá trị lạ về share", async () => {
    const { sanitizeTeamPanelView } = await import("../src/components/reporting/useReportViewerPreferences.js");
    for (const mode of ["share", "rank", "trend", "prev"]) {
      expect(sanitizeTeamPanelView(mode)).toBe(mode);
    }
    expect(sanitizeTeamPanelView("pie")).toBe("share");
    expect(sanitizeTeamPanelView(undefined)).toBe("share");
  });

  it("teamPanelView: mặc định share, đọc rank/trend/prev đã lưu, giá trị lạ về share, đổi thì persist", async () => {
    const first = renderHook(() => useReportViewerPreferences());
    expect(first.result.current.teamPanelView).toBe("share");
    first.unmount();

    window.localStorage.setItem(REPORT_PREFS_STORAGE_KEY, JSON.stringify({ teamPanelView: "rank" }));
    const second = renderHook(() => useReportViewerPreferences());
    expect(second.result.current.teamPanelView).toBe("rank");
    second.unmount();

    window.localStorage.setItem(REPORT_PREFS_STORAGE_KEY, JSON.stringify({ teamPanelView: "pie" }));
    const third = renderHook(() => useReportViewerPreferences());
    expect(third.result.current.teamPanelView).toBe("share");

    act(() => {
      third.result.current.setTeamPanelView("prev");
    });
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(REPORT_PREFS_STORAGE_KEY) || "{}");
      expect(saved.teamPanelView).toBe("prev");
    });
    third.unmount();
  });

  it("địa chỉ trang thắng tùy chọn đã lưu: kỳ tùy chọn và kỳ nhanh (report-page-upgrade B2)", () => {
    window.localStorage.setItem(
      REPORT_PREFS_STORAGE_KEY,
      JSON.stringify({ quickRange: "custom", from: "2026-01-01", to: "2026-01-31" }),
    );
    window.history.replaceState({}, "", "/?tab=reports&range=custom&from=2026-11-01&to=2026-11-30");
    const custom = renderHook(() => useReportViewerPreferences());
    expect(custom.result.current.quickRange).toBe("custom");
    expect(custom.result.current.from).toBe("2026-11-01");
    expect(custom.result.current.to).toBe("2026-11-30");
    custom.unmount();

    window.history.replaceState({}, "", "/?tab=reports&range=last_month");
    const quick = renderHook(() => useReportViewerPreferences());
    expect(quick.result.current.quickRange).toBe("last_month");
    quick.unmount();

    window.history.replaceState({}, "", "/?tab=reports&range=custom&from=2026-11-30&to=2026-11-01");
    const invalid = renderHook(() => useReportViewerPreferences());
    expect(invalid.result.current.from).toBe("2026-01-01");
    invalid.unmount();
    window.history.replaceState({}, "", "/");
  });

  it("companyCount: mặc định 5, đọc 10/20 đã lưu, giá trị lạ về 5, đổi thì persist", async () => {
    const first = renderHook(() => useReportViewerPreferences());
    expect(first.result.current.companyCount).toBe(5);
    first.unmount();

    window.localStorage.setItem(REPORT_PREFS_STORAGE_KEY, JSON.stringify({ companyCount: 20 }));
    const second = renderHook(() => useReportViewerPreferences());
    expect(second.result.current.companyCount).toBe(20);
    second.unmount();

    window.localStorage.setItem(REPORT_PREFS_STORAGE_KEY, JSON.stringify({ companyCount: 12 }));
    const third = renderHook(() => useReportViewerPreferences());
    expect(third.result.current.companyCount).toBe(5);

    act(() => {
      third.result.current.setCompanyCount(10);
    });
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(REPORT_PREFS_STORAGE_KEY) || "{}");
      expect(saved.companyCount).toBe(10);
    });
    third.unmount();
  });

  it("link view=teams&team=<key> mở sẵn tổ đó, thắng tổ đã lưu trong tùy chọn (cng-d1z1)", () => {
    window.localStorage.setItem("kpi_report_viewer_prefs_v1", JSON.stringify({ selectedTeam: "to-1" }));
    window.history.replaceState({}, "", "/?tab=reports&view=teams&team=to-3");
    try {
      const { result } = renderHook(() => useReportViewerPreferences());
      expect(result.current.selectedTeam).toBe("to-3");
    } finally {
      window.history.replaceState({}, "", "/");
    }
  });

  it("trendMonths: mặc định 6, giữ 12 đã lưu, giá trị lạ về 6, đổi thì lưu lại", async () => {
    expect(sanitizeTrendMonths(12)).toBe(12);
    expect(sanitizeTrendMonths("12")).toBe(12);
    expect(sanitizeTrendMonths(24)).toBe(6);
    expect(sanitizeTrendMonths(undefined)).toBe(6);

    const first = renderHook(() => useReportViewerPreferences());
    expect(first.result.current.trendMonths).toBe(6);
    act(() => {
      first.result.current.setTrendMonths(12);
    });
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("kpi_report_viewer_prefs_v1") || "{}");
      expect(saved.trendMonths).toBe(12);
    });
    first.unmount();
    const second = renderHook(() => useReportViewerPreferences());
    expect(second.result.current.trendMonths).toBe(12);
    second.unmount();
  });
});
