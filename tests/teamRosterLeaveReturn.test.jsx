import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import TeamRosterPage from "@/components/team-roster/TeamRosterPage.jsx";

// Test C6 theo design 6.6 (Cho nghi / Cho di lam lai): cau MST va link Chi chuyen giao chi hien
// khi mstByMember > 0; cau tai khoan chi hien khi accountByMember co nguoi do; lenh leaveMember;
// ngay di lam lai co min = ngay nghi; lenh returnMember.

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
  departed: [{ id: "bao", name: "Bảo", leftOn: "2026-10-01", lastTeamId: "team-t1" }],
  memberships: [
    { memberId: "huong", teamId: "team-t2", from: "2026-12-01", to: null },
    { memberId: "lan", teamId: "team-t2", from: "2026-08-01", to: null },
  ],
};

const renderPage = async () => {
  render(<TeamRosterPage canEdit />);
  await screen.findByRole("button", { name: "Trần Văn Minh" });
};

const openLeaveDialog = async (memberName) => {
  await userEvent.click(screen.getByRole("button", { name: `Thao tác với ${memberName}` }));
  await userEvent.click(await screen.findByRole("menuitem", { name: "Cho nghỉ" }));
  return screen.findByRole("dialog");
};

const openReturnDialog = async () => {
  await userEvent.click(screen.getByRole("switch", { name: /Hiện người đã nghỉ/ }));
  await screen.findByText("Đã nghỉ");
  await userEvent.click(screen.getByRole("button", { name: "Thao tác với Bảo" }));
  await userEvent.click(await screen.findByRole("menuitem", { name: "Cho đi làm lại" }));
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
  fetchReportingViewModel.mockReset().mockResolvedValue({ staff: { list: [], byKey: new Map() }, teams: { list: [], byKey: new Map() } });
});

afterEach(cleanup);

describe("team-roster C6: cho nghi / di lam lai", () => {
  it("hien cau MST va link chuyen giao dung href khi nguoi do dang giu MST", async () => {
    overviewResult.value = { ...overviewResult.value, mstByMember: { huong: 2 } };
    await renderPage();
    const dialog = await openLeaveDialog("Nguyễn Thị Hương");
    expect(within(dialog).getByText(/Đang giữ 2 MST\./)).toBeTruthy();
    const link = within(dialog).getByRole("link", { name: "Chuyển giao ở Gán MST" });
    expect(link.getAttribute("href")).toBe(`?tab=mst-hq&mstTab=mst&staff=${encodeURIComponent("Nguyễn Thị Hương")}`);
  });

  it("khong hien cau MST khi nguoi do khong giu MST nao", async () => {
    await renderPage();
    const dialog = await openLeaveDialog("Nguyễn Thị Hương");
    expect(within(dialog).queryByText(/Đang giữ/)).toBeNull();
    expect(within(dialog).queryByRole("link", { name: "Chuyển giao ở Gán MST" })).toBeNull();
  });

  it("hien cau tai khoan chi khi accountByMember co nguoi do", async () => {
    overviewResult.value = { ...overviewResult.value, accountByMember: { huong: "huong.nt" } };
    await renderPage();
    const dialog = await openLeaveDialog("Nguyễn Thị Hương");
    expect(within(dialog).getByText(/Tài khoản huong\.nt vẫn đăng nhập được/)).toBeTruthy();
  });

  it("khong hien cau tai khoan khi accountByMember null", async () => {
    await renderPage();
    const dialog = await openLeaveDialog("Nguyễn Thị Hương");
    expect(within(dialog).queryByText(/Tài khoản/)).toBeNull();
  });

  it("gui lenh leaveMember voi ngay mac dinh la today", async () => {
    await renderPage();
    const dialog = await openLeaveDialog("Nguyễn Thị Hương");
    const dateInput = within(dialog).getByLabelText("Nghỉ từ ngày");
    expect(dateInput.getAttribute("max")).toBe("2026-12-03");
    expect(dateInput.value).toBe("03/12/2026");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cho nghỉ" }));
    await waitFor(() => {
      expect(runCommandMock).toHaveBeenCalledWith(7, { type: "leaveMember", memberId: "huong", from: "2026-12-03" });
    });
    await waitFor(() => {
      expect(toastMock.success).toHaveBeenCalledWith("Đã ghi nhận Nguyễn Thị Hương nghỉ từ 03/12/2026.", { prefix: false });
    });
  });

  it("dialog di lam lai co min = ngay nghi va gui lenh returnMember dung to", async () => {
    await renderPage();
    const dialog = await openReturnDialog();
    const dateInput = within(dialog).getByLabelText("Đi làm lại từ ngày");
    expect(dateInput.getAttribute("min")).toBe("2026-10-01");
    expect(dateInput.getAttribute("max")).toBe("2026-12-03");
    expect(dateInput.value).toBe("03/12/2026");
    fireEvent.change(within(dialog).getByLabelText("Tổ"), { target: { value: "team-t2" } });
    fireEvent.change(dateInput, { target: { value: "2026-12-01" } });
    await userEvent.click(within(dialog).getByRole("button", { name: "Cho đi làm lại" }));
    await waitFor(() => {
      expect(runCommandMock).toHaveBeenCalledWith(7, { type: "returnMember", memberId: "bao", teamId: "team-t2", from: "2026-12-01" });
    });
    await waitFor(() => {
      expect(toastMock.success).toHaveBeenCalledWith("Đã ghi nhận Bảo đi làm lại ở Tổ 2.", { prefix: false });
    });
  });
});
