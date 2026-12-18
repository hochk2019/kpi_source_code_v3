import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import useReportViewerReadModel from "@/components/reporting/useReportViewerReadModel.js";

function createEmptyReport(range, rules) {
  return {
    empty: true,
    range,
    rules,
    summary: {
      decls: 0,
      items: 0,
      kpi: 0,
      licenses: 0,
    },
    staff: { list: [] },
    teams: { list: [] },
  };
}

function createEmptySchedules() {
  return {
    empty: true,
    items: [],
    aggregateStatus: { available: false },
  };
}

function createDeps(overrides = {}) {
  return {
    createEmptyReportingSchedulesViewModel: vi.fn(() => createEmptySchedules()),
    createEmptyReportingViewModel: vi.fn((range, rules) => createEmptyReport(range, rules)),
    fetchReportingSchedules: vi.fn(async () => ({
      items: [{ id: "schedule-1", active: true, nextRun: "2026-03-15T08:00:00.000Z" }],
      aggregateStatus: { available: true },
    })),
    fetchReportingViewModel: vi.fn(async (query) => ({
      summary: {
        decls: query.ruleId === "rule-b" ? 12 : 9,
        items: 0,
        kpi: query.ruleId === "rule-b" ? 18.5 : 16,
        licenses: 0,
      },
      staff: { list: [] },
      teams: { list: [] },
      query,
    })),
    refreshSharedKeys: vi.fn(async () => {}),
    subscribeReportingSchedules: vi.fn(() => () => {}),
    toast: {
      success: vi.fn(),
      error: vi.fn(),
    },
    ...overrides,
  };
}

function renderUseReportViewerReadModel(props = {}, deps = createDeps()) {
  const hookProps = {
    from: "2026-03-01",
    to: "2026-03-31",
    selectedRuleId: "rule-b",
    selectedRuleKey: "rule-b",
    activeRuleId: "rule-a",
    rules: { id: "rule-b", mode: "test" },
    refreshKeys: ["decl", "rules"],
    deps,
    ...props,
  };

  const view = renderHook((currentProps) => useReportViewerReadModel(currentProps), {
    initialProps: hookProps,
  });

  return { ...view, deps, hookProps };
}

