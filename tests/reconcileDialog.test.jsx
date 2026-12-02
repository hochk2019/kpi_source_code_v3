import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ReconcileDialog from "@/components/dataImporter/reconcile/ReconcileDialog.jsx";

const toastSuccess = vi.fn();
vi.mock("@/shared/toast", () => ({
  toast: { success: (...args) => toastSuccess(...args), error: vi.fn() },
}));

function makePreview(over = {}) {
  const { summary: summaryOver, ...rest } = over;
  return {
    ok: true,
    willChange: 2,
    sample: [
      {
        key: "k1",
        declaration_no: "101",
        declared_at: "2026-11-05",
        beforeExcluded: [],
        afterExcluded: ["L1"],
        beforeCount: 2,
        afterCount: 1,
      },
    ],
    summary: {
      checked: 10,
      changed: 2,
      stamped: 0,
      skippedNoSource: 1,
      skippedReviewed: 1,
      skippedManual: 0,
      skippedBeforeApplyFrom: 0,
      alreadyCurrent: 6,
      ruleStamp: "rule-v2@x",
      ruleSetName: "Rule v2",
      failed: null,
      ...summaryOver,
    },
    ...rest,
  };
}

function createApi(previewResult = makePreview()) {
  return {
    previewReconcile: vi.fn().mockResolvedValue(previewResult),
    applyReconcile: vi.fn().mockResolvedValue({ ok: true, summary: { changed: 2, stamped: 0 } }),
  };
}

function renderDialog(api, extraProps = {}) {
  return render(
    <ReconcileDialog
      open
      from="2026-11-01"
      to="2026-11-30"
      onClose={vi.fn()}
      onApplied={vi.fn()}
      api={api}
      {...extraProps}
    />,
  );
}

describe("ReconcileDialog", () => {
  afterEach(() => {
    cleanup();
  });
  beforeEach(() => {
    toastSuccess.mockClear();
  });

  it("mở dialog: xem trước đúng một lần với khoảng ngày của danh sách, hiện số đếm", async () => {
    const api = createApi();
    renderDialog(api);
    await waitFor(() => expect(api.previewReconcile).toHaveBeenCalledTimes(1));
    expect(api.previewReconcile).toHaveBeenCalledWith({ from: "2026-11-01", to: "2026-11-30" });
    expect(await screen.findByText(/2 tờ khai sẽ đổi số giấy phép/)).toBeTruthy();
    expect(screen.getByText(/Bộ quy tắc: Rule v2/)).toBeTruthy();
  });

  it("không có gì để làm: chỉ hiện câu thông báo và nút Đóng", async () => {
    const api = createApi(makePreview({ willChange: 0, sample: [], summary: { changed: 0, stamped: 0 } }));
    renderDialog(api);
    expect(await screen.findByText("Tất cả tờ khai trong kỳ đã được đối chiếu.")).toBeTruthy();
    expect(screen.getByText("Đóng")).toBeTruthy();
    expect(screen.queryByText(/Đối chiếu lại \d+ tờ/)).toBeNull();
  });

  it("tick ô đã sửa tay: xem trước lại với includeManual true", async () => {
    const api = createApi(makePreview({ summary: { skippedManual: 3 } }));
    renderDialog(api);
    const checkbox = await screen.findByRole("checkbox");
    fireEvent.click(checkbox);
    await waitFor(() => expect(api.previewReconcile).toHaveBeenCalledTimes(2));
    expect(api.previewReconcile).toHaveBeenLastCalledWith({
      from: "2026-11-01",
      to: "2026-11-30",
      includeManual: true,
    });
  });

  it("áp dụng thành công: apply với expectedWillChange của lượt xem trước, toast sau khi xong, reload và đóng", async () => {
    const api = createApi();
    const onApplied = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    renderDialog(api, { onApplied, onClose });
    const applyButton = await screen.findByText("Đối chiếu lại 2 tờ");
    fireEvent.click(applyButton);
    await waitFor(() =>
      expect(api.applyReconcile).toHaveBeenCalledWith({
        from: "2026-11-01",
        to: "2026-11-30",
        expectedWillChange: 2,
      }),
    );
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã đối chiếu lại 2 tờ khai.", { prefix: false }));
    expect(onApplied).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("apply trả 409 preview_stale: hiện câu máy chủ, xem trước lại, dialog không đóng", async () => {
    const api = createApi();
    api.applyReconcile.mockRejectedValue(
      Object.assign(new Error("Dữ liệu đã thay đổi kể từ lúc xem trước. Hãy xem trước lại rồi đối chiếu."), {
        status: 409,
        code: "preview_stale",
      }),
    );
    const onClose = vi.fn();
    renderDialog(api, { onClose });
    fireEvent.click(await screen.findByText("Đối chiếu lại 2 tờ"));
    expect(await screen.findByText(/Dữ liệu đã thay đổi kể từ lúc xem trước/)).toBeTruthy();
    await waitFor(() => expect(api.previewReconcile).toHaveBeenCalledTimes(2));
    expect(onClose).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("apply trả 500: hiện câu máy chủ và nút Thử lại, không toast, không reload", async () => {
    const api = createApi();
    api.applyReconcile.mockRejectedValue(
      Object.assign(new Error("Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau."), { status: 500, code: "internal_error" }),
    );
    const onApplied = vi.fn();
    renderDialog(api, { onApplied });
    fireEvent.click(await screen.findByText("Đối chiếu lại 2 tờ"));
    expect(await screen.findByText("Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.")).toBeTruthy();
    expect(screen.getByText("Thử lại")).toBeTruthy();
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(onApplied).not.toHaveBeenCalled();
  });
});
