import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ReportFreshLine } from "@/components/reporting/ReportFreshLine.jsx";
import { ScoringInfo } from "@/components/reporting/ScoringInfo.jsx";

afterEach(cleanup);

const SYNCED = new Date(2026, 11, 8, 14, 32).toISOString();

describe("ReportFreshLine (design mục 11)", () => {
  it("luôn nêu kỳ đang xem", () => {
    render(<ReportFreshLine from="2026-11-01" to="2026-11-30" />);
    expect(screen.getByText(/Kỳ đang xem: 01\/11\/2026 đến 30\/11\/2026\./)).toBeTruthy();
  });

  it("người đăng nhập thấy giờ cập nhật ECUS và số tờ khai về muộn có liên kết", () => {
    render(
      <ReportFreshLine
        from="2026-11-01"
        to="2026-11-30"
        loggedIn
        syncedAt={SYNCED}
        lateCount={4}
        lateHref="?tab=import&flags=late"
      />,
    );
    expect(screen.getByText(/Dữ liệu ECUS cập nhật lúc 14:32 08\/12\/2026\./)).toBeTruthy();
    const link = screen.getByRole("link", { name: "4 tờ khai về muộn" });
    expect(link.getAttribute("href")).toBe("?tab=import&flags=late");
    expect(screen.getByText(/sau khi tháng đã chốt/)).toBeTruthy();
  });

  it("khách không thấy câu ECUS nhưng vẫn thấy câu về muộn", () => {
    render(<ReportFreshLine from="2026-11-01" to="2026-11-30" syncedAt={SYNCED} lateCount={2} lateHref="?x" />);
    expect(screen.queryByText(/Dữ liệu ECUS cập nhật/)).toBeNull();
    expect(screen.getByRole("link", { name: "2 tờ khai về muộn" })).toBeTruthy();
  });

  it("không có kỳ, không có giờ, không có tờ muộn thì không hiện gì", () => {
    const { container } = render(<ReportFreshLine from="" to="" loggedIn />);
    expect(container.innerHTML).toBe("");
  });

  it("không có tờ khai về muộn thì bỏ câu thứ ba", () => {
    render(<ReportFreshLine from="2026-11-01" to="2026-11-30" loggedIn syncedAt={SYNCED} lateCount={0} />);
    expect(screen.queryByText(/về muộn/)).toBeNull();
  });
});

describe("ScoringInfo (design mục 11)", () => {
  const baseProps = {
    ruleName: "KPI 2026",
    ruleVersion: "v3",
    ruleMode: "single",
    rulePeriodsInRange: 0,
    excludedCodes: ["BB12", "CC03"],
    explanation: "Điểm KPI được tính tự động.",
  };

  it("mở ra thấy bộ quy tắc, mã loại trừ, câu giải thích và liên kết Quy tắc KPI", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    render(<ScoringInfo {...baseProps} />);
    await userEvent.click(screen.getByRole("button", { name: "Cách tính điểm" }));
    expect(screen.getByText("Bộ quy tắc: KPI 2026 v3")).toBeTruthy();
    expect(screen.getByText("Mã giấy phép loại trừ: BB12, CC03")).toBeTruthy();
    expect(screen.getByText("Điểm KPI được tính tự động.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mở Quy tắc KPI" }).getAttribute("href")).toBe("?tab=rules");
    expect(screen.queryByText(/giai đoạn quy tắc/)).toBeNull();
  });

  it("nhiều giai đoạn quy tắc thì nêu số giai đoạn; không có mã loại trừ thì ghi 'không có'", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    render(<ScoringInfo {...baseProps} ruleMode="timeline" rulePeriodsInRange={2} excludedCodes={[]} />);
    await userEvent.click(screen.getByRole("button", { name: "Cách tính điểm" }));
    expect(screen.getByText("Kỳ này áp dụng 2 giai đoạn quy tắc")).toBeTruthy();
    expect(screen.getByText("Mã giấy phép loại trừ: không có")).toBeTruthy();
  });
});