describe("useReportViewerReadModel", () => {
  it("bộ quy tắc tải xong sau và chính là bộ đang áp dụng: không gọi /view lần hai (cng-vz4r)", async () => {
    const deps = createDeps();
    const view = renderUseReportViewerReadModel(
      { selectedRuleId: "", selectedRuleKey: "", activeRuleId: "" },
      deps,
    );
    await waitFor(() => expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(1));
    expect(deps.fetchReportingViewModel.mock.calls[0][0].ruleId).toBe("");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1700));
    });
    view.rerender({ ...view.hookProps, selectedRuleId: "rule-a", selectedRuleKey: "rule-a", activeRuleId: "rule-a" });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(1);

    // Chọn bộ khác bộ đang áp dụng thì phải tải lại theo bộ đó.
    view.rerender({ ...view.hookProps, selectedRuleId: "rule-b", selectedRuleKey: "rule-b", activeRuleId: "rule-a" });
    await waitFor(() =>
      expect(deps.fetchReportingViewModel.mock.calls.some(([query]) => query.ruleId === "rule-b")).toBe(true),
    );
    view.unmount();
  });

  describe("C1 — không gọi /view lần hai khi activeRuleId resolve chậm", () => {
    it("selectedRuleId đã có sẵn, activeRuleId resolve sau khi request đầu ĐANG BAY (kể cả StrictMode): chỉ gọi /view 1 lần", async () => {
      let release;
      const deps = createDeps({
        fetchReportingViewModel: vi.fn(
          (query) =>
            new Promise((resolve) => {
              release = () =>
                resolve({
                  summary: { decls: 11, items: 0, kpi: 21, licenses: 0 },
                  staff: { list: [] },
                  teams: { list: [] },
                  query,
                });
            }),
        ),
      });

      const baseProps = {
        from: "2026-12-01",
        to: "2026-12-31",
        selectedRuleId: "rule-a",
        selectedRuleKey: "rule-a",
        activeRuleId: "",
        rules: { id: "rule-a", mode: "test" },
        refreshKeys: ["decl", "rules"],
        deps,
      };

      const view = renderHook((props) => useReportViewerReadModel(props), {
        initialProps: baseProps,
        wrapper: React.StrictMode,
      });

      try {
        await waitFor(() => expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(1));

        // Trong lúc request đầu đang bay, activeRuleId resolve thành đúng "rule-a" (effectiveRuleId đổi "rule-a" -> "").
        view.rerender({ ...baseProps, activeRuleId: "rule-a" });
        await act(async () => {
          await Promise.resolve();
        });

        expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(1);

        await act(async () => {
          release();
        });
        await waitFor(() => expect(view.result.current.reportLoading).toBe(false));
        expect(view.result.current.report.summary.decls).toBe(11);
        expect(view.result.current.baselineSummary).toBeNull();
        expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(1);
      } finally {
        await act(async () => {
          release?.();
        });
        view.unmount();
      }
    });

    it("selectedRuleId đã có sẵn, activeRuleId resolve sau khi request đầu ĐÃ SETTLE: không gọi /view lần hai", async () => {
      const deps = createDeps();
      const view = renderUseReportViewerReadModel(
        {
          from: "2026-11-01",
          to: "2026-11-30",
          selectedRuleId: "rule-a",
          selectedRuleKey: "rule-a",
          activeRuleId: "",
        },
        deps,
      );

      await waitFor(() => expect(view.result.current.reportLoading).toBe(false));
      expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(1);

      view.rerender({
        ...view.hookProps,
        from: "2026-11-01",
        to: "2026-11-30",
        selectedRuleId: "rule-a",
        selectedRuleKey: "rule-a",
        activeRuleId: "rule-a",
      });
      await act(async () => {
        await Promise.resolve();
      });

      expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(1);
      expect(view.result.current.baselineSummary).toBeNull();
      view.unmount();
    });

    it("xem bộ khác (rule-b), activeRuleId (rule-a) resolve sau khi rule-b đã settle: chỉ tải thêm baseline rule-a, không tải lại rule-b", async () => {
      const deps = createDeps();
      const view = renderUseReportViewerReadModel(
        {
          from: "2026-10-01",
          to: "2026-10-31",
          selectedRuleId: "rule-b",
          selectedRuleKey: "rule-b",
          activeRuleId: "",
        },
        deps,
      );

      await waitFor(() => expect(view.result.current.reportLoading).toBe(false));
      expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(1);
      expect(deps.fetchReportingViewModel.mock.calls[0][0].ruleId).toBe("rule-b");

      view.rerender({
        ...view.hookProps,
        from: "2026-10-01",
        to: "2026-10-31",
        selectedRuleId: "rule-b",
        selectedRuleKey: "rule-b",
        activeRuleId: "rule-a",
      });

      await waitFor(() => expect(view.result.current.baselineSummary).not.toBeNull());
      const calledRuleIds = deps.fetchReportingViewModel.mock.calls.map(([q]) => q.ruleId);
      expect(calledRuleIds).toEqual(["rule-b", "rule-a"]);
      view.unmount();
    });
  });

  it("StrictMode mount hai lần chỉ đi một request lịch gửi báo cáo (cng-79j9)", async () => {
    let release;
    const deps = createDeps({
      fetchReportingSchedules: vi.fn(
        () => new Promise((resolve) => { release = () => resolve({ items: [], aggregateStatus: { available: true } }); }),
      ),
    });
    const view = renderHook(
      () => useReportViewerReadModel({
        from: "2026-03-01", to: "2026-03-31", selectedRuleId: "rule-b", selectedRuleKey: "rule-b",
        activeRuleId: "rule-a", rules: { id: "rule-b" }, refreshKeys: [], deps,
      }),
      { wrapper: React.StrictMode },
    );
    await waitFor(() => expect(deps.fetchReportingSchedules).toHaveBeenCalled());
    expect(deps.fetchReportingSchedules).toHaveBeenCalledTimes(1);
    await act(async () => { release(); });
    view.unmount();
  });

  it("không gọi schedules khi schedulesEnabled=false (khách chỉ-đọc)", async () => {
    const deps = createDeps();
    const view = renderUseReportViewerReadModel({ schedulesEnabled: false }, deps);
    await waitFor(() => expect(deps.fetchReportingViewModel).toHaveBeenCalled());
    expect(deps.fetchReportingSchedules).not.toHaveBeenCalled();
    expect(deps.subscribeReportingSchedules).not.toHaveBeenCalled();
    expect(view.result.current.scheduleReadModel.empty).toBe(true);
    view.unmount();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads the current report, baseline report, and schedule read model", async () => {
    let scheduleListener = null;
    const deps = createDeps({
      fetchReportingViewModel: vi.fn(async (query) => {
        if (query.ruleId === "rule-b") {
          return {
            summary: { decls: 14, items: 0, kpi: 19.25, licenses: 0 },
            staff: { list: [{ key: "staff-a" }] },
            teams: { list: [{ key: "team-a" }] },
          };
        }

        return {
          summary: { decls: 10, items: 0, kpi: 17.5, licenses: 0 },
          staff: { list: [] },
          teams: { list: [] },
        };
      }),
      fetchReportingSchedules: vi.fn(async () => ({
        items: [{ id: "schedule-1", active: true }],
        aggregateStatus: { available: true, status: "fresh" },
      })),
      subscribeReportingSchedules: vi.fn((listener) => {
        scheduleListener = listener;
        return () => {};
      }),
    });

    const { result } = renderUseReportViewerReadModel({}, deps);

    await waitFor(() => {
      expect(result.current.report.summary.decls).toBe(14);
      expect(result.current.baselineSummary.summary.decls).toBe(10);
      expect(result.current.scheduleReadModel.items).toHaveLength(1);
    });

    act(() => {
      scheduleListener?.({
        items: [{ id: "schedule-2", active: true }],
        aggregateStatus: { available: true, status: "updated" },
      });
    });

    expect(result.current.scheduleReadModel).toMatchObject({
      items: [{ id: "schedule-2", active: true }],
      aggregateStatus: { available: true, status: "updated" },
    });
  });

  it("falls back to empty read models when report or schedule loading fails", async () => {
    const reportError = new Error("Không tải được báo cáo");
    const scheduleError = new Error("Không tải được lịch");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const deps = createDeps({
      fetchReportingViewModel: vi.fn(async () => {
        throw reportError;
      }),
      fetchReportingSchedules: vi.fn(async () => {
        throw scheduleError;
      }),
    });

    const { result, hookProps } = renderUseReportViewerReadModel({}, deps);

    await waitFor(() => {
      expect(result.current.reportError).toBe("Không tải được báo cáo");
      expect(result.current.report.empty).toBe(true);
      expect(result.current.baselineSummary).toBeNull();
      expect(result.current.scheduleReadModel.empty).toBe(true);
    });

    expect(deps.createEmptyReportingViewModel).toHaveBeenLastCalledWith(
      { from: hookProps.from, to: hookProps.to },
      hookProps.rules,
    );
    expect(deps.createEmptyReportingSchedulesViewModel).toHaveBeenCalledTimes(2);
    expect(consoleError).toHaveBeenCalled();
  });

  it("mọi call view-model đều mang rows:false (không tải rows tờ khai, design mục 13)", async () => {
    const deps = createDeps();
    renderUseReportViewerReadModel({}, deps);

    await waitFor(() => {
      expect(deps.fetchReportingViewModel).toHaveBeenCalled();
    });

    for (const [query] of deps.fetchReportingViewModel.mock.calls) {
      expect(query.rows).toBe(false);
    }
  });

  it("re-render với rules object mới cùng nội dung KHÔNG gọi thêm request nào", async () => {
    const deps = createDeps();
    const view = renderUseReportViewerReadModel({}, deps);

    await waitFor(() => {
      expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(2);
    });

    // rules object MỚI, cùng nội dung — trước E1 identity đổi kéo effect chạy lại.
    view.rerender({ ...view.hookProps, rules: { id: "rule-b", mode: "test" } });
    view.rerender({ ...view.hookProps, rules: { id: "rule-b", mode: "test" } });
    await waitFor(() => {
      expect(view.result.current.reportLoading).toBe(false);
    });

    expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(2);
    view.unmount();
  });

  it("không còn request kỳ trước riêng — mọi call đều cùng cửa sổ kỳ hiện tại", async () => {
    const deps = createDeps();
    renderUseReportViewerReadModel({}, deps);

    await waitFor(() => {
      expect(deps.fetchReportingViewModel).toHaveBeenCalled();
    });

    const windows = deps.fetchReportingViewModel.mock.calls.map(([query]) => [query.from, query.to]);
    for (const [from, to] of windows) {
      expect(from).toBe("2026-03-01");
      expect(to).toBe("2026-03-31");
    }
  });

  it("không gọi baseline khi rule đang xem trùng rule áp dụng", async () => {
    const deps = createDeps();
    renderUseReportViewerReadModel({ activeRuleId: "rule-b" }, deps);

    await waitFor(() => {
      expect(deps.fetchReportingViewModel).toHaveBeenCalled();
    });

    // rule-b trùng nhau -> chỉ 1 call duy nhất cho báo cáo chính.
    expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(1);
    const [query] = deps.fetchReportingViewModel.mock.calls[0];
    // Bộ đang xem là bộ đang áp dụng: gửi ruleId rỗng — server hiểu rỗng là bộ áp dụng (cng-vz4r).
    expect(query).toMatchObject({ from: "2026-03-01", to: "2026-03-31", ruleId: "", rows: false });
  });

  it("đổi kỳ (from/to) thì fetch lại đúng một lần cho cửa sổ mới", async () => {
    const deps = createDeps();
    const view = renderUseReportViewerReadModel({ activeRuleId: "rule-b" }, deps);

    await waitFor(() => {
      expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(1);
    });

    view.rerender({ ...view.hookProps, activeRuleId: "rule-b", from: "2026-04-01", to: "2026-04-30" });

    await waitFor(() => {
      expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(2);
    });
    const [query] = deps.fetchReportingViewModel.mock.calls[1];
    expect(query).toMatchObject({ from: "2026-04-01", to: "2026-04-30", rows: false });
    view.unmount();
  });

  it("reloads shared keys and refreshes the read models on demand", async () => {
    const deps = createDeps();
    const { result, hookProps } = renderUseReportViewerReadModel({}, deps);

    await waitFor(() => {
      expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(2);
      expect(deps.fetchReportingSchedules).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      await result.current.handleReloadData();
    });

    expect(deps.refreshSharedKeys).toHaveBeenCalledWith(hookProps.refreshKeys);
    expect(deps.toast.success).toHaveBeenCalledWith("Đã tải lại dữ liệu báo cáo KPI mới nhất.");

    await waitFor(() => {
      expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(4);
      expect(deps.fetchReportingSchedules).toHaveBeenCalledTimes(2);
    });
  });

  // cng-696w: cửa sổ tươi 1.5s chỉ để bỏ qua "tiếng vọng" lúc boot (dữ liệu tải từ server về cache).
  describe("cửa sổ tươi sau khi tải (cng-696w)", () => {
    const ACTIVE = { selectedRuleId: "rule-a", selectedRuleKey: "rule-a", activeRuleId: "rule-a" };

    it("lần tải đầu: thay đổi dữ liệu dội lại ngay (hydration lúc boot) không gọi /view lần hai", async () => {
      const { result, deps } = renderUseReportViewerReadModel(ACTIVE);
      await waitFor(() => expect(result.current.reportLoading).toBe(false));

      act(() => result.current.bumpVersion());
      await act(async () => {});

      expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(1);
    });

    it("tải lỗi rồi dữ liệu đổi ngay sau đó: phải tải lại, không giữ màn hình lỗi", async () => {
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
      let fail = true;
      const deps = createDeps({
        fetchReportingViewModel: vi.fn(async (query) => {
          if (fail) {
            throw new Error("Mất kết nối");
          }
          return { summary: { decls: 5, items: 0, kpi: 1, licenses: 0 }, staff: { list: [] }, teams: { list: [] }, query };
        }),
      });
      const { result } = renderUseReportViewerReadModel(ACTIVE, deps);
      await waitFor(() => expect(result.current.reportError).toBe("Mất kết nối"));

      fail = false;
      act(() => result.current.bumpVersion());

      // setReportError("") chạy ngay đầu lần tải mới — phải chờ cả dữ liệu thật trong cùng
      // waitFor, nếu không máy chậm (full suite) assert chạy trước khi fetch hoàn thành.
      await waitFor(() => {
        expect(result.current.reportError).toBe("");
        expect(result.current.report.summary.decls).toBe(5);
      });
      expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(2);
      consoleError.mockRestore();
    });

    it("sau lần tải đầu: thay đổi dữ liệu thật đến trong 1.5s vẫn được tải lại", async () => {
      const { result, rerender, hookProps, deps } = renderUseReportViewerReadModel(ACTIVE);
      await waitFor(() => expect(result.current.reportLoading).toBe(false));

      rerender({ ...hookProps, ...ACTIVE, from: "2026-02-01", to: "2026-02-28" });
      await waitFor(() => expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(result.current.reportLoading).toBe(false));

      act(() => result.current.bumpVersion());

      await waitFor(() => expect(deps.fetchReportingViewModel).toHaveBeenCalledTimes(3));
    });
  });
});
