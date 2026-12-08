import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { RankMove } from "@/components/reporting/shared/RankMove.jsx";

afterEach(cleanup);

describe("RankMove (design mục 4)", () => {
  it("lên hạng: số và nhãn 'Lên n hạng', màu success", () => {
    render(<RankMove move={2} />);
    const node = screen.getByLabelText("Lên 2 hạng");
    expect(node.textContent).toBe("2");
    expect(node.className).toContain("--ds-success-text");
  });

  it("xuống hạng: số tuyệt đối và nhãn 'Xuống n hạng', màu destructive", () => {
    render(<RankMove move={-3} />);
    const node = screen.getByLabelText("Xuống 3 hạng");
    expect(node.textContent).toBe("3");
    expect(node.className).toContain("--ds-destructive");
  });

  it("giữ hạng: dấu gạch và nhãn 'Giữ hạng'", () => {
    render(<RankMove move={0} />);
    expect(screen.getByLabelText("Giữ hạng").textContent).toBe("—");
  });

  it("null hoặc không phải số: không hiện gì", () => {
    const { container, rerender } = render(<RankMove move={null} />);
    expect(container.innerHTML).toBe("");
    rerender(<RankMove move={undefined} />);
    expect(container.innerHTML).toBe("");
  });
});
