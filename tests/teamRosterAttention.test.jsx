import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import TeamRosterPage from "@/components/team-roster/TeamRosterPage.jsx";

// Test C8 theo design 6.4: moi muc chi hien khi co dong; "Them vao to" mo member dialog voi ten
// dien san; "Gop vao nhan vien" gui updateMember voi aliases cu + ten; link dung href; viewer
// thay dong va link nhung khong thay nut; trong het thi "Không có gì cần xử lý."; panel qua URL.

const {
  overviewResult,
  getOverviewMock,
  getHistoryMock,
  runCommandMock,
  previewMoveMock,
  toastMock,
  fetchReportingViewModel,
} = vi.hoisted(() => ({
  overviewResult: { value: null },
  getOverviewMock: vi.fn(),
  getHistoryMock: vi.fn(),
  runCommandMock: vi.fn(),
  previewMoveMock: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
  fetchReportingViewModel: vi.fn(),
}));

vi.mock("../src/components/team-roster/teamRosterApi.js", () => ({
  createTeamRosterApi: () => ({
    getOverview: getOverviewMock,
    getHistory: getHistoryMock,
    previewMove: previewMoveMock,
    runCommand: runCommandMock,
  }),
}));

vi.mock("../packages/api-client/src/reportingClient.js", () => ({
  fetchReportingViewModel,
}));

vi.mock("@/shared/toast", () => ({ toast: toastMock }));

vi.mock("@/hooks/useAppDialog", () => ({
  useAppDialog: () => ({ confirm: vi.fn().mockResolvedValue(true) }),
}));

vi.mock("@/lib/storageClient.js", async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, refreshSharedKeys: vi.fn().mockResolvedValue({}) };
});

const R = {
  version: 1,
  revision: 7,
  teams: [
    { id: "team-t1", name: "Tổ 1", members: [{ id: "minh", name: "Trần Văn Minh", aliases: ["minh cu"] }] },
    {
      id: "team-t2",
      name: "Tổ 2",
      leadMemberId: "huong",
      members: [
        { id: "huong", name: "Nguyễn Thị Hương", aliases: ["huong nt"] },
        { id: "lan", name: "Lan" },
      ],
    },
  ],
  formerTeams: [],
  departed: [{ id: "bao", name: "Đỗ Ngọc Bảo", leftOn: "2026-10-31", lastTeamId: "team-t1", aliases: [] }],
  memberships: [],
  today: "2026-12-03",
};

const attentionFull = {
  unknownStaff: [{ name: "ACCEPT Tên Lạ", declarations: 12, lastDate: "2026-12-01" }],
  departedWithMst: [{ memberId: "bao", name: "Đỗ Ngọc Bảo", mst: 4 }],
  unknownMstStaff: [{ name: "Tên Lạ MST", mst: 2 }],
  teamsWithoutLead: [{ teamId: "team-t1", name: "Tổ 1" }],
  membersWithoutAccount: [{ memberId: "lan", name: "Lan" }],
};

const attentionEmpty = {
  unknownStaff: [],
  departedWithMst: [],
  unknownMstStaff: [],
  teamsWithoutLead: [],
  membersWithoutAccount: [],
};

const overview = (attention) => ({
  roster: R,
  revision: 7,
  today: "2026-12-03",
  canEdit: true,
  mstByMember: { bao: 4 },
  accountByMember: { minh: "minhtv", huong: "huongnt" },
  attention,
});

const renderPage = async () => {
  render(<TeamRosterPage canEdit />);
  await screen.findByRole("button", { name: "Trần Văn Minh" });
};

const openAttention = async (user) => {
  await user.click(screen.getByRole("button", { name: /Cần xử lý/ }));
  return screen.findByRole("dialog");
};

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  overviewResult.value = null;
  getOverviewMock.mockReset().mockImplementation(() => Promise.resolve(overview(attentionFull)));
  getHistoryMock.mockReset().mockResolvedValue({ events: [], nextBefore: null });
  previewMoveMock.mockReset();
  runCommandMock.mockReset().mockResolvedValue({ ok: true, revision: 8 });
  fetchReportingViewModel.mockReset().mockResolvedValue({ list: [], byKey: {} });
  Object.values(toastMock).forEach((fn) => fn.mockReset());
});

afterEach(() => cleanup());

