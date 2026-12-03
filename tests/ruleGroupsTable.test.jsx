import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import RuleGroupsTable from "@/components/rules-editor/RuleGroupsTable.jsx";

const GROUPS = {
  group1: {
    key: "group1",
    title: "Nhóm 1",
    description: "Luồng xanh",
    codes: ["A11", "A12", "A21", "A31", "A41"],
    base: 1,
    perItem: 0.1,
    tiers: [],
  },
  group2: {
    key: "group2",
    title: "Nhóm 2",
    description: "",
    codes: ["E21", "E31"],
    base: 1.5,
    perItem: 0,
    tiers: [{ from: 11, to: 20, add: 0.5 }],
  },
};

const TYPE_OPTIONS = [
  { value: "A11", count: 3 },
  { value: "A12", count: 2 },
  { value: "A21", count: 1 },
  { value: "A31", count: 1 },
  { value: "A41", count: 1 },
  { value: "E21", count: 4 },
  { value: "E31", count: 5 },
];

function renderTable(overrides = {}) {
  const props = {
    groups: GROUPS,
    typeOptions: TYPE_OPTIONS,
    isReadOnly: false,
    onGroupCodesChange: vi.fn(),
    onGroupNumberChange: vi.fn(),
    onAddGroup: vi.fn(),
    ...overrides,
  };
  render(<RuleGroupsTable {...props} />);
  return props;
}

