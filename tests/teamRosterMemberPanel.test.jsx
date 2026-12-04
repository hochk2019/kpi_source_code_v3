import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import TeamRosterPage from "@/components/team-roster/TeamRosterPage.jsx";

// Test C7 theo design 6.3: click ten mo panel va dat member vao URL; tai lai voi param mo lai
// panel; periods moi nhat truoc voi cau cua 6.3; hai dong Hai thang gan nhat; link bao cao/MST;
// nut footer chi cho editor va mo dung dialog C4-C6; Escape dong va tra focus ve nut ten.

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
    { id: "team-t1", name: "Tổ 1", members: [] },
    {
      id: "team-t2",
      name: "Tổ 2",
      leadMemberId: "huong",
      members: [
        { id: "huong", name: "Nguyễn Thị Hương", aliases: ["huong nt"], notes: "Ghi chú H" },
        { id: "lan", name: "Lan" },
      ],
    },
  ],
  formerTeams: [],
  departed: [],
  memberships: [
    { memberId: "huong", teamId: "team-t1", from: null, to: "2026-09-30" },
    { memberId: "huong", teamId: "team-t2", from: "2026-10-01", to: null },
    { memberId: "lan", teamId: "team-t2", from: "2026-08-01", to: null },
  ],
};

const STATS = {
  staff: {
    list: [
      { name: "Nguyễn Thị Hương", stats: { decls: 5, kpi: 12.5 } },
      { name: "Lan", stats: { decls: 1, kpi: 2 } },
    ],
    byKey: new Map(),
  },
  teams: { list: [], byKey: new Map() },
};

const renderPage = async (canEdit = true, search = "") => {
  window.history.replaceState(null, "", `/${search}`);
  render(<TeamRosterPage canEdit={canEdit} />);
  await screen.findByRole("button", { name: "Nguyễn Thị Hương" });
};

beforeEach(() => {
  overviewResult.value = {
    roster: R,
    mstByMember: { huong: 3 },
    attention: { unknownStaff: [], departedWithMst: [], unknownMstStaff: [], teamsWithoutLead: [], membersWithoutAccount: [] },
    accountByMember: { huong: "huong.nt" },
    canEdit: true,
    today: "2026-12-03",
  };
  getOverviewMock.mockReset().mockImplementation(() => Promise.resolve(overviewResult.value));
  runCommandMock.mockReset().mockResolvedValue({ ok: true });
  previewMoveMock.mockReset().mockResolvedValue({ willChange: 0, skippedReviewed: 0 });
  toastMock.success.mockReset();
  toastMock.error.mockReset();
  fetchReportingViewModel.mockReset().mockResolvedValue(STATS);
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

describe("team-roster C7: member panel", () => {
  it("click ten mo panel va dat member vao URL; tai lai voi param mo lai panel", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Nguyễn Thị Hương" }));
    const panel = await screen.findByRole("dialog");
    expect(within(panel).getByText("Thông tin")).toBeTruthy();
    expect(window.location.search).toContain("member=huong");
    cleanup();
    window.history.replaceState(null, "", "/?member=huong");
    render(<TeamRosterPage canEdit />);
    const reopened = await screen.findByRole("dialog");
    expect(within(reopened).getByText("Các tổ đã qua")).toBeTruthy();
  });

  it("cac to da qua moi nhat truoc voi cau cua 6.3", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Nguyễn Thị Hương" }));
    const panel = await screen.findByRole("dialog");
    const section = within(panel).getByText("Các tổ đã qua").parentElement;
    const text = section.textContent;
    expect(text).toContain("Tổ 2");
    expect(text).toContain("01/10/2026");
    expect(text).toContain("đến nay");
    expect(text).toContain("Tổ 1");
    expect(text).toContain("30/09/2026");
    expect(text.indexOf("Tổ 2")).toBeLessThan(text.indexOf("Tổ 1"));
  });

  it("hai dong Hai thang gan nhat dung cau va so lieu", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Nguyễn Thị Hương" }));
    const panel = await screen.findByRole("dialog");
    await waitFor(() => {
      expect(panel.textContent).toContain("Tháng 11");
    });
    expect(panel.textContent).toMatch(/Tháng 11: 5 tờ khai, 12[.,]5 điểm/);
    expect(panel.textContent).toMatch(/Tháng 12: 5 tờ khai, 12[.,]5 điểm/);
  });

  it("link mo bao cao va xem o gan mst dung href", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Nguyễn Thị Hương" }));
    const panel = await screen.findByRole("dialog");
    const report = within(panel).getByRole("link", { name: "Mở báo cáo" });
    expect(report.getAttribute("href")).toBe(`?tab=reports&view=staff&q=${encodeURIComponent("Nguyễn Thị Hương")}`);
    const mst = within(panel).getByRole("link", { name: "Xem ở Gán MST" });
    expect(mst.getAttribute("href")).toBe(`?tab=mst-hq&mstTab=mst&staff=${encodeURIComponent("Nguyễn Thị Hương")}`);
  });

  it("link Xem phieu diem nam duoi cac dong thang, href staff ten chinh, cung class link khac (design 5.10)", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Nguyễn Thị Hương" }));
    const panel = await screen.findByRole("dialog");
    const monthsSection = within(panel).getByText("Hai tháng gần nhất").closest("section");
    const link = within(monthsSection).getByRole("link", { name: "Xem phiếu điểm" });
    expect(link.getAttribute("href")).toBe(`?tab=adjustments&staff=${encodeURIComponent("Nguyễn Thị Hương")}`);
    const reportLink = within(monthsSection).getByRole("link", { name: "Mở báo cáo" });
    expect(link.className).toBe(reportLink.className);
  });

  it("footer chi cho editor va cac nut mo dung dialog", async () => {
    await renderPage(true);
    await userEvent.click(screen.getByRole("button", { name: "Nguyễn Thị Hương" }));
    const panel = await screen.findByRole("dialog");
    await userEvent.click(within(panel).getByRole("button", { name: "Sửa thông tin" }));
    expect((await screen.findAllByRole("dialog")).length).toBeGreaterThan(0);
    cleanup();

    await renderPage(false);
    await userEvent.click(screen.getByRole("button", { name: "Nguyễn Thị Hương" }));
    const guestPanel = await screen.findByRole("dialog");
    expect(within(guestPanel).queryByRole("button", { name: "Sửa thông tin" })).toBeNull();
    expect(within(guestPanel).queryByRole("button", { name: "Chuyển tổ" })).toBeNull();
  });

  it("escape dong panel va tra focus ve nut ten", async () => {
    await renderPage();
    const nameButton = screen.getByRole("button", { name: "Nguyễn Thị Hương" });
    await userEvent.click(nameButton);
    const panel = await screen.findByRole("dialog");
    expect(panel).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(window.location.search).not.toContain("member=");
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Nguyễn Thị Hương" }));
    });
  });
});