describe("C8 attention panel", () => {
  it("mo bang nut tren strip, dat panel=attention vao URL; moi muc co dong deu hien", async () => {
    const user = userEvent.setup();
    await renderPage();
    const panel = await openAttention(user);
    expect(window.location.search).toContain("panel=attention");
    expect(within(panel).getByText("Tên trên tờ khai chưa thuộc tổ nào")).toBeTruthy();
    expect(within(panel).getByText("ACCEPT Tên Lạ: 12 tờ khai, gần nhất 01/12/2026")).toBeTruthy();
    expect(within(panel).getByText("MST của người đã nghỉ")).toBeTruthy();
    expect(within(panel).getByText("Đỗ Ngọc Bảo: 4 MST")).toBeTruthy();
    expect(within(panel).getByText("Tên trên Gán MST chưa thuộc tổ nào")).toBeTruthy();
    expect(within(panel).getByText("Tên Lạ MST: 2 MST")).toBeTruthy();
    expect(within(panel).getByText("Tổ chưa có trưởng tổ")).toBeTruthy();
    expect(within(panel).getByText("Tổ 1")).toBeTruthy();
    expect(within(panel).getByText("Nhân viên chưa có tài khoản")).toBeTruthy();
    expect(within(panel).getByText("Lan")).toBeTruthy();
  });

  it("muc trong thi an; trong het thi hien Không có gì cần xử lý.", async () => {
    getOverviewMock.mockImplementation(() => Promise.resolve(overview({
      ...attentionEmpty,
      teamsWithoutLead: [{ teamId: "team-t1", name: "Tổ 1" }],
    })));
    const user = userEvent.setup();
    await renderPage();
    const panel = await openAttention(user);
    expect(within(panel).queryByText("Tên trên tờ khai chưa thuộc tổ nào")).toBeNull();
    expect(within(panel).queryByText("MST của người đã nghỉ")).toBeNull();
    expect(within(panel).getByText("Tổ chưa có trưởng tổ")).toBeTruthy();

    cleanup();
    window.history.replaceState(null, "", "/?panel=attention");
    getOverviewMock.mockImplementation(() => Promise.resolve(overview(attentionEmpty)));
    render(<TeamRosterPage canEdit />);
    const panel2 = await screen.findByRole("dialog");
    expect(within(panel2).getByText("Không có gì cần xử lý.")).toBeTruthy();
  });

  it("link chuyen giao MST va trang tai khoan co href chinh xac", async () => {
    const user = userEvent.setup();
    await renderPage();
    const panel = await openAttention(user);
    const handover = within(panel).getByRole("link", { name: "Chuyển giao ở Gán MST" });
    expect(handover.getAttribute("href")).toBe("?tab=mst-hq&mstTab=mst&staff=%C4%90%E1%BB%97%20Ng%E1%BB%8Dc%20B%E1%BA%A3o");
    const accounts = within(panel).getByRole("link", { name: "Mở trang Tài khoản" });
    expect(accounts.getAttribute("href")).toBe("?tab=accounts");
  });

  it("Them vao to mo member dialog voi ten dien san", async () => {
    const user = userEvent.setup();
    await renderPage();
    const panel = await openAttention(user);
    const addButtons = within(panel).getAllByRole("button", { name: "Thêm vào tổ" });
    await user.click(addButtons[0]);
    const dialog = await screen.findByRole("dialog", { name: /Thêm nhân viên/ });
    expect(within(dialog).getByDisplayValue("ACCEPT Tên Lạ")).toBeTruthy();
  });

  it("Gop vao nhan vien gui updateMember voi aliases cu cong ten la", async () => {
    const user = userEvent.setup();
    await renderPage();
    const panel = await openAttention(user);
    const mergeButtons = within(panel).getAllByRole("button", { name: "Gộp vào nhân viên" });
    await user.click(mergeButtons[0]);
    const dialog = await screen.findByRole("dialog", { name: /Gộp/ });
    await user.selectOptions(within(dialog).getByLabelText("Nhân viên"), "minh");
    await user.click(within(dialog).getByRole("button", { name: "Gộp vào nhân viên" }));
    await waitFor(() => expect(runCommandMock).toHaveBeenCalled());
    const [revision, command] = runCommandMock.mock.calls[0];
    expect(revision).toBe(7);
    expect(command.type).toBe("updateMember");
    expect(command.memberId).toBe("minh");
    expect(command.aliases).toEqual(["minh cu", "ACCEPT Tên Lạ"]);
  });

  it("Chon truong to mo dialog chon truong to cua to do", async () => {
    const user = userEvent.setup();
    await renderPage();
    const panel = await openAttention(user);
    await user.click(within(panel).getByRole("button", { name: "Chọn trưởng tổ" }));
    const dialog = await screen.findByRole("dialog", { name: /trưởng tổ/i });
    expect(dialog).toBeTruthy();
  });

  it("viewer thay dong va link nhung khong thay nut hanh dong", async () => {
    render(<TeamRosterPage canEdit={false} />);
    await screen.findByRole("button", { name: "Trần Văn Minh" });
    const user = userEvent.setup();
    const panel = await openAttention(user);
    expect(within(panel).getByText("ACCEPT Tên Lạ: 12 tờ khai, gần nhất 01/12/2026")).toBeTruthy();
    expect(within(panel).getByRole("link", { name: "Chuyển giao ở Gán MST" })).toBeTruthy();
    expect(within(panel).queryByRole("button", { name: "Thêm vào tổ" })).toBeNull();
    expect(within(panel).queryByRole("button", { name: "Gộp vào nhân viên" })).toBeNull();
    expect(within(panel).queryByRole("button", { name: "Chọn trưởng tổ" })).toBeNull();
  });

  it("dong panel go panel khoi URL", async () => {
    const user = userEvent.setup();
    await renderPage();
    await openAttention(user);
    expect(window.location.search).toContain("panel=attention");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(window.location.search).not.toContain("panel=attention"));
  });
});