describe("RuleGroupsTable", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("đổi ô điểm cơ bản gọi onGroupNumberChange(groupKey, 'base', giá trị)", () => {
    const props = renderTable();
    // Hai nhóm => hai ô Cơ bản; ô của Nhóm 1 có displayValue "1".
    const baseInputs = screen.getAllByRole("spinbutton").filter((el) => el.getAttribute("aria-label") === "Điểm cơ bản");
    expect(baseInputs).toHaveLength(2);

    fireEvent.change(baseInputs[0], { target: { value: "2.5" } });
    expect(props.onGroupNumberChange).toHaveBeenCalledWith("group1", "base", 2.5);
  });

  it("đổi ô điểm mỗi mục hàng gọi đúng khóa perItem", () => {
    const props = renderTable();
    const perItemInputs = screen.getAllByRole("spinbutton").filter((el) => el.getAttribute("aria-label") === "Điểm mỗi mục hàng");
    fireEvent.change(perItemInputs[1], { target: { value: "0.2" } });
    expect(props.onGroupNumberChange).toHaveBeenCalledWith("group2", "perItem", 0.2);
  });

  it("ô mã loại hình tóm tắt hai mã đầu và đếm số mã còn lại", () => {
    renderTable();
    expect(screen.getByText("A11, A12, +3 mã")).toBeInTheDocument();
    expect(screen.getByText("E21, E31")).toBeInTheDocument();
  });

  it("D7: không bày các thẻ mã dưới bảng; mã chỉ hiện khi mở bảng chọn", async () => {
    renderTable();
    expect(screen.queryByText("A21")).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /A11, A12, \+3 mã/i })[0]);
    expect(await screen.findByText("A21")).toBeInTheDocument();
  });

  it("mở bảng chọn mã từ ô mã loại hình và đổi mã gọi onGroupCodesChange", async () => {
    const props = renderTable();
    fireEvent.click(screen.getAllByRole("button", { name: /A11, A12, \+3 mã/i })[0]);
    // Các mã đang chọn hiện trong bảng chọn; bấm mục A12 đầu tiên (mục trong danh sách).
    const matches = await screen.findAllByText("A12");
    fireEvent.click(matches[0]);
    expect(props.onGroupCodesChange).toHaveBeenCalled();
    const lastCall = props.onGroupCodesChange.mock.calls.at(-1);
    expect(lastCall[0]).toBe("group1");
    expect(lastCall[1]).not.toContain("A12");
  });

  it("D8b: trỏ vào ô mã hiện tooltip đủ danh sách mã của nhóm", async () => {
    renderTable();
    act(() => screen.getByRole("button", { name: /A11, A12, \+3 mã/i }).focus());
    expect((await screen.findByRole("tooltip")).textContent).toBe("Nhóm 1: A11, A12, A21, A31, A41");
    act(() => screen.getByRole("button", { name: "E21, E31" }).focus());
    await waitFor(() => expect(screen.getByRole("tooltip").textContent).toBe("Nhóm 2: E21, E31"));
  });

  it("D8b: chỉ đọc (nút bị khóa) vẫn mở được tooltip danh sách mã", async () => {
    renderTable({ isReadOnly: true });
    const button = screen.getByRole("button", { name: /A11, A12, \+3 mã/i });
    expect(button).toBeDisabled();
    act(() => button.parentElement.focus());
    expect((await screen.findByRole("tooltip")).textContent).toBe("Nhóm 1: A11, A12, A21, A31, A41");
  });

  it("D8b: trong bảng chọn của Nhóm 1, mã của Nhóm 2 ghi 'Đang ở Nhóm 2'", async () => {
    renderTable();
    fireEvent.click(screen.getAllByRole("button", { name: /A11, A12, \+3 mã/i })[0]);
    const option = (await screen.findAllByRole("option")).find((node) => node.getAttribute("data-value")?.startsWith("E21"));
    expect(option?.textContent).toContain("Đang ở Nhóm 2");
    const own = (await screen.findAllByRole("option")).find((node) => node.getAttribute("data-value")?.startsWith("A11"));
    expect(own?.textContent).not.toContain("Đang ở");
  });

  it("D8c: tiêu đề cột điểm có giải thích công thức khi trỏ vào", async () => {
    renderTable();
    act(() => screen.getByRole("button", { name: "Giải thích: Cơ bản" }).focus());
    expect((await screen.findByRole("tooltip")).textContent).toBe("Cộng một lần cho mỗi tờ khai thuộc nhóm này.");
    act(() => screen.getByRole("button", { name: "Giải thích: Mỗi mục hàng" }).focus());
    await waitFor(() => expect(screen.getByRole("tooltip").textContent).toBe("Nhân với số mục hàng của tờ khai. Để 0 khi nhóm tính theo bậc."));
    act(() => screen.getByRole("button", { name: "Giải thích: Bậc" }).focus());
    await waitFor(() => expect(screen.getByRole("tooltip").textContent).toBe("Điểm cộng theo số mục hàng; chỉ áp dụng khi ô Mỗi mục hàng là 0."));
  });

  it("nhóm dùng bậc: ô Bậc hiện số bậc và mở TierEditor trong popover", () => {
    renderTable();
    fireEvent.click(screen.getByRole("button", { name: /sửa bậc/i }));
    expect(screen.getByText(/Các bậc cộng thêm/i)).toBeInTheDocument();
  });

  it("nhóm chưa có bậc: ô Bậc hiện nút Thêm bậc và mở được TierEditor", () => {
    renderTable();
    // Nhóm 1 chưa có bậc — người sửa vẫn thêm được bậc đầu tiên (D8d).
    const addButtons = screen.getAllByRole("button", { name: /thêm bậc: nhóm 1/i });
    expect(addButtons.length).toBeGreaterThan(0);
    fireEvent.click(addButtons[0]);
    expect(screen.getByText(/Các bậc cộng thêm/i)).toBeInTheDocument();
  });

  it("chỉ đọc và nhóm chưa có bậc: ô Bậc vẫn hiện gạch ngang", () => {
    renderTable({ isReadOnly: true });
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /thêm bậc/i })).toBeNull();
  });

  it("trong TierEditor có ô chọn kiểu tính bậc và đổi kiểu gọi onGroupNumberChange", () => {
    const props = renderTable();
    fireEvent.click(screen.getByRole("button", { name: /sửa bậc/i }));
    const modeSelect = screen.getByRole("combobox", { name: /kiểu tính bậc/i });
    expect(modeSelect).toBeInTheDocument();
    fireEvent.change(modeSelect, { target: { value: "cumulative" } });
    expect(props.onGroupNumberChange).toHaveBeenCalledWith("group2", "tierMode", "cumulative");
  });

  it("chỉ đọc: mọi ô nhập và nút sửa đều tắt", () => {
    renderTable({ isReadOnly: true });
    screen.getAllByRole("spinbutton").forEach((el) => {
      expect(el).toBeDisabled();
    });
    screen.getAllByRole("button", { name: /A11, A12, \+3 mã/i }).forEach((el) => {
      expect(el).toBeDisabled();
    });
    screen.getAllByRole("button", { name: /E21, E31/i }).forEach((el) => {
      expect(el).toBeDisabled();
    });
    screen.getAllByRole("button", { name: /sửa bậc/i }).forEach((el) => {
      expect(el).toBeDisabled();
    });
  });


  it("co nut 'Thêm nhóm' khi duoc sua, bam thi goi onAddGroup", () => {
    const props = renderTable();
    const btn = screen.getByRole("button", { name: "Thêm nhóm loại hình" });
    fireEvent.click(btn);
    expect(props.onAddGroup).toHaveBeenCalledTimes(1);
  });

  it("khong hien nut 'Thêm nhóm' khi chi doc", () => {
    renderTable({ isReadOnly: true });
    expect(screen.queryByRole("button", { name: "Thêm nhóm loại hình" })).toBeNull();
  });

  it("sua tieu de nhom goi onGroupNumberChange voi khoa title", () => {
    const props = renderTable();
    const titleInput = screen.getByDisplayValue("Nhóm 1");
    fireEvent.change(titleInput, { target: { value: "Nhóm đơn giản" } });
    expect(props.onGroupNumberChange).toHaveBeenCalledWith("group1", "title", "Nhóm đơn giản");
  });

  it("sua mo ta nhom goi onGroupNumberChange voi khoa description", () => {
    const props = renderTable();
    const descInput = screen.getByDisplayValue("Luồng xanh");
    fireEvent.change(descInput, { target: { value: "Mô tả mới" } });
    expect(props.onGroupNumberChange).toHaveBeenCalledWith("group1", "description", "Mô tả mới");
  });
});