import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildReportingViewModel,
  buildReportingSchedulesViewModel,
  createEmptyReportingViewModel,
  deleteReportingSchedule,
  fetchReportingDetailRows,
  fetchReportingViewModel,
  fetchReportingSchedules,
  mergeReportingScheduleItems,
  normalizeStoredReportingScheduleItems,
  saveReportingSchedule,
  subscribeReportingSchedules,
} from "../packages/api-client/src/reportingClient.js";
import * as storageClient from "@/lib/storageClient.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("reportingClient", () => {
  it("builds a ReportViewer-compatible model from reporting read responses", () => {
    const currentRules = {
      id: "boosted-kpi",
      name: "Boosted KPI",
      applyFrom: "2026-02-01",
      version: 3,
      serverOnlyRuleMeta: { etag: "rule-v3" },
      license: {
        exclude: {
          codes: ["ZN02", "HDGC"],
          agencies: [{ agency: "G&B", codes: ["ZB02"] }],
        },
      },
    };

    const duplicatedRow = {
      date: "2026-02-01",
      so_tk: "10234567890",
      mst: "0101234567",
      cong_ty: "Cong ty A",
      nhan_vien: "Lan",
      team: "Blue Team",
      licenseCodes: ["A11", " B22 "],
      licenseExcludedCodes: ["X01", ""],
      kpi: 3.5,
    };

    const report = buildReportingViewModel({
      currentRules,
      summary: {
        range: { from: "2026-02-01", to: "2026-02-28" },
        ruleSet: { id: "boosted-kpi", name: "Boosted KPI" },
        summary: { decls: 2, kpi: 5.5, serverOnlySummaryMeta: { etag: "summary-v1" } },
        trend: { series: [{ period: "02/2026", kpi: 5.5 }], topTeams: ["Blue Team"] },
        adjustments: {
          list: [{ id: "adj-1" }],
          applied: [
            {
              date: "2026-02-01",
              displayDate: "2026-02",
              so_tk: "Điểm bổ sung (10234567890)",
              loai_hinh: "Hỗ trợ",
              nhan_vien: "Lan",
              team: "Blue Team",
              kpi: 2,
              adjustment: {
                id: "adj-1",
                label: "Hỗ trợ thông quan",
                quantity: "1",
                unitPoints: "2",
                references: ["10234567890", ""],
                note: "Ghi chú test",
                serverOnlyAdjustmentMeta: { etag: "adj-v1" },
              },
            },
          ],
          totalPoints: 2,
          approvedCount: 1,
          appliedCount: 1,
          pendingCount: 0,
          rejectedCount: 0,
          totals: { support: { points: "2", quantity: "1" } },
        },
        companies: {
          staff: [
            {
              mst: "0101234567",
              cong_ty: "Cong ty A",
              staff: "Lan",
              decls: 1,
              items: 10,
              licenses: 0,
              kpi: 3.5,
            },
          ],
          teams: [
            {
              mst: "0101234567",
              cong_ty: "Cong ty A",
              team: "Blue Team",
              staff: "Lan",
              decls: 1,
              items: 10,
              licenses: 0,
              kpi: 3.5,
            },
          ],
        },
      },
      staff: {
        keysHash: "lan|minh",
        items: [
          {
            key: "lan",
            name: "Lan",
            serverOnly: { etag: "staff-lan-v1" },
            stats: {
              licenseCodes: ["GCN01", "  ", "GCN02"],
            },
            adjustmentSummary: {
              support: { key: "support", points: "2", quantity: "1" },
              tax: { key: "tax", points: "-1", quantity: "1" },
            },
            rows: [
              duplicatedRow,
              {
                isAdjustment: true,
                kpi: 2,
              },
              {
                isAdjustment: true,
                kpi: 0,
              },
            ],
            companies: [
              {
                mst: "0101234567",
                cong_ty: "Cong ty A",
                decls: 1,
                items: 10,
                licenses: 0,
                kpi: 3.5,
              },
            ],
          },
          {
            key: "minh",
            name: "Minh",
            rows: [
              duplicatedRow,
              {
                date: "2026-02-03",
                so_tk: "20234567890",
                mst: "0201234567",
                cong_ty: "Cong ty B",
                nhan_vien: "Minh",
                team: "Blue Team",
                kpi: 2,
              },
            ],
            companies: [
              {
                mst: "0101234567",
                cong_ty: "Cong ty A",
                decls: 1,
                items: 10,
                licenses: 0,
                kpi: 3.5,
              },
              {
                mst: "0201234567",
                cong_ty: "Cong ty B",
                decls: 1,
                items: 0,
                licenses: 0,
                kpi: 2,
              },
            ],
          },
        ],
      },
      teams: {
        keysHash: "blue-team",
        items: [
          {
            key: "blue-team",
            name: "Blue Team",
            serverOnly: { etag: "team-blue-v1" },
            stats: {
              licenseCodes: ["TEAM01"],
            },
            adjustmentSummary: {
              teamwork: { key: "teamwork", points: "1.5", quantity: "3" },
            },
            rows: [
              {
                isAdjustment: true,
                kpi: -1.5,
              },
            ],
            members: [
              {
                key: "lan",
                name: "Lan",
                stats: {
                  decls: 1,
                  kpi: 3.5,
                  import: 1,
                  export: 0,
                  licenseCodes: ["MEM01", " MEM02 "],
                },
              },
            ],
            companies: [
              {
                mst: "0101234567",
                cong_ty: "Cong ty A",
                staff: "Lan",
                decls: 1,
                items: 10,
                licenses: 0,
                kpi: 3.5,
              },
            ],
          },
        ],
      },
    });

    expect(report.range).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(report.rules).toEqual(
      expect.objectContaining({
        id: "boosted-kpi",
        name: "Boosted KPI",
        applyFrom: "2026-02-01",
        version: 3,
        licenseExcludedSummary: "ZN02, HDGC",
        license: {
          exclude: {
            codes: ["ZN02", "HDGC"],
          },
        },
      })
    );
    expect("serverOnlyRuleMeta" in report.rules).toBe(false);
    expect(report.summary).toEqual(expect.objectContaining({ decls: 2, kpi: 5.5 }));
    expect("serverOnlySummaryMeta" in report.summary).toBe(false);
    expect(report.adjustments).toEqual(
      expect.objectContaining({
        totalPoints: 2,
        approvedCount: 1,
      })
    );
    expect(report.adjustments.totalsByCategory).toEqual({
      support: { points: 2, quantity: 1 },
    });
    expect(report.adjustments.totalsList).toEqual([
      expect.objectContaining({ key: "support", points: 2, quantity: 1 }),
    ]);
    expect(report.adjustments.applied).toEqual([
      {
        key: "adj-1",
        date: "2026-02-01",
        displayDate: "2026-02",
        label: "Hỗ trợ thông quan",
        staffName: "Lan",
        teamName: "Blue Team",
        quantity: 1,
        unitPoints: 2,
        references: ["10234567890"],
        referencesText: "10234567890",
        note: "Ghi chú test",
        kpi: 2,
      },
    ]);
    expect(report.companies).toEqual({
      staff: [
        expect.objectContaining({
          mst: "0101234567",
          cong_ty: "Cong ty A",
          staff: "Lan",
        }),
      ],
      teams: [
        expect.objectContaining({
          mst: "0101234567",
          cong_ty: "Cong ty A",
          team: "Blue Team",
          staff: "Lan",
        }),
      ],
    });
    expect("teamSeries" in report.trend).toBe(false);
    expect("topTeams" in report.trend).toBe(false);
    expect("rows" in report).toBe(false);
    expect("keysHash" in report.staff).toBe(false);
    expect("keysHash" in report.teams).toBe(false);
    expect(report.staff.byKey.get("lan")).toEqual(
      expect.objectContaining({
        name: "Lan",
        licenseSummary: "GCN01, GCN02",
        adjustmentTotals: [
          expect.objectContaining({ key: "support", points: 2, quantity: 1 }),
          expect.objectContaining({ key: "tax", points: -1, quantity: 1 }),
        ],
        adjustmentMetrics: {
          totalPoints: 1,
          entryCount: 2,
          positive: 1,
          negative: 0,
          neutral: 1,
        },
        companies: [
          expect.objectContaining({
            mst: "0101234567",
            cong_ty: "Cong ty A",
          }),
        ],
        rows: [
          expect.objectContaining({
            licenseSummary: "A11, B22",
            licenseExcludedSummary: "X01",
          }),
          expect.any(Object),
          expect.any(Object),
        ],
      })
    );
    expect("serverOnly" in report.staff.byKey.get("lan")).toBe(false);
    expect(report.teams.byKey.get("blue-team")).toEqual(
      expect.objectContaining({
        name: "Blue Team",
        licenseSummary: "TEAM01",
        adjustmentTotals: [
          expect.objectContaining({ key: "teamwork", points: 1.5, quantity: 3 }),
        ],
        adjustmentMetrics: {
          totalPoints: 1.5,
          entryCount: 1,
          positive: 0,
          negative: 1,
          neutral: 0,
        },
        members: [
          expect.objectContaining({
            key: "lan",
            name: "Lan",
            licenseSummary: "MEM01, MEM02",
          }),
        ],
        rows: [
          expect.objectContaining({
            licenseSummary: "",
            licenseExcludedSummary: "",
          }),
        ],
        companies: [
          expect.objectContaining({
            mst: "0101234567",
            cong_ty: "Cong ty A",
            staff: "Lan",
          }),
        ],
      })
    );
    expect("serverOnly" in report.teams.byKey.get("blue-team")).toBe(false);
  });

  it("whitelists server-side companyInsights into the reporting view model", () => {
    const report = buildReportingViewModel({
      summary: {
        range: { from: "2026-02-01", to: "2026-02-28" },
        companyInsights: {
          companies: [
            { mst: "0101234567", name: "Cong ty A", decls: 3, isNew: true, kpi: 4.5, serverSecret: "drop" },
          ],
          companyCount: 1,
          newCompanyCount: 1,
          newCompanies: [
            { mst: "0101234567", name: "Cong ty A", firstDate: "2026-02-10", decls: 3, extra: "drop" },
          ],
          loaiHinh: [{ code: "B11", decls: 2, extra: "drop" }],
          importCount: 2,
          exportCount: 1,
          unexpectedTopLevel: "drop",
        },
      },
    });

    expect(report.companyInsights).toEqual({
      companies: [{ mst: "0101234567", name: "Cong ty A", decls: 3, isNew: true, kpi: 4.5 }],
      companyCount: 1,
      newCompanyCount: 1,
      newCompanies: [{ mst: "0101234567", name: "Cong ty A", firstDate: "2026-02-10", decls: 3 }],
      loaiHinh: [{ code: "B11", decls: 2 }],
      importCount: 2,
      exportCount: 1,
      previousOnly: [],
    });
  });

  it("whitelists assignmentCounts into the reporting view model", () => {
    const report = buildReportingViewModel({
      summary: {
        range: { from: "2026-02-01", to: "2026-02-28" },
        assignmentCounts: { total: 10, missingStaff: 4, missingTeam: 2, extra: "drop" },
      },
    });

    expect(report.assignmentCounts).toEqual({ total: 10, missingStaff: 4, missingTeam: 2 });
  });

  it("whitelists unknownTypeCodes into the reporting view model (unknown-type-codes R2.2)", () => {
    const report = buildReportingViewModel({
      summary: {
        range: { from: "2026-12-01", to: "2026-12-31" },
        unknownTypeCodes: [
          { code: "E54", count: 2, firstDate: "2026-12-09", lastDate: "2026-12-10", extra: "drop" },
          { code: "", count: 3 },
          { code: "X99", count: "abc" },
          null,
        ],
      },
    });

    expect(report.unknownTypeCodes).toEqual([{ code: "E54", count: 2 }]);
  });

  it("whitelists offices into the reporting view model (hq-office-stats D5)", () => {
    const report = buildReportingViewModel({
      summary: {
        range: { from: "2026-02-01", to: "2026-02-28" },
        offices: [
          {
            maHq: "18A3",
            displayName: "HQ Bắc Ninh",
            decls: 3,
            share: 0.375,
            loaiHinh: [
              { code: "B11", decls: 2 },
              { code: "A11", decls: 1 },
            ],
            topStaff: { staffKey: "hoa", staffName: "Hòa", decls: 2 },
            extra: "drop",
          },
          { maHq: "", displayName: "Chưa rõ chi cục", decls: 1, share: 0.125, loaiHinh: [{ code: "B11", decls: 1 }], topStaff: null },
          { maHq: "99ZZ", decls: "abc", loaiHinh: [{ code: "", decls: 2 }, { code: "B11", decls: "x" }] },
          null,
        ],
      },
    });

    expect(report.offices).toEqual([
      {
        maHq: "18A3",
        displayName: "HQ Bắc Ninh",
        decls: 3,
        share: 0.375,
        loaiHinh: [
          { code: "B11", decls: 2 },
          { code: "A11", decls: 1 },
        ],
        topStaff: { staffKey: "hoa", staffName: "Hòa", decls: 2 },
        staff: [], imports: 0, exports: 0, kpi: 0, unassigned: 0, companyCount: 0, topCompanies: [], timeline: [], prevDecls: 0,
      },
      {
        maHq: "",
        displayName: "Chưa rõ chi cục",
        decls: 1,
        share: 0.125,
        loaiHinh: [{ code: "B11", decls: 1 }],
        topStaff: null,
        staff: [], imports: 0, exports: 0, kpi: 0, unassigned: 0, companyCount: 0, topCompanies: [], timeline: [], prevDecls: 0,
      },
      { maHq: "99ZZ", displayName: "", decls: 0, share: 0, loaiHinh: [], topStaff: null, staff: [], imports: 0, exports: 0, kpi: 0, unassigned: 0, companyCount: 0, topCompanies: [], timeline: [], prevDecls: 0 },
    ]);
  });

  it("giữ kỳ so sánh và số liệu so sánh theo doanh nghiệp (spec company-view-redo T1/T2)", () => {
    const report = buildReportingViewModel({
      summary: {
        range: { from: "2026-12-01", to: "2026-12-31" },
        comparison: { from: "2026-11-01", to: "2026-11-21", sameDays: true, extra: 1 },
        companyInsights: {
          companies: [
            { mst: "0100", name: "A", decls: 3, isNew: false, kpi: 5, prevSame: 1, prevFull: 2, lastBefore: "2026-11-28", status: "x", channels: { xanh: 2, do: 1 }, agency: "JNB", monthly: [{ key: "2026-12", decls: 3 }] },
            { mst: "0200", name: "B", decls: 1, isNew: true },
          ],
          previousOnly: [{ mst: "0300", name: "C", prevFull: 3, prevSame: 2, lastDate: "2026-11-25", agency: "KORNET", extra: 1 }],
        },
      },
    });
    expect(report.comparison).toEqual({ from: "2026-11-01", to: "2026-11-21", sameDays: true });
    expect(report.companyInsights.companies[0]).toEqual({
      mst: "0100", name: "A", decls: 3, isNew: false, kpi: 5, prevSame: 1, prevFull: 2, lastBefore: "2026-11-28", status: "",
      channels: { xanh: 2, vang: 0, do: 1, chua: 0 }, agency: "JNB", monthly: [{ key: "2026-12", decls: 3 }],
      types: [], offices: [], imports: 0, exports: 0, days: [],
    });
    expect(report.companyInsights.companies[1]).toEqual({ mst: "0200", name: "B", decls: 1, isNew: true });
    expect(report.companyInsights.previousOnly).toEqual([{ mst: "0300", name: "C", prevFull: 3, prevSame: 2, lastDate: "2026-11-25", agency: "KORNET" }]);
    expect(buildReportingViewModel({ summary: {} }).comparison).toBeNull();
  });

  it("whitelists office detail fields for the Theo hải quan tab (hq-view-upgrade design 1)", () => {
    const report = buildReportingViewModel({
      summary: {
        range: { from: "2026-12-01", to: "2026-12-19" },
        officesTimelineUnit: "day",
        officesPreviousOnly: [{ maHq: "01M9", displayName: "HQ Hòa Lạc", decls: 3, extra: "drop" }, { maHq: "X", decls: 0 }],
        offices: [
          {
            maHq: "29PF",
            displayName: "HQ Vinh",
            decls: 27,
            share: 0.5,
            loaiHinh: [{ code: "A21", decls: 12 }],
            topStaff: { staffKey: "bao", staffName: "Bảo", decls: 17 },
            staff: [{ staffKey: "bao", staffName: "Bảo", decls: 17 }, { staffKey: "", staffName: "x", decls: 0 }],
            imports: 18,
            exports: 9,
            kpi: 40.5,
            unassigned: 10,
            companyCount: 4,
            topCompanies: [{ mst: "0100", name: "CÔNG TY A", decls: 9, extra: 1 }],
            timeline: [{ key: "2026-12-03", decls: 5 }, { key: "", decls: 2 }],
            prevDecls: 14,
          },
        ],
      },
    });
    expect(report.officesTimelineUnit).toBe("day");
    expect(report.officesPreviousOnly).toEqual([{ maHq: "01M9", displayName: "HQ Hòa Lạc", decls: 3 }]);
    expect(report.offices[0]).toMatchObject({
      staff: [{ staffKey: "bao", staffName: "Bảo", decls: 17 }],
      imports: 18,
      exports: 9,
      kpi: 40.5,
      unassigned: 10,
      companyCount: 4,
      topCompanies: [{ mst: "0100", name: "CÔNG TY A", decls: 9 }],
      timeline: [{ key: "2026-12-03", decls: 5 }],
      prevDecls: 14,
    });
  });

  it("creates an empty safe fallback model", () => {
    const report = createEmptyReportingViewModel({ from: "2026-03-01", to: "2026-03-31" }, null);

    expect(report.range).toEqual({ from: "2026-03-01", to: "2026-03-31" });
    expect(report.assignmentCounts).toEqual({ total: 0, missingStaff: 0, missingTeam: 0 });
    expect(report.unknownTypeCodes).toEqual([]);
    expect(report.companyInsights).toEqual({
      companies: [],
      companyCount: 0,
      newCompanyCount: 0,
      newCompanies: [],
      loaiHinh: [],
      importCount: 0,
      exportCount: 0,
      previousOnly: [],
    });
    expect("rows" in report).toBe(false);
    expect("keysHash" in report.staff).toBe(false);
    expect("keysHash" in report.teams).toBe(false);
    expect(report.staff.list).toEqual([]);
    expect(report.teams.list).toEqual([]);
    expect(report.companies).toEqual({ staff: [], teams: [] });
    expect(report.adjustments.totalPoints).toBe(0);
    expect(report.trend.series).toEqual([]);
    expect("teamSeries" in report.trend).toBe(false);
    expect("topTeams" in report.trend).toBe(false);
    expect(report.rules).toEqual({ id: "default", name: "Default KPI" });
  });

  it("loads the combined reporting view through a single reporting endpoint", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        data: {
          meta: {
            servedAt: "2026-03-12T10:00:00.000Z",
            aggregateStatus: {
              available: true,
              generatedAt: "2026-03-09T09:00:00.000Z",
              queryKey: JSON.stringify({ from: "2026-02-01", to: "2026-02-28", limit: 0 }),
              total: 1,
              range: { from: "2026-02-01", to: "2026-02-28" },
            },
          },
          summary: {
            range: { from: "2026-02-01", to: "2026-02-28" },
            ruleSet: { id: "legacy-kpi", name: "Legacy KPI" },
            summary: { decls: 2, kpi: 1.6, companyCount: 0, licenseSummary: "—" },
            trend: { series: [{ period: "02/2026", kpi: 1.6 }], comparison: null },
            adjustments: { list: [], applied: [], totalsByCategory: {} },
            companies: { staff: [], teams: [] },
          },
          staff: {
            range: { from: "2026-02-01", to: "2026-02-28" },
            ruleSet: { id: "legacy-kpi", name: "Legacy KPI" },
            total: 1,
            items: [{ key: "lan", name: "Lan", stats: { decls: 2, kpi: 1.6 }, rows: [] }],
          },
          teams: {
            range: { from: "2026-02-01", to: "2026-02-28" },
            ruleSet: { id: "legacy-kpi", name: "Legacy KPI" },
            total: 1,
            items: [{ key: "blue-team", name: "Blue Team", stats: { decls: 2, kpi: 1.6 }, rows: [] }],
          },
        },
      }),
    });
    vi.stubGlobal("fetch", fetchSpy);

    const report = await fetchReportingViewModel(
      {
        from: "2026-02-01",
        to: "2026-02-28",
        ruleId: "legacy-kpi",
      },
      { id: "legacy-kpi", name: "Legacy KPI" }
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toContain("/api/v4/reporting/view?from=2026-02-01&to=2026-02-28&ruleId=legacy-kpi");
    expect(report.meta).toEqual({
      servedAt: "2026-03-12T10:00:00.000Z",
      aggregateStatus: {
        available: true,
        generatedAt: "2026-03-09T09:00:00.000Z",
        queryKey: JSON.stringify({ from: "2026-02-01", to: "2026-02-28", limit: 0 }),
        total: 1,
        range: { from: "2026-02-01", to: "2026-02-28" },
      },
    });
    expect(report.summary).toEqual(
      expect.objectContaining({
        decls: 2,
        kpi: 1.6,
      })
    );
    expect(report.staff.list).toEqual([expect.objectContaining({ key: "lan" })]);
    expect(report.teams.list).toEqual([expect.objectContaining({ key: "blue-team" })]);
  });

  it("normalizes reporting schedules and preserves local overrides over stale remote snapshots", () => {
    const schedules = buildReportingSchedulesViewModel({
      total: 1,
      items: [
        {
          id: "weekly-blue",
          name: "Weekly Blue",
          frequency: "weekly",
          time: "08:30",
        dayOfWeek: 1,
        dayOfMonth: null,
        formats: ["pdf", " excel "],
        recipients: ["ops@example.com", " lead@example.com "],
        deliveryChannels: [" email ", "report_center"],
        deliveryStatus: "success",
        lastDeliveryAt: "2026-03-09T01:32:00.000Z",
        lastDeliveryError: "stale",
        active: true,
        lastRun: "2026-03-02T01:30:00.000Z",
        nextRun: "2026-03-09T01:30:00.000Z",
        serverOnlyScheduleMeta: { etag: "schedule-v1" },
        },
      ],
      aggregateStatus: {
        available: true,
        generatedAt: "2026-03-09T09:00:00.000Z",
        queryKey: "monthly-default-v1",
        total: "2",
        range: {
          from: "2026-01-01",
          to: "2026-02-28",
        },
      },
    });

    expect(schedules.aggregateStatus).toEqual({
      available: true,
      generatedAt: "2026-03-09T09:00:00.000Z",
      queryKey: "monthly-default-v1",
      total: 2,
      range: {
        from: "2026-01-01",
        to: "2026-02-28",
      },
    });
    expect(schedules.items).toEqual([
      expect.objectContaining({
        id: "weekly-blue",
        formats: ["pdf", "excel"],
        formatsSummary: "PDF, EXCEL",
        recipients: ["ops@example.com", "lead@example.com"],
        recipientsSummary: "ops@example.com, lead@example.com",
        deliveryChannels: ["email", "report_center"],
        deliveryStatus: "success",
        lastDeliveryAt: "2026-03-09T01:32:00.000Z",
        lastDeliveryError: "stale",
      }),
    ]);
    expect("serverOnlyScheduleMeta" in schedules.items[0]).toBe(false);

    const merged = mergeReportingScheduleItems(schedules.items, [
      {
        id: "weekly-blue",
        name: "Weekly Blue (local)",
        frequency: "weekly",
        time: "08:45",
        dayOfWeek: 1,
        formats: ["excel"],
        recipients: ["local@example.com"],
        deliveryChannels: ["download_bundle"],
        active: false,
      },
      {
        id: "monthly-local",
        name: "Monthly Local",
        frequency: "monthly",
        dayOfMonth: 20,
        time: "09:15",
        formats: ["pdf"],
        recipients: ["finance@example.com"],
        deliveryChannels: ["report_center"],
        active: true,
      },
    ]);

    expect(merged).toEqual([
      expect.objectContaining({
        id: "weekly-blue",
        name: "Weekly Blue (local)",
        time: "08:45",
        active: false,
        formats: ["excel"],
        formatsSummary: "EXCEL",
        recipients: ["local@example.com"],
        recipientsSummary: "local@example.com",
        deliveryChannels: ["download_bundle"],
        deliveryStatus: "success",
        lastDeliveryAt: "2026-03-09T01:32:00.000Z",
        lastDeliveryError: "stale",
        nextRun: "2026-03-09T01:30:00.000Z",
      }),
      expect.objectContaining({
        id: "monthly-local",
        name: "Monthly Local",
        formatsSummary: "PDF",
        recipientsSummary: "finance@example.com",
        deliveryChannels: ["report_center"],
      }),
    ]);
  });

  it("normalizes stored schedule overlays with the same reporting contract", () => {
    const schedules = normalizeStoredReportingScheduleItems([
      {
        id: "stored-monthly",
        name: " Stored Monthly ",
        frequency: "monthly",
        dayOfMonth: 12,
        time: "09:05",
        formats: [" pdf ", "excel", "pdf"],
        recipients: ["ops@example.com", " ops@example.com ", "finance@example.com"],
        deliveryChannels: ["report_center", "report_center", "download_bundle"],
        deliveryStatus: "error",
        lastDeliveryAt: "2026-03-11T02:05:00.000Z",
        lastDeliveryError: "smtp timeout",
        active: true,
        nextRun: "2026-03-12T02:05:00.000Z",
      },
    ]);

    expect(schedules).toEqual([
      expect.objectContaining({
        id: "stored-monthly",
        name: "Stored Monthly",
        formats: ["pdf", "excel"],
        formatsSummary: "PDF, EXCEL",
        recipients: ["ops@example.com", "finance@example.com"],
        recipientsSummary: "ops@example.com, finance@example.com",
        deliveryChannels: ["report_center", "download_bundle"],
        deliveryStatus: "error",
        lastDeliveryAt: "2026-03-11T02:05:00.000Z",
        lastDeliveryError: "smtp timeout",
        nextRun: "2026-03-12T02:05:00.000Z",
      }),
    ]);
  });

  it("saves reporting schedules through the reporting API boundary without falling back to shared-storage refresh", async () => {
    const refreshSpy = vi.spyOn(storageClient, "refreshSharedKeys").mockResolvedValue(undefined);
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        data: {
          item: {
            id: "weekly-red",
            name: "Weekly Red",
            frequency: "weekly",
            time: "09:45",
            dayOfWeek: 5,
            dayOfMonth: null,
            formats: ["pdf", "excel"],
            recipients: ["ops@example.com", "lead@example.com"],
            deliveryChannels: ["email", "report_center"],
            deliveryStatus: "success",
            lastDeliveryAt: "2026-03-13T02:46:00.000Z",
            lastDeliveryError: "",
            active: true,
            lastRun: "",
            nextRun: "2026-03-13T02:45:00.000Z",
          },
        },
      }),
    });
    vi.stubGlobal("fetch", fetchSpy);

    const saved = await saveReportingSchedule(
      {
        name: "Weekly Red",
        frequency: "weekly",
        time: "09:45",
        dayOfWeek: 5,
        formats: ["pdf", " excel "],
        recipients: "ops@example.com\nlead@example.com",
        deliveryChannels: ["email", "report_center"],
        active: true,
      },
      { actor: "ui.report" }
    );

    expect(fetchSpy.mock.calls[0][0]).toContain("/api/v4/reporting/schedules");
    expect(fetchSpy.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        method: "POST",
        credentials: "include",
      })
    );
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toEqual({
      name: "Weekly Red",
      frequency: "weekly",
      time: "09:45",
      dayOfWeek: 5,
      formats: ["pdf", " excel "],
      recipients: "ops@example.com\nlead@example.com",
      deliveryChannels: ["email", "report_center"],
      active: true,
    });
    expect(refreshSpy).not.toHaveBeenCalled();
    expect(saved).toEqual(
      expect.objectContaining({
        id: "weekly-red",
        formatsSummary: "PDF, EXCEL",
        recipientsSummary: "ops@example.com, lead@example.com",
        deliveryChannels: ["email", "report_center"],
        deliveryStatus: "success",
      })
    );
  });

  it("deletes reporting schedules through the reporting API boundary without falling back to shared-storage refresh", async () => {
    const refreshSpy = vi.spyOn(storageClient, "refreshSharedKeys").mockResolvedValue(undefined);
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        data: {
          deleted: true,
        },
      }),
    });
    vi.stubGlobal("fetch", fetchSpy);

    const deleted = await deleteReportingSchedule("weekly-red", { actor: "ui.report" });

    expect(fetchSpy.mock.calls[0][0]).toContain("/api/v4/reporting/schedules/weekly-red");
    expect(fetchSpy.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        method: "DELETE",
        credentials: "include",
      })
    );
    expect(refreshSpy).not.toHaveBeenCalled();
    expect(deleted).toBe(true);
  });

  it("publishes refreshed schedule collections to reporting subscribers", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        data: {
          total: 1,
          items: [
            {
              id: "weekly-blue",
              name: "Weekly Blue",
              frequency: "weekly",
              time: "08:30",
              dayOfWeek: 1,
              dayOfMonth: null,
              formats: ["pdf", "excel"],
              recipients: ["ops@example.com", "lead@example.com"],
              active: true,
              lastRun: "2026-03-02T01:30:00.000Z",
              nextRun: "2026-03-09T01:30:00.000Z",
            },
          ],
          aggregateStatus: {
            available: true,
            generatedAt: "2026-03-08T00:00:00.000Z",
            queryKey: "default-2026-02",
            total: 1,
            range: {
              from: "2026-02-01",
              to: "2026-02-28",
            },
          },
        },
      }),
    });
    vi.stubGlobal("fetch", fetchSpy);
    const listener = vi.fn();
    const unsubscribe = subscribeReportingSchedules(listener);

    const schedules = await fetchReportingSchedules();

    expect(schedules.total).toBe(1);
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        total: 1,
        items: [expect.objectContaining({ id: "weekly-blue" })],
      })
    );

    unsubscribe();
  });

  it("publishes optimistic schedule updates to subscribers after save and delete without a refetch", async () => {
    const deliveryRuntime = { enabled: false, smtpConfigured: true, senderAddress: "kpi@example.test" };
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            total: 1,
            deliveryRuntime,
            items: [
              {
                id: "weekly-blue",
                name: "Weekly Blue",
                frequency: "weekly",
                time: "08:30",
                dayOfWeek: 1,
                dayOfMonth: null,
                formats: ["pdf"],
                recipients: ["ops@example.com"],
                active: true,
                lastRun: "",
                nextRun: "2026-03-09T01:30:00.000Z",
              },
            ],
            aggregateStatus: {
              available: true,
              generatedAt: "2026-03-08T00:00:00.000Z",
              queryKey: "default-2026-02",
              total: 1,
              range: {
                from: "2026-02-01",
                to: "2026-02-28",
              },
            },
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            item: {
              id: "monthly-red",
              name: "Monthly Red",
              frequency: "monthly",
              time: "09:45",
              dayOfWeek: null,
              dayOfMonth: 20,
              formats: ["pdf", "excel"],
              recipients: ["ops@example.com", "lead@example.com"],
              active: true,
              lastRun: "",
              nextRun: "2026-03-20T02:45:00.000Z",
            },
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            deleted: true,
          },
        }),
      });
    vi.stubGlobal("fetch", fetchSpy);
    const listener = vi.fn();
    const unsubscribe = subscribeReportingSchedules(listener);

    await fetchReportingSchedules();
    await saveReportingSchedule({
      id: "monthly-red",
      name: "Monthly Red",
      frequency: "monthly",
      time: "09:45",
      dayOfMonth: 20,
      formats: ["pdf", "excel"],
      recipients: ["ops@example.com", "lead@example.com"],
      active: true,
    });

    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({
        total: 2,
        deliveryRuntime,
        items: [
          expect.objectContaining({ id: "weekly-blue" }),
          expect.objectContaining({ id: "monthly-red" }),
        ],
      })
    );

    await deleteReportingSchedule("monthly-red");

    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({
        total: 1,
        deliveryRuntime,
        items: [expect.objectContaining({ id: "weekly-blue" })],
      })
    );

    unsubscribe();
  });
});



