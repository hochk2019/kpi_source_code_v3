import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import TeamRosterTable from "@/components/team-roster/TeamRosterTable.jsx";
import { buildRosterGroups } from "@/components/team-roster/model/rosterView.js";

// Fixture R của design §3 (lead 'minh' trên t1) + stats của bảng 6.9 — dựng groups qua model thật.
const R = {
  version: 1,
  teams: [
    { id: "team-t1", name: "Tổ 1", leadMemberId: "minh", members: [{ id: "minh", name: "Trần Văn Minh" }] },
    {
      id: "team-t2",
      name: "Tổ 2",
      members: [
        { id: "huong", name: "Nguyễn Thị Hương", aliases: ["Huong NT"], notes: "Phụ trách xuất" },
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

const STATS = {
  byStaff: { "tran van minh": { decls: 10, kpi: 12.5 } },
  byTeam: { "to 1": { decls: 10, kpi: 12.5 } },
};
const PREV_STATS = {
  byStaff: { "tran van minh": { decls: 40, kpi: 51 }, "nguyen thi huong": { decls: 30, kpi: 36.5 } },
  byTeam: { "to 1": { decls: 70, kpi: 87.5 } },
};

const makeGroups = (overrides = {}) =>
  buildRosterGroups({
    roster: R,
    mstByMember: { minh: 2 },
    stats: STATS,
    prevStats: PREV_STATS,
    accountByMember: null,
    query: "",
    showDeparted: false,
    ...overrides,
  });

const renderTable = (props = {}) =>
  render(
    <TeamRosterTable
      groups={makeGroups()}
      months={{ prev: 11, cur: 12 }}
      accountVisible={false}
      canEdit
      onAction={() => {}}
      {...props}
    />,
  );

afterEach(cleanup);

describe("TeamRosterTable — khung và nhóm tổ (design 6.2)", () => {
  it("header hai tầng: chỉ Tháng 12, Tờ khai và Điểm của tháng này", () => {
    renderTable();
    const colgroups = screen.getAllByRole("columnheader");
    const topLevel = colgroups.filter((th) => th.getAttribute("colspan") === "2");
    expect(topLevel.map((th) => th.textContent)).toEqual(["Tháng 12"]);
    const subHeaders = colgroups.filter((th) => th.textContent === "Tờ khai" || th.textContent === "Điểm");
    expect(subHeaders).toHaveLength(2);
    expect(screen.queryByRole("columnheader", { name: "Tháng 11" })).toBeNull();
  });

  it("dòng đầu tổ: tên tổ, Trưởng tổ: <tên>, số nhân viên, tổng tháng này và mũi tên so với tháng trước", () => {
    renderTable();
    const headerRow = screen.getByRole("row", { name: /Tổ 1/ });
    expect(within(headerRow).getByText(/Trưởng tổ: Trần Văn Minh/)).toBeTruthy();
    expect(within(headerRow).getByText(/1 nhân viên/)).toBeTruthy();
    // Tổ 1 tháng này 10 / 12,5; tháng trước 70 / 87,5 của báo cáo (không phải cộng dòng con).
    expect(within(headerRow).getByText("10")).toBeTruthy();
    expect(within(headerRow).getByText("12,5")).toBeTruthy();
    expect(within(headerRow).queryByText("70")).toBeNull();
    expect(within(headerRow).queryByText("87,5")).toBeNull();
    expect(within(headerRow).getByLabelText("Giảm 60 tờ")).toBeTruthy();
    expect(within(headerRow).getByLabelText("Giảm 75,0 điểm")).toBeTruthy();
  });

  it("dòng nhân viên: badge Trưởng tổ cho lead, alias trong ngoặc, vào tổ từ đúng nhãn", () => {
    renderTable();
    const minhCell = screen.getByRole("button", { name: "Trần Văn Minh" }).closest("td");
    expect(within(minhCell).getByText("Trưởng tổ")).toBeTruthy();
    const huongCell = screen.getByRole("button", { name: "Nguyễn Thị Hương" }).closest("td");
    expect(huongCell.textContent).toContain("(Huong NT)");
    const huongRow = huongCell.closest("tr");
    expect(within(huongRow).getByText("01/12/2026")).toBeTruthy();
    const minhRow = minhCell.closest("tr");
    expect(within(minhRow).getByText("Từ đầu")).toBeTruthy();
  });

  it("link MST và link số liệu tháng này đúng href của 6.2", () => {
    renderTable();
    const minhRow = screen.getByRole("button", { name: "Trần Văn Minh" }).closest("tr");
    const mstLink = within(minhRow).getByRole("link", { name: "2" });
    expect(mstLink.getAttribute("href")).toBe(`?tab=mst-hq&mstTab=mst&staff=${encodeURIComponent("Trần Văn Minh")}`);
    const declLink = within(minhRow).getByRole("link", { name: "10" });
    expect(declLink.getAttribute("href")).toBe(`?tab=reports&view=staff&q=${encodeURIComponent("Trần Văn Minh")}`);
    // Số tháng trước không còn hiện thành cột; chỉ còn trong title của ô tháng này.
    expect(within(minhRow).queryByRole("link", { name: "40" })).toBeNull();
    expect(within(minhRow).queryByText("40")).toBeNull();
    const declsCell = within(minhRow).getByRole("link", { name: "10" }).closest("td");
    const kpiCell = within(minhRow).getByRole("link", { name: "12,5" }).closest("td");
    expect(declsCell.getAttribute("title")).toBe("Tháng 12: 10 tờ khai\nTháng 11: 40 tờ khai\nGiảm 30 tờ so với tháng 11");
    expect(kpiCell.getAttribute("title")).toBe("Tháng 12: 12,5 điểm\nTháng 11: 51,0 điểm\nGiảm 38,5 điểm so với tháng 11");
    expect(within(minhRow).getByLabelText("Giảm 30 tờ")).toBeTruthy();
    expect(within(minhRow).getByLabelText("Giảm 38,5 điểm")).toBeTruthy();
  });

  it("người không đổi số so với tháng trước: gạch ngang, không mũi tên", () => {
    renderTable();
    const lanRow = screen.getByRole("button", { name: "Lan" }).closest("tr");
    expect(within(lanRow).getByLabelText("Không đổi số tờ")).toBeTruthy();
    expect(within(lanRow).getByLabelText("Không đổi số điểm")).toBeTruthy();
  });

  it("ghi chú bị cắt nhưng có đầy đủ trong title", () => {
    renderTable();
    const huongRow = screen.getByRole("button", { name: "Nguyễn Thị Hương" }).closest("tr");
    expect(within(huongRow).getByTitle("Phụ trách xuất")).toBeTruthy();
  });

  it("nhóm Đã nghỉ khi bật: ngày nghỉ, tổ cuối ở vị trí ghi chú, menu Cho đi làm lại", async () => {
    renderTable({ groups: makeGroups({ showDeparted: true }) });
    expect(screen.getByText("Đã nghỉ")).toBeTruthy();
    const baoRow = screen.getByRole("button", { name: "Bảo" }).closest("tr");
    expect(within(baoRow).getByText("Nghỉ từ 01/10/2026")).toBeTruthy();
    expect(within(baoRow).getByText("Tổ cuối: Tổ 1")).toBeTruthy();
    await userEvent.click(within(baoRow).getByRole("button", { name: "Thao tác với Bảo" }));
    expect(await screen.findByRole("menuitem", { name: "Cho đi làm lại" })).toBeTruthy();
  });

  it("menu tổ và menu nhân viên gọi onAction đúng loại", async () => {
    const onAction = vi.fn();
    renderTable({ onAction });
    const headerRow = screen.getByRole("row", { name: /Tổ 1/ });
    await userEvent.click(within(headerRow).getByRole("button", { name: /Thao tác/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Đổi tên tổ" }));
    expect(onAction).toHaveBeenCalledWith("teamRename", expect.objectContaining({ teamId: "team-t1" }));

    const minhRow = screen.getByRole("button", { name: "Trần Văn Minh" }).closest("tr");
    await userEvent.click(within(minhRow).getByRole("button", { name: "Thao tác với Trần Văn Minh" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Chuyển tổ" }));
    expect(onAction).toHaveBeenCalledWith("memberMove", expect.objectContaining({ id: "minh" }));
  });

  it("menu của lead có Bỏ trưởng tổ, của người thường có Đặt làm trưởng tổ", async () => {
    renderTable();
    const minhRow = screen.getByRole("button", { name: "Trần Văn Minh" }).closest("tr");
    await userEvent.click(within(minhRow).getByRole("button", { name: "Thao tác với Trần Văn Minh" }));
    expect(await screen.findByRole("menuitem", { name: "Bỏ trưởng tổ" })).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    const lanRow = screen.getByRole("button", { name: "Lan" }).closest("tr");
    await userEvent.click(within(lanRow).getByRole("button", { name: "Thao tác với Lan" }));
    expect(await screen.findByRole("menuitem", { name: "Đặt làm trưởng tổ" })).toBeTruthy();
  });

  it("canEdit false: không nút menu nào trong bảng", () => {
    renderTable({ canEdit: false });
    expect(screen.queryByRole("button", { name: /Thao tác/ })).toBeNull();
  });

  it("cột Tài khoản chỉ xuất hiện khi accountVisible", () => {
    const { unmount } = renderTable();
    expect(screen.queryByRole("columnheader", { name: "Tài khoản" })).toBeNull();
    unmount();
    renderTable({
      accountVisible: true,
      groups: makeGroups({ accountByMember: { minh: "minh.tv" } }),
    });
    expect(screen.getByRole("columnheader", { name: "Tài khoản" })).toBeTruthy();
    const minhRow = screen.getByRole("button", { name: "Trần Văn Minh" }).closest("tr");
    expect(within(minhRow).getByText("minh.tv")).toBeTruthy();
    const lanRow = screen.getByRole("button", { name: "Lan" }).closest("tr");
    expect(within(lanRow).getByText("Chưa có")).toBeTruthy();
    const accountCol = screen.getByTestId("team-roster-table").querySelectorAll("col")[5];
    expect(accountCol.className).toContain("w-36");
  });

  it("các cột có nét phân cách mờ, cột Nhân viên không có nét trái", () => {
    renderTable({
      accountVisible: true,
      groups: makeGroups({ accountByMember: { minh: "minh.tv" } }),
    });
    const memberHead = screen.getByRole("columnheader", { name: "Nhân viên" });
    expect(memberHead.className).not.toContain("border-l");
    for (const name of ["Vào tổ từ", "MST đang giữ", "Tháng 12", "Tờ khai", "Điểm", "Tài khoản", "Ghi chú"]) {
      expect(screen.getByRole("columnheader", { name }).className).toContain("border-l");
    }
    const minhRow = screen.getByRole("button", { name: "Trần Văn Minh" }).closest("tr");
    const cells = [...minhRow.querySelectorAll("td")];
    expect(cells[0].className).not.toContain("border-l");
    for (const cell of cells.slice(1)) {
      expect(cell.className).toContain("border-l");
    }
  });

  it("tháng trước lỗi: tháng này vẫn số thật, không hiện mũi tên", () => {
    renderTable({ groups: makeGroups({ prevStats: null }) });
    const minhRow = screen.getByRole("button", { name: "Trần Văn Minh" }).closest("tr");
    expect(within(minhRow).getByRole("link", { name: "10" })).toBeTruthy();
    expect(within(minhRow).queryByLabelText(/^(Tăng|Giảm) .+ (tờ|điểm)$|^Không đổi số (tờ|điểm)$/)).toBeNull();
  });

  it("bấm tên nhân viên gọi onAction openMember", () => {
    const onAction = vi.fn();
    renderTable({ onAction });
    fireEvent.click(screen.getByRole("button", { name: "Trần Văn Minh" }));
    expect(onAction).toHaveBeenCalledWith("openMember", expect.objectContaining({ id: "minh" }));
  });
});


describe("TeamRosterTable — nhóm quản lý (design 5.1)", () => {
  const R_MANAGER = {
    ...R,
    teams: [
      { id: "team-bql", name: "Ban quản lý", kind: "management", members: [{ id: "son", name: "Phạm Văn Sơn" }] },
      ...R.teams,
    ],
    memberships: [...R.memberships, { memberId: "son", teamId: "team-bql", from: null, to: null }],
  };
  const renderManagerTable = (props = {}) =>
    render(
      <TeamRosterTable
        groups={makeGroups({ roster: R_MANAGER })}
        months={{ prev: 11, cur: 12 }}
        accountVisible={false}
        canEdit
        onAction={() => {}}
        {...props}
      />,
    );

  it("dòng đầu nhóm quản lý: đứng đầu bảng, badge Quản lý, câu Chỉ đếm số tờ, không tính điểm", () => {
    renderManagerTable();
    const table = screen.getByTestId("team-roster-table");
    const firstBodyRow = table.querySelector("tbody tr");
    expect(firstBodyRow.textContent).toContain("Ban quản lý");
    const headerRow = screen.getByRole("row", { name: /Ban quản lý/ });
    expect(within(headerRow).getByText("Quản lý")).toBeTruthy();
    expect(within(headerRow).getByText("Chỉ đếm số tờ, không tính điểm")).toBeTruthy();
  });

  it("nhóm quản lý không có Trưởng tổ hay nút Chọn trưởng tổ", () => {
    renderManagerTable();
    const headerRow = screen.getByRole("row", { name: /Ban quản lý/ });
    expect(within(headerRow).queryByText(/Trưởng tổ:/)).toBeNull();
    expect(within(headerRow).queryByRole("button", { name: "Chọn trưởng tổ" })).toBeNull();
  });

  it("dòng nhân viên của nhóm quản lý: badge Quản lý và các ô điểm là — có title giải thích", () => {
    renderManagerTable();
    const sonRow = screen.getByRole("button", { name: "Phạm Văn Sơn" }).closest("tr");
    expect(within(sonRow).getByText("Quản lý")).toBeTruthy();
    const dashes = within(sonRow).getAllByTitle("Quản lý: chỉ đếm số tờ");
    expect(dashes).toHaveLength(2);
    for (const dash of dashes) expect(dash.textContent).toBe("—");
  });

  it("dòng nhân viên tổ thường không có badge Quản lý", () => {
    renderManagerTable();
    const minhRow = screen.getByRole("button", { name: "Trần Văn Minh" }).closest("tr");
    expect(within(minhRow).queryByText("Quản lý")).toBeNull();
  });

  it("menu của nhóm quản lý chỉ có Thêm nhân viên, Đổi tên, Xóa", async () => {
    renderManagerTable();
    const headerRow = screen.getByRole("row", { name: /Ban quản lý/ });
    await userEvent.click(within(headerRow).getByRole("button", { name: /Thao tác/ }));
    await screen.findByRole("menuitem", { name: "Đổi tên tổ" });
    const labels = screen.getAllByRole("menuitem").map((item) => item.textContent);
    expect(labels).toEqual(["Thêm nhân viên vào tổ này", "Đổi tên tổ", "Xóa tổ"]);
  });
});
