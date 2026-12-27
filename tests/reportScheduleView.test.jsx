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
    ...overrides,
  };
}

function renderScheduleView(overrides = {}) {
  return render(<ScheduleView {...createProps(overrides)} />);
}

describe("ScheduleView — view Lịch gửi báo cáo theo design 4.5", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/?tab=reports&view=schedule");
  });

  afterEach(cleanup);

  it("render trực tiếp bảng Lịch gửi, không còn sub-tab (admin-area-upgrade D6: Lịch sử xuất chuyển về Quản trị)", () => {
    renderScheduleView();

    // D6: sub-tab "Lịch sử xuất" đã chuyển về Quản trị — chỉ còn một khu vực
    // nên khung tab bị gỡ bỏ, không còn tablist nào trong vùng lịch gửi.
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByRole("tab", { name: "Lịch sử xuất" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Mẫu báo cáo" })).toBeNull();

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

  it("empty state: chưa có lịch vẫn chỉ ra hành động tiếp theo", () => {
    renderScheduleView({ schedules: [] });

    expect(screen.getByText(/Chưa có lịch gửi báo cáo/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tạo lịch gửi" })).toBeTruthy();
    expect(screen.queryByText(/tự động gửi KPI/i)).toBeNull();
  });

  it("hiện Mới lưu lịch, chưa tự gửi khi máy chủ chưa gửi được thư", () => {
    renderScheduleView({
      deliveryRuntime: { enabled: false, smtpConfigured: false },
      schedules: [{
        ...scheduleFixture,
        deliveryStatus: "idle",
        lastDeliveryAt: "",
      }],
    });

    const table = screen.getByRole("table", { name: "Bảng lịch gửi báo cáo" });
    const row = within(table).getByText("KPI tuần").closest("tr");
    expect(within(row).getByText("Mới lưu lịch, chưa tự gửi")).toBeTruthy();
  });

  it("mở xác nhận gửi thử từ danh sách và chỉ gửi sau khi xác nhận", async () => {
    const onTestSend = vi.fn().mockResolvedValue({ ok: true });
    renderScheduleView({
      deliveryRuntime: { enabled: false, smtpConfigured: true, senderAddress: "kpi@example.test" },
      deliveryRuns: [{
        id: "run-1",
        scheduleId: "schedule-weekly",
        periodKey: "test:2024-08-31T01:00:00.000Z",
        status: "sent",
        recipients: ["ceo@company.vn"],
        attachmentName: "bao-cao-kpi-2024-08.xlsx",
        createdAt: "2024-08-31T01:00:00.000Z",
        error: "",
      }],
      onTestSend,
    });

    const journal = screen.getByRole("table", { name: "Nhật ký gửi báo cáo" });
    expect(within(journal).getByRole("columnheader", { name: "Kỳ chạy lịch" })).toBeTruthy();
    expect(within(journal).getByText("Gửi thử")).toBeTruthy();
    expect(within(journal).getByText("bao-cao-kpi-2024-08.xlsx")).toBeTruthy();
    const table = screen.getByRole("table", { name: "Bảng lịch gửi báo cáo" });
    const row = within(table).getByText("KPI tuần").closest("tr");
    fireEvent.click(within(row).getByRole("button", { name: "Gửi thử lịch" }));
    expect(onTestSend).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Gửi thử lịch báo cáo" });
    expect(within(dialog).getByText("kpi@example.test")).toBeTruthy();
    expect(within(dialog).getByText("ceo@company.vn")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Gửi thử báo cáo" }));
    await within(dialog).findByText("Đã gửi báo cáo thử.");
    expect(onTestSend).toHaveBeenCalledWith(scheduleFixture, {
      senderAddress: "kpi@example.test",
      recipients: ["ceo@company.vn"],
    });
  });

  it("gửi thử trong hộp sửa lịch hiển thị người nhận đã lưu và báo lỗi tại chỗ", async () => {
    const onTestSend = vi.fn().mockResolvedValue({ ok: false, error: "Máy chủ thư báo lỗi." });
    renderScheduleView({
      editingScheduleId: scheduleFixture.id,
      scheduleDraft: createScheduleDraft({ ...scheduleFixture, recipients: ["ban-nhap@example.test"] }),
      deliveryRuntime: { enabled: false, smtpConfigured: true, senderAddress: "kpi@example.test" },
      onTestSend,
    });

    fireEvent.click(screen.getByRole("button", { name: "Sửa", exact: true }));
    const dialog = screen.getByRole("dialog", { name: "Chỉnh sửa lịch gửi" });
    const panel = within(dialog).getByRole("region", { name: "Gửi thử báo cáo" });
    expect(within(panel).getByText("ceo@company.vn")).toBeTruthy();
    expect(within(panel).queryByText("ban-nhap@example.test")).toBeNull();
    fireEvent.click(within(panel).getByRole("button", { name: "Gửi thử báo cáo" }));
    expect(await within(panel).findByRole("alert")).toHaveTextContent("Máy chủ thư báo lỗi.");
  });

  it("khoá gửi thử khi lịch đã lưu chưa cấu hình kênh email", () => {
    const onTestSend = vi.fn();
    renderScheduleView({
      schedules: [{ ...scheduleFixture, deliveryChannels: ["report_center"] }],
      deliveryRuntime: { smtpConfigured: true, senderAddress: "kpi@example.test" },
      onTestSend,
    });
    fireEvent.click(screen.getByRole("button", { name: "Gửi thử lịch" }));
    const dialog = screen.getByRole("dialog", { name: "Gửi thử lịch báo cáo" });
    expect(within(dialog).getByRole("button", { name: "Gửi thử báo cáo" })).toBeDisabled();
    expect(onTestSend).not.toHaveBeenCalled();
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
      expect(within(dialog).getByText(/Dữ liệu tháng mặc định 01\/03\/2026 → 31\/03\/2026/)).toBeTruthy();
      expect(within(dialog).getByText(/09:45 31\/03\/2026/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});
