// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { isPageUnloading } from "@/lib/pageUnload.js";

describe("pageUnload", () => {
  it("trả về false khi chưa có sự kiện unload nào", () => {
    window.dispatchEvent(new Event("pageshow"));
    expect(isPageUnloading()).toBe(false);
  });

  it("bật cờ sau pagehide", () => {
    window.dispatchEvent(new Event("pagehide"));
    expect(isPageUnloading()).toBe(true);
    window.dispatchEvent(new Event("pageshow"));
  });

  it("bật cờ sau beforeunload", () => {
    window.dispatchEvent(new Event("beforeunload"));
    expect(isPageUnloading()).toBe(true);
    window.dispatchEvent(new Event("pageshow"));
  });

  it("tắt cờ khi pageshow đến sau pagehide", () => {
    window.dispatchEvent(new Event("pagehide"));
    expect(isPageUnloading()).toBe(true);
    window.dispatchEvent(new Event("pageshow"));
    expect(isPageUnloading()).toBe(false);
  });
});
