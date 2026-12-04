import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import PointSlipsPage from "@/components/point-slips/PointSlipsPage.jsx";
import { listSlipOptions, resolveSlipUnits } from "../packages/domain/src/slipPoints.js";

// Mock đúng ranh giới mạng/file: API client điểm cộng trừ, loadXlsx và toast.
// File Excel được giả lập bằng rows array-of-arrays đúng hợp đồng sheet_to_json(header: 1).
const { getPage, previewImport, commitImport, toastSuccess, toastError, xlsxStub, xlsxCalls } = vi.hoisted(() => {
  const calls = { rows: [], appended: [], written: null };
  const stub = {
    read: vi.fn(() => ({ SheetNames: ["Phiếu điểm"], Sheets: { "Phiếu điểm": { isSheet: true } } })),
    utils: {
      sheet_to_json: vi.fn(() => calls.rows),
      aoa_to_sheet: vi.fn((rows) => ({ rows })),
      json_to_sheet: vi.fn((rows) => ({ rows })),
      book_new: vi.fn(() => ({ SheetNames: [], Sheets: {} })),
      book_append_sheet: vi.fn((book, sheet, name) => {
        book.SheetNames.push(name);
        book.Sheets[name] = sheet;
        calls.appended.push({ name, rows: sheet.rows });
      }),
    },
    writeFile: vi.fn((book, filename) => {
      calls.written = { filename, sheetNames: [...book.SheetNames] };
    }),
  };
  return {
    getPage: vi.fn(),
    previewImport: vi.fn(),
    commitImport: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    xlsxStub: stub,
    xlsxCalls: calls,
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
    previewImport,
    commitImport,
    saveSettings: vi.fn(),
  }),
}));

vi.mock("../src/lib/loadXlsx.js", () => ({
  loadXlsx: vi.fn(async () => xlsxStub),
}));

vi.mock("@/shared/toast", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

const HEADERS = [
  "Nhân viên",
  "Loại phiếu",
  "Tháng",
  "Số tờ khai",
  "Số lượng",
  "Mức đánh giá",
  "Số tờ khai bổ sung",
  "Ghi chú",
];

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
  items: [slip()],
  monthCounts: { "2026-11": 1 },
  viewer: { kind: "approver", username: "admin", staffName: "", canOverridePoints: true },
  autoApprove: { enabled: false, updatedBy: null, updatedAt: null },
  people: [
    { name: "Trần Văn Minh", team: "Tổ 1", active: true },
    { name: "Đặng Thu Hà", team: "Tổ 1", active: true },
  ],
  teams: ["Tổ 1"],
  types: makeTypes(),
  ...overrides,
});

const mixedSheetRows = [
  HEADERS,
  ["Trần Văn Minh", "Hỗ trợ (thông quan luồng xanh)", "11/2026", "", "2", "", "", "ACCEPTC7 ho tro"],
  ["Hà bé", "Tinh thần hoạt động nhóm", "11/2026", "", "", "5", "", "ACCEPTC7 cham"],
  ["Nguyễn Văn Không Có", "Hỗ trợ (thông quan luồng xanh)", "11/2026", "", "1", "", "", "ACCEPTC7 loi"],
];

const parsedMixedRows = [
  {
    row: 2,
    staff: "Trần Văn Minh",
    type: "Hỗ trợ (thông quan luồng xanh)",
    month: "11/2026",
    declarations: "",
    quantity: "2",
    grade: "",
    extraQuantity: "",
    note: "ACCEPTC7 ho tro",
  },
  {
    row: 3,
    staff: "Hà bé",
    type: "Tinh thần hoạt động nhóm",
    month: "11/2026",
    declarations: "",
    quantity: "",
    grade: "5",
    extraQuantity: "",
    note: "ACCEPTC7 cham",
  },
  {
    row: 4,
    staff: "Nguyễn Văn Không Có",
    type: "Hỗ trợ (thông quan luồng xanh)",
    month: "11/2026",
    declarations: "",
    quantity: "1",
    grade: "",
    extraQuantity: "",
    note: "ACCEPTC7 loi",
  },
];

