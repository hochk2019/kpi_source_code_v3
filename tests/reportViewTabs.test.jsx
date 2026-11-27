// tests/reportViewTabs.test.jsx — spec ui-refresh-2026 task 2.2 Slice D
// Sub-header view tabs: role=tablist, arrow-key, khong animation; khach khong thay schedule.
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReportViewTabs } from "../src/components/reporting/ReportViewTabs.jsx";

afterEach(cleanup);

describe("ReportViewTabs", () => {
  it("hien du 5 tab voi nhan tieng Viet cho nguoi dung dang nhap", () => {
    render(<ReportViewTabs activeView="overview" onChange={() => {}} isGuest={false} />);
    expect(screen.getByRole("tablist")).toBeTruthy();
    for (const label of ["Tổng quan", "Theo tổ đội", "Theo nhân viên", "Điểm cộng trừ", "Lịch gửi báo cáo"]) {
      expect(screen.getByRole("tab", { name: label })).toBeTruthy();
    }
  });

  it("khach khong thay tab Lich gui bao cao", () => {
    render(<ReportViewTabs activeView="overview" onChange={() => {}} isGuest={true} />);
    expect(screen.queryByRole("tab", { name: "Lịch gửi báo cáo" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Tổng quan" })).toBeTruthy();
  });

  it("tab dang hoat dong co aria-selected=true", () => {
    render(<ReportViewTabs activeView="teams" onChange={() => {}} isGuest={false} />);
    expect(screen.getByRole("tab", { name: "Theo tổ đội" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "Tổng quan" }).getAttribute("aria-selected")).toBe("false");
  });

  it("click tab goi onChange voi view id", () => {
    const onChange = vi.fn();
    render(<ReportViewTabs activeView="overview" onChange={onChange} isGuest={false} />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Theo nhân viên" }), { button: 0 });
    expect(onChange).toHaveBeenCalledWith("staff");
  });

  it("arrow-key phai chuyen focus sang tab ke tiep", async () => {
    render(<ReportViewTabs activeView="overview" onChange={() => {}} isGuest={false} />);
    const first = screen.getByRole("tab", { name: "Tổng quan" });
    fireEvent.mouseDown(first, { button: 0 });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    await new Promise((r) => setTimeout(r, 50));
    expect(document.activeElement.textContent).toBe("Theo tổ đội");
  });

  it("khong dung lop transition/animation tren tab", () => {
    render(<ReportViewTabs activeView="overview" onChange={() => {}} isGuest={false} />);
    const tab = screen.getByRole("tab", { name: "Tổng quan" });
    expect(tab.className).not.toMatch(/transition|animate/);
  });
});
