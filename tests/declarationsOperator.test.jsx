import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AppDialogProvider } from "@/hooks/useAppDialog";

// D2 của spec ecus-operator-attribution (design 6.2): badge trạng thái người làm, hai số mới của
// dải số, khối "Người truyền" trong panel. Mock đúng ranh giới mạng như test panel của đợt 1.

const { apiStub, toastSuccess, toastError } = vi.hoisted(() => ({
  apiStub: { getDetail: vi.fn(), bulk: vi.fn() },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../src/components/declarations/declarationsApi.js", () => ({ createDeclarationsApi: () => apiStub }));
vi.mock("../src/components/team-roster/teamRosterApi.js", () => ({
  createTeamRosterApi: () => ({ getOverview: vi.fn(async () => ({ ok: true, roster: { teams: [] } })) }),
}));
vi.mock("../src/lib/hqAgencyCatalogApi.js", () => ({ createHqAgencyCatalogApi: () => ({ list: vi.fn(async () => []) }) }));
vi.mock("../src/shared/toast.js", () => ({ toast: { success: toastSuccess, error: toastError } }));

import OperatorStateBadge from "@/components/declarations/operator/OperatorStateBadge.jsx";
import { rowOperatorState } from "@/components/declarations/operator/operatorState.js";
import DeclNumbersStrip from "@/components/declarations/DeclNumbersStrip.jsx";
import DeclDetailPanel from "@/components/declarations/DeclDetailPanel.jsx";
import { readDeclarationsUrlState } from "@/components/declarations/model/urlState.js";
import { declRowView } from "@/components/declarations/model/rowView.js";

const KEY = "10887527550_HCM";

const operator = (overrides = {}) => ({
  state: "mismatch",
  actualStaff: "Nguyễn Văn Học",
  transmitPc: "MRHOC",
  transmitSource: "official",
  officialPc: "MRHOC",
  officialAt: "2026-12-01 17:13:12",
  provisionalPc: "MRHOC",
  provisionalAt: "2026-12-01 15:24:01",
  draftPc: "MRHOC",
  draftFields: 31,
  isImportXml: false,
  ...overrides,
});

const detailRow = (overrides = {}) => ({
  so_tk: "10887527550",
  branch: "HCM",
  key: KEY,
  declared_at: "2026-12-01",
  mst: "0999000031",
  company_name: "Công ty Thử",
  customs_type_code: "E31",
  item_count: 3,
  license_count: 0,
  co_line_count: 0,
  staff_name_snapshot: "Lê Thị Thanh",
  team_name_snapshot: "Tổ 1",
  reviewed: false,
  licenseReconcileState: "current",
  late: false,
  deleted_at: null,
  operator: operator(),
  ...overrides,
});

const ACCESS_EDITOR = { canViewList: true, canEditRows: true, canReviewRows: true, visibleTabs: ["list"] };
const ACCESS_GUEST = { ...ACCESS_EDITOR, canEditRows: false, canReviewRows: false };

function renderPanel({ row = detailRow(), access = ACCESS_EDITOR, onChanged = vi.fn(async () => {}) } = {}) {
  apiStub.getDetail.mockResolvedValue({ ok: true, row, events: [], eventsHidden: false, slips: [] });
  render(
    <DeclDetailPanel declKey={KEY} dtab="info" access={access} onClose={vi.fn()} onDtabChange={vi.fn()} onChanged={onChanged} />,
    { wrapper: AppDialogProvider },
  );
  return { onChanged };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("rowOperatorState", () => {
  it("dùng row.operatorState khi có, không thì row.operator.state; không có gì thì rỗng", () => {
    expect(rowOperatorState({ operatorState: "match", operator: { state: "mismatch" } })).toBe("match");
    expect(rowOperatorState({ operator: { state: "auto_split" } })).toBe("auto_split");
    expect(rowOperatorState({ operator: null })).toBe("");
    expect(rowOperatorState(null)).toBe("");
  });

  it("declRowView giữ operator của máy chủ", () => {
    expect(declRowView({ so_tk: "1", operator: { state: "mismatch" } }).operator).toEqual({ state: "mismatch" });
    expect(declRowView({ so_tk: "1" }).operator).toBeNull();
  });
});

describe("OperatorStateBadge (design 6.2)", () => {
  it.each([
    ["mismatch", "Lệch người làm"],
    ["pending_machine", "Máy chờ quy đổi"],
    ["external", "XML từ máy ngoài"],
    ["settled_actual", "Làm hộ"],
    ["auto_split", "Tự chia"],
    ["shared_only", "Chỉ có máy chung"],
  ])("%s -> %s", (state, label) => {
    render(<OperatorStateBadge row={{ operator: { state } }} />);
    expect(screen.getByTestId("operator-state-badge").textContent).toBe(label);
  });

  it("chỉ có máy chung là badge mờ; lệch người làm dùng tông cảnh báo", () => {
    render(<OperatorStateBadge row={{ operator: { state: "shared_only" } }} />);
    expect(screen.getByTestId("operator-state-badge").className).toContain("text-ds-text-secondary");
    cleanup();
    render(<OperatorStateBadge row={{ operator: { state: "mismatch" } }} />);
    expect(screen.getByTestId("operator-state-badge").className).toContain("text-ds-warning-text");
  });

  it.each(["match", "unassigned", "no_data", "settled_keep", ""])("%s: không có badge", (state) => {
    render(<OperatorStateBadge row={{ operator: state ? { state } : null }} />);
    expect(screen.queryByTestId("operator-state-badge")).toBeNull();
  });
});

describe("DeclNumbersStrip: hai số người làm", () => {
  const STRIP = { total: 10, noStaff: 0, noTeam: 0, stale: 0, late: 0, unreviewed: 10, mismatch: 4, pendingMachine: 2 };

  it("hiện '4 lệch người làm' và '2 máy chờ quy đổi', bấm là bật cờ tương ứng", async () => {
    const user = userEvent.setup();
    const onToggleFlag = vi.fn();
    render(<DeclNumbersStrip strip={STRIP} activeFlags={["mismatch"]} onToggleFlag={onToggleFlag} />);
    const mismatch = screen.getByRole("button", { name: "Lọc: lệch người làm" });
    expect(mismatch.getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Lọc: máy chờ quy đổi" }));
    expect(onToggleFlag).toHaveBeenCalledWith("pendingMachine");
  });

  it("bằng 0 thì ẩn hẳn", () => {
    render(<DeclNumbersStrip strip={{ ...STRIP, mismatch: 0, pendingMachine: 0 }} onToggleFlag={vi.fn()} />);
    const strip = screen.getByTestId("decl-numbers-strip");
    expect(within(strip).queryByText("lệch người làm")).toBeNull();
    expect(within(strip).queryByText("máy chờ quy đổi")).toBeNull();
  });

  it("cờ mismatch và pendingMachine sống trong URL như các cờ khác", () => {
    expect(readDeclarationsUrlState("?flags=mismatch,pendingMachine,xyz").flags).toBe("mismatch,pendingMachine");
  });
});

describe("Khối Người truyền trong panel (design 6.2)", () => {
  it("người + máy, nguồn bằng chữ, ba máy kèm giờ", async () => {
    renderPanel();
    const block = await screen.findByTestId("operator-block");
    expect(within(block).getByText("Người truyền")).toBeTruthy();
    expect(block.textContent).toContain("Nguyễn Văn Học (máy MRHOC)");
    expect(block.textContent).toContain("khai chính thức");
    const summary = within(block).getByText("Các bước khai trên ECUS");
    expect(summary.closest("details").open).toBe(false);
    await userEvent.click(summary);
    expect(within(block).getByText("Khai chính thức: MRHOC 01/12/2026 17:13")).toBeTruthy();
    expect(within(block).getByText("Khai tạm: MRHOC 15:24")).toBeTruthy();
    expect(within(block).getByText("Nhập nháp: MRHOC (31 trường)")).toBeTruthy();
    expect(block.textContent).not.toContain("Tờ nhập từ XML");
  });

  it("tờ nhập từ XML: có dòng 'Tờ nhập từ XML'; máy chưa quy đổi: chỉ tên máy và link sang tab Máy tính", async () => {
    renderPanel({
      row: detailRow({
        operator: operator({ state: "pending_machine", actualStaff: "", transmitPc: "NEWPC", officialPc: "NEWPC", isImportXml: true, provisionalPc: "", draftPc: "" }),
      }),
    });
    const block = await screen.findByTestId("operator-block");
    expect(block.textContent).toContain("Tờ nhập từ XML");
    const link = within(block).getByRole("link", { name: "Quy đổi máy NEWPC ở tab Máy tính" });
    expect(link.getAttribute("href")).toBe("?tab=mst-hq&mstTab=machines");
  });

  it("tờ chưa gán người: gợi ý và nút Gán cho <người> — một POST /bulk rồi tải lại", async () => {
    const user = userEvent.setup();
    apiStub.bulk.mockResolvedValue({ ok: true, changed: 1 });
    const { onChanged } = renderPanel({
      row: detailRow({ staff_name_snapshot: "", operator: operator({ state: "unassigned" }) }),
    });
    const block = await screen.findByTestId("operator-block");
    expect(block.textContent).toContain("Gợi ý: Nguyễn Văn Học (máy MRHOC)");
    await user.click(within(block).getByRole("button", { name: "Gán cho Nguyễn Văn Học" }));
    await waitFor(() => expect(apiStub.bulk).toHaveBeenCalledWith([KEY], { nhan_vien: "Nguyễn Văn Học" }));
    expect(apiStub.bulk).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(toastSuccess).toHaveBeenCalledWith("Đã gán tờ khai cho Nguyễn Văn Học.", { prefix: false });
  });

  it("báo đúng lỗi riêng của tờ khai khi gán theo người truyền", async () => {
    apiStub.bulk.mockResolvedValue({ ok: true, changed: 0, failed: [{ key: KEY, message: "Không còn tờ khai này" }] });
    const { onChanged } = renderPanel({
      row: detailRow({ staff_name_snapshot: "", operator: operator({ state: "unassigned" }) }),
    });
    await userEvent.click(await screen.findByRole("button", { name: "Gán cho Nguyễn Văn Học" }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Không còn tờ khai này", { prefix: false }));
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("khách: thấy khối, không có nút gán", async () => {
    renderPanel({ access: ACCESS_GUEST, row: detailRow({ staff_name_snapshot: "", operator: operator({ state: "unassigned" }) }) });
    const block = await screen.findByTestId("operator-block");
    expect(block.textContent).toContain("Gợi ý: Nguyễn Văn Học (máy MRHOC)");
    expect(within(block).queryByRole("button")).toBeNull();
  });

  it("operator null: không có khối", async () => {
    renderPanel({ row: detailRow({ operator: null }) });
    await screen.findByText("Công ty Thử");
    expect(screen.queryByTestId("operator-block")).toBeNull();
  });
});
