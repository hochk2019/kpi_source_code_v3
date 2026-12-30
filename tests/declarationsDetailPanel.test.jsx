import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render as testingRender, screen, waitFor } from "@testing-library/react";

import DeclarationsListTab from "@/components/declarations/DeclarationsListTab.jsx";
import DeclDetailPanel from "@/components/declarations/DeclDetailPanel.jsx";
import { AppDialogProvider } from "@/hooks/useAppDialog";

vi.unmock("@/hooks/useAppDialog.tsx");

const render = (element) => testingRender(element, { wrapper: AppDialogProvider });

// Test panel chi tiết tờ khai (design 7.4, task C4). Mock đúng ranh giới mạng: client
// declarationsApi + client danh mục tổ đội mà form sửa nạp lười. Không bao
// giờ chạm legacy decl_rows_v1.

const { apiStub, toastSuccess, toastError, rosterOverview } = vi.hoisted(() => ({
  apiStub: {
    getPage: vi.fn(),
    getDetail: vi.fn(),
    bulk: vi.fn(),
    listManualAgencies: vi.fn(),
    previewAgencyEdit: vi.fn(),
    applyAgencyEdit: vi.fn(),
    patchLicenses: vi.fn(),
    review: vi.fn(),
    unreview: vi.fn(),
    deleteRows: vi.fn(),
    restoreRows: vi.fn(),
    getSyncStatus: vi.fn(),
    runSync: vi.fn(),
  },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  rosterOverview: vi.fn(),
}));

vi.mock("../src/components/declarations/declarationsApi.js", () => ({
  createDeclarationsApi: () => apiStub,
}));

vi.mock("../src/components/team-roster/teamRosterApi.js", () => ({
  createTeamRosterApi: () => ({ getOverview: rosterOverview }),
}));

vi.mock("../src/shared/toast.js", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

const KEY = "309247361200_HCM";

const makeDetailRow = (overrides = {}) => ({
  so_tk: "309247361200",
  branch: "HCM",
  key: KEY,
  declared_at: "2026-12-04",
  date: "2026-12-04",
  mst: "2601016417",
  company_name: "CÔNG TY TNHH SJG VINA",
  customs_type_code: "E42",
  item_count: 50,
  license_count: 1,
  licenseCodes: ["ZN02"],
  licenseExcludedCodes: ["HDGC"],
  co_line_count: 0,
  nhan_vien: "Đỗ Thị Lan",
  staff_name_snapshot: "Đỗ Thị Lan",
  team: "Tổ 3",
  team_name_snapshot: "Tổ 3",
  agency: "HQ Hà Nội",
  is_export: true,
  reviewed: false,
  licenseReconcileState: "current",
  late: false,
  deleted_at: null,
  ...overrides,
});

const makeDetail = (overrides = {}) => ({
  ok: true,
  row: makeDetailRow(),
  events: [
    {
      at: "2026-12-05T09:12:00.000Z",
      actor: "admin",
      type: "patch",
      changes: [{ field: "nhan_vien", before: null, after: "Đỗ Thị Lan" }],
    },
    { at: "2026-12-05T03:00:00.000Z", actor: "auto-sync", type: "import", changes: [] },
  ],
  eventsHidden: false,
  slips: [],
  ...overrides,
});

const ROSTER_PAYLOAD = {
  ok: true,
  roster: {
    teams: [
      {
        id: "t3",
        name: "Tổ 3",
        members: [
          { id: "m1", name: "Đỗ Thị Lan" },
          { id: "m2", name: "Lê Thị Mai" },
        ],
      },
    ],
    memberships: [],
    departed: [],
  },
};

const ACCESS_EDITOR = {
  canViewList: true,
  canEditRows: true,
  canReviewRows: true,
  visibleTabs: ["list"],
};

const ACCESS_GUEST = { ...ACCESS_EDITOR, canEditRows: false, canReviewRows: false };

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/");
  apiStub.getDetail.mockResolvedValue(makeDetail());
  apiStub.bulk.mockResolvedValue({ ok: true, changed: 1, unchanged: 0, skippedReviewed: 0, failed: 0 });
  apiStub.patchLicenses.mockResolvedValue({ ok: true });
  apiStub.review.mockResolvedValue({ ok: true, updated: 1 });
  apiStub.unreview.mockResolvedValue({ ok: true, updated: 1 });
  apiStub.deleteRows.mockResolvedValue({ ok: true });
  apiStub.restoreRows.mockResolvedValue({ ok: true });
  rosterOverview.mockResolvedValue(ROSTER_PAYLOAD);
  apiStub.listManualAgencies.mockResolvedValue({
    items: [{ key: "mst:2300123456", taxCode: "2300123456", name: "BN", label: "HQ Bắc Ninh" }],
  });
});

