import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";

// Test hook usePointSlipInbox (design 5.9): chỉ gọi getInbox khi có người đăng nhập;
// tải lại khi có window event "kpi:point-slips-changed"; 60 s một nhịp khi tab hiện;
// lỗi bị nuốt (count 0). Mock đúng hai ranh giới: api client và phiên đăng nhập.

const { getInbox, getAuthMock } = vi.hoisted(() => ({
  getInbox: vi.fn(),
  getAuthMock: vi.fn(),
}));

vi.mock("../src/components/point-slips/pointSlipsApi.js", () => ({
  createPointSlipsApi: () => ({ getInbox }),
}));

vi.mock("@/auth/localAuth.js", () => ({
  getAuth: getAuthMock,
}));

import { usePointSlipInbox } from "@/components/point-slips/usePointSlipInbox.js";

const INBOX = {
  pendingCount: 1,
  pending: [
    {
      id: "slip-p1",
      month: "2026-11",
      staffName: "Trần Văn Minh",
      fullLabel: "Hỗ trợ (thông quan luồng xanh)",
      totalPoints: 2,
      createdBy: "lan",
      createdAt: "2026-11-10T08:00:00.000Z",
    },
  ],
  rejected: [
    {
      id: "slip-r1",
      month: "2026-11",
      fullLabel: "Huỷ tờ khai — Do lỗi nhân viên",
      totalPoints: -1.5,
      reason: "thiếu số tờ khai",
      rejectedBy: "admin",
      rejectedAt: "2026-11-12T09:00:00.000Z",
    },
  ],
  count: 2,
};

beforeEach(() => {
  getInbox.mockReset();
  getAuthMock.mockReset();
  getInbox.mockImplementation(() => Promise.resolve(INBOX));
  getAuthMock.mockImplementation(() => ({ username: "admin", role: "admin" }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("usePointSlipInbox", () => {
  it("chưa đăng nhập: không gọi inbox, count 0", async () => {
    getAuthMock.mockImplementation(() => null);
    const { result } = renderHook(() => usePointSlipInbox());
    await waitFor(() => expect(result.current.count).toBe(0));
    expect(getInbox).not.toHaveBeenCalled();
    expect(result.current.pending).toEqual([]);
    expect(result.current.rejected).toEqual([]);
  });

  it("đã đăng nhập: gọi inbox khi mount và trả pending/rejected/count", async () => {
    const { result } = renderHook(() => usePointSlipInbox());
    await waitFor(() => expect(result.current.count).toBe(2));
    expect(getInbox).toHaveBeenCalledTimes(1);
    expect(result.current.pending).toHaveLength(1);
    expect(result.current.pending[0].id).toBe("slip-p1");
    expect(result.current.rejected).toHaveLength(1);
    expect(result.current.rejected[0].reason).toBe("thiếu số tờ khai");
  });

  it("window event kpi:point-slips-changed làm tải lại inbox", async () => {
    const { result } = renderHook(() => usePointSlipInbox());
    await waitFor(() => expect(result.current.count).toBe(2));
    expect(getInbox).toHaveBeenCalledTimes(1);
    getInbox.mockImplementation(() => Promise.resolve({ ...INBOX, count: 3 }));
    act(() => {
      window.dispatchEvent(new Event("kpi:point-slips-changed"));
    });
    await waitFor(() => expect(result.current.count).toBe(3));
    expect(getInbox).toHaveBeenCalledTimes(2);
  });

  it("lỗi mạng bị nuốt: count về 0, không ném ra ngoài", async () => {
    getInbox.mockImplementation(() => Promise.reject(new Error("mất kết nối")));
    const { result } = renderHook(() => usePointSlipInbox());
    await waitFor(() => expect(getInbox).toHaveBeenCalledTimes(1));
    expect(result.current.count).toBe(0);
    expect(result.current.pending).toEqual([]);
  });

  it("60 giây một nhịp khi tài liệu hiện; không gọi thêm trước nhịp", async () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => usePointSlipInbox());
      await act(async () => {
        await Promise.resolve();
      });
      expect(result.current.count).toBe(2);
      expect(getInbox).toHaveBeenCalledTimes(1);
      await act(async () => {
        vi.advanceTimersByTime(30_000);
      });
      expect(getInbox).toHaveBeenCalledTimes(1);
      await act(async () => {
        vi.advanceTimersByTime(30_000);
      });
      expect(getInbox).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("tab ẩn thì nhịp 60 giây không gọi inbox", async () => {
    vi.useFakeTimers();
    const original = Object.getOwnPropertyDescriptor(document, "visibilityState");
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    try {
      renderHook(() => usePointSlipInbox());
      await act(async () => {
        await Promise.resolve();
      });
      expect(getInbox).toHaveBeenCalledTimes(1);
      await act(async () => {
        vi.advanceTimersByTime(60_000);
      });
      expect(getInbox).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
      if (original) Object.defineProperty(document, "visibilityState", original);
    }
  });
});
