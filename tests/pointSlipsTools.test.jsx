import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import PointSlipsPage from "@/components/point-slips/PointSlipsPage.jsx";
import { listSlipOptions, resolveSlipUnits } from "../packages/domain/src/slipPoints.js";

// Mock đúng ranh giới mạng/file: client điểm cộng trừ, toast và loadXlsx. Luồng menu -> dialog
// chạy qua component thật để kiểm đúng hành vi người dùng của C5.
const { getPage, saveSettings, toastSuccess, toastError, xlsxStub } = vi.hoisted(() => {
  const calls = { sheets: [], file: null };
  const stub = {
    utils: {
      book_new: () => ({ SheetNames: [], Sheets: {} }),
      json_to_sheet: (rows) => ({ rows, isSheet: true }),
      book_append_sheet: (book, sheet, name) => {
        book.SheetNames.push(name);
        book.Sheets[name] = sheet;
        calls.sheets.push({ name, rows: sheet.rows });
      },
    },
    writeFile: vi.fn((book, filename) => {
      calls.file = { filename, sheetNames: [...book.SheetNames] };
    }),
    calls,
  };
  return {
    getPage: vi.fn(),
    saveSettings: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    xlsxStub: stub,
  };
});

vi.mock("../src/components/point-slips/pointSlipsApi.js", () => ({
  createPointSlipsApi: () => ({
    getPage,
    getInbox: vi.fn(),
    lookupDeclarations: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    changeStatus: vi.fn(),
    remove: vi.fn(),
    saveGrades: vi.fn(),
    previewImport: vi.fn(),
    commitImport: vi.fn(),
    saveSettings,
  }),
}));

vi.mock("../src/lib/loadXlsx.js", () => ({
  loadXlsx: () => Promise.resolve(xlsxStub),
}));

