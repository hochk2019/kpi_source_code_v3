import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// D3 của spec ecus-operator-attribution (design 6.3): dialog "Xử lý lệch", nút trong thanh hàng
// loạt và tham số chuyển giao của Gán MST. Mock ranh giới: API xử lý lệch (prop) và toast.

const { toastSuccess, toastError } = vi.hoisted(() => ({ toastSuccess: vi.fn(), toastError: vi.fn() }));
vi.mock("@/shared/toast", () => ({ toast: { success: toastSuccess, error: toastError } }));

import SettleDialog from "@/components/declarations/operator/SettleDialog.jsx";
import { handoverLines } from "@/components/declarations/operator/operatorState.js";
import DeclBulkBar from "@/components/declarations/DeclBulkBar.jsx";
import { readMstPeriodsUrlState, writeMstPeriodsUrlState } from "@/components/mst-periods/model/urlState.js";
import { TEAM_KEY } from "@/lib/store.js";
import { resetStorageClientForTests, updateCachedItem } from "@/lib/storageClient.js";

const KEYS = ["10887527550_HCM", "10887527551_HCM", "10887527552_HCM"];
const ROWS = [
  { key: KEYS[0], mst: "0999000031", date: "2026-07-25", staff: "Nguyễn Văn Học", operator: { state: "mismatch", actualStaff: "Trần Thị B", transmitPc: "MAY001" } },
  { key: KEYS[1], mst: "0999000031", date: "2026-07-23", staff: "Nguyễn Văn Học", operator: { state: "mismatch", actualStaff: "Trần Thị B", transmitPc: "MAY001" } },
  { key: KEYS[2], mst: "0999000032", date: "2026-07-24", staff: "Lê Thị Mai", operator: { state: "pending_machine", actualStaff: "", transmitPc: "NEWPC" } },
];
const PREVIEW = {
  ok: true,
  willChange: 2,
  skippedReviewed: 1,
  skippedNotMismatch: 0,
  skippedNotSettled: 0,
  sample: [
    { key: KEYS[0], beforeStaff: "Nguyễn Văn Học", afterStaff: "Trần Thị B" },
    { key: KEYS[1], beforeStaff: "Nguyễn Văn Học", afterStaff: "Trần Thị B" },
  ],
};

function makeApi() {
  return { previewSettle: vi.fn(async () => structuredClone(PREVIEW)), settle: vi.fn(async () => 2) };
}

function renderDialog(api = makeApi(), { onApplied = vi.fn() } = {}) {
  render(<SettleDialog open keys={KEYS} rows={ROWS} api={api} onClose={vi.fn()} onApplied={onApplied} />);
  return { api, onApplied };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  resetStorageClientForTests();
  window.history.replaceState(null, "", "/");
});

