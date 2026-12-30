import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Mock đúng boundary: đọc overview/detail qua API của tab, ghi qua store/shared toast.
// Không mock component con để luồng dialog, roster combobox và confirm chạy như thật.
const mocks = vi.hoisted(() => ({
  getOverview: vi.fn(),
  getDetail: vi.fn(),
  previewReapply: vi.fn(),
  applyReapply: vi.fn(),
  applyMstChanges: vi.fn(),
  saveHQAgencyRow: vi.fn(),
  deleteHQAgencyRow: vi.fn(),
  reloadAgencyCatalog: vi.fn(),
  getTeamRoster: vi.fn(),
  subscribeTeamRoster: vi.fn(),
  getHQAgencies: vi.fn(),
  getMSTMap: vi.fn(),
  getMSTHistoryEntries: vi.fn(),
  replaceMstRowsFromServer: vi.fn(),
  upsertHQAgencies: vi.fn(),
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
  getTeamRoster: mocks.getTeamRoster,
  subscribeTeamRoster: mocks.subscribeTeamRoster,
  getHQAgencies: mocks.getHQAgencies,
  getMSTMap: mocks.getMSTMap,
  getMSTHistoryEntries: mocks.getMSTHistoryEntries,
  replaceMstRowsFromServer: mocks.replaceMstRowsFromServer,
  upsertHQAgencies: mocks.upsertHQAgencies,
  MST_KEY: "mst_rows_v2",
  MST_HISTORY_KEY: "mst_history_v1",
  HQ_KEY: "hq_agencies_v1",
}));


vi.mock("@/components/hq-agency-catalog/useAgencyCatalog.js", () => ({
  useAgencyCatalog: () => ({
    items: [
      { id: "agency-a", label: "Đại lý A", shortName: "Đại lý A", fullName: "Công ty Đại lý A", taxCode: "0100000011", usageCount: 1 },
      { id: "agency-suggest", label: "Đại lý Gợi Ý", shortName: "Đại lý Gợi Ý", fullName: "Công ty Đại lý Gợi Ý", taxCode: "0100000012", usageCount: 0 },
      { id: "agency-hoang-long", label: "Đại lý Hoàng Long", shortName: "Đại lý Hoàng Long", fullName: "Công ty Đại lý Hoàng Long", taxCode: "0100000013", usageCount: 0 },
      { id: "agency-new", label: "Đại lý Mới", shortName: "Đại lý Mới", fullName: "Công ty Đại lý Mới", taxCode: "0100000014", usageCount: 0 },
      { id: "agency-fcl", label: "FCL", shortName: "FCL", fullName: "Công ty FCL", taxCode: "0100000015", usageCount: 0 },
      { id: "agency-gb", label: "G&B", shortName: "G&B", fullName: "Công ty G&B", taxCode: "0100000016", usageCount: 0 },
    ],
    loading: false,
    error: null,
    reload: mocks.reloadAgencyCatalog,
  }),
}));

vi.mock("@/shared/toast", () => ({ toast: mocks.toast }));
// Test delete phải đi qua confirm thật để kiểm copy và nhánh hủy; setup chung mock hook này thành auto-confirm.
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

