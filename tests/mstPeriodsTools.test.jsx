import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Mock đúng boundary: đọc overview/detail/discover qua API của tab, ghi qua store, đọc cache MST
// qua store, file Excel qua loadXlsx, toast shared. Không mock component con để luồng
// menu -> dialog -> parse -> xác nhận chạy như thật.
const mocks = vi.hoisted(() => ({
  getOverview: vi.fn(),
  getDetail: vi.fn(),
  discover: vi.fn(),
  previewReapply: vi.fn(),
  applyReapply: vi.fn(),
  applyMstChanges: vi.fn(),
  replaceMstRowsFromServer: vi.fn(),
  saveHQAgencyRow: vi.fn(),
  getTeamRoster: vi.fn(),
  subscribeTeamRoster: vi.fn(),
  getMSTMap: vi.fn(),
  getHQAgencies: vi.fn(),
  upsertHQAgencies: vi.fn(),
  getMSTHistoryEntries: vi.fn(),
  agencyCatalog: { items: [], loading: false, error: null, reload: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
  xlsx: {
    read: vi.fn(() => ({ SheetNames: ["Sheet1"], Sheets: { Sheet1: {} } })),
    utils: {
      sheet_to_json: vi.fn(() => []),
      json_to_sheet: vi.fn((data) => ({ data })),
      aoa_to_sheet: vi.fn((rows) => ({ rows })),
      book_new: vi.fn(() => ({})),
      book_append_sheet: vi.fn(),
    },
    writeFile: vi.fn(),
    SSF: {},
  },
}));

vi.mock("@/components/mst-periods/mstPeriodsApi.js", () => ({
  createMstPeriodsApi: () => ({
    getOverview: mocks.getOverview,
    getDetail: mocks.getDetail,
    discover: mocks.discover,
    previewReapply: mocks.previewReapply,
    applyReapply: mocks.applyReapply,
  }),
}));

vi.mock("@/lib/store.js", () => ({
  applyMstChanges: mocks.applyMstChanges,
  replaceMstRowsFromServer: mocks.replaceMstRowsFromServer,
  saveHQAgencyRow: mocks.saveHQAgencyRow,
  getTeamRoster: mocks.getTeamRoster,
  subscribeTeamRoster: mocks.subscribeTeamRoster,
  getMSTMap: mocks.getMSTMap,
  getHQAgencies: mocks.getHQAgencies,
  upsertHQAgencies: mocks.upsertHQAgencies,
  getMSTHistoryEntries: mocks.getMSTHistoryEntries,
  MST_KEY: "mst_rows_v2",
  MST_HISTORY_KEY: "mst_history_v1",
  HQ_KEY: "hq_agencies_v1",
}));

vi.mock("@/lib/loadXlsx.js", () => ({
  loadXlsx: vi.fn(async () => mocks.xlsx),
}));

vi.mock("@/components/hq-agency-catalog/useAgencyCatalog.js", () => ({
  useAgencyCatalog: () => mocks.agencyCatalog,
}));

vi.mock("@/shared/toast", () => ({ toast: mocks.toast }));
// Xác nhận quét MST phải đi qua dialog thật để kiểm copy và nhánh xác nhận/hủy.
vi.unmock("@/hooks/useAppDialog.tsx");

import { HqSaveStepError } from "@/lib/hqAgencies.js";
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

const MST_HANDOVER = "0101234567";
const MST_UNCHANGED = "0101239999";
const MST_NEW = "0999000015";

const makeItem = (overrides = {}) => ({
  mst: MST_HANDOVER,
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
  agency: null,
  declarations: { total: 12, unassigned: 0, firstDate: "2026-01-05", lastDate: "2026-11-20" },
  ...overrides,
});

const buildOverview = (items, extra = {}) => ({
  items,
  counts: {
    total: items.length,
    assigned: items.filter((item) => item.state === "assigned").length,
    partial: 0,
    pending: items.filter((item) => item.state === "pending").length,
    expired: 0,
    conflict: 0,
  },
  unassignedDeclarations: 0,
  unknownTaxCodes: 0,
  today: "2026-11-28",
  ...extra,
});

/** Dòng cache mst_rows_v2 (một dòng mỗi giai đoạn) mà getMSTMap trả về. */
const cacheRow = (overrides = {}) => ({
  mst: MST_HANDOVER,
  company: "Công ty Playwright",
  person_import: "Nguyễn Thị Hương",
  person_export: "Trần Văn Minh",
  team: "Tổ 1",
  effective_from: "2026-01-01",
  effective_to: "",
  status: "Đã gán nhân viên",
  ...overrides,
});

/** Dòng file Excel sau sheet_to_json, khớp header của file xuất hiện nay. */
const sheetRow = (overrides = {}) => ({
  MST: MST_NEW,
  "Công ty": "Công ty Từ File",
  "Người phụ trách Nhập": "Lê Thị Mai",
  "Người phụ trách Xuất": "Phạm Quốc Bảo",
  "Tổ đội": "Tổ 2",
  "Áp dụng từ ngày": "01/07/2026",
  "Đến hết ngày": "",
  ...overrides,
});

const setUrl = (url) => {
  window.history.replaceState({}, "", url);
};

beforeEach(() => {
  setUrl("/?tab=mst-hq");
  vi.clearAllMocks();
  mocks.agencyCatalog.items = [
    { id: "agency-fcl", taxCode: "0100000001", fullName: "Công ty TNHH FCL Việt Nam", shortName: "FCL", label: "FCL" },
    { id: "agency-fc-logistics", taxCode: "", fullName: "Công ty FC Logistics", shortName: "FC LOGISTICS", label: "FC LOGISTICS" },
  ];
  mocks.agencyCatalog.loading = false;
  mocks.agencyCatalog.error = null;
  mocks.getOverview.mockResolvedValue(buildOverview([makeItem()]));
  mocks.getDetail.mockResolvedValue({ mst: MST_HANDOVER, periods: [], gaps: [], history: [] });
  mocks.discover.mockResolvedValue({ found: 0, added: 0, skippedInvalid: 0, dryRun: true });
  mocks.previewReapply.mockResolvedValue({
    total: 0,
    willChange: 0,
    unchanged: 0,
    skippedNoAssignee: 0,
    skippedReviewed: 0,
    skippedManual: 0,
    samples: [],
  });
  mocks.applyReapply.mockResolvedValue({ changed: 0 });
  mocks.applyMstChanges.mockResolvedValue({ rows: [] });
  mocks.replaceMstRowsFromServer.mockResolvedValue(undefined);
  mocks.saveHQAgencyRow.mockResolvedValue({ ok: true });
  mocks.getTeamRoster.mockReturnValue(ROSTER);
  mocks.subscribeTeamRoster.mockReturnValue(() => {});
  mocks.getMSTMap.mockReturnValue([
    cacheRow(),
    cacheRow({ mst: MST_UNCHANGED, company: "Công ty Không Đổi" }),
  ]);
  mocks.getMSTHistoryEntries.mockReturnValue([]);
  mocks.getHQAgencies.mockReturnValue([]);
  mocks.upsertHQAgencies.mockResolvedValue({ rows: [] });
  mocks.xlsx.utils.sheet_to_json.mockReturnValue([]);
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
    expect(screen.getByRole("row", { name: new RegExp(MST_HANDOVER) })).toBeTruthy();
  });
};

