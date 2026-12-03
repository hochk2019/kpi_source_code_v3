import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import TeamRosterPage from "@/components/team-roster/TeamRosterPage.jsx";

// Test C4 theo design 6.6: them nhan vien gui addMember voi alias da trim va khong rong; menu to
// chon san team; sua chi gui truong thay doi; doi ten hien cau luu y ten cu; input alias thu 6
// khong them duoc; xoa confirm roi gui removeMember; member_in_use hien dung cau server.

const {
  overviewResult,
  getOverviewMock,
  runCommandMock,
  confirmMock,
  toastMock,
  fetchReportingViewModel,
} = vi.hoisted(() => ({
  overviewResult: { value: null },
  getOverviewMock: vi.fn(),
  runCommandMock: vi.fn(),
  confirmMock: vi.fn(),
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
  return { ...original, refreshSharedKeys: vi.fn().mockResolvedValue({}) };
});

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

const EMPTY_STATS = { staff: { list: [], byKey: new Map() }, teams: { list: [], byKey: new Map() } };

const renderPage = async () => {
  render(<TeamRosterPage canEdit />);
  await screen.findByRole("button", { name: "Trần Văn Minh" });
};

beforeEach(() => {
  overviewResult.value = {
    roster: R,
    mstByMember: {},
    attention: emptyAttention,
    accountByMember: null,
    canEdit: true,
    today: "2026-12-03",
  };
  getOverviewMock.mockReset().mockImplementation(() => Promise.resolve(overviewResult.value));
  runCommandMock.mockReset().mockResolvedValue({ ok: true });
  confirmMock.mockReset().mockResolvedValue(true);
  toastMock.success.mockReset();
  toastMock.error.mockReset();
  fetchReportingViewModel.mockReset().mockResolvedValue(EMPTY_STATS);
  window.history.replaceState(null, "", "/?tab=teams");
});

afterEach(() => {
  cleanup();
});

describe("TeamRosterPage — member dialog (C4)", () => {
  it("Thêm nhân viên: gửi addMember với aliases đã trim và bỏ alias rỗng", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Thêm nhân viên" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Họ tên"), "Phạm Thị Mai");
    await userEvent.selectOptions(within(dialog).getByLabelText("Tổ"), "team-t1");
    await userEvent.click(within(dialog).getByRole("button", { name: "Thêm tên gọi khác" }));
    const aliasInputs = within(dialog).getAllByLabelText(/^Tên gọi khác/);
    await userEvent.type(aliasInputs[0], "  Mai PT  ");
    await userEvent.type(aliasInputs[1], "   ");
    await userEvent.type(within(dialog).getByLabelText("Ghi chú"), "ghichu");
    await userEvent.click(within(dialog).getByRole("button", { name: "Thêm nhân viên" }));

    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, {
        type: "addMember",
        teamId: "team-t1",
        name: "Phạm Thị Mai",
        aliases: ["Mai PT"],
        notes: "ghichu",
      }),
    );
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith("Đã thêm Phạm Thị Mai vào Tổ 1.", { prefix: false }));
  });

  it("Thêm nhân viên vào tổ này: select chọn sẵn tổ đó", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Thao tác với tổ Tổ 2" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Thêm nhân viên vào tổ này" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Tổ").value).toBe("team-t2");
  });

  it("Sửa thông tin: chỉ gửi các trường thay đổi", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Thao tác với Nguyễn Thị Hương" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Sửa thông tin" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByLabelText("Tổ")).toBeNull();

    const notes = within(dialog).getByLabelText("Ghi chú");
    await userEvent.type(notes, "mới");
    await userEvent.click(within(dialog).getByRole("button", { name: "Lưu thông tin" }));

    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, { type: "updateMember", memberId: "huong", notes: "mới" }),
    );
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith("Đã lưu thông tin Nguyễn Thị Hương.", { prefix: false }));
  });

  it("đổi tên trong sửa thông tin hiện câu lưu ý tên cũ", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Thao tác với Nguyễn Thị Hương" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Sửa thông tin" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByText(/Tên cũ được giữ làm tên gọi khác/)).toBeNull();

    const nameInput = within(dialog).getByLabelText("Họ tên");
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Nguyễn Thị Hường");
    expect(within(dialog).getByText("Tên cũ được giữ làm tên gọi khác để tờ khai cũ vẫn tính cho người này.")).toBeTruthy();

    await userEvent.click(within(dialog).getByRole("button", { name: "Lưu thông tin" }));
    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, { type: "updateMember", memberId: "huong", name: "Nguyễn Thị Hường" }),
    );
  });

  it("input tên gọi khác thứ 6 không thêm được", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Thêm nhân viên" }));
    const dialog = await screen.findByRole("dialog");
    const addButton = () => within(dialog).queryByRole("button", { name: "Thêm tên gọi khác" });
    for (let index = 0; index < 6; index += 1) {
      if (addButton()) await userEvent.click(addButton());
    }
    expect(within(dialog).getAllByLabelText(/^Tên gọi khác/).length).toBeLessThanOrEqual(5);
    expect(addButton()).toBeNull();
  });

  it("Xóa nhân viên: confirm destructive rồi gửi removeMember", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Thao tác với Lan" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Xóa" }));

    await waitFor(() =>
      expect(confirmMock).toHaveBeenCalledWith(
        "Xóa hẳn Lan? Chỉ xóa được người chưa có tờ khai, MST hay tài khoản. Người đã có dữ liệu thì dùng “Cho nghỉ”.",
        expect.objectContaining({ variant: "destructive" }),
      ),
    );
    await waitFor(() => expect(runCommandMock).toHaveBeenCalledWith(7, { type: "removeMember", memberId: "lan" }));
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith("Đã xóa Lan.", { prefix: false }));
  });

  it("member_in_use: hiện đúng câu server trả về", async () => {
    runCommandMock.mockRejectedValue({
      status: 409,
      code: "member_in_use",
      message: "Lan đã có tờ khai nên không xóa được; dùng “Cho nghỉ”.",
    });
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Thao tác với Lan" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Xóa" }));

    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith("Lan đã có tờ khai nên không xóa được; dùng “Cho nghỉ”.", { prefix: false }),
    );
    expect(toastMock.success).not.toHaveBeenCalled();
  });
});
