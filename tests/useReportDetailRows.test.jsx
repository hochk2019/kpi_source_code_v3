import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useReportDetailRows } from "@/components/reporting/useReportDetailRows.js";
import { fetchReportingDetailRows } from "../packages/api-client/src/reportingClient.js";

vi.mock("../packages/api-client/src/reportingClient.js", () => ({
  fetchReportingDetailRows: vi.fn(),
}));

const PARAMS = { from: "2026-11-01", to: "2026-11-30", ruleId: "r1", version: 1 };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useReportDetailRows (design mục 13, task D1)", () => {
  it("quay lại tab với cùng dữ liệu báo cáo dùng lại dòng đã tải, không tải lại; dữ liệu mới thì tải lại", async () => {
    fetchReportingDetailRows.mockResolvedValue([{ so_tk: "7" }]);
    const teamsVersion = [{ key: "cache-t" }];
    const params = { ...PARAMS, version: teamsVersion };
    const first = renderHook(() => useReportDetailRows(params));
    act(() => {
      first.result.current.getRows("team", { key: "cache-t", rowsLoaded: false });
    });
    await waitFor(() => {
      expect(first.result.current.getRows("team", { key: "cache-t", rowsLoaded: false }).status).toBe("ready");
    });
    first.unmount();

    const second = renderHook(() => useReportDetailRows(params));
    const again = second.result.current.getRows("team", { key: "cache-t", rowsLoaded: false });
    expect(again.status).toBe("ready");
    expect(again.rows).toEqual([{ so_tk: "7" }]);
    expect(fetchReportingDetailRows).toHaveBeenCalledTimes(1);
    second.unmount();

    const third = renderHook(() => useReportDetailRows({ ...PARAMS, version: [{ key: "cache-t" }] }));
    act(() => {
      third.result.current.getRows("team", { key: "cache-t", rowsLoaded: false });
    });
    expect(fetchReportingDetailRows).toHaveBeenCalledTimes(2);
    third.unmount();
  });

  it("hai instance cùng xin một tổ khi request đang bay (StrictMode remount) chỉ đi một request (cng-kuij)", async () => {
    let release;
    fetchReportingDetailRows.mockImplementation(
      () => new Promise((resolve) => { release = () => resolve([{ so_tk: "9" }]); }),
    );
    const first = renderHook(() => useReportDetailRows(PARAMS));
    const second = renderHook(() => useReportDetailRows(PARAMS));
    act(() => {
      first.result.current.getRows("team", { key: "dedupe-t", rowsLoaded: false });
      second.result.current.getRows("team", { key: "dedupe-t", rowsLoaded: false });
    });
    expect(fetchReportingDetailRows).toHaveBeenCalledTimes(1);
    await act(async () => { release(); });
    await waitFor(() => {
      expect(second.result.current.getRows("team", { key: "dedupe-t", rowsLoaded: false }).status).toBe("ready");
    });
    expect(second.result.current.getRows("team", { key: "dedupe-t", rowsLoaded: false }).rows).toEqual([{ so_tk: "9" }]);
  });

  it("item có rowsLoaded=true: trả ready ngay với item.rows, không gọi API", () => {
    const rows = [{ so_tk: "1" }];
    const { result } = renderHook(() => useReportDetailRows(PARAMS));
    const out = result.current.getRows("team", { key: "t1", rowsLoaded: true, rows });
    expect(out.status).toBe("ready");
    expect(out.rows).toBe(rows);
    expect(fetchReportingDetailRows).not.toHaveBeenCalled();
  });

  it("rowsLoaded=false: loading rồi ready khi fetch xong", async () => {
    fetchReportingDetailRows.mockResolvedValue([{ so_tk: "2" }]);
    const { result } = renderHook(() => useReportDetailRows(PARAMS));

    let out;
    act(() => {
      out = result.current.getRows("team", { key: "t1", rowsLoaded: false });
    });
    expect(out.status).toBe("loading");
    expect(fetchReportingDetailRows).toHaveBeenCalledTimes(1);
    expect(fetchReportingDetailRows).toHaveBeenCalledWith(
      expect.objectContaining({ scope: "team", key: "t1", from: "2026-11-01", to: "2026-11-30" }),
    );

    await waitFor(() => {
      expect(result.current.getRows("team", { key: "t1", rowsLoaded: false }).status).toBe("ready");
    });
    const ready = result.current.getRows("team", { key: "t1", rowsLoaded: false });
    expect(ready.rows).toEqual([{ so_tk: "2" }]);
    // Lần đọc sau không gọi lại API (cache trong bộ nhớ).
    expect(fetchReportingDetailRows).toHaveBeenCalledTimes(1);
  });

  it("fetch lỗi: status error; retry(scope, key) tải lại thành công", async () => {
    fetchReportingDetailRows.mockRejectedValueOnce(new Error("mạng"));
    const { result } = renderHook(() => useReportDetailRows(PARAMS));

    act(() => {
      result.current.getRows("staff", { key: "s1", rowsLoaded: false });
    });
    await waitFor(() => {
      expect(result.current.getRows("staff", { key: "s1", rowsLoaded: false }).status).toBe("error");
    });

    fetchReportingDetailRows.mockResolvedValueOnce([{ so_tk: "3" }]);
    act(() => {
      result.current.retry("staff", "s1");
    });
    await waitFor(() => {
      expect(result.current.getRows("staff", { key: "s1", rowsLoaded: false }).status).toBe("ready");
    });
    expect(fetchReportingDetailRows).toHaveBeenCalledTimes(2);
  });

  it("đổi version: cache bị xóa, fetch lại", async () => {
    fetchReportingDetailRows.mockResolvedValue([{ so_tk: "4" }]);
    const { result, rerender } = renderHook((props) => useReportDetailRows(props), { initialProps: PARAMS });

    act(() => {
      result.current.getRows("team", { key: "t1", rowsLoaded: false });
    });
    await waitFor(() => {
      expect(result.current.getRows("team", { key: "t1", rowsLoaded: false }).status).toBe("ready");
    });
    expect(fetchReportingDetailRows).toHaveBeenCalledTimes(1);

    rerender({ ...PARAMS, version: 2 });
    act(() => {
      result.current.getRows("team", { key: "t1", rowsLoaded: false });
    });
    await waitFor(() => {
      expect(fetchReportingDetailRows).toHaveBeenCalledTimes(2);
    });
  });

  it("hai scope/key khác nhau: hai fetch độc lập", async () => {
    fetchReportingDetailRows.mockResolvedValue([]);
    const { result } = renderHook(() => useReportDetailRows(PARAMS));
    act(() => {
      result.current.getRows("team", { key: "t1", rowsLoaded: false });
      result.current.getRows("team", { key: "t2", rowsLoaded: false });
    });
    expect(fetchReportingDetailRows).toHaveBeenCalledTimes(2);
  });

  it("cùng key gọi hai lần khi đang loading: chỉ một fetch", () => {
    fetchReportingDetailRows.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useReportDetailRows(PARAMS));
    act(() => {
      result.current.getRows("team", { key: "t1", rowsLoaded: false });
      result.current.getRows("team", { key: "t1", rowsLoaded: false });
    });
    expect(fetchReportingDetailRows).toHaveBeenCalledTimes(1);
  });
});
