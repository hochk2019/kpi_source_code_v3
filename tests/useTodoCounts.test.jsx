import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useTodoCounts } from "@/components/reporting/useTodoCounts.js";
describe("useTodoCounts (design 6.5)", () => {
  it("lấy bốn số từ strip của trang Tờ khai cho đúng kỳ — qua stripOnly, không tải rows (perf-read-speedup C2)", async () => {
    const api = { getStrip: vi.fn().mockResolvedValue({ strip: { noStaff: 24, noTeam: 29, unreviewed: 29, late: 4, stale: 9, total: 369 } }) };
    const { result } = renderHook(() => useTodoCounts({ from: "2026-11-01", to: "2026-11-30", api }));
    await waitFor(() => expect(result.current).not.toBeNull());
    expect(result.current).toEqual({ noStaff: 24, noTeam: 29, unreviewed: 29, late: 4 });
    expect(api.getStrip).toHaveBeenCalledWith(
      { range: "custom", from: "2026-11-01", to: "2026-11-30" },
      expect.objectContaining({ signal: expect.anything() }),
    );
  });
  it("không gọi khi chưa có kỳ hoặc bị tắt", () => {
    const api = { getStrip: vi.fn() };
    const noRange = renderHook(() => useTodoCounts({ from: "", to: "", api }));
    const off = renderHook(() => useTodoCounts({ from: "2026-11-01", to: "2026-11-30", enabled: false, api }));
    expect(noRange.result.current).toBeNull();
    expect(off.result.current).toBeNull();
    expect(api.getStrip).not.toHaveBeenCalled();
  });
  it("lỗi hoặc thiếu strip thì trả null để dùng số dự phòng", async () => {
    const failing = { getStrip: vi.fn().mockRejectedValue(new Error("x")) };
    const { result } = renderHook(() => useTodoCounts({ from: "2026-11-01", to: "2026-11-30", api: failing }));
    await waitFor(() => expect(failing.getStrip).toHaveBeenCalled());
    expect(result.current).toBeNull();
  });
});
