import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InsightsPanel } from "@/components/reporting/overview/InsightsPanel.jsx";
import { ReportOverviewView } from "@/components/reporting/ReportOverviewView.jsx";

afterEach(cleanup);

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, ResponsiveContainer: ({ children }) => <div style={{ width: 800, height: 300 }}>{children}</div> };
});

const ITEMS = [
  { id: "decls-change", tone: "up", text: "Tờ khai tăng 6,3% so với tháng 10 (369 so với 347)." },
  { id: "idle-staff", tone: "warn", text: "1 nhân viên chưa có tờ khai trong kỳ.", target: { view: "staff", sort: "decls:asc" } },
  { id: "top-company", tone: "info", text: "SAMSUNG chiếm 22,0% số tờ khai của kỳ.", target: { view: "companies" } },
];

describe("InsightsPanel (design 6.3)", () => {
  it("tiêu đề không có chú thích và mỗi nhận định có chấm theo sắc thái", () => {
    render(<InsightsPanel insights={ITEMS} />);
    expect(screen.getByRole("heading", { name: "Nhận định trong kỳ" })).toBeTruthy();
    expect(screen.queryByText("trong kỳ", { selector: "small" })).toBeNull();
    const tones = ITEMS.map((item) => screen.getByTestId(`insight-${item.id}`).querySelector("[data-tone]").getAttribute("data-tone"));
    expect(tones).toEqual(["up", "warn", "info"]);
  });

  it("nhận định có đích là nút gọi onOpen với đích đó; nhận định không có đích là chữ thường", () => {
    const onOpen = vi.fn();
    render(<InsightsPanel insights={ITEMS} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: "1 nhân viên chưa có tờ khai trong kỳ." }));
    expect(onOpen).toHaveBeenCalledWith({ view: "staff", sort: "decls:asc" });
    fireEvent.click(screen.getByRole("button", { name: "SAMSUNG chiếm 22,0% số tờ khai của kỳ." }));
    expect(onOpen).toHaveBeenLastCalledWith({ view: "companies" });
    expect(screen.queryByRole("button", { name: /Tờ khai tăng/ })).toBeNull();
    expect(screen.getByText("Tờ khai tăng 6,3% so với tháng 10 (369 so với 347).")).toBeTruthy();
  });

  it("không có nhận định thì có câu báo trống", () => {
    render(<InsightsPanel insights={[]} />);
    expect(screen.getByText("Chưa có nhận định nổi bật trong kỳ.")).toBeTruthy();
  });
});

describe("ReportOverviewView hiện khối Nhận định trong kỳ ở cột hẹp hàng 2", () => {
  const report = {
    summary: { decls: 369 },
    adjustments: {},
    trend: { series: [] },
    previous: { summary: { decls: 347, kpi: 0 }, teams: [], staff: [] },
    staff: { list: [{ key: "huy", name: "Huy", stats: { decls: 0, kpi: 0 }, rows: [] }], byKey: new Map() },
    teams: { list: [], byKey: new Map() },
  };

  it("nhận định sinh từ báo cáo và bấm chuyển view", () => {
    const onSwitchView = vi.fn();
    render(<ReportOverviewView report={report} from="2026-11-01" to="2026-11-30" onSwitchView={onSwitchView} />);
    expect(screen.getByText("Tờ khai tăng 6,3% so với tháng 10 (369 so với 347).")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "1 nhân viên chưa có tờ khai trong kỳ." }));
    expect(onSwitchView).toHaveBeenCalledWith("staff", { view: "staff", sort: "decls:asc" });
  });
});