const openToolsMenu = async (user) => {
  await user.click(screen.getByRole("button", { name: /Công cụ/ }));
};

const openImportDialog = async (user) => {
  await openToolsMenu(user);
  await user.click(await screen.findByRole("menuitem", { name: "Nhập danh sách từ Excel" }));
  return screen.findByRole("dialog", { name: "Nhập danh sách từ Excel" });
};

const uploadRows = async (user, dialog, rows) => {
  mocks.xlsx.utils.sheet_to_json.mockReturnValue(rows);
  const input = within(dialog).getByLabelText("File Excel");
  const fakeFile = new File(["dummy"], "danh-sach.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  fakeFile.arrayBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(8));
  await user.upload(input, fakeFile);
};

const lastApplyMstChangesCall = () => {
  const calls = mocks.applyMstChanges.mock.calls;
  return calls[calls.length - 1];
};

describe("D6 Tools — nhập danh sách từ Excel", () => {
  it("file có MST mới, MST chuyển giao, MST không đổi → tóm tắt đúng, MST không đổi không gửi gì", async () => {
    const user = userEvent.setup();
    mocks.xlsx.utils.sheet_to_json.mockReturnValue([]);
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [
      sheetRow(),
      sheetRow({ MST: MST_HANDOVER, "Công ty": "Công ty Playwright" }),
      sheetRow({
        MST: MST_UNCHANGED,
        "Công ty": "Công ty Không Đổi",
        "Người phụ trách Nhập": "Nguyễn Thị Hương",
        "Người phụ trách Xuất": "Trần Văn Minh",
        "Tổ đội": "Tổ 1",
      }),
    ]);

    await within(dialog).findByText("1 mới, 1 chuyển giao, 1 không đổi");

    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Nhập 3 dòng" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    const [changes, options] = lastApplyMstChangesCall();
    expect(options).toEqual(expect.objectContaining({ source: "import" }));
    // MST mới: 1 create; MST chuyển giao: update + create; MST không đổi: không gửi gì.
    expect(changes).toHaveLength(3);
    expect(changes.some((change) => change.row?.mst === MST_UNCHANGED || change.key?.mst === MST_UNCHANGED)).toBe(false);

    const creates = changes.filter((change) => change.op === "create");
    const updates = changes.filter((change) => change.op === "update");
    expect(creates).toHaveLength(2);
    expect(updates).toHaveLength(1);

    const createNew = creates.find((change) => change.row.mst === MST_NEW);
    expect(createNew.row.effective_from).toBe("2026-07-01");
    expect(createNew.row.effective_to).toBe("");
    expect(createNew.row.person_import).toBe("Lê Thị Mai");

    const handoverCreate = creates.find((change) => change.row.mst === MST_HANDOVER);
    expect(handoverCreate.row.effective_from).toBe("2026-07-01");
    expect(updates[0].key.mst).toBe(MST_HANDOVER);
    expect(updates[0].row.effective_to).toBe("2026-06-30");
    expect(updates[0].expected).toEqual(
      expect.objectContaining({ mst: MST_HANDOVER, effective_from: "2026-01-01", effective_to: "" }),
    );
  });

  it("dòng bị H5 từ chối → liệt kê kèm lý do; chưa gửi gì cho tới khi xác nhận phần còn lại", async () => {
    const user = userEvent.setup();
    mocks.getMSTMap.mockReturnValue([
      cacheRow({ effective_from: "2026-01-01", effective_to: "2026-06-30" }),
      cacheRow({
        effective_from: "2026-07-01",
        effective_to: "",
        person_import: "Lê Thị Mai",
        person_export: "Phạm Quốc Bảo",
        team: "Tổ 2",
      }),
    ]);
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [
      sheetRow({ MST: MST_HANDOVER, "Áp dụng từ ngày": "01/03/2026" }),
      sheetRow(),
    ]);

    await within(dialog).findByText("1 dòng không nhập được");
    expect(
      within(dialog).getByText(/Dòng 2: Đã có giai đoạn bắt đầu ngày 01\/07\/2026, sau ngày chuyển giao/),
    ).toBeTruthy();
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Tiếp tục với 1 dòng hợp lệ" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    const [changes] = lastApplyMstChangesCall();
    expect(changes).toHaveLength(1);
    expect(changes[0].op).toBe("create");
    expect(changes[0].row.mst).toBe(MST_NEW);
  });

  it("ngày chữ không đọc được, tháng 13, kết thúc trước bắt đầu → từng dòng có số dòng, văn bản gốc, lý do; không thay thế lặng lẽ", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [
      sheetRow({ MST: "0999000015", "Áp dụng từ ngày": "abc" }),
      sheetRow({ MST: "0999000016", "Áp dụng từ ngày": "15/13/2026" }),
      sheetRow({ MST: "0999000017", "Áp dụng từ ngày": "01/07/2026", "Đến hết ngày": "30/06/2026" }),
      sheetRow({ MST: "0999000018", "Áp dụng từ ngày": "02/07/2026" }),
    ]);

    await within(dialog).findByText("3 dòng không nhập được");
    expect(within(dialog).getByText('Dòng 2: không đọc được ngày "abc"')).toBeTruthy();
    expect(within(dialog).getByText('Dòng 3: không đọc được ngày "15/13/2026"')).toBeTruthy();
    expect(within(dialog).getByText("Dòng 4: ngày kết thúc trước ngày bắt đầu")).toBeTruthy();
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Tiếp tục với 1 dòng hợp lệ" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    const [changes] = lastApplyMstChangesCall();
    // Chỉ dòng hợp lệ được gửi, đúng ngày của dòng — không thay bằng ngày chọn hay ngày rỗng.
    expect(changes).toHaveLength(1);
    expect(changes[0].row.mst).toBe("0999000018");
    expect(changes[0].row.effective_from).toBe("2026-07-02");
  });

  it("M01: nhập MST mới từ 01 đến hết 31/01 gửi effective_to 2026-01-31", async () => {
    const user = userEvent.setup();
    mocks.getMSTMap.mockReturnValue([]);
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [
      sheetRow({
        MST: "0999000031",
        "Áp dụng từ ngày": "01/01/2026",
        "Đến hết ngày": "31/01/2026",
      }),
    ]);

    await within(dialog).findByText("1 mới, 0 chuyển giao, 0 không đổi");
    await user.click(within(dialog).getByRole("button", { name: "Nhập 1 dòng" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    const [changes] = lastApplyMstChangesCall();
    expect(changes).toHaveLength(1);
    expect(changes[0].op).toBe("create");
    expect(changes[0].row.mst).toBe("0999000031");
    expect(changes[0].row.effective_from).toBe("2026-01-01");
    expect(changes[0].row.effective_to).toBe("2026-01-31");
  });

  it("mọi dòng đều lỗi → không ghi gì, hiện câu không có dòng hợp lệ", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [
      sheetRow({ "Áp dụng từ ngày": "abc" }),
      sheetRow({ MST: "", "Người phụ trách Nhập": "Lê Thị Mai" }),
    ]);

    await within(dialog).findByText("Không có dòng nào hợp lệ — chưa ghi gì.");
    expect(within(dialog).getByText('Dòng 2: không đọc được ngày "abc"')).toBeTruthy();
    expect(within(dialog).getByText("Dòng 3: thiếu MST")).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: /^Nhập \d+ dòng$/ })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: /Tiếp tục với \d+ dòng hợp lệ/ })).toBeNull();
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
  });

  it("MST sai định dạng và mã Không có MST → liệt kê kèm văn bản gốc, không ghi các dòng đó", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [
      sheetRow({ MST: "12345" }),
      sheetRow({ MST: "9999999999998" }),
      sheetRow({ MST: "0999000018" }),
    ]);

    await within(dialog).findByText("2 dòng không nhập được");
    expect(within(dialog).getByText('Dòng 2: MST "12345" không hợp lệ (cần 10, 12 hoặc 13 chữ số)')).toBeTruthy();
    expect(within(dialog).getByText('Dòng 3: "9999999999998" là mã Không có MST, không đăng ký được')).toBeTruthy();

    await user.click(within(dialog).getByRole("button", { name: "Tiếp tục với 1 dòng hợp lệ" }));
    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    const [changes] = lastApplyMstChangesCall();
    expect(changes).toHaveLength(1);
    expect(changes[0].row.mst).toBe("0999000018");
  });

  it("server từ chối dòng (mst_row_stale) → thông báo trong dialog, dialog mở nguyên, lưu lại được sau đó", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [sheetRow()]);
    await within(dialog).findByText("1 mới, 0 chuyển giao, 0 không đổi");

    const staleError = Object.assign(new Error("Dữ liệu gán MST đã thay đổi, vui lòng thử lại."), {
      code: "mst_row_stale",
    });
    mocks.applyMstChanges.mockRejectedValueOnce(staleError);
    await user.click(within(dialog).getByRole("button", { name: "Nhập 1 dòng" }));

    // Dialog không đóng, lỗi server hiện inline, không toast thành công.
    await within(dialog).findByText("Dữ liệu gán MST đã thay đổi, vui lòng thử lại.");
    expect(screen.getByRole("dialog", { name: "Nhập danh sách từ Excel" })).toBeTruthy();
    expect(mocks.toast.success).not.toHaveBeenCalled();
    expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1);

    // Người dùng bấm lưu lại: các dòng hợp lệ vẫn xác nhận được độc lập.
    mocks.applyMstChanges.mockResolvedValueOnce({ rows: [] });
    await user.click(within(dialog).getByRole("button", { name: "Nhập 1 dòng" }));
    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalled());
  });

  it("ngày chữ 15/03/2026, 15/03/26, 2026/03/15 đều ra 2026-03-15", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [
      sheetRow({ MST: "0999000015", "Áp dụng từ ngày": "15/03/2026" }),
      sheetRow({ MST: "0999000016", "Áp dụng từ ngày": "15/03/26" }),
      sheetRow({ MST: "0999000017", "Áp dụng từ ngày": "2026/03/15" }),
    ]);

    await within(dialog).findByText("3 mới, 0 chuyển giao, 0 không đổi");
    // Ngày đã phân tích hiện trong tóm tắt để người dùng rà soát trước khi lưu.
    expect(within(dialog).getAllByText("15/03/2026").length).toBe(3);

    await user.click(within(dialog).getByRole("button", { name: "Nhập 3 dòng" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    const [changes] = lastApplyMstChangesCall();
    expect(changes).toHaveLength(3);
    for (const change of changes) {
      expect(change.row.effective_from).toBe("2026-03-15");
    }
  });

  it("ô Đại lý nhận MST và tên viết tắt, preview hiện nhãn chuẩn, lưu một lần upsert đúng thứ tự", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [
      sheetRow({ "Đại lý HQ": "0100000001; FC LOGISTICS" }),
    ]);

    await within(dialog).findByText("1 mới, 0 chuyển giao, 0 không đổi, 1 cập nhật đại lý");
    expect(within(dialog).getByRole("columnheader", { name: "Đại lý" })).toBeTruthy();
    expect(within(dialog).getByText("FCL, FC LOGISTICS")).toBeTruthy();

    await user.click(within(dialog).getByRole("button", { name: "Nhập 1 dòng" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mocks.upsertHQAgencies).toHaveBeenCalledTimes(1));
    const [rows, options] = mocks.upsertHQAgencies.mock.calls[0];
    expect(options).toEqual(
      expect.objectContaining({ detail: "Nhập danh sách MST từ Excel" }),
    );
    expect(options.actor).toBe("admin");
    const added = rows.find((row) => row.mst === MST_NEW);
    expect(added).toEqual(
      expect.objectContaining({
        company: "Công ty Từ File",
        agents: ["FCL", "FC LOGISTICS"],
      }),
    );
  });

  it("cùng giai đoạn và cùng đại lý hiện có → không đổi, không ghi giai đoạn lẫn đại lý", async () => {
    const user = userEvent.setup();
    mocks.getHQAgencies.mockReturnValue([
      { mst: MST_HANDOVER, company: "Công ty Playwright", agents: ["FCL"] },
    ]);
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [
      sheetRow({
        MST: MST_HANDOVER,
        "Công ty": "Công ty Playwright",
        "Người phụ trách Nhập": "Nguyễn Thị Hương",
        "Người phụ trách Xuất": "Trần Văn Minh",
        "Tổ đội": "Tổ 1",
        "Áp dụng từ ngày": "01/01/2026",
        "Đại lý": "fcl",
      }),
    ]);

    await within(dialog).findByText("0 mới, 0 chuyển giao, 1 không đổi");
    expect(within(dialog).queryByText(/cập nhật đại lý/)).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "Nhập 1 dòng" }));

    await waitFor(() => expect(mocks.toast.info).toHaveBeenCalledWith("Mọi dòng đều khớp giai đoạn hiện tại — chưa ghi gì.", { prefix: false }));
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    expect(mocks.upsertHQAgencies).not.toHaveBeenCalled();
  });

  it("giai đoạn không đổi nhưng đại lý đổi → chỉ ghi đại lý, không gọi batch giai đoạn", async () => {
    const user = userEvent.setup();
    mocks.getHQAgencies.mockReturnValue([
      { mst: MST_HANDOVER, company: "Công ty Playwright", agents: ["FCL"] },
    ]);
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [
      sheetRow({
        MST: MST_HANDOVER,
        "Công ty": "Công ty Playwright",
        "Người phụ trách Nhập": "Nguyễn Thị Hương",
        "Người phụ trách Xuất": "Trần Văn Minh",
        "Tổ đội": "Tổ 1",
        "Áp dụng từ ngày": "01/01/2026",
        "Đại lý": "FC LOGISTICS",
      }),
    ]);

    await within(dialog).findByText("0 mới, 0 chuyển giao, 1 không đổi, 1 cập nhật đại lý");
    await user.click(within(dialog).getByRole("button", { name: "Nhập 1 dòng" }));

    await waitFor(() => expect(mocks.upsertHQAgencies).toHaveBeenCalledTimes(1));
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    const [rows] = mocks.upsertHQAgencies.mock.calls[0];
    expect(rows.find((row) => row.mst === MST_HANDOVER)?.agents).toEqual(["FC LOGISTICS"]);
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith("Đã cập nhật đại lý cho 1 MST", { prefix: false }),
    );
  });

  it("đại lý lạ trong cụm nhiều giá trị → chỉ dòng đó lỗi và nêu đúng token lạ", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [
      sheetRow({ MST: "0999000015", "Đại lý": "FCL, ABC" }),
      sheetRow({ MST: "0999000016", "Đại lý": "FCL" }),
    ]);

    await within(dialog).findByText("1 dòng không nhập được");
    expect(within(dialog).getByText('Dòng 2: không tìm thấy đại lý "ABC" trong danh mục')).toBeTruthy();
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    expect(mocks.upsertHQAgencies).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Tiếp tục với 1 dòng hợp lệ" }));
    await waitFor(() => expect(mocks.upsertHQAgencies).toHaveBeenCalledTimes(1));
    const [rows] = mocks.upsertHQAgencies.mock.calls[0];
    expect(rows.some((row) => row.mst === "0999000015")).toBe(false);
    expect(rows.find((row) => row.mst === "0999000016")?.agents).toEqual(["FCL"]);
  });

  it("batch giai đoạn thành công nhưng upsert đại lý lỗi → giữ dialog và nút Lưu lại chỉ gọi lại phần đại lý", async () => {
    const user = userEvent.setup();
    mocks.upsertHQAgencies
      .mockRejectedValueOnce(new Error("server bận"))
      .mockResolvedValueOnce({ rows: [] });
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [sheetRow({ "Đại lý": "fcl" })]);
    await within(dialog).findByText("1 mới, 0 chuyển giao, 0 không đổi, 1 cập nhật đại lý");
    await user.click(within(dialog).getByRole("button", { name: "Nhập 1 dòng" }));

    await within(dialog).findByText("Đã nhập giai đoạn. Chưa lưu được đại lý: server bận");
    expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1);
    expect(mocks.upsertHQAgencies).toHaveBeenCalledTimes(1);

    await user.click(within(dialog).getByRole("button", { name: "Lưu lại đại lý" }));
    await waitFor(() => expect(mocks.upsertHQAgencies).toHaveBeenCalledTimes(2));
    expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Nhập danh sách từ Excel" })).toBeNull());
  });

  it("upsert đại lý bị từ chối hq_agency_unknown → giữ dialog, hiện lỗi server và nạp lại danh mục", async () => {
    const user = userEvent.setup();
    const unknownError = new Error('Đại lý "FCL" không còn trong danh mục');
    unknownError.code = "hq_agency_unknown";
    mocks.upsertHQAgencies.mockRejectedValueOnce(unknownError);
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [sheetRow({ "Đại lý": "fcl" })]);
    await within(dialog).findByText("1 mới, 0 chuyển giao, 0 không đổi, 1 cập nhật đại lý");
    await user.click(within(dialog).getByRole("button", { name: "Nhập 1 dòng" }));

    await within(dialog).findByText(/không còn trong danh mục/);
    expect(screen.getByRole("dialog", { name: "Nhập danh sách từ Excel" })).toBeTruthy();
    await waitFor(() => expect(mocks.agencyCatalog.reload).toHaveBeenCalled());
  });

  it("đại lý đã lưu nhưng bước kéo theo lỗi → thông báo không mâu thuẫn và vẫn cho lưu lại", async () => {
    const user = userEvent.setup();
    mocks.upsertHQAgencies
      .mockRejectedValueOnce(new HqSaveStepError([{ step: "declarations", message: "server bận" }]))
      .mockResolvedValueOnce({ rows: [] });
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [sheetRow({ "Đại lý": "fcl" })]);
    await within(dialog).findByText("1 mới, 0 chuyển giao, 0 không đổi, 1 cập nhật đại lý");
    await user.click(within(dialog).getByRole("button", { name: "Nhập 1 dòng" }));

    await within(dialog).findByText(/Đã lưu Đại lý HQ\. Chưa cập nhật được: Đại lý HQ trên tờ khai \(server bận\)/);
    expect(within(dialog).queryByText(/Chưa lưu được đại lý/)).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "Lưu lại đại lý" }));
    await waitFor(() => expect(mocks.upsertHQAgencies).toHaveBeenCalledTimes(2));
    expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1);
  });

  it("catalog chưa tải được mà file có ô đại lý → từ chối toàn bộ preview, không ghi gì", async () => {
    const user = userEvent.setup();
    mocks.agencyCatalog.loading = true;
    renderTab();
    await waitForRows();

    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [sheetRow({ "Đại lý": "fcl" })]);

    await within(dialog).findByText("Không tải được danh mục đại lý. Thử lại sau.");
    expect(within(dialog).queryByRole("button", { name: /Nhập \d+ dòng/ })).toBeNull();
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    expect(mocks.upsertHQAgencies).not.toHaveBeenCalled();
  });
});

