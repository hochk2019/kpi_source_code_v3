// Test useSyncInbox — hộp thư đồng bộ ECUS của chuông (design 7.7 bullet 3).
// Hành vi theo tasks.md C7: không gọi khi chưa đăng nhập; tải lúc mount + sự kiện
// kpi:declarations-sync-changed + 60s khi hiện; "Đã xem" POST ack rồi ẩn item.
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { apiStub, authState } = vi.hoisted(() => ({
  apiStub: {
    getSyncInbox: vi.fn(),
    ackSyncInbox: vi.fn(),
  },
  authState: { value: { username: "lan" } },
}));

vi.mock("../src/auth/localAuth.js", () => ({
  getAuth: () => authState.value,
}));

vi.mock("../src/components/declarations/declarationsApi.js", () => ({
  createDeclarationsApi: () => apiStub,
}));

import { SYNC_CHANGED_EVENT, useSyncInbox } from "../src/components/declarations/useSyncInbox.js";

const sampleItems = [
  { kind: "late_arrivals", text: "Đã bổ sung 14 tờ khai về muộn: tháng 10/2026 (12 tờ).", at: "2026-12-06T10:30:00+07:00" },
  { kind: "sync_failed", text: "Đồng bộ ECUS lỗi 2 lần liên tiếp. Mất kết nối.", at: "2026-12-06T09:00:00+07:00" },
];

beforeEach(() => {
  vi.useFakeTimers();
  apiStub.getSyncInbox.mockReset();
  apiStub.ackSyncInbox.mockReset();
  authState.value = { username: "lan" };
  apiStub.getSyncInbox.mockResolvedValue({ ok: true, items: sampleItems, count: 2 });
  apiStub.ackSyncInbox.mockResolvedValue({ ok: true });
});

afterEach(() => {
  vi.useRealTimers();
});

async function settle() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe("useSyncInbox", () => {
  it("không gọi inbox khi chưa đăng nhập", async () => {
    authState.value = null;
    const { result, unmount } = renderHook(() => useSyncInbox());
    await settle();
    expect(apiStub.getSyncInbox).not.toHaveBeenCalled();
    expect(result.current.count).toBe(0);
    unmount();
  });

  it("đăng nhập: tải lúc mount, trả items và count", async () => {
    const { result, unmount } = renderHook(() => useSyncInbox());
    await settle();
    expect(apiStub.getSyncInbox).toHaveBeenCalledTimes(1);
    expect(result.current.count).toBe(2);
    expect(result.current.items).toHaveLength(2);
    expect(result.current.items[0].kind).toBe("late_arrivals");
    unmount();
  });

  it("tải lại khi có sự kiện kpi:declarations-sync-changed", async () => {
    const { unmount } = renderHook(() => useSyncInbox());
    await settle();
    expect(apiStub.getSyncInbox).toHaveBeenCalledTimes(1);
    act(() => {
      window.dispatchEvent(new CustomEvent(SYNC_CHANGED_EVENT));
    });
    await settle();
    expect(apiStub.getSyncInbox).toHaveBeenCalledTimes(2);
    unmount();
  });

  it("60s một nhịp khi tài liệu hiện", async () => {
    const { unmount } = renderHook(() => useSyncInbox());
    await settle();
    await act(async () => {
      vi.advanceTimersByTime(60000);
      await Promise.resolve();
    });
    expect(apiStub.getSyncInbox).toHaveBeenCalledTimes(2);
    unmount();
  });

  it("ack: POST đúng kind và ẩn item khỏi hộp thư", async () => {
    const { result, unmount } = renderHook(() => useSyncInbox());
    await settle();
    expect(result.current.count).toBe(2);

    await act(async () => {
      await result.current.ack("late_arrivals");
    });
    expect(apiStub.ackSyncInbox).toHaveBeenCalledWith("late_arrivals");
    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0].kind).toBe("sync_failed");
    expect(result.current.count).toBe(1);
    unmount();
  });

  it("lỗi mạng: nuốt lỗi, count về 0", async () => {
    apiStub.getSyncInbox.mockRejectedValue(new Error("network"));
    const { result, unmount } = renderHook(() => useSyncInbox());
    await settle();
    expect(result.current.count).toBe(0);
    expect(result.current.items).toHaveLength(0);
    unmount();
  });
});
