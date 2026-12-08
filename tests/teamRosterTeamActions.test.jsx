import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import TeamRosterPage from "@/components/team-roster/TeamRosterPage.jsx";

// Test C3 theo design 4.1 + 6.6: moi dialog gui dung lenh kem revision cua overview; thanh cong
// thi toast cau 6.6, tai lai overview va refresh shared keys; loi server o lai trong dialog;
// roster_stale hien nut "Tai lai"; reorder gui du id cac to dang hoat dong.

const {
  overviewResult,
  getOverviewMock,
  runCommandMock,
  confirmMock,
  refreshSharedKeysMock,
  toastMock,
  fetchReportingViewModel,
} = vi.hoisted(() => ({
  overviewResult: { value: null },
  getOverviewMock: vi.fn(),
  runCommandMock: vi.fn(),
  confirmMock: vi.fn(),
  refreshSharedKeysMock: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
  fetchReportingViewModel: vi.fn(),
}));

vi.mock("../src/components/team-roster/teamRosterApi.js", () => ({
  createTeamRosterApi: () => ({
    getOverview: getOverviewMock,
    getHistory: vi.fn(),
    previewMove: vi.fn(),
    runCommand: runCommandMock,
  }),
}));

vi.mock("../packages/api-client/src/reportingClient.js", () => ({
  fetchReportingViewModel,
}));

vi.mock("@/shared/toast", () => ({ toast: toastMock }));

vi.mock("@/hooks/useAppDialog", () => ({
  useAppDialog: () => ({ confirm: confirmMock }),
}));

vi.mock("@/lib/storageClient.js", async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, refreshSharedKeys: refreshSharedKeysMock };
});

// Roster R cua design §3, revision 7, ngay 03/12/2026.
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
  formerTeams: [],
  departed: [],
  memberships: [
    { memberId: "huong", teamId: "team-t2", from: "2026-12-01", to: null },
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
  mstByMember: {},
  attention: emptyAttention,
  accountByMember: null,
  canEdit: true,
  today: "2026-12-03",
  ...overrides,
});

const EMPTY_STATS = { staff: { list: [], byKey: new Map() }, teams: { list: [], byKey: new Map() } };

const renderPage = async () => {
  render(<TeamRosterPage canEdit />);
  await screen.findByRole("button", { name: "Trần Văn Minh" });
};

const openTeamMenu = async (teamName) => {
  await userEvent.click(screen.getByRole("button", { name: `Thao tác với tổ ${teamName}` }));
};

beforeEach(() => {
  overviewResult.value = makeOverview();
  getOverviewMock.mockReset().mockImplementation(() => Promise.resolve(overviewResult.value));
  runCommandMock.mockReset().mockResolvedValue({ ok: true });
  confirmMock.mockReset().mockResolvedValue(true);
  refreshSharedKeysMock.mockReset().mockResolvedValue({});
  toastMock.success.mockReset();
  toastMock.error.mockReset();
  fetchReportingViewModel.mockReset().mockResolvedValue(EMPTY_STATS);
  window.history.replaceState(null, "", "/?tab=teams");
});

afterEach(() => {
  cleanup();
});

