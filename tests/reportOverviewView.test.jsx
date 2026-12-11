import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ReportOverviewView } from "@/components/reporting/ReportOverviewView.jsx";

// Test tích hợp composition của view Tổng quan (spec ui-refresh-2026 task 2.4):
// dữ liệu theo shape read model thật (staff.list/teams.list) chảy đúng vào
// hai bảng xếp hạng, và click dòng gọi đúng callback điều hướng.

afterEach(cleanup);

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => <div style={{ width: 800, height: 300 }}>{children}</div>,
  };
});

function buildReport() {
  return {
    summary: { decls: 12, kpi: 70, companies: 4, co: 3 },
    adjustments: { approved: 0, pending: 0, points: 0 },
    trend: { series: [], comparison: null },
    staff: {
      list: [
        {
          key: "staff-an",
          name: "An",
          teamLabel: "Team X",
          stats: { kpi: 10, decls: 5 },
          rows: [{ mst: "0101" }, { mst: "0102" }],
        },
        {
          key: "staff-binh",
          name: "Bình",
          teamLabel: "Team Y",
          stats: { kpi: 30, decls: 2 },
          rows: [{ mst: "0101" }],
        },
      ],
      byKey: new Map(),
    },
    teams: {
      list: [
        { key: "team-x", name: "Team X", stats: { kpi: 40, decls: 9 }, members: [{ name: "An" }] },
        { key: "team-y", name: "Team Y", stats: { kpi: 30, decls: 2 }, members: [{ name: "Bình" }, { name: "Chi" }] },
      ],
      byKey: new Map(),
    },
  };
}

describe("ReportOverviewView — lưới 2 cột khi có hiệu ứng vào (cng-2dlu)", () => {
  it("lần đầu mở kỳ (có hiệu ứng vào) hàng chứa Nhân viên dẫn đầu vẫn giữ lưới 2 cột lẫn class hiệu ứng", () => {
    // Kỳ chưa từng render trong file test này -> useEntranceKey trả animate=true.
    render(<ReportOverviewView report={buildReport()} from="2031-03-01" to="2031-03-31" teamPanelView="rank" />);
    const row = screen.getByTestId("leading-staff-panel").parentElement.parentElement;
    expect(row.className).toContain("report-enter");
    expect(row.className).toContain("lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]");
  });
});

describe("ReportOverviewView — xu hướng 6/12 tháng", () => {
  const months12 = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(2025, 11 + index, 1));
    const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
    const yyyy = date.getUTCFullYear();
    return { key: yyyy + "-" + mm, period: mm + "/" + yyyy, decls: index, kpi: index, declsPrev: null, kpiPrev: null, teams: [] };
  });

  it("server trả 12 tháng: chọn 6 thì biểu đồ chỉ hiện 6 tháng cuối, chọn 12 thì đủ 12", () => {
    const report = { ...buildReport(), trend: { series: months12, comparison: null } };
    const { rerender } = render(
      <ReportOverviewView report={report} from="2026-11-01" to="2026-11-30" teamPanelView="rank" trendMonths={6} />,
    );
    expect(screen.getByText("06/2026 đến 11/2026, không đổi theo kỳ đang chọn")).toBeTruthy();
    rerender(<ReportOverviewView report={report} from="2026-11-01" to="2026-11-30" teamPanelView="rank" trendMonths={12} />);
    expect(screen.getByText("12/2025 đến 11/2026, không đổi theo kỳ đang chọn")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Xu hướng 12 tháng" })).toBeTruthy();
  });
});

