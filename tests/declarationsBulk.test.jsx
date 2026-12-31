import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import DeclBulkBar from "@/components/declarations/DeclBulkBar.jsx";

// Test thanh hành động hàng loạt (design 7.6, task C6). Mock đúng ranh giới mạng: client
// declarationsApi + licenseReconcileApi + hai client danh mục, truyền qua prop injection
// ở seam của bar. Toast mock để đọc câu kết quả người dùng nhìn thấy.

const { toastSuccess, toastError, rosterOverview } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  rosterOverview: vi.fn(),
}));

vi.mock("../src/components/team-roster/teamRosterApi.js", () => ({
  createTeamRosterApi: () => ({ getOverview: rosterOverview }),
}));

vi.mock("../src/shared/toast.js", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

const KEYS = ["309247361200_HCM", "108888278440_HCM"];
const URL_STATE = { range: "month", month: "2026-11", q: "", staff: "", team: "", type: "", kind: "", flags: "", deleted: "", sort: "date_desc", page: 1, size: 50 };

const makeApi = (overrides = {}) => ({
  getPage: vi.fn(),
  getKeys: vi.fn().mockResolvedValue({ ok: true, total: 3, keys: ["k1_HCM", "k2_HCM", "k3_HCM"] }),
  bulk: vi.fn().mockResolvedValue({ ok: true, changed: 2, unchanged: 0, skippedReviewed: 0, failed: [] }),
  review: vi.fn().mockResolvedValue({ ok: true, updated: 2, summary: {} }),
  unreview: vi.fn().mockResolvedValue({ ok: true, updated: 2, summary: {} }),
  deleteRows: vi.fn().mockResolvedValue({ ok: true, deleted: 2 }),
  ...overrides,
});

const renderBar = ({ api = makeApi(), reconcileApi, keys = KEYS, total = 2, canEdit = true, onSelectionChange = vi.fn(), onDone = vi.fn(), urlState = URL_STATE } = {}) => {
  const utils = render(
    <DeclBulkBar
      keys={keys}
      total={total}
      urlState={urlState}
      canEdit={canEdit}
      canReview={canEdit}
      api={api}
      reconcileApi={reconcileApi}
      onSelectionChange={onSelectionChange}
      onDone={onDone}
    />,
  );
  return { api, onSelectionChange, onDone, ...utils };
};

beforeEach(() => {
  vi.clearAllMocks();
  // Đúng shape thật của GET /api/v4/teams/overview (đã soi trên hệ thống thử): nhân viên nằm trong
  // roster.teams[].members — KHÔNG có trường staff ở gốc (mock cũ dùng shape bịa nên che lỗi dialog rỗng).
  rosterOverview.mockResolvedValue({
    roster: {
      version: 2,
      revision: 7,
      teams: [{ id: "t3", name: "Tổ 3", leadMemberId: "m1", members: [{ id: "m1", name: "Đỗ Thị Lan" }] }],
      departed: [],
      memberships: [],
    },
    canEdit: true,
  });
});

afterEach(() => {
  cleanup();
});

describe("DeclBulkBar", () => {
  it("chỉ cấp đúng thao tác theo quyền rà soát và quyền sửa", () => {
    const { rerender } = render(<DeclBulkBar keys={KEYS} canReview />);
    expect(screen.getByRole("button", { name: "Đánh dấu đã rà soát" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Gán đại lý" })).toBeNull();
    rerender(<DeclBulkBar keys={KEYS} canEdit canReview={false} />);
    expect(screen.queryByRole("button", { name: "Bỏ rà soát" })).toBeNull();
    expect(screen.getByRole("button", { name: "Gán đại lý" })).toBeTruthy();
  });

  it("không báo thành công khi cả lô không thay đổi", async () => {
    const api = makeApi({ review: vi.fn().mockResolvedValue({ updated: 0 }) });
    const { onDone } = renderBar({ api });
    fireEvent.click(screen.getByRole("button", { name: "Đánh dấu đã rà soát" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith(expect.stringContaining("Trạng thái rà soát không thay đổi"), { prefix: false });
  });

  it("selection rỗng thì không hiện bar", () => {
    const { container } = renderBar({ keys: [] });
    expect(container.textContent).not.toContain("Đã chọn");
  });

  it("hiện số tờ đã chọn và đủ nút hành động", () => {
    renderBar();
    expect(screen.getByText("Đã chọn 2 tờ khai")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Gán nhân viên" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Gán đại lý" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Đánh dấu đã rà soát" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Bỏ rà soát" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Đối chiếu giấy phép" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Xoá" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Bỏ chọn" })).toBeTruthy();
  });

  it("tổng không quá 500: nút chọn tất cả gọi keysOnly với bộ lọc hiện tại và chọn hết keys trả về", async () => {
    const { api, onSelectionChange } = renderBar({ total: 3 });
    fireEvent.click(screen.getByRole("button", { name: /Chọn tất cả 3 tờ khớp bộ lọc/ }));
    await waitFor(() => expect(onSelectionChange).toHaveBeenCalledWith(["k1_HCM", "k2_HCM", "k3_HCM"]));
    expect(api.getKeys).toHaveBeenCalledWith(URL_STATE);
  });

  it("tổng trên 500: không nút chọn tất cả, hiện câu giới hạn", () => {
    renderBar({ total: 600 });
    expect(screen.queryByRole("button", { name: /Chọn tất cả/ })).toBeNull();
    expect(screen.getByText("Mỗi lần xử lý tối đa 500 tờ khai. Hãy lọc hẹp hơn.")).toBeTruthy();
  });

  it("gán nhân viên: một POST /bulk với keys và patch nhan_vien, câu kết quả đủ ba phần, xong thì dọn chọn và tải lại", async () => {
    const fourKeys = ["a_HCM", "b_HCM", "c_HCM", "d_HCM"];
    const api = makeApi({
      bulk: vi.fn().mockResolvedValue({ ok: true, changed: 1, unchanged: 1, skippedReviewed: 1, failed: [{ key: "d_HCM", message: "lỗi" }] }),
    });
    const { onDone } = renderBar({ api, keys: fourKeys });
    fireEvent.click(screen.getByRole("button", { name: "Gán nhân viên" }));
    const select = await screen.findByLabelText(/Nhân viên/);
    fireEvent.change(select, { target: { value: "Đỗ Thị Lan" } });
    fireEvent.click(screen.getByRole("button", { name: /Gán cho 4 tờ khai/ }));
    await waitFor(() => expect(api.bulk).toHaveBeenCalledWith(fourKeys, { nhan_vien: "Đỗ Thị Lan" }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    const sentence = toastSuccess.mock.calls[0][0];
    expect(sentence).toContain("Đã gán 1 tờ khai.");
    expect(sentence).toContain("Giữ nguyên 1 tờ không đổi, 1 tờ đã rà soát.");
    expect(sentence).toContain("Không gán được 1 tờ.");
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it("gán nhân viên khi mọi tờ đều đổi thì câu kết quả chỉ có phần đã gán", async () => {
    const api = makeApi();
    renderBar({ api });
    fireEvent.click(screen.getByRole("button", { name: "Gán nhân viên" }));
    const select = await screen.findByLabelText(/Nhân viên/);
    fireEvent.change(select, { target: { value: "Đỗ Thị Lan" } });
    fireEvent.click(screen.getByRole("button", { name: /Gán cho 2 tờ khai/ }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    const sentence = toastSuccess.mock.calls[0][0];
    expect(sentence).toBe("Đã gán 2 tờ khai.");
  });

  it("gán hàng loạt chỉ lưu sau khi xác nhận điểm KPI xem trước", async () => {
    const selection = { ids: KEYS, agencyKey: "mst:0301234567", mode: "bulk" };
    const api = makeApi({
      listManualAgencies: vi.fn().mockResolvedValue({ items: [
        { key: "mst:0301234567", taxCode: "0301234567", name: "Đại lý mới", label: "Đại lý mới" },
        { key: "hq:old", name: "Đại lý cũ", label: "Đại lý cũ" },
      ] }),
      previewAgencyEdit: vi.fn().mockResolvedValue({
        token: "test", items: [{ id: "a", number: "109", before: 8, after: 5,
          includedCodes: ["CZ02"], excludedCodes: ["CZ05", "HDGC"], pendingCodes: ["CZ05"] }],
        changed: 1, skippedReviewed: 1, before: 8, after: 5, delta: -3,
      }),
      applyAgencyEdit: vi.fn().mockResolvedValue({ changed: 1, skippedReviewed: 1 }),
    });
    const { onDone } = renderBar({ api });
    fireEvent.click(screen.getByRole("button", { name: "Gán đại lý" }));
    await screen.findByRole("option", { name: /Đại lý mới.*0301234567/ });
    expect(screen.getByRole("option", { name: /Đại lý cũ/ })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Đại lý"), { target: { value: selection.agencyKey } });
    fireEvent.click(screen.getByRole("button", { name: "Xem trước KPI" }));
    expect(await screen.findByText("Bỏ qua 1 tờ đã rà soát.")).toBeTruthy();
    expect(screen.getByText("Tính điểm · CZ02")).toBeTruthy();
    expect(screen.getByText("Loại trừ · HDGC")).toBeTruthy();
    expect(screen.getByText("Chờ xác nhận · CZ05")).toBeTruthy();
    expect(api.previewAgencyEdit).toHaveBeenCalledWith(selection);
    expect(api.applyAgencyEdit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Lưu đại lý" }));
    await waitFor(() => expect(api.applyAgencyEdit).toHaveBeenCalledWith({ ...selection, token: "test" }));
    expect(api.bulk).not.toHaveBeenCalled();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it("rà soát: gọi route review với keys, toast theo số updated, xong dọn chọn", async () => {
    const api = makeApi();
    const { onDone } = renderBar({ api });
    fireEvent.click(screen.getByRole("button", { name: "Đánh dấu đã rà soát" }));
    await waitFor(() => expect(api.review).toHaveBeenCalledWith(KEYS));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã đánh dấu rà soát 2 tờ khai.", expect.anything()));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it("bỏ rà soát: gọi route unreview với keys", async () => {
    const api = makeApi();
    renderBar({ api });
    fireEvent.click(screen.getByRole("button", { name: "Bỏ rà soát" }));
    await waitFor(() => expect(api.unreview).toHaveBeenCalledWith(KEYS));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã bỏ rà soát 2 tờ khai.", expect.anything()));
  });

  it("đối chiếu: mở dialog là xem trước với keys, áp dụng gửi expectedWillChange của lượt xem trước", async () => {
    const reconcileApi = {
      previewReconcile: vi.fn().mockResolvedValue({
        previewToken: "fresh-preview",
        willChange: 1,
        summary: { stamped: 0, alreadyCurrent: 1, skippedReviewed: 0, skippedManual: 0, skippedNoSource: 0, skippedBeforeApplyFrom: 0, ruleSetName: "Rule v2",
          licenseImpact: { before: 7, after: 5, delta: -2, pending: 1,
            byStaff: [{ name: "Nhân viên 1", before: 7, after: 5, delta: -2 }],
            byTeam: [{ name: "Tổ 1", before: 7, after: 5, delta: -2 }] } },
        sample: [{ id: "a", declaration_no: "109", beforeExcluded: ["HDGC"],
          afterExcluded: ["CZ05", "HDGC"], pendingCodes: ["CZ05"], beforeCount: 2, afterCount: 1,
          beforePoints: 7, afterPoints: 5 }],
      }),
      applyReconcile: vi.fn().mockResolvedValue({ summary: { changed: 1, stamped: 0 } }),
    };
    const { onDone } = renderBar({ reconcileApi });
    fireEvent.click(screen.getByRole("button", { name: "Đối chiếu giấy phép" }));
    await waitFor(() => expect(reconcileApi.previewReconcile).toHaveBeenCalledWith(expect.objectContaining({ keys: KEYS })));
    const applyButton = await screen.findByRole("button", { name: /Đối chiếu lại 1 tờ/ });
    expect(screen.getByText("Chờ xác nhận · CZ05")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Điểm giấy phép dự kiến" }).querySelector("strong").textContent)
      .toBe("7 → 5 điểm (−2)");
    expect(screen.getByText("Nhân viên 1")).toBeTruthy();
    expect(screen.getByText("Tổ 1")).toBeTruthy();
    fireEvent.click(applyButton);
    await waitFor(() =>
      expect(reconcileApi.applyReconcile).toHaveBeenCalledWith(expect.objectContaining({ keys: KEYS, expectedWillChange: 1, previewToken: "fresh-preview" })),
    );
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it("đối chiếu lại giữ số đã sửa tay mặc định, cho phép bỏ lựa chọn trước khi ghi", async () => {
    const reconcileApi = {
      previewReconcile: vi.fn().mockImplementation(async ({ includeManual }) => ({
        previewToken: includeManual ? "manual" : "original", willChange: includeManual ? 2 : 1,
        summary: { skippedManual: includeManual ? 0 : 1 },
      })),
      applyReconcile: vi.fn(),
    };
    renderBar({ reconcileApi });
    fireEvent.click(screen.getByRole("button", { name: "Đối chiếu giấy phép" }));
    const checkbox = () => screen.findByRole("checkbox", { name: /đã sửa tay giấy phép/ });
    expect((await checkbox()).checked).toBe(false);
    fireEvent.click(await checkbox());
    expect((await checkbox()).checked).toBe(true);
    fireEvent.click(await checkbox());
    expect((await checkbox()).checked).toBe(false);
    expect(reconcileApi.applyReconcile).not.toHaveBeenCalled();
  });

  it("đối chiếu bị 409 thì xem trước lại và dialog vẫn mở", async () => {
    const staleError = Object.assign(new Error("Danh sách đã đổi, xem trước lại."), { status: 409, code: "preview_stale" });
    const reconcileApi = {
      previewReconcile: vi.fn().mockResolvedValue({
        willChange: 1,
        summary: { stamped: 0, alreadyCurrent: 1, skippedReviewed: 0, skippedManual: 0, skippedNoSource: 0, skippedBeforeApplyFrom: 0, ruleSetName: "Rule v2" },
        sample: [],
      }),
      applyReconcile: vi.fn().mockRejectedValue(staleError),
    };
    renderBar({ reconcileApi });
    fireEvent.click(screen.getByRole("button", { name: "Đối chiếu giấy phép" }));
    const applyButton = await screen.findByRole("button", { name: /Đối chiếu lại 1 tờ/ });
    fireEvent.click(applyButton);
    await waitFor(() => expect(reconcileApi.previewReconcile.mock.calls.length).toBeGreaterThanOrEqual(2));
    expect(screen.getByText("Đối chiếu lại giấy phép")).toBeTruthy();
  });

  it("xoá: hỏi một lần với số tờ, gửi mode soft kèm lý do, toast số tờ đã xoá", async () => {
    const api = makeApi({
      deleteRows: vi.fn().mockResolvedValue({
        ok: true,
        result: { done: 2, reviewLocked: 0, outcomes: KEYS.map((key) => ({ key, outcome: "done" })) },
      }),
    });
    const { onDone } = renderBar({ api });
    fireEvent.click(screen.getByRole("button", { name: "Xoá" }));
    expect(await screen.findByText("Xoá 2 tờ khai?")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Lý do/), { target: { value: "nhập trùng" } });
    fireEvent.click(screen.getByRole("button", { name: "Xoá 2 tờ khai" }));
    await waitFor(() => expect(api.deleteRows).toHaveBeenCalledWith(KEYS, "nhập trùng"));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã xoá 2 tờ khai.", expect.anything()));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it("xoá hàng loạt: một tờ khoá rà soát — toast và giữ lại tờ chưa xử lý", async () => {
    const api = makeApi({
      deleteRows: vi.fn().mockResolvedValue({
        ok: true,
        result: {
          done: 1,
          reviewLocked: 1,
          outcomes: [
            { key: KEYS[0], outcome: "done" },
            { key: KEYS[1], outcome: "review_locked" },
          ],
        },
      }),
    });
    const onSelectionChange = vi.fn();
    const onDone = vi.fn();
    renderBar({ api, onSelectionChange, onDone });
    fireEvent.click(screen.getByRole("button", { name: "Xoá" }));
    fireEvent.click(await screen.findByRole("button", { name: "Xoá 2 tờ khai" }));
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith("Đã xóa 1 tờ. Còn 1 tờ đã khóa.", expect.anything()),
    );
    await waitFor(() => expect(onSelectionChange).toHaveBeenCalledWith([KEYS[1]]));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ keepSelection: true }));
  });

  it("bỏ chọn xoá lựa chọn mà không gọi request nào", () => {
    const api = makeApi();
    const { onSelectionChange } = renderBar({ api });
    fireEvent.click(screen.getByRole("button", { name: "Bỏ chọn" }));
    expect(onSelectionChange).toHaveBeenCalledWith([]);
    expect(api.bulk).not.toHaveBeenCalled();
    expect(api.review).not.toHaveBeenCalled();
  });

  it("người chỉ đọc không thấy bar dù có selection", () => {
    const { container } = renderBar({ canEdit: false });
    expect(container.textContent).not.toContain("Đã chọn");
  });
});
