import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import TeamRosterPage from "@/components/team-roster/TeamRosterPage.jsx";

// Test C8 theo design 6.5: lich su moi nhat truoc, moi dong gom cau eventText roi dong meta
// "<nguoi lam>, hh:mm dd/mm/yyyy"; "Xem thêm" tai trang tiep voi before; panel qua URL.

const {
  getOverviewMock,
  getHistoryMock,
  runCommandMock,
  previewMoveMock,
  toastMock,
  fetchReportingViewModel,
} = vi.hoisted(() => ({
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
  teams: [{ id: "team-t1", name: "Tổ 1", members: [{ id: "minh", name: "Trần Văn Minh" }] }],
  formerTeams: [],
  departed: [],
  memberships: [],
  today: "2026-12-03",
};

const overview = () => ({
  roster: R,
  revision: 7,
  today: "2026-12-03",
  canEdit: true,
  mstByMember: {},
  accountByMember: {},
  attention: { unknownStaff: [], departedWithMst: [], unknownMstStaff: [], teamsWithoutLead: [], membersWithoutAccount: [] },
});

const EVENTS_PAGE1 = {
  events: [
    {
      id: 102,
      type: "member_moved",
      payload: { name: "Hương", fromTeam: "Tổ 1", toTeam: "Tổ 2", from: "2026-12-01", declarations: 3 },
      actor: "lan",
      at: "2026-12-03T09:30:00",
    },
    {
      id: 101,
      type: "team_created",
      payload: { name: "Tổ 3" },
      actor: "lan",
      at: "2026-12-02T15:05:00",
    },
  ],
  nextBefore: 100,
};

const EVENTS_PAGE2 = {
  events: [
    {
      id: 100,
      type: "member_left",
      payload: { name: "Đỗ Ngọc Bảo", teamName: "Tổ 1", from: "2026-10-31" },
      actor: "lan",
      at: "2026-10-31T08:00:00",
    },
  ],
  nextBefore: null,
};

const renderPage = async () => {
  render(<TeamRosterPage canEdit />);
  await screen.findByRole("button", { name: "Trần Văn Minh" });
};

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  getOverviewMock.mockReset().mockImplementation(() => Promise.resolve(overview()));
  getHistoryMock.mockReset().mockImplementation(({ before } = {}) =>
    Promise.resolve(before === undefined || before === null ? EVENTS_PAGE1 : EVENTS_PAGE2),
  );
  previewMoveMock.mockReset();
  runCommandMock.mockReset().mockResolvedValue({ ok: true, revision: 8 });
  fetchReportingViewModel.mockReset().mockResolvedValue({ list: [], byKey: {} });
  Object.values(toastMock).forEach((fn) => fn.mockReset());
});

afterEach(() => cleanup());

describe("C8 history panel", () => {
  it("mo bang nut Lich su tren toolbar, dat panel=history vao URL, hien cau va dong meta", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Lịch sử" }));
    const panel = await screen.findByRole("dialog");
    expect(window.location.search).toContain("panel=history");
    expect(within(panel).getByText("Chuyển Hương từ Tổ 1 sang Tổ 2 từ 01/12/2026. Cập nhật tổ trên 3 tờ khai.")).toBeTruthy();
    expect(within(panel).getByText("lan, 09:30 03/12/2026")).toBeTruthy();
    expect(within(panel).getByText("Thêm tổ mới: Tổ 3.")).toBeTruthy();
    expect(within(panel).getByText("lan, 15:05 02/12/2026")).toBeTruthy();
  });

  it("tai lai voi panel=history thi mo san panel", async () => {
    window.history.replaceState(null, "", "/?panel=history");
    render(<TeamRosterPage canEdit />);
    const panel = await screen.findByRole("dialog");
    expect(within(panel).getByText("Thêm tổ mới: Tổ 3.")).toBeTruthy();
  });

  it("Xem them tai trang tiep voi before va noi vao duoi", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Lịch sử" }));
    const panel = await screen.findByRole("dialog");
    await user.click(within(panel).getByRole("button", { name: "Xem thêm" }));
    await waitFor(() => expect(getHistoryMock).toHaveBeenCalledWith({ before: 100 }));
    expect(await within(panel).findByText("Đỗ Ngọc Bảo (Tổ 1) nghỉ từ 31/10/2026.")).toBeTruthy();
    expect(within(panel).getByText("Thêm tổ mới: Tổ 3.")).toBeTruthy();
  });

  it("het trang thi khong con nut Xem them", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Lịch sử" }));
    const panel = await screen.findByRole("dialog");
    await user.click(within(panel).getByRole("button", { name: "Xem thêm" }));
    await within(panel).findByText("Đỗ Ngọc Bảo (Tổ 1) nghỉ từ 31/10/2026.");
    expect(within(panel).queryByRole("button", { name: "Xem thêm" })).toBeNull();
  });

  it("su kien khong biet hien cau mac dinh", async () => {
    getHistoryMock.mockImplementation(() => Promise.resolve({
      events: [{ id: 99, type: "something_new", payload: {}, actor: "he thong", at: "2026-12-01T07:00:00" }],
      nextBefore: null,
    }));
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Lịch sử" }));
    const panel = await screen.findByRole("dialog");
    expect(within(panel).getByText("Thay đổi khác.")).toBeTruthy();
  });
});
