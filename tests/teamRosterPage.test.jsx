import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import TeamRosterPage from "@/components/team-roster/TeamRosterPage.jsx";

// Mock đúng hai ranh giới mạng: client roster và client báo cáo (design 6.9, bảng test C2).
const { overviewResult, fetchReportingViewModel } = vi.hoisted(() => ({
  overviewResult: {
    value: null,
  },
  fetchReportingViewModel: vi.fn(),
}));

vi.mock("../src/components/team-roster/teamRosterApi.js", () => ({
  createTeamRosterApi: () => ({
    getOverview: () => Promise.resolve(overviewResult.value),
    getHistory: vi.fn(),
    previewMove: vi.fn(),
    runCommand: vi.fn(),
  }),
}));

vi.mock("../packages/api-client/src/reportingClient.js", () => ({
  fetchReportingViewModel,
}));

const { xlsxStub } = vi.hoisted(() => {
  const calls = { sheets: [], file: null };
  const stub = {
    utils: {
      book_new: () => ({ SheetNames: [], Sheets: {} }),
      json_to_sheet: (rows) => ({ rows, isSheet: true }),
      book_append_sheet: (book, sheet, name) => {
        book.SheetNames.push(name);
        book.Sheets[name] = sheet;
        calls.sheets.push({ name, rows: sheet.rows });
      },
    },
    writeFile: (book, filename) => {
      calls.file = { filename, sheetNames: [...book.SheetNames] };
    },
    calls,
  };
  return { xlsxStub: stub };
});

vi.mock("../src/lib/loadXlsx.js", () => ({
  loadXlsx: () => Promise.resolve(xlsxStub),
}));

// Roster R của design §3 (lead 'minh' trên t1), ngày hôm nay 03/12/2026.
const R = {
  version: 1,
  revision: 7,
  teams: [
    { id: "team-t1", name: "Tổ 1", leadMemberId: "minh", members: [{ id: "minh", name: "Trần Văn Minh" }] },
    {
      id: "team-t2",
      name: "Tổ 2",
      members: [
        { id: "huong", name: "Nguyễn Thị Hương", aliases: ["Huong NT"], notes: "" },
        { id: "lan", name: "Lan" },
      ],
    },
  ],
  formerTeams: [{ id: "team-t9", name: "Tổ cũ" }],
  departed: [{ id: "bao", name: "Bảo", leftOn: "2026-10-01", lastTeamId: "team-t1" }],
  memberships: [
    { memberId: "huong", teamId: "team-t1", from: null, to: "2026-11-30" },
    { memberId: "huong", teamId: "team-t2", from: "2026-12-01", to: null },
    { memberId: "bao", teamId: "team-t9", from: null, to: "2026-03-31" },
    { memberId: "bao", teamId: "team-t1", from: "2026-04-01", to: "2026-09-30" },
    { memberId: "lan", teamId: "team-t1", from: "2026-02-01", to: "2026-03-31" },
    { memberId: "lan", teamId: "team-t2", from: "2026-08-01", to: null },
  ],
};

const emptyAttention = {
  unknownStaff: [],
  departedWithMst: [],
  unknownMstStaff: [],
  teamsWithoutLead: [],
  membersWithoutAccount: [],
};

const makeOverview = (overrides = {}) => ({
  roster: R,
  mstByMember: { minh: 2 },
  attention: emptyAttention,
  accountByMember: null,
  canEdit: true,
  today: "2026-12-03",
  ...overrides,
});

const statsPayload = (staffItems, teamItems) => ({
  staff: { list: staffItems, byKey: new Map() },
  teams: { list: teamItems, byKey: new Map() },
});

const CURRENT_STATS = statsPayload(
  [{ key: "minh", name: "Trần Văn Minh", stats: { decls: 10, kpi: 12.5 } }],
  [{ key: "t1", name: "Tổ 1", stats: { decls: 10, kpi: 12.5 } }],
);
const PREV_STATS = statsPayload(
  [
    { key: "minh", name: "Trần Văn Minh", stats: { decls: 40, kpi: 51 } },
    { key: "huong", name: "Nguyễn Thị Hương", stats: { decls: 30, kpi: 36.5 } },
  ],
  [{ key: "t1", name: "Tổ 1", stats: { decls: 70, kpi: 87.5 } }],
);

// fetchReportingViewModel phân biệt hai tháng qua query.from; prevFail thì tháng trước reject.
const mockStats = ({ prevFail = false } = {}) => {
  fetchReportingViewModel.mockImplementation((query) => {
    if (String(query?.from ?? "").endsWith("-11-01")) {
      return prevFail ? Promise.reject(new Error("boom")) : Promise.resolve(PREV_STATS);
    }
    return Promise.resolve(CURRENT_STATS);
  });
};

