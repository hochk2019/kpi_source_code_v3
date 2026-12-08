import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { StatStrip } from "@/components/reporting/shared/StatStrip.jsx";

afterEach(cleanup);

const ITEMS = [
  { key: "decls", label: "Tờ khai", value: "123", sub: "80 nhập · 43 xuất" },
  { key: "kpi", label: "Điểm KPI", value: "272,5", sub: "+4,2% so với kỳ trước", tone: "up" },
  { key: "adjust", label: "Điểm cộng trừ", value: "+3,0", title: "Dòng chú thích" },
];

describe("StatStrip (design mục 4, task D1)", () => {
  it("dùng ngữ nghĩa dl: mỗi item có dt là nhãn và dd là giá trị", () => {
    const { container } = render(<StatStrip items={ITEMS} />);
    expect(container.querySelector("dl")).toBeTruthy();
    const terms = container.querySelectorAll("dt");
    const values = container.querySelectorAll("dd");
    expect(terms.length).toBeGreaterThanOrEqual(3);
    expect(values.length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText("Tờ khai").tagName).toBe("DT");
  });

  it("hiển thị label, value, sub của từng item", () => {
    render(<StatStrip items={ITEMS} />);
    expect(screen.getByText("123")).toBeTruthy();
    expect(screen.getByText("80 nhập · 43 xuất")).toBeTruthy();
    expect(screen.getByText("+4,2% so với kỳ trước")).toBeTruthy();
  });

  it("title của item đặt lên wrapper", () => {
    render(<StatStrip items={ITEMS} />);
    expect(screen.getByTitle("Dòng chú thích")).toBeTruthy();
  });

  it("tone up/dowm tô màu giá trị bằng token", () => {
    render(<StatStrip items={ITEMS} />);
    const value = screen.getByText("272,5");
    expect(value.className).toContain("--ds-success-text");
  });

  it("một dải có viền và gạch ngăn giữa các ô, không màu cứng", () => {
    const { container } = render(<StatStrip items={ITEMS} />);
    const strip = container.querySelector("dl");
    expect(strip.className).toContain("border");
    expect(strip.className).toContain("--ds-border");
    expect(strip.className).not.toMatch(/#[0-9a-fA-F]{3,6}/);
    expect(strip.className).not.toContain("divide-x-0");
  });

  it("items rỗng: vẫn render dl không lỗi", () => {
    const { container } = render(<StatStrip items={[]} />);
    expect(container.querySelector("dl")).toBeTruthy();
  });
});