const mixedPreview = {
  valid: 2,
  invalid: 1,
  rows: [
    {
      row: 2,
      ok: true,
      message: "Hợp lệ",
      staffName: "Trần Văn Minh",
      fullLabel: "Hỗ trợ (thông quan luồng xanh)",
      totalPoints: 0.1,
      fields: {},
    },
    {
      row: 3,
      ok: true,
      message: "Tên \"Hà bé\" được nhận là Đặng Thu Hà.",
      staffName: "Đặng Thu Hà",
      fullLabel: "Tinh thần hoạt động nhóm",
      totalPoints: 5,
      fields: {},
    },
    {
      row: 4,
      ok: false,
      message: "Không tìm thấy nhân viên \"Nguyễn Văn Không Có\" ở trang Tổ đội.",
      staffName: null,
      fullLabel: "Hỗ trợ (thông quan luồng xanh)",
      totalPoints: null,
      fields: null,
    },
  ],
};

const renderPage = async (page = {}) => {
  getPage.mockImplementation(() => Promise.resolve(makePage(page)));
  render(<PointSlipsPage />);
  return screen.findByRole("button", { name: "Công cụ" });
};

const openImportDialog = async (user) => {
  await user.click(screen.getByRole("button", { name: "Công cụ" }));
  await user.click(await screen.findByRole("menuitem", { name: "Nhập phiếu từ Excel" }));
  return screen.findByRole("dialog", { name: "Nhập phiếu điểm từ Excel" });
};

const uploadRows = async (user, dialog, rows, fileName = "phieu-import.xlsx") => {
  xlsxCalls.rows = rows;
  const input = dialog.querySelector('input[type="file"]');
  expect(input).not.toBeNull();
  const file = new File(["dummy"], fileName, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  file.arrayBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(8));
  await user.upload(input, file);
};

beforeEach(() => {
  getPage.mockReset();
  previewImport.mockReset();
  commitImport.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
  xlsxStub.read.mockClear();
  xlsxStub.utils.sheet_to_json.mockClear();
  xlsxStub.utils.aoa_to_sheet.mockClear();
  xlsxStub.utils.book_new.mockClear();
  xlsxStub.utils.book_append_sheet.mockClear();
  xlsxStub.writeFile.mockClear();
  xlsxCalls.rows = [];
  xlsxCalls.appended = [];
  xlsxCalls.written = null;
  previewImport.mockResolvedValue({ valid: 0, invalid: 0, rows: [] });
  commitImport.mockResolvedValue({ created: 0, skipped: [] });
  window.history.replaceState(null, "", "/?tab=adjustments");
});

afterEach(() => cleanup());