const renderPage = async (props = {}) => {
  const view = render(<TeamRosterPage canEdit {...props} />);
  await screen.findByRole("button", { name: "Trần Văn Minh" });
  return view;
};

beforeEach(() => {
  // Bảng test viết cho tháng 12/2026 (tháng trước = 11): cố định ngày để test không đổi kết quả theo lịch thật.
  // Chỉ giả Date — setTimeout/Promise vẫn thật nên findBy/waitFor chạy bình thường.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-20T09:00:00"));
  overviewResult.value = makeOverview();
  mockStats();
  window.history.replaceState(null, "", "/?tab=teams");
});

afterEach(() => {
  cleanup();
  fetchReportingViewModel.mockReset();
  vi.useRealTimers();
});

describe("TeamRosterPage — khung trang read-only (C2)", () => {
  it("hiện nhóm và dòng của roster R cùng header tháng này", async () => {
    await renderPage();
    expect(screen.getByRole("button", { name: "Nguyễn Thị Hương" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lan" })).toBeTruthy();
    const headers = screen.getAllByRole("columnheader").filter((th) => th.getAttribute("colspan") === "2");
    expect(headers.map((th) => th.textContent)).toEqual(["Tháng 12"]);
  });

  it("dải số đầu trang: hai mục tháng này là link tới báo cáo theo tổ", async () => {
    await renderPage();
    const links = screen.getAllByRole("link").filter((a) => a.getAttribute("href") === "?tab=reports&view=teams");
    expect(links.length).toBe(2);
    expect(screen.getAllByText("MST đang giữ").length).toBeGreaterThanOrEqual(1);
    const strip = screen.getByTestId("team-numbers-strip");
    expect(within(strip).queryByText("Tờ khai tháng 11")).toBeNull();
    // Mũi tên cần số liệu tháng trước (request thứ hai) — chờ thay vì đọc ngay.
    expect(await within(strip).findByLabelText("Giảm 60 tờ")).toBeTruthy();
  });

  it("gõ tìm kiếm ẩn dòng không khớp và ghi q lên URL", async () => {
    await renderPage();
    await userEvent.type(screen.getByRole("searchbox"), "lan");
    await waitFor(() => expect(window.location.search).toContain("q=lan"));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Nguyễn Thị Hương" })).toBeNull());
    expect(screen.getByRole("button", { name: "Lan" })).toBeTruthy();
  });

  it("không khớp ai: trạng thái rỗng tìm kiếm có nút Xóa tìm kiếm", async () => {
    await renderPage();
    await userEvent.type(screen.getByRole("searchbox"), "zzz");
    const emptyText = await screen.findByText(/Không tìm thấy nhân viên nào khớp/);
    const clearInEmptyState = within(emptyText.parentElement).getByRole("button", { name: "Xóa tìm kiếm" });
    await userEvent.click(clearInEmptyState);
    await waitFor(() => expect(screen.getByRole("button", { name: "Lan" })).toBeTruthy());
  });

  it("bật Hiện người đã nghỉ hiện nhóm Đã nghỉ và ghi left=1 lên URL", async () => {
    await renderPage();
    expect(screen.getByRole("switch", { name: /Hiện người đã nghỉ \(1\)/ })).toBeTruthy();
    await userEvent.click(screen.getByRole("switch", { name: /Hiện người đã nghỉ/ }));
    expect(await screen.findByText("Đã nghỉ")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Bảo" })).toBeTruthy();
    await waitFor(() => expect(window.location.search).toContain("left=1"));
  });

  it("riêng tháng trước lỗi: tháng này vẫn số thật, không mũi tên, có dòng lỗi với nút Tải lại", async () => {
    mockStats({ prevFail: true });
    await renderPage();
    expect(await screen.findByText("Chưa tải được số liệu tờ khai và điểm.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tải lại" })).toBeTruthy();
    const minhRow = screen.getByRole("button", { name: "Trần Văn Minh" }).closest("tr");
    expect(within(minhRow).getByRole("link", { name: "10" })).toBeTruthy();
    expect(within(minhRow).queryByLabelText(/^(Tăng|Giảm) .+ (tờ|điểm)$|^Không đổi số (tờ|điểm)$/)).toBeNull();
  });

  it("Tải lại gọi lại báo cáo và hết lỗi khi thành công", async () => {
    let fail = true;
    fetchReportingViewModel.mockImplementation((query) => {
      if (String(query?.from ?? "").endsWith("-11-01") && fail) return Promise.reject(new Error("boom"));
      if (String(query?.from ?? "").endsWith("-11-01")) return Promise.resolve(PREV_STATS);
      return Promise.resolve(CURRENT_STATS);
    });
    await renderPage();
    expect(await screen.findByText("Chưa tải được số liệu tờ khai và điểm.")).toBeTruthy();
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Tải lại" }));
    await waitFor(() => expect(screen.queryByText("Chưa tải được số liệu tờ khai và điểm.")).toBeNull());
  });

  it("canEdit false: không nút Thêm, không nút menu nào", async () => {
    overviewResult.value = makeOverview({ canEdit: false });
    render(<TeamRosterPage canEdit={false} />);
    await screen.findByRole("button", { name: "Trần Văn Minh" });
    expect(screen.queryByRole("button", { name: "Thêm nhân viên" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Thêm tổ" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Thao tác với/ })).toBeNull();
  });

  it("roster trống: trạng thái rỗng với nút Thêm tổ", async () => {
    overviewResult.value = makeOverview({
      roster: { ...R, teams: [], formerTeams: [], departed: [], memberships: [] },
    });
    render(<TeamRosterPage canEdit />);
    expect(await screen.findByText("Chưa có tổ nào.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Thêm tổ" }).length).toBeGreaterThanOrEqual(1);
  });

  it("tháng một: header đọc Tháng 1", async () => {
    overviewResult.value = makeOverview({ today: "2027-01-05" });
    fetchReportingViewModel.mockImplementation((query) => {
      if (String(query?.from ?? "").startsWith("2026-12-01")) return Promise.resolve(PREV_STATS);
      return Promise.resolve(CURRENT_STATS);
    });
    await renderPage();
    const headers = screen.getAllByRole("columnheader").filter((th) => th.getAttribute("colspan") === "2");
    expect(headers.map((th) => th.textContent)).toEqual(["Tháng 1"]);
  });

  it("không truy vấn báo cáo trước khi có ngày hôm nay của overview", async () => {
    overviewResult.value = makeOverview();
    render(<TeamRosterPage canEdit />);
    await screen.findByRole("button", { name: "Trần Văn Minh" });
    await waitFor(() => expect(fetchReportingViewModel).toHaveBeenCalled());
    const calls = fetchReportingViewModel.mock.calls.map(([query]) => query.from);
    expect(calls).toContain("2026-12-01");
    expect(calls).toContain("2026-11-01");
  });

  it("Cần xử lý hiện số lượng khi có mục, ẩn khi bằng 0", async () => {
    overviewResult.value = makeOverview({
      attention: { ...emptyAttention, teamsWithoutLead: [{ id: "team-t2" }] },
    });
    render(<TeamRosterPage canEdit />);
    expect((await screen.findByRole("button", { name: /Cần xử lý/ })).textContent).toContain("1");
  });
});

describe("C9 xuat Excel", () => {
  it("Xuất Excel dung workbook 4 sheet theo design 6.7", async () => {
    xlsxStub.calls.sheets.length = 0;
    xlsxStub.calls.file = null;
    const user = userEvent.setup();
    render(<TeamRosterPage canEdit />);
    await screen.findByRole("button", { name: "Trần Văn Minh" });
    await user.click(screen.getByRole("button", { name: "Xuất Excel" }));
    await waitFor(() => expect(xlsxStub.calls.file).not.toBeNull());
    expect(xlsxStub.calls.file.sheetNames).toEqual(["Thanh_vien", "Da_nghi", "Lich_su_to", "Cong_ty"]);
    expect(xlsxStub.calls.file.filename).toMatch(/^to-doi_\d{4}-\d{2}-\d{2}\.xlsx$/);
  });
});



describe("TeamRosterPage — dải số với nhóm quản lý (design 5.1)", () => {
  const R_MANAGER = {
    ...R,
    teams: [
      { id: "team-bql", name: "Ban quản lý", kind: "management", members: [{ id: "son", name: "Phạm Văn Sơn" }] },
      ...R.teams,
    ],
    memberships: [...R.memberships, { memberId: "son", teamId: "team-bql", from: null, to: null }],
  };

  it("có nhóm quản lý: Tổ chỉ đếm tổ thường, Nhân viên không đếm quản lý, có mục Quản lý", async () => {
    overviewResult.value = makeOverview({ roster: R_MANAGER });
    render(<TeamRosterPage canEdit />);
    const strip = await screen.findByTestId("team-numbers-strip");
    // 3 tổ trong document nhưng chỉ 2 tổ thường; 4 người trong document nhưng 3 nhân viên + 1 quản lý.
    const teamEntry = within(strip).getByText("Tổ").parentElement;
    expect(teamEntry.textContent).toContain("2");
    const memberEntry = within(strip).getByText("Nhân viên").parentElement;
    expect(memberEntry.textContent).toContain("3");
    const managerEntry = within(strip).getByText("Quản lý").parentElement;
    expect(managerEntry.textContent).toContain("1");
  });

  it("không có quản lý: không có mục Quản lý", async () => {
    render(<TeamRosterPage canEdit />);
    const strip = await screen.findByTestId("team-numbers-strip");
    expect(within(strip).queryByText("Quản lý")).toBeNull();
  });
});
