import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useMonthStats } from "@/components/team-roster/useMonthStats.js";

const mockFetch = vi.hoisted(() => vi.fn());

vi.mock("../packages/api-client/src/reportingClient.js", () => ({
  fetchReportingViewModel: mockFetch,
}));

afterEach(() => {
  mockFetch.mockReset();
});

describe("useMonthStats", () => {
  it("gọi view-model với rows:false cho cả hai tháng (E1: không tải rows tờ khai)", async () => {
    mockFetch.mockImplementation(async () => ({
      staff: { list: [] },
      teams: { list: [] },
    }));

    // monthRanges nhận chuỗi ngày "yyyy-mm-dd" (xem rosterView.js).
    const { result, unmount } = renderHook(() => useMonthStats("2026-03-15"));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(mockFetch).toHaveBeenCalledTimes(2);
    for (const [query] of mockFetch.mock.calls) {
      expect(query.rows).toBe(false);
    }
    const windows = mockFetch.mock.calls.map(([query]) => query.from);
    expect(windows).toContain("2026-03-01");
    expect(windows).toContain("2026-02-01");
    unmount();
  });
});
