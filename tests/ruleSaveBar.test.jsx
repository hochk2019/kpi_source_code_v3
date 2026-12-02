import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

import RuleSaveBar from "@/components/rules-editor/RuleSaveBar.jsx";

const THREE_CHANGES = [
  { path: "name", label: "Tên", before: "Rule v2", after: "Rule v3" },
  { path: "groups.group1.base", label: "Nhóm 1 · Điểm cơ bản", before: "1", after: "1,5" },
  { path: "applyFrom", label: "Áp dụng từ ngày", before: "Ngay", after: "01/11/2026" },
];

function renderBar(overrides = {}) {
  const props = {
    changes: [],
    isReadOnly: false,
    saving: false,
    canDeleteRule: true,
    onSave: vi.fn(),
    onReset: vi.fn(),
    onExportCurrentRule: vi.fn(),
    onImportCurrentRule: vi.fn(),
    onExportAllRules: vi.fn(),
    onImportAllRules: vi.fn(),
    onDeleteRule: vi.fn(),
    ...overrides,
  };
  render(<RuleSaveBar {...props} />);
  return props;
}

describe("RuleSaveBar", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("0 thay đổi: hiện Chưa có thay đổi, nút Lưu tắt", () => {
    renderBar();
    expect(screen.getByText("Chưa có thay đổi")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Hoàn tác" })).toBeDisabled();
  });

  it("3 thay đổi: hiện 3 thay đổi chưa lưu; Xem thay đổi liệt kê 3 nhãn với giá trị trước và sau", () => {
    renderBar({ changes: THREE_CHANGES });
    expect(screen.getByText("3 thay đổi chưa lưu")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Xem thay đổi" }));
    const dialog = screen.getByRole("dialog");
    for (const change of THREE_CHANGES) {
      const row = within(dialog).getByText(change.label).closest("tr");
      expect(row).toHaveTextContent(change.before);
      expect(row).toHaveTextContent(change.after);
    }
  });

  it("có thay đổi: Lưu gọi onSave, Hoàn tác gọi onReset", () => {
    const props = renderBar({ changes: THREE_CHANGES });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    fireEvent.click(screen.getByRole("button", { name: "Hoàn tác" }));
    expect(props.onSave).toHaveBeenCalledTimes(1);
    expect(props.onReset).toHaveBeenCalledTimes(1);
  });

  it("menu thêm: xuất, nhập và xóa gọi đúng hàm; giữ data-testid của hai ô nhập file", () => {
    const props = renderBar();
    vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    expect(screen.getByTestId("import-rule-json")).toBeInTheDocument();
    expect(screen.getByTestId("import-rules-collection")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Thao tác khác" }));
    fireEvent.click(screen.getByRole("button", { name: "Xuất bộ đang mở" }));
    fireEvent.click(screen.getByRole("button", { name: "Thao tác khác" }));
    fireEvent.click(screen.getByRole("button", { name: "Xuất quy tắc (sao lưu)" }));
    fireEvent.click(screen.getByRole("button", { name: "Thao tác khác" }));
    fireEvent.click(screen.getByRole("button", { name: "Xóa bộ quy tắc" }));
    expect(props.onExportCurrentRule).toHaveBeenCalledTimes(1);
    expect(props.onExportAllRules).toHaveBeenCalledTimes(1);
    expect(props.onDeleteRule).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByTestId("import-rule-json"), { target: { files: [] } });
    fireEvent.change(screen.getByTestId("import-rules-collection"), { target: { files: [] } });
    expect(props.onImportCurrentRule).toHaveBeenCalledTimes(1);
    expect(props.onImportAllRules).toHaveBeenCalledTimes(1);
  });

  it("chỉ đọc: Lưu, Hoàn tác và hai ô nhập file tắt; vẫn xuất được", () => {
    const props = renderBar({ isReadOnly: true, changes: THREE_CHANGES });
    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Hoàn tác" })).toBeDisabled();
    expect(screen.getByTestId("import-rule-json")).toBeDisabled();
    expect(screen.getByTestId("import-rules-collection")).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Thao tác khác" }));
    expect(screen.getByRole("button", { name: "Xóa bộ quy tắc" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Xuất bộ đang mở" }));
    expect(props.onExportCurrentRule).toHaveBeenCalledTimes(1);
  });

  it("đang lưu: nút Lưu tắt", () => {
    renderBar({ changes: THREE_CHANGES, saving: true });
    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled();
  });
});
