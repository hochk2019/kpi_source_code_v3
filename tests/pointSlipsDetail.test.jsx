import React from "react";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import PointSlipsPage from "@/components/point-slips/PointSlipsPage.jsx";
import { historyLine, computationText } from "@/components/point-slips/model/slipView.js";

// Mock đúng ranh giới mạng: client điểm cộng trừ + toast + confirm dialog (mẫu pointSlipsPage.test.jsx).
const { getPage, changeStatus, removeSlip, confirmMock, toastSuccess } = vi.hoisted(() => ({
  getPage: vi.fn(),
  changeStatus: vi.fn(),
  removeSlip: vi.fn(),
  confirmMock: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("../src/components/point-slips/pointSlipsApi.js", () => ({
  createPointSlipsApi: () => ({
    getPage,
    getInbox: vi.fn(),
    lookupDeclarations: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    changeStatus,
    remove: removeSlip,
    saveGrades: vi.fn(),
    previewImport: vi.fn(),
    commitImport: vi.fn(),
    saveSettings: vi.fn(),
  }),
}));

vi.mock("@/shared/toast", () => ({
  toast: { success: toastSuccess, error: vi.fn() },
}));

vi.mock("@/hooks/useAppDialog", () => ({
  useAppDialog: () => ({ confirm: confirmMock }),
}));

const slip = (over) => ({
  id: "slip-1",
  month: "2026-11",
  optionKey: "support_fixed",
  fullLabel: "Hỗ trợ (thông quan luồng xanh)",
  kind: "quantity",
  staffName: "Trần Văn Minh",
  teamName: "Tổ 1",
  quantity: 1,
  grade: null,
  unitPoints: 2,
  extraQuantity: null,
  extraUnitPoints: null,
  totalPoints: 2,
  references: [],
  companyName: "",
  taxCode: "",
  note: "",
  status: "approved",
  rejectReason: "",
  createdBy: "admin",
  createdAt: "2026-11-10T08:00:00.000Z",
  updatedAt: "2026-11-10T08:00:00.000Z",
  version: 3,
  history: [],
  can: { decide: false, edit: false, delete: false },
  ...over,
});

const makePage = (overrides = {}) => ({
  month: "2026-11",
  today: "2026-11-20",
  items: [
    slip({ id: "s1" }),
    slip({
      id: "s2",
      staffName: "Phạm Thị Lan",
      optionKey: "cancel_staff",
      fullLabel: "Huỷ tờ khai — Do lỗi nhân viên",
      totalPoints: -1.5,
      unitPoints: -1.5,
      note: "khai sai",
      status: "pending",
      can: { decide: true, edit: true, delete: true },
    }),
  ],
  monthCounts: { "2026-11": 2 },
  viewer: { kind: "approver", username: "admin", staffName: "", canOverridePoints: true },
  autoApprove: { enabled: false, updatedBy: null, updatedAt: null },
  people: [
    { name: "Trần Văn Minh", team: "Tổ 1", active: true },
    { name: "Phạm Thị Lan", team: "Tổ 1", active: true },
  ],
  teams: ["Tổ 1"],
  types: [],
  ...overrides,
});

const renderPage = async () => {
  const view = render(<PointSlipsPage />);
  await screen.findByText("Phiếu trong tháng");
  return view;
};

beforeEach(() => {
  getPage.mockReset();
  changeStatus.mockReset();
  removeSlip.mockReset();
  confirmMock.mockReset();
  toastSuccess.mockReset();
  getPage.mockImplementation(() => Promise.resolve(makePage()));
  changeStatus.mockImplementation(() => Promise.resolve({}));
  removeSlip.mockImplementation(() => Promise.resolve({}));
  confirmMock.mockImplementation(() => Promise.resolve(true));
  window.history.replaceState(null, "", "/?tab=adjustments");
});

afterEach(() => cleanup());

describe("panel chi tiết phiếu", () => {
  it("bấm dòng mở panel và ghi slip= lên URL", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Phạm Thị Lan" }));
    expect(await screen.findByText("Nội dung")).toBeTruthy();
    expect(window.location.search).toContain("slip=s2");
  });

  it("nút footer theo can: decide có Duyệt/Từ chối, edit có Sửa, delete có Xoá", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Phạm Thị Lan" }));
    const panel = await screen.findByRole("dialog");
    expect(within(panel).getByRole("button", { name: "Duyệt phiếu" })).toBeTruthy();
    expect(within(panel).getByRole("button", { name: "Từ chối phiếu" })).toBeTruthy();
    expect(within(panel).getByRole("button", { name: "Sửa phiếu" })).toBeTruthy();
    expect(within(panel).getByRole("button", { name: "Xoá phiếu" })).toBeTruthy();
  });

  it("phiếu không có quyền thì không có nút hành động", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Trần Văn Minh" }));
    const panel = await screen.findByRole("dialog");
    expect(within(panel).queryByRole("button", { name: "Duyệt phiếu" })).toBeNull();
    expect(within(panel).queryByRole("button", { name: "Xoá phiếu" })).toBeNull();
  });

  it("duyệt gọi changeStatus kèm expectedVersion và tải lại trang", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Phạm Thị Lan" }));
    const panel = await screen.findByRole("dialog");
    const callsBefore = getPage.mock.calls.length;
    await user.click(within(panel).getByRole("button", { name: "Duyệt phiếu" }));
    await waitFor(() => {
      expect(changeStatus).toHaveBeenCalledWith("s2", { status: "approved", reason: undefined, expectedVersion: 3 });
    });
    await waitFor(() => expect(getPage.mock.calls.length).toBeGreaterThan(callsBefore));
    expect(toastSuccess).toHaveBeenCalled();
  });

  it("từ chối không lý do: hiện câu lỗi, không gửi gì", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Phạm Thị Lan" }));
    const panel = await screen.findByRole("dialog");
    await user.click(within(panel).getByRole("button", { name: "Từ chối phiếu" }));
    expect(await screen.findByLabelText("Lý do từ chối")).toBeTruthy();
    const buttons = screen.getAllByRole("button", { name: "Từ chối phiếu" });
    await user.click(buttons[buttons.length - 1]);
    expect(await screen.findByText("Nhập lý do từ chối để người tạo biết cần sửa gì.")).toBeTruthy();
    expect(changeStatus).not.toHaveBeenCalled();
  });

  it("từ chối có lý do gọi changeStatus status rejected kèm reason", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Phạm Thị Lan" }));
    const panel = await screen.findByRole("dialog");
    await user.click(within(panel).getByRole("button", { name: "Từ chối phiếu" }));
    const textarea = await screen.findByLabelText("Lý do từ chối");
    await user.type(textarea, "thiếu số tờ khai");
    const buttons = screen.getAllByRole("button", { name: "Từ chối phiếu" });
    await user.click(buttons[buttons.length - 1]);
    await waitFor(() => {
      expect(changeStatus).toHaveBeenCalledWith("s2", { status: "rejected", reason: "thiếu số tờ khai", expectedVersion: 3 });
    });
  });

  it("xoá hỏi xác nhận trước, xác nhận mới gọi remove kèm expectedVersion", async () => {
    const user = userEvent.setup();
    confirmMock.mockImplementation(() => Promise.resolve(false));
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Phạm Thị Lan" }));
    const panel = await screen.findByRole("dialog");
    await user.click(within(panel).getByRole("button", { name: "Xoá phiếu" }));
    await waitFor(() => expect(confirmMock).toHaveBeenCalled());
    expect(removeSlip).not.toHaveBeenCalled();
    confirmMock.mockImplementation(() => Promise.resolve(true));
    await user.click(within(panel).getByRole("button", { name: "Xoá phiếu" }));
    await waitFor(() => expect(removeSlip).toHaveBeenCalledWith("s2", 3));
  });

  it("xoá phiếu đã duyệt: câu xác nhận nguyên văn design 6.4, câu điểm KPI đứng TRƯỚC câu nhật ký", async () => {
    const user = userEvent.setup();
    getPage.mockImplementation(() => Promise.resolve(makePage({
      items: [slip({
        id: "s-del",
        staffName: "Phạm Thị Lan",
        fullLabel: "Huỷ tờ khai — Do lỗi nhân viên",
        totalPoints: -1.5,
        status: "approved",
        can: { decide: false, edit: true, delete: true },
      })],
      monthCounts: { "2026-11": 1 },
    })));
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Phạm Thị Lan" }));
    const panel = await screen.findByRole("dialog");
    await user.click(within(panel).getByRole("button", { name: "Xoá phiếu" }));

    await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1));
    expect(confirmMock).toHaveBeenCalledWith(
      "Huỷ tờ khai — Do lỗi nhân viên của Phạm Thị Lan, −1,5 điểm. Điểm KPI tháng 11/2026 của Phạm Thị Lan sẽ thay đổi. Phiếu đã xoá vẫn được lưu trong nhật ký.",
      expect.objectContaining({
        title: "Xoá phiếu điểm này?",
        confirmLabel: "Xoá phiếu",
        cancelLabel: "Không xoá",
      }),
    );
  });

  it("xoá phiếu chờ duyệt: câu xác nhận không có câu điểm KPI thay đổi", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Phạm Thị Lan" }));
    const panel = await screen.findByRole("dialog");
    await user.click(within(panel).getByRole("button", { name: "Xoá phiếu" }));

    await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1));
    expect(confirmMock).toHaveBeenCalledWith(
      "Huỷ tờ khai — Do lỗi nhân viên của Phạm Thị Lan, −1,5 điểm. Phiếu đã xoá vẫn được lưu trong nhật ký.",
      expect.objectContaining({ title: "Xoá phiếu điểm này?" }),
    );
  });

  it("lỗi 409 hiện câu máy chủ trong role alert", async () => {
    const user = userEvent.setup();
    changeStatus.mockImplementation(() => Promise.reject(new Error("Phiếu vừa bị người khác sửa. Tải lại để xem bản mới nhất.")));
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Phạm Thị Lan" }));
    const panel = await screen.findByRole("dialog");
    await user.click(within(panel).getByRole("button", { name: "Duyệt phiếu" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Phiếu vừa bị người khác sửa");
  });

  it("số tờ khai trong panel là link tới danh sách tờ khai với q một lần (design 5.10)", async () => {
    const user = userEvent.setup();
    getPage.mockImplementation(() => Promise.resolve(makePage({
      items: [slip({ id: "s1", references: ["309211506830"], companyName: "Công ty Ánh Dương" })],
      monthCounts: { "2026-11": 1 },
    })));
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Trần Văn Minh" }));
    const panel = await screen.findByRole("dialog");
    const link = within(panel).getByRole("link", { name: "309211506830" });
    expect(link.getAttribute("href")).toBe("?tab=import&importTab=list&q=309211506830");
  });

  it("tên nhân viên trong panel là nút đặt lọc staff và đóng panel", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Phạm Thị Lan" }));
    const panel = await screen.findByRole("dialog");
    const nameButtons = within(panel).getAllByRole("button", { name: "Phạm Thị Lan" });
    await user.click(nameButtons[0]);
    await waitFor(() => expect(window.location.search).toContain("staff="));
    expect(window.location.search).not.toContain("slip=");
  });

  it("panel hiện lịch sử mới nhất trước và câu tính điểm", async () => {
    const user = userEvent.setup();
    getPage.mockImplementation(() => Promise.resolve(makePage({
      items: [slip({
        id: "s9",
        history: [
          { ts: "2026-11-10T08:00:00.000Z", actor: "lan", action: "create", detail: "" },
          { ts: "2026-11-11T09:00:00.000Z", actor: "admin", action: "status.approved", detail: "" },
        ],
      })],
      monthCounts: { "2026-11": 1 },
    })));
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Trần Văn Minh" }));
    const panel = await screen.findByRole("dialog");
    expect(within(panel).getByText("1 × +2,0 = +2,0 điểm")).toBeTruthy();
    const approveLine = within(panel).getByText("admin duyệt");
    const createLine = within(panel).getByText("lan tạo phiếu");
    // Mới nhất trước: dòng duyệt (ts mới hơn) phải đứng trước dòng tạo trong tài liệu.
    expect(approveLine.compareDocumentPosition(createLine) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("K8: chi tiết phiếu có declarationPoints 0.8 hiện dòng Điểm của tờ khai bị trừ: −0,8; null không hiện", async () => {
    const user = userEvent.setup();
    getPage.mockImplementation(() => Promise.resolve(makePage({
      items: [
        slip({
          id: "s-cancel-pts",
          staffName: "Phạm Thị Lan",
          optionKey: "cancel_staff",
          fullLabel: "Huỷ tờ khai (do lỗi nhân viên)",
          unitPoints: -1.5,
          declarationPoints: 0.8,
          totalPoints: -2.3,
        }),
        slip({
          id: "s-no-decl-pts",
          staffName: "Trần Văn Minh",
          declarationPoints: null,
        }),
      ],
      monthCounts: { "2026-11": 2 },
    })));
    await renderPage();

    await user.click(screen.getByRole("button", { name: "Phạm Thị Lan" }));
    const panel1 = await screen.findByRole("dialog");
    expect(within(panel1).getByText("Điểm của tờ khai bị trừ: −0,8")).toBeTruthy();
    await user.click(within(panel1).getByRole("button", { name: "Đóng" }));

    await user.click(screen.getByRole("button", { name: "Trần Văn Minh" }));
    const panel2 = await screen.findByRole("dialog");
    expect(within(panel2).queryByText(/Điểm của tờ khai bị trừ/)).toBeNull();
  });
});

describe("hành động hàng loạt", () => {
  const pendingPage = () => makePage({
    items: [
      slip({ id: "p1", status: "pending", can: { decide: true, edit: false, delete: false } }),
      slip({ id: "p2", staffName: "Phạm Thị Lan", status: "pending", can: { decide: true, edit: false, delete: false } }),
    ],
  });

  it("chọn dòng hiện thanh hàng loạt và duyệt từng phiếu đã chọn", async () => {
    const user = userEvent.setup();
    getPage.mockImplementation(() => Promise.resolve(pendingPage()));
    await renderPage();
    await user.click(screen.getByRole("checkbox", { name: "Chọn phiếu của Trần Văn Minh" }));
    await user.click(screen.getByRole("checkbox", { name: "Chọn phiếu của Phạm Thị Lan" }));
    expect(await screen.findByText("Đã chọn 2 phiếu chờ duyệt")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Duyệt 2 phiếu" }));
    await waitFor(() => {
      expect(changeStatus).toHaveBeenCalledWith("p1", expect.objectContaining({ status: "approved" }));
      expect(changeStatus).toHaveBeenCalledWith("p2", expect.objectContaining({ status: "approved" }));
    });
    expect(toastSuccess).toHaveBeenCalledWith("Đã duyệt 2 phiếu điểm.", { prefix: false });
  });

  it("một phiếu lỗi giữa chừng vẫn duyệt nốt và báo toast một phần", async () => {
    const user = userEvent.setup();
    getPage.mockImplementation(() => Promise.resolve(pendingPage()));
    changeStatus.mockImplementation((id) => (id === "p1" ? Promise.reject(new Error("phiếu đã bị sửa")) : Promise.resolve({})));
    const { toast } = await import("@/shared/toast");
    await renderPage();
    await user.click(screen.getByRole("checkbox", { name: "Chọn phiếu của Trần Văn Minh" }));
    await user.click(screen.getByRole("checkbox", { name: "Chọn phiếu của Phạm Thị Lan" }));
    await user.click(screen.getByRole("button", { name: "Duyệt 2 phiếu" }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("Đã duyệt 1 phiếu, 1 phiếu lỗi: phiếu đã bị sửa", { prefix: false });
    });
    expect(changeStatus).toHaveBeenCalledTimes(2);
  });
});

describe("historyLine và computationText (copy 6.5, design 5.5)", () => {
  it("historyLine theo bảng 6.5", () => {
    expect(historyLine({ actor: "lan", action: "create", detail: "" })).toBe("lan tạo phiếu");
    expect(historyLine({ actor: "lan", action: "create", detail: "Nhập từ Excel: 5 dòng" })).toBe("lan nhập từ Excel");
    expect(historyLine({ actor: "lan", action: "update", detail: "" })).toBe("lan sửa phiếu");
    expect(historyLine({ actor: "", action: "status.approved", detail: "Duyệt tự động theo cài đặt" })).toBe("Duyệt tự động theo cài đặt");
    expect(historyLine({ actor: "admin", action: "status.approved", detail: "Người duyệt nhập, có hiệu lực ngay" })).toBe("admin: người duyệt nhập, có hiệu lực ngay");
    expect(historyLine({ actor: "admin", action: "status.approved", detail: "Chấm điểm cả tổ" })).toBe("admin: chấm điểm cả tổ");
    expect(historyLine({ actor: "admin", action: "status.approved", detail: "" })).toBe("admin duyệt");
    expect(historyLine({ actor: "admin", action: "status.rejected", detail: "thiếu tờ khai" })).toBe("admin từ chối: thiếu tờ khai");
    expect(historyLine({ actor: "lan", action: "status.pending", detail: "" })).toBe("lan gửi lại");
    expect(historyLine({ actor: "lan", action: "import", detail: "" })).toBe("lan: import");
  });

  it("computationText theo design 5.5", () => {
    expect(computationText({ kind: "quantity", quantity: 1, unitPoints: -1.5, totalPoints: -1.5 })).toBe("1 × −1,5 = −1,5 điểm");
    expect(computationText({ kind: "quantity", quantity: 1, unitPoints: 2, extraQuantity: 3, extraUnitPoints: 0.5, totalPoints: 3.5 })).toBe("1 × +2,0 + 3 × +0,5 = +3,5 điểm");
    const types = [{ optionKey: "attitude_hard", grades: [{ value: 5, label: "Tốt" }] }];
    expect(computationText({ kind: "grade", grade: 5, optionKey: "attitude_hard" }, types)).toBe("Tốt (+5,0)");
  });
});
