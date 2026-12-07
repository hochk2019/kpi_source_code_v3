import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import RestoredFiltersNotice from "../src/components/appShell/RestoredFiltersNotice.jsx";
import { readTabStateMemory, setRestoredFilters, writeTabStateMemory } from "../src/lib/pageStateMemory.js";

// Dải cảnh báo "đang lọc" (Lan 2026-12-07): hiện khi shell vừa khôi phục bộ lọc đã nhớ; tự ẩn khi
// người dùng đổi lọc; "Bỏ lọc" xoá lọc khỏi URL + bộ nhớ của trang rồi nạp lại nội dung trang.
describe("RestoredFiltersNotice", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 7) });
    window.localStorage.clear();
    window.history.replaceState(null, "", "/?tab=import&section=operations&importTab=list&flags=noStaff&month=2026-11");
  });
  afterEach(() => {
    cleanup();
    act(() => setRestoredFilters(null));
    vi.useRealTimers();
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  it("không có bộ lọc được khôi phục thì không hiện gì", () => {
    const { container } = render(<RestoredFiltersNotice />);
    expect(container).toBeEmptyDOMElement();
  });

  it("hiện cảnh báo khi trang mở lại với bộ lọc đã nhớ", () => {
    setRestoredFilters({ tab: "import", filters: "flags=noStaff&month=2026-11" });
    render(<RestoredFiltersNotice />);
    expect(screen.getByRole("status")).toHaveTextContent("bộ lọc của lần trước");
    expect(screen.getByRole("button", { name: "Bỏ lọc" })).toBeInTheDocument();
  });

  it("tự ẩn khi người dùng đổi bộ lọc", () => {
    setRestoredFilters({ tab: "import", filters: "flags=noStaff&month=2026-11" });
    render(<RestoredFiltersNotice />);
    act(() => {
      window.history.replaceState(null, "", "/?tab=import&importTab=list&flags=noTeam&month=2026-11");
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("Bỏ lọc: xoá lọc khỏi URL và bộ nhớ, giữ tab con, báo shell nạp lại trang", async () => {
    const user = userEvent.setup();
    writeTabStateMemory({ import: "importTab=list&flags=noStaff&month=2026-11" });
    setRestoredFilters({ tab: "import", filters: "flags=noStaff&month=2026-11" });
    const onCleared = vi.fn();
    render(<RestoredFiltersNotice onCleared={onCleared} />);

    await user.click(screen.getByRole("button", { name: "Bỏ lọc" }));

    expect(window.location.search).toContain("importTab=list");
    expect(window.location.search).not.toContain("flags");
    expect(window.location.search).not.toContain("month");
    expect(readTabStateMemory()).toEqual({ import: "importTab=list" });
    expect(onCleared).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("nút đóng chỉ ẩn cảnh báo, giữ nguyên bộ lọc", async () => {
    const user = userEvent.setup();
    setRestoredFilters({ tab: "import", filters: "flags=noStaff&month=2026-11" });
    render(<RestoredFiltersNotice />);
    await user.click(screen.getByRole("button", { name: "Đóng thông báo" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(window.location.search).toContain("flags=noStaff");
  });
});
