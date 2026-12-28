import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";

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



// ecus-operator-attribution D3 (design 6.3): link "Mở Gán MST" của dialog Xử lý lệch mang mst,
// handoverTo, handoverFrom — panel MST mở, dialog chuyển giao mở điền sẵn người và ngày, hai tham
// số bị xoá khỏi URL.
const HANDOVER_URL = `/?tab=mst-hq&mstTab=mst&mst=${MST}&handoverTo=${encodeURIComponent("Trần Văn Minh")}&handoverFrom=2026-07-23`;

describe("MstPeriodsTab — link chuyển giao từ Xử lý lệch", () => {
  it.each(["not_required", "review"])("MST %s chỉ mở hồ sơ dù link có sẵn người chuyển giao", async (state) => {
    setUrl(HANDOVER_URL);
    // Bảng đang có vai trò cũ, truy vấn hồ sơ mới nhất đã nhận phạm vi chỉ dịch vụ.
    mocks.getDetail.mockResolvedValue({ ...ASSIGNED_DETAIL, state });
    renderTab();
    const profile = await screen.findByRole("dialog", { name: MST });
    await waitFor(() => expect(window.location.search).not.toContain("handoverTo"));
    expect(window.location.search).not.toContain("handoverFrom");
    expect(window.location.search).toContain(`mst=${MST}`);
    expect(screen.queryByRole("dialog", { name: `Chuyển giao MST ${MST}` })).toBeNull();
    expect(within(profile).getByText("Quan hệ với Golden")).toBeTruthy();
    expect(within(profile).getByText(state === "review" ? "Cần kiểm tra" : "Không cần gán")).toBeTruthy();
    expect(mocks.applyMstChanges).not.toHaveBeenCalled();
  });

  it("mở dialog chuyển giao điền sẵn Trần Văn Minh từ 23/07/2026 rồi xoá handoverTo/handoverFrom", async () => {
    setUrl(HANDOVER_URL);
    renderTab();
    const dialog = await screen.findByRole("dialog", { name: `Chuyển giao MST ${MST}` });
    expect(within(dialog).getAllByText("Trần Văn Minh").length).toBeGreaterThan(0);
    expect(within(dialog).getByDisplayValue("23/07/2026")).toBeTruthy();
    await waitFor(() => expect(window.location.search).not.toContain("handoverTo"));
    expect(window.location.search).not.toContain("handoverFrom");
    expect(window.location.search).toContain(`mst=${MST}`);
  });

  it("người chỉ xem: không mở dialog", async () => {
    setUrl(HANDOVER_URL);
    renderTab({ canEdit: false });
    await waitForRows();
    expect(screen.queryByRole("dialog", { name: `Chuyển giao MST ${MST}` })).toBeNull();
  });
});
