import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import PointSlipsPage from "@/components/point-slips/PointSlipsPage.jsx";
import { listSlipOptions, resolveSlipUnits } from "../packages/domain/src/slipPoints.js";

// Mock đúng ranh giới mạng: client điểm cộng trừ + toast. Luồng mở hộp thoại,
// chọn ô, bấm lưu chạy qua component thật để kiểm hành vi người dùng của C6.
const { getPage, saveGrades, toastSuccess, toastError } = vi.hoisted(() => ({
  getPage: vi.fn(),
  saveGrades: vi.fn(),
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
    saveGrades,
    previewImport: vi.fn(),
    commitImport: vi.fn(),
    saveSettings: vi.fn(),
  }),
}));

vi.mock("@/shared/toast", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

const MINH = "Trần Văn Minh";
const LAN = "Phạm Thị Lan";
const HA = "Đặng Thu Hà";
const HUYEN = "Trần Thị Huyền";
const TRANG = "Phạm Thu Trang";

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
  optionKey: "teamwork",
  category: "teamwork",
  fullLabel: "Tinh thần hoạt động nhóm",
  kind: "grade",
  staffName: MINH,
  teamName: "Tổ 1",
  quantity: 1,
  grade: 5,
  unitPoints: 5,
  extraQuantity: null,
  extraUnitPoints: null,
  totalPoints: 5,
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
    slip({ id: "g1", staffName: MINH, teamName: "Tổ 1", category: "teamwork", optionKey: "teamwork", fullLabel: "Tinh thần hoạt động nhóm", grade: 5, unitPoints: 5, totalPoints: 5 }),
    slip({ id: "g2", staffName: LAN, teamName: "Tổ 1", category: "coworker_attitude", optionKey: "coworker_attitude", fullLabel: "Thái độ với đồng nghiệp", grade: -5, unitPoints: -5, totalPoints: -5 }),
    slip({ id: "g3", staffName: TRANG, teamName: "Tổ 1", category: "customer_attitude", optionKey: "customer_attitude", fullLabel: "Thái độ với khách hàng", grade: 10, unitPoints: 10, totalPoints: 10 }),
  ],
  monthCounts: { "2026-11": 3 },
  viewer: { kind: "approver", username: "admin", staffName: "", canOverridePoints: true },
  autoApprove: { enabled: false, updatedBy: null, updatedAt: null },
  people: [
    { name: MINH, team: "Tổ 1", active: true },
    { name: LAN, team: "Tổ 1", active: true },
    { name: HA, team: "Tổ 2", active: true },
    { name: HUYEN, team: "Tổ 2", active: true },
    { name: TRANG, team: "Tổ 1", active: false },
  ],
  teams: ["Tổ 1", "Tổ 2"],
  types: makeTypes(),
  ...overrides,
});

const renderPage = async ({ page = {}, search = "/?tab=adjustments" } = {}) => {
  window.history.replaceState(null, "", search);
  getPage.mockImplementation(() => Promise.resolve(makePage(page)));
  render(<PointSlipsPage />);
  return screen.findByRole("button", { name: "Chấm điểm cả tổ" });
};

const openGradeDialog = async (user) => {
  await user.click(screen.getByRole("button", { name: "Chấm điểm cả tổ" }));
  return screen.findByRole("dialog", { name: "Chấm điểm thái độ cho cả tổ" });
};

const cellSelect = (dialog, criterion, staffName) => within(dialog).getByLabelText(`${criterion} của ${staffName}`);

beforeEach(() => {
  getPage.mockReset();
  saveGrades.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
  saveGrades.mockImplementation(() => Promise.resolve({ created: 0, updated: 0, deleted: 0, unchanged: 0 }));
  window.history.replaceState(null, "", "/?tab=adjustments");
});

afterEach(() => cleanup());

