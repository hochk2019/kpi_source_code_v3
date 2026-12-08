import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import TeamRosterPage from "@/components/team-roster/TeamRosterPage.jsx";

// Test C5 theo design 6.6 (Chuyen to): ngay mac dinh la today khong vuot qua; doi to hoac ngay
// goi previewMove mot lan sau 300ms (fake timers); checkbox chi hien khi willChange > 0, tich
// san; bo tich thi lenh khong mang updateDeclarations/expectedDeclarations; preview_stale chay
// lai preview va giu dialog mo; khong gui lenh khi preview dang chay.

const {
  overviewResult,
  getOverviewMock,
  runCommandMock,
  previewMoveMock,
  toastMock,
  fetchReportingViewModel,
} = vi.hoisted(() => ({
  overviewResult: { value: null },
  getOverviewMock: vi.fn(),
  runCommandMock: vi.fn(),
  previewMoveMock: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
  fetchReportingViewModel: vi.fn(),
}));

vi.mock("../src/components/team-roster/teamRosterApi.js", () => ({
  createTeamRosterApi: () => ({
    getOverview: getOverviewMock,
    getHistory: vi.fn(),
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
    { id: "team-t1", name: "Tổ 1", leadMemberId: "minh", members: [{ id: "minh", name: "Trần Văn Minh" }] },
    {
      id: "team-t2",
      name: "Tổ 2",
      members: [
        { id: "huong", name: "Nguyễn Thị Hương", aliases: [], notes: "" },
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

const EMPTY_STATS = { staff: { list: [], byKey: new Map() }, teams: { list: [], byKey: new Map() } };

const renderPage = async () => {
  render(<TeamRosterPage canEdit />);
  await screen.findByRole("button", { name: "Trần Văn Minh" });
};

const openMoveDialog = async (memberName) => {
  await userEvent.click(screen.getByRole("button", { name: `Thao tác với ${memberName}` }));
  await userEvent.click(await screen.findByRole("menuitem", { name: "Chuyển tổ" }));
  return screen.findByRole("dialog");
};

beforeEach(() => {
  overviewResult.value = {
    roster: R,
    mstByMember: {},
    attention: { unknownStaff: [], departedWithMst: [], unknownMstStaff: [], teamsWithoutLead: [], membersWithoutAccount: [] },
    accountByMember: null,
    canEdit: true,
    today: "2026-12-03",
  };
  getOverviewMock.mockReset().mockImplementation(() => Promise.resolve(overviewResult.value));
  runCommandMock.mockReset().mockResolvedValue({ ok: true });
  previewMoveMock.mockReset().mockResolvedValue({ willChange: 0, skippedReviewed: 0 });
  toastMock.success.mockReset();
  toastMock.error.mockReset();
  fetchReportingViewModel.mockReset().mockResolvedValue(EMPTY_STATS);
  window.history.replaceState(null, "", "/?tab=teams");
});

afterEach(() => {
  cleanup();
});

describe("TeamRosterPage — move member dialog (C5)", () => {
  it("ngày mặc định là today và không vượt quá today; preview chạy sau 300ms", async () => {
    await renderPage();
    const dialog = await openMoveDialog("Nguyễn Thị Hương");
    const dateInput = within(dialog).getByLabelText("Chuyển từ ngày");
    expect(dateInput.value).toBe("2026-12-03");
    expect(dateInput.getAttribute("max")).toBe("2026-12-03");

    await waitFor(() => expect(previewMoveMock).toHaveBeenCalledTimes(1), { timeout: 1500 });
    expect(previewMoveMock).toHaveBeenCalledWith({ memberId: "huong", toTeamId: "team-t1", from: "2026-12-03" });
  });

  it("select Tổ mới không có tổ hiện tại", async () => {
    await renderPage();
    const dialog = await openMoveDialog("Nguyễn Thị Hương");
    const select = within(dialog).getByLabelText("Tổ mới");
    const options = Array.from(select.querySelectorAll("option")).map((option) => option.value);
    expect(options).toEqual(["team-t1"]);
  });

  it("willChange 7: checkbox tích sẵn với số 7, lệnh mang updateDeclarations và expectedDeclarations", async () => {
    previewMoveMock.mockResolvedValue({ willChange: 7, skippedReviewed: 0 });
    await renderPage();
    const dialog = await openMoveDialog("Nguyễn Thị Hương");

    const checkbox = await within(dialog).findByRole("checkbox", { name: "Cập nhật tổ trên 7 tờ khai từ ngày này" });
    expect(checkbox.checked).toBe(true);

    fireEvent.click(within(dialog).getByRole("button", { name: "Chuyển tổ" }));
    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, {
        type: "moveMember",
        memberId: "huong",
        toTeamId: "team-t1",
        from: "2026-12-03",
        updateDeclarations: true,
        expectedDeclarations: 7,
      }),
    );
    await waitFor(() =>
      expect(toastMock.success).toHaveBeenCalledWith("Đã chuyển Nguyễn Thị Hương sang Tổ 1 từ 03/12/2026.", { prefix: false }),
    );
  });

  it("bỏ tích checkbox: lệnh không mang hai trường declarations", async () => {
    previewMoveMock.mockResolvedValue({ willChange: 7, skippedReviewed: 0 });
    await renderPage();
    const dialog = await openMoveDialog("Nguyễn Thị Hương");
    const checkbox = await within(dialog).findByRole("checkbox");
    fireEvent.click(checkbox);

    fireEvent.click(within(dialog).getByRole("button", { name: "Chuyển tổ" }));
    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, {
        type: "moveMember",
        memberId: "huong",
        toTeamId: "team-t1",
        from: "2026-12-03",
      }),
    );
  });

  it("willChange 0: không có checkbox", async () => {
    await renderPage();
    const dialog = await openMoveDialog("Nguyễn Thị Hương");
    await waitFor(() => expect(previewMoveMock).toHaveBeenCalledTimes(1), { timeout: 1500 });
    await waitFor(() => expect(within(dialog).queryByText(/Tờ khai trước ngày/)).toBeTruthy());
    expect(within(dialog).queryByRole("checkbox")).toBeNull();
  });

  it("skippedReviewed 2: hiện câu giữ nguyên tờ khai đã rà soát", async () => {
    previewMoveMock.mockResolvedValue({ willChange: 3, skippedReviewed: 2 });
    await renderPage();
    const dialog = await openMoveDialog("Nguyễn Thị Hương");
    expect(await within(dialog).findByText("Giữ nguyên 2 tờ khai đã rà soát.")).toBeTruthy();
  });

  it("trưởng tổ chuyển đi: hiện câu cảnh báo tổ sẽ chưa có trưởng tổ", async () => {
    await renderPage();
    const dialog = await openMoveDialog("Trần Văn Minh");
    expect(
      within(dialog).getByText("Trần Văn Minh đang là trưởng tổ của Tổ 1; tổ này sẽ chưa có trưởng tổ."),
    ).toBeTruthy();
  });

  it("preview_stale: chạy lại preview và giữ dialog mở", async () => {
    runCommandMock.mockRejectedValue({
      status: 409,
      code: "preview_stale",
      message: "Dữ liệu đã thay đổi từ lúc xem trước. Xem lại rồi thực hiện.",
    });
    await renderPage();
    const dialog = await openMoveDialog("Nguyễn Thị Hương");
    await waitFor(() => expect(previewMoveMock).toHaveBeenCalledTimes(1), { timeout: 1500 });
    const callsBefore = previewMoveMock.mock.calls.length;

    fireEvent.click(within(dialog).getByRole("button", { name: "Chuyển tổ" }));
    await waitFor(() => expect(previewMoveMock.mock.calls.length).toBeGreaterThan(callsBefore));
    expect(screen.queryByRole("dialog")).toBeTruthy();
  });

  it("đổi ngày chuyển: preview gọi lại với ngày mới sau debounce", async () => {
    await renderPage();
    const dialog = await openMoveDialog("Nguyễn Thị Hương");
    await waitFor(() => expect(previewMoveMock).toHaveBeenCalledTimes(1), { timeout: 1500 });

    fireEvent.change(within(dialog).getByLabelText("Chuyển từ ngày"), { target: { value: "2026-12-01" } });
    await waitFor(() => expect(previewMoveMock).toHaveBeenCalledTimes(2), { timeout: 1500 });
    expect(previewMoveMock).toHaveBeenLastCalledWith({ memberId: "huong", toTeamId: "team-t1", from: "2026-12-01" });
  });
});


describe("MoveMemberDialog — nhóm quản lý là đích đến (design 5.1)", () => {
  it("option của nhóm quản lý có hậu tố (quản lý), tổ thường không có", async () => {
    overviewResult.value = {
      roster: {
        ...R,
        teams: [
          { id: "team-bql", name: "Ban quản lý", kind: "management", members: [] },
          ...R.teams,
        ],
      },
      mstByMember: {},
      attention: { unknownStaff: [], departedWithMst: [], unknownMstStaff: [], teamsWithoutLead: [], membersWithoutAccount: [] },
      accountByMember: null,
      canEdit: true,
      today: "2026-12-03",
    };
    await renderPage();
    const dialog = await openMoveDialog("Trần Văn Minh");
    const select = within(dialog).getByLabelText(/Tổ/);
    const optionTexts = [...select.querySelectorAll("option")].map((option) => option.textContent);
    expect(optionTexts).toContain("Ban quản lý (quản lý)");
    expect(optionTexts).toContain("Tổ 2");
    expect(optionTexts.some((text) => text === "Tổ 2 (quản lý)")).toBe(false);
  });
});