describe("Nhập phiếu từ Excel", () => {
  it("bước một giải thích đúng copy và Tải file mẫu ghi hai sheet từ types của trang", async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openImportDialog(user);

    expect(dialog.textContent).toContain("Mỗi dòng trong file là một phiếu: nhân viên, loại phiếu, tháng, số tờ khai (nếu có), số lượng, ghi chú.");
    expect(dialog.textContent).toContain("Hệ thống kiểm tra từng dòng và cho xem trước. Chưa có gì được lưu cho tới khi bạn bấm nhập.");
    expect(within(dialog).getByRole("button", { name: "Tải file mẫu" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Chọn file Excel" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Đóng" })).toBeTruthy();

    await user.click(within(dialog).getByRole("button", { name: "Tải file mẫu" }));

    await waitFor(() => expect(xlsxStub.writeFile).toHaveBeenCalledTimes(1));
    expect(xlsxCalls.written.filename).toBe("phieu-diem-mau.xlsx");
    expect(xlsxCalls.written.sheetNames).toEqual(["Phiếu điểm", "Loại phiếu"]);
    expect(xlsxCalls.appended[0].rows).toHaveLength(3);
    expect(xlsxCalls.appended[0].rows[0]).toEqual(HEADERS);
    expect(xlsxCalls.appended[1].rows).toHaveLength(17); // tiêu đề + 16 loại phiếu của catalogue.
    expect(xlsxCalls.appended[1].rows[1][0]).toBe("Huỷ tờ khai (do lỗi nhân viên)");
  });

  it("đi đủ ba bước: đọc file, xem trước có đếm và bảng, nhập thật rồi toast có số dòng bỏ qua", async () => {
    const user = userEvent.setup();
    previewImport.mockResolvedValue(mixedPreview);
    commitImport.mockResolvedValue({ created: 2, skipped: [{ row: 4, message: mixedPreview.rows[2].message }] });
    await renderPage();
    const dialog = await openImportDialog(user);

    await uploadRows(user, dialog, mixedSheetRows);

    await waitFor(() => expect(previewImport).toHaveBeenCalledTimes(1));
    expect(previewImport).toHaveBeenCalledWith(parsedMixedRows);
    expect(
      await within(dialog).findByText(/phieu-import\.xlsx: 3 dòng, 2 hợp lệ, 1 lỗi\. Dòng lỗi sẽ bị bỏ qua/),
    ).toBeTruthy();
    expect(within(dialog).getByRole("columnheader", { name: "Dòng" })).toBeTruthy();
    expect(within(dialog).getByRole("columnheader", { name: "Kết quả kiểm tra" })).toBeTruthy();
    expect(within(dialog).getByText("Tên \"Hà bé\" được nhận là Đặng Thu Hà.")).toBeTruthy();
    expect(within(dialog).getByText("Lỗi: Không tìm thấy nhân viên \"Nguyễn Văn Không Có\" ở trang Tổ đội.")).toBeTruthy();
    expect(within(dialog).getByText("Phiếu do người duyệt nhập có hiệu lực ngay.")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Chọn file khác" })).toBeTruthy();

    const callsBeforeCommit = getPage.mock.calls.length;
    const commitButton = within(dialog).getByRole("button", { name: "Nhập 2 dòng hợp lệ" });
    expect(commitButton).toBeEnabled();
    await user.click(commitButton);

    await waitFor(() => expect(commitImport).toHaveBeenCalledTimes(1));
    expect(commitImport).toHaveBeenCalledWith(parsedMixedRows);
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã nhập 2 phiếu điểm từ Excel, bỏ qua 1 dòng lỗi.", { prefix: false }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Nhập phiếu điểm từ Excel" })).toBeNull());
    await waitFor(() => expect(getPage.mock.calls.length).toBeGreaterThan(callsBeforeCommit));
  });

  it("không còn dòng lỗi sau nhập thì toast không có phần bỏ qua", async () => {
    const user = userEvent.setup();
    previewImport.mockResolvedValue({ valid: 1, invalid: 0, rows: [mixedPreview.rows[0]] });
    commitImport.mockResolvedValue({ created: 1, skipped: [] });
    await renderPage();
    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [HEADERS, mixedSheetRows[1]]);

    const button = await within(dialog).findByRole("button", { name: "Nhập 1 dòng hợp lệ" });
    await user.click(button);

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã nhập 1 phiếu điểm từ Excel.", { prefix: false }));
  });

  it("không có dòng hợp lệ: nút nhập có số 0 và bị khóa", async () => {
    const user = userEvent.setup();
    previewImport.mockResolvedValue({
      valid: 0,
      invalid: 1,
      rows: [
        {
          row: 2,
          ok: false,
          message: "Không nhận ra loại phiếu \"loại lạ\".",
          staffName: null,
          fullLabel: null,
          totalPoints: null,
          fields: null,
        },
      ],
    });
    await renderPage();
    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [HEADERS, ["Trần Văn Minh", "loại lạ", "11/2026", "", "1", "", "", ""]]);

    expect(await within(dialog).findByText(/phieu-import\.xlsx: 1 dòng, 0 hợp lệ, 1 lỗi\./)).toBeTruthy();
    const button = within(dialog).getByRole("button", { name: "Nhập 0 dòng hợp lệ" });
    expect(button).toBeDisabled();
    await user.click(button);
    expect(commitImport).not.toHaveBeenCalled();
  });

  it("file thiếu cột bắt buộc hiện lỗi copy và chưa gọi preview", async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openImportDialog(user);
    await uploadRows(user, dialog, [
      ["Nhân viên", "Tháng"],
      ["Trần Văn Minh", "11/2026"],
    ]);

    expect(
      await within(dialog).findByText('File không có cột "Nhân viên" hoặc "Loại phiếu". Tải file mẫu để xem đúng tên cột.'),
    ).toBeTruthy();
    expect(previewImport).not.toHaveBeenCalled();
    expect(within(dialog).getByRole("button", { name: "Chọn file Excel" })).toBeTruthy();
  });
});
