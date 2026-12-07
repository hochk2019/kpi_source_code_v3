import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import DeclNumber from "../src/components/declarations/DeclNumber.jsx";

// Số tờ khai 12 chữ số (Lan chọn 2026-12-07): 11 số chính đậm như cũ, chữ số 12 (lần khai sửa đổi,
// bổ sung) nhạt màu và không bị chọn khi bôi đen sao chép — sao chép vẫn ra 11 số.
describe("DeclNumber", () => {
  afterEach(cleanup);

  it("hiện 11 số chính + chữ số 12 nhạt, không chọn được, có chú thích lần sửa", () => {
    render(<DeclNumber number="30921316701" suffix="1" />);
    expect(screen.getByText("30921316701")).toBeInTheDocument();
    const suffix = screen.getByText("1");
    expect(suffix).toHaveClass("select-none");
    expect(suffix).toHaveClass("text-ds-text-muted");
    expect(suffix).toHaveAttribute("title", "Khai sửa đổi, bổ sung lần 1");
  });

  it("chữ số 12 là 0 thì chú thích là khai lần đầu", () => {
    render(<DeclNumber number="30921316701" suffix="0" />);
    expect(screen.getByText("0")).toHaveAttribute("title", "Khai lần đầu");
  });

  it("không có chữ số 12 thì chỉ hiện 11 số", () => {
    const { container } = render(<DeclNumber number="30921316701" suffix="" />);
    expect(container).toHaveTextContent(/^30921316701$/);
  });
});