describe("Nhập danh sách — file mẫu", () => {
  it('nút "Tải file mẫu" trong hộp thoại nhập ghi file có sheet tiêu đề và sheet hướng dẫn, không gọi máy chủ', async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();
    const dialog = await openImportDialog(user);

    await user.click(within(dialog).getByRole("button", { name: "Tải file mẫu" }));

    await waitFor(() => expect(mocks.xlsx.writeFile).toHaveBeenCalledTimes(1));
    expect(mocks.xlsx.writeFile.mock.calls[0][1]).toBe("mau-nhap-gan-mst.xlsx");
    const sheets = mocks.xlsx.utils.aoa_to_sheet.mock.calls.map((call) => call[0]);
    expect(sheets[0]).toEqual([
      ["MST", "Công ty", "Đại lý", "Người phụ trách Nhập", "Người phụ trách Xuất", "Tổ đội", "Áp dụng từ ngày", "Đến hết ngày"],
    ]);
    expect(sheets[1][0]).toEqual(["Cột", "Bắt buộc", "Cách điền", "Ví dụ"]);
    expect(mocks.xlsx.utils.book_append_sheet.mock.calls.map((call) => call[2])).toEqual(["Gan MST", "Huong dan"]);
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    expect(mocks.upsertHQAgencies).not.toHaveBeenCalled();
  });
});

