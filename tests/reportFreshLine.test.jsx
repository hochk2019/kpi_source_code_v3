import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ReportFreshLine } from "@/components/reporting/ReportFreshLine.jsx";

afterEach(cleanup);

const SYNCED = new Date(2026, 11, 8, 14, 32).toISOString();

describe("ReportFreshLine (design mục 11)", () => {
  it("không nhắc lại kỳ đang xem", () => {
    const { container } = render(<ReportFreshLine from="2026-11-01" to="2026-11-30" />);
    expect(container.innerHTML).toBe("");
    expect(screen.queryByText(/Kỳ đang xem/)).toBeNull();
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
    expect(screen.queryByText(/Kỳ đang xem/)).toBeNull();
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

  it("không có giờ và không có tờ muộn thì không hiện gì", () => {
    const { container } = render(<ReportFreshLine from="" to="" loggedIn />);
    expect(container.innerHTML).toBe("");
  });

  it("không có tờ khai về muộn thì bỏ câu thứ ba", () => {
    render(<ReportFreshLine from="2026-11-01" to="2026-11-30" loggedIn syncedAt={SYNCED} lateCount={0} />);
    expect(screen.queryByText(/về muộn/)).toBeNull();
    expect(screen.getByText(/Dữ liệu ECUS cập nhật lúc/)).toBeTruthy();
  });
});
