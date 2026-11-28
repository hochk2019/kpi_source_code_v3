import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ScheduleView } from "@/components/reporting/schedule/ScheduleView.jsx";
import { createScheduleDraft } from "@/components/reporting/reportingScheduleDraft.js";

const scheduleFixture = {
  id: "schedule-weekly",
  name: "KPI tuần",
  frequency: "weekly",
  dayOfWeek: 1,
  time: "08:00",
  active: true,
  nextRun: "2024-08-31T01:00:00.000Z",
  formats: ["excel", "pdf"],
  formatsSummary: "EXCEL, PDF",
  recipients: ["ceo@company.vn"],
  recipientsSummary: "ceo@company.vn",
  deliveryChannels: ["email", "report_center"],
  deliveryStatus: "success",
  lastDeliveryAt: "2024-08-30T01:00:00.000Z",
  lastDeliveryError: "",
};

const templateFixture = {
  id: "template-1",
  name: "Mẫu tuần",
  updatedAt: "2024-08-15T10:00:00.000Z",
  createdAt: "2024-08-01T10:00:00.000Z",
  filters: { quickRange: "this_week" },
};

function createProps(overrides = {}) {
  return {
    nextScheduleRun: { nextRun: "2024-08-31T01:00:00.000Z" },
    scheduleAggregateStatus: {
      available: true,
      range: { from: "2024-08-01", to: "2024-08-31" },
    },
    scheduleDraft: createScheduleDraft({
      name: "KPI tuần",
      recipients: ["ceo@company.vn"],
      formats: ["excel", "pdf"],
      deliveryChannels: ["email", "report_center"],
    }),
    editingScheduleId: "",
    scheduleSaving: false,
    onSubmitSchedule: vi.fn().mockResolvedValue(true),
    onScheduleFieldChange: vi.fn(),
    onToggleScheduleFormat: vi.fn(),
    onToggleDeliveryChannel: vi.fn(),
    onResetScheduleForm: vi.fn(),
    onEditSchedule: vi.fn(),
    onDeleteSchedule: vi.fn(),
    schedules: [scheduleFixture],
    templates: [templateFixture],
    appliedTemplate: templateFixture,
    templateBusy: false,
    templateSaving: false,
    onApplyTemplate: vi.fn(),
    onOverwriteTemplate: vi.fn(),
    onRenameTemplate: vi.fn(),
    onDeleteTemplate: vi.fn(),
    onSaveTemplateAsNew: vi.fn(),
    onRefreshTemplates: vi.fn(),
    exportAuditContent: <div data-testid="export-audit-report-stub" />,
    ...overrides,
  };
}

function renderScheduleView(overrides = {}) {
  return render(<ScheduleView {...createProps(overrides)} />);
}

function activateTab(name) {
  fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
}