describe("D6 Tools — xuất Excel/CSV", () => {
  it.each([
    ["Xuất Excel (đang lọc)", "Không cần gán", "not_required"],
    ["Xuất CSV (tất cả)", "Cần kiểm tra", "review"],
  ])("%s giữ trạng thái chỉ dịch vụ và hồ sơ chưa có giai đoạn", async (action, label, state) => {
    const user = userEvent.setup();
    const profile = makeItem({ mst: "0999000020", company: "Khách dịch vụ", state, current: null, latest: null, periodCount: 0 });
    const existing = { ...pendingItem("0999000021", "Đại lý"), state };
    mocks.getOverview.mockResolvedValue(buildOverview([profile, existing, makeItem()]));
    mocks.getMSTMap.mockReturnValue([cacheRow({ mst: existing.mst, person_import: "", person_export: "" }), cacheRow()]);
    mocks.getMSTHistoryEntries.mockReturnValue([
      { mst: profile.mst, rowKey: profile.mst + "____", field: "person_import", actor: "Người gán cũ" },
    ]);
    renderTab();
    await waitForRows();
    await user.click(screen.getByRole("button", { name: new RegExp("Lọc: " + label) }));
    await openToolsMenu(user);
    await user.click(await screen.findByRole("menuitem", { name: action }));
    await waitFor(() => expect(mocks.xlsx.writeFile).toHaveBeenCalledTimes(1));
    const dataset = mocks.xlsx.utils.json_to_sheet.mock.calls[0][0];
    expect(dataset).toHaveLength(state === "review" ? 3 : 2);
    expect(dataset.find(row => row.MST === profile.mst)).toMatchObject({
      "Công ty": profile.company, "Trạng thái": label, "Người phụ trách Nhập": "", "Người gán gần nhất": "",
    });
    expect(dataset.find(row => row.MST === existing.mst)["Trạng thái"]).toBe(label);
  });

  const pendingItem = (mst, company) =>
    makeItem({
      mst,
      company,
      state: "pending",
      current: { effective_from: "", effective_to: "", person_import: "", person_export: "", team: "" },
      latest: { effective_from: "", effective_to: "", person_import: "", person_export: "", team: "" },
      origin: "import",
    });

  it('xuất Excel "đang lọc" với 2 MST trên màn hình → dataset chỉ có giai đoạn của 2 MST đó', async () => {
    const user = userEvent.setup();
    mocks.getOverview.mockResolvedValue(
      buildOverview([
        pendingItem("0999000020", "Công ty Alpha"),
        pendingItem("0999000021", "Công ty Beta"),
        makeItem(),
      ]),
    );
    mocks.getMSTMap.mockReturnValue([
      cacheRow({ mst: "0999000020", person_import: "", person_export: "", team: "", effective_from: "", status: "Chưa gán nhân viên" }),
      cacheRow({ mst: "0999000020", effective_from: "2026-01-01", effective_to: "2026-06-30" }),
      cacheRow({ mst: "0999000021", person_import: "", person_export: "", team: "", effective_from: "", status: "Chưa gán nhân viên" }),
      cacheRow({ mst: MST_HANDOVER }),
    ]);
    renderTab();
    await waitForRows();

    // Lọc "Chờ gán" để trên màn hình còn đúng 2 MST pending.
    await user.click(screen.getByRole("button", { name: /Lọc: Chờ gán/ }));
    await waitFor(() => {
      expect(screen.getByRole("row", { name: /0999000020/ })).toBeTruthy();
      expect(screen.queryByRole("row", { name: new RegExp(MST_HANDOVER) })).toBeNull();
    });

    await openToolsMenu(user);
    await user.click(await screen.findByRole("menuitem", { name: "Xuất Excel (đang lọc)" }));

    await waitFor(() => expect(mocks.xlsx.writeFile).toHaveBeenCalledTimes(1));
    expect(mocks.xlsx.writeFile.mock.calls[0][1]).toMatch(/^gan-mst-loc-.*\.xlsx$/);
    const dataset = mocks.xlsx.utils.json_to_sheet.mock.calls[0][0];
    const msts = [...new Set(dataset.map((row) => row.MST))].sort();
    expect(msts).toEqual(["0999000020", "0999000021"]);
    // 2 giai đoạn của 0999000020 + 1 giai đoạn của 0999000021.
    expect(dataset).toHaveLength(3);
  });

  it('xuất CSV "tất cả" → dataset có cả MST không hiện trên màn hình', async () => {
    const user = userEvent.setup();
    mocks.getOverview.mockResolvedValue(buildOverview([pendingItem("0999000020", "Công ty Alpha")]));
    mocks.getMSTMap.mockReturnValue([
      cacheRow({ mst: "0999000020", person_import: "", person_export: "", team: "", effective_from: "", status: "Chưa gán nhân viên" }),
      cacheRow({ mst: MST_HANDOVER }),
    ]);
    renderTab();
    await waitFor(() => {
      expect(screen.getByRole("row", { name: /0999000020/ })).toBeTruthy();
    });

    await openToolsMenu(user);
    await user.click(await screen.findByRole("menuitem", { name: "Xuất CSV (tất cả)" }));

    await waitFor(() => expect(mocks.xlsx.writeFile).toHaveBeenCalledTimes(1));
    expect(mocks.xlsx.writeFile.mock.calls[0][1]).toMatch(/^gan-mst-toan-bo-.*\.csv$/);
    expect(mocks.xlsx.writeFile.mock.calls[0][2]).toEqual(expect.objectContaining({ bookType: "csv" }));
    const dataset = mocks.xlsx.utils.json_to_sheet.mock.calls[0][0];
    const msts = [...new Set(dataset.map((row) => row.MST))].sort();
    expect(msts).toEqual([MST_HANDOVER, "0999000020"].sort());
  });

  it('xuất có cột "Đại lý" sau công ty với các nhãn binding nối bằng dấu phẩy', async () => {
    const user = userEvent.setup();
    mocks.getHQAgencies.mockReturnValue([
      { mst: MST_HANDOVER, company: "Công ty binding", agents: ["FCL", "FC LOGISTICS"] },
    ]);
    mocks.getOverview.mockResolvedValue(
      buildOverview([
        makeItem({ agency: { agents: ["NHẦM-OVERVIEW"], company: "Công ty Playwright" } }),
      ]),
    );
    renderTab();
    await waitForRows();

    await openToolsMenu(user);
    await user.click(await screen.findByRole("menuitem", { name: "Xuất Excel (tất cả)" }));

    await waitFor(() => expect(mocks.xlsx.writeFile).toHaveBeenCalledTimes(1));
    const dataset = mocks.xlsx.utils.json_to_sheet.mock.calls[0][0];
    const exported = dataset.find((row) => row.MST === MST_HANDOVER);
    expect(exported["Đại lý"]).toBe("FCL, FC LOGISTICS");
    expect(Object.keys(exported).slice(1, 4)).toEqual(["MST", "Công ty", "Đại lý"]);
  });
});