const ASSIGNED_ITEM = {
  mst: "0101234567",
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

const PENDING_ITEM = {
  mst: "0999000012",
  company: "Công ty Chờ Gán",
  state: "pending",
  missing: null,
  current: { effective_from: "", effective_to: "", person_import: "", person_export: "", team: "" },
  latest: { effective_from: "", effective_to: "", person_import: "", person_export: "", team: "" },
  periodCount: 1,
  origin: "import",
  lastChangedAt: null,
  lastChangedBy: null,
  agency: null,
  declarations: { total: 3, unassigned: 3, firstDate: "2026-01-03", lastDate: "2026-02-01" },
};

const PENDING_ITEM_2 = {
  ...PENDING_ITEM,
  mst: "0999000013",
  company: "Công ty Chờ Gán Hai",
};

const ASSIGNED_DETAIL = {
  mst: ASSIGNED_ITEM.mst,
  company: ASSIGNED_ITEM.company,
  state: "assigned",
  missing: null,
  periods: [
    {
      mst: ASSIGNED_ITEM.mst,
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

const makePendingDetail = (item) => ({
  mst: item.mst,
  company: item.company,
  state: "pending",
  missing: null,
  periods: [
    {
      mst: item.mst,
      company: item.company,
      person_import: "",
      person_export: "",
      team: "",
      effective_from: "",
      effective_to: "",
      status: "",
      origin: "import",
      declarations: { total: 3, unassigned: 3, mismatch: 0 },
    },
  ],
  gaps: [],
  agency: null,
  suggested: { agency: "Đại lý Gợi Ý", company: item.company },
  history: [],
});

const DETAILS = {
  [ASSIGNED_ITEM.mst]: ASSIGNED_DETAIL,
  [PENDING_ITEM.mst]: makePendingDetail(PENDING_ITEM),
  [PENDING_ITEM_2.mst]: makePendingDetail(PENDING_ITEM_2),
};

const buildOverview = (overrides = {}) => ({
  items: [ASSIGNED_ITEM, PENDING_ITEM, PENDING_ITEM_2],
  counts: { total: 3, assigned: 1, partial: 0, pending: 2, expired: 0, conflict: 0 },
  unassignedDeclarations: 6,
  unknownTaxCodes: 0,
  today: "2026-11-28",
  ...overrides,
});

const setUrl = (url) => {
  window.history.replaceState({}, "", url);
};

const searchParams = () => new URLSearchParams(window.location.search);

beforeEach(() => {
  setUrl("/?tab=mst-hq");
  vi.clearAllMocks();
  mocks.getOverview.mockResolvedValue(buildOverview());
  mocks.getDetail.mockImplementation(async (mst) => {
    const detail = DETAILS[mst];
    if (!detail) throw new Error(`Không có chi tiết test cho ${mst}`);
    return structuredClone(detail);
  });
  mocks.applyMstChanges.mockResolvedValue({ rows: [] });
  mocks.saveHQAgencyRow.mockResolvedValue({ ok: true });
  mocks.deleteHQAgencyRow.mockResolvedValue(1);
  mocks.reloadAgencyCatalog.mockResolvedValue([]);
  mocks.getTeamRoster.mockReturnValue(ROSTER);
  mocks.subscribeTeamRoster.mockReturnValue(() => {});
  mocks.getHQAgencies.mockReturnValue([]);
  mocks.getMSTMap.mockReturnValue([]);
  mocks.getMSTHistoryEntries.mockReturnValue([]);
  mocks.replaceMstRowsFromServer.mockResolvedValue(undefined);
  mocks.upsertHQAgencies.mockResolvedValue({ ok: true });
  // D5: sau khi lưu, tab xem trước áp dụng lại — mặc định không có gì để đổi nên không mở dialog.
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
    expect(screen.getByRole("row", { name: /0101234567/ })).toBeTruthy();
  });
};

const chooseStaff = async (user, dialog, label, name) => {
  await user.click(within(dialog).getByRole("combobox", { name: label }));
  await user.click(await screen.findByRole("option", { name: new RegExp(name) }));
};


const chooseAgency = async (user, dialog, label) => {
  await user.click(within(dialog).getByRole("combobox", { name: "Đại lý" }));
  await user.click(await screen.findByRole("option", { name: new RegExp(label) }));
};

const openAgencyDialog = async (user, item) => {
  await user.click(screen.getByRole("row", { name: new RegExp(item.mst) }));
  const panel = await screen.findByRole("dialog", { name: new RegExp(item.mst) });
  await user.click(await within(panel).findByRole("tab", { name: "Vai trò và đại lý" }));
  await user.click(within(panel).getByRole("button", { name: "Gán đại lý…" }));
  return screen.findByRole("dialog", { name: `Gán đại lý cho MST ${item.mst}` });
};

describe("MstPeriods actions — Thêm/Gán/Chuyển giao (D4)", () => {
  it("Thêm MST mới với hai người, ngày và đại lý → lưu đại lý trước rồi một create, toast và tải lại overview", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("button", { name: "Thêm MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Thêm MST" });

    await user.type(within(dialog).getByLabelText("MST"), "0109999999");
    await user.type(within(dialog).getByLabelText("Tên công ty"), "Công ty Mới");
    await chooseStaff(user, dialog, "Phụ trách nhập", "Nguyễn Thị Hương");
    await chooseStaff(user, dialog, "Phụ trách xuất", "Trần Văn Minh");
    await user.click(within(dialog).getByRole("radio", { name: "Chọn ngày" }));
    fireEvent.change(within(dialog).getByLabelText("Ngày áp dụng"), { target: { value: "2026-07-01" } });
    await chooseAgency(user, dialog, "Đại lý Hoàng Long");

    await user.click(within(dialog).getByRole("button", { name: "Thêm MST" }));

    await waitFor(() => {
      expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1);
    });
    expect(mocks.saveHQAgencyRow).toHaveBeenCalledTimes(1);
    expect(mocks.saveHQAgencyRow).toHaveBeenCalledWith(
      {
        mst: "0109999999",
        company: "Công ty Mới",
        agents: ["Đại lý Hoàng Long"],
      },
      expect.objectContaining({ actor: "admin" }),
    );
    expect(mocks.saveHQAgencyRow.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.applyMstChanges.mock.invocationCallOrder[0],
    );

    const [changes] = mocks.applyMstChanges.mock.calls[0];
    expect(changes).toEqual([
      {
        op: "create",
        row: {
          mst: "0109999999",
          company: "Công ty Mới",
          person_import: "Nguyễn Thị Hương",
          person_export: "Trần Văn Minh",
          team: "Tổ 1",
          effective_from: "2026-07-01",
          effective_to: "",
          status: "",
        },
      },
    ]);
    expect(mocks.toast.success).toHaveBeenCalledWith("Đã thêm MST 0109999999", { prefix: false });
    expect(mocks.getOverview).toHaveBeenCalledTimes(2);
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Thêm MST" })).toBeNull();
    });
  });

  it("Thêm MST với đại lý để trống → không ghi agency, chỉ applyMstChanges", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("button", { name: "Thêm MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Thêm MST" });
    await user.type(within(dialog).getByLabelText("MST"), "0109999998");
    await user.type(within(dialog).getByLabelText("Tên công ty"), "Công ty Không Đại Lý");
    await chooseStaff(user, dialog, "Phụ trách nhập", "Nguyễn Thị Hương");
    await user.click(within(dialog).getByRole("button", { name: "Thêm MST" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    expect(mocks.saveHQAgencyRow).not.toHaveBeenCalled();
    const [changes] = mocks.applyMstChanges.mock.calls[0];
    expect(changes).toHaveLength(1);
    expect(changes[0].op).toBe("create");
    expect(changes[0].row.person_import).toBe("Nguyễn Thị Hương");
  });

  it("Thêm MST đã có trong danh sách → cảnh báo inline, khóa nút lưu, không tự chuyển hướng", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("button", { name: "Thêm MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Thêm MST" });
    await user.type(within(dialog).getByLabelText("MST"), ASSIGNED_ITEM.mst);

    // Không tự chuyển hướng: dialog vẫn mở, panel của MST hiện có chưa xuất hiện.
    expect(screen.getByRole("dialog", { name: "Thêm MST" })).toBeTruthy();
    expect(searchParams().get("mst")).toBeNull();
    expect(screen.queryByRole("dialog", { name: new RegExp(ASSIGNED_ITEM.mst) })).toBeNull();

    // Cảnh báo inline hiện ngay dưới ô MST và nút lưu bị khóa.
    expect(within(dialog).getByText(/MST này đã có trong danh sách/)).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Xem MST hiện có" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Thêm MST" })).toBeDisabled();
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    expect(mocks.saveHQAgencyRow).not.toHaveBeenCalled();
  });

  it("cảnh báo MST trùng biến mất khi sửa thành MST chưa có → nút lưu dùng được lại", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("button", { name: "Thêm MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Thêm MST" });
    await user.type(within(dialog).getByLabelText("MST"), ASSIGNED_ITEM.mst);
    expect(within(dialog).getByText(/MST này đã có trong danh sách/)).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Thêm MST" })).toBeDisabled();

    await user.clear(within(dialog).getByLabelText("MST"));
    await user.type(within(dialog).getByLabelText("MST"), "0109999990");

    expect(within(dialog).queryByText(/MST này đã có trong danh sách/)).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Xem MST hiện có" })).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Thêm MST" })).toBeEnabled();
  });

  it("bấm Xem MST hiện có trong cảnh báo → đóng dialog và mở panel của MST đó, không request ghi", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("button", { name: "Thêm MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Thêm MST" });
    await user.type(within(dialog).getByLabelText("MST"), ASSIGNED_ITEM.mst);
    await user.click(within(dialog).getByRole("button", { name: "Xem MST hiện có" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Thêm MST" })).toBeNull();
    });
    expect(searchParams().get("mst")).toBe(ASSIGNED_ITEM.mst);
    expect(await screen.findByRole("dialog", { name: new RegExp(ASSIGNED_ITEM.mst) })).toBeTruthy();
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    expect(mocks.saveHQAgencyRow).not.toHaveBeenCalled();
  });

  it("bố cục Thêm MST: Tên công ty ngay dưới MST, trước phần nhân viên phụ trách và đại lý", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("button", { name: "Thêm MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Thêm MST" });

    const mstInput = within(dialog).getByLabelText("MST");
    const companyInput = within(dialog).getByLabelText("Tên công ty");
    const personsHeading = within(dialog).getByRole("heading", { name: /Nhân viên phụ trách/ });
    const effectiveFromLegend = within(dialog).getByText("Áp dụng từ");
    const agencyInput = within(dialog).getByRole("combobox", { name: "Đại lý" });

    const follows = (before, after) =>
      Boolean(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(mstInput, companyInput)).toBe(true);
    expect(follows(companyInput, personsHeading)).toBe(true);
    expect(follows(personsHeading, effectiveFromLegend)).toBe(true);
    expect(follows(effectiveFromLegend, agencyInput)).toBe(true);
  });

  it("combobox phụ trách không tìm thấy nhân viên → hiện link mở Quản lý tổ đội ở thẻ mới", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("button", { name: "Thêm MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Thêm MST" });

    await user.click(within(dialog).getByRole("combobox", { name: "Phụ trách nhập" }));
    await user.type(screen.getByPlaceholderText("Tìm nhân viên"), "Tên Không Tồn Tại");

    const link = await screen.findByRole("link", { name: /Thêm nhân viên trong Quản lý tổ đội/ });
    expect(link.getAttribute("href")).toBe("?tab=teams");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noreferrer");
  });

  it("Gán cho MST chờ từ row action, chọn Từ đầu → update giai đoạn chờ H3 và ghi agency gợi ý", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: new RegExp(PENDING_ITEM.mst) });
    await user.click(within(row).getByRole("button", { name: "Gán cho MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Gán nhân viên cho 1 MST" });

    expect(within(dialog).queryByLabelText("MST")).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Bỏ Đại lý Gợi Ý" })).toBeTruthy();
    expect(within(dialog).getByRole("radio", { name: "Từ tờ khai đầu tiên 03/01/2026" })).toBeTruthy();
    await chooseStaff(user, dialog, "Phụ trách nhập", "Lê Thị Mai");
    await user.click(within(dialog).getByRole("radio", { name: "Từ đầu" }));
    await user.click(within(dialog).getByRole("button", { name: "Gán nhân viên" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    expect(mocks.saveHQAgencyRow).toHaveBeenCalledWith(
      expect.objectContaining({ mst: PENDING_ITEM.mst, agents: ["Đại lý Gợi Ý"] }),
      expect.objectContaining({ actor: "admin" }),
    );
    const [changes] = mocks.applyMstChanges.mock.calls[0];
    expect(changes).toHaveLength(1);
    expect(changes[0].op).toBe("update");
    expect(changes[0].key).toEqual({ mst: PENDING_ITEM.mst, effective_from: "", effective_to: "" });
    expect(changes[0].row).toMatchObject({
      person_import: "Lê Thị Mai",
      person_export: "",
      team: "Tổ 2",
      effective_from: "",
    });
    expect(mocks.toast.success).toHaveBeenCalledWith("Đã gán nhân viên cho 1 MST", { prefix: false });
  });

  it("Gán cho MST chờ theo ngày tờ khai đầu tiên → auto-preview trong khoảng giai đoạn vừa gán", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: new RegExp(PENDING_ITEM.mst) });
    await user.click(within(row).getByRole("button", { name: "Gán cho MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Gán nhân viên cho 1 MST" });
    await chooseStaff(user, dialog, "Phụ trách nhập", "Lê Thị Mai");
    await user.click(within(dialog).getByRole("button", { name: "Gán nhân viên" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mocks.previewReapply).toHaveBeenCalledTimes(1));
    const previewInput = mocks.previewReapply.mock.calls[0][0];
    expect(previewInput).toMatchObject({ msts: [PENDING_ITEM.mst], from: "2026-01-03" });
    expect(previewInput).not.toHaveProperty("to");
  });

  it("agency save lỗi nhưng persons save thành công → inline lỗi, retry chỉ gọi lại agency", async () => {
    const user = userEvent.setup();
    mocks.saveHQAgencyRow.mockRejectedValueOnce(new Error("Không ghi được đại lý"));
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: new RegExp(PENDING_ITEM.mst) });
    await user.click(within(row).getByRole("button", { name: "Gán cho MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Gán nhân viên cho 1 MST" });
    await chooseStaff(user, dialog, "Phụ trách xuất", "Trần Văn Minh");
    await user.click(within(dialog).getByRole("button", { name: "Gán nhân viên" }));

    expect(await within(dialog).findByText("Không ghi được đại lý")).toBeTruthy();
    expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1);
    expect(mocks.saveHQAgencyRow).toHaveBeenCalledTimes(1);

    await user.click(within(dialog).getByRole("button", { name: "Thử lại phần đại lý" }));

    await waitFor(() => expect(mocks.saveHQAgencyRow).toHaveBeenCalledTimes(2));
    expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Gán nhân viên cho 1 MST" })).toBeNull();
    });
    expect(mocks.toast.success).toHaveBeenCalledWith("Đã gán nhân viên cho 1 MST", { prefix: false });
  });

  it("retry agency trả hq_agency_unknown → giữ dialog, hiện lỗi server và reload danh mục", async () => {
    const user = userEvent.setup();
    mocks.saveHQAgencyRow
      .mockRejectedValueOnce(new Error("Không ghi được đại lý"))
      .mockRejectedValueOnce(Object.assign(new Error("Đại lý không còn trong danh mục."), { code: "hq_agency_unknown", status: 409 }));
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: new RegExp(PENDING_ITEM.mst) });
    await user.click(within(row).getByRole("button", { name: "Gán cho MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Gán nhân viên cho 1 MST" });
    await chooseStaff(user, dialog, "Phụ trách xuất", "Trần Văn Minh");
    await user.click(within(dialog).getByRole("button", { name: "Gán nhân viên" }));
    expect(await within(dialog).findByText("Không ghi được đại lý")).toBeTruthy();

    await user.click(within(dialog).getByRole("button", { name: "Thử lại phần đại lý" }));

    expect(await within(dialog).findByText("Đại lý không còn trong danh mục.")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Gán nhân viên cho 1 MST" })).toBeTruthy();
    await waitFor(() => expect(mocks.reloadAgencyCatalog).toHaveBeenCalledTimes(1));
    expect(mocks.saveHQAgencyRow).toHaveBeenCalledTimes(2);
  });

  it("agency và persons cùng lỗi → không hiện retry riêng phần đại lý vì persons chưa được lưu", async () => {
    const user = userEvent.setup();
    mocks.saveHQAgencyRow.mockRejectedValueOnce(new Error("Không ghi được đại lý"));
    mocks.applyMstChanges.mockRejectedValueOnce(
      Object.assign(new Error("Giai đoạn bị chồng ngày"), { code: "mst_period_overlap", status: 409 }),
    );
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: new RegExp(PENDING_ITEM.mst) });
    await user.click(within(row).getByRole("button", { name: "Gán cho MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Gán nhân viên cho 1 MST" });
    await chooseStaff(user, dialog, "Phụ trách xuất", "Trần Văn Minh");
    await user.click(within(dialog).getByRole("button", { name: "Gán nhân viên" }));

    expect(await within(dialog).findByText("Không ghi được đại lý")).toBeTruthy();
    expect(await within(dialog).findByText("Giai đoạn bị chồng ngày")).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Thử lại phần đại lý" })).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Gán nhân viên" })).toBeEnabled();
  });

  it("agency đã lưu nhưng persons bị 409 overlap → inline server message, retry không ghi lại agency", async () => {
    const user = userEvent.setup();
    const overlap = Object.assign(new Error("Giai đoạn bị chồng ngày"), {
      code: "mst_period_overlap",
      status: 409,
    });
    mocks.applyMstChanges.mockRejectedValueOnce(overlap).mockResolvedValueOnce({ rows: [] });
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: new RegExp(PENDING_ITEM.mst) });
    await user.click(within(row).getByRole("button", { name: "Gán cho MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Gán nhân viên cho 1 MST" });
    await chooseStaff(user, dialog, "Phụ trách nhập", "Lê Thị Mai");
    await user.click(within(dialog).getByRole("button", { name: "Gán nhân viên" }));

    expect(await within(dialog).findByText("Giai đoạn bị chồng ngày")).toBeTruthy();
    expect(mocks.saveHQAgencyRow).toHaveBeenCalledTimes(1);
    expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1);
    expect(mocks.toast.success).not.toHaveBeenCalled();
    await waitFor(() => expect(mocks.getOverview).toHaveBeenCalledTimes(2));
    expect(mocks.getDetail.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(within(dialog).getByRole("button", { name: "Bỏ Đại lý Gợi Ý" })).toBeTruthy();

    await user.click(within(dialog).getByRole("button", { name: "Gán nhân viên" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(2));
    expect(mocks.saveHQAgencyRow).toHaveBeenCalledTimes(1);
    expect(mocks.toast.success).toHaveBeenCalledWith("Đã gán nhân viên cho 1 MST", { prefix: false });
  });

  it.each([
    [PENDING_ITEM, "Chưa có đại lý", "Công ty trong tờ khai:"],
    [ASSIGNED_ITEM, "Đại lý A", "Công ty:"],
  ])("hiện trạng thái đại lý và ẩn tên công ty trùng trong hồ sơ MST $mst", async (item, summary, repeatedLabel) => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();
    await user.click(screen.getByRole("row", { name: new RegExp(item.mst) }));
    const panel = await screen.findByRole("dialog", { name: item.mst });
    await user.click(await within(panel).findByRole("tab", { name: "Vai trò và đại lý" }));
    const agency = await within(panel).findByRole("region", { name: /^Đại lý HQ/ });
    expect(within(agency).getByText(summary)).toBeTruthy();
    expect(within(agency).getByRole("button", { name: "Gán đại lý…" })).toBeTruthy();
    expect(agency.textContent).not.toContain(repeatedLabel);
  });

  it("giữ tên trên tờ khai khi tên đó khác hồ sơ MST", async () => {
    const user = userEvent.setup();
    const detail = makePendingDetail(PENDING_ITEM);
    detail.suggested.company = "Tên khác trên tờ khai";
    mocks.getDetail.mockResolvedValue(detail);
    renderTab();
    await waitForRows();
    await user.click(screen.getByRole("row", { name: new RegExp(PENDING_ITEM.mst) }));
    const panel = await screen.findByRole("dialog", { name: PENDING_ITEM.mst });
    await user.click(await within(panel).findByRole("tab", { name: "Vai trò và đại lý" }));
    const agency = await within(panel).findByRole("region", { name: /^Đại lý HQ/ });
    expect(within(agency).getByText(/Tên khác trên tờ khai/)).toBeTruthy();
  });

  it("Gán đại lý từ panel của MST đã có người → chỉ ghi agency, không đụng phần nhân viên", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("row", { name: new RegExp(ASSIGNED_ITEM.mst) }));
    const panel = await screen.findByRole("dialog", { name: new RegExp(ASSIGNED_ITEM.mst) });
    await within(panel).findByText("01/01/2026 → nay");
    await user.click(within(panel).getByRole("tab", { name: "Vai trò và đại lý" }));
    await user.click(within(panel).getByRole("button", { name: "Gán đại lý…" }));

    const dialog = await screen.findByRole("dialog", { name: `Gán đại lý cho MST ${ASSIGNED_ITEM.mst}` });
    expect(within(dialog).queryByRole("combobox", { name: "Phụ trách nhập" })).toBeNull();
    expect(within(dialog).queryByRole("radio", { name: "Từ đầu" })).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Bỏ Đại lý A" })).toBeTruthy();
    expect(within(dialog).getByText(/Phần nhân viên phụ trách không thay đổi/)).toBeTruthy();

    await user.click(within(dialog).getByRole("button", { name: "Bỏ Đại lý A" }));
    await chooseAgency(user, dialog, "Đại lý Mới");
    await user.click(within(dialog).getByRole("button", { name: "Lưu đại lý" }));

    await waitFor(() => expect(mocks.saveHQAgencyRow).toHaveBeenCalledTimes(1));
    expect(mocks.saveHQAgencyRow).toHaveBeenCalledWith(
      expect.objectContaining({ mst: ASSIGNED_ITEM.mst, agents: ["Đại lý Mới"] }),
      expect.objectContaining({ actor: "admin" }),
    );
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    expect(mocks.toast.success).toHaveBeenCalledWith(`Đã lưu đại lý cho MST ${ASSIGNED_ITEM.mst}`, { prefix: false });
  });

  it("chọn hai đại lý trong Gán đại lý → một agency write với đúng hai label", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    const dialog = await openAgencyDialog(user, ASSIGNED_ITEM);
    await user.click(within(dialog).getByRole("button", { name: "Bỏ Đại lý A" }));
    await user.click(within(dialog).getByRole("combobox", { name: "Đại lý" }));
    await user.click(await screen.findByRole("option", { name: /FCL/ }));
    await user.click(await screen.findByRole("option", { name: /G&B/ }));
    expect(within(dialog).getByRole("button", { name: "Bỏ FCL" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Bỏ G&B" })).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Lưu đại lý" }));

    await waitFor(() => expect(mocks.saveHQAgencyRow).toHaveBeenCalledTimes(1));
    expect(mocks.saveHQAgencyRow).toHaveBeenCalledWith(
      expect.objectContaining({ mst: ASSIGNED_ITEM.mst, agents: ["FCL", "G&B"] }),
      expect.objectContaining({ actor: "admin" }),
    );
  });

  it("gợi ý viết thường được resolve theo canonical label trong danh mục", async () => {
    const user = userEvent.setup();
    mocks.getDetail.mockImplementation(async (mst) => {
      const detail = structuredClone(DETAILS[mst]);
      if (mst === PENDING_ITEM.mst) detail.suggested.agency = "đại lý gợi ý";
      return detail;
    });
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: new RegExp(PENDING_ITEM.mst) });
    await user.click(within(row).getByRole("button", { name: "Gán cho MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Gán nhân viên cho 1 MST" });

    expect(within(dialog).getByRole("button", { name: "Bỏ Đại lý Gợi Ý" })).toBeTruthy();
    expect(within(dialog).queryByText(/chưa có trong danh mục/)).toBeNull();
  });

  it("MST đã có nhiều đại lý thì gợi ý từ khai không thay thế các đại lý hiện có", async () => {
    const user = userEvent.setup();
    mocks.getDetail.mockImplementation(async (mst) => {
      const detail = structuredClone(DETAILS[mst]);
      if (mst === PENDING_ITEM.mst) {
        detail.agency = { agents: ["FCL", "G&B"], company: detail.company };
        detail.suggested.agency = "fcl";
      }
      return detail;
    });
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: new RegExp(PENDING_ITEM.mst) });
    await user.click(within(row).getByRole("button", { name: "Gán cho MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Gán nhân viên cho 1 MST" });

    expect(within(dialog).getByRole("button", { name: "Bỏ FCL" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Bỏ G&B" })).toBeTruthy();
    expect(within(dialog).queryByText(/chưa có trong danh mục/)).toBeNull();
  });

  it("gợi ý không có trong danh mục → không chọn và hiện đúng câu cảnh báo", async () => {
    const user = userEvent.setup();
    mocks.getDetail.mockImplementation(async (mst) => {
      const detail = structuredClone(DETAILS[mst]);
      if (mst === PENDING_ITEM.mst) detail.suggested.agency = "XYZ";
      return detail;
    });
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: new RegExp(PENDING_ITEM.mst) });
    await user.click(within(row).getByRole("button", { name: "Gán cho MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Gán nhân viên cho 1 MST" });

    expect(within(dialog).getByText('Tờ khai ghi đại lý "XYZ" — chưa có trong danh mục.')).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Bỏ XYZ" })).toBeNull();
  });

  it("Gán đại lý bỏ hết lựa chọn của MST đang có đại lý → nút Gỡ đại lý gọi remove binding", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    const dialog = await openAgencyDialog(user, ASSIGNED_ITEM);
    await user.click(within(dialog).getByRole("button", { name: "Bỏ Đại lý A" }));
    const removeButton = within(dialog).getByRole("button", { name: "Gỡ đại lý" });
    await user.click(removeButton);

    await waitFor(() => expect(mocks.deleteHQAgencyRow).toHaveBeenCalledTimes(1));
    expect(mocks.deleteHQAgencyRow).toHaveBeenCalledWith(
      ASSIGNED_ITEM.mst,
      expect.objectContaining({ actor: "admin" }),
    );
    expect(mocks.saveHQAgencyRow).not.toHaveBeenCalled();
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    expect(mocks.toast.success).toHaveBeenCalledWith(`Đã gỡ đại lý của MST ${ASSIGNED_ITEM.mst}`, { prefix: false });
  });

  it("Gán đại lý để trống cho MST chưa có đại lý → lỗi inline và không request", async () => {
    const user = userEvent.setup();
    mocks.getDetail.mockImplementation(async (mst) => {
      const detail = structuredClone(DETAILS[mst]);
      if (mst === PENDING_ITEM.mst) detail.suggested.agency = null;
      return detail;
    });
    renderTab();
    await waitForRows();

    const dialog = await openAgencyDialog(user, PENDING_ITEM);
    await user.click(within(dialog).getByRole("button", { name: "Lưu đại lý" }));

    expect(await within(dialog).findByText("Chọn đại lý hoặc bấm Hủy.")).toBeTruthy();
    expect(mocks.saveHQAgencyRow).not.toHaveBeenCalled();
    expect(mocks.deleteHQAgencyRow).not.toHaveBeenCalled();
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
  });

  it("server trả hq_agency_unknown → dialog mở lại với server message và reload danh mục", async () => {
    const user = userEvent.setup();
    mocks.saveHQAgencyRow.mockRejectedValueOnce(
      Object.assign(new Error("Đại lý không còn trong danh mục."), { code: "hq_agency_unknown", status: 409 }),
    );
    renderTab();
    await waitForRows();

    const dialog = await openAgencyDialog(user, ASSIGNED_ITEM);
    await user.click(within(dialog).getByRole("button", { name: "Bỏ Đại lý A" }));
    await chooseAgency(user, dialog, "Đại lý Mới");
    await user.click(within(dialog).getByRole("button", { name: "Lưu đại lý" }));

    expect(await within(dialog).findByText("Đại lý không còn trong danh mục.")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: `Gán đại lý cho MST ${ASSIGNED_ITEM.mst}` })).toBeTruthy();
    await waitFor(() => expect(mocks.reloadAgencyCatalog).toHaveBeenCalledTimes(1));
  });

  it("Gán nhân viên bulk cho 2 MST chờ → một batch 2 update, không agency write, toast đúng số", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("checkbox", { name: `Chọn ${PENDING_ITEM.mst}` }));
    await user.click(screen.getByRole("checkbox", { name: `Chọn ${PENDING_ITEM_2.mst}` }));
    await user.click(screen.getByRole("button", { name: "Gán nhân viên" }));
    const dialog = await screen.findByRole("dialog", { name: "Gán nhân viên cho 2 MST" });

    expect(within(dialog).queryByRole("combobox", { name: "Đại lý" })).toBeNull();
    expect(within(dialog).queryByLabelText("Tên công ty")).toBeNull();
    await chooseStaff(user, dialog, "Phụ trách nhập", "Nguyễn Thị Hương");
    await user.click(within(dialog).getByRole("button", { name: "Gán nhân viên" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    expect(mocks.saveHQAgencyRow).not.toHaveBeenCalled();
    const [changes] = mocks.applyMstChanges.mock.calls[0];
    expect(changes).toHaveLength(2);
    expect(changes.map((change) => change.op)).toEqual(["update", "update"]);
    expect(changes.map((change) => change.row.mst)).toEqual([PENDING_ITEM.mst, PENDING_ITEM_2.mst]);
    expect(mocks.toast.success).toHaveBeenCalledWith("Đã gán nhân viên cho 2 MST", { prefix: false });
  });

  it("bulk có một MST bị từ chối → liệt kê refusal trong dialog và không gửi batch nào", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("checkbox", { name: `Chọn ${ASSIGNED_ITEM.mst}` }));
    await user.click(screen.getByRole("checkbox", { name: `Chọn ${PENDING_ITEM.mst}` }));
    await user.click(screen.getByRole("button", { name: "Gán nhân viên" }));
    const dialog = await screen.findByRole("dialog", { name: "Gán nhân viên cho 2 MST" });
    await chooseStaff(user, dialog, "Phụ trách nhập", "Nguyễn Thị Hương");
    await user.click(within(dialog).getByRole("button", { name: "Gán nhân viên" }));

    expect(await within(dialog).findByText("Không gán được 1 MST")).toBeTruthy();
    expect(within(dialog).getByText(new RegExp(`${ASSIGNED_ITEM.mst}: Chọn ngày bắt đầu áp dụng`))).toBeTruthy();
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    expect(mocks.saveHQAgencyRow).not.toHaveBeenCalled();
  });

  it("Chuyển giao từ 01/07/2026 → note đúng người và 30/06/2026, request update rồi create H2, ẩn công ty/đại lý", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: new RegExp(ASSIGNED_ITEM.mst) });
    await user.click(within(row).getByRole("button", { name: "Chuyển giao" }));
    const dialog = await screen.findByRole("dialog", { name: `Chuyển giao MST ${ASSIGNED_ITEM.mst}` });

    expect(within(dialog).queryByLabelText("Tên công ty")).toBeNull();
    expect(within(dialog).queryByRole("combobox", { name: "Đại lý" })).toBeNull();
    expect(within(dialog).queryByRole("radio", { name: "Từ đầu" })).toBeNull();
    expect(within(dialog).queryByRole("radio", { name: /Từ tờ khai đầu tiên/ })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText("Ngày áp dụng"), { target: { value: "2026-07-01" } });
    await chooseStaff(user, dialog, "Phụ trách nhập", "Lê Thị Mai");

    expect(
      within(dialog).getByText(/Giai đoạn hiện tại \(Nguyễn Thị Hương, Trần Văn Minh\) kết thúc ngày 30\/06\/2026/),
    ).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Chuyển giao" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    const [changes] = mocks.applyMstChanges.mock.calls[0];
    expect(changes.map((change) => change.op)).toEqual(["update", "create"]);
    expect(changes[0].row.effective_to).toBe("2026-06-30");
    expect(changes[1].row).toMatchObject({
      mst: ASSIGNED_ITEM.mst,
      company: ASSIGNED_ITEM.company,
      person_import: "Lê Thị Mai",
      team: "Tổ 2",
      effective_from: "2026-07-01",
    });
    expect(mocks.saveHQAgencyRow).not.toHaveBeenCalled();
    expect(mocks.toast.success).toHaveBeenCalledWith(`Đã chuyển giao MST ${ASSIGNED_ITEM.mst}`, { prefix: false });
  });

  it("Chuyển giao đúng ngày bắt đầu giai đoạn đang chạy → H4 trong dialog và không request", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: new RegExp(ASSIGNED_ITEM.mst) });
    await user.click(within(row).getByRole("button", { name: "Chuyển giao" }));
    const dialog = await screen.findByRole("dialog", { name: `Chuyển giao MST ${ASSIGNED_ITEM.mst}` });
    fireEvent.change(within(dialog).getByLabelText("Ngày áp dụng"), { target: { value: "2026-01-01" } });
    await chooseStaff(user, dialog, "Phụ trách nhập", "Lê Thị Mai");
    await user.click(within(dialog).getByRole("button", { name: "Chuyển giao" }));

    expect(
      await within(dialog).findByText(/Giai đoạn hiện tại cũng bắt đầu ngày 01\/01\/2026/),
    ).toBeTruthy();
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    expect(within(dialog).getByRole("button", { name: "Chuyển giao" })).toBeEnabled();
  });

  it("server trả 409 mst_period_overlap → inline message, giữ fields, tải lại overview và không toast", async () => {
    const user = userEvent.setup();
    const overlap = Object.assign(new Error("Giai đoạn mới chồng với giai đoạn hiện có"), {
      code: "mst_period_overlap",
      status: 409,
    });
    mocks.applyMstChanges.mockRejectedValueOnce(overlap);
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: new RegExp(ASSIGNED_ITEM.mst) });
    await user.click(within(row).getByRole("button", { name: "Chuyển giao" }));
    const dialog = await screen.findByRole("dialog", { name: `Chuyển giao MST ${ASSIGNED_ITEM.mst}` });
    fireEvent.change(within(dialog).getByLabelText("Ngày áp dụng"), { target: { value: "2026-07-01" } });
    await chooseStaff(user, dialog, "Phụ trách nhập", "Lê Thị Mai");
    await user.click(within(dialog).getByRole("button", { name: "Chuyển giao" }));

    expect(await within(dialog).findByText("Giai đoạn mới chồng với giai đoạn hiện có")).toBeTruthy();
    expect(within(dialog).getByLabelText("Ngày áp dụng")).toHaveValue("01/07/2026");
    await waitFor(() => expect(mocks.getOverview).toHaveBeenCalledTimes(2));
    expect(mocks.toast.success).not.toHaveBeenCalled();
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });

  it("server trả 409 mst_row_stale → inline message, giữ giá trị fields, tải lại overview, không toast", async () => {
    const user = userEvent.setup();
    const stale = Object.assign(new Error("Dòng đã bị người khác sửa"), {
      code: "mst_row_stale",
      status: 409,
    });
    mocks.applyMstChanges.mockRejectedValueOnce(stale);
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: new RegExp(ASSIGNED_ITEM.mst) });
    await user.click(within(row).getByRole("button", { name: "Chuyển giao" }));
    const dialog = await screen.findByRole("dialog", { name: `Chuyển giao MST ${ASSIGNED_ITEM.mst}` });
    fireEvent.change(within(dialog).getByLabelText("Ngày áp dụng"), { target: { value: "2026-07-01" } });
    await chooseStaff(user, dialog, "Phụ trách nhập", "Lê Thị Mai");
    await user.click(within(dialog).getByRole("button", { name: "Chuyển giao" }));

    expect(await within(dialog).findByText("Dòng đã bị người khác sửa")).toBeTruthy();
    expect(within(dialog).getByLabelText("Ngày áp dụng")).toHaveValue("01/07/2026");
    await waitFor(() => expect(mocks.getOverview).toHaveBeenCalledTimes(2));
    expect(mocks.toast.success).not.toHaveBeenCalled();
    expect(mocks.toast.error).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: `Chuyển giao MST ${ASSIGNED_ITEM.mst}` })).toBeTruthy();
  });

  it("network error khi lưu → toast lỗi và dialog vẫn mở", async () => {
    const user = userEvent.setup();
    mocks.applyMstChanges.mockRejectedValueOnce(new Error("network down"));
    renderTab();
    await waitForRows();

    const row = screen.getByRole("row", { name: new RegExp(ASSIGNED_ITEM.mst) });
    await user.click(within(row).getByRole("button", { name: "Chuyển giao" }));
    const dialog = await screen.findByRole("dialog", { name: `Chuyển giao MST ${ASSIGNED_ITEM.mst}` });
    fireEvent.change(within(dialog).getByLabelText("Ngày áp dụng"), { target: { value: "2026-07-01" } });
    await chooseStaff(user, dialog, "Phụ trách nhập", "Lê Thị Mai");
    await user.click(within(dialog).getByRole("button", { name: "Chuyển giao" }));

    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith("network down", { prefix: false }));
    expect(screen.getByRole("dialog", { name: `Chuyển giao MST ${ASSIGNED_ITEM.mst}` })).toBeTruthy();
    expect(mocks.getOverview).toHaveBeenCalledTimes(1);
  });

  it("Sửa giai đoạn đổi người xuất → update đúng row và toast Đã lưu giai đoạn", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("row", { name: new RegExp(ASSIGNED_ITEM.mst) }));
    const panel = await screen.findByRole("dialog", { name: new RegExp(ASSIGNED_ITEM.mst) });
    await within(panel).findByText("01/01/2026 → nay");
    fireEvent.click(within(panel).getByRole("button", { name: "Sửa giai đoạn" }));
    const dialog = await screen.findByRole("dialog", { name: "Sửa giai đoạn" });

    await chooseStaff(user, dialog, "Phụ trách xuất", "Lê Thị Mai");
    await user.click(within(dialog).getByRole("button", { name: "Lưu giai đoạn" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    const [changes] = mocks.applyMstChanges.mock.calls[0];
    expect(changes).toHaveLength(1);
    expect(changes[0].op).toBe("update");
    expect(changes[0].row).toMatchObject({
      mst: ASSIGNED_ITEM.mst,
      person_import: "Nguyễn Thị Hương",
      person_export: "Lê Thị Mai",
      team: "Tổ 1",
      effective_from: "2026-01-01",
      effective_to: "",
    });
    expect(mocks.toast.success).toHaveBeenCalledWith("Đã lưu giai đoạn", { prefix: false });
  });

  it("Sửa giai đoạn bị 409 stale → inline message, giữ giá trị đã nhập và tải lại detail/overview", async () => {
    const user = userEvent.setup();
    const stale = Object.assign(new Error("Dòng đã bị người khác sửa"), {
      code: "mst_row_stale",
      status: 409,
    });
    mocks.applyMstChanges.mockRejectedValueOnce(stale);
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("row", { name: new RegExp(ASSIGNED_ITEM.mst) }));
    const panel = await screen.findByRole("dialog", { name: new RegExp(ASSIGNED_ITEM.mst) });
    await within(panel).findByText("01/01/2026 → nay");
    fireEvent.click(within(panel).getByRole("button", { name: "Sửa giai đoạn" }));
    const dialog = await screen.findByRole("dialog", { name: "Sửa giai đoạn" });

    await chooseStaff(user, dialog, "Phụ trách xuất", "Lê Thị Mai");
    await user.click(within(dialog).getByRole("button", { name: "Lưu giai đoạn" }));

    expect(await within(dialog).findByText("Dòng đã bị người khác sửa")).toBeTruthy();
    expect(within(dialog).getByRole("combobox", { name: "Phụ trách xuất" }).textContent).toContain("Lê Thị Mai");
    await waitFor(() => expect(mocks.getDetail).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mocks.getOverview).toHaveBeenCalledTimes(2));
    expect(mocks.toast.success).not.toHaveBeenCalled();
    expect(mocks.toast.error).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Sửa giai đoạn" })).toBeTruthy();
  });

  it("Kết thúc giai đoạn với một ngày → update effective_to và toast Đã kết thúc giai đoạn", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("row", { name: new RegExp(ASSIGNED_ITEM.mst) }));
    const panel = await screen.findByRole("dialog", { name: new RegExp(ASSIGNED_ITEM.mst) });
    await within(panel).findByText("01/01/2026 → nay");
    fireEvent.click(within(panel).getByRole("button", { name: "Kết thúc giai đoạn" }));
    const dialog = await screen.findByRole("dialog", { name: "Kết thúc giai đoạn" });

    fireEvent.change(within(dialog).getByLabelText("Ngày kết thúc"), { target: { value: "2026-11-30" } });
    await user.click(within(dialog).getByRole("button", { name: "Kết thúc giai đoạn" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    const [changes] = mocks.applyMstChanges.mock.calls[0];
    expect(changes).toHaveLength(1);
    expect(changes[0].op).toBe("update");
    expect(changes[0].row.effective_to).toBe("2026-11-30");
    expect(mocks.toast.success).toHaveBeenCalledWith("Đã kết thúc giai đoạn", { prefix: false });
    await waitFor(() => expect(mocks.previewReapply).toHaveBeenCalledTimes(1));
    expect(mocks.previewReapply.mock.calls[0][0]).toMatchObject({
      msts: [ASSIGNED_ITEM.mst],
      from: "2026-01-01",
      to: "2026-11-30",
    });
  });

  it("Kết thúc giai đoạn để trống ngày → báo phải chọn ngày và không gửi request", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("row", { name: new RegExp(ASSIGNED_ITEM.mst) }));
    const panel = await screen.findByRole("dialog", { name: new RegExp(ASSIGNED_ITEM.mst) });
    await within(panel).findByText("01/01/2026 → nay");
    fireEvent.click(within(panel).getByRole("button", { name: "Kết thúc giai đoạn" }));
    const dialog = await screen.findByRole("dialog", { name: "Kết thúc giai đoạn" });

    await user.click(within(dialog).getByRole("button", { name: "Kết thúc giai đoạn" }));

    expect(await within(dialog).findByText("Chọn ngày kết thúc.")).toBeTruthy();
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    expect(within(dialog).getByRole("button", { name: "Kết thúc giai đoạn" })).toBeEnabled();
  });

  it("Xóa giai đoạn được xác nhận → gửi delete change và toast Đã xóa giai đoạn", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("row", { name: new RegExp(ASSIGNED_ITEM.mst) }));
    const panel = await screen.findByRole("dialog", { name: new RegExp(ASSIGNED_ITEM.mst) });
    fireEvent.click(within(panel).getByRole("button", { name: "Xóa giai đoạn" }));

    const confirmDialog = await screen.findByRole("alertdialog");
    expect(confirmDialog.textContent).toContain(`Xóa giai đoạn 01/01/2026 → nay của MST ${ASSIGNED_ITEM.mst}?`);
    expect(confirmDialog.textContent).toContain("Lịch sử thay đổi vẫn được giữ.");
    await user.click(within(confirmDialog).getByRole("button", { name: "Xóa giai đoạn" }));

    await waitFor(() => expect(mocks.applyMstChanges).toHaveBeenCalledTimes(1));
    const [changes] = mocks.applyMstChanges.mock.calls[0];
    expect(changes).toHaveLength(1);
    expect(changes[0].op).toBe("delete");
    expect(changes[0].key).toEqual({ mst: ASSIGNED_ITEM.mst, effective_from: "2026-01-01", effective_to: "" });
    expect(mocks.toast.success).toHaveBeenCalledWith("Đã xóa giai đoạn", { prefix: false });
    expect(mocks.previewReapply).not.toHaveBeenCalled();
  });

  it("Xóa giai đoạn bị 409 stale → toast lỗi và tải lại detail/overview", async () => {
    const user = userEvent.setup();
    const stale = Object.assign(new Error("Dòng đã bị người khác sửa"), {
      code: "mst_row_stale",
      status: 409,
    });
    mocks.applyMstChanges.mockRejectedValueOnce(stale);
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("row", { name: new RegExp(ASSIGNED_ITEM.mst) }));
    const panel = await screen.findByRole("dialog", { name: new RegExp(ASSIGNED_ITEM.mst) });
    await within(panel).findByText("01/01/2026 → nay");
    fireEvent.click(within(panel).getByRole("button", { name: "Xóa giai đoạn" }));
    const confirmDialog = await screen.findByRole("alertdialog");
    await user.click(within(confirmDialog).getByRole("button", { name: "Xóa giai đoạn" }));

    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith("Dòng đã bị người khác sửa", { prefix: false }));
    await waitFor(() => expect(mocks.getDetail).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mocks.getOverview).toHaveBeenCalledTimes(2));
    expect(mocks.toast.success).not.toHaveBeenCalled();
  });

  it("Xóa giai đoạn bị hủy trong confirm → không gửi request", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("row", { name: new RegExp(ASSIGNED_ITEM.mst) }));
    const panel = await screen.findByRole("dialog", { name: new RegExp(ASSIGNED_ITEM.mst) });
    fireEvent.click(within(panel).getByRole("button", { name: "Xóa giai đoạn" }));
    const confirmDialog = await screen.findByRole("alertdialog");
    await user.click(within(confirmDialog).getByRole("button", { name: "Hủy" }));

    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    expect(mocks.toast.success).not.toHaveBeenCalled();
  });

  it("canEdit=false → không có Thêm MST, checkbox, row action, bulk control hay panel action ghi", async () => {
    const user = userEvent.setup();
    renderTab({ canEdit: false });
    await waitForRows();

    expect(screen.queryByRole("button", { name: "Thêm MST" })).toBeNull();
    expect(screen.queryByRole("checkbox", { name: `Chọn ${PENDING_ITEM.mst}` })).toBeNull();
    expect(screen.queryByRole("button", { name: "Gán cho MST" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Chuyển giao" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Gán nhân viên" })).toBeNull();

    await user.click(screen.getByRole("row", { name: new RegExp(ASSIGNED_ITEM.mst) }));
    const panel = await screen.findByRole("dialog", { name: new RegExp(ASSIGNED_ITEM.mst) });
    await within(panel).findByText("01/01/2026 → nay");
    expect(within(panel).queryByRole("button", { name: "Sửa giai đoạn" })).toBeNull();
    expect(within(panel).queryByRole("button", { name: "Kết thúc giai đoạn" })).toBeNull();
    expect(within(panel).queryByRole("button", { name: "Xóa giai đoạn" })).toBeNull();
    expect(within(panel).queryByRole("button", { name: "Áp dụng lại cho tờ khai" })).toBeNull();
  });

  it("keyboard trên checkbox/row action không kích hoạt mở panel của hàng", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    const checkbox = screen.getByRole("checkbox", { name: `Chọn ${PENDING_ITEM.mst}` });
    checkbox.focus();
    await user.keyboard(" ");
    expect(searchParams().get("mst")).toBeNull();

    const row = screen.getByRole("row", { name: new RegExp(PENDING_ITEM.mst) });
    within(row).getByRole("button", { name: "Gán cho MST" }).focus();
    await user.keyboard("{Enter}");

    expect(await screen.findByRole("dialog", { name: "Gán nhân viên cho 1 MST" })).toBeTruthy();
    expect(searchParams().get("mst")).toBeNull();
  });

  it("không chọn người nào → H9 trong dialog, không request và nút lưu vẫn dùng được", async () => {
    const user = userEvent.setup();
    renderTab();
    await waitForRows();

    await user.click(screen.getByRole("button", { name: "Thêm MST" }));
    const dialog = await screen.findByRole("dialog", { name: "Thêm MST" });
    await user.type(within(dialog).getByLabelText("MST"), "0109999997");
    await user.click(within(dialog).getByRole("button", { name: "Thêm MST" }));

    expect(await within(dialog).findByText("Chọn ít nhất một người phụ trách.")).toBeTruthy();
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
    expect(mocks.saveHQAgencyRow).not.toHaveBeenCalled();
    expect(within(dialog).getByRole("button", { name: "Thêm MST" })).toBeEnabled();
  });
});