afterEach(() => {
  cleanup();
});

// ---- Phần A: tích hợp qua tab Danh sách (click mở, URL, Escape + focus) ----

const makePage = () => ({
  ok: true,
  period: { from: "2026-12-01", to: "2026-12-31", ignored: false },
  total: 1,
  page: 1,
  pageSize: 50,
  rows: [makeDetailRow()],
  strip: { total: 1, noStaff: 0, noTeam: 0, stale: 0, late: 0, unreviewed: 1 },
  options: { staff: ["Đỗ Thị Lan"], teams: ["Tổ 3"], types: ["E42"] },
});

describe("panel mở từ danh sách", () => {
  it("chỉ có quyền rà soát được chọn tờ, giữ khi chuyển trang và bỏ khi đổi bộ lọc", async () => {
    apiStub.getPage.mockResolvedValue(makePage());
    render(<DeclarationsListTab access={{ ...ACCESS_EDITOR, canEditRows: false }} />);
    fireEvent.click(await screen.findByRole("checkbox", { name: /Chọn tờ 309247361200/ }));
    const action = () => screen.queryByRole("button", { name: "Đánh dấu đã rà soát" });
    expect(action()).toBeTruthy();
    window.history.replaceState(null, "", "/?page=2");
    fireEvent(window, new PopStateEvent("popstate"));
    expect(action()).toBeTruthy();
    window.history.replaceState(null, "", "/?q=khac");
    fireEvent(window, new PopStateEvent("popstate"));
    expect(action()).toBeNull();
  });

  it("click hàng mở panel và ghi decl lên URL", async () => {
    apiStub.getPage.mockResolvedValue(makePage());
    render(<DeclarationsListTab access={ACCESS_EDITOR} refreshToken={0} />);
    const cell = await screen.findByText("309247361200");
    fireEvent.click(cell);
    expect(window.location.search).toContain("decl=");
    expect(await screen.findByRole("dialog")).toBeTruthy();
    await waitFor(() => expect(apiStub.getDetail).toHaveBeenCalledWith(KEY));
  });

  it("Escape đóng panel và trả focus về hàng", async () => {
    apiStub.getPage.mockResolvedValue(makePage());
    render(<DeclarationsListTab access={ACCESS_EDITOR} refreshToken={0} />);
    const cell = await screen.findByText("309247361200");
    fireEvent.click(cell);
    await screen.findByRole("dialog");
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(window.location.search).not.toContain("decl=");
    const row = document.querySelector(`[data-decl-key="${KEY}"]`);
    expect(row).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(row));
  });
});

// ---- Phần B: hành vi panel, render trực tiếp ----

const renderPanel = ({ access = ACCESS_EDITOR, detail, dtab = "info", onClose, onChanged } = {}) => {
  if (detail) apiStub.getDetail.mockResolvedValue(detail);
  const utils = render(
    <DeclDetailPanel
      declKey={KEY}
      dtab={dtab}
      access={access}
      onClose={onClose ?? vi.fn()}
      onDtabChange={vi.fn()}
      onChanged={onChanged ?? vi.fn().mockResolvedValue(undefined)}
    />,
  );
  return utils;
};

const openEditor = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Chỉnh sửa" }));
};

const pickStaff = async (name) => {
  await openEditor();
  const select = await screen.findByLabelText("Nhân viên");
  fireEvent.change(select, { target: { value: name } });
};