vi.mock("@/shared/toast", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

const makeTypes = () =>
  listSlipOptions().map((option) => {
    const units = resolveSlipUnits(option.optionKey, {});
    return {
      ...option,
      licenseCode: option.licenseCode ?? "",
      unit: units.unit,
      extraUnit: units.extraUnit,
      grades: units.grades ? units.grades.map((grade) => ({ ...grade })) : null,
    };
  });

const slip = (over = {}) => ({
  id: "slip-1",
  month: "2026-11",
  optionKey: "support_fixed",
  category: "support_fixed",
  fullLabel: "Hỗ trợ (thông quan luồng xanh)",
  kind: "quantity",
  staffName: "Trần Văn Minh",
  teamName: "Tổ 1",
  quantity: 1,
  grade: null,
  unitPoints: 0.05,
  extraQuantity: null,
  extraUnitPoints: null,
  totalPoints: 0.05,
  references: [],
  companyName: "",
  taxCode: "",
  note: "",
  status: "approved",
  rejectReason: "",
  createdBy: "admin",
  createdAt: "2026-11-10T08:00:00.000Z",
  updatedAt: "2026-11-10T08:00:00.000Z",
  version: 1,
  history: [],
  can: { decide: false, edit: false, delete: false },
  ...over,
});

const makePage = (overrides = {}) => ({
  month: "2026-11",
  today: "2026-11-20",
  items: [
    slip({ id: "s1" }),
    slip({ id: "s2", staffName: "Phạm Thị Lan", fullLabel: "Tinh thần hoạt động nhóm", optionKey: "teamwork", kind: "grade", quantity: 1, grade: 5, totalPoints: 5 }),
  ],
  monthCounts: { "2026-11": 2 },
  viewer: { kind: "approver", username: "admin", staffName: "", canOverridePoints: true },
  autoApprove: { enabled: false, updatedBy: null, updatedAt: null },
  people: [
    { name: "Trần Văn Minh", team: "Tổ 1", active: true },
    { name: "Phạm Thị Lan", team: "Tổ 1", active: true },
  ],
  teams: ["Tổ 1"],
  types: makeTypes(),
  ...overrides,
});

const renderPage = async (page = {}) => {
  getPage.mockImplementation(() => Promise.resolve(makePage(page)));
  render(<PointSlipsPage />);
  return screen.findByRole("button", { name: "Trần Văn Minh" });
};

const openTools = async (user) => {
  await user.click(screen.getByRole("button", { name: "Công cụ" }));
};

const openRates = async (user) => {
  await openTools(user);
  await user.click(await screen.findByRole("menuitem", { name: "Mức điểm từng loại phiếu" }));
  return screen.findByRole("dialog", { name: "Mức điểm từng loại phiếu" });
};

beforeEach(() => {
  getPage.mockReset();
  saveSettings.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
  xlsxStub.writeFile.mockClear();
  xlsxStub.calls.sheets.length = 0;
  xlsxStub.calls.file = null;
  saveSettings.mockImplementation(() => Promise.resolve({}));
  window.history.replaceState(null, "", "/?tab=adjustments");
});

afterEach(() => cleanup());

describe("menu Công cụ theo loại người xem", () => {
  it("khách chỉ thấy Xuất Excel và Mức điểm", async () => {
    const user = userEvent.setup();
    await renderPage({ viewer: { kind: "guest", username: "", staffName: "", canOverridePoints: false } });
    await openTools(user);

    expect(await screen.findByRole("menuitem", { name: "Xuất Excel tháng này" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Mức điểm từng loại phiếu" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Nhập phiếu từ Excel" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: /duyệt tự động/ })).toBeNull();
  });

  it("người đề xuất thấy thêm Nhập phiếu nhưng không thấy duyệt tự động", async () => {
    const user = userEvent.setup();
    await renderPage({ viewer: { kind: "submitter", username: "minh", staffName: "Trần Văn Minh", canOverridePoints: false } });
    await openTools(user);

    expect(await screen.findByRole("menuitem", { name: "Nhập phiếu từ Excel" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Xuất Excel tháng này" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Mức điểm từng loại phiếu" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: /duyệt tự động/ })).toBeNull();
  });

  it("người duyệt thấy đủ bốn mục, nhãn duyệt tự động theo trạng thái hiện tại", async () => {
    const user = userEvent.setup();
    await renderPage();
    await openTools(user);

    expect(await screen.findByRole("menuitem", { name: "Nhập phiếu từ Excel" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Xuất Excel tháng này" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Mức điểm từng loại phiếu" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Bật duyệt tự động" })).toBeTruthy();
  });
});

describe("Mức điểm từng loại phiếu", () => {
  it("người đề xuất chỉ xem: không ô nhập, không nút Lưu mức điểm", async () => {
    const user = userEvent.setup();
    await renderPage({ viewer: { kind: "submitter", username: "minh", staffName: "Trần Văn Minh", canOverridePoints: false } });
    const dialog = await openRates(user);

    expect(dialog.textContent).toContain("Mức mặc định khi thêm phiếu. Thay đổi chỉ áp dụng cho phiếu tạo sau đó; phiếu đã có giữ nguyên điểm.");
    expect(dialog.textContent).toContain("+0,05 mỗi lần");
    expect(dialog.textContent).toContain("Từ −10 đến +10");
    expect(dialog.textContent).toContain("+0,5 mỗi tờ khai bổ sung");
    expect(within(dialog).queryByRole("spinbutton")).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Lưu mức điểm" })).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Đóng" })).toBeTruthy();
  });

  it("người duyệt có ô nhập cho mọi phiếu số lượng và thêm ô tờ khai bổ sung", async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openRates(user);

    const inputs = within(dialog).getAllByRole("spinbutton");
    expect(inputs).toHaveLength(14); // 13 loại số lượng + 1 mức điểm tờ khai bổ sung.
    expect(inputs.every((input) => input.getAttribute("step") === "0.05")).toBe(true);
    expect(within(dialog).getByLabelText("Huỷ tờ khai (do lỗi nhân viên)")).toHaveValue(-1.5);
    expect(within(dialog).getByLabelText("Hỗ trợ (xin giấy phép ZB02)")).toHaveValue(2);
    expect(within(dialog).getByLabelText("Hỗ trợ (hỗ trợ khác)")).toHaveValue(0.1);
    expect(within(dialog).getByLabelText("Hoàn thuế (theo yêu cầu khách hàng) Số tờ khai bổ sung")).toHaveValue(0.5);
    expect(dialog.textContent).toContain("Từ −10 đến +10");
  });

  it("lưu một patch đúng hợp đồng 4.4 cho loại thường, giấy phép, Hỗ trợ khác và đơn vị bổ sung", async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openRates(user);
    const callsBefore = getPage.mock.calls.length;

    fireEvent.change(within(dialog).getByLabelText("Huỷ tờ khai (do lỗi nhân viên)"), { target: { value: "-2" } });
    fireEvent.change(within(dialog).getByLabelText("Hỗ trợ (xin giấy phép ZB02)"), { target: { value: "2.5" } });
    fireEvent.change(within(dialog).getByLabelText("Hỗ trợ (hỗ trợ khác)"), { target: { value: "0.2" } });
    fireEvent.change(within(dialog).getByLabelText("Hoàn thuế (theo yêu cầu khách hàng) Số tờ khai bổ sung"), { target: { value: "0.75" } });
    await user.click(within(dialog).getByRole("button", { name: "Lưu mức điểm" }));

    await waitFor(() => expect(saveSettings).toHaveBeenCalledTimes(1));
    expect(saveSettings).toHaveBeenCalledWith({
      categories: {
        cancel_staff: { defaultUnit: -2 },
        license_support: { licensePoints: { ZB02: 2.5 } },
        support_misc: { modeUnits: { dynamic: 0.2 } },
        tax_refund_customer: { extraUnitPoints: 0.75 },
      },
    });
    expect(toastSuccess).toHaveBeenCalledWith("Đã lưu mức điểm.", { prefix: false });
    await waitFor(() => expect(getPage.mock.calls.length).toBeGreaterThan(callsBefore));
  });

  it("loại Xin giấy phép khác ghi patch licensePoints theo licenseCode ZB99 của danh mục", async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openRates(user);

    fireEvent.change(within(dialog).getByLabelText("Hỗ trợ (xin giấy phép khác)"), { target: { value: "1.75" } });
    await user.click(within(dialog).getByRole("button", { name: "Lưu mức điểm" }));

    await waitFor(() => expect(saveSettings).toHaveBeenCalledTimes(1));
    expect(saveSettings).toHaveBeenCalledWith({
      categories: {
        license_support: { licensePoints: { ZB99: 1.75 } },
      },
    });
  });
});

