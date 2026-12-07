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
  deleteHQAgencyRow: vi.fn(),
  reloadAgencyCatalog: vi.fn(),
  getHQAgencies: vi.fn(),
  getMSTMap: vi.fn(),
  getMSTHistoryEntries: vi.fn(),
  replaceMstRowsFromServer: vi.fn(),
  upsertHQAgencies: vi.fn(),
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
  deleteHQAgencyRow: mocks.deleteHQAgencyRow,
  getHQAgencies: mocks.getHQAgencies,
  getMSTMap: mocks.getMSTMap,
  getMSTHistoryEntries: mocks.getMSTHistoryEntries,
  replaceMstRowsFromServer: mocks.replaceMstRowsFromServer,
  upsertHQAgencies: mocks.upsertHQAgencies,
  getTeamRoster: mocks.getTeamRoster,
  subscribeTeamRoster: mocks.subscribeTeamRoster,
  MST_KEY: "mst_rows_v2",
  MST_HISTORY_KEY: "mst_history_v1",
  HQ_KEY: "hq_agencies_v1",
}));

vi.mock("@/components/hq-agency-catalog/useAgencyCatalog.js", () => ({
  useAgencyCatalog: () => ({
    items: [
      { id: "agency-a", label: "Đại lý A", shortName: "Đại lý A", fullName: "Công ty Đại lý A", taxCode: "0100000011", usageCount: 1 },
    ],
    loading: false,
    error: null,
    reload: mocks.reloadAgencyCatalog,
  }),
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

const MULTI_PERIOD_DETAIL = {
  ...ASSIGNED_DETAIL,
  periods: [
    ASSIGNED_DETAIL.periods[0],
    {
      ...ASSIGNED_DETAIL.periods[0],
      effective_from: "2025-06-01",
      effective_to: "2025-12-31",
      person_import: "Lê Thị Mai",
    },
    {
      ...ASSIGNED_DETAIL.periods[0],
      effective_from: "",
      effective_to: "2025-05-31",
      person_import: "Phạm Quốc Bảo",
    },
  ],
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
  mocks.getHQAgencies.mockReturnValue([]);
  mocks.getMSTMap.mockReturnValue({});
  mocks.getMSTHistoryEntries.mockReturnValue([]);
  mocks.replaceMstRowsFromServer.mockResolvedValue(undefined);
  mocks.upsertHQAgencies.mockResolvedValue({ ok: true });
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
    const handoverPreviewInput = mocks.previewReapply.mock.calls[0][0];
    expect(handoverPreviewInput).toMatchObject({ msts: [MST], from: "2026-07-01" });
    expect(handoverPreviewInput).not.toHaveProperty("to");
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
    fireEvent.change(within(editDialog).getByLabelText("Đến hết ngày"), { target: { value: "2026-10-31" } });
    await user.click(within(editDialog).getByRole("button", { name: "Lưu giai đoạn" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    const dialog = await findReapplyDialog();
    expect(
      within(dialog).getByText("6 tờ khai đang ghi người phụ trách khác với giai đoạn."),
    ).toBeTruthy();
    expect(mocks.previewReapply).toHaveBeenCalledWith(
      expect.objectContaining({ msts: [MST], from: "2026-01-01", to: "2026-10-31" }),
    );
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

  it("action tay hiện chọn giai đoạn mới nhất trước và mặc định giai đoạn đang chạy", async () => {
    const user = userEvent.setup();
    mocks.getDetail.mockResolvedValue(structuredClone(MULTI_PERIOD_DETAIL));
    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_0));
    renderTab();
    await waitForRows();

    const dialog = await openReapplyFromPanel(user);

    const select = within(dialog).getByLabelText("Giai đoạn áp dụng");
    const options = Array.from(select.querySelectorAll("option"));
    expect(options.map((option) => option.textContent)).toEqual([
      "01/01/2026 → nay",
      "01/06/2025 → 31/12/2025",
      "Từ đầu → 31/05/2025",
    ]);
    expect(options[0].selected).toBe(true);
    const previewInput = mocks.previewReapply.mock.calls[0][0];
    expect(previewInput).toMatchObject({ msts: [MST], from: "2026-01-01" });
    expect(previewInput).not.toHaveProperty("to");
  });

  it("đổi giai đoạn trong dialog → xem trước lại đúng biên và áp dụng cùng biên đó", async () => {
    const user = userEvent.setup();
    mocks.getDetail.mockResolvedValue(structuredClone(MULTI_PERIOD_DETAIL));
    mocks.previewReapply
      .mockResolvedValueOnce(structuredClone(PREVIEW_6))
      .mockResolvedValueOnce({ ...structuredClone(PREVIEW_6), willChange: 2 });
    mocks.applyReapply.mockResolvedValue({ changed: 2 });
    renderTab();
    await waitForRows();

    const dialog = await openReapplyFromPanel(user);
    const select = within(dialog).getByLabelText("Giai đoạn áp dụng");
    const options = Array.from(select.querySelectorAll("option"));
    fireEvent.change(select, { target: { value: options[1].value } });

    await waitFor(() => expect(mocks.previewReapply).toHaveBeenCalledTimes(2));
    expect(mocks.previewReapply.mock.calls[1][0]).toMatchObject({
      msts: [MST],
      from: "2025-06-01",
      to: "2025-12-31",
    });
    const applyButton = await within(dialog).findByRole("button", { name: "Áp dụng lại cho 2 tờ khai" });
    await user.click(applyButton);

    await waitFor(() => expect(mocks.applyReapply).toHaveBeenCalledTimes(1));
    expect(mocks.applyReapply.mock.calls[0][0]).toMatchObject({
      msts: [MST],
      from: "2025-06-01",
      to: "2025-12-31",
      expectedWillChange: 2,
    });
  });

  it("giai đoạn mở đầu bỏ biên from khi xem trước lại", async () => {
    const user = userEvent.setup();
    mocks.getDetail.mockResolvedValue(structuredClone(MULTI_PERIOD_DETAIL));
    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_0));
    renderTab();
    await waitForRows();

    const dialog = await openReapplyFromPanel(user);
    const select = within(dialog).getByLabelText("Giai đoạn áp dụng");
    const options = Array.from(select.querySelectorAll("option"));
    fireEvent.change(select, { target: { value: options[2].value } });

    await waitFor(() => expect(mocks.previewReapply).toHaveBeenCalledTimes(2));
    const previewInput = mocks.previewReapply.mock.calls[1][0];
    expect(previewInput).toMatchObject({ msts: [MST], to: "2025-05-31" });
    expect(previewInput).not.toHaveProperty("from");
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

  // ecus-operator-attribution C3 (design 5.6): thêm "N làm hộ đã chốt" khi số này khác 0.
  it("skippedOperatorDecision 1 → câu Không đổi có thêm 1 làm hộ đã chốt", async () => {
    const user = userEvent.setup();
    mocks.previewReapply.mockResolvedValue({
      ...structuredClone(PREVIEW_6),
      skippedReviewed: 0,
      skippedManual: 0,
      skippedNoAssignee: 0,
      skippedOperatorDecision: 1,
    });
    renderTab();
    await waitForRows();

    const dialog = await openReapplyFromPanel(user);

    expect(
      within(dialog).getByText("Không đổi: 0 đã duyệt, 0 đã sửa tay, 0 ngoài giai đoạn, 1 làm hộ đã chốt."),
    ).toBeTruthy();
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

  it("apply trả 409 reapply_stale → xem trước lại cùng biên giai đoạn, hiện câu stale và nút theo preview mới", async () => {
    const user = userEvent.setup();
    mocks.getDetail.mockResolvedValue(structuredClone(MULTI_PERIOD_DETAIL));
    mocks.previewReapply
      .mockResolvedValueOnce(structuredClone(PREVIEW_6))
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
    const select = within(dialog).getByLabelText("Giai đoạn áp dụng");
    const options = Array.from(select.querySelectorAll("option"));
    fireEvent.change(select, { target: { value: options[1].value } });
    await waitFor(() => expect(mocks.previewReapply).toHaveBeenCalledTimes(2));

    await user.click(within(dialog).getByRole("button", { name: "Áp dụng lại cho 6 tờ khai" }));

    await waitFor(() => expect(mocks.previewReapply).toHaveBeenCalledTimes(3));
    expect(mocks.applyReapply).toHaveBeenCalledWith(
      expect.objectContaining({
        msts: [MST],
        from: "2025-06-01",
        to: "2025-12-31",
        expectedWillChange: 6,
      }),
    );
    expect(mocks.previewReapply.mock.calls[2][0]).toMatchObject({
      msts: [MST],
      from: "2025-06-01",
      to: "2025-12-31",
    });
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

// Ca MST 2301030548: cả 20 tờ khai bị coi là "đã sửa tay" (màn hình gán cũ ghi manual_patch) nên
// dialog chỉ có "Để nguyên" và nói sai "đã khớp". Người dùng phải chủ động chọn ghi đè được.
describe("ReapplyDialog — ghi đè tờ khai đã sửa tay", () => {
  const PREVIEW_ALL_MANUAL = {
    total: 20,
    willChange: 0,
    unchanged: 0,
    skippedNoAssignee: 0,
    skippedReviewed: 0,
    skippedManual: 20,
    manualOverridden: 0,
    samples: [],
  };
  const PREVIEW_MANUAL_INCLUDED = {
    total: 20,
    willChange: 20,
    unchanged: 0,
    skippedNoAssignee: 0,
    skippedReviewed: 0,
    skippedManual: 0,
    manualOverridden: 20,
    samples: [
      {
        so_tk: "107000000010",
        date: "2026-11-20",
        isExport: false,
        currentStaff: "Nguyễn Thị Hương",
        nextStaff: "Lê Thị Mai",
        currentTeam: "Tổ 1",
        nextTeam: "Tổ 2",
        editedByHand: true,
      },
    ],
  };
  const OVERRIDE_LABEL = "Ghi đè cả 20 tờ khai đã sửa tay";

  it("willChange 0 nhưng có tờ bị bỏ qua → không nói 'đã khớp', nói rõ không có tờ nào được đổi", async () => {
    const user = userEvent.setup();
    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_ALL_MANUAL));
    renderTab();
    await waitForRows();

    const dialog = await openReapplyFromPanel(user);

    expect(within(dialog).queryByText("Tờ khai đã khớp với giai đoạn.")).toBeNull();
    expect(within(dialog).getByText("Chưa có tờ khai nào được đổi.")).toBeTruthy();
    expect(within(dialog).getByRole("checkbox", { name: OVERRIDE_LABEL }).checked).toBe(false);
  });

  it("không có tờ sửa tay → không hiện ô ghi đè", async () => {
    const user = userEvent.setup();
    mocks.previewReapply.mockResolvedValue({ ...structuredClone(PREVIEW_6), skippedManual: 0 });
    renderTab();
    await waitForRows();

    const dialog = await openReapplyFromPanel(user);

    expect(within(dialog).queryByRole("checkbox")).toBeNull();
  });

  it("tích ô ghi đè → xem trước lại với includeManual, hiện bảng mẫu có nhãn 'đã sửa tay' và nút áp dụng 20 tờ", async () => {
    const user = userEvent.setup();
    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_ALL_MANUAL));
    renderTab();
    await waitForRows();
    const dialog = await openReapplyFromPanel(user);

    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_MANUAL_INCLUDED));
    await user.click(within(dialog).getByRole("checkbox", { name: OVERRIDE_LABEL }));

    await within(dialog).findByRole("button", { name: "Áp dụng lại cho 20 tờ khai" });
    expect(mocks.previewReapply).toHaveBeenLastCalledWith(expect.objectContaining({ msts: [MST], includeManual: true }));
    expect(within(dialog).getByRole("checkbox", { name: OVERRIDE_LABEL }).checked).toBe(true);
    const sampleRow = within(dialog).getByRole("row", { name: /107000000010/ });
    expect(sampleRow.textContent).toContain("đã sửa tay");
    expect(mocks.applyReapply).not.toHaveBeenCalled();
  });

  it("tích ô rồi áp dụng → applyReapply gửi includeManual true và expectedWillChange 20", async () => {
    const user = userEvent.setup();
    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_ALL_MANUAL));
    mocks.applyReapply.mockResolvedValue({ changed: 20 });
    renderTab();
    await waitForRows();
    const dialog = await openReapplyFromPanel(user);

    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_MANUAL_INCLUDED));
    await user.click(within(dialog).getByRole("checkbox", { name: OVERRIDE_LABEL }));
    await user.click(await within(dialog).findByRole("button", { name: "Áp dụng lại cho 20 tờ khai" }));

    await waitFor(() => expect(mocks.applyReapply).toHaveBeenCalledTimes(1));
    expect(mocks.applyReapply).toHaveBeenCalledWith(
      expect.objectContaining({ msts: [MST], includeManual: true, expectedWillChange: 20 }),
    );
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith("Đã áp dụng lại cho 20 tờ khai", { prefix: false }),
    );
  });

  it("không tích ô → áp dụng không gửi includeManual true", async () => {
    const user = userEvent.setup();
    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_6));
    mocks.applyReapply.mockResolvedValue({ changed: 6 });
    renderTab();
    await waitForRows();
    const dialog = await openReapplyFromPanel(user);

    await user.click(within(dialog).getByRole("button", { name: "Áp dụng lại cho 6 tờ khai" }));

    await waitFor(() => expect(mocks.applyReapply).toHaveBeenCalledTimes(1));
    expect(mocks.applyReapply.mock.calls[0][0].includeManual).not.toBe(true);
  });

  it("xem trước lại lỗi khi tích ô → ô trở về chưa tích, báo lỗi, không đổi số liệu", async () => {
    const user = userEvent.setup();
    mocks.previewReapply.mockResolvedValue(structuredClone(PREVIEW_ALL_MANUAL));
    renderTab();
    await waitForRows();
    const dialog = await openReapplyFromPanel(user);

    mocks.previewReapply.mockRejectedValue(new Error("Không kết nối được máy chủ."));
    await user.click(within(dialog).getByRole("checkbox", { name: OVERRIDE_LABEL }));

    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith("Không kết nối được máy chủ.", { prefix: false }),
    );
    expect(within(dialog).getByRole("checkbox", { name: OVERRIDE_LABEL }).checked).toBe(false);
    expect(within(dialog).queryByRole("button", { name: /Áp dụng lại cho \d+ tờ khai/ })).toBeNull();
  });
});