describe("TeamRosterPage — team actions (C3)", () => {
  it("Thêm tổ: gửi createTeam với revision 7, toast, tải lại overview và refresh shared keys", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Thêm tổ" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Tên tổ"), "Tổ 3");
    await userEvent.click(within(dialog).getByRole("button", { name: "Thêm tổ" }));

    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, { type: "createTeam", name: "Tổ 3" }),
    );
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith("Đã thêm Tổ 3.", { prefix: false }));
    await waitFor(() => expect(getOverviewMock.mock.calls.length).toBeGreaterThanOrEqual(2));
    expect(refreshSharedKeysMock).toHaveBeenCalledWith(
      expect.arrayContaining(["team_roster_v1", "mst_rows_v2", "mst_history_v1"]),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("Đổi tên tổ: gửi renameTeam đúng teamId, có câu lưu ý trong dialog", async () => {
    await renderPage();
    await openTeamMenu("Tổ 1");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Đổi tên tổ" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Tên mới sẽ thay tên cũ trên tờ khai, điểm cộng trừ và gán MST.")).toBeTruthy();

    const input = within(dialog).getByLabelText("Tên tổ");
    await userEvent.clear(input);
    await userEvent.type(input, "Tổ Một");
    await userEvent.click(within(dialog).getByRole("button", { name: "Đổi tên tổ" }));

    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, { type: "renameTeam", teamId: "team-t1", name: "Tổ Một" }),
    );
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith("Đã đổi tên tổ thành Tổ Một.", { prefix: false }));
  });

  it("Chọn trưởng tổ: radio gồm thành viên và Không có trưởng tổ, gửi setTeamLead", async () => {
    await renderPage();
    await openTeamMenu("Tổ 2");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Chọn trưởng tổ" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Trưởng tổ chỉ để hiển thị, không đổi quyền của tài khoản.")).toBeTruthy();
    expect(within(dialog).getByRole("radio", { name: "Nguyễn Thị Hương" })).toBeTruthy();
    expect(within(dialog).getByRole("radio", { name: "Không có trưởng tổ" })).toBeTruthy();

    await userEvent.click(within(dialog).getByRole("radio", { name: "Nguyễn Thị Hương" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Lưu trưởng tổ" }));

    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, { type: "setTeamLead", teamId: "team-t2", memberId: "huong" }),
    );
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith("Đã lưu trưởng tổ của Tổ 2.", { prefix: false }));
  });

  it("Chọn Không có trưởng tổ gửi memberId null", async () => {
    await renderPage();
    await openTeamMenu("Tổ 1");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Chọn trưởng tổ" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("radio", { name: "Không có trưởng tổ" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Lưu trưởng tổ" }));
    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, { type: "setTeamLead", teamId: "team-t1", memberId: null }),
    );
  });

  it("Xóa tổ: confirm destructive với câu 6.6 rồi gửi removeTeam", async () => {
    await renderPage();
    await openTeamMenu("Tổ 1");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Xóa tổ" }));

    await waitFor(() =>
      expect(confirmMock).toHaveBeenCalledWith(
        "Xóa Tổ 1? Lịch sử của tổ vẫn được giữ.",
        expect.objectContaining({ variant: "destructive" }),
      ),
    );
    await waitFor(() => expect(runCommandMock).toHaveBeenCalledWith(7, { type: "removeTeam", teamId: "team-t1" }));
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith("Đã xóa Tổ 1.", { prefix: false }));
  });

  it("lỗi máy chủ: câu lỗi ở lại trong dialog với role=alert, dialog không đóng", async () => {
    runCommandMock.mockRejectedValue({ status: 400, code: "bad_name", message: "Tên tổ đã tồn tại." });
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Thêm tổ" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Tên tổ"), "Tổ 1");
    await userEvent.click(within(dialog).getByRole("button", { name: "Thêm tổ" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Tên tổ đã tồn tại.");
    expect(screen.queryByRole("dialog")).toBeTruthy();
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it("roster_stale: dialog hiện nút Tải lại; bấm tải lại overview và dialog vẫn mở", async () => {
    runCommandMock.mockRejectedValue({
      status: 409,
      code: "roster_stale",
      message: "Tổ đội vừa được người khác sửa. Tải lại rồi thực hiện lại.",
    });
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Thêm tổ" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Tên tổ"), "Tổ 3");
    await userEvent.click(within(dialog).getByRole("button", { name: "Thêm tổ" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Tổ đội vừa được người khác sửa");
    const callsBefore = getOverviewMock.mock.calls.length;
    await userEvent.click(within(dialog).getByRole("button", { name: "Tải lại" }));
    await waitFor(() => expect(getOverviewMock.mock.calls.length).toBeGreaterThan(callsBefore));
    expect(screen.queryByRole("dialog")).toBeTruthy();
  });

  it("Đưa lên ở tổ đầu tiên bị vô hiệu; Đưa xuống gửi reorderTeams đủ id các tổ", async () => {
    await renderPage();
    await openTeamMenu("Tổ 1");
    const upItem = await screen.findByRole("menuitem", { name: "Đưa lên" });
    expect(upItem.getAttribute("aria-disabled")).toBe("true");
    await userEvent.keyboard("{Escape}");

    await openTeamMenu("Tổ 1");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Đưa xuống" }));
    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, { type: "reorderTeams", teamIds: ["team-t2", "team-t1"] }),
    );
  });

  it("Đặt làm trưởng tổ từ menu dòng nhân viên: lưu ngay không mở dialog", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Thao tác với Nguyễn Thị Hương" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Đặt làm trưởng tổ" }));

    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, { type: "setTeamLead", teamId: "team-t2", memberId: "huong" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith("Đã lưu trưởng tổ của Tổ 2.", { prefix: false }));
  });
});


describe("TeamRosterPage — tạo nhóm quản lý (design 5.1)", () => {
  it("chưa có nhóm quản lý: radio Loại hiện, chọn Nhóm quản lý điền sẵn Ban quản lý, lệnh có kind management", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Thêm tổ" }));
    const dialog = await screen.findByRole("dialog");

    const managementRadio = within(dialog).getByRole("radio", { name: "Nhóm quản lý" });
    expect(within(dialog).getByRole("radio", { name: "Tổ nhân viên" })).toBeTruthy();
    await userEvent.click(managementRadio);

    // Chọn loại quản lý khi tên còn trống thì điền sẵn "Ban quản lý".
    const nameInput = within(dialog).getByLabelText("Tên tổ");
    expect(nameInput.value).toBe("Ban quản lý");
    expect(within(dialog).getByText("Thành viên chỉ đếm số tờ, không tính điểm và không xếp hạng cùng các tổ.")).toBeTruthy();

    await userEvent.click(within(dialog).getByRole("button", { name: "Thêm tổ" }));
    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, { type: "createTeam", name: "Ban quản lý", kind: "management" }),
    );
  });

  it("chọn Tổ nhân viên (mặc định): lệnh không mang kind", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Thêm tổ" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Tên tổ"), "Tổ 3");
    await userEvent.click(within(dialog).getByRole("button", { name: "Thêm tổ" }));
    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, { type: "createTeam", name: "Tổ 3" }),
    );
  });

  it("đã có nhóm quản lý: không có radio Loại", async () => {
    overviewResult.value = makeOverview({
      roster: {
        ...R,
        teams: [
          { id: "team-bql", name: "Ban quản lý", kind: "management", members: [] },
          ...R.teams,
        ],
      },
    });
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Thêm tổ" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("radio", { name: "Nhóm quản lý" })).toBeNull();
    expect(within(dialog).queryByRole("radio", { name: "Tổ nhân viên" })).toBeNull();
  });
});