// B3 fix: countOnly phai song sot qua buildReportingViewModel (design 4.2) —
// api-client normalize tung field nen truoc day countOnly bi roi mat, bao cao
// khong the hien "—" cho nhom quan ly du server da tra dung.
describe("countOnly qua buildReportingViewModel", () => {
  const baseItem = {
    key: "team-ql",
    name: "Ban quan ly",
    stats: { kpi: 0, decls: 4 },
    rows: [],
  };

  it("giu countOnly tren team item khi server tra countOnly: true", () => {
    const report = buildReportingViewModel({
      meta: {},
      summary: {},
      staff: { items: [] },
      teams: { items: [{ ...baseItem, countOnly: true }] },
    });
    expect(report.teams.list[0].countOnly).toBe(true);
  });

  it("giu countOnly tren staff item khi server tra countOnly: true", () => {
    const report = buildReportingViewModel({
      meta: {},
      summary: {},
      staff: { items: [{ key: "s1", name: "Ha", stats: { kpi: 0, decls: 2 }, rows: [], countOnly: true }] },
      teams: { items: [] },
    });
    expect(report.staff.list[0].countOnly).toBe(true);
  });

  it("khong them key countOnly khi server khong tra (output giu nguyen nhu cu)", () => {
    const report = buildReportingViewModel({
      meta: {},
      summary: {},
      staff: { items: [{ key: "s1", name: "Lan", stats: { kpi: 1, decls: 2 }, rows: [] }] },
      teams: { items: [{ key: "t1", name: "To 1", stats: { kpi: 1, decls: 2 }, rows: [] }] },
    });
    expect("countOnly" in report.teams.list[0]).toBe(false);
    expect("countOnly" in report.staff.list[0]).toBe(false);
  });
});

