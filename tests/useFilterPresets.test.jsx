import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

const fetchWithAuthMock = vi.hoisted(() => vi.fn());

vi.mock("@/auth/localAuth.js", () => ({
  fetchWithAuth: fetchWithAuthMock,
}));

import useFilterPresets from "@/hooks/useFilterPresets.js";

function jsonResponse(payload) {
  return { ok: true, status: 200, json: async () => payload };
}

describe("useFilterPresets (enabled gate)", () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it("enabled=true (mặc định): tải danh sách bộ lọc khi mount", async () => {
    fetchWithAuthMock.mockResolvedValue(
      jsonResponse({ ok: true, presets: [{ id: "p1", name: "A" }] }),
    );

    const { result } = renderHook(() => useFilterPresets("data-importer"));

    await waitFor(() =>
      expect(result.current.presets).toEqual([{ id: "p1", name: "A" }]),
    );
    expect(fetchWithAuthMock).toHaveBeenCalledTimes(1);
    expect(result.current.loading).toBe(false);
  });

  it("enabled=false (khách): không gọi API, giữ danh sách rỗng", async () => {
    const { result } = renderHook(() =>
      useFilterPresets("data-importer", { enabled: false }),
    );

    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(fetchWithAuthMock).not.toHaveBeenCalled();
    expect(result.current.presets).toEqual([]);
    expect(result.current.error).toBe("");

    await result.current.refresh();
    expect(fetchWithAuthMock).not.toHaveBeenCalled();
  });
});
