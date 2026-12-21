import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// D4 của spec ecus-operator-attribution (design 6.4): khối người truyền trong panel MST, dialog chia
// cho tờ đã có, dòng "Người truyền" của kết quả đồng bộ, "Lấy lại thông tin máy", badge MST chia.

const { toastSuccess, toastError } = vi.hoisted(() => ({ toastSuccess: vi.fn(), toastError: vi.fn() }));
vi.mock("@/shared/toast", () => ({ toast: { success: toastSuccess, error: toastError } }));

import MstOperatorSection from "@/components/mst-periods/MstOperatorSection.jsx";
import RefetchDialog from "@/components/ecus-machines/RefetchDialog.jsx";
import { refetchSteps, summaryLine } from "@/components/ecus-machines/model/machineModel.js";
import { syncOperatorsLine } from "@/components/declarations/operator/operatorState.js";
import { OPERATOR_COPY } from "@/components/declarations/operator/operatorCopy.js";
import MstTable from "@/components/mst-periods/MstTable.jsx";

const MST = "2300861878";
const SUMMARY = {
  ok: true,
  since: "2026-09-08",
  total: 15,
  byMachine: [
    { pc: "MRHOC", staffName: "Học", declarations: 12 },
    { pc: "NEWPC", staffName: "", declarations: 3 },
  ],
  mode: "assignee",
  byStaff: [],
  suggestSplit: { suggest: false, people: [] },
};