describe("report-page-upgrade A5: trường mới của máy chủ không được rơi giữa đường (design 3.6)", () => {
  const daily = [{ date: "2026-11-01", decls: 2, kpi: 1.6 }];
  const previous = {
    range: { from: "2026-10-01", to: "2026-10-31" },
    summary: { decls: 347, kpi: 731 },
    teams: [{ key: "t1", name: "Tổ 1", kpi: 214, decls: 98 }],
    staff: [{ key: "ha", name: "Hà", kpi: 90, decls: 30, rank: 1 }],
    adjustments: { positive: 17, negative: 4.5, net: 12.5, approvedCount: 9, pendingCount: 0, rejectedCount: 0 },
  };
  const serverItem = {
    key: "ha",
    name: "Hà",
    teamLabel: "Tổ 1",
    teamNames: ["Tổ 1", "Tổ 2"],
    stats: { kpi: 1, decls: 2 },
    daily,
    licensedDecls: 1,
    rowCount: 2,
    adjustmentMetrics: { totalPoints: 3, entryCount: 2, positive: 1, negative: 1, neutral: 0 },
  };
  const build = (overrides = {}) =>
    buildReportingViewModel({
      meta: {},
      summary: {
        summary: { decls: 369, items: 3462, licensedDecls: 8 },
        ruleMode: "timeline",
        rulePeriodsInRange: 2,
        daily,
        previous,
        trend: { series: [{ key: "2026-11", period: "11/2026", decls: 369, kpi: 787, declsPrev: null, kpiPrev: null, teams: [] }] },
      },
      staff: { items: [serverItem] },
      teams: { items: [{ ...serverItem, key: "t1", name: "Tổ 1" }] },
      ...overrides,
    });

  it("toSummary giữ licensedDecls và items", () => {
    const report = build();
    expect(report.summary.licensedDecls).toBe(8);
    expect(report.summary.items).toBe(3462);
  });

  it("view model giữ daily, previous, ruleMode, rulePeriodsInRange; trend.series đi qua nguyên vẹn", () => {
    const report = build();
    expect(report.daily).toEqual(daily);
    expect(report.previous).toEqual(previous);
    expect(report.ruleMode).toBe("timeline");
    expect(report.rulePeriodsInRange).toBe(2);
    expect(report.trend.series[0]).toEqual(expect.objectContaining({ key: "2026-11", teams: [] }));
  });

  it("previous là null khi máy chủ không gửi; daily là mảng rỗng", () => {
    const report = buildReportingViewModel({ meta: {}, summary: {}, staff: { items: [] }, teams: { items: [] } });
    expect(report.previous).toBeNull();
    expect(report.daily).toEqual([]);
    expect(report.ruleMode).toBe("single");
    expect(report.rulePeriodsInRange).toBe(0);
  });

  it("nhân viên và tổ giữ daily, licensedDecls, rowCount, adjustmentMetrics của máy chủ", () => {
    const report = build();
    for (const item of [report.staff.list[0], report.teams.list[0]]) {
      expect(item.daily).toEqual(daily);
      expect(item.licensedDecls).toBe(1);
      expect(item.rowCount).toBe(2);
      expect(item.adjustmentMetrics).toEqual({ totalPoints: 3, entryCount: 2, positive: 1, negative: 1, neutral: 0 });
    }
  });

  it("nhân viên giữ teamNames", () => {
    expect(build().staff.list[0].teamNames).toEqual(["Tổ 1", "Tổ 2"]);
  });

  it("rowsLoaded cho biết máy chủ có gửi rows hay không", () => {
    const withRows = build({ staff: { items: [{ ...serverItem, rows: [{ so_tk: "1" }] }] } });
    expect(withRows.staff.list[0].rowsLoaded).toBe(true);
    expect(withRows.staff.list[0].rows).toHaveLength(1);
    const stripped = build();
    expect(stripped.staff.list[0].rowsLoaded).toBe(false);
    expect(stripped.staff.list[0].rows).toEqual([]);
    expect(build({ teams: { items: [{ ...serverItem, rows: [] }] } }).teams.list[0].rowsLoaded).toBe(true);
  });

  it("không có adjustmentMetrics từ máy chủ thì tính từ rows như trước", () => {
    const { adjustmentMetrics: _drop, ...bare } = serverItem;
    const rows = [{ isAdjustment: true, kpi: 2 }, { isAdjustment: true, kpi: -1 }, { so_tk: "x", kpi: 1 }];
    const report = build({ staff: { items: [{ ...bare, rows }] } });
    expect(report.staff.list[0].adjustmentMetrics).toEqual({ totalPoints: 0, entryCount: 2, positive: 1, negative: 1, neutral: 0 });
  });

  it("createEmptyReportingViewModel có đủ khóa mới", () => {
    const empty = createEmptyReportingViewModel({ from: "2026-11-01", to: "2026-11-30" }, null);
    expect(empty.daily).toEqual([]);
    expect(empty.previous).toBeNull();
    expect(empty.summary.licensedDecls).toBe(0);
    expect(empty.ruleMode).toBe("single");
    expect(empty.rulePeriodsInRange).toBe(0);
  });
});

