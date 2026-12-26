import { describe, expect, it } from "vitest";

import {
  describeScheduleDataSource,
  resolveScheduleDeliveryState,
} from "../src/components/reporting/schedule/scheduleUtils.js";

describe("scheduleUtils — câu trạng thái dữ liệu tháng", () => {
  it("nói tiếng Việt khi dữ liệu tháng mặc định đã sẵn sàng", () => {
    expect(describeScheduleDataSource({ available: true })).toBe(
      "Dữ liệu tháng mặc định đã sẵn sàng để gửi",
    );
  });

  it("nói tiếng Việt khi dữ liệu tháng mặc định chưa sẵn sàng", () => {
    expect(describeScheduleDataSource({ available: false })).toBe(
      "Dữ liệu tháng mặc định chưa sẵn sàng để gửi",
    );
  });

  it("kèm kỳ theo kiểu ngày Việt Nam khi có khoảng", () => {
    expect(
      describeScheduleDataSource({
        available: true,
        range: { from: "2026-11-01", to: "2026-11-30" },
      }),
    ).toBe("Dữ liệu tháng mặc định 01/11/2026 → 30/11/2026");
  });

  it("không còn chữ Read model khi chờ nguồn dữ liệu", () => {
    const state = resolveScheduleDeliveryState(
      { active: true },
      { available: false },
      { enabled: true, smtpConfigured: true },
    );
    expect(state.detail).toBe(
      "Dữ liệu tháng mặc định chưa sẵn sàng nên chưa thể phát hành báo cáo tự động.",
    );
    expect(state.detail).not.toMatch(/Read model/i);
  });

  it("ghi rõ mới lưu lịch khi hệ thống chưa bật gửi tự động", () => {
    const state = resolveScheduleDeliveryState(
      { active: true },
      { available: true },
      { enabled: false, smtpConfigured: true },
    );
    expect(state.label).toBe("Mới lưu lịch, chưa tự gửi");
    expect(state.detail).toMatch(/chưa bật/i);
  });

  it("ghi rõ mới lưu lịch khi thiếu cấu hình email", () => {
    const state = resolveScheduleDeliveryState(
      { active: true },
      { available: true },
      { enabled: true, smtpConfigured: false },
    );
    expect(state.label).toBe("Mới lưu lịch, chưa tự gửi");
    expect(state.detail).toMatch(/cấu hình email/i);
  });
});
