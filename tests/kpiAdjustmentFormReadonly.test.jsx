import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import KpiAdjustmentFormPanel from "@/components/kpi-adjustments/panels/KpiAdjustmentFormPanel.jsx";

afterEach(cleanup);

function renderPanel(canSubmit) {
  return render(
    <KpiAdjustmentFormPanel
      canApprove={false}
      canSubmit={canSubmit}
      isEditing={false}
      form={{ category: "x" }}
      setForm={() => {}}
      formCategoryConfig={{}}
      categoryOptions={[]}
      modeOptions={[]}
      activeCategorySettings={{}}
      formatDecimal={(v) => String(v)}
      formatDateTime={(v) => String(v)}
      historyEntries={[]}
      onAutoApproveToggle={() => {}}
      onRefreshDeclarations={() => {}}
      onOpenGuidance={() => {}}
      onOpenSettings={() => {}}
    />
  );
}

describe("KpiAdjustmentFormPanel chế độ chỉ-đọc (khách)", () => {
  it("ẩn nút mở form thêm điểm khi không có quyền ghi (canSubmit=false)", () => {
    renderPanel(false);
    expect(screen.queryByText("Mở form thêm điểm")).toBeNull();
  });

  it("hiện nút mở form thêm điểm khi có quyền ghi (canSubmit=true)", () => {
    renderPanel(true);
    expect(screen.getByText("Mở form thêm điểm")).toBeTruthy();
  });
});
