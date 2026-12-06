import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, waitFor } from "@testing-library/react";

import { useDeclarationsPage } from "@/components/declarations/useDeclarationsPage.js";

// Test hook tải trang Tờ khai (design 7.2). Mock đúng ranh giới mạng: client declarationsApi.
// Probe component chỉ để chạy hook và expose trạng thái ra ngoài.

const { getPage } = vi.hoisted(() => ({ getPage: vi.fn() }));

vi.mock("../src/components/declarations/declarationsApi.js", () => ({
  createDeclarationsApi: () => ({
    getPage,
    getDetail: vi.fn(),
    bulk: vi.fn(),
    patchLicenses: vi.fn(),
    review: vi.fn(),
    unreview: vi.fn(),
    deleteRows: vi.fn(),
    restoreRows: vi.fn(),
    getSyncStatus: vi.fn(),
    runSync: vi.fn(),
  }),
}));

const makePage = (overrides = {}) => ({
  ok: true,
  period: { from: "2026-12-01", to: "2026-12-31", ignored: false },
  total: 2,
  page: 1,
  pageSize: 50,
  rows: [
    { so_tk: "30921000001", branch: "HCM", key: "30921000001_HCM" },
    { so_tk: "30921000002", branch: "HCM", key: "30921000002_HCM" },
  ],
  strip: { total: 2, noStaff: 0, noTeam: 0, stale: 0, late: 0, unreviewed: 0 },
  options: { staff: ["Đặng Thu Hà"], teams: ["Tổ 1"], types: ["A11"] },
  ...overrides,
});

const probe = { current: null };

function Probe(props) {
  probe.current = useDeclarationsPage(props);
  return null;
}

const renderHook = (props = {}) => render(<Probe {...props} />);

