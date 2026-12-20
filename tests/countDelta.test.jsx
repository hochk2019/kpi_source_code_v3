import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CountDelta } from "@/components/reporting/shared/CountDelta.jsx";

afterEach(cleanup);

describe("CountDelta", () => {
  it("mặc định đọc đơn vị tờ và số nguyên", () => {
    render(<CountDelta delta={-30} />);
    expect(screen.getByLabelText("Giảm 30 tờ")).toBeTruthy();
  });

  it("điểm: một chữ số thập phân và đơn vị điểm", () => {
    render(<CountDelta delta={-38.5} unit="điểm" point />);
    expect(screen.getByLabelText("Giảm 38,5 điểm")).toBeTruthy();
  });

  it("điểm không đổi: Không đổi số điểm", () => {
    render(<CountDelta delta={0} unit="điểm" point />);
    expect(screen.getByLabelText("Không đổi số điểm")).toBeTruthy();
  });

  it("bản compact vẫn đọc Tăng giảm, chữ nhỏ hơn bản thường", () => {
    const { rerender } = render(<CountDelta delta={-12} />);
    const regular = screen.getByLabelText("Giảm 12 tờ");
    expect(regular.className).toContain("text-xs");
    rerender(<CountDelta delta={-12} compact />);
    const compact = screen.getByLabelText("Giảm 12 tờ");
    expect(compact.className).toContain("text-[11px]");
  });
});
