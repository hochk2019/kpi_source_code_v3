import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/reporting/useReportingSchedules.js", () => ({
  default: () => ({
    items: [],
    total: 0,
    aggregateStatus: { available: true },
  }),
}));

vi.mock("@/components/reporting/useReportScheduleActions.js", () => ({
  default: () => ({
    scheduleDraft: {},
    editingScheduleId: "",
    scheduleSaving: false,
    handleScheduleFieldChange: vi.fn(),
    handleToggleScheduleFormat: vi.fn(),
    handleToggleDeliveryChannel: vi.fn(),
    handleEditSchedule: vi.fn(),
    handleResetScheduleForm: vi.fn(),
    handleSaveSchedule: vi.fn(),
    handleDeleteSchedule: vi.fn(),
  }),
}));

import AdminScheduleView from "@/components/admin/schedule/AdminScheduleView.jsx";

afterEach(cleanup);

describe("AdminScheduleView", () => {
  it("hiện khu lịch gửi báo cáo trong Quản trị", () => {
    render(<AdminScheduleView />);
    expect(screen.getByRole("region", { name: "Lịch gửi báo cáo KPI" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tạo lịch gửi" })).toBeTruthy();
    expect(screen.getByText("Dữ liệu tháng mặc định đã sẵn sàng để gửi")).toBeTruthy();
  });
});
