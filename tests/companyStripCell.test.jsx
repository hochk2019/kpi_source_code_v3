import React from "react";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { KeyNumbersStrip } from "@/components/reporting/overview/KeyNumbersStrip.jsx";
import { buildStripCells } from "@/components/reporting/overview/overviewMath.js";
import { NewCompaniesPopover } from "@/components/reporting/overview/NewCompaniesPopover.jsx";

afterEach(cleanup);

describe("KeyNumbersStrip — ô Doanh nghiệp tương tác (task 2.5)", () => {
  const baseCells = [
    { key: "companies", label: "Doanh nghiệp", value: "64", subtext: "2 mới trong kỳ", tone: null },
  ];

  it("cell có popover render thành button với aria-haspopup và aria-expanded", () => {
    render(<KeyNumbersStrip cells={[{ ...baseCells[0], popover: <div>Nội dung popover</div> }]} />);
    const button = screen.getByRole("button", { name: /doanh nghiệp/i });
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("click button mở popover hiển thị nội dung truyền vào", () => {
    render(<KeyNumbersStrip cells={[{ ...baseCells[0], popover: <div>Nội dung popover</div> }]} />);
    const button = screen.getByRole("button", { name: /doanh nghiệp/i });
    expect(screen.queryByText("Nội dung popover")).toBeNull();
    fireEvent.click(button);
    expect(screen.getByText("Nội dung popover")).toBeTruthy();
    expect(button.getAttribute("aria-expanded")).toBe("true");
  });

  it("click lần nữa đóng popover, Escape cũng đóng", () => {
    render(<KeyNumbersStrip cells={[{ ...baseCells[0], popover: <div>Nội dung popover</div> }]} />);
    const button = screen.getByRole("button", { name: /doanh nghiệp/i });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(screen.queryByText("Nội dung popover")).toBeNull();

    fireEvent.click(button);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("Nội dung popover")).toBeNull();
  });

  it("cell không có popover vẫn render tĩnh, không phải button", () => {
    render(<KeyNumbersStrip cells={baseCells} />);
    expect(screen.queryByRole("button", { name: /doanh nghiệp/i })).toBeNull();
    expect(screen.getByText("Doanh nghiệp")).toBeTruthy();
  });
});

describe("buildStripCells — subtext doanh nghiệp mới (task 2.5)", () => {
  const summary = { decls: 10, import: 6, export: 4, kpi: 50, companyCount: 7, co: 3 };
  const adjustments = { totalPoints: 0, approvedCount: 0, pendingCount: 0 };

  it("có newCompanyCount thì subtext ô Doanh nghiệp là 'n mới trong kỳ'", () => {
    const cells = buildStripCells({ summary, adjustments, comparison: null, newCompanyCount: 2 });
    expect(cells[3].subtext).toBe("2 mới trong kỳ");
  });

  it("newCompanyCount 0 vẫn hiển thị '0 mới trong kỳ'", () => {
    const cells = buildStripCells({ summary, adjustments, comparison: null, newCompanyCount: 0 });
    expect(cells[3].subtext).toBe("0 mới trong kỳ");
  });

  it("không truyền newCompanyCount thì subtext rỗng", () => {
    const cells = buildStripCells({ summary, adjustments, comparison: null });
    expect(cells[3].subtext).toBe("");
  });
});

describe("NewCompaniesPopover (task 2.5)", () => {
  const items = [
    { mst: "0101234567", name: "Công ty Bình Minh", firstDate: "2026-11-07", decls: 3 },
    { mst: "0301111222", name: "Công ty Cửu Long", firstDate: "2026-11-20", decls: 1 },
  ];

  it("liệt kê doanh nghiệp mới: tên, MST, ngày đầu dd/mm/yyyy, số tờ khai", () => {
    render(<NewCompaniesPopover items={items} />);
    expect(screen.getByText("Công ty Bình Minh")).toBeTruthy();
    expect(screen.getByText(/0101234567/)).toBeTruthy();
    expect(screen.getByText("07/11/2026")).toBeTruthy();
    expect(screen.getByText("20/11/2026")).toBeTruthy();
    expect(screen.getByText(/3 tờ khai/)).toBeTruthy();
    expect(screen.getByText(/1 tờ khai/)).toBeTruthy();
  });

  it("có tiêu đề nhóm doanh nghiệp mới trong kỳ", () => {
    render(<NewCompaniesPopover items={items} />);
    expect(screen.getByText(/doanh nghiệp mới trong kỳ/i)).toBeTruthy();
  });

  it("không có doanh nghiệp mới thì hiển thị empty state", () => {
    render(<NewCompaniesPopover items={[]} />);
    expect(screen.getByText(/không có doanh nghiệp mới/i)).toBeTruthy();
  });
});
