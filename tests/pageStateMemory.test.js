// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  REMEMBER_PAGE_STATE_KEY,
  subscribeUrlChanges,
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

  it("mặc định là BẬT (Lan đổi 2026-12-07) — chưa từng chọn thì coi như bật", () => {
    expect(readRememberPageState()).toBe(true);
  });

  it("bật: lưu tùy chọn và nhớ ngay tab con + lọc nhanh của trang đang mở", () => {
    setRememberPageState(true);
    expect(readRememberPageState()).toBe(true);
    expect(window.localStorage.getItem(REMEMBER_PAGE_STATE_KEY)).toBe("1");
    expect(readTabStateMemory()).toEqual({ import: "importTab=list&flags=noStaff" });
  });

  it("tắt: lưu lựa chọn tắt và quên mọi trạng thái đã nhớ", () => {
    setRememberPageState(true);
    writeTabStateMemory({ import: "importTab=list", "mst-hq": "mstTab=hq" });
    setRememberPageState(false);
    expect(readRememberPageState()).toBe(false);
    expect(window.localStorage.getItem(REMEMBER_PAGE_STATE_KEY)).toBe("0");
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

  it("bật trên trang Tờ khai: nhớ cả kỳ/tháng đang xem", () => {
    window.history.replaceState(null, "", "/?tab=import&importTab=list&range=quarter&from=2026-10-01&to=2026-12-31&q=309");
    setRememberPageState(true);
    expect(readTabStateMemory()).toEqual({ import: "importTab=list&range=quarter&from=2026-10-01&to=2026-12-31" });
  });

  it("báo khi URL đổi bằng replaceState/pushState/popstate (để dải cảnh báo lọc tự ẩn)", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeUrlChanges(listener);
    window.history.replaceState(null, "", "/?tab=import&flags=noStaff");
    window.history.pushState(null, "", "/?tab=import");
    window.dispatchEvent(new PopStateEvent("popstate"));
    unsubscribe();
    window.history.replaceState(null, "", "/?tab=import&x=1");
    expect(listener).toHaveBeenCalledTimes(3);
  });
});