beforeEach(() => {
  getPage.mockReset();
  getPage.mockImplementation(() => Promise.resolve(makePage()));
  window.history.replaceState(null, "", "/?tab=import&sub=list");
  probe.current = null;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useDeclarationsPage — tải trang", () => {
  it("mount tải getPage đúng một lần với trạng thái mặc định", async () => {
    renderHook();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    const [stateArg] = getPage.mock.calls[0];
    expect(stateArg.range).toBe("month");
    expect(stateArg.page).toBe(1);
    expect(stateArg.size).toBe(50);
    await waitFor(() => expect(probe.current.data?.total).toBe(2));
    expect(probe.current.loading).toBe(false);
    expect(probe.current.error).toBeNull();
  });

  it("legacy ?noStaff=1 thành flags và bị xoá khỏi URL", async () => {
    window.history.replaceState(null, "", "/?tab=import&noStaff=1&needsReconcile=1");
    renderHook();
    await waitFor(() => expect(probe.current.url.flags).toContain("noStaff"));
    expect(probe.current.url.flags).toContain("stale");
    await waitFor(() => {
      expect(window.location.search).not.toContain("noStaff=1");
      expect(window.location.search).not.toContain("needsReconcile=1");
    });
    // flags mới được ghi lên URL theo dạng mới
    expect(window.location.search).toContain("flags=");
    await waitFor(() => expect(getPage).toHaveBeenCalled());
    expect(getPage.mock.calls[0][0].flags).toContain("noStaff");
  });

  it("tham số ngoài managed giữ nguyên khi ghi URL", async () => {
    renderHook();
    await waitFor(() => expect(probe.current.data).toBeTruthy());
    act(() => {
      probe.current.patchUrl({ staff: "Đặng Thu Hà" });
    });
    expect(window.location.search).toContain("tab=import");
    expect(window.location.search).toContain("sub=list");
  });

  it("đổi filter reset page về 1", async () => {
    window.history.replaceState(null, "", "/?tab=import&page=3");
    renderHook();
    await waitFor(() => expect(probe.current.data).toBeTruthy());
    expect(probe.current.url.page).toBe(3);
    act(() => {
      probe.current.patchUrl({ staff: "Đặng Thu Hà" });
    });
    expect(probe.current.url.page).toBe(1);
    expect(window.location.search).not.toContain("page=3");
  });

  it("đổi page không reset page", async () => {
    renderHook();
    await waitFor(() => expect(probe.current.data).toBeTruthy());
    act(() => {
      probe.current.patchUrl({ page: 2 });
    });
    expect(probe.current.url.page).toBe(2);
  });

  it("gõ q: không gọi ngay, một request sau 300ms debounce", async () => {
    renderHook();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    act(() => {
      probe.current.patchUrl({ q: "3092" });
    });
    // Chưa tới 300ms: chưa có request mới
    expect(getPage).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2), { timeout: 1000 });
    expect(getPage.mock.calls[1][0].q).toBe("3092");
  });

  it("gõ q liên tiếp chỉ sinh một request cuối (debounce gom)", async () => {
    renderHook();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    act(() => {
      probe.current.patchUrl({ q: "3" });
    });
    await new Promise((resolve) => setTimeout(resolve, 150));
    act(() => {
      probe.current.patchUrl({ q: "30" });
    });
    await new Promise((resolve) => setTimeout(resolve, 150));
    act(() => {
      probe.current.patchUrl({ q: "309" });
    });
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2), { timeout: 1000 });
    // Không có request thứ ba sau đó
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(getPage).toHaveBeenCalledTimes(2);
    expect(getPage.mock.calls[1][0].q).toBe("309");
  });

  it("đổi filter không phải q thì tải ngay không debounce", async () => {
    renderHook();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    act(() => {
      probe.current.patchUrl({ staff: "Đặng Thu Hà" });
    });
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2), { timeout: 200 });
  });

  it("request bị thay thế nhận signal bị abort", async () => {
    getPage.mockImplementation(() => new Promise(() => {}));
    renderHook();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    act(() => {
      probe.current.patchUrl({ staff: "Đặng Thu Hà" });
    });
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2));
    const firstSignal = getPage.mock.calls[0][1]?.signal;
    expect(firstSignal?.aborted).toBe(true);
  });

  it("kết quả của request cũ về sau không ghi đè dữ liệu mới", async () => {
    const resolvers = [];
    getPage.mockImplementation(() => new Promise((resolve) => resolvers.push(resolve)));
    renderHook();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    act(() => {
      probe.current.patchUrl({ staff: "Đặng Thu Hà" });
    });
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2));
    // Request 2 về trước
    act(() => {
      resolvers[1](makePage({ total: 99 }));
    });
    await waitFor(() => expect(probe.current.data?.total).toBe(99));
    // Request 1 về sau: không được ghi đè
    act(() => {
      resolvers[0](makePage({ total: 2 }));
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(probe.current.data?.total).toBe(99);
  });

  it("giữ rows cũ khi đang tải trang mới", async () => {
    let resolveSecond;
    renderHook();
    await waitFor(() => expect(probe.current.data?.total).toBe(2));
    getPage.mockImplementation(() => new Promise((resolve) => {
      resolveSecond = resolve;
    }));
    act(() => {
      probe.current.patchUrl({ staff: "Đặng Thu Hà" });
    });
    await waitFor(() => expect(probe.current.loading).toBe(true));
    // Dữ liệu cũ vẫn còn để UI hiện dimmed
    expect(probe.current.data?.total).toBe(2);
    act(() => {
      resolveSecond(makePage({ total: 5 }));
    });
    await waitFor(() => expect(probe.current.data?.total).toBe(5));
  });

  it("lỗi API thành error để UI hiện câu loadError", async () => {
    getPage.mockImplementation(() => Promise.reject(new Error("fetch failed")));
    renderHook();
    await waitFor(() => expect(probe.current.error).toBeTruthy());
    expect(probe.current.loading).toBe(false);
  });

  it("request bị abort không hiện thành lỗi", async () => {
    getPage.mockImplementation((state, { signal } = {}) => new Promise((resolve, reject) => {
      signal?.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      });
    }));
    renderHook();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    act(() => {
      probe.current.patchUrl({ staff: "Đặng Thu Hà" });
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(probe.current.error).toBeNull();
  });

  it("reload() tải lại cùng trạng thái", async () => {
    renderHook();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    act(() => {
      probe.current.reload();
    });
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2));
    expect(getPage.mock.calls[1][0].range).toBe("month");
  });

  it("refreshToken đổi tải lại", async () => {
    const view = renderHook({ refreshToken: 0 });
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    view.rerender(<Probe refreshToken={1} />);
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2));
  });

  it("popstate đọc lại trạng thái từ URL", async () => {
    renderHook();
    await waitFor(() => expect(probe.current.data).toBeTruthy());
    window.history.replaceState(null, "", "/?tab=import&staff=abc");
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await waitFor(() => expect(probe.current.url.staff).toBe("abc"));
  });
});