describe("ReportOverviewView — task 2.4 composition", () => {
  it("render bảng nhân viên theo KPI mặc định: Bình trước An, và bảng tổ đội (chế độ Xếp hạng)", () => {
    render(<ReportOverviewView report={buildReport()} from="2026-01-01" to="2026-12-31" teamPanelView="rank" />);
    const names = screen.getAllByTestId("ranked-row-name").map((el) => el.textContent);
    expect(names.indexOf("Bình")).toBeLessThan(names.indexOf("An"));
    expect(names).toContain("Team X");
    expect(names).toContain("Team Y");
  });

  it("click dòng nhân viên gọi onSelectStaff với staff object (key điều hướng)", () => {
    const onSelectStaff = vi.fn();
    render(
      <ReportOverviewView report={buildReport()} from="2026-01-01" to="2026-12-31" onSelectStaff={onSelectStaff} />,
    );
    fireEvent.click(screen.getAllByTestId("ranked-row-name").find((el) => el.textContent === "Bình").closest("button"));
    expect(onSelectStaff).toHaveBeenCalledTimes(1);
    expect(onSelectStaff.mock.calls[0][0].key).toBe("staff-binh");
  });

  it("click dòng tổ đội gọi onSelectTeam với team object", () => {
    const onSelectTeam = vi.fn();
    render(
      <ReportOverviewView report={buildReport()} from="2026-01-01" to="2026-12-31" onSelectTeam={onSelectTeam} teamPanelView="rank" />,
    );
    fireEvent.click(screen.getAllByTestId("ranked-row-name").find((el) => el.textContent === "Team X").closest("button"));
    expect(onSelectTeam).toHaveBeenCalledTimes(1);
    expect(onSelectTeam.mock.calls[0][0].key).toBe("team-x");
  });

  it("toggle metric và đổi số dòng gọi callback preferences tương ứng", () => {
    const onTopStaffMetricChange = vi.fn();
    const onTopStaffVisibleCountChange = vi.fn();
    render(
      <ReportOverviewView
        report={buildReport()}
        from="2026-01-01"
        to="2026-12-31"
        topStaffMetric="kpi"
        onTopStaffMetricChange={onTopStaffMetricChange}
        topStaffVisibleCount={5}
        onTopStaffVisibleCountChange={onTopStaffVisibleCountChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Tờ khai" }));
    expect(onTopStaffMetricChange).toHaveBeenCalledWith("decls");
    fireEvent.change(screen.getByRole("combobox", { name: /số nhân viên hiển thị/i }), { target: { value: "all" } });
    expect(onTopStaffVisibleCountChange).toHaveBeenCalledWith("all");
  });

  it("tooltip nhân viên suy ra số doanh nghiệp từ rows (mst distinct)", () => {
    render(<ReportOverviewView report={buildReport()} from="2026-01-01" to="2026-12-31" />);
    // An có 2 mst khác nhau trong rows
    expect(screen.getByText("2 doanh nghiệp")).toBeTruthy();
    // Bình có 1 mst
    expect(screen.getByText("1 doanh nghiệp")).toBeTruthy();
  });
});

function buildInsights() {
  return {
    companies: [
      { mst: "0101234567", name: "Công ty An Phát", decls: 42, isNew: false, kpi: 120.5 },
      { mst: "0107654321", name: "Công ty Bình Minh", decls: 30, isNew: true },
    ],
    companyCount: 2,
    newCompanyCount: 1,
    newCompanies: [
      { mst: "0107654321", name: "Công ty Bình Minh", firstDate: "2026-11-07", decls: 30 },
    ],
    loaiHinh: [
      { code: "E31", decls: 50 },
      { code: "B11", decls: 22 },
    ],
    importCount: 48,
    exportCount: 24,
  };
}

describe("ReportOverviewView — task 2.5 company insights composition", () => {
  it("render bảng doanh nghiệp nhiều tờ khai nhất và panel cơ cấu tờ khai", () => {
    render(
      <ReportOverviewView
        report={buildReport()}
        from="2026-01-01"
        to="2026-12-31"
        companyInsights={buildInsights()}
      />,
    );
    expect(screen.getByRole("heading", { name: /doanh nghiệp nhiều tờ khai nhất/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /cơ cấu tờ khai/i })).toBeTruthy();
    const names = screen.getAllByTestId("ranked-row-name").map((el) => el.textContent);
    expect(names).toContain("Công ty An Phát");
  });

  it("ô Doanh nghiệp trên strip là button mở popover liệt kê doanh nghiệp mới", () => {
    render(
      <ReportOverviewView
        report={buildReport()}
        from="2026-01-01"
        to="2026-12-31"
        companyInsights={buildInsights()}
      />,
    );
    expect(screen.getByText("1 mới trong kỳ")).toBeTruthy();
    const button = within(screen.getByTestId("key-numbers-strip")).getByRole("button", { name: /doanh nghiệp/i });
    fireEvent.click(button);
    expect(screen.getByTestId("new-companies-popover")).toBeTruthy();
    expect(screen.getByText("07/11/2026")).toBeTruthy();
    expect(screen.getByText(/30 tờ khai/)).toBeTruthy();
  });

  it("click một dòng công ty gọi onSelectCompany với company object", () => {
    const onSelectCompany = vi.fn();
    render(
      <ReportOverviewView
        report={buildReport()}
        from="2026-01-01"
        to="2026-12-31"
        companyInsights={buildInsights()}
        onSelectCompany={onSelectCompany}
      />,
    );
    fireEvent.click(
      screen.getAllByTestId("ranked-row-name").find((el) => el.textContent.includes("An Phát")),
    );
    expect(onSelectCompany).toHaveBeenCalledTimes(1);
    expect(onSelectCompany.mock.calls[0][0]).toMatchObject({ mst: "0101234567" });
  });

  it("đổi select số công ty gọi onCompanyCountChange", () => {
    const onCompanyCountChange = vi.fn();
    render(
      <ReportOverviewView
        report={buildReport()}
        from="2026-01-01"
        to="2026-12-31"
        companyInsights={buildInsights()}
        companyCount={5}
        onCompanyCountChange={onCompanyCountChange}
      />,
    );
    fireEvent.change(screen.getByRole("combobox", { name: /số công ty hiển thị/i }), { target: { value: "10" } });
    expect(onCompanyCountChange).toHaveBeenCalledWith(10);
  });

  it("không có companyInsights thì ô Doanh nghiệp không phải button và không crash", () => {
    render(<ReportOverviewView report={buildReport()} from="2026-01-01" to="2026-12-31" />);
    expect(screen.queryByRole("button", { name: /doanh nghiệp/i })).toBeNull();
  });
});

describe("ReportOverviewView — task 2.6 Việc cần xử lý", () => {
  it("renders todo rows with counts and real links to the filtered pages (report-page-upgrade B3)", () => {
    const rows = [
      { id: "unassigned-staff", count: 12, tone: "amber", text: "Tờ khai chưa gán nhân viên", linkLabel: "Gán nhân viên", href: "?tab=import&importTab=list&range=custom&from=2026-02-01&to=2026-02-28&flags=noStaff" },
      { id: "pending-adjustments", count: 2, tone: "blue", text: "Phiếu cộng trừ chờ duyệt", linkLabel: "Duyệt phiếu", href: "?tab=adjustments" },
    ];
    render(<ReportOverviewView report={buildReport()} from="2026-02-01" to="2026-02-28" todoRows={rows} />);

    expect(screen.getByTestId("todo-row-unassigned-staff")).toBeTruthy();
    expect(screen.getByTestId("todo-row-pending-adjustments")).toBeTruthy();
    expect(screen.getByText("Tờ khai chưa gán nhân viên")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Gán nhân viên" }).getAttribute("href")).toBe(rows[0].href);
    expect(screen.getByRole("link", { name: "Duyệt phiếu" }).getAttribute("href")).toBe("?tab=adjustments");
  });

  it("shows the empty state when there are no rows", () => {
    render(
      <ReportOverviewView report={buildReport()} from="2026-02-01" to="2026-02-28" todoRows={[]} />,
    );
    expect(screen.getByText("Không có việc tồn")).toBeTruthy();
  });

  it("renders informational rows without a link when href is null (guest)", () => {
    const rows = [
      { id: "unassigned-team", count: 5, tone: "amber", text: "Tờ khai chưa gán tổ đội", linkLabel: null, href: null },
    ];
    render(
      <ReportOverviewView report={buildReport()} from="2026-02-01" to="2026-02-28" todoRows={rows} />,
    );
    expect(screen.getByText("Tờ khai chưa gán tổ đội")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Gán tổ đội" })).toBeNull();
  });
});


describe("ReportOverviewView — report-page-upgrade C1 bố cục và chú thích kỳ (design 6)", () => {
  const TITLES = [
    "Xu hướng 6 tháng",
    "Nhân viên dẫn đầu",
    "Điểm KPI theo tổ đội",
    "Cơ cấu tờ khai",
    "Doanh nghiệp nhiều tờ khai nhất",
    "Việc cần xử lý",
  ];

  it("thứ tự khối trong DOM: hàng 1 Xu hướng, Nhân viên dẫn đầu; hàng 2 Điểm KPI theo tổ đội; hàng 3 Cơ cấu; hàng 4 Doanh nghiệp, Việc cần xử lý", () => {
    render(<ReportOverviewView report={buildReport()} from="2026-11-01" to="2026-11-30" />);
    const found = screen
      .getAllByRole("heading")
      .map((heading) => heading.textContent)
      .filter((text) => TITLES.includes(text));
    expect(found).toEqual(TITLES);
  });

  it("chú thích kỳ (L8): khối theo kỳ ghi 'trong kỳ', Doanh nghiệp ghi cả ngày", () => {
    render(<ReportOverviewView report={buildReport()} from="2026-11-01" to="2026-11-30" />);
    expect(screen.getAllByText("trong kỳ").length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText("trong kỳ 01/11 đến 30/11/2026")).toBeTruthy();
  });

  it("biểu đồ xu hướng vẽ đủ sáu tháng dù kỳ chỉ một tháng và chú thích nêu tháng đầu, tháng cuối", () => {
    const report = buildReport();
    report.trend = {
      comparison: null,
      series: ["06", "07", "08", "09", "10", "11"].map((month) => ({
        key: `2026-${month}`, period: `${month}/2026`, decls: Number(month), kpi: Number(month) * 2,
        declsPrev: null, kpiPrev: null, teams: [],
      })),
    };
    render(<ReportOverviewView report={report} from="2026-11-01" to="2026-11-30" />);
    expect(screen.getByText("06/2026 đến 11/2026, không đổi theo kỳ đang chọn")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /xem dạng bảng/i }));
    const trendTable = screen.getByRole("columnheader", { name: "Tháng" }).closest("table");
    expect(trendTable.querySelectorAll("tr")).toHaveLength(7);
  });

  it("ô thứ năm của dải số là Tờ khai có giấy phép, không còn C/O", () => {
    render(<ReportOverviewView report={buildReport()} from="2026-11-01" to="2026-11-30" />);
    expect(screen.getByText("Tờ khai có giấy phép")).toBeTruthy();
    expect(screen.queryByText("Tờ khai có C/O")).toBeNull();
  });

  it("bấm ô Điểm cộng trừ gọi onSwitchView với adjustments", () => {
    const onSwitchView = vi.fn();
    render(<ReportOverviewView report={buildReport()} from="2026-11-01" to="2026-11-30" onSwitchView={onSwitchView} />);
    fireEvent.click(screen.getByRole("button", { name: /Điểm cộng trừ/ }));
    expect(onSwitchView).toHaveBeenCalledWith("adjustments");
  });
});

describe("ReportOverviewView — deep link chi cục và ô giãn (danh sách chi cục tự giãn)", () => {
  function reportWithOffices() {
    const report = buildReport();
    report.offices = [
      { maHq: "18A3", displayName: "HQ Bắc Ninh", decls: 3, loaiHinh: [{ code: "B11", decls: 3 }] },
      { maHq: "", displayName: "Chưa rõ chi cục", decls: 2, loaiHinh: [{ code: "B11", decls: 2 }] },
    ];
    return report;
  }

  it("bấm 'Xem tất cả N chi cục' trong khung Cơ cấu tờ khai gọi onSwitchView với hq", () => {
    const onSwitchView = vi.fn();
    render(<ReportOverviewView report={reportWithOffices()} from="2026-11-01" to="2026-11-30" onSwitchView={onSwitchView} />);
    fireEvent.click(screen.getByRole("button", { name: "Xem tất cả 2 chi cục" }));
    expect(onSwitchView).toHaveBeenCalledWith("hq");
  });

  it("khung Cơ cấu tờ khai nằm trong ô giãn theo hàng lưới (mốc tọa độ tuyệt đối từ 1024px)", () => {
    render(<ReportOverviewView report={reportWithOffices()} from="2026-11-01" to="2026-11-30" />);
    const cell = screen.getByTestId("office-fill-clip").closest("section").parentElement;
    expect(cell.className).toContain("lg:relative");
    expect(cell.className).toContain("lg:self-stretch");
  });
});
