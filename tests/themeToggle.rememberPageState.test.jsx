import React from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import ThemeToggle from "../src/components/ThemeToggle";
import { REMEMBER_PAGE_STATE_KEY, readRememberPageState } from "../src/lib/pageStateMemory.js";

describe("ThemeToggle — nút Nhớ trạng thái trang", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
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
});
