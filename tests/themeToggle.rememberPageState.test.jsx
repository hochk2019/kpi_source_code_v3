import React from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import ThemeToggle from "../src/components/ThemeToggle";
import { ThemeContext } from "../src/designSystem/themeContext.js";
import { REMEMBER_PAGE_STATE_KEY, readRememberPageState } from "../src/lib/pageStateMemory.js";

describe("ThemeToggle — nút Nhớ trạng thái trang", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it("mặc định BẬT (Lan đổi 2026-12-07); bấm thì tắt và lưu theo trình duyệt; bấm lần nữa thì bật", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);

    await user.click(screen.getByRole("button", { name: /giao diện/i }));
    const item = await screen.findByRole("menuitemcheckbox", { name: /Nhớ trạng thái trang/ });
    expect(item).toHaveAttribute("aria-checked", "true");

    await user.click(item);
    expect(readRememberPageState()).toBe(false);
    expect(window.localStorage.getItem(REMEMBER_PAGE_STATE_KEY)).toBe("0");

    await user.click(screen.getByRole("button", { name: /giao diện/i }));
    const again = await screen.findByRole("menuitemcheckbox", { name: /Nhớ trạng thái trang/ });
    expect(again).toHaveAttribute("aria-checked", "false");
    await user.click(again);
    expect(readRememberPageState()).toBe(true);
    expect(window.localStorage.getItem(REMEMBER_PAGE_STATE_KEY)).toBe("1");
  });

  it("đang high-contrast: nhãn nút là Tương phản cao — hồi quy lỗi hiện nhầm Theo hệ thống (E2)", () => {
    const value = {
      theme: "high-contrast",
      resolvedTheme: "high-contrast",
      brand: "golden",
      setTheme: () => {},
      setBrand: () => {},
      brandOptions: [],
    };
    render(
      <ThemeContext.Provider value={value}>
        <ThemeToggle />
      </ThemeContext.Provider>,
    );
    const triggers = screen.getAllByRole("button", { name: /giao diện|Theo hệ thống|Tương phản/i });
    expect(triggers.some((button) => button.textContent.includes("Tương phản cao"))).toBe(true);
  });

  it('không còn bảng màu thương hiệu; chế độ đang chọn có dấu Đang dùng', async () => {
    const user = userEvent.setup();
    const value = {
      theme: "light",
      resolvedTheme: "light",
      brand: "golden",
      setTheme: () => {},
      setBrand: () => {},
      brandOptions: [
        { value: "ocean", label: "OCEAN BLUE", description: "không được hiện" },
      ],
    };
    render(
      <ThemeContext.Provider value={value}>
        <ThemeToggle />
      </ThemeContext.Provider>,
    );
    await user.click(screen.getByRole("button", { name: /giao diện/i }));
    expect(screen.queryByText("OCEAN BLUE")).toBeNull();
    expect(screen.queryByText("Bảng màu thương hiệu")).toBeNull();
    expect(screen.getByRole("menuitem", { name: /Giao diện sáng/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("menuitem", { name: /Theo hệ thống/ })).not.toHaveAttribute("aria-current");
  });
});