describe("D6 Tools — quét MST từ tờ khai", () => {
  it("dry run found 24 → hỏi xác nhận đúng câu, nút Thêm 24 MST", async () => {
    const user = userEvent.setup();
    mocks.discover.mockResolvedValue({ found: 24, added: 0, skippedInvalid: 0, dryRun: true });
    renderTab();
    await waitForRows();

    await openToolsMenu(user);
    await user.click(await screen.findByRole("menuitem", { name: "Quét MST từ tờ khai" }));

    await waitFor(() => expect(mocks.discover).toHaveBeenCalledWith({ dryRun: true }));
    const confirmDialog = await screen.findByRole("alertdialog");
    expect(
      within(confirmDialog).getByText("Thêm 24 MST có trong tờ khai vào danh sách chờ gán?"),
    ).toBeTruthy();
    expect(within(confirmDialog).getByRole("button", { name: "Thêm 24 MST" })).toBeTruthy();
    expect(mocks.discover).toHaveBeenCalledTimes(1);
  });

  it("xác nhận quét → gọi discover dryRun false, toast đúng số, cache thay bằng rows, tải lại overview", async () => {
    const user = userEvent.setup();
    const serverRows = [cacheRow({ mst: "0999000030" })];
    mocks.discover
      .mockResolvedValueOnce({ found: 24, added: 0, skippedInvalid: 0, dryRun: true })
      .mockResolvedValueOnce({ found: 24, added: 24, skippedInvalid: 0, dryRun: false, rows: serverRows });
    renderTab();
    await waitForRows();
    const overviewCallsBefore = mocks.getOverview.mock.calls.length;

    await openToolsMenu(user);
    await user.click(await screen.findByRole("menuitem", { name: "Quét MST từ tờ khai" }));
    const confirmDialog = await screen.findByRole("alertdialog");
    await user.click(within(confirmDialog).getByRole("button", { name: "Thêm 24 MST" }));

    await waitFor(() => expect(mocks.discover).toHaveBeenCalledTimes(2));
    expect(mocks.discover).toHaveBeenNthCalledWith(2, { dryRun: false });
    await waitFor(() => expect(mocks.replaceMstRowsFromServer).toHaveBeenCalledWith(serverRows));
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith("Đã thêm 24 MST vào danh sách chờ gán", { prefix: false }),
    );
    await waitFor(() => expect(mocks.getOverview.mock.calls.length).toBeGreaterThan(overviewCallsBefore));
  });

  it("dry run found 0 → thông báo đã có đủ, không gọi lần hai", async () => {
    const user = userEvent.setup();
    mocks.discover.mockResolvedValue({ found: 0, added: 0, skippedInvalid: 0, dryRun: true });
    renderTab();
    await waitForRows();

    await openToolsMenu(user);
    await user.click(await screen.findByRole("menuitem", { name: "Quét MST từ tờ khai" }));

    await waitFor(() =>
      expect(mocks.toast.info).toHaveBeenCalledWith("Mọi MST trong tờ khai đã có trong danh sách.", { prefix: false }),
    );
    expect(mocks.discover).toHaveBeenCalledTimes(1);
    expect(mocks.discover).toHaveBeenCalledWith({ dryRun: true });
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("nút quét trong notice strip chạy cùng luồng (dry run trước)", async () => {
    const user = userEvent.setup();
    mocks.getOverview.mockResolvedValue(buildOverview([makeItem()], { unknownTaxCodes: 24 }));
    mocks.discover.mockResolvedValue({ found: 24, added: 0, skippedInvalid: 0, dryRun: true });
    renderTab();
    await waitForRows();

    expect(screen.getByText("24 MST trong tờ khai chưa có trong danh sách.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Quét MST từ tờ khai" }));

    await waitFor(() => expect(mocks.discover).toHaveBeenCalledWith({ dryRun: true }));
    const confirmDialog = await screen.findByRole("alertdialog");
    expect(
      within(confirmDialog).getByText("Thêm 24 MST có trong tờ khai vào danh sách chờ gán?"),
    ).toBeTruthy();
  });

  it("hủy xác nhận quét → không gọi lần hai, không toast", async () => {
    const user = userEvent.setup();
    mocks.discover.mockResolvedValue({ found: 24, added: 0, skippedInvalid: 0, dryRun: true });
    renderTab();
    await waitForRows();

    await openToolsMenu(user);
    await user.click(await screen.findByRole("menuitem", { name: "Quét MST từ tờ khai" }));
    const confirmDialog = await screen.findByRole("alertdialog");
    await user.click(within(confirmDialog).getByRole("button", { name: "Hủy" }));

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
    expect(mocks.discover).toHaveBeenCalledTimes(1);
    expect(mocks.toast.success).not.toHaveBeenCalled();
  });
});

