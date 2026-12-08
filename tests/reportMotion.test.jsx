import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, renderHook } from "@testing-library/react";

import { useCountUp, useEntranceKey, useReducedMotion } from "@/components/reporting/shared/motion.js";

function mockMatchMedia(reduced) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query) => ({
      matches: reduced && String(query).includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() {
        return false;
      },
    }),
  });
}

// Hai key dùng trong toàn bộ suite, xoá khỏi Set module-level giữa các test bằng cách dùng key duy nhất
// theo tên test (useEntranceKey ghi nhớ key đã phát ở module scope theo design 12).
let keySeq = 0;
function freshKey() {
  keySeq += 1;
  return `test-key-${keySeq}`;
}

beforeEach(() => {
  mockMatchMedia(false);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("useReducedMotion", () => {
  it("trả false khi không bật reduced motion và true khi bật", () => {
    mockMatchMedia(false);
    expect(renderHook(() => useReducedMotion()).result.current).toBe(false);
    cleanup();
    mockMatchMedia(true);
    expect(renderHook(() => useReducedMotion()).result.current).toBe(true);
  });
});

describe("useCountUp", () => {
  it("design 12: reduced motion + animate true -> trả đúng target ngay lần render đầu", () => {
    mockMatchMedia(true);
    const { result } = renderHook(() => useCountUp(369, { animate: true }));
    expect(result.current).toBe(369);
  });

  it("animate false -> trả target ngay cả khi không reduced motion", () => {
    const { result } = renderHook(() => useCountUp(369, { animate: false }));
    expect(result.current).toBe(369);
  });

  it("animate true, không reduced motion: bắt đầu dưới target và kết thúc đúng target", () => {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const cbs = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cbs.push(cb);
      return cbs.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const { result } = renderHook(() => useCountUp(600, { animate: true, duration: 600 }));
    expect(result.current).toBeLessThan(600);

    act(() => {
      now = 300;
      cbs.splice(0).forEach((cb) => cb(now));
    });
    const mid = result.current;
    expect(mid).toBeGreaterThan(0);
    // ease-out cubic tại t=0.5: 1-(1-0.5)^3 = 0.875 -> 525
    expect(mid).toBeGreaterThan(400);

    act(() => {
      now = 600;
      cbs.splice(0).forEach((cb) => cb(now));
    });
    expect(result.current).toBe(600);
    vi.useRealTimers();
  });

  it("làm tròn theo decimals", () => {
    const { result } = renderHook(() => useCountUp(12.34, { animate: false, decimals: 1 }));
    expect(result.current).toBe(12.3);
  });
});

describe("useEntranceKey", () => {
  it("design 12: animate true một lần, mount lần hai cùng key -> false, key mới -> true", () => {
    const key = freshKey();
    const first = renderHook(() => useEntranceKey(key));
    expect(first.result.current.animate).toBe(true);
    first.unmount();

    const second = renderHook(() => useEntranceKey(key));
    expect(second.result.current.animate).toBe(false);
    second.unmount();

    const third = renderHook(() => useEntranceKey(freshKey()));
    expect(third.result.current.animate).toBe(true);
    third.unmount();
  });

  it("đổi kỳ trong cùng một mount: key mới -> phát lại một lần, quay lại key cũ -> không phát", () => {
    const keyA = freshKey();
    const keyB = freshKey();
    const hook = renderHook(({ k }) => useEntranceKey(k), { initialProps: { k: keyA } });
    expect(hook.result.current.animate).toBe(true);

    // Đổi kỳ trong lúc component vẫn mounted: phải phát lại cho kỳ mới.
    act(() => hook.rerender({ k: keyB }));
    expect(hook.result.current.animate).toBe(true);
    expect(hook.result.current.key).toBe(keyB);

    // Quay lại kỳ cũ (đã phát): không phát lại.
    act(() => hook.rerender({ k: keyA }));
    expect(hook.result.current.animate).toBe(false);
    hook.unmount();
  });

  it("trả key dạng chuỗi để làm React key", () => {
    const key = freshKey();
    const { result } = renderHook(() => useEntranceKey(key));
    expect(result.current.key).toBe(key);
  });

  it("reduced motion -> animate luôn false kể cả lần đầu", () => {
    mockMatchMedia(true);
    const { result } = renderHook(() => useEntranceKey(freshKey()));
    expect(result.current.animate).toBe(false);
  });
});

describe("CountUpValue trong KeyNumbersStrip", () => {
  it("số đếm có aria-label giá trị cuối và text động aria-hidden", async () => {
    const { KeyNumbersStrip } = await import("@/components/reporting/overview/KeyNumbersStrip.jsx");
    const cells = [
      { key: "decls", label: "Tờ khai", value: "369" },
    ];
    const { container } = render(<KeyNumbersStrip cells={cells} animate={false} />);
    const labelled = container.querySelector('[aria-label="369"]');
    expect(labelled).toBeTruthy();
    const animated = labelled.querySelector('[aria-hidden="true"]');
    expect(animated).toBeTruthy();
  });
});