it("mở ở chế độ đọc gọn và chỉ tải danh mục nhân viên khi bấm Chỉnh sửa", async () => {
  renderPanel();
  expect(await screen.findByRole("tab", { name: "Thông tin", selected: true })).toBeTruthy();
  await screen.findByText("CÔNG TY TNHH SJG VINA");
  expect(screen.getAllByText("CÔNG TY TNHH SJG VINA")).toHaveLength(1);
  expect(screen.queryByLabelText("Nhân viên")).toBeNull();
  expect(screen.getByRole("button", { name: "Sửa đại lý" })).toBeTruthy();
  expect(rosterOverview).not.toHaveBeenCalled();
  await openEditor();
  expect(await screen.findByRole("option", { name: "Lê Thị Mai" })).toBeTruthy();
  expect(rosterOverview).toHaveBeenCalledTimes(1);
});

it("giữ bản nháp khi xem Điểm KPI và hỏi trước khi đóng tờ", async () => {
  const onClose = vi.fn();
  const panel = (dtab) => <DeclDetailPanel declKey={KEY} dtab={dtab} access={ACCESS_EDITOR} onClose={onClose} />;
  const { rerender } = render(panel("info"));
  await pickStaff("Lê Thị Mai");
  rerender(panel("kpi"));
  expect(await screen.findByText("Phiếu điểm liên quan")).toBeTruthy();
  rerender(panel("info"));
  expect(screen.getByLabelText("Nhân viên").value).toBe("Lê Thị Mai");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(await screen.findByText("Bỏ thay đổi trên tờ khai?")).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Tiếp tục sửa" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(screen.getByLabelText("Nhân viên").value).toBe("Lê Thị Mai");
  fireEvent.keyDown(document, { key: "Escape" });
  fireEvent.click(await screen.findByRole("button", { name: "Bỏ thay đổi" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
});

it("sửa một tờ đã có bên thuê, yêu cầu xem lại khi dữ liệu đổi và tải lại sau khi lưu", async () => {
  const detail = makeDetail({ row: makeDetailRow({ payerState: "agency" }) });
  const onChanged = vi.fn();
  const selection = { ids: [KEY], agencyKey: "mst:2300123456", mode: "single" };
  apiStub.previewAgencyEdit.mockResolvedValue({
    token: "verified", changed: 1, items: [], before: 2, after: 1, delta: -1,
  });
  apiStub.applyAgencyEdit.mockRejectedValueOnce(new Error("Hãy xem trước KPI lần nữa.")).mockResolvedValue({ changed: 1 });
  renderPanel({ detail, onChanged });
  fireEvent.click(await screen.findByRole("button", { name: "Sửa đại lý" }));
  await screen.findByRole("option", { name: /BN.*2300123456/ });
  fireEvent.change(screen.getByLabelText("Đại lý"), { target: { value: selection.agencyKey } });
  fireEvent.click(screen.getByRole("button", { name: "Xem trước KPI" }));
  fireEvent.click(await screen.findByRole("button", { name: "Lưu đại lý" }));
  expect(await screen.findByText("Hãy xem trước KPI lần nữa.")).toBeTruthy();
  expect(onChanged).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Xem trước KPI" }));
  fireEvent.click(await screen.findByRole("button", { name: "Lưu đại lý" }));
  await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
  expect(apiStub.previewAgencyEdit).toHaveBeenCalledWith(selection);
  expect(apiStub.applyAgencyEdit).toHaveBeenLastCalledWith({ ...selection, token: "verified" });
  expect(apiStub.bulk).not.toHaveBeenCalled();
  expect(apiStub.getDetail).toHaveBeenCalledTimes(2);
});

const clickSave = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
};

describe("sửa trong tab Thông tin", () => {
  it("đổi nhân viên → POST /bulk với đúng một key", async () => {
    renderPanel();
    await screen.findByText("CÔNG TY TNHH SJG VINA");
    await pickStaff("Lê Thị Mai");
    await clickSave();
    await waitFor(() => expect(apiStub.bulk).toHaveBeenCalledTimes(1));
    expect(apiStub.bulk).toHaveBeenCalledWith([KEY], { nhan_vien: "Lê Thị Mai" });
    expect(apiStub.patchLicenses).not.toHaveBeenCalled();
  });

  it("đổi số giấy phép → PATCH, không gọi bulk", async () => {
    renderPanel();
    await openEditor();
    const input = await screen.findByLabelText("Số giấy phép");
    fireEvent.change(input, { target: { value: "3" } });
    await clickSave();
    await waitFor(() => expect(apiStub.patchLicenses).toHaveBeenCalledTimes(1));
    expect(apiStub.patchLicenses).toHaveBeenCalledWith(KEY, { licenses: 3 });
    expect(apiStub.bulk).not.toHaveBeenCalled();
  });

  it("toast thành công chỉ xuất hiện sau khi máy chủ trả lời", async () => {
    let release;
    apiStub.bulk.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
    renderPanel();
    await screen.findByText("CÔNG TY TNHH SJG VINA");
    await pickStaff("Lê Thị Mai");
    await clickSave();
    await waitFor(() => expect(apiStub.bulk).toHaveBeenCalled());
    expect(toastSuccess).not.toHaveBeenCalled();
    release({ ok: true, changed: 1, unchanged: 0, skippedReviewed: 0, failed: 0 });
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã lưu thay đổi.", { prefix: false }));
  });

  it("409 giữ nguyên form và hiện câu Không lưu được", async () => {
    apiStub.bulk.mockRejectedValue(Object.assign(new Error("Sửa hàng loạt bỏ qua tờ khai đã rà soát; chỉ quản trị viên mới ghi đè được."), { status: 409 }));
    renderPanel();
    await screen.findByText("CÔNG TY TNHH SJG VINA");
    await pickStaff("Lê Thị Mai");
    await clickSave();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Không lưu được:");
    expect(alert.textContent).toContain("bỏ qua tờ khai đã rà soát");
    expect(toastSuccess).not.toHaveBeenCalled();
    // Form giữ giá trị người dùng đã chọn, không bị reset.
    expect(screen.getByLabelText("Nhân viên").value).toBe("Lê Thị Mai");
  });

  it("giữ bản nháp khi API trả lỗi theo từng tờ và chưa ghi bước giấy phép", async () => {
    apiStub.bulk.mockResolvedValueOnce({ ok: true, changed: 0, failed: [{ key: KEY, message: "Không còn tờ khai này." }] });
    renderPanel();
    await pickStaff("Lê Thị Mai");
    fireEvent.change(screen.getByLabelText("Số giấy phép"), { target: { value: "3" } });
    await clickSave();
    expect((await screen.findByRole("alert")).textContent).toContain("Không còn tờ khai này");
    expect(screen.getByLabelText("Nhân viên").value).toBe("Lê Thị Mai");
    expect(apiStub.patchLicenses).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});

describe("phân quyền form", () => {
  it("đã rà soát + có quyền chỉnh sửa (không phải quản trị) → vẫn có form sửa tay", async () => {
    renderPanel({
      access: ACCESS_EDITOR,
      detail: makeDetail({ row: makeDetailRow({ reviewed: true }) }),
    });
    await openEditor();
    expect(await screen.findByLabelText("Nhân viên")).toBeTruthy();
    expect(screen.queryByText(/Chỉ quản trị viên mới sửa được/)).toBeNull();
  });

  it("khách → không form; tab Lịch sử chỉ có câu đăng nhập", async () => {
    // Với khách, máy chủ trả eventsHidden: true và rỗng danh sách — panel hiện câu 7.8.
    apiStub.getDetail.mockResolvedValue(makeDetail({ events: [], eventsHidden: true }));
    const onDtabChange = vi.fn();
    render(
      <DeclDetailPanel
        declKey={KEY}
        dtab="history"
        access={ACCESS_GUEST}
        onClose={vi.fn()}
        onDtabChange={onDtabChange}
        onChanged={vi.fn()}
      />,
    );
    expect(await screen.findByText("Đăng nhập để xem lịch sử thay đổi.")).toBeTruthy();
  });

  it("khách mở tab Thông tin cũng không thấy form", async () => {
    renderPanel({ access: ACCESS_GUEST });
    await screen.findByText("CÔNG TY TNHH SJG VINA");
    expect(screen.queryByLabelText("Nhân viên")).toBeNull();
    expect(screen.queryByRole("button", { name: "Lưu thay đổi" })).toBeNull();
  });
});

describe("hành động rà soát / xoá / khôi phục", () => {
  it("chỉ có quyền rà soát vẫn mở được nút và thấy trạng thái mới sau khi tải lại", async () => {
    apiStub.getDetail.mockResolvedValueOnce(makeDetail()).mockResolvedValue(makeDetail({ row: makeDetailRow({ reviewed: true }) }));
    renderPanel({ access: { ...ACCESS_EDITOR, canEditRows: false } });
    fireEvent.click(await screen.findByRole("button", { name: "Đánh dấu đã rà soát" }));
    expect(await screen.findByRole("button", { name: "Bỏ rà soát" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Xoá tờ khai" })).toBeNull();
  });

  it("quyền sửa không thay cho quyền rà soát", async () => {
    renderPanel({ access: { ...ACCESS_EDITOR, canReviewRows: false } });
    await screen.findByText("CÔNG TY TNHH SJG VINA");
    expect(screen.queryByRole("button", { name: "Đánh dấu đã rà soát" })).toBeNull();
  });

  it("cảnh báo đúng số bản trùng khi máy chủ đã cập nhật nhiều bản ghi", async () => {
    apiStub.review.mockResolvedValueOnce({ ok: true, updated: 2 });
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: "Đánh dấu đã rà soát" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Đã cập nhật 2 bản ghi trùng số và nhánh");
  });

  it("không báo thành công khi máy chủ không thay đổi tờ nào", async () => {
    apiStub.review.mockResolvedValueOnce({ ok: true, updated: 0 });
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: "Đánh dấu đã rà soát" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Trạng thái rà soát không thay đổi");
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("Đánh dấu đã rà soát → gọi review route rồi tải lại", async () => {
    const onChanged = vi.fn().mockResolvedValue(undefined);
    renderPanel({ onChanged });
    await screen.findByText("CÔNG TY TNHH SJG VINA");
    fireEvent.click(screen.getByRole("button", { name: "Đánh dấu đã rà soát" }));
    await waitFor(() => expect(apiStub.review).toHaveBeenCalledWith([KEY]));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(apiStub.getDetail.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("Xoá tờ khai phải hỏi trước khi gọi máy chủ", async () => {
    apiStub.deleteRows.mockResolvedValue({
      ok: true,
      result: { done: 1, reviewLocked: 0, outcomes: [{ key: KEY, outcome: "done" }] },
    });
    renderPanel();
    await screen.findByText("CÔNG TY TNHH SJG VINA");
    fireEvent.click(screen.getByRole("button", { name: "Xoá tờ khai" }));
    expect(apiStub.deleteRows).not.toHaveBeenCalled();
    // Hộp thoại hỏi xuất hiện với câu xác nhận.
    expect(await screen.findByText(/Tờ khai đã xoá vẫn khôi phục được/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Xoá 1 tờ khai$/ }));
    await waitFor(() => expect(apiStub.deleteRows).toHaveBeenCalledTimes(1));
    expect(apiStub.deleteRows.mock.calls[0][0]).toEqual([KEY]);
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã xoá 1 tờ khai.", expect.anything()));
  });

  it("xoá tờ đã rà soát: máy chủ khoá — không toast xoá thành công", async () => {
    apiStub.deleteRows.mockResolvedValue({
      ok: true,
      result: { done: 0, reviewLocked: 1, outcomes: [{ key: KEY, outcome: "review_locked" }] },
    });
    renderPanel({ detail: makeDetail({ row: makeDetailRow({ reviewed: true }) }) });
    await screen.findByText("CÔNG TY TNHH SJG VINA");
    fireEvent.click(screen.getByRole("button", { name: "Xoá tờ khai" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Xoá 1 tờ khai$/ }));
    await waitFor(() => expect(apiStub.deleteRows).toHaveBeenCalled());
    expect(toastSuccess).not.toHaveBeenCalled();
    expect((await screen.findByRole("alert")).textContent).toContain("Tờ khai đã rà soát");
  });

  it("tờ đã xoá hiện nút Khôi phục và gọi restore", async () => {
    renderPanel({
      detail: makeDetail({ row: makeDetailRow({ deleted_at: "2026-12-06T01:00:00.000Z" }) }),
    });
    const button = await screen.findByRole("button", { name: "Khôi phục" });
    fireEvent.click(button);
    await waitFor(() => expect(apiStub.restoreRows).toHaveBeenCalledWith([KEY]));
  });
});

describe("tab Lịch sử", () => {
  it("hiện sự kiện mới nhất trước với dòng đổi trước → sau", async () => {
    render(
      <DeclDetailPanel
        declKey={KEY}
        dtab="history"
        access={ACCESS_EDITOR}
        onClose={vi.fn()}
        onDtabChange={vi.fn()}
        onChanged={vi.fn()}
      />,
    );
    const line = await screen.findByText(/Nhân viên:/);
    expect(line.textContent).toContain("—");
    expect(line.textContent).toContain("Đỗ Thị Lan");
    // Sự kiện patch (09:12) phải đứng trước sự kiện import (03:00).
    const patch = screen.getByText(/Nhân viên:/);
    const importer = screen.getByText(/Thêm từ ECUS|import/i) ?? null;
    if (importer) {
      expect(patch.compareDocumentPosition(importer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });
});

describe('tab Điểm KPI trong panel (C5)', () => {
  it('dtab=kpi → hiện nội dung KPI, không còn form tab Thông tin', async () => {
    renderPanel({ dtab: 'kpi' });
    // Mục phiếu điểm luôn render bất kể bộ quy tắc nào nạp được.
    expect(await screen.findByText('Phiếu điểm liên quan')).toBeTruthy();
    // Tab Thông tin không còn hiện (select nhân viên biến mất).
    expect(screen.queryByLabelText('Nhân viên')).toBeNull();
  });

  it('dtab lạ → sập về tab Thông tin', async () => {
    renderPanel({ dtab: 'khong-hop-le' });
    expect(await screen.findByRole("button", { name: "Chỉnh sửa" })).toBeTruthy();
    expect(screen.queryByText('Phiếu điểm liên quan')).toBeNull();
  });

  it('K3: tab Thông tin hiện dòng Phân luồng cạnh Loại hình với chấm màu và chữ Đỏ', async () => {
    renderPanel({ detail: makeDetail({ row: makeDetailRow({ customs_channel: 'do' }) }) });
    const label = await screen.findByText('Phân luồng');
    const rowEl = label.parentElement;
    expect(rowEl.textContent).toContain('Đỏ');
    const typeLabel = screen.getByText('Loại hình');
    expect(typeLabel.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const doText = rowEl.querySelector('span:last-child span span:last-child') ?? screen.getByText('Đỏ');
    expect(doText.previousElementSibling.className).toContain('bg-ds-destructive');
  });

  it('K3: tờ chưa có phân luồng hiện gạch ngang', async () => {
    renderPanel({ detail: makeDetail({ row: makeDetailRow({ customs_channel: '' }) }) });
    const label = await screen.findByText('Phân luồng');
    expect(label.parentElement.textContent).toContain('—');
  });

  it("hiện đúng số giấy phép bằng 0 và vẫn đọc được mã đã loại", async () => {
    renderPanel({ detail: makeDetail({ row: makeDetailRow({
      license_count: 0, licenseCodes: [], licenseExcludedCodes: ["HĐGC"], licenseReconcileState: "current",
    }) }) });
    const license = await screen.findByText("Giấy phép");
    expect(license.parentElement.querySelector("dd .tabular-nums").textContent).toBe("0");
    expect(license.parentElement.querySelector("s").textContent).toBe("HĐGC");
  });
});
