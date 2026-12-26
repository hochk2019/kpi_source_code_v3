import React from "react";

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { toastMock } = vi.hoisted(() => ({ toastMock: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/shared/toast.js", () => ({ toast: toastMock }));

import { ReportingControlsPanel } from "@/components/reporting/ReportingPanels.tsx";
import {
  createScheduleDraft,
  toSchedulePayload,
} from "@/components/reporting/reportingScheduleDraft.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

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

  it("renders the reporting controls shell with rule and schedule info merged in one card", () => {
    render(
      <ReportingControlsPanel
        summaryDeclsText="12 tờ khai hợp lệ"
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
        activeRuleMessage=""
        nextScheduleRun={{ nextRun: "2024-08-31T01:00:00.000Z" }}
        reportRange={{ from: "2024-08-01", to: "2024-08-31" }}
        scheduleAggregateStatus={{
          available: true,
          range: { from: "2024-08-01", to: "2024-08-31" },
          generatedAt: "2024-08-30T01:00:00.000Z",
        }}
      />
    );

    expect(screen.getByRole("group", { name: /điều khiển báo cáo kpi/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /tùy chọn/i }));

    expect(screen.getAllByText("Rules tháng 8").length).toBeGreaterThan(0);
    // Thong tin bao cao gop vao o quy tac (cng-3eqm): tong to khai + khoang ngay dd/mm/yyyy tren mot dong
    expect(screen.getByText(/12 tờ khai hợp lệ • 01\/08\/2024 → 31\/08\/2024/i)).toBeTruthy();
    expect(screen.getByText(/lịch gửi tiếp theo:/i)).toBeTruthy();
    expect(screen.getByText(/dữ liệu cập nhật:/i)).toBeTruthy();

    // Cac dong thua/trung bi loai bo: mau bao cao xoa han, quy tac dang ap dung da co trong dropdown,
    // dong ky thuat noi bo va cau tautology khong con
    expect(screen.queryByText(/mẫu báo cáo/i)).toBeNull();
    expect(screen.queryByText(/quy tắc đang áp dụng:/i)).toBeNull();
    expect(screen.queryByText(/tổng hợp tháng mặc định/i)).toBeNull();
    expect(screen.queryByText(/đang xem đúng bộ quy tắc/i)).toBeNull();
  });

  it("chỉ hiện nhắc bộ quy tắc đang áp dụng khi đang xem lệch bộ thật", () => {
    const props = {
      summaryDeclsText: "12 tờ khai hợp lệ",
      reloading: false,
      onReloadData: () => {},
      quickRange: "this_month",
      onQuickRangeChange: () => {},
      from: "2024-08-01",
      to: "2024-08-31",
      onFromChange: () => {},
      onToChange: () => {},
      ruleOptions: [{ value: "rules-aug", label: "Rules tháng 8" }],
      selectedRuleId: "rules-aug",
      onRuleChange: () => {},
      selectedRuleVersionLabel: "v2",
      ruleComparisonLabel: "",
      nextScheduleRun: null,
      reportRange: { from: "2024-08-01", to: "2024-08-31" },
    };

    // Xem đúng bộ thật: không hiện dòng nhắc nào
    const { unmount } = render(<ReportingControlsPanel {...props} activeRuleMessage="" />);
    fireEvent.click(screen.getByRole("button", { name: /tùy chọn/i }));
    expect(screen.queryByText(/bộ đang áp dụng:/i)).toBeNull();
    unmount();

    // Xem lệch bộ thật: hiện nhắc tên bộ thật đang áp dụng
    render(<ReportingControlsPanel {...props} activeRuleMessage="Bộ đang áp dụng: Rules tháng 9" />);
    fireEvent.click(screen.getByRole("button", { name: /tùy chọn/i }));
    expect(screen.getByText(/bộ đang áp dụng: rules tháng 9/i)).toBeTruthy();
  });
});


describe("Popover Tùy chọn gộp 3 nút (cng-y4hj)", () => {
  const basePanelProps = {
    summaryDeclsText: "12 tờ khai hợp lệ",
    reloading: false,
    onReloadData: () => {},
    quickRange: "this_month",
    onQuickRangeChange: () => {},
    from: "2024-08-01",
    to: "2024-08-31",
    onFromChange: () => {},
    onToChange: () => {},
    ruleOptions: [{ value: "rules-aug", label: "Rules tháng 8" }],
    selectedRuleId: "rules-aug",
    onRuleChange: () => {},
    selectedRuleVersionLabel: "v2",
    ruleComparisonLabel: "",
    activeRuleMessage: "",
    nextScheduleRun: null,
    reportRange: { from: "2024-08-01", to: "2024-08-31" },
    scheduleAggregateStatus: null,
    getShareHref: () => "http://x/?tab=reports&range=this_month",
    ruleMode: "single",
    rulePeriodsInRange: 0,
    excludedLicenseCodes: ["01AB", "02CD"],
    scoringExplanation: "Điểm KPI bằng tổng tờ khai chia theo hệ số.",
  };

  it("nhãn Từ và Đến trỏ đúng từng ô nhập ngày, tách khỏi nút lịch", () => {
    render(<ReportingControlsPanel {...basePanelProps} />);
    for (const label of ["Từ", "Đến"]) {
      const field = screen.getByLabelText(label);
      expect(field.tagName).toBe("INPUT");
      expect(field.labels[0].querySelector("button")).toBeNull();
    }
  });

  it("mở popover Tùy chọn thấy đủ hành động sao chép, cách tính điểm và cấu hình", () => {
    render(<ReportingControlsPanel {...basePanelProps} />);
    fireEvent.click(screen.getByRole("button", { name: /tùy chọn/i }));

    expect(screen.getByRole("button", { name: /sao chép liên kết/i })).toBeTruthy();
    expect(screen.getByText(/mã giấy phép loại trừ: 01AB, 02CD/i)).toBeTruthy();
    expect(screen.getByText(/điểm kpi bằng tổng tờ khai chia theo hệ số/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /mở quy tắc kpi/i })).toBeTruthy();
    expect(screen.queryByText(/^bộ quy tắc:/i)).toBeNull();
    // cng-3eqm: tinh nang mau bao cao da xoa hoan toan khoi popover
    expect(screen.queryByText(/mẫu báo cáo/i)).toBeNull();
  });

  it("bấm Sao chép liên kết trong popover thì chép đúng địa chỉ và báo toast", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<ReportingControlsPanel {...basePanelProps} />);
    fireEvent.click(screen.getByRole("button", { name: /tùy chọn/i }));
    fireEvent.click(screen.getByRole("button", { name: /sao chép liên kết/i }));
    await waitFor(() => expect(toastMock.success).toHaveBeenCalled());
    expect(writeText).toHaveBeenCalledWith("http://x/?tab=reports&range=this_month");
  });

  it("chế độ timeline nhiều giai đoạn thì ghi rõ số giai đoạn áp dụng", () => {
    render(
      <ReportingControlsPanel
        {...basePanelProps}
        ruleMode="timeline"
        rulePeriodsInRange={2}
        excludedLicenseCodes={[]}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /tùy chọn/i }));
    expect(screen.getByText(/áp dụng 2 giai đoạn quy tắc/i)).toBeTruthy();
    expect(screen.getByText(/mã giấy phép loại trừ: không có/i)).toBeTruthy();
  });
});
