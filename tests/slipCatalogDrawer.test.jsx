import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { toHaveNoViolations } from "vitest-axe/matchers";

import PointSlipsPage from "@/components/point-slips/PointSlipsPage.jsx";
import SlipCatalogDrawer from "@/components/point-slips/dialogs/SlipCatalogDrawer.jsx";
import { listSlipOptions, resolveSlipUnits } from "../packages/domain/src/slipPoints.js";
import { ADJUSTMENT_FAULT_BY_CATEGORY } from "../packages/domain/src/kpiAdjustments.js";

expect.extend({ toHaveNoViolations });

const {
  getPage,
  getCatalog,
  saveCatalog,
  getCatalogVersions,
  getCatalogVersion,
  restoreCatalogVersion,
  confirmMock,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  getPage: vi.fn(),
  getCatalog: vi.fn(),
  saveCatalog: vi.fn(),
  getCatalogVersions: vi.fn(),
  getCatalogVersion: vi.fn(),
  restoreCatalogVersion: vi.fn(),
  confirmMock: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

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
    saveSettings: vi.fn(),
    getCatalog,
    saveCatalog,
    getCatalogVersions,
    getCatalogVersion,
    restoreCatalogVersion,
  }),
}));

vi.mock("@/shared/toast", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

vi.mock("@/hooks/useAppDialog", () => ({
  useAppDialog: () => ({ confirm: confirmMock }),
}));

function makeCatalog({ version = 5, savedAt = "2026-12-14T09:30:00", savedBy = "Quản trị viên", extraGroups = [], extraTypes = [], usageOverrides = {} } = {}) {
  const groupNames = [
    ["cancel", "Huỷ tờ khai"],
    ["correction", "Sửa tờ khai"],
    ["support", "Hỗ trợ"],
    ["tax", "Hoàn thuế"],
    ["attitude", "Thái độ"],
  ];
  const groups = [
    ...groupNames.map(([key, name], order) => ({ key, name, order, system: true })),
    ...extraGroups,
  ];
  const orderByGroup = {};
  const types = listSlipOptions().map((option) => {
    const order = orderByGroup[option.group] ?? 0;
    orderByGroup[option.group] = order + 1;
    const units = resolveSlipUnits(option.optionKey, {});
    const usage = usageOverrides[option.optionKey] ?? (option.optionKey === "cancel_staff" ? 4 : 0);
    return {
      key: option.optionKey,
      category: option.category ?? option.optionKey,
      group: option.group,
      name: option.label,
      kind: option.kind,
      unit: option.kind === "grade" ? null : units.unit,
      extraUnit: option.hasExtra ? units.extraUnit : null,
      licenseCode: option.licenseCode ?? null,
      needsDeclaration: Boolean(option.needsDeclaration),
      fault: ADJUSTMENT_FAULT_BY_CATEGORY[option.optionKey] ?? ADJUSTMENT_FAULT_BY_CATEGORY[option.category] ?? null,
      noteRequired: option.optionKey === "support_misc",
      deductDeclarationPoints: option.optionKey === "cancel_staff",
      system: true,
      status: "active",
      order,
      aliases: [option.fullLabel],
      usage,
    };
  });
  return {
    version,
    savedAt,
    savedBy,
    groups,
    types: [...types, ...extraTypes],
  };
}

function makeVersions() {
  return {
    versions: [
      { version: 5, savedAt: "2026-12-14T09:30:00", savedBy: "Quản trị viên", note: "Bản mới nhất", changeCount: 1 },
      { version: 4, savedAt: "2026-12-13T15:00:00", savedBy: "Quản lý", note: "", changeCount: 2 },
      { version: 3, savedAt: "2026-12-12T10:15:00", savedBy: "Quản trị viên", note: "Chỉnh mức điểm", changeCount: 1 },
      { version: 2, savedAt: "2026-12-11T08:00:00", savedBy: "Quản trị viên", note: "", changeCount: 1 },
      { version: 1, savedAt: "2026-12-10T08:00:00", savedBy: "Hệ thống", note: "Khởi tạo từ danh mục hiện có", changeCount: 0 },
    ],
  };
}

function makePageTypes() {
  return listSlipOptions().map((option) => {
    const units = resolveSlipUnits(option.optionKey, {});
    return {
      ...option,
      name: option.label,
      status: "active",
      licenseCode: option.licenseCode ?? "",
      unit: units.unit,
      extraUnit: units.extraUnit,
      grades: units.grades ? units.grades.map((g) => ({ ...g })) : null,
    };
  });
}

function makePage(overrides = {}) {
  return {
    month: "2026-11",
    today: "2026-11-20",
    items: [],
    monthCounts: { "2026-11": 0 },
    viewer: { kind: "approver", username: "admin", staffName: "", canOverridePoints: true },
    autoApprove: { enabled: false, updatedBy: null, updatedAt: null },
    people: [],
    teams: ["Tổ 1"],
    types: makePageTypes(),
    ...overrides,
  };
}

async function openDrawerFromPage(user, catalogOverrides = {}) {
  getPage.mockResolvedValue(makePage());
  getCatalog.mockResolvedValue({
    catalog: makeCatalog(),
    canManage: true,
    canEditPoints: true,
    ...catalogOverrides,
  });
  render(<PointSlipsPage />);
  await screen.findByText("Phiếu trong tháng");
  await user.click(screen.getByRole("button", { name: "Công cụ" }));
  await user.click(await screen.findByRole("menuitem", { name: "Danh mục loại phiếu" }));
  return screen.findByRole("dialog", { name: "Danh mục loại phiếu" });
}

function renderDrawerDirect({ catalog = makeCatalog(), canManage = true, canEditPoints = true, onClose = vi.fn(), onSaved = vi.fn() } = {}) {
  getCatalog.mockResolvedValue({ catalog, canManage, canEditPoints });
  const api = {
    getCatalog,
    saveCatalog,
    getCatalogVersions,
    getCatalogVersion,
    restoreCatalogVersion,
  };
  return render(<SlipCatalogDrawer open api={api} onClose={onClose} onSaved={onSaved} />);
}

beforeEach(() => {
  getPage.mockReset();
  getCatalog.mockReset();
  saveCatalog.mockReset();
  getCatalogVersions.mockReset();
  getCatalogVersion.mockReset();
  restoreCatalogVersion.mockReset();
  confirmMock.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
  getCatalogVersions.mockResolvedValue(makeVersions());
  getCatalogVersion.mockImplementation((ver) =>
    Promise.resolve({
      version: Number(ver),
      savedAt: "2026-12-12T10:15:00",
      savedBy: "Quản trị viên",
      note: "Chỉnh mức điểm",
      changes: ["Mức: Huỷ tờ khai · Do lỗi nhân viên −1,5 → −2"],
    }),
  );
  confirmMock.mockResolvedValue(true);
  window.history.replaceState(null, "", "/?tab=adjustments");
});

afterEach(() => cleanup());

describe("SlipCatalogDrawer — U1 đến U17, U22", () => {
  it("U1: menu Danh mục loại phiếu mở khung trượt với tiêu đề và dòng phụ đúng phiên bản", async () => {
    const user = userEvent.setup();
    const drawer = await openDrawerFromPage(user);

    expect(within(drawer).getByText("Danh mục loại phiếu")).toBeTruthy();
    expect(within(drawer).getByText("Phiên bản v5 · lưu 14/12/2026 09:30 · Quản trị viên")).toBeTruthy();
  });

  it("U2 & U3: đủ 5 nhóm 16 loại; nhãn đặc tính đúng; không có chữ Theo số lần; grade hiện −10 … +10", async () => {
    renderDrawerDirect();
    const drawer = await screen.findByRole("dialog", { name: "Danh mục loại phiếu" });
    await within(drawer).findByText("Huỷ tờ khai");

    for (const groupName of ["Huỷ tờ khai", "Sửa tờ khai", "Hỗ trợ", "Hoàn thuế", "Thái độ"]) {
      expect(within(drawer).getByRole("heading", { name: groupName })).toBeTruthy();
    }
    expect(drawer.textContent).not.toContain("Theo số lần");

    const cancelRow = within(drawer).getByTestId("catalog-row-cancel_staff");
    expect(within(cancelRow).getByText("Cần tờ khai")).toBeTruthy();
    expect(within(cancelRow).getByText("Lỗi nhân viên")).toBeTruthy();
    expect(within(cancelRow).getByText("Trừ điểm tờ khai")).toBeTruthy();
    expect(within(cancelRow).getByTitle("Loại hệ thống: đổi được tên và điểm, không đổi được cách tính.")).toBeTruthy();
    expect(within(cancelRow).getByRole("spinbutton")).toHaveValue(-1.5);
    expect(within(cancelRow).getByText("mỗi lần")).toBeTruthy();
    expect(within(cancelRow).getByText("4 phiếu")).toBeTruthy();

    const teamworkRow = within(drawer).getByTestId("catalog-row-teamwork");
    expect(within(teamworkRow).getByText("−10 … +10")).toBeTruthy();
    expect(within(teamworkRow).getByText("theo mức")).toBeTruthy();
    expect(within(teamworkRow).queryByRole("spinbutton")).toBeNull();
  });

  it("U4, U5, U6: sửa tên tại chỗ, Enter vào nháp + vạch trái, Esc huỷ, trùng tên báo lỗi tại chỗ", async () => {
    const user = userEvent.setup();
    renderDrawerDirect();
    const drawer = await screen.findByRole("dialog", { name: "Danh mục loại phiếu" });
    await within(drawer).findByText("Hỗ trợ khác");

    // U5: Esc huỷ đổi tên
    await user.click(within(drawer).getByRole("button", { name: "Hỗ trợ khác" }));
    const escInput = within(drawer).getByRole("textbox", { name: "Tên loại phiếu" });
    await user.clear(escInput);
    await user.type(escInput, "Tạm đổi{Escape}");
    expect(within(drawer).getByRole("button", { name: "Hỗ trợ khác" })).toBeTruthy();
    expect(within(drawer).queryByText(/thay đổi chưa lưu/)).toBeNull();

    // U6: trùng tên trong cùng nhóm -> lỗi tại chỗ, không vào nháp
    const cancelGroup = within(drawer).getByTestId("catalog-group-cancel");
    await user.click(within(cancelGroup).getByRole("button", { name: "Do lỗi nhân viên" }));
    const dupInput = within(cancelGroup).getByRole("textbox", { name: "Tên loại phiếu" });
    await user.clear(dupInput);
    await user.type(dupInput, "  do lỗi khách hàng  {Enter}");
    expect(within(drawer).getByText("Tên loại phiếu đã có trong nhóm này.")).toBeTruthy();
    expect(within(drawer).queryByText(/thay đổi chưa lưu/)).toBeNull();
    await user.keyboard("{Escape}");

    // U4: sửa thành công với Enter -> 1 thay đổi chưa lưu + vạch trái accent
    await user.click(within(drawer).getByRole("button", { name: "Hỗ trợ khác" }));
    const okInput = within(drawer).getByRole("textbox", { name: "Tên loại phiếu" });
    await user.clear(okInput);
    await user.type(okInput, "Hỗ trợ việc khác{Enter}");
    expect(within(drawer).getByText("1 thay đổi chưa lưu")).toBeTruthy();
    const miscRow = within(drawer).getByTestId("catalog-row-support_misc");
    expect(miscRow.className).toContain("border-l-ds-accent");
  });

  it("U7 & U8: thêm loại tự tạo với xem trước, mở hộp Lưu danh mục liệt kê câu §1.2, gọi PUT /catalog và toast", async () => {
    const user = userEvent.setup();
    saveCatalog.mockImplementation((body) =>
      Promise.resolve({
        catalog: { ...makeCatalog({ version: 6 }), groups: body.groups, types: body.types },
        version: { version: 6, savedAt: "2026-12-15T10:00:00", savedBy: "Quản trị viên", note: body.note, changes: [] },
      }),
    );
    const onSaved = vi.fn();
    renderDrawerDirect({ onSaved });
    const drawer = await screen.findByRole("dialog", { name: "Danh mục loại phiếu" });
    await within(drawer).findByText("Hỗ trợ khác");

    // Đổi tên Hỗ trợ khác -> Hỗ trợ việc khác
    await user.click(within(drawer).getByRole("button", { name: "Hỗ trợ khác" }));
    const renameInput = within(drawer).getByRole("textbox", { name: "Tên loại phiếu" });
    await user.clear(renameInput);
    await user.type(renameInput, "Hỗ trợ việc khác{Enter}");

    // U7: bấm Thêm loại phiếu ở nhóm Hỗ trợ
    const supportGroup = within(drawer).getByTestId("catalog-group-support");
    await user.click(within(supportGroup).getByRole("button", { name: "Thêm loại phiếu" }));
    const addDialog = await screen.findByRole("dialog", { name: "Thêm loại phiếu" });
    await user.type(within(addDialog).getByLabelText("Tên loại phiếu"), "Đào tạo nhân viên mới");
    fireEvent.change(within(addDialog).getByLabelText("Điểm mỗi lần"), { target: { value: "1" } });
    expect(within(addDialog).getByText("Ví dụ: 2 lần ⇒ +2 điểm")).toBeTruthy();

    // U22 (phần hộp Thêm loại): axe 0 vi phạm
    const addAxe = await axe(addDialog);
    expect(addAxe).toHaveNoViolations();

    await user.click(within(addDialog).getByRole("button", { name: "Thêm vào nháp" }));
    expect(within(supportGroup).getByText("Đào tạo nhân viên mới")).toBeTruthy();
    expect(within(drawer).getByText("2 thay đổi chưa lưu")).toBeTruthy();

    // U8: bấm Lưu -> hộp Lưu danh mục?
    await user.click(within(drawer).getByRole("button", { name: "Lưu" }));
    const saveDialog = await screen.findByRole("dialog", { name: "Lưu danh mục?" });
    expect(within(saveDialog).getByText("Đổi tên: Hỗ trợ · Hỗ trợ khác → Hỗ trợ việc khác")).toBeTruthy();
    expect(within(saveDialog).getByText("Thêm: Hỗ trợ · Đào tạo nhân viên mới (+1 mỗi lần)")).toBeTruthy();

    await user.type(within(saveDialog).getByLabelText("Ghi chú phiên bản (không bắt buộc)"), "Bổ sung đào tạo");
    await user.click(within(saveDialog).getByRole("button", { name: "Lưu phiên bản" }));

    await waitFor(() => expect(saveCatalog).toHaveBeenCalledTimes(1));
    expect(saveCatalog).toHaveBeenCalledWith(
      expect.objectContaining({
        baseVersion: 5,
        note: "Bổ sung đào tạo",
      }),
    );
    expect(toastSuccess).toHaveBeenCalledWith("Đã lưu phiên bản v6.", { prefix: false });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("U9: máy chủ trả 409 hiện thông báo xung đột và nút Tải lại danh mục", async () => {
    const user = userEvent.setup();
    saveCatalog.mockRejectedValue(
      Object.assign(new Error("Danh mục vừa được người khác lưu. Hãy tải lại để xem bản mới nhất."), {
        status: 409,
        code: "catalog_conflict",
      }),
    );
    renderDrawerDirect();
    const drawer = await screen.findByRole("dialog", { name: "Danh mục loại phiếu" });
    await within(drawer).findByText("Hỗ trợ khác");

    await user.click(within(drawer).getByRole("button", { name: "Hỗ trợ khác" }));
    const input = within(drawer).getByRole("textbox", { name: "Tên loại phiếu" });
    await user.clear(input);
    await user.type(input, "Hỗ trợ mới{Enter}");

    await user.click(within(drawer).getByRole("button", { name: "Lưu" }));
    const saveDialog = await screen.findByRole("dialog", { name: "Lưu danh mục?" });
    await user.click(within(saveDialog).getByRole("button", { name: "Lưu phiên bản" }));

    expect(
      await within(saveDialog).findByText("Danh mục vừa được người khác lưu. Hãy tải lại để xem bản mới nhất."),
    ).toBeTruthy();
    const reloadBtn = within(saveDialog).getByRole("button", { name: "Tải lại danh mục" });
    expect(reloadBtn).toBeTruthy();

    getCatalog.mockResolvedValue({
      catalog: makeCatalog({ version: 6 }),
      canManage: true,
      canEditPoints: true,
    });
    await user.click(reloadBtn);
    await waitFor(() => expect(within(drawer).getByText(/Phiên bản v6/)).toBeTruthy());
    expect(within(drawer).queryByText(/thay đổi chưa lưu/)).toBeNull();
  });

  it("U10 & U11: menu loại hệ thống không có Xoá, loại tự tạo 0 phiếu có Xoá; nhóm tự tạo trống có Xoá nhóm", async () => {
    const user = userEvent.setup();
    const catalog = makeCatalog({
      extraGroups: [{ key: "group-empty", name: "Nhóm trống", order: 5, system: false }],
      extraTypes: [
        {
          key: "custom-unused",
          category: "custom-unused",
          group: "support",
          name: "Loại tự tạo trống",
          kind: "quantity",
          unit: 1,
          extraUnit: null,
          licenseCode: null,
          needsDeclaration: false,
          fault: null,
          noteRequired: false,
          deductDeclarationPoints: false,
          system: false,
          status: "active",
          order: 6,
          aliases: [],
          usage: 0,
        },
      ],
    });
    renderDrawerDirect({ catalog });
    const drawer = await screen.findByRole("dialog", { name: "Danh mục loại phiếu" });
    await within(drawer).findByText("Loại tự tạo trống");

    // U11: nhóm trống tự tạo có nút Xoá nhóm; nhóm hệ thống/có loại không có
    const emptyGroup = within(drawer).getByTestId("catalog-group-group-empty");
    expect(within(emptyGroup).getByRole("button", { name: "Xoá nhóm" })).toBeTruthy();
    const supportGroup = within(drawer).getByTestId("catalog-group-support");
    expect(within(supportGroup).queryByRole("button", { name: "Xoá nhóm" })).toBeNull();

    // U10: menu loại hệ thống
    await user.click(within(drawer).getByRole("button", { name: "Thao tác: Hỗ trợ khác" }));
    expect(await screen.findByRole("menuitem", { name: "Sửa chi tiết" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Đưa lên" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Đưa xuống" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Ngừng dùng" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Xoá" })).toBeNull();
    await user.keyboard("{Escape}");

    // U10: menu loại tự tạo 0 phiếu có Xoá
    await user.click(within(drawer).getByRole("button", { name: "Thao tác: Loại tự tạo trống" }));
    expect(await screen.findByRole("menuitem", { name: "Xoá" })).toBeTruthy();
  });

  it("U12: vai trò chỉ canEditPoints sửa được điểm, không có thêm/đổi tên/menu, hiện giải thích thứ hai", async () => {
    renderDrawerDirect({ canManage: false, canEditPoints: true });
    const drawer = await screen.findByRole("dialog", { name: "Danh mục loại phiếu" });
    await within(drawer).findByText("Hỗ trợ khác");

    expect(
      within(drawer).getByText(
        "Bạn sửa được mức điểm. Đổi tên, thêm hoặc xoá loại phiếu cần quyền Quản lý danh mục phiếu điểm.",
      ),
    ).toBeTruthy();
    expect(within(drawer).queryByRole("button", { name: "Thêm nhóm" })).toBeNull();
    expect(within(drawer).queryByRole("button", { name: "Thêm loại phiếu" })).toBeNull();
    expect(within(drawer).queryByRole("button", { name: /Thao tác:/ })).toBeNull();
    expect(within(drawer).getAllByRole("spinbutton").length).toBeGreaterThan(0);
    expect(within(drawer).getByRole("button", { name: "Lưu" })).toBeTruthy();
  });

  it("U13: vai trò chỉ xem không có ô nhập, không có thanh lưu, hiện giải thích thứ nhất", async () => {
    renderDrawerDirect({ canManage: false, canEditPoints: false });
    const drawer = await screen.findByRole("dialog", { name: "Danh mục loại phiếu" });
    await within(drawer).findByText("Hỗ trợ khác");

    expect(
      within(drawer).getByText(
        "Bạn đang xem. Chỉ người có quyền Quản lý danh mục phiếu điểm được đổi tên, thêm hoặc xoá loại phiếu.",
      ),
    ).toBeTruthy();
    expect(within(drawer).queryByRole("spinbutton")).toBeNull();
    expect(within(drawer).queryByRole("button", { name: "Lưu" })).toBeNull();
    expect(within(drawer).queryByRole("button", { name: "Hoàn tác" })).toBeNull();
  });

  it("U14, U15, U22: tab Lịch sử phiên bản xem chi tiết, khôi phục phiên bản, khoá khi có nháp, axe 0 vi phạm", async () => {
    const user = userEvent.setup();
    restoreCatalogVersion.mockResolvedValue({
      catalog: makeCatalog({ version: 6 }),
      version: { version: 6, savedAt: "2026-12-15T11:00:00", savedBy: "Quản trị viên", note: "", changes: [] },
    });
    renderDrawerDirect();
    const drawer = await screen.findByRole("dialog", { name: "Danh mục loại phiếu" });
    await within(drawer).findByText("Hỗ trợ khác");

    // U22: axe tab Danh mục
    expect(await axe(drawer)).toHaveNoViolations();

    // Chuyển tab Lịch sử phiên bản
    await user.click(within(drawer).getByRole("tab", { name: "Lịch sử phiên bản" }));
    await within(drawer).findByText("Phiên bản v5");
    expect(within(drawer).getByText("Hiện hành")).toBeTruthy();

    // U22: axe tab Lịch sử
    expect(await axe(drawer)).toHaveNoViolations();

    // U14: bấm v3 mở accordion danh sách thay đổi
    await user.click(within(drawer).getByRole("button", { name: /Phiên bản v3/ }));
    expect(await within(drawer).findByText("Mức: Huỷ tờ khai · Do lỗi nhân viên −1,5 → −2")).toBeTruthy();

    // Bấm Khôi phục phiên bản này -> hộp xác nhận
    await user.click(within(drawer).getByRole("button", { name: "Khôi phục phiên bản này" }));
    const confirmDialog = await screen.findByRole("dialog", { name: "Khôi phục phiên bản v3?" });
    expect(
      within(confirmDialog).getByText(
        "Danh mục sẽ trở về như phiên bản v3 và lưu thành phiên bản mới. Loại phiếu đã có phiếu sẽ không bị xoá mà chuyển sang ngừng dùng.",
      ),
    ).toBeTruthy();
    await user.click(within(confirmDialog).getByRole("button", { name: "Khôi phục" }));

    await waitFor(() => expect(restoreCatalogVersion).toHaveBeenCalledWith(3, { baseVersion: 5, note: "" }));
    expect(toastSuccess).toHaveBeenCalledWith("Đã khôi phục, tạo phiên bản v6.", { prefix: false });

    // U15: đang có nháp -> nút khôi phục vô hiệu + mô tả
    await user.click(within(drawer).getByRole("tab", { name: "Danh mục" }));
    await user.click(within(drawer).getByRole("button", { name: "Hỗ trợ khác" }));
    const input = within(drawer).getByRole("textbox", { name: "Tên loại phiếu" });
    await user.clear(input);
    await user.type(input, "Hỗ trợ mới{Enter}");

    await user.click(within(drawer).getByRole("tab", { name: "Lịch sử phiên bản" }));
    await user.click(within(drawer).getByRole("button", { name: /Phiên bản v3/ }));
    expect(within(drawer).getByRole("button", { name: "Khôi phục phiên bản này" })).toBeDisabled();
    expect(within(drawer).getByText("Lưu hoặc hoàn tác thay đổi trước.")).toBeTruthy();
  });

  it("U16: đóng khung khi có nháp hỏi 'Bỏ các thay đổi chưa lưu?'", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderDrawerDirect({ onClose });
    const drawer = await screen.findByRole("dialog", { name: "Danh mục loại phiếu" });
    await within(drawer).findByText("Hỗ trợ khác");

    await user.click(within(drawer).getByRole("button", { name: "Hỗ trợ khác" }));
    const input = within(drawer).getByRole("textbox", { name: "Tên loại phiếu" });
    await user.clear(input);
    await user.type(input, "Hỗ trợ mới{Enter}");

    confirmMock.mockResolvedValueOnce(false);
    await user.click(within(drawer).getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1));
    expect(confirmMock.mock.calls[0][1]).toEqual(expect.objectContaining({ title: "Bỏ các thay đổi chưa lưu?" }));
    expect(onClose).not.toHaveBeenCalled();

    confirmMock.mockResolvedValueOnce(true);
    await user.click(within(drawer).getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("U17: tìm 'giay phep' chỉ còn 3 loại giấy phép; tìm 'zzz' hiện 'Không có loại phiếu nào khớp.'", async () => {
    const user = userEvent.setup();
    renderDrawerDirect();
    const drawer = await screen.findByRole("dialog", { name: "Danh mục loại phiếu" });
    await within(drawer).findByText("Hỗ trợ khác");

    const search = within(drawer).getByPlaceholderText("Tìm loại phiếu…");
    await user.type(search, "giay phep");
    expect(within(drawer).getByText("Xin giấy phép ZB02")).toBeTruthy();
    expect(within(drawer).getByText("Xin giấy phép ZB03")).toBeTruthy();
    expect(within(drawer).getByText("Xin giấy phép khác")).toBeTruthy();
    expect(within(drawer).queryByText("Hỗ trợ khác")).toBeNull();
    expect(within(drawer).queryByText("Do lỗi nhân viên")).toBeNull();

    await user.clear(search);
    await user.type(search, "zzz");
    expect(within(drawer).getByText("Không có loại phiếu nào khớp.")).toBeTruthy();
  });
});
