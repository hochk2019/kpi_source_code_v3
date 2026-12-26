import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import PointSlipsPage from "@/components/point-slips/PointSlipsPage.jsx";
import { listSlipOptions, resolveSlipUnits } from "../packages/domain/src/slipPoints.js";

const { getPage, lookupDeclarations, createSlip, updateSlip, confirmMock, toastSuccess } = vi.hoisted(() => ({
  getPage: vi.fn(),
  lookupDeclarations: vi.fn(),
  createSlip: vi.fn(),
  updateSlip: vi.fn(),
  confirmMock: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("../src/components/point-slips/pointSlipsApi.js", () => ({
  createPointSlipsApi: () => ({
    getPage,
    getInbox: vi.fn(),
    lookupDeclarations,
    create: createSlip,
    update: updateSlip,
    changeStatus: vi.fn(),
    remove: vi.fn(),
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

const HA = "Đặng Thu Hà";

const ROSTER = {
  version: 1,
  teams: [
    { id: "t1", name: "Team 1", members: [{ id: "m-ha", name: HA, aliases: ["Hà bé"] }] },
    { id: "t2", name: "Team 2", members: [{ id: "m-trang", name: "Phạm Thu Trang" }] },
  ],
  memberships: [
    { memberId: "m-ha", teamId: "t2", from: null, to: "2026-10-31" },
    { memberId: "m-ha", teamId: "t1", from: "2026-11-01", to: null },
    { memberId: "m-trang", teamId: "t2", from: null, to: null },
  ],
};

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
  id: "slip-ha-oct",
  month: "2026-10",
  optionKey: "support_fixed",
  category: "support_fixed",
  fullLabel: "Hỗ trợ (thông quan luồng xanh)",
  kind: "quantity",
  staffName: HA,
  teamName: "Team 2",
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
  createdAt: "2026-10-10T08:00:00.000Z",
  updatedAt: "2026-10-10T08:00:00.000Z",
  version: 1,
  history: [],
  can: { decide: false, edit: true, delete: true },
  ...over,
});

const makePage = (month, overrides = {}) => ({
  month,
  today: "2026-11-20",
  items: [],
  monthCounts: { "2026-10": 0, "2026-11": 0 },
  viewer: { kind: "approver", username: "admin", staffName: "", canOverridePoints: true },
  autoApprove: { enabled: false, updatedBy: null, updatedAt: null },
  people: [
    { name: HA, team: month === "2026-10" ? "Team 2" : "Team 1", active: true },
    { name: "Phạm Thu Trang", team: "Team 2", active: true },
  ],
  teams: ["Team 1", "Team 2"],
  types: makeTypes(),
  roster: ROSTER,
  ...overrides,
});

const teamLine = (team) => `Tổ: ${team}, lấy tự động từ trang Tổ đội theo tháng tính điểm.`;

beforeEach(() => {
  getPage.mockReset();
  lookupDeclarations.mockReset();
  createSlip.mockReset();
  updateSlip.mockReset();
  confirmMock.mockReset();
  toastSuccess.mockReset();
  lookupDeclarations.mockImplementation(() => Promise.resolve({ items: [] }));
  createSlip.mockImplementation(() => Promise.resolve({}));
  updateSlip.mockImplementation(() => Promise.resolve({}));
  confirmMock.mockImplementation(() => Promise.resolve(true));
  window.history.replaceState(null, "", "/?tab=adjustments&month=2026-11&new=1");
});

afterEach(() => cleanup());

describe("K06 tổ theo tháng đang nhập trong phiếu", () => {
  it("đổi tháng trong form thì tổ của Hà chuyển Team 1 và Team 2 đúng tháng", async () => {
    const user = userEvent.setup();
    getPage.mockImplementation((month) => Promise.resolve(makePage(month || "2026-11")));
    render(<PointSlipsPage />);
    const panel = await screen.findByRole("dialog", { name: "Thêm phiếu điểm" });
    await user.click(within(panel).getByRole("button", { name: "Hỗ trợ" }));
    await user.click(within(panel).getByRole("radio", { name: /Thông quan luồng xanh/ }));
    await user.selectOptions(within(panel).getByLabelText("Nhân viên"), HA);

    expect(within(panel).getByText(teamLine("Team 1"))).toBeTruthy();

    fireEvent.change(within(panel).getByLabelText("Tháng tính điểm"), { target: { value: "2026-10" } });
    expect(within(panel).getByText(teamLine("Team 2"))).toBeTruthy();

    fireEvent.change(within(panel).getByLabelText("Tháng tính điểm"), { target: { value: "2026-11" } });
    expect(within(panel).getByText(teamLine("Team 1"))).toBeTruthy();
  });

  it("lưu phiếu tháng 10 rồi mở lại vẫn thấy Team 2", async () => {
    const user = userEvent.setup();
    const saved = slip();
    getPage.mockImplementation((month) => {
      if (month === "2026-10") {
        return Promise.resolve(makePage("2026-10", { items: [saved], monthCounts: { "2026-10": 1, "2026-11": 0 } }));
      }
      return Promise.resolve(makePage("2026-11"));
    });
    render(<PointSlipsPage />);
    const panel = await screen.findByRole("dialog", { name: "Thêm phiếu điểm" });
    await user.click(within(panel).getByRole("button", { name: "Hỗ trợ" }));
    await user.click(within(panel).getByRole("radio", { name: /Thông quan luồng xanh/ }));
    await user.selectOptions(within(panel).getByLabelText("Nhân viên"), HA);
    fireEvent.change(within(panel).getByLabelText("Tháng tính điểm"), { target: { value: "2026-10" } });
    expect(within(panel).getByText(teamLine("Team 2"))).toBeTruthy();

    await user.click(within(panel).getByRole("button", { name: "Lưu phiếu" }));
    await waitFor(() => expect(createSlip).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(window.location.search).toContain("month=2026-10"));
    await screen.findByRole("button", { name: HA });

    await user.click(screen.getByRole("button", { name: HA }));
    const detail = await screen.findByRole("dialog", { name: "Phiếu điểm" });
    await user.click(within(detail).getByRole("button", { name: "Sửa phiếu" }));
    const form = await screen.findByRole("dialog", { name: "Sửa phiếu điểm" });
    expect(within(form).getByLabelText("Tháng tính điểm")).toHaveValue("2026-10");
    expect(within(form).getByText(teamLine("Team 2"))).toBeTruthy();
  });
});