function makeApi(summary = SUMMARY) {
  return {
    mstSummary: vi.fn(async () => structuredClone(summary)),
    putMstMode: vi.fn(async (mst, mode) => mode),
    previewSplit: vi.fn(async () => ({ ok: true, willChange: 4, skippedReviewed: 1, skippedKeep: 1, skippedManual: 1, skippedUnresolved: 2, alreadyOk: 3, sample: [] })),
    applySplit: vi.fn(async () => ({ ok: true, changed: 4 })),
  };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("MstOperatorSection (design 6.4)", () => {
  it("dòng 90 ngày: '90 ngày qua: 12/15 tờ do Học (máy MRHOC) truyền'", async () => {
    render(<MstOperatorSection mst={MST} canEdit api={makeApi()} />);
    expect(await screen.findByText("90 ngày qua: 12/15 tờ do Học (máy MRHOC) truyền")).toBeTruthy();
    expect(summaryLine({ total: 3, byMachine: [{ pc: "NEWPC", staffName: "", declarations: 3 }] })).toBe("90 ngày qua: 3/3 tờ do máy NEWPC truyền");
  });

  it("total 0 hoặc lỗi: không có dòng (người chỉ xem không thấy khối)", async () => {
    const zero = makeApi({ ...SUMMARY, total: 0, byMachine: [] });
    render(<MstOperatorSection mst={MST} canEdit={false} api={zero} />);
    await waitFor(() => expect(zero.mstSummary).toHaveBeenCalled());
    expect(screen.queryByTestId("mst-operator-section")).toBeNull();
    cleanup();
    const failing = { ...makeApi(), mstSummary: vi.fn(async () => { throw new Error("down"); }) };
    render(<MstOperatorSection mst={MST} canEdit api={failing} />);
    await waitFor(() => expect(failing.mstSummary).toHaveBeenCalled());
    expect(screen.queryByTestId("mst-operator-section")).toBeNull();
  });

  it("công tắc: bật ghi mode split qua API; không có quyền Gán MST thì công tắc tắt", async () => {
    const user = userEvent.setup();
    const api = makeApi();
    render(<MstOperatorSection mst={MST} canEdit api={api} />);
    await user.click(await screen.findByRole("switch", { name: "Nhiều người cùng làm: tính theo người truyền" }));
    expect(api.putMstMode).toHaveBeenCalledWith(MST, "split");
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith(`Đã bật chia theo người truyền cho MST ${MST}.`, { prefix: false }));
    cleanup();
    render(<MstOperatorSection mst={MST} canEdit={false} api={makeApi()} />);
    expect((await screen.findByRole("switch")).disabled).toBe(true);
  });

  it("gợi ý khi qua ngưỡng T20 và chế độ đang tắt", async () => {
    render(
      <MstOperatorSection
        mst={MST}
        canEdit
        api={makeApi({ ...SUMMARY, suggestSplit: { suggest: true, people: ["Đặng Thu Hà", "Lê Thị Hồng Hạnh"] } })}
      />,
    );
    expect(
      await screen.findByText("MST này có 2 người cùng làm trong 90 ngày qua: Đặng Thu Hà, Lê Thị Hồng Hạnh. Bật chia theo người truyền?"),
    ).toBeTruthy();
  });

  it("đang chia: 'Áp dụng cho tờ khai đã có…' mở dialog, câu xem trước đúng design, áp dụng chỉ bằng nút chính", async () => {
    const user = userEvent.setup();
    const api = makeApi({ ...SUMMARY, mode: "split" });
    render(<MstOperatorSection mst={MST} canEdit api={api} />);
    await user.click(await screen.findByRole("button", { name: "Áp dụng cho tờ khai đã có…" }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("4 tờ sẽ đổi người phụ trách · giữ nguyên: 1 đã rà soát, 2 đã chốt tay, 2 chưa xác định được người truyền")).toBeTruthy();
    expect(api.applySplit).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Áp dụng cho 4 tờ" }));
    expect(api.applySplit).toHaveBeenCalledWith({ mst: MST, from: "", to: "", expectedWillChange: 4 });
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã chia 4 tờ khai theo người truyền.", { prefix: false }));
  });

  it("409 preview_stale: hiện câu và xem trước lại", async () => {
    const user = userEvent.setup();
    const api = makeApi({ ...SUMMARY, mode: "split" });
    api.applySplit.mockRejectedValue(Object.assign(new Error("Dữ liệu đã thay đổi kể từ lúc xem trước. Hãy xem trước lại."), { code: "preview_stale" }));
    render(<MstOperatorSection mst={MST} canEdit api={api} />);
    await user.click(await screen.findByRole("button", { name: "Áp dụng cho tờ khai đã có…" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(await within(dialog).findByRole("button", { name: "Áp dụng cho 4 tờ" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Dữ liệu đã thay đổi");
    await waitFor(() => expect(api.previewSplit).toHaveBeenCalledTimes(2));
  });
});

describe("Dòng Người truyền của kết quả đồng bộ", () => {
  it("có và không có mệnh đề tự chia", () => {
    expect(syncOperatorsLine({ fetched: 40, stored: 38, machinesAdded: 2, failed: "" }, OPERATOR_COPY.sync)).toBe(
      "Người truyền: đã ghi nhận 38 tờ khai, 2 máy mới chờ quy đổi.",
    );
    expect(syncOperatorsLine({ stored: 38, machinesAdded: 0, failed: "", split: { changed: 5 } }, OPERATOR_COPY.sync)).toBe(
      "Người truyền: đã ghi nhận 38 tờ khai, 0 máy mới chờ quy đổi, tự chia 5 tờ theo người truyền.",
    );
    expect(syncOperatorsLine(null, OPERATOR_COPY.sync)).toBe("");
  });
});

describe("Lấy lại thông tin máy (design 6.4)", () => {
  it("20 ngày -> 3 bước liên tiếp, cũ trước", () => {
    expect(refetchSteps("2026-11-01", "2026-11-20")).toEqual([
      { from: "2026-11-01", to: "2026-11-07" },
      { from: "2026-11-08", to: "2026-11-14" },
      { from: "2026-11-15", to: "2026-11-20" },
    ]);
  });

  it("gọi /refetch theo thứ tự, dừng ở lỗi đầu tiên với câu của máy chủ", async () => {
    const user = userEvent.setup();
    const api = {
      refetch: vi
        .fn()
        .mockResolvedValueOnce({ fetched: 5, stored: 5, machinesAdded: 1, failed: "" })
        .mockRejectedValueOnce(new Error("Không đọc được ECUS: timeout. Kiểm tra kết nối ở Tờ khai › Cài đặt › ECUS.")),
    };
    const { container } = render(<RefetchDialog open api={api} onClose={vi.fn()} onFinished={vi.fn()} />);
    const inputs = document.querySelectorAll('input[data-slot="date-input"]');
    await user.type(inputs[0], "01/11/2026");
    await user.type(inputs[1], "20/11/2026");
    await user.click(screen.getByRole("button", { name: "Lấy thông tin máy" }));
    await waitFor(() =>
      expect(screen.getByTestId("refetch-status").textContent).toBe(
        "Dừng ở lần 2/3: Không đọc được ECUS: timeout. Kiểm tra kết nối ở Tờ khai › Cài đặt › ECUS.",
      ),
    );
    expect(api.refetch.mock.calls.map(([range]) => range)).toEqual([
      { from: "2026-11-01", to: "2026-11-07" },
      { from: "2026-11-08", to: "2026-11-14" },
    ]);
    expect(container).toBeTruthy();
  });
});

describe("MstTable: badge Chia theo người truyền", () => {
  it("MST chia có badge, MST khác không", () => {
    const item = (mst) => ({ mst, company: "C", state: "assigned", current: null, latest: null, periodCount: 1, declarations: { total: 0, unassigned: 0 } });
    render(<MstTable rows={[item(MST), item("0101234567")]} canEdit={false} splitMsts={[MST]} />);
    const rows = screen.getAllByRole("row");
    expect(within(rows[1]).getByText("Chia theo người truyền")).toBeTruthy();
    expect(within(rows[2]).queryByText("Chia theo người truyền")).toBeNull();
  });
});


describe("SplitApplyDialog — tờ do quản lý truyền (design 4.4)", () => {
  it("skippedManager > 0: câu xem trước nối thêm ', {m} do quản lý truyền'", async () => {
    const user = userEvent.setup();
    const api = makeApi({ ...SUMMARY, mode: "split" });
    api.previewSplit.mockResolvedValue({ ok: true, willChange: 4, skippedReviewed: 1, skippedKeep: 0, skippedManual: 1, skippedUnresolved: 2, skippedManager: 2, alreadyOk: 3, sample: [] });
    render(<MstOperatorSection mst={MST} canEdit api={api} />);
    await user.click(await screen.findByRole("button", { name: "Áp dụng cho tờ khai đã có…" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText("4 tờ sẽ đổi người phụ trách · giữ nguyên: 1 đã rà soát, 1 đã chốt tay, 2 chưa xác định được người truyền, 2 do quản lý truyền"),
    ).toBeTruthy();
  });

  it("skippedManager 0 hoặc vắng mặt: câu xem trước nguyên vẹn như cũ", async () => {
    const user = userEvent.setup();
    const api = makeApi({ ...SUMMARY, mode: "split" });
    api.previewSplit.mockResolvedValue({ ok: true, willChange: 4, skippedReviewed: 1, skippedKeep: 1, skippedManual: 1, skippedUnresolved: 2, skippedManager: 0, alreadyOk: 3, sample: [] });
    render(<MstOperatorSection mst={MST} canEdit api={api} />);
    await user.click(await screen.findByRole("button", { name: "Áp dụng cho tờ khai đã có…" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText("4 tờ sẽ đổi người phụ trách · giữ nguyên: 1 đã rà soát, 2 đã chốt tay, 2 chưa xác định được người truyền"),
    ).toBeTruthy();
    expect(within(dialog).queryByText(/do quản lý truyền/)).toBeNull();
  });
});