describe("report-page-upgrade A5: gọi máy chủ", () => {
  const okJson = (data) => vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, data }) });

  it("fetchReportingViewModel chuyển rows=0 và rows=1 lên máy chủ", async () => {
    const fetchSpy = okJson({ meta: {}, summary: {}, staff: { items: [] }, teams: { items: [] } });
    vi.stubGlobal("fetch", fetchSpy);
    await fetchReportingViewModel({ from: "2026-11-01", to: "2026-11-30", rows: false }, null);
    await fetchReportingViewModel({ from: "2026-11-01", to: "2026-11-30", rows: true }, null);
    await fetchReportingViewModel({ from: "2026-11-01", to: "2026-11-30" }, null);
    const urls = fetchSpy.mock.calls.map((call) => String(call[0]));
    expect(urls[0]).toContain("rows=0");
    expect(urls[1]).toContain("rows=1");
    expect(urls[2]).not.toContain("rows=");
  });

  it("fetchReportingDetailRows gọi /detail và chuẩn hóa từng dòng", async () => {
    const fetchSpy = okJson({ rows: [{ so_tk: "1", licenseCodes: ["BB01", "CC02"], licenseExcludedCodes: ["XX"] }] });
    vi.stubGlobal("fetch", fetchSpy);
    const rows = await fetchReportingDetailRows({ from: "2026-11-01", to: "2026-11-30", ruleId: "r1", scope: "staff", key: "ha" });
    const url = String(fetchSpy.mock.calls[0][0]);
    expect(url).toContain("/api/v4/reporting/detail");
    expect(url).toContain("scope=staff");
    expect(url).toContain("key=ha");
    expect(url).toContain("ruleId=r1");
    expect(rows).toEqual([
      { so_tk: "1", licenseCodes: ["BB01", "CC02"], licenseExcludedCodes: ["XX"], licenseSummary: "BB01, CC02", licenseExcludedSummary: "XX" },
    ]);
  });
});
