import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  REMEMBER_PAGE_STATE_KEY,
  TAB_STATE_MEMORY_KEY,
  readRememberPageState,
  readTabStateMemory,
  setRememberPageState,
  subscribeRememberPageState,
  writeTabStateMemory,
} from "../src/lib/pageStateMemory.js";

describe("pageStateMemory — tùy chọn Nhớ trạng thái trang (theo trình duyệt)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, "", "/?tab=import&section=operations&importTab=list&flags=noStaff&q=309");
  });
  afterEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  it("mặc định là tắt", () => {
    expect(readRememberPageState()).toBe(false);
  });

  it("bật: lưu tùy chọn và nhớ ngay tab con + lọc nhanh của trang đang mở", () => {
    setRememberPageState(true);
    expect(readRememberPageState()).toBe(true);
    expect(window.localStorage.getItem(REMEMBER_PAGE_STATE_KEY)).toBe("1");
    expect(readTabStateMemory()).toEqual({ import: "importTab=list&flags=noStaff" });
  });

  it("tắt: xoá tùy chọn và quên mọi trạng thái đã nhớ", () => {
    setRememberPageState(true);
    writeTabStateMemory({ import: "importTab=list", "mst-hq": "mstTab=hq" });
    setRememberPageState(false);
    expect(readRememberPageState()).toBe(false);
    expect(window.localStorage.getItem(REMEMBER_PAGE_STATE_KEY)).toBeNull();
    expect(window.localStorage.getItem(TAB_STATE_MEMORY_KEY)).toBeNull();
    expect(readTabStateMemory()).toEqual({});
  });

  it("bộ nhớ hỏng (JSON lạ) đọc ra rỗng, không làm hỏng trang", () => {
    window.localStorage.setItem(TAB_STATE_MEMORY_KEY, "{hỏng");
    expect(readTabStateMemory()).toEqual({});
  });

  it("báo cho nơi đăng ký khi tùy chọn đổi", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeRememberPageState(listener);
    setRememberPageState(true);
    setRememberPageState(false);
    unsubscribe();
    setRememberPageState(true);
    expect(listener.mock.calls).toEqual([[true], [false]]);
  });
});
