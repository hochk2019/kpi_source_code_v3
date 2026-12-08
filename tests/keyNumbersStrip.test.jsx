import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { KeyNumbersStrip } from "@/components/reporting/overview/KeyNumbersStrip.jsx";
import { buildStripCells, previousPeriodSuffix } from "@/components/reporting/overview/overviewMath.js";

describe("KeyNumbersStrip", () => {
  afterEach(cleanup);

  const cells = [
    { key: "decls", label: "Tổng tờ khai", value: "370", subtext: "+4,1% so với tháng 10", tone: "up" },
    { key: "kpi", label: "Điểm KPI", value: "1.284,5", subtext: "−2,0%", tone: "down" },
    { key: "adjust", label: "Điểm cộng trừ", value: "+18,0", subtext: "7 đã duyệt, 2 chờ duyệt", tone: null },
    { key: "companies", label: "Doanh nghiệp", value: "64", subtext: "", tone: null },
    { key: "licensed", label: "Tờ khai có giấy phép", value: "8", subtext: "353 trên 370", tone: null },
  ];

  it("render đúng 5 ô trong một dải có viền, không phải các card rời", () => {
    const { container } = render(<KeyNumbersStrip cells={cells} />);

    for (const label of ["Tổng tờ khai", "Điểm KPI", "Điểm cộng trừ", "Doanh nghiệp", "Tờ khai có giấy phép"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getByText("370")).toBeTruthy();
    expect(screen.getByText("8")).toBeTruthy();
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

describe("buildStripCells (design 6.1)", () => {
  const summary = {
    decls: 369, import: 182, export: 187, kpi: 787, companyCount: 93,
    co: 20, coLines: 129, licensedDecls: 8, licenses: 10, licenseCount: 6,
  };
  const adjustments = { totalPoints: 12.5, approvedCount: 9, pendingCount: 3 };
  const previous = { range: { from: "2026-10-01", to: "2026-10-31" }, summary: { decls: 347, kpi: 731 }, teams: [], staff: [] };
  const PERIOD = { from: "2026-11-01", to: "2026-11-30" };

  it("đủ 5 ô đúng nhãn và đúng thứ tự, ô thứ năm là Tờ khai có giấy phép", () => {
    const cells = buildStripCells({ summary, adjustments, previous, ...PERIOD });
    expect(cells.map((cell) => cell.label)).toEqual([
      "Tổng tờ khai",
      "Điểm KPI",
      "Điểm cộng trừ",
      "Doanh nghiệp",
      "Tờ khai có giấy phép",
    ]);
    expect(cells[4].key).toBe("licensed");
  });

  it("dòng 1: ô giấy phép có giá trị, tỷ lệ, dòng phụ và tooltip", () => {
    const cell = buildStripCells({ summary, adjustments, previous, ...PERIOD })[4];
    expect(cell.value).toBe("8");
    expect(cell.subvalue).toBe("2,2%");
    expect(cell.subtext).toBe("10 giấy phép · 20 tờ có C/O");
    expect(cell.tooltip).toEqual({
      title: "Tờ khai có giấy phép",
      lines: ["8 trên 369 tờ khai", "10 giấy phép, 6 mã khác nhau", "20 tờ có C/O, 129 dòng C/O"],
    });
  });

  it("dòng 2: không có tờ khai thì không có tỷ lệ", () => {
    const empty = { decls: 0, import: 0, export: 0, kpi: 0, companyCount: 0, co: 0, coLines: 0, licensedDecls: 0, licenses: 0, licenseCount: 0 };
    const cell = buildStripCells({ summary: empty, adjustments, previous: null, ...PERIOD })[4];
    expect(cell.value).toBe("0");
    expect(cell.subvalue).toBeUndefined();
    expect(cell.subtext).toBe("0 giấy phép · 0 tờ có C/O");
  });

  it("dòng 3: thay đổi lấy từ báo cáo kỳ trước (previous), có hậu tố tháng ở ô tờ khai", () => {
    const cells = buildStripCells({ summary, adjustments, previous, ...PERIOD });
    expect(cells[0].subtext).toBe("+6,3% so với tháng 10");
    expect(cells[0].tone).toBe("up");
    expect(cells[1].subtext).toBe("+7,7%");
    expect(cells[1].tone).toBe("up");
  });

  it("điểm KPI giảm thì tone down", () => {
    const cells = buildStripCells({
      summary: { ...summary, kpi: 600 }, adjustments,
      previous: { ...previous, summary: { decls: 347, kpi: 731 } }, ...PERIOD,
    });
    expect(cells[1].subtext).toBe("−17,9%");
    expect(cells[1].tone).toBe("down");
  });

  it("dòng 4: không có previous thì ô tờ khai hiện nhập/xuất và ô KPI không có chữ thay đổi", () => {
    const cells = buildStripCells({ summary, adjustments, previous: null, from: "", to: "" });
    expect(cells[0].subtext).toBe("182 nhập, 187 xuất");
    expect(cells[0].tone).toBeNull();
    expect(cells[1].subtext).toBe("");
  });

  it("ô điểm cộng trừ có dấu và dòng trạng thái duyệt", () => {
    const cells = buildStripCells({ summary, adjustments, previous, from: "", to: "" });
    expect(cells[2].value).toBe("+12,5");
    expect(cells[2].subtext).toBe("9 đã duyệt, 3 chờ duyệt");
  });

  it("Tổng tờ khai là liên kết sang trang Tờ khai của kỳ; điểm cộng trừ và doanh nghiệp chuyển view", () => {
    const cells = buildStripCells({ summary, adjustments, previous, ...PERIOD });
    expect(cells[0].href).toBe("?tab=import&importTab=list&range=custom&from=2026-11-01&to=2026-11-30");
    expect(cells[2].view).toBe("adjustments");
    expect(cells[3].view).toBe("companies");
  });
});

describe("KeyNumbersStrip (design 6.1: ô liên kết, ô chuyển view, ô có tooltip)", () => {
  afterEach(cleanup);

  it("ô có href là thẻ a; ô có view là nút gọi onSwitchView", () => {
    const onSwitchView = vi.fn();
    render(
      <KeyNumbersStrip
        onSwitchView={onSwitchView}
        cells={[
          { key: "decls", label: "Tổng tờ khai", value: "369", subtext: "", tone: null, href: "?tab=import" },
          { key: "adjust", label: "Điểm cộng trừ", value: "+12,5", subtext: "", tone: null, view: "adjustments" },
        ]}
      />,
    );
    expect(screen.getByRole("link", { name: /Tổng tờ khai/ }).getAttribute("href")).toBe("?tab=import");
    fireEvent.click(screen.getByRole("button", { name: /Điểm cộng trừ/ }));
    expect(onSwitchView).toHaveBeenCalledWith("adjustments");
  });

  it("ô có subvalue hiện cạnh giá trị; tooltip có nội dung dễ đọc khi rê chuột", () => {
    render(
      <KeyNumbersStrip
        cells={[
          {
            key: "licensed", label: "Tờ khai có giấy phép", value: "8", subvalue: "2,2%", subtext: "10 giấy phép · 20 tờ có C/O", tone: null,
            tooltip: { title: "Tờ khai có giấy phép", lines: ["8 trên 369 tờ khai", "10 giấy phép, 6 mã khác nhau", "20 tờ có C/O, 129 dòng C/O"] },
          },
        ]}
      />,
    );
    expect(screen.getByText("2,2%")).toBeTruthy();
    expect(screen.getByText("10 giấy phép · 20 tờ có C/O")).toBeTruthy();
    const cell = screen.getByText("Tờ khai có giấy phép").closest("[data-strip-cell]");
    fireEvent.mouseEnter(cell);
    expect(screen.getByText("8 trên 369 tờ khai")).toBeTruthy();
    expect(screen.getByText("20 tờ có C/O, 129 dòng C/O")).toBeTruthy();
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
