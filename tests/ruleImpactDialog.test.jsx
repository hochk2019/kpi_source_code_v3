import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

import RuleImpactDialog from "@/components/rules-editor/RuleImpactDialog.jsx";

const IMPACT = {
  totalBefore: 8,
  totalAfter: 12.5,
  byStaff: [
    { name: "Bình", team: "T1", count: 1, before: 5, after: 8.5, diff: 3.5 },
    { name: "An", team: "T1", count: 2, before: 3, after: 4, diff: 1 },
  ],
  byTeam: [{ team: "T1", count: 3, before: 8, after: 12.5, diff: 4.5 }],
};

const SUMMARY = {
  changed: 4,
  stamped: 6,
  alreadyCurrent: 20,
  skippedReviewed: 2,
  skippedManual: 3,
  skippedBeforeApplyFrom: 7,
  failed: null,
};

function renderDialog(overrides = {}) {
  const props = {
    open: true,
    saving: false,
    impact: IMPACT,
    preview: { status: "ready", data: { summary: SUMMARY, sample: [], willChange: 4 }, error: "" },
    applyFrom: "2026-11-01",
    effectiveFrom: "2026-12-20",
    onEffectiveFromChange: vi.fn(),
    onClose: vi.fn(),
    onConfirm: vi.fn(),
    ...overrides,
  };
  render(<RuleImpactDialog {...props} />);
  return props;
}

describe("RuleImpactDialog", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("hai bảng Theo nhân viên và Theo tổ, số dùng dấu phẩy thập phân", () => {
    renderDialog();
    const staffTable = screen.getByRole("table", { name: "Theo nhân viên" });
    const rows = within(staffTable).getAllByRole("row");
    expect(rows[1]).toHaveTextContent("Bình");
    expect(rows[1]).toHaveTextContent("8,5");
    expect(rows[1]).toHaveTextContent("+3,5");
    expect(rows[2]).toHaveTextContent("An");
    const teamTable = screen.getByRole("table", { name: "Theo tổ" });
    expect(within(teamTable).getAllByRole("row")[1]).toHaveTextContent("+4,5");
  });

  it("phần xem trước đối chiếu của máy chủ: số tờ sẽ đối chiếu và số tờ giữ nguyên", () => {
    renderDialog();
    expect(
      screen.getByText(
        "Sẽ đối chiếu lại 30 tờ khai từ 01/11/2026 (4 tờ đổi số giấy phép). Giữ nguyên: 2 đã rà soát, 3 đã sửa tay, 7 trước ngày áp dụng."
      )
    ).toBeInTheDocument();
  });

  it("xem trước lỗi: câu Chưa xem trước được phần đối chiếu và vẫn lưu được", () => {
    const props = renderDialog({ preview: { status: "error", data: null, error: "Máy chủ đang bận." } });
    expect(screen.getByText("Chưa xem trước được phần đối chiếu: Máy chủ đang bận.")).toBeInTheDocument();
    const confirm = screen.getByRole("button", { name: "Lưu và áp dụng" });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
  });

  it("Quay lại gọi onClose; Lưu và áp dụng gọi onConfirm một lần", () => {
    const props = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu và áp dụng" }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
  });

  it("đang lưu: nút Lưu và áp dụng tắt", () => {
    renderDialog({ saving: true });
    expect(screen.getByRole("button", { name: "Lưu và áp dụng" })).toBeDisabled();
  });
});
