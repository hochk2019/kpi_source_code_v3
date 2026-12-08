import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TeamDetail } from "@/components/reporting/TeamDetail.jsx";

afterEach(cleanup);

const intFmt = new Intl.NumberFormat("vi-VN");
const decFmt = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function makeTeam(overrides = {}) {
  return {
    key: "t3",
    name: "Tổ 3",
    countOnly: false,
    rowsLoaded: true,
    rows: [
      { so_tk: "TK001", date: "2026-11-05", nhan_vien: "Nguyễn Văn A", kpi: 1.5, num_items: 2, licenses: 1 },
      { so_tk: "TK002", date: "2026-11-06", nhan_vien: "Trần Thị B", kpi: 2.0, num_items: 1, licenses: 0 },
    ],
    stats: {
      decls: 139,
      import: 80,
      export: 59,
      kpi: 272.5,
      items: 410,
      licenses: 55,
      co: 30,
      coLines: 47,
    },
    licensedDecls: 96,
    licenseSummary: "E31, C62",
    adjustmentMetrics: { totalPoints: 3, positive: 4, negative: 1, entryCount: 5 },
    daily: [
      { date: "2026-11-01", decls: 3, kpi: 4.5 },
      { date: "2026-11-02", decls: 5, kpi: 7.2 },
    ],
    members: [
      { key: "s1", name: "Nguyễn Văn A", stats: { decls: 80, kpi: 150.5 }, adjustmentMetrics: { totalPoints: 1 } },
      { key: "s2", name: "Trần Thị B", stats: { decls: 59, kpi: 122 }, adjustmentMetrics: { totalPoints: 2 } },
    ],
    companies: [{ mst: "0101", cong_ty: "Công ty X", decls: 50 }],
    ...overrides,
  };
}

function renderDetail(teamProps = {}, extraProps = {}) {
  const team = makeTeam(teamProps);
  return render(
    <TeamDetail
      team={team}
      leadName="Nguyễn Văn Học"
      from="2026-11-01"
      to="2026-11-30"
      previousTeams={[{ key: "t3", kpi: 200 }]}
      detailRows={{ status: "ready", rows: team.rows }}
      formatInt={(v) => intFmt.format(Number(v) || 0)}
      formatDecimal={(v) => decFmt.format(Number(v) || 0)}
      {...extraProps}
    />,
  );
}

describe("TeamDetail (design mục 8, task D1)", () => {
  it("dòng đầu: tên tổ, trưởng tổ, số nhân viên; KHÔNG có dòng 'Thành viên:'", () => {
    renderDetail();
    expect(screen.getByText(/Tổ 3/)).toBeTruthy();
    expect(screen.getByText(/Trưởng tổ: Nguyễn Văn Học/)).toBeTruthy();
    expect(screen.getByText(/2 nhân viên/)).toBeTruthy();
    expect(screen.queryByText(/Thành viên:/)).toBeNull();
  });

  it("không có trưởng tổ: không hiện cụm 'Trưởng tổ:'", () => {
    renderDetail({}, { leadName: "" });
    expect(screen.queryByText(/Trưởng tổ:/)).toBeNull();
  });

  it("strip 7 ô đúng nhãn và giá trị từ stats", () => {
    const { container } = renderDetail();
    const strip = container.querySelector("dl");
    expect(strip).toBeTruthy();
    const text = strip.textContent;
    for (const expected of [
      "Tờ khai", "139", "80 nhập · 59 xuất",
      "Điểm KPI", "Điểm cộng trừ", "Tổng điểm",
      "Mục hàng", "410",
      "Giấy phép", "55", "96 tờ có giấy phép",
      "C/O", "30 tờ", "47 dòng",
    ]) {
      expect(text).toContain(expected);
    }
    // Bảy ô trong strip.
    expect(strip.querySelectorAll("dt").length).toBe(7);
  });

  it("ô Điểm KPI có sub so với kỳ trước khi có baseline; không baseline thì không sub", () => {
    renderDetail();
    // 272.5 vs 200 -> +36,3% (percentChange của overviewMath: (272.5-200)/200*100 = 36.25 -> 36,3)
    expect(screen.getByText(/so với tháng 10/)).toBeTruthy();

    cleanup();
    renderDetail({}, { previousTeams: [] });
    expect(screen.queryByText(/so với tháng 10/)).toBeNull();
  });

  it("ô Điểm cộng trừ: giá trị có dấu, sub '<cộng> cộng · <trừ> trừ'", () => {
    renderDetail();
    expect(screen.getByText("+3,0")).toBeTruthy();
    expect(screen.getByText("4 cộng · 1 trừ")).toBeTruthy();
  });

  it("không có phiếu cộng trừ: sub 'Chưa có phiếu'", () => {
    renderDetail({ adjustmentMetrics: { totalPoints: 0, positive: 0, negative: 0, entryCount: 0 } });
    expect(screen.getByText("Chưa có phiếu")).toBeTruthy();
  });

  it("tổ countOnly: 3 ô điểm hiển thị '—' và sub 'Chỉ đếm số tờ, không tính điểm' dưới Tờ khai", () => {
    renderDetail({ countOnly: true });
    expect(screen.getByText("Chỉ đếm số tờ, không tính điểm")).toBeTruthy();
    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText("+3,0")).toBeNull();
  });

  it("biểu đồ theo ngày dùng team.daily với role img đúng", () => {
    renderDetail();
    expect(screen.getByRole("img", { name: "Số tờ khai và điểm KPI theo ngày trong kỳ" })).toBeTruthy();
  });

  it("bảng nhân viên 5 cột, bấm dòng gọi onSelectMember", () => {
    const onSelectMember = vi.fn();
    renderDetail({}, { onSelectMember });
    expect(screen.getByText("Nhân viên")).toBeTruthy();
    expect(screen.getByText("Nguyễn Văn A")).toBeTruthy();
    fireEvent.click(screen.getByText("Nguyễn Văn A"));
    expect(onSelectMember).toHaveBeenCalledTimes(1);
    expect(onSelectMember.mock.calls[0][0].name).toBe("Nguyễn Văn A");
  });

  it("bảng tờ khai chi tiết ẩn ban đầu; bấm 'Xem n tờ khai chi tiết' mới hiện", () => {
    renderDetail();
    expect(screen.queryByText("TK001")).toBeNull();
    fireEvent.click(screen.getByText(/Xem 139 tờ khai chi tiết/));
    expect(screen.getByText("TK001")).toBeTruthy();
  });

  it("detailRows loading: sau khi mở hiện 'Đang tải…'; error: thông báo và nút Thử lại gọi onRetryRows", () => {
    const onRetryRows = vi.fn();
    renderDetail({}, { detailRows: { status: "loading" }, onRetryRows });
    fireEvent.click(screen.getByText(/Xem 139 tờ khai chi tiết/));
    expect(screen.getByText("Đang tải…")).toBeTruthy();

    cleanup();
    renderDetail({}, { detailRows: { status: "error" }, onRetryRows });
    fireEvent.click(screen.getByText(/Xem 139 tờ khai chi tiết/));
    expect(screen.getByText(/Không tải được tờ khai/)).toBeTruthy();
    fireEvent.click(screen.getByText("Thử lại"));
    expect(onRetryRows).toHaveBeenCalledTimes(1);
  });

  it("bảng doanh nghiệp của tổ cũng mở theo yêu cầu", () => {
    renderDetail();
    expect(screen.queryByText("Công ty X")).toBeNull();
    fireEvent.click(screen.getByText(/Xem doanh nghiệp của tổ/));
    expect(screen.getByText("Công ty X")).toBeTruthy();
  });
});
