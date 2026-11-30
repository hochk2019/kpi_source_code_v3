import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Mock đúng boundary: đọc overview/detail/preview/apply qua API của tab, ghi qua store, toast shared.
// Không mock component con để luồng panel -> preview -> dialog -> confirm chạy như thật.
const mocks = vi.hoisted(() => ({
  getOverview: vi.fn(),
  getDetail: vi.fn(),
  previewReapply: vi.fn(),
  applyReapply: vi.fn(),
  applyMstChanges: vi.fn(),
  saveHQAgencyRow: vi.fn(),
  getTeamRoster: vi.fn(),
  subscribeTeamRoster: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

vi.mock("@/components/mst-periods/mstPeriodsApi.js", () => ({
  createMstPeriodsApi: () => ({
    getOverview: mocks.getOverview,
    getDetail: mocks.getDetail,
    previewReapply: mocks.previewReapply,
    applyReapply: mocks.applyReapply,
  }),
}));

vi.mock("@/lib/store.js", () => ({
  applyMstChanges: mocks.applyMstChanges,
  saveHQAgencyRow: mocks.saveHQAgencyRow,
  getTeamRoster: mocks.getTeamRoster,
  subscribeTeamRoster: mocks.subscribeTeamRoster,
  MST_KEY: "mst_rows_v2",
  MST_HISTORY_KEY: "mst_history_v1",
}));

vi.mock("@/shared/toast", () => ({ toast: mocks.toast }));
vi.unmock("@/hooks/useAppDialog.tsx");

import { AppDialogProvider } from "@/hooks/useAppDialog";
import MstPeriodsTab from "@/components/mst-periods/MstPeriodsTab.jsx";

const ROSTER = {
  version: 1,
  teams: [
    {
      id: "team-1",
      name: "Tổ 1",
      members: [
        { id: "mem-1", name: "Nguyễn Thị Hương" },
        { id: "mem-2", name: "Trần Văn Minh" },
      ],
    },
    {
      id: "team-2",
      name: "Tổ 2",
      members: [
        { id: "mem-3", name: "Lê Thị Mai" },
        { id: "mem-4", name: "Phạm Quốc Bảo" },
      ],
    },
  ],
};

const MST = "0101234567";

const ASSIGNED_ITEM = {
  mst: MST,
  company: "Công ty Playwright",
  state: "assigned",
  missing: null,
  current: {
    effective_from: "2026-01-01",
    effective_to: "",
    person_import: "Nguyễn Thị Hương",
    person_export: "Trần Văn Minh",
    team: "Tổ 1",
  },
  latest: {
    effective_from: "2026-01-01",
    effective_to: "",
    person_import: "Nguyễn Thị Hương",
    person_export: "Trần Văn Minh",
    team: "Tổ 1",
  },
  periodCount: 1,
  origin: "manual",
  lastChangedAt: "2026-11-20T08:00:00.000Z",
  lastChangedBy: "admin",
  agency: { agents: ["Đại lý A"], company: "Công ty Playwright" },
  declarations: { total: 12, unassigned: 0, firstDate: "2026-01-05", lastDate: "2026-11-20" },
};

const ASSIGNED_DETAIL = {
  mst: MST,
  company: ASSIGNED_ITEM.company,
  state: "assigned",
  missing: null,
  periods: [
    {
      mst: MST,
      company: ASSIGNED_ITEM.company,
      person_import: "Nguyễn Thị Hương",
      person_export: "Trần Văn Minh",
      team: "Tổ 1",
      effective_from: "2026-01-01",
      effective_to: "",
      status: "assigned",
      origin: "manual",
      declarations: { total: 12, unassigned: 0, mismatch: 0 },
    },
  ],
  gaps: [],
  agency: ASSIGNED_ITEM.agency,
  suggested: { agency: null, company: ASSIGNED_ITEM.company },
  history: [],
};

const PREVIEW_6 = {
  total: 40,
  willChange: 6,
  unchanged: 30,
  skippedNoAssignee: 2,
  skippedReviewed: 1,
  skippedManual: 1,
  samples: [
    {
      so_tk: "105123456780",
      date: "2026-07-20",
      isExport: false,
      currentStaff: "Nguyễn Thị Hương",
      nextStaff: "Lê Thị Mai",
      currentTeam: "Tổ 1",
      nextTeam: "Tổ 2",
    },
    {
      so_tk: "305987654321",
      date: "2026-07-21",
      isExport: true,
      currentStaff: "",
      nextStaff: "Trần Văn Minh",
      currentTeam: "",
      nextTeam: "Tổ 1",
    },
  ],
};

const PREVIEW_0 = {
  total: 40,
  willChange: 0,
  unchanged: 40,
  skippedNoAssignee: 0,
  skippedReviewed: 0,
  skippedManual: 0,
  samples: [],
};

const buildOverview = () => ({
  items: [ASSIGNED_ITEM],
  counts: { total: 1, assigned: 1, partial: 0, pending: 0, expired: 0, conflict: 0 },
  unassignedDeclarations: 0,
  unknownTaxCodes: 0,
  today: "2026-11-28",
});

const setUrl = (url) => {
  window.history.replaceState({}, "", url);
};

beforeEach(() => {
  setUrl("/?tab=mst-hq");
  vi.clearAllMocks();
  mocks.getOverview.mockResolvedValue(buildOverview());
  mocks.getDetail.mockResolvedValue(structuredClone(ASSIGNED_DETAIL));
  mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_0));
  mocks.applyReapply.mockResolvedValue({ changed: 0 });
  mocks.applyMstChanges.mockResolvedValue({ rows: [] });
  mocks.saveHQAgencyRow.mockResolvedValue({ ok: true });
  mocks.getTeamRoster.mockReturnValue(ROSTER);
  mocks.subscribeTeamRoster.mockReturnValue(() => {});
});

afterEach(cleanup);

const renderTab = (props = {}) =>
  render(
    <AppDialogProvider>
      <MstPeriodsTab currentUser={{ username: "admin" }} canEdit {...props} />
    </AppDialogProvider>,
  );

const waitForRows = async () => {
  await waitFor(() => {
    expect(screen.getByRole("row", { name: new RegExp(MST) })).toBeTruthy();
  });
};

const chooseStaff = async (user, dialog, label, name) => {
  await user.click(within(dialog).getByRole("combobox", { name: label }));
  await user.click(await screen.findByRole("option", { name: new RegExp(name) }));
};

const REAPPLY_DIALOG_NAME = "Áp dụng lại cho tờ khai";

const findReapplyDialog = () => screen.findByRole("dialog", { name: REAPPLY_DIALOG_NAME });

const openPanel = async (user) => {
  await user.click(screen.getByRole("row", { name: new RegExp(MST) }));
  const panel = await screen.findByRole("dialog", { name: new RegExp(MST) });
  await within(panel).findByText("01/01/2026 → nay");
  return panel;
};

const openReapplyFromPanel = async (user) => {
  const panel = await openPanel(user);
  fireEvent.click(within(panel).getByRole("button", { name: REAPPLY_DIALOG_NAME }));
  return findReapplyDialog();
};

/** Chuyển giao MST từ 01/07/2026 sang Lê Thị Mai qua row action; trả về sau khi batch đã được gọi. */
const saveHandover = async (user) => {
  const row = screen.getByRole("row", { name: new RegExp(MST) });
  await user.click(within(row).getByRole("button", { name: "Chuyển giao" }));
  const dialog = await screen.findByRole("dialog", { name: `Chuyển giao MST ${MST}` });
  fireEvent.change(within(dialog).getByLabelText("Ngày áp dụng"), { target: { value: "2026-07-01" } });
  await chooseStaff(user, dialog, "Phụ trách nhập", "Lê Thị Mai");
  await user.click(within(dialog).getByRole("button", { name: "Chuyển giao" }));
  await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
};

describe("ReapplyDialog — áp dụng lại cho tờ khai (D5)", () => {
  it("lưu chuyển giao đổi người, preview willChange 6 → dialog mở với câu đếm và bảng mẫu", async () => {
    const user = userEvent.setup();
    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_6));
    renderTab();
    await waitForRows();

    await saveHandover(user);

    const dialog = await findReapplyDialog();
    expect(mocks.previewReapply).toHaveBeenCalledWith(expect.objectContaining({ msts: [MST] }));
    expect(
      within(dialog).getByText("6 tờ khai đang ghi người phụ trách khác với giai đoạn."),
    ).toBeTruthy();

    // Bảng mẫu: đủ 4 cột của design 6.4 và một dòng mẫu đúng ngày dd/mm/yyyy.
    for (const column of ["Số tờ khai", "Ngày", "Đang ghi", "Sẽ đổi thành"]) {
      expect(within(dialog).getByRole("columnheader", { name: column })).toBeTruthy();
    }
    const sampleRow = within(dialog).getByRole("row", { name: /105123456780/ });
    expect(sampleRow.textContent).toContain("20/07/2026");
    expect(sampleRow.textContent).toContain("Nguyễn Thị Hương");
    expect(sampleRow.textContent).toContain("Lê Thị Mai");

    expect(within(dialog).getByRole("button", { name: "Áp dụng lại cho 6 tờ khai" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Để nguyên" })).toBeTruthy();
  });

  it("preview willChange 0 sau khi lưu → không mở dialog", async () => {
    const user = userEvent.setup();
    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_0));
    renderTab();
    await waitForRows();

    await saveHandover(user);

    await waitFor(() => expect(mocks.previewReapply).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith(`Đã chuyển giao MST ${MST}`, { prefix: false }),
    );
    expect(screen.queryByRole("dialog", { name: REAPPLY_DIALOG_NAME })).toBeNull();
  });

  it("lưu Sửa giai đoạn cũng xem trước lại: willChange 6 → dialog mở", async () => {
    const user = userEvent.setup();
    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_6));
    renderTab();
    await waitForRows();

    const panel = await openPanel(user);
    fireEvent.click(within(panel).getByRole("button", { name: "Sửa giai đoạn" }));
    const editDialog = await screen.findByRole("dialog", { name: "Sửa giai đoạn" });
    await chooseStaff(user, editDialog, "Phụ trách xuất", "Lê Thị Mai");
    await user.click(within(editDialog).getByRole("button", { name: "Lưu giai đoạn" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    const dialog = await findReapplyDialog();
    expect(
      within(dialog).getByText("6 tờ khai đang ghi người phụ trách khác với giai đoạn."),
    ).toBeTruthy();
    expect(mocks.previewReapply).toHaveBeenCalledWith(expect.objectContaining({ msts: [MST] }));
  });

  it("action trong panel với willChange 0 → dialog nói tờ khai đã khớp, không nút áp dụng", async () => {
    const user = userEvent.setup();
    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_0));
    renderTab();
    await waitForRows();

    const dialog = await openReapplyFromPanel(user);

    expect(within(dialog).getByText("Tờ khai đã khớp với giai đoạn.")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Để nguyên" })).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: /Áp dụng lại cho \d+ tờ khai/ })).toBeNull();
  });

  it("skipped counts 1, 2, 3 → câu Không đổi đúng thứ tự đã duyệt/đã sửa tay/ngoài giai đoạn", async () => {
    const user = userEvent.setup();
    mocks.previewReapply.mockResolvedValue({
      ...structuredClone(PREVIEW_6),
      skippedReviewed: 1,
      skippedManual: 2,
      skippedNoAssignee: 3,
    });
    renderTab();
    await waitForRows();

    const dialog = await openReapplyFromPanel(user);

    expect(within(dialog).getByText("Không đổi: 1 đã duyệt, 2 đã sửa tay, 3 ngoài giai đoạn.")).toBeTruthy();
  });

  it("xác nhận áp dụng → applyReapply với expectedWillChange 6, toast đúng số, detail tải lại", async () => {
    const user = userEvent.setup();
    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_6));
    mocks.applyReapply.mockResolvedValue({ changed: 6 });
    renderTab();
    await waitForRows();

    const dialog = await openReapplyFromPanel(user);
    const detailCallsBefore = mocks.getDetail.mock.calls.length;
    await user.click(within(dialog).getByRole("button", { name: "Áp dụng lại cho 6 tờ khai" }));

    await waitFor(() => expect(mocks.applyReapply).toHaveBeenCalledTimes(1));
    expect(mocks.applyReapply).toHaveBeenCalledWith(
      expect.objectContaining({ msts: [MST], expectedWillChange: 6 }),
    );
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith("Đã áp dụng lại cho 6 tờ khai", { prefix: false }),
    );
    await waitFor(() => expect(mocks.getDetail.mock.calls.length).toBeGreaterThan(detailCallsBefore));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: REAPPLY_DIALOG_NAME })).toBeNull();
    });
  });

  it("Để nguyên → đóng dialog, không gửi apply", async () => {
    const user = userEvent.setup();
    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_6));
    renderTab();
    await waitForRows();

    const dialog = await openReapplyFromPanel(user);
    await user.click(within(dialog).getByRole("button", { name: "Để nguyên" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: REAPPLY_DIALOG_NAME })).toBeNull();
    });
    expect(mocks.applyReapply).not.toHaveBeenCalled();
    expect(mocks.toast.success).not.toHaveBeenCalled();
  });

  it("apply trả 409 reapply_stale → xem trước lại, hiện câu stale và nút theo preview mới", async () => {
    const user = userEvent.setup();
    mocks.previewReapply
      .mockResolvedValueOnce(structuredClone(PREVIEW_6))
      .mockResolvedValueOnce({ ...structuredClone(PREVIEW_6), willChange: 4 });
    mocks.applyReapply.mockRejectedValue(
      Object.assign(new Error("Dữ liệu đã thay đổi từ lúc xem trước. Xem lại rồi áp dụng."), {
        code: "reapply_stale",
        status: 409,
      }),
    );
    renderTab();
    await waitForRows();

    const dialog = await openReapplyFromPanel(user);
    await user.click(within(dialog).getByRole("button", { name: "Áp dụng lại cho 6 tờ khai" }));

    await waitFor(() => expect(mocks.previewReapply).toHaveBeenCalledTimes(2));
    expect(
      within(dialog).getByText("Dữ liệu đã thay đổi từ lúc xem trước. Xem lại rồi áp dụng."),
    ).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Áp dụng lại cho 4 tờ khai" })).toBeTruthy();
    expect(mocks.toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: REAPPLY_DIALOG_NAME })).toBeTruthy();
  });

  it("canEdit=false → panel không có action áp dụng lại", async () => {
    const user = userEvent.setup();
    renderTab({ canEdit: false });
    await waitForRows();

    const panel = await openPanel(user);

    expect(within(panel).queryByRole("button", { name: REAPPLY_DIALOG_NAME })).toBeNull();
  });
});