describe("SettleDialog (design 6.3)", () => {
  it("mở với 3 key: xem trước với đúng các key và lựa chọn actual; câu tóm tắt và bảng mẫu", async () => {
    const { api } = renderDialog();
    expect(api.previewSettle).toHaveBeenCalledWith({ keys: KEYS, choice: "actual" });
    expect(await screen.findByText("2 tờ sẽ đổi · Giữ nguyên: 1 đã rà soát")).toBeTruthy();
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Xử lý 3 tờ khai lệch người làm")).toBeTruthy();
    expect(within(dialog).getAllByText("Nguyễn Văn Học → Trần Thị B")).toHaveLength(2);
    expect(within(dialog).getAllByText("MAY001")).toHaveLength(2);
  });

  it("đổi lựa chọn: xem trước lại với lựa chọn mới", async () => {
    const user = userEvent.setup();
    const { api } = renderDialog();
    await screen.findByText("2 tờ sẽ đổi · Giữ nguyên: 1 đã rà soát");
    await user.click(screen.getByRole("radio", { name: "Giữ người được gán" }));
    await waitFor(() => expect(api.previewSettle).toHaveBeenLastCalledWith({ keys: KEYS, choice: "keep" }));
  });

  it("nút chính: /settle với expectedWillChange; toast sau phản hồi; báo cho cha tải lại", async () => {
    const user = userEvent.setup();
    const { api, onApplied } = renderDialog();
    await user.click(await screen.findByRole("button", { name: "Áp dụng 2 tờ" }));
    expect(api.settle).toHaveBeenCalledWith({ keys: KEYS, choice: "actual", expectedWillChange: 2 });
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã tính 2 tờ khai cho người làm thực tế.", { prefix: false }));
    expect(onApplied).toHaveBeenCalledWith({ choice: "actual", changed: 2 });
  });

  it("409 preview_stale: hiện câu của máy chủ và xem trước lại", async () => {
    const user = userEvent.setup();
    const api = makeApi();
    api.settle.mockRejectedValue(
      Object.assign(new Error("Dữ liệu đã thay đổi kể từ lúc xem trước. Hãy xem trước lại."), { status: 409, code: "preview_stale" }),
    );
    const { onApplied } = renderDialog(api);
    await user.click(await screen.findByRole("button", { name: "Áp dụng 2 tờ" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Dữ liệu đã thay đổi kể từ lúc xem trước. Hãy xem trước lại.");
    await waitFor(() => expect(api.previewSettle).toHaveBeenCalledTimes(2));
    expect(onApplied).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("willChange 0: nút chính tắt, có lý do", async () => {
    const api = makeApi();
    api.previewSettle.mockResolvedValue({ ok: true, willChange: 0, skippedReviewed: 2, skippedNotMismatch: 1, skippedNotSettled: 0, sample: [] });
    renderDialog(api);
    expect(await screen.findByText("0 tờ sẽ đổi · Giữ nguyên: 2 đã rà soát, 1 không lệch")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Áp dụng 0 tờ" }).disabled).toBe(true);
    expect(screen.getByText("Không có tờ nào để đổi.")).toBeTruthy();
  });

  it("mục chuyển giao: một dòng mỗi MST và người làm thực tế, link mang mst, handoverTo, handoverFrom (ngày sớm nhất)", async () => {
    renderDialog();
    const section = await screen.findByTestId("settle-handover");
    expect(section.textContent).toContain("0999000031 · 2 tờ do Trần Thị B truyền");
    const link = within(section).getByRole("link", { name: "Mở Gán MST" });
    const params = new URLSearchParams(link.getAttribute("href"));
    expect(Object.fromEntries(params)).toEqual({
      tab: "mst-hq",
      mstTab: "mst",
      mst: "0999000031",
      handoverTo: "Trần Thị B",
      handoverFrom: "2026-07-23",
    });
    expect(handoverLines(ROWS)).toHaveLength(1);
  });
});

describe("DeclBulkBar: nút Xử lý lệch", () => {
  const barApi = { bulk: vi.fn(), review: vi.fn(), unreview: vi.fn(), deleteRows: vi.fn(), getKeys: vi.fn() };

  it("lựa chọn có tờ lệch: có nút; không có tờ lệch/chờ quy đổi: không có", () => {
    render(<DeclBulkBar keys={[KEYS[0]]} rows={ROWS} canEdit api={barApi} total={3} urlState={{}} />);
    expect(screen.getByRole("button", { name: "Xử lý lệch" })).toBeTruthy();
    cleanup();
    render(
      <DeclBulkBar
        keys={["X_1"]}
        rows={[{ key: "X_1", operator: { state: "match" } }]}
        canEdit
        api={barApi}
        total={1}
        urlState={{}}
      />,
    );
    expect(screen.queryByRole("button", { name: "Xử lý lệch" })).toBeNull();
  });

  it("người chỉ đọc: không có nút", () => {
    render(<DeclBulkBar keys={[KEYS[0]]} rows={ROWS} canEdit={false} api={barApi} total={3} urlState={{}} />);
    expect(screen.queryByRole("button", { name: "Xử lý lệch" })).toBeNull();
  });

  it("tờ đã chốt (settled_actual/settled_keep/auto_split): vẫn có nút để bỏ quyết định — hồi quy lỗi E2", () => {
    for (const state of ["settled_actual", "settled_keep", "auto_split"]) {
      render(
        <DeclBulkBar
          keys={["X_1"]}
          rows={[{ key: "X_1", operator: { state } }]}
          canEdit
          api={barApi}
          total={1}
          urlState={{}}
        />,
      );
      expect(screen.queryByRole("button", { name: "Xử lý lệch" }), `trạng thái ${state}`).toBeTruthy();
      cleanup();
    }
  });
});

describe("urlState của Gán MST: tham số chuyển giao", () => {
  it("đọc mst, handoverTo, handoverFrom; ghi trạng thái không có chúng thì không thêm gì", () => {
    const state = readMstPeriodsUrlState("?mst=0999000031&handoverTo=Tr%E1%BA%A7n%20Th%E1%BB%8B%20B&handoverFrom=2026-07-23");
    expect(state.mst).toBe("0999000031");
    expect(state.handoverTo).toBe("Trần Thị B");
    expect(state.handoverFrom).toBe("2026-07-23");
    window.history.replaceState(null, "", "/?tab=mst-hq");
    writeMstPeriodsUrlState({ q: "abc" });
    expect(window.location.search).toBe("?tab=mst-hq&q=abc");
  });

  it("ngày sai dạng bị bỏ; xoá hai tham số khi ghi rỗng", () => {
    expect(readMstPeriodsUrlState("?handoverFrom=23/07/2026").handoverFrom).toBe("");
    window.history.replaceState(null, "", "/?tab=mst-hq&mst=1&handoverTo=A&handoverFrom=2026-07-23");
    writeMstPeriodsUrlState({ handoverTo: "", handoverFrom: "" });
    expect(window.location.search).toBe("?tab=mst-hq&mst=1");
  });
});


// Design 4.4 (spec team-roster-manager-dates): tờ do quản lý truyền trong dialog xử lý lệch.
// Fixture M: Sơn ở Tổ 1 tới hết 2026-11-30, sang Ban quản lý (management) từ 2026-12-01.
const ROSTER_MANAGER = {
  version: 1,
  teams: [
    { id: "team-ban-quan-ly", name: "Ban quản lý", kind: "management", members: [{ id: "son", name: "Phạm Văn Sơn" }] },
    { id: "team-t1", name: "Tổ 1", members: [] },
  ],
  formerTeams: [],
  departed: [],
  memberships: [
    { memberId: "son", teamId: "team-t1", from: null, to: "2026-11-30" },
    { memberId: "son", teamId: "team-ban-quan-ly", from: "2026-12-01", to: null },
  ],
};
const MANAGER_ROWS = [
  { key: KEYS[0], mst: "0999000031", date: "2026-12-02", staff: "Nguyễn Văn Học", operator: { state: "mismatch", actualStaff: "Phạm Văn Sơn", transmitPc: "MAYSON" } },
  { key: KEYS[1], mst: "0999000031", date: "2026-12-03", staff: "Nguyễn Văn Học", operator: { state: "mismatch", actualStaff: "Phạm Văn Sơn", transmitPc: "MAYSON" } },
  { key: KEYS[2], mst: "0999000032", date: "2026-12-04", staff: "Lê Thị Mai", operator: { state: "mismatch", actualStaff: "Trần Thị B", transmitPc: "MAY001" } },
];
const MANAGER_NOTE = "1 tờ do quản lý truyền. Tính cho quản lý thì các tờ này không còn điểm KPI.";

function seedManagerRoster() {
  resetStorageClientForTests();
  updateCachedItem(TEAM_KEY, ROSTER_MANAGER);
}

describe("SettleDialog — tờ do quản lý truyền (design 4.4)", () => {
  it("2/2 tờ lệch đều do Sơn truyền vào ngày quản lý: lựa chọn đầu là keep, xem trước đầu với keep", async () => {
    seedManagerRoster();
    const api = makeApi();
    render(<SettleDialog open keys={KEYS.slice(0, 2)} rows={MANAGER_ROWS.slice(0, 2)} api={api} onClose={vi.fn()} />);
    await waitFor(() => expect(api.previewSettle).toHaveBeenCalledWith({ keys: KEYS.slice(0, 2), choice: "keep" }));
    expect(api.previewSettle).not.toHaveBeenCalledWith({ keys: KEYS.slice(0, 2), choice: "actual" });
    expect(screen.getByRole("radio", { name: "Giữ người được gán" }).checked).toBe(true);
  });

  it("1/2 tờ lệch do quản lý truyền: lựa chọn đầu vẫn actual, có cảnh báo đúng câu", async () => {
    seedManagerRoster();
    const api = makeApi();
    render(<SettleDialog open keys={[KEYS[0], KEYS[2]]} rows={[MANAGER_ROWS[0], MANAGER_ROWS[2]]} api={api} onClose={vi.fn()} />);
    await waitFor(() => expect(api.previewSettle).toHaveBeenCalledWith({ keys: [KEYS[0], KEYS[2]], choice: "actual" }));
    expect(screen.getByRole("radio", { name: "Tính cho người làm thực tế (làm hộ)" }).checked).toBe(true);
    expect(await screen.findByText(MANAGER_NOTE)).toBeTruthy();
  });

  it("chọn keep: cảnh báo biến mất; chọn lại actual: cảnh báo hiện lại", async () => {
    seedManagerRoster();
    const user = userEvent.setup();
    const api = makeApi();
    render(<SettleDialog open keys={[KEYS[0], KEYS[2]]} rows={[MANAGER_ROWS[0], MANAGER_ROWS[2]]} api={api} onClose={vi.fn()} />);
    expect(await screen.findByText(MANAGER_NOTE)).toBeTruthy();
    await user.click(screen.getByRole("radio", { name: "Giữ người được gán" }));
    expect(screen.queryByText(MANAGER_NOTE)).toBeNull();
    await user.click(screen.getByRole("radio", { name: "Tính cho người làm thực tế (làm hộ)" }));
    expect(screen.getByText(MANAGER_NOTE)).toBeTruthy();
  });

  it("Sơn truyền nhưng vào ngày chưa làm quản lý (tháng 11): không có cảnh báo", async () => {
    seedManagerRoster();
    const novemberRows = MANAGER_ROWS.map((row) => ({ ...row, date: "2026-11-15" }));
    const api = makeApi();
    render(<SettleDialog open keys={KEYS} rows={novemberRows} api={api} onClose={vi.fn()} />);
    await waitFor(() => expect(api.previewSettle).toHaveBeenCalledWith({ keys: KEYS, choice: "actual" }));
    expect(screen.queryByText(MANAGER_NOTE)).toBeNull();
  });
});
