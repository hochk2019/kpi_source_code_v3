import React from "react";

import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { ReportingControlsPanel } from "@/components/reporting/ReportingPanels.tsx";
import {
  createScheduleDraft,
  toSchedulePayload,
} from "@/components/reporting/reportingScheduleDraft.js";

if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

describe("ReportingPanels", () => {
  it("normalizes schedule draft state and save payload", () => {
    const draft = createScheduleDraft({
      id: "weekly-kpi",
      name: "KPI tuần",
      recipients: ["ceo@company.vn", "ops@company.vn"],
      formats: [],
      active: true,
    });

    expect(draft.recipientsInput).toBe("ceo@company.vn, ops@company.vn");
    expect(draft.formats).toEqual(["excel"]);
    expect(draft.deliveryChannels).toEqual(["email"]);

    expect(
      toSchedulePayload({
        ...draft,
        frequency: "monthly",
        dayOfMonth: 15,
        recipientsInput: "ceo@company.vn",
        deliveryChannels: ["report_center", "download_bundle"],
      })
    ).toMatchObject({
      id: "weekly-kpi",
      frequency: "monthly",
      dayOfWeek: null,
      dayOfMonth: 15,
      recipients: "ceo@company.vn",
      formats: ["excel"],
      deliveryChannels: ["report_center", "download_bundle"],
      active: true,
    });
  });

  it("renders the reporting controls shell with rule and aggregate status", () => {
    render(
      <ReportingControlsPanel
        summaryDeclsText="12 tờ khai hợp lệ"
        selectedRuleName="Rules tháng 8"
        reloading={false}
        onReloadData={() => {}}
        quickRange="this_month"
        onQuickRangeChange={() => {}}
        from="2024-08-01"
        to="2024-08-31"
        onFromChange={() => {}}
        onToChange={() => {}}
        ruleOptions={[{ value: "rules-aug", label: "Rules tháng 8" }]}
        selectedRuleId="rules-aug"
        onRuleChange={() => {}}
        selectedRuleVersionLabel="v2"
        ruleComparisonLabel=""
        activeRuleMessage="Đang xem đúng bộ quy tắc đang áp dụng."
        nextScheduleRun={{ nextRun: "2024-08-31T01:00:00.000Z" }}
        reportRange={{ from: "2024-08-01", to: "2024-08-31" }}
        ruleApply="Áp dụng từ 2024-08-01"
        scheduleAggregateStatus={{
          available: true,
          range: { from: "2024-08-01", to: "2024-08-31" },
          generatedAt: "2024-08-30T01:00:00.000Z",
        }}
        templates={[{ id: "template-1", name: "Ban điều hành", updatedAt: "2024-08-30T01:00:00.000Z" }]}
        selectedTemplateId="template-1"
        appliedTemplate={{ id: "template-1", name: "Ban điều hành" }}
        appliedTemplateUpdatedAt="30/08/2024 08:00:00"
        templateBusy={false}
        templateSaving={false}
        onSelectTemplate={() => {}}
        onApplySelectedTemplate={() => {}}
        onSaveTemplateAsNew={() => {}}
        onOverwriteSelectedTemplate={() => {}}
        onDeleteSelectedTemplate={() => {}}
        onRefreshTemplates={() => {}}
      />
    );

    expect(screen.getByRole("group", { name: /điều khiển báo cáo kpi/i })).toBeTruthy();

    // Cac tuy chon nang nam trong popover "Tuy chon" (spec ui-refresh-2026 task 2.2)
    fireEvent.click(screen.getByRole("button", { name: /tuỳ chọn/i }));

    expect(screen.getAllByText("Rules tháng 8").length).toBeGreaterThan(0);
    expect(screen.getByText(/lịch gửi tiếp theo:/i)).toBeTruthy();
    expect(screen.getByText(/tổng hợp tháng mặc định: 2024-08-01 → 2024-08-31/i)).toBeTruthy();
    expect(screen.getByText(/mẫu báo cáo/i)).toBeTruthy();
    expect(screen.getByText(/^đang áp dụng:/i)).toBeTruthy();
    expect(screen.getByText(/quy tắc đang áp dụng:/i)).toBeTruthy();
  });
});
