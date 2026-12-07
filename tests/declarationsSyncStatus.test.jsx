// Test C7 lát 1 — SyncStatusLine + useSyncStatus (design 7.7 bullet 1, copy 7.8 sync.*).
// Bảng hành vi theo tasks.md:
//  - một câu cho mỗi health: ok / running / failing / off / never / unsupported
//  - "Đồng bộ ngay" chỉ hiện khi có quyền (canSync), disabled khi running
//  - 202 → toast "Đã bắt đầu đồng bộ." + poll 5s một nhịp tới khi running=false rồi onFinished
//  - 409 → toast câu bận
//  - poll nền 60s khi tài liệu hiện
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { apiStub, toastSuccess, toastError } = vi.hoisted(() => ({
  apiStub: {
    getSyncStatus: vi.fn(),
    runSync: vi.fn(),
  },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../src/components/declarations/declarationsApi.js", () => ({
  createDeclarationsApi: () => apiStub,
}));
vi.mock("../src/shared/toast.js", () => ({
  toast: { success: toastSuccess, error: toastError, info: vi.fn() },
}));

import SyncStatusLine from "../src/components/declarations/SyncStatusLine.jsx";

const baseStatus = {
  ok: true,
  supported: true,
  enabled: true,
  running: false,
  health: "ok",
  lastSuccessAt: "2026-12-06T10:30:00+07:00",
  lastAttemptAt: "2026-12-06T10:30:00+07:00",
  nextRunAt: "2026-12-06T11:00:00+07:00",
};