describe("D6 Tools — quyền chỉ đọc", () => {
  it("canEdit=false → menu chỉ còn bốn mục xuất", async () => {
    const user = userEvent.setup();
    renderTab({ canEdit: false });
    await waitForRows();

    await openToolsMenu(user);

    for (const name of [
      "Xuất Excel (đang lọc)",
      "Xuất Excel (tất cả)",
      "Xuất CSV (đang lọc)",
      "Xuất CSV (tất cả)",
    ]) {
      expect(await screen.findByRole("menuitem", { name })).toBeTruthy();
    }
    expect(screen.queryByRole("menuitem", { name: "Nhập danh sách từ Excel" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Quét MST từ tờ khai" })).toBeNull();
  });

  it("canEdit=false → notice strip không có nút quét", async () => {
    mocks.getOverview.mockResolvedValue(buildOverview([makeItem()], { unknownTaxCodes: 24 }));
    renderTab({ canEdit: false });
    await waitForRows();

    expect(screen.getByText("24 MST trong tờ khai chưa có trong danh sách.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Quét MST từ tờ khai" })).toBeNull();
  });
});

describe("D6 Tools — nạp cache gán MST khi mở tab", () => {
  // Cache mst_rows_v2/mst_history_v1 chỉ ở trong bộ nhớ và không nạp lúc khởi động app:
  // tab phải tự nạp khi mở, không thì xuất/nhập Excel đọc dữ liệu rỗng hay cũ.
  it("mở tab → yêu cầu shared-sync nạp lại mst_rows_v2 và mst_history_v1", async () => {
    renderTab();
    await waitForRows();

    const fetchedUrls = globalThis.fetch.mock.calls.map((call) => String(call[0]));
    await waitFor(() => {
      expect(fetchedUrls.some((url) => url.includes("/shared-sync/storage/mst_rows_v2"))).toBe(true);
    });
    expect(fetchedUrls.some((url) => url.includes("/shared-sync/storage/mst_history_v1"))).toBe(true);
  });

  it("khách chỉ đọc cũng nạp cache (khóa đọc công khai), không phát sinh lỗi", async () => {
    renderTab({ canEdit: false });
    await waitForRows();

    const fetchedUrls = globalThis.fetch.mock.calls.map((call) => String(call[0]));
    await waitFor(() => {
      expect(fetchedUrls.some((url) => url.includes("/shared-sync/storage/mst_rows_v2"))).toBe(true);
    });
  });
});
