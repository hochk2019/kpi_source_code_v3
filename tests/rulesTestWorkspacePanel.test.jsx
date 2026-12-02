import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

import RulesTestWorkspacePanel from "@/components/rules-editor/RulesTestWorkspacePanel.jsx";

const BREAKDOWN_EQUAL = {
  saved: { total: 2.1, licenses: 0.6, co: 0.5, baseAndItems: 1 },
  draft: { total: 2.1, licenses: 0.6, co: 0.5, baseAndItems: 1 },
};

function createWorkspace(overrides = {}) {
  return {
    declarationOptions: [
      { value: "TK001", hint: "Công ty A · A11", keywords: "TK001 Công ty A A11 0101234567" },
    ],
    handlePickDeclaration: vi.fn(),
    breakdownManual: BREAKDOWN_EQUAL,
    breakdownPicked: BREAKDOWN_EQUAL,
    manualAgency: "G&B",
    manualCoLines: 0,
    manualHasCO: true,
    manualItems: 10,
    manualLicenses: "ZB02,ZB03",
    manualType: "A11",
    pickedKey: "TK001",
    pickedRow: {
      so_tk: "TK001",
      loai_hinh: "A11",
      num_items: 3,
      mst: "0101234567",
      cong_ty: "Công ty A",
    },
    setManualAgency: vi.fn(),
    setManualCoLines: vi.fn(),
    setManualHasCO: vi.fn(),
    setManualItems: vi.fn(),
    setManualLicenses: vi.fn(),
    setManualType: vi.fn(),
    ...overrides,
  };
}

describe("RulesTestWorkspacePanel", () => {
  afterEach(() => {
    cleanup();
  });

  it("bang ket qua co 4 dong (Co ban va muc hang, Giay phep, C/O, Tong) va 2 cot Ban da luu / Ban dang sua", () => {
    render(<RulesTestWorkspacePanel workspace={createWorkspace()} agencyOptions={[]} />);

    const tables = screen.getAllByRole("table");
    expect(tables.length).toBeGreaterThan(0);
    const table = tables[0];
    expect(within(table).getByText("Bản đã lưu")).toBeInTheDocument();
    expect(within(table).getByText("Bản đang sửa")).toBeInTheDocument();
    expect(within(table).getByText("Cơ bản và mục hàng")).toBeInTheDocument();
    expect(within(table).getByText("Giấy phép")).toBeInTheDocument();
    expect(within(table).getByText("C/O")).toBeInTheDocument();
    expect(within(table).getByText("Tổng")).toBeInTheDocument();
  });

  it("draft bang saved: hai cot hien cung mot gia tri", () => {
    render(<RulesTestWorkspacePanel workspace={createWorkspace()} agencyOptions={[]} />);
    const table = screen.getAllByRole("table")[0];
    const totalRow = within(table).getByText("Tổng").closest("tr");
    const cells = within(totalRow).getAllByRole("cell");
    const values = cells.slice(1).map((cell) => cell.textContent);
    expect(values.length).toBe(2);
    expect(values[0]).toBe(values[1]);
  });

  it("draft khac saved: hai cot khac nhau", () => {
    const workspace = createWorkspace({
      breakdownPicked: {
        saved: { total: 2.1, licenses: 0.6, co: 0.5, baseAndItems: 1 },
        draft: { total: 3.1, licenses: 0.6, co: 0.5, baseAndItems: 2 },
      },
    });
    render(<RulesTestWorkspacePanel workspace={workspace} agencyOptions={[]} />);
    const table = screen.getAllByRole("table")[0];
    const totalRow = within(table).getByText("Tổng").closest("tr");
    const cells = within(totalRow).getAllByRole("cell");
    expect(cells[1].textContent).not.toBe(cells[2].textContent);
  });

  it("chon to khai bang combobox: goi handlePickDeclaration voi so tk", () => {
    const workspace = createWorkspace();
    render(<RulesTestWorkspacePanel workspace={workspace} agencyOptions={[]} />);
    fireEvent.click(screen.getByRole("button", { name: /TK001|Chọn tờ khai/i }));
    fireEvent.click(screen.getByRole("option", { name: /TK001/ }));
    expect(workspace.handlePickDeclaration).toHaveBeenCalledWith("TK001");
  });

  it("khong con datalist va khong con o select nhieu dong", () => {
    const { container } = render(
      <RulesTestWorkspacePanel workspace={createWorkspace()} agencyOptions={[]} />
    );
    expect(container.querySelector("datalist")).toBeNull();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("form nhap tay van hoat dong: doi loai hinh va giay phep", () => {
    const workspace = createWorkspace();
    render(<RulesTestWorkspacePanel workspace={workspace} agencyOptions={[]} />);
    fireEvent.change(screen.getByDisplayValue("A11"), { target: { value: "b11" } });
    expect(workspace.setManualType).toHaveBeenCalledWith("B11");
    fireEvent.change(screen.getByDisplayValue("ZB02,ZB03"), { target: { value: "ZB04" } });
    expect(workspace.setManualLicenses).toHaveBeenCalledWith("ZB04");
  });

  it("khach chi xem: form van dung duoc, khong co nut ghi nao", () => {
    render(<RulesTestWorkspacePanel workspace={createWorkspace()} agencyOptions={[]} />);
    expect(screen.queryByRole("button", { name: /Lưu|Ghi|Áp dụng/i })).toBeNull();
    // combobox chon to khai khong bi khoa
    expect(screen.getByRole("button", { name: /TK001|Chọn tờ khai/i })).not.toBeDisabled();
  });
});