function renderLine({ status = baseStatus, canSync = true, onFinished } = {}) {
  apiStub.getSyncStatus.mockResolvedValue(status);
  return render(<SyncStatusLine canSync={canSync} onFinished={onFinished} api={apiStub} />);
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  apiStub.getSyncStatus.mockReset();
  apiStub.runSync.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("SyncStatusLine — câu theo health", () => {
  it("ok: câu lần gần nhất + kế tiếp", async () => {
    renderLine();
    await settle();
    expect(screen.getByText(/Đồng bộ ECUS: lần gần nhất 10:30 06\/12 · kế tiếp 11:00/)).toBeTruthy();
  });

  it("running: ưu tiên câu đang đồng bộ", async () => {
    renderLine({ status: { ...baseStatus, running: true, health: "ok" } });
    await settle();
    expect(screen.getByText("Đang đồng bộ ECUS…")).toBeTruthy();
  });

  it("failing: câu lỗi với số lần và lần thành công gần nhất", async () => {
    renderLine({
      status: { ...baseStatus, health: "failing", consecutiveFailures: 3, lastError: "Mất kết nối SQL." },
    });
    await settle();
    expect(screen.getByText(/Đồng bộ ECUS đang lỗi \(3 lần\)\. Lần thành công gần nhất 10:30 06\/12\./)).toBeTruthy();
  });

  it("failing: người có quyền thấy thêm câu lỗi máy chủ", async () => {
    renderLine({
      status: { ...baseStatus, health: "failing", consecutiveFailures: 2, lastError: "Mất kết nối SQL." },
      canSync: true,
    });
    await settle();
    expect(screen.getByText(/Mất kết nối SQL\./)).toBeTruthy();
  });

  it("off: câu đang tắt; có quyền thấy link bật trong cấu hình", async () => {
    renderLine({ status: { ...baseStatus, health: "off", enabled: false }, canSync: true });
    await settle();
    expect(screen.getByText(/Đồng bộ tự động đang tắt\./)).toBeTruthy();
    const link = screen.getByText("Bật trong Cấu hình nguồn");
    expect(link.getAttribute("href")).toContain("importTab=settings");
  });

  it("off: không quyền thì không thấy link", async () => {
    renderLine({ status: { ...baseStatus, health: "off", enabled: false }, canSync: false });
    await settle();
    expect(screen.getByText(/Đồng bộ tự động đang tắt\./)).toBeTruthy();
    expect(screen.queryByText("Bật trong Cấu hình nguồn")).toBeNull();
  });

  it("never: câu chưa chạy lần nào", async () => {
    renderLine({ status: { ...baseStatus, health: "never", lastAttemptAt: "", lastSuccessAt: "" } });
    await settle();
    expect(screen.getByText("Đồng bộ tự động đã bật, chưa chạy lần nào.")).toBeTruthy();
  });

  it("unsupported: câu cần PostgreSQL", async () => {
    renderLine({ status: { ...baseStatus, supported: false, health: "unsupported" } });
    await settle();
    expect(screen.getByText("Đồng bộ tự động cần máy chủ chạy PostgreSQL.")).toBeTruthy();
  });
});

describe("SyncStatusLine — nút Đồng bộ ngay", () => {
  it("có quyền thì thấy nút, không quyền thì không", async () => {
    const { unmount } = renderLine({ canSync: true });
    await settle();
    expect(screen.getByRole("button", { name: "Đồng bộ ngay" })).toBeTruthy();
    unmount();
    renderLine({ canSync: false });
    await settle();
    expect(screen.queryByRole("button", { name: "Đồng bộ ngay" })).toBeNull();
  });

  it("nút disabled khi đang chạy", async () => {
    renderLine({ status: { ...baseStatus, running: true } });
    await settle();
    expect(screen.getByRole("button", { name: "Đồng bộ ngay" }).disabled).toBe(true);
  });

  it("202: toast bắt đầu, poll 5s, khi xong gọi onFinished và ngừng poll nhanh", async () => {
    const onFinished = vi.fn();
    apiStub.runSync.mockResolvedValue({ ok: true, started: true });
    const running = { ...baseStatus, running: true };
    const done = { ...baseStatus, running: false };
    apiStub.getSyncStatus
      .mockResolvedValueOnce(baseStatus) // lần mount
      .mockResolvedValueOnce(running) // poll 5s lần 1
      .mockResolvedValueOnce(done) // poll 5s lần 2 — xong
      .mockResolvedValue(done);
    render(
      <SyncStatusLine canSync={true} onFinished={onFinished} api={apiStub} />,
    );
    await settle();
    expect(apiStub.getSyncStatus).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Đồng bộ ngay" }));
    await settle();
    expect(apiStub.runSync).toHaveBeenCalledTimes(1);
    expect(toastSuccess).toHaveBeenCalledWith("Đã bắt đầu đồng bộ.", expect.anything());

    // 4 giây chưa đủ nhịp 5s — chưa gọi thêm.
    await act(async () => {
      vi.advanceTimersByTime(4000);
      await Promise.resolve();
    });
    expect(apiStub.getSyncStatus).toHaveBeenCalledTimes(1);

    // Qua 5s: poll lần 1 — vẫn running.
    await act(async () => {
      vi.advanceTimersByTime(1000);
      await Promise.resolve();
    });
    expect(apiStub.getSyncStatus).toHaveBeenCalledTimes(2);
    expect(onFinished).not.toHaveBeenCalled();

    // Thêm 5s: poll lần 2 — xong, gọi onFinished đúng một lần.
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
    });
    expect(apiStub.getSyncStatus).toHaveBeenCalledTimes(3);
    expect(onFinished).toHaveBeenCalledTimes(1);

    // Hết chạy: không còn poll 5s (10s sau không gọi thêm nhịp nhanh nào).
    await act(async () => {
      vi.advanceTimersByTime(10000);
      await Promise.resolve();
    });
    expect(apiStub.getSyncStatus.mock.calls.length).toBeLessThanOrEqual(4); // chỉ còn nhịp nền 60s
  });

  it("409: toast câu bận, không poll nhanh", async () => {
    const err = new Error("Đang có một lượt đồng bộ chạy. Chờ lượt này xong rồi thử lại.");
    err.status = 409;
    apiStub.runSync.mockRejectedValue(err);
    renderLine();
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Đồng bộ ngay" }));
    await settle();
    expect(toastError).toHaveBeenCalledWith(
      "Đang có một lượt đồng bộ chạy. Chờ lượt này xong rồi thử lại.",
      expect.anything(),
    );
    const calls = apiStub.getSyncStatus.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(11000);
      await Promise.resolve();
    });
    expect(apiStub.getSyncStatus.mock.calls.length).toBe(calls); // không poll 5s
  });
});

describe("useSyncStatus — poll nền", () => {
  it("60s một nhịp khi tài liệu hiện", async () => {
    renderLine();
    await settle();
    expect(apiStub.getSyncStatus).toHaveBeenCalledTimes(1);
    await act(async () => {
      vi.advanceTimersByTime(60000);
      await Promise.resolve();
    });
    expect(apiStub.getSyncStatus).toHaveBeenCalledTimes(2);
  });
});