describe("ScheduleView — view Lịch gửi báo cáo theo design 4.5", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/?tab=reports&view=schedule");
  });

  afterEach(cleanup);

  it("render 3 sub-tabs và mặc định mở bảng Lịch gửi đúng cột", () => {
    renderScheduleView();

    expect(screen.getByRole("tab", { name: "Lịch gửi" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Mẫu báo cáo" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Lịch sử xuất" })).toBeTruthy();

    const table = screen.getByRole("table", { name: "Bảng lịch gửi báo cáo" });
    for (const column of ["Tên", "Tần suất", "Người nhận", "Lần gửi kế tiếp", "Trạng thái", "Thao tác"]) {
      expect(within(table).getByRole("columnheader", { name: column })).toBeTruthy();
    }

    const row = within(table).getByText("KPI tuần").closest("tr");
    expect(within(row).getByText(/mỗi thứ hai lúc 08:00/i)).toBeTruthy();
    expect(within(row).getByText("ceo@company.vn")).toBeTruthy();
    expect(within(row).getByText("Đang bật")).toBeTruthy();
    expect(within(row).getByText("Đã giao thành công")).toBeTruthy();
    expect(within(row).getByText(/EXCEL, PDF/)).toBeTruthy();
    expect(within(row).getByText(/Trung tâm báo cáo/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Thu gọn|Mở rộng/ })).toBeNull();
  });

  it("chuyển sub-tab sang Mẫu báo cáo và Lịch sử xuất", () => {
    renderScheduleView();
    const region = screen.getByRole("region", { name: "Lịch gửi báo cáo KPI" });
    expect(region.className).toContain("print:hidden");

    activateTab("Mẫu báo cáo");
    expect(screen.getByRole("tab", { name: "Mẫu báo cáo" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("table", { name: "Bảng mẫu báo cáo" })).toBeTruthy();
    expect(screen.queryByRole("table", { name: "Bảng lịch gửi báo cáo" })).toBeNull();

    activateTab("Lịch sử xuất");
    expect(screen.getByRole("tab", { name: "Lịch sử xuất" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("export-audit-report-stub")).toBeTruthy();
    expect(screen.queryByRole("table", { name: "Bảng mẫu báo cáo" })).toBeNull();
    expect(region.className).not.toContain("print:hidden");
  });

  it("Tạo lịch gửi reset draft và mở dialog chứa đủ các field form hiện có", () => {
    const onResetScheduleForm = vi.fn();
    renderScheduleView({ onResetScheduleForm });

    fireEvent.click(screen.getByRole("button", { name: "Tạo lịch gửi" }));

    expect(onResetScheduleForm).toHaveBeenCalledTimes(1);
    const dialog = screen.getByRole("dialog", { name: "Tạo lịch gửi" });
    expect(within(dialog).getByLabelText("Tên lịch gửi")).toBeTruthy();
    expect(within(dialog).getByLabelText("Email nhận (khi bật kênh email)")).toBeTruthy();
    expect(within(dialog).getByLabelText("Chu kỳ gửi")).toBeTruthy();
    expect(within(dialog).getByLabelText("Thời gian gửi")).toBeTruthy();
    expect(within(dialog).getByRole("checkbox", { name: "Excel" })).toBeTruthy();
    expect(within(dialog).getByRole("checkbox", { name: "PDF" })).toBeTruthy();
    expect(within(dialog).getByRole("checkbox", { name: "Kích hoạt lịch gửi này" })).toBeTruthy();
    expect(within(dialog).getByRole("checkbox", { name: "Email" })).toBeTruthy();
    expect(within(dialog).getByRole("checkbox", { name: "Trung tâm báo cáo" })).toBeTruthy();
    expect(within(dialog).getByRole("checkbox", { name: "Gói tải xuống" })).toBeTruthy();
    expect(within(dialog).getByText("Xem trước lần gửi kế tiếp")).toBeTruthy();
  });

  it("Sửa từng dòng gọi handler edit và mở dialog với draft hiện tại", () => {
    const onEditSchedule = vi.fn();
    renderScheduleView({ editingScheduleId: scheduleFixture.id, onEditSchedule });

    const table = screen.getByRole("table", { name: "Bảng lịch gửi báo cáo" });
    const row = within(table).getByText("KPI tuần").closest("tr");
    fireEvent.click(within(row).getByRole("button", { name: "Sửa" }));

    expect(onEditSchedule).toHaveBeenCalledWith(scheduleFixture);
    const dialog = screen.getByRole("dialog", { name: "Chỉnh sửa lịch gửi" });
    expect(within(dialog).getByLabelText("Tên lịch gửi")).toHaveValue("KPI tuần");
    expect(within(dialog).getByRole("button", { name: "Cập nhật lịch gửi" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Huỷ chỉnh sửa" })).toBeTruthy();
  });

  it("submit dialog gọi onSubmitSchedule và chỉ đóng khi handler báo thành công", async () => {
    const onSubmitSchedule = vi.fn().mockResolvedValue(true);
    renderScheduleView({ onSubmitSchedule });

    fireEvent.click(screen.getByRole("button", { name: "Tạo lịch gửi" }));
    const dialog = screen.getByRole("dialog", { name: "Tạo lịch gửi" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Thêm lịch gửi" }));

    await waitFor(() => expect(onSubmitSchedule).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Tạo lịch gửi" })).toBeNull());
  });

  it("submit thất bại hoặc chưa hợp lệ thì dialog vẫn mở để người dùng sửa", async () => {
    const onSubmitSchedule = vi.fn().mockResolvedValue(false);
    renderScheduleView({ onSubmitSchedule });

    fireEvent.click(screen.getByRole("button", { name: "Tạo lịch gửi" }));
    const dialog = screen.getByRole("dialog", { name: "Tạo lịch gửi" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Thêm lịch gửi" }));

    await waitFor(() => expect(onSubmitSchedule).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("dialog", { name: "Tạo lịch gửi" })).toBeTruthy();
  });

  it("trạng thái đang lưu hiển thị Đang lưu… và khoá nút submit", () => {
    renderScheduleView({ scheduleSaving: true });

    fireEvent.click(screen.getByRole("button", { name: "Tạo lịch gửi" }));
    const dialog = screen.getByRole("dialog", { name: "Tạo lịch gửi" });
    expect(within(dialog).getByRole("button", { name: "Đang lưu…" })).toBeDisabled();
  });

  it("Xoá từng dòng gọi đúng handler xoá; xác nhận destructive nằm ở handler hiện có", () => {
    const onDeleteSchedule = vi.fn();
    renderScheduleView({ onDeleteSchedule });

    const table = screen.getByRole("table", { name: "Bảng lịch gửi báo cáo" });
    const row = within(table).getByText("KPI tuần").closest("tr");
    fireEvent.click(within(row).getByRole("button", { name: "Xoá" }));

    expect(onDeleteSchedule).toHaveBeenCalledWith(scheduleFixture);
  });

  it("sub-tab Mẫu báo cáo render bảng mẫu và wire đủ actions Dùng/Ghi đè/Đổi tên/Xoá/Lưu mẫu mới/Làm mới", () => {
    const handlers = {
      onApplyTemplate: vi.fn(),
      onOverwriteTemplate: vi.fn(),
      onRenameTemplate: vi.fn(),
      onDeleteTemplate: vi.fn(),
      onSaveTemplateAsNew: vi.fn(),
      onRefreshTemplates: vi.fn(),
    };
    renderScheduleView(handlers);

    activateTab("Mẫu báo cáo");
    const table = screen.getByRole("table", { name: "Bảng mẫu báo cáo" });
    const row = within(table).getByText("Mẫu tuần").closest("tr");

    expect(within(row).getByText("Đang dùng")).toBeTruthy();
    expect(within(row).getByText(/15\/08\/2024/)).toBeTruthy();
    expect(within(row).getByText(/Tuần này/)).toBeTruthy();
    expect(within(row).queryByText(/this_week/)).toBeNull();

    fireEvent.click(within(row).getByRole("button", { name: "Dùng" }));
    expect(handlers.onApplyTemplate).toHaveBeenCalledWith(templateFixture);

    fireEvent.click(within(row).getByRole("button", { name: "Ghi đè" }));
    expect(handlers.onOverwriteTemplate).toHaveBeenCalledWith(templateFixture);

    fireEvent.click(within(row).getByRole("button", { name: "Đổi tên" }));
    expect(handlers.onRenameTemplate).toHaveBeenCalledWith(templateFixture);

    fireEvent.click(within(row).getByRole("button", { name: "Xoá" }));
    expect(handlers.onDeleteTemplate).toHaveBeenCalledWith(templateFixture);

    fireEvent.click(screen.getByRole("button", { name: "Lưu mẫu mới" }));
    expect(handlers.onSaveTemplateAsNew).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Làm mới" }));
    expect(handlers.onRefreshTemplates).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Lưu cục bộ theo trình duyệt hiện tại.")).toBeTruthy();
    expect(screen.getByText(/Đang áp dụng:/)).toBeTruthy();
  });

  it("empty states: chưa có lịch và chưa có mẫu vẫn chỉ ra hành động tiếp theo", () => {
    renderScheduleView({ schedules: [], templates: [] });

    expect(screen.getByText(/Chưa có lịch gửi báo cáo/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tạo lịch gửi" })).toBeTruthy();

    activateTab("Mẫu báo cáo");
    expect(screen.getByText(/Chưa có mẫu báo cáo nào/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lưu mẫu mới" })).toBeTruthy();
  });

  it("preview trong dialog giữ output estimate/describe của form cũ", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-28T12:00:00.000Z"));

    try {
      renderScheduleView({
        nextScheduleRun: null,
        scheduleAggregateStatus: {
          available: true,
          range: { from: "2026-03-01", to: "2026-03-31" },
        },
        scheduleDraft: createScheduleDraft({
          name: "Lịch điều hành tháng",
          recipients: ["ceo@company.vn", "ops@company.vn", "audit@company.vn"],
          formats: ["excel", "pdf"],
          deliveryChannels: ["report_center", "download_bundle"],
          frequency: "monthly",
          dayOfMonth: 31,
          time: "09:45",
          active: false,
        }),
      });

      fireEvent.click(screen.getByRole("button", { name: "Tạo lịch gửi" }));
      const dialog = screen.getByRole("dialog", { name: "Tạo lịch gửi" });

      expect(within(dialog).getByText(/ngày 31 hàng tháng lúc 09:45/i)).toBeTruthy();
      expect(within(dialog).getByText(/Lịch đang tạm tắt/i)).toBeTruthy();
      expect(within(dialog).getByText("Excel + PDF")).toBeTruthy();
      expect(within(dialog).getByText(/Không dùng email/i)).toBeTruthy();
      expect(within(dialog).getByText(/read model tháng mặc định 01\/03\/2026 → 31\/03\/2026/i)).toBeTruthy();
      expect(within(dialog).getByText(/09:45 31\/03\/2026/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});