describe("duyệt tự động", () => {
  it("bật qua hộp xác nhận đúng copy và lưu patch autoApprove.enabled=true", async () => {
    const user = userEvent.setup();
    await renderPage();
    await openTools(user);
    await user.click(await screen.findByRole("menuitem", { name: "Bật duyệt tự động" }));
    const dialog = await screen.findByRole("dialog", { name: "Bật duyệt tự động?" });

    expect(dialog.textContent).toContain("Từ lúc bật, phiếu nhân viên tự đề xuất có hiệu lực ngay và được tính vào KPI mà không cần ai duyệt. Các phiếu đang chờ duyệt không đổi: vẫn cần duyệt từng phiếu.");
    expect(within(dialog).getByRole("button", { name: "Không bật" })).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Bật duyệt tự động" }));

    await waitFor(() => expect(saveSettings).toHaveBeenCalledWith({ autoApprove: { enabled: true } }));
    expect(toastSuccess).toHaveBeenCalledWith("Đã bật duyệt tự động.", { prefix: false });
  });

  it("dòng dưới dải số có người bật + dd/mm/yyyy hh:mm và tắt qua hộp xác nhận", async () => {
    const user = userEvent.setup();
    await renderPage({ autoApprove: { enabled: true, updatedBy: "admin", updatedAt: "2026-11-01T08:30:00" } });

    expect(
      screen.getByText(
        "Duyệt tự động đang bật (admin, 01/11/2026 08:30): phiếu nhân viên tự đề xuất có hiệu lực ngay, không qua bước duyệt.",
      ),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Tắt duyệt tự động" }));
    const dialog = await screen.findByRole("dialog", { name: "Tắt duyệt tự động?" });

    expect(dialog.textContent).toContain("Từ lúc tắt, phiếu nhân viên tự đề xuất sẽ ở trạng thái chờ duyệt. Các phiếu đã được duyệt tự động trước đó giữ nguyên.");
    expect(within(dialog).getByRole("button", { name: "Không tắt" })).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Tắt duyệt tự động" }));

    await waitFor(() => expect(saveSettings).toHaveBeenCalledWith({ autoApprove: { enabled: false } }));
    expect(toastSuccess).toHaveBeenCalledWith("Đã tắt duyệt tự động.", { prefix: false });
  });
});

describe("xuất Excel từ menu Công cụ", () => {
  it("ghi một sheet Phiếu điểm với các dòng đang lọc, tên file theo tháng và toast đúng copy", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.type(screen.getByRole("searchbox"), "Lan");
    await openTools(user);
    await user.click(await screen.findByRole("menuitem", { name: "Xuất Excel tháng này" }));

    await waitFor(() => expect(xlsxStub.writeFile).toHaveBeenCalledTimes(1));
    expect(xlsxStub.calls.file.filename).toBe("phieu-diem-2026-11.xlsx");
    expect(xlsxStub.calls.file.sheetNames).toEqual(["Phiếu điểm"]);
    expect(xlsxStub.calls.sheets).toHaveLength(1);
    expect(xlsxStub.calls.sheets[0].rows).toHaveLength(1);
    expect(xlsxStub.calls.sheets[0].rows[0]["Nhân viên"]).toBe("Phạm Thị Lan");
    expect(toastSuccess).toHaveBeenCalledWith("Đã xuất 1 phiếu của Tháng 11/2026 ra Excel.", { prefix: false });
  });
});