describe("Chấm điểm cả tổ", () => {
  it("mặc định theo tổ đang lọc trên toolbar và chỉ hiện người active của tổ đó", async () => {
    const user = userEvent.setup();
    await renderPage({ search: "/?tab=adjustments&team=" + encodeURIComponent("Tổ 2") });
    const dialog = await openGradeDialog(user);

    expect(within(dialog).getByLabelText("Tổ")).toHaveValue("Tổ 2");
    expect(within(dialog).getByText("Tháng 11/2026, 2 nhân viên đang thuộc tổ trong tháng")).toBeTruthy();
    expect(within(dialog).getByText(HA)).toBeTruthy();
    expect(within(dialog).getByText(HUYEN)).toBeTruthy();
    expect(within(dialog).queryByText(MINH)).toBeNull();
    expect(within(dialog).queryByText(TRANG)).toBeNull();
  });

  it("tổ mặc định đầu tiên gồm người active và người có phiếu chấm của tổ; mức đã lưu được chọn sẵn", async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openGradeDialog(user);

    expect(within(dialog).getByLabelText("Tổ")).toHaveValue("Tổ 1");
    expect(within(dialog).getByText("Tháng 11/2026, 3 nhân viên đang thuộc tổ trong tháng")).toBeTruthy();
    expect(within(dialog).getByText(MINH)).toBeTruthy();
    expect(within(dialog).getByText(LAN)).toBeTruthy();
    expect(within(dialog).getByText(TRANG)).toBeTruthy();
    expect(within(dialog).queryByText(HA)).toBeNull();

    expect(within(dialog).getByRole("columnheader", { name: "Tinh thần hoạt động nhóm" })).toBeTruthy();
    expect(within(dialog).getByRole("columnheader", { name: "Thái độ với đồng nghiệp" })).toBeTruthy();
    expect(within(dialog).getByRole("columnheader", { name: "Thái độ với khách hàng" })).toBeTruthy();
    expect(cellSelect(dialog, "Tinh thần hoạt động nhóm", MINH)).toHaveValue("5");
    expect(cellSelect(dialog, "Thái độ với đồng nghiệp", LAN)).toHaveValue("-5");
    expect(cellSelect(dialog, "Thái độ với khách hàng", TRANG)).toHaveValue("10");
    expect(cellSelect(dialog, "Tinh thần hoạt động nhóm", LAN)).toHaveValue("");
    expect(cellSelect(dialog, "Tinh thần hoạt động nhóm", MINH).querySelector('option[value="5"]').textContent).toBe("Tốt (+5,0)");
  });

  it("tổng dòng, nút đếm thay đổi và dòng tổng kết đi theo từng thay đổi", async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openGradeDialog(user);

    expect(within(dialog).getByRole("button", { name: "Chưa có thay đổi" })).toBeDisabled();
    expect(within(dialog).getByText("0 phiếu mới, 0 phiếu sửa, 0 phiếu xoá")).toBeTruthy();

    await user.selectOptions(cellSelect(dialog, "Tinh thần hoạt động nhóm", MINH), "10");
    await user.selectOptions(cellSelect(dialog, "Thái độ với đồng nghiệp", MINH), "5");
    await user.selectOptions(cellSelect(dialog, "Thái độ với khách hàng", TRANG), "");

    // Design 5.8: ô khác trạng thái đã lưu nhận viền accent, không phải nền cảnh báo.
    expect(cellSelect(dialog, "Tinh thần hoạt động nhóm", MINH).className).toContain("border-ds-accent");
    expect(cellSelect(dialog, "Tinh thần hoạt động nhóm", MINH).className).not.toContain("bg-ds-warning-soft");
    expect(within(dialog).getByText("1 phiếu mới, 1 phiếu sửa, 1 phiếu xoá")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Lưu 3 thay đổi" })).toBeEnabled();
    const minhRow = within(dialog).getByText(MINH).closest("tr");
    expect(within(minhRow).getByText("+15,0")).toBeTruthy();

    await user.selectOptions(cellSelect(dialog, "Thái độ với đồng nghiệp", MINH), "");
    expect(within(dialog).getByText("0 phiếu mới, 1 phiếu sửa, 1 phiếu xoá")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Lưu 2 thay đổi" })).toBeEnabled();
  });

  it("Đặt mọi ô chưa chấm thành Tốt chỉ thay các ô đang trống", async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openGradeDialog(user);

    await user.click(within(dialog).getByRole("button", { name: "Đặt mọi ô chưa chấm thành Tốt" }));

    expect(cellSelect(dialog, "Tinh thần hoạt động nhóm", MINH)).toHaveValue("5");
    expect(cellSelect(dialog, "Thái độ với đồng nghiệp", MINH)).toHaveValue("5");
    expect(cellSelect(dialog, "Thái độ với khách hàng", MINH)).toHaveValue("5");
    expect(cellSelect(dialog, "Thái độ với đồng nghiệp", LAN)).toHaveValue("-5");
    expect(cellSelect(dialog, "Thái độ với khách hàng", TRANG)).toHaveValue("10");
    expect(within(dialog).getByText("6 phiếu mới, 0 phiếu sửa, 0 phiếu xoá")).toBeTruthy();

    await user.selectOptions(cellSelect(dialog, "Tinh thần hoạt động nhóm", LAN), "10");
    await user.click(within(dialog).getByRole("button", { name: "Đặt mọi ô chưa chấm thành Tốt" }));
    expect(cellSelect(dialog, "Tinh thần hoạt động nhóm", LAN)).toHaveValue("10");
  });

  it("lưu chỉ gửi các ô đã đổi; xoá ô đã chấm gửi grade null", async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openGradeDialog(user);

    await user.selectOptions(cellSelect(dialog, "Tinh thần hoạt động nhóm", MINH), "10");
    await user.selectOptions(cellSelect(dialog, "Thái độ với đồng nghiệp", MINH), "5");
    await user.selectOptions(cellSelect(dialog, "Thái độ với khách hàng", MINH), "");
    await user.selectOptions(cellSelect(dialog, "Thái độ với khách hàng", TRANG), "");
    await user.click(within(dialog).getByRole("button", { name: "Lưu 3 thay đổi" }));

    await waitFor(() => expect(saveGrades).toHaveBeenCalledTimes(1));
    expect(saveGrades).toHaveBeenCalledWith({
      month: "2026-11",
      entries: [
        { staffName: MINH, category: "teamwork", grade: 10, expectedVersion: 1 },
        { staffName: MINH, category: "coworker_attitude", grade: 5, expectedVersion: 0 },
        { staffName: TRANG, category: "customer_attitude", grade: null, expectedVersion: 1 },
      ],
    });
  });

  it("K03: xung đột phiên bản thì giữ bản nhập, chỉ hiện ô lệch để so sánh", async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openGradeDialog(user);

    await user.selectOptions(cellSelect(dialog, "Tinh thần hoạt động nhóm", MINH), "0");
    const conflict = new Error("Phiếu điểm đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.");
    conflict.code = "version_conflict";
    conflict.details = {
      conflicts: [
        {
          staffName: MINH,
          category: "teamwork",
          expectedVersion: 1,
          currentVersion: 2,
          currentGrade: 10,
          yourGrade: 0,
        },
      ],
    };
    saveGrades.mockRejectedValueOnce(conflict);

    await user.click(within(dialog).getByRole("button", { name: "Lưu 1 thay đổi" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent(/đối chiếu|so sánh/i);
    expect(cellSelect(dialog, "Tinh thần hoạt động nhóm", MINH)).toHaveValue("0");
    expect(within(dialog).getByText(/Bạn đang lưu/)).toBeTruthy();
    expect(within(dialog).getByText(/Máy chủ đang lưu/)).toBeTruthy();
    expect(within(dialog).getByText(/Máy chủ đang lưu: \+10/)).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Chấm điểm thái độ cho cả tổ" })).toBeTruthy();
  });

  it("sau khi lưu thành công: toast đúng copy, đóng hộp thoại và đặt lọc group attitude + team", async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openGradeDialog(user);

    await user.selectOptions(cellSelect(dialog, "Thái độ với đồng nghiệp", MINH), "5");
    await user.click(within(dialog).getByRole("button", { name: "Lưu 1 thay đổi" }));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã lưu 1 thay đổi cho Tổ 1.", { prefix: false }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Chấm điểm thái độ cho cả tổ" })).toBeNull());
    const params = new URLSearchParams(window.location.search);
    expect(params.get("group")).toBe("attitude");
    expect(params.get("team")).toBe("Tổ 1");
  });

  it("chỉ hiện các loại grade active (bỏ loại grade archived)", async () => {
    const user = userEvent.setup();
    const types = makeTypes().map((t) =>
      t.optionKey === "customer_attitude" ? { ...t, status: "archived" } : { ...t, status: "active" },
    );
    await renderPage({ page: { types } });
    const dialog = await openGradeDialog(user);

    expect(within(dialog).getByRole("columnheader", { name: "Tinh thần hoạt động nhóm" })).toBeTruthy();
    expect(within(dialog).getByRole("columnheader", { name: "Thái độ với đồng nghiệp" })).toBeTruthy();
    expect(within(dialog).queryByRole("columnheader", { name: "Thái độ với khách hàng" })).toBeNull();
  });
});
