import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import TeamRosterPage from "@/components/team-roster/TeamRosterPage.jsx";

// Bang test A3 cua tasks.md (spec team-roster-manager-dates): nut "Sua ngay" trong panel chi
// khi canEditDates; dialog sua ngay theo design 5.3 (preview 300ms, checkbox cap nhat to khai,
// luu lenh changePeriodStart/changeLeaveDate); preview_stale chay lai preview, dialog van mo.

const {
  overviewResult,
  getOverviewMock,
  runCommandMock,
  previewMoveMock,
  previewDateChangeMock,
  toastMock,
  fetchReportingViewModel,
} = vi.hoisted(() => ({
  overviewResult: { value: null },
  getOverviewMock: vi.fn(),
  runCommandMock: vi.fn(),
  previewMoveMock: vi.fn(),
  previewDateChangeMock: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
  fetchReportingViewModel: vi.fn(),
}));

vi.mock("../src/components/team-roster/teamRosterApi.js", () => ({
  createTeamRosterApi: () => ({
    getOverview: getOverviewMock,
    getHistory: vi.fn(),
    previewMove: previewMoveMock,
    previewDateChange: previewDateChangeMock,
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
    { id: "team-t2", name: "Tổ 2", members: [{ id: "huong", name: "Nguyễn Thị Hương", aliases: [], notes: "" }] },
  ],
  formerTeams: [],
  departed: [{ id: "bao", name: "Phạm Bảo", leftOn: "2026-10-01", lastTeamId: "team-t1" }],
  memberships: [
    { memberId: "huong", teamId: "team-t1", from: null, to: "2026-11-30" },
    { memberId: "huong", teamId: "team-t2", from: "2026-12-01", to: null },
    { memberId: "bao", teamId: "team-t1", from: null, to: "2026-09-30" },
  ],
};

const EMPTY_STATS = { staff: { list: [], byKey: new Map() }, teams: { list: [], byKey: new Map() } };

const renderPage = async ({ canEditDates = true, search = "" } = {}) => {
  overviewResult.value.canEditDates = canEditDates;
  window.history.replaceState(null, "", `/${search}`);
  render(<TeamRosterPage canEdit />);
  await screen.findByRole("button", { name: "Nguyễn Thị Hương" });
};

const openHuongPanel = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Nguyễn Thị Hương" }));
  await screen.findByRole("dialog");
};

// Panel va dialog sua ngay cung la role dialog: chon dialog chua tieu de mong doi.
const findEditDialog = async (title) => {
  await waitFor(() => {
    const dialogs = screen.getAllByRole("dialog");
    expect(dialogs.some((d) => within(d).queryByText(title))).toBe(true);
  });
  return screen.getAllByRole("dialog").find((d) => within(d).queryByText(title));
};

beforeEach(() => {
  overviewResult.value = {
    roster: R,
    mstByMember: {},
    attention: { unknownStaff: [], departedWithMst: [], unknownMstStaff: [], teamsWithoutLead: [], membersWithoutAccount: [] },
    accountByMember: null,
    canEdit: true,
    canEditDates: true,
    today: "2026-12-10",
  };
  getOverviewMock.mockReset().mockImplementation(() => Promise.resolve(overviewResult.value));
  runCommandMock.mockReset().mockResolvedValue({ ok: true });
  previewMoveMock.mockReset().mockResolvedValue({ willChange: 0, skippedReviewed: 0 });
  previewDateChangeMock.mockReset().mockResolvedValue({ willChange: 0, skippedReviewed: 0 });
  toastMock.success.mockReset();
  toastMock.error.mockReset();
  fetchReportingViewModel.mockReset().mockResolvedValue(EMPTY_STATS);
  window.history.replaceState(null, "", "/?tab=teams");
});

afterEach(() => {
  cleanup();
});

describe("TeamRosterPage — panel edit date buttons (A3)", () => {
  it("canEditDates false: không có nút Sửa ngày nào", async () => {
    await renderPage({ canEditDates: false });
    await openHuongPanel();
    expect(screen.queryByRole("button", { name: /Sửa ngày/ })).toBeNull();
  });

  it("canEditDates true: đúng một nút 'Sửa ngày 01/12/2026'", async () => {
    await renderPage();
    await openHuongPanel();
    const buttons = screen.queryAllByRole("button", { name: /Sửa ngày/ });
    expect(buttons.length).toBe(1);
    expect(screen.getByRole("button", { name: "Sửa ngày 01/12/2026" })).toBeTruthy();
  });

  it("bao đã nghỉ: dòng kết thúc '· nghỉ từ 01/10/2026' kèm nút sửa", async () => {
    await renderPage({ search: "?member=bao" });
    await screen.findByRole("dialog");
    expect(screen.getByText(/· nghỉ từ 01\/10\/2026/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sửa ngày 01/10/2026" })).toBeTruthy();
  });
});

describe("TeamRosterPage — edit period date dialog (A3)", () => {
  const openMoveDateDialog = async () => {
    await openHuongPanel();
    await userEvent.click(screen.getByRole("button", { name: "Sửa ngày 01/12/2026" }));
    return findEditDialog("Sửa ngày chuyển tổ");
  };

  it("gõ ngày mới: preview trả 3 tờ thì checkbox tích sẵn đúng câu và dòng giữ tờ đã rà soát", async () => {
    previewDateChangeMock.mockResolvedValue({
      willChange: 3,
      skippedReviewed: 1,
      fromDate: "2026-11-20",
      toDate: "2026-11-30",
      toTeam: "Tổ 2",
    });
    await renderPage();
    const dialog = await openMoveDateDialog();

    fireEvent.change(within(dialog).getByLabelText("Ngày đúng"), { target: { value: "2026-11-20" } });
    await waitFor(
      () => expect(previewDateChangeMock).toHaveBeenCalledWith({ memberId: "huong", from: "2026-12-01", newFrom: "2026-11-20" }),
      { timeout: 1500 },
    );

    const checkbox = await within(dialog).findByRole("checkbox", {
      name: "Cập nhật tổ trên 3 tờ khai từ 20/11/2026 đến 30/11/2026 thành Tổ 2",
    });
    expect(checkbox.checked).toBe(true);
    expect(within(dialog).getByText("Giữ nguyên 1 tờ đã rà soát.")).toBeTruthy();
  });

  it("lưu khi đang tích: lệnh changePeriodStart mang updateDeclarations true và expectedDeclarations 3", async () => {
    previewDateChangeMock.mockResolvedValue({
      willChange: 3,
      skippedReviewed: 1,
      fromDate: "2026-11-20",
      toDate: "2026-11-30",
      toTeam: "Tổ 2",
    });
    await renderPage();
    const dialog = await openMoveDateDialog();
    fireEvent.change(within(dialog).getByLabelText("Ngày đúng"), { target: { value: "2026-11-20" } });
    await within(dialog).findByRole("checkbox");

    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu ngày mới" }));
    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, {
        type: "changePeriodStart",
        memberId: "huong",
        from: "2026-12-01",
        newFrom: "2026-11-20",
        updateDeclarations: true,
        expectedDeclarations: 3,
      }),
    );
  });

  it("bỏ tích checkbox: lệnh không mang hai trường declarations", async () => {
    previewDateChangeMock.mockResolvedValue({
      willChange: 3,
      skippedReviewed: 0,
      fromDate: "2026-11-20",
      toDate: "2026-11-30",
      toTeam: "Tổ 2",
    });
    await renderPage();
    const dialog = await openMoveDateDialog();
    fireEvent.change(within(dialog).getByLabelText("Ngày đúng"), { target: { value: "2026-11-20" } });
    const checkbox = await within(dialog).findByRole("checkbox");
    fireEvent.click(checkbox);

    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu ngày mới" }));
    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, {
        type: "changePeriodStart",
        memberId: "huong",
        from: "2026-12-01",
        newFrom: "2026-11-20",
      }),
    );
  });

  it("dialog nghỉ: không gọi preview, lệnh changeLeaveDate", async () => {
    await renderPage({ search: "?member=bao" });
    await screen.findByRole("dialog");
    await userEvent.click(screen.getByRole("button", { name: "Sửa ngày 01/10/2026" }));
    const dialog = await findEditDialog("Sửa ngày nghỉ");

    fireEvent.change(within(dialog).getByLabelText("Ngày đúng"), { target: { value: "2026-09-15" } });
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(previewDateChangeMock).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu ngày mới" }));
    await waitFor(() =>
      expect(runCommandMock).toHaveBeenCalledWith(7, {
        type: "changeLeaveDate",
        memberId: "bao",
        leftOn: "2026-10-01",
        newLeftOn: "2026-09-15",
      }),
    );
  });

  it("ngày mới trùng ngày cũ: nút Lưu ngày mới bị khoá", async () => {
    await renderPage();
    const dialog = await openMoveDateDialog();
    const saveButton = within(dialog).getByRole("button", { name: "Lưu ngày mới" });
    expect(saveButton.disabled).toBe(true);

    fireEvent.change(within(dialog).getByLabelText("Ngày đúng"), { target: { value: "2026-12-01" } });
    expect(within(dialog).getByRole("button", { name: "Lưu ngày mới" }).disabled).toBe(true);
  });

  it("preview_stale: preview chạy lại và dialog vẫn mở", async () => {
    previewDateChangeMock.mockResolvedValue({
      willChange: 3,
      skippedReviewed: 0,
      fromDate: "2026-11-20",
      toDate: "2026-11-30",
      toTeam: "Tổ 2",
    });
    runCommandMock.mockRejectedValue({
      status: 409,
      code: "preview_stale",
      message: "Dữ liệu đã thay đổi từ lúc xem trước. Xem lại rồi thực hiện.",
    });
    await renderPage();
    const dialog = await openMoveDateDialog();
    fireEvent.change(within(dialog).getByLabelText("Ngày đúng"), { target: { value: "2026-11-20" } });
    await waitFor(() => expect(previewDateChangeMock).toHaveBeenCalledTimes(1), { timeout: 1500 });
    const callsBefore = previewDateChangeMock.mock.calls.length;

    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu ngày mới" }));
    await waitFor(() => expect(previewDateChangeMock.mock.calls.length).toBeGreaterThan(callsBefore), { timeout: 1500 });
    expect(screen.getAllByRole("dialog").some((d) => within(d).queryByText("Sửa ngày chuyển tổ"))).toBe(true);
  });
});
