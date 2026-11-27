import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { KeyNumbersStrip } from "@/components/reporting/overview/KeyNumbersStrip.jsx";
import { buildStripCells, previousPeriodSuffix } from "@/components/reporting/overview/overviewMath.js";

describe("KeyNumbersStrip", () => {
  afterEach(cleanup);

  const cells = [
    { key: "decls", label: "Tổng tờ khai", value: "370", subtext: "+4,1% so với tháng 10", tone: "up" },
    { key: "kpi", label: "Điểm KPI", value: "1.284,5", subtext: "−2,0%", tone: "down" },
    { key: "adjust", label: "Điểm cộng trừ", value: "+18,0", subtext: "7 đã duyệt, 2 chờ duyệt", tone: null },
    { key: "companies", label: "Doanh nghiệp", value: "64", subtext: "", tone: null },
    { key: "co", label: "Tờ khai có C/O", value: "95,4%", subtext: "353 trên 370", tone: null },
  ];

  it("render đúng 5 ô trong một dải có viền, không phải các card rời", () => {
    const { container } = render(<KeyNumbersStrip cells={cells} />);

    for (const label of ["Tổng tờ khai", "Điểm KPI", "Điểm cộng trừ", "Doanh nghiệp", "Tờ khai có C/O"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getByText("370")).toBeTruthy();
    expect(screen.getByText("95,4%")).toBeTruthy();
    expect(screen.getByText("353 trên 370")).toBeTruthy();
    // một dải viền chung, không dùng ds-card cho từng ô
    expect(container.querySelectorAll(".ds-card")).toHaveLength(0);
  });

  it("change tăng dùng token success và có dấu, change giảm dùng destructive", () => {
    render(<KeyNumbersStrip cells={cells} />);

    const up = screen.getByText("+4,1% so với tháng 10");
    expect(up.className).toContain("--ds-success-text");

    const down = screen.getByText("−2,0%");
    expect(down.className).toContain("--ds-destructive");
  });

  it("không có subtext thì không render dòng phụ", () => {
    render(<KeyNumbersStrip cells={[{ key: "x", label: "L", value: "1", subtext: "", tone: null }]} />);
    expect(screen.queryByText("đã duyệt")).toBeNull();
  });
});

describe("buildStripCells", () => {
  const summary = { decls: 370, import: 218, export: 152, kpi: 1284.5, companyCount: 64, co: 353 };
  const adjustments = { totalPoints: 18, approvedCount: 7, pendingCount: 2 };
  const comparison = {
    current: { decls: 370, kpi: 1284.5 },
    previous: { decls: 355, kpi: 1209.6 },
  };

  it("đủ 5 ô đúng nhãn và đúng thứ tự", () => {
    const cells = buildStripCells({ summary, adjustments, comparison, from: "2026-11-01", to: "2026-11-30" });
    expect(cells.map((cell) => cell.label)).toEqual([
      "Tổng tờ khai",
      "Điểm KPI",
      "Điểm cộng trừ",
      "Doanh nghiệp",
      "Tờ khai có C/O",
    ]);
  });

  it("ô tờ khai: change so với kỳ trước có dấu và hậu tố tháng", () => {
    const cells = buildStripCells({ summary, adjustments, comparison, from: "2026-11-01", to: "2026-11-30" });
    expect(cells[0].value).toBe("370");
    expect(cells[0].subtext).toBe("+4,2% so với tháng 10");
    expect(cells[0].tone).toBe("up");
  });

  it("ô KPI: change không hậu tố, giảm thì tone down", () => {
    const cells = buildStripCells({
      summary, adjustments,
      comparison: { current: { decls: 370, kpi: 1000 }, previous: { decls: 355, kpi: 1209.6 } },
      from: "2026-11-01", to: "2026-11-30",
    });
    expect(cells[1].subtext).toBe("−17,3%");
    expect(cells[1].tone).toBe("down");
  });

  it("không có comparison: ô tờ khai hiển thị breakdown nhập/xuất", () => {
    const cells = buildStripCells({ summary, adjustments, comparison: null, from: "", to: "" });
    expect(cells[0].subtext).toBe("218 nhập, 152 xuất");
    expect(cells[0].tone).toBeNull();
    expect(cells[1].subtext).toBe("");
  });

  it("ô điểm cộng trừ có dấu và dòng trạng thái duyệt", () => {
    const cells = buildStripCells({ summary, adjustments, comparison, from: "", to: "" });
    expect(cells[2].value).toBe("+18,0");
    expect(cells[2].subtext).toBe("7 đã duyệt, 2 chờ duyệt");
  });

  it("ô C/O: phần trăm từ summary.co trên summary.decls", () => {
    const cells = buildStripCells({ summary, adjustments, comparison });
    expect(cells[4].value).toBe("95,4%");
    expect(cells[4].subtext).toBe("353 trên 370");
  });

  it("ô C/O hiển thị — khi không có tờ khai nào trong kỳ", () => {
    const cells = buildStripCells({ summary: { ...summary, decls: 0, co: 0 }, adjustments, comparison });
    expect(cells[4].value).toBe("—");
    expect(cells[4].subtext).toBe("Chưa có tờ khai trong kỳ");
  });
});

describe("previousPeriodSuffix", () => {
  it("kỳ đúng một tháng dương lịch → tháng liền trước", () => {
    expect(previousPeriodSuffix("2026-11-01", "2026-11-30")).toBe("so với tháng 10");
  });

  it("tháng 1 quay về tháng 12 năm trước, có ghi năm", () => {
    expect(previousPeriodSuffix("2026-01-01", "2026-01-31")).toBe("so với tháng 12/2025");
  });

  it("kỳ nhiều tháng hoặc thiếu ngày → kỳ trước", () => {
    expect(previousPeriodSuffix("2026-10-01", "2026-11-30")).toBe("so với kỳ trước");
    expect(previousPeriodSuffix("", "")).toBe("so với kỳ trước");
  });
});
