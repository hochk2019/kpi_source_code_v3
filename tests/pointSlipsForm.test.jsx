import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { toHaveNoViolations } from "vitest-axe/matchers";

import PointSlipsPage from "@/components/point-slips/PointSlipsPage.jsx";
import { listSlipOptions, resolveSlipUnits } from "../packages/domain/src/slipPoints.js";

expect.extend({ toHaveNoViolations });

// Mock đúng ranh giới mạng: client điểm cộng trừ. Form gọi lookup qua client này;
// create/update được kiểm tra ở mức intent, không chạm mạng thật.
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
  items: [slip({ id: "s1", totalPoints: 2 })],
  monthCounts: { "2026-11": 1 },
  viewer: { kind: "approver", username: "admin", staffName: "", canOverridePoints: true },
  autoApprove: { enabled: false, updatedBy: null, updatedAt: null },
  people: [
    { name: "Trần Văn Minh", team: "Tổ 1", active: true },
    { name: "Phạm Thị Lan", team: "Tổ 1", active: true },
    { name: "Đặng Thu Hà", team: "Tổ 2", active: true },
    { name: "Người Cũ", team: "", active: false },
  ],
  teams: ["Tổ 1", "Tổ 2"],
  types: makeTypes(),
  ...overrides,
});

const DECLARATION_HIT = {
  soTk: "106712345670",
  date: "2026-10-14",
  month: "2026-10",
  company: "Công ty TNHH ABC",
  mst: "0301234567",
  staffRaw: "Minh khai",
  staffName: "Trần Văn Minh",
  deleted: false,
  slips: [],
};

const renderForm = async ({ search = "/?tab=adjustments&new=1", page = {} } = {}) => {
  window.history.replaceState(null, "", search);
  getPage.mockImplementation(() => Promise.resolve(makePage(page)));
  render(<PointSlipsPage />);
  await screen.findByText("Phiếu trong tháng");
  return screen.findByRole("dialog", { name: "Thêm phiếu điểm" });
};

const chooseType = async (user, panel, groupLabel, optionPattern) => {
  await user.click(within(panel).getByRole("button", { name: groupLabel }));
  await user.click(within(panel).getByRole("radio", { name: optionPattern }));
};

const chooseSupportFixed = async (user, panel) => {
  await chooseType(user, panel, "Hỗ trợ", /Thông quan luồng xanh/);
};

const searchAndPickDeclaration = async (user, panel, hit = DECLARATION_HIT) => {
  lookupDeclarations.mockImplementation(() => Promise.resolve({ items: [hit] }));
  const input = within(panel).getByLabelText(/Tờ khai liên quan/);
  fireEvent.change(input, { target: { value: hit.soTk.slice(0, 8) } });
  await waitFor(() => expect(lookupDeclarations).toHaveBeenCalled(), { timeout: 900 });
  const result = await within(panel).findByRole("button", { name: new RegExp(hit.soTk) }, { timeout: 900 });
  await user.click(result);
};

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
  window.history.replaceState(null, "", "/?tab=adjustments");
});

afterEach(() => cleanup());

describe("form phiếu điểm — chọn loại và tra tờ khai", () => {
  it("chọn nhóm trước rồi chọn loại trong nhóm, điểm hiện cạnh từng loại", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();

    for (const label of ["Huỷ tờ khai", "Sửa tờ khai", "Hỗ trợ", "Hoàn thuế", "Thái độ"]) {
      expect(within(panel).getByRole("button", { name: label })).toBeTruthy();
    }
    expect(within(panel).getByText("Chọn loại việc ở trên để tiếp tục.")).toBeTruthy();
    expect(within(panel).getByRole("button", { name: "Lưu phiếu" })).toBeTruthy();

    await user.click(within(panel).getByRole("button", { name: "Hỗ trợ" }));
    const fixed = within(panel).getByRole("radio", { name: /Thông quan luồng xanh/ });
    expect(fixed.closest("label").textContent).toContain("+0,05 mỗi lần");
    const zb02 = within(panel).getByRole("radio", { name: /Xin giấy phép ZB02/ });
    expect(zb02.closest("label").textContent).toContain("+2,0 mỗi lần");
    await user.click(fixed);
    expect(within(panel).getByLabelText(/Tờ khai liên quan/)).toBeTruthy();

    await user.click(within(panel).getByRole("button", { name: "Thái độ" }));
    const teamwork = within(panel).getByRole("radio", { name: /Tinh thần hoạt động nhóm/ });
    expect(teamwork.closest("label").textContent).toContain("chấm mức");
  });

  it("tra tờ khai debounce: gõ liên tiếp trong 300 ms chỉ bắn một request", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    await chooseSupportFixed(user, panel);
    const input = within(panel).getByLabelText(/Tờ khai liên quan/);

    fireEvent.change(input, { target: { value: "106" } });
    fireEvent.change(input, { target: { value: "1067" } });
    fireEvent.change(input, { target: { value: "10671" } });
    expect(lookupDeclarations).not.toHaveBeenCalled();
    await waitFor(() => expect(lookupDeclarations).toHaveBeenCalledTimes(1), { timeout: 900 });
    expect(lookupDeclarations).toHaveBeenLastCalledWith("10671");

    fireEvent.change(input, { target: { value: "106712" } });
    fireEvent.change(input, { target: { value: "1067123" } });
    await waitFor(() => expect(lookupDeclarations).toHaveBeenCalledTimes(2), { timeout: 900 });
    expect(lookupDeclarations).toHaveBeenLastCalledWith("1067123");
  });

  it("chọn một tờ khai điền nhân viên + tháng và ẩn ô Số lượng", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    await chooseSupportFixed(user, panel);
    expect(within(panel).getByLabelText("Số lượng")).toBeTruthy();

    await searchAndPickDeclaration(user, panel);

    expect(within(panel).getByLabelText("Nhân viên")).toHaveValue("Trần Văn Minh");
    expect(within(panel).getByLabelText("Tháng tính điểm")).toHaveValue("2026-10");
    expect(within(panel).queryByLabelText("Số lượng")).toBeNull();
    expect(within(panel).getByText(/Công ty TNHH ABC/)).toBeTruthy();
    expect(within(panel).getByText(/Người phụ trách trên tờ khai: Minh khai = Trần Văn Minh/)).toBeTruthy();
  });

  it("người đề xuất: ô nhân viên khóa cứng theo viewer.staffName", async () => {
    const user = userEvent.setup();
    const panel = await renderForm({
      page: {
        viewer: { kind: "submitter", username: "minh", staffName: "Trần Văn Minh", canOverridePoints: false },
      },
    });
    await chooseSupportFixed(user, panel);

    const staffSelect = within(panel).getByLabelText("Nhân viên");
    expect(staffSelect.disabled).toBe(true);
    expect(staffSelect).toHaveValue("Trần Văn Minh");
  });

  it("tờ khai đã có phiếu cùng loại: hiện cảnh báo nhưng vẫn cho lưu", async () => {
    const user = userEvent.setup();
    const hit = {
      ...DECLARATION_HIT,
      slips: [{ id: "other-slip", optionKey: "support_fixed", staffName: "Phạm Thị Lan", status: "approved" }],
    };
    const panel = await renderForm();
    await chooseSupportFixed(user, panel);
    await searchAndPickDeclaration(user, panel, hit);

    expect(
      within(panel).getByText(
        "Tờ khai này đã có phiếu cùng loại của Phạm Thị Lan (đã duyệt). Kiểm tra để không cộng trừ hai lần.",
      ),
    ).toBeTruthy();
    expect(within(panel).getByRole("button", { name: "Lưu phiếu" }).disabled).toBe(false);
  });

  it("'Dùng số này' chỉ xuất hiện khi số tra cứu có 11 hoặc 12 chữ số", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    await chooseSupportFixed(user, panel);
    const input = within(panel).getByLabelText(/Tờ khai liên quan/);

    fireEvent.change(input, { target: { value: "1234567890" } });
    await waitFor(() => expect(lookupDeclarations).toHaveBeenCalledTimes(1), { timeout: 900 });
    expect(await within(panel).findByText("Không tìm thấy tờ khai nào.")).toBeTruthy();
    expect(within(panel).queryByRole("button", { name: "Dùng số này" })).toBeNull();

    fireEvent.change(input, { target: { value: "12345678901" } });
    await waitFor(() => expect(lookupDeclarations).toHaveBeenCalledTimes(2), { timeout: 900 });
    const useNumber = await within(panel).findByRole("button", { name: "Dùng số này" }, { timeout: 900 });
    await user.click(useNumber);

    expect(within(panel).getByText("Chưa có trong hệ thống")).toBeTruthy();
    expect(within(panel).getByText("12345678901")).toBeTruthy();
    expect(within(panel).queryByLabelText("Số lượng")).toBeNull();
  });
});

describe("form phiếu điểm — nhãn, xem trước và kiểm tra phía client", () => {
  it("phiếu trừ điểm đổi nhãn Ghi chú thành bắt buộc", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();

    await chooseType(user, panel, "Huỷ tờ khai", /Do lỗi nhân viên/);
    expect(within(panel).getByText("Ghi chú (bắt buộc với phiếu trừ điểm và Hỗ trợ khác)")).toBeTruthy();

    await user.click(within(panel).getByRole("radio", { name: /Do lỗi khách hàng/ }));
    expect(within(panel).getByText("Ghi chú", { selector: "label" })).toBeTruthy();
  });

  it("xem trước có công thức, tổng điểm và câu 'trước thành sau' của tháng", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    await chooseSupportFixed(user, panel);
    await user.selectOptions(within(panel).getByLabelText("Nhân viên"), "Trần Văn Minh");
    fireEvent.change(within(panel).getByLabelText("Số lượng"), { target: { value: "2" } });

    expect(within(panel).getByText("2 lần × +0,05")).toBeTruthy();
    expect(within(panel).getByText("+0,1 điểm")).toBeTruthy();
    expect(
      within(panel).getByText("Điểm cộng trừ tháng 11/2026 của Trần Văn Minh: +2,0 thành +2,1."),
    ).toBeTruthy();
  });

  it("K6: Huỷ tờ khai · Do lỗi nhân viên hiện gợi ý, chưa chọn tờ không có dòng điểm tờ khai, chọn 1 tờ kpiPoints 0.8 trừ thêm vào xem trước", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    await chooseType(user, panel, "Huỷ tờ khai", /Do lỗi nhân viên/);

    expect(
      within(panel).getByText("Phiếu này trừ thêm điểm KPI của chính các tờ khai được chọn."),
    ).toBeTruthy();
    expect(within(panel).getByText("1 lần × −1,5")).toBeTruthy();
    expect(within(panel).queryByText(/Điểm của tờ khai:/)).toBeNull();
    expect(within(panel).getByText("−1,5 điểm")).toBeTruthy();

    await searchAndPickDeclaration(user, panel, { ...DECLARATION_HIT, kpiPoints: 0.8 });

    expect(within(panel).getByText("1 tờ khai × −1,5")).toBeTruthy();
    expect(within(panel).getByText("Điểm của tờ khai: −0,8")).toBeTruthy();
    expect(within(panel).getByText("−2,3 điểm")).toBeTruthy();
  });

  it("K6: chọn 2 tờ cancel_staff cộng tổng kpiPoints và trừ vào xem trước", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    await chooseType(user, panel, "Huỷ tờ khai", /Do lỗi nhân viên/);

    await searchAndPickDeclaration(user, panel, { ...DECLARATION_HIT, soTk: "106712345670", kpiPoints: 0.8 });
    await searchAndPickDeclaration(user, panel, { ...DECLARATION_HIT, soTk: "106712345671", kpiPoints: 1.2 });

    expect(within(panel).getByText("2 tờ khai × −1,5")).toBeTruthy();
    expect(within(panel).getByText("Điểm của tờ khai: −2,0")).toBeTruthy();
    expect(within(panel).getByText("−5,0 điểm")).toBeTruthy();
  });

  it("K7: Huỷ tờ khai · Do lỗi khách hàng không hiện gợi ý và không trừ điểm tờ khai", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    await chooseType(user, panel, "Huỷ tờ khai", /Do lỗi khách hàng/);

    expect(
      within(panel).queryByText("Phiếu này trừ thêm điểm KPI của chính các tờ khai được chọn."),
    ).toBeNull();

    await searchAndPickDeclaration(user, panel, { ...DECLARATION_HIT, kpiPoints: 0.8 });

    expect(within(panel).queryByText(/Điểm của tờ khai:/)).toBeNull();
    expect(within(panel).getByText("+1,5 điểm")).toBeTruthy();
  });

  it("K10: kiểm tra axe trên form phiếu cancel_staff đã chọn tờ khai không có vi phạm", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    await chooseType(user, panel, "Huỷ tờ khai", /Do lỗi nhân viên/);
    await searchAndPickDeclaration(user, panel, { ...DECLARATION_HIT, kpiPoints: 0.8 });
    const results = await axe(panel);
    expect(results).toHaveNoViolations();
  });

  it("người đề xuất khi duyệt tự động tắt: câu xem trước có 'sau khi phiếu được duyệt' và nút là Gửi duyệt", async () => {
    const user = userEvent.setup();
    const panel = await renderForm({
      page: {
        viewer: { kind: "submitter", username: "minh", staffName: "Trần Văn Minh", canOverridePoints: false },
        autoApprove: { enabled: false, updatedBy: null, updatedAt: null },
      },
    });
    await chooseSupportFixed(user, panel);
    fireEvent.change(within(panel).getByLabelText("Số lượng"), { target: { value: "2" } });

    expect(
      within(panel).getByText(
        "Điểm cộng trừ tháng 11/2026 của Trần Văn Minh: +2,0 thành +2,1 sau khi phiếu được duyệt.",
      ),
    ).toBeTruthy();
    expect(within(panel).getByRole("button", { name: "Gửi duyệt" })).toBeTruthy();
    expect(within(panel).getByText("Phiếu được tính vào KPI sau khi được duyệt.")).toBeTruthy();
  });

  it("người đề xuất khi duyệt tự động bật: nút là Lưu phiếu", async () => {
    const user = userEvent.setup();
    const panel = await renderForm({
      page: {
        viewer: { kind: "submitter", username: "minh", staffName: "Trần Văn Minh", canOverridePoints: false },
        autoApprove: { enabled: true, updatedBy: "admin", updatedAt: "2026-11-01T08:00:00.000Z" },
      },
    });
    await chooseSupportFixed(user, panel);

    expect(within(panel).getByRole("button", { name: "Lưu phiếu" })).toBeTruthy();
    expect(within(panel).queryByRole("button", { name: "Gửi duyệt" })).toBeNull();
    expect(within(panel).getByText("Duyệt tự động đang bật: phiếu có hiệu lực ngay.")).toBeTruthy();
  });

  it("kiểm tra phía client hiện đúng câu và không gửi request", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    const save = () => within(panel).getByRole("button", { name: "Lưu phiếu" });

    await user.click(save());
    expect(await within(panel).findByRole("alert")).toHaveTextContent("Chọn loại phiếu.");

    await chooseType(user, panel, "Sửa tờ khai", /Do lỗi nhân viên/);
    await user.click(save());
    expect(await within(panel).findByRole("alert")).toHaveTextContent("Chọn nhân viên được cộng hoặc trừ điểm.");

    await user.selectOptions(within(panel).getByLabelText("Nhân viên"), "Trần Văn Minh");
    await user.click(save());
    expect(await within(panel).findByRole("alert")).toHaveTextContent("Chọn ít nhất một tờ khai liên quan.");

    await user.click(within(panel).getByRole("button", { name: "Hoàn thuế" }));
    await user.click(within(panel).getByRole("radio", { name: /Do lỗi nhân viên/ }));
    await user.click(save());
    expect(await within(panel).findByRole("alert")).toHaveTextContent(
      "Nhập ghi chú: phiếu trừ điểm và Hỗ trợ khác cần ghi rõ lý do.",
    );
    expect(createSlip).not.toHaveBeenCalled();
  });
});

describe("form phiếu điểm — gửi intent đúng hợp đồng", () => {
  it("tạo phiếu số lượng gửi đúng intent, không status/team/unitPoints", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    await chooseSupportFixed(user, panel);
    await user.selectOptions(within(panel).getByLabelText("Nhân viên"), "Trần Văn Minh");
    fireEvent.change(within(panel).getByLabelText("Số lượng"), { target: { value: "3" } });
    await user.type(within(panel).getByLabelText("Ghi chú"), "hỗ trợ đúng giờ");
    await user.click(within(panel).getByRole("button", { name: "Lưu phiếu" }));

    await waitFor(() => expect(createSlip).toHaveBeenCalledTimes(1));
    const intent = createSlip.mock.calls[0][0];
    expect(intent).toEqual({
      optionKey: "support_fixed",
      month: "2026-11",
      staffName: "Trần Văn Minh",
      quantity: 3,
      note: "hỗ trợ đúng giờ",
    });
    expect(intent).not.toHaveProperty("status");
    expect(intent).not.toHaveProperty("teamName");
    expect(intent).not.toHaveProperty("unitPoints");
    expect(intent).not.toHaveProperty("extraUnitPoints");
  });

  it("phiếu gắn tờ khai gửi references và không gửi quantity; sau lưu chuyển trang sang tháng phiếu", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    await chooseSupportFixed(user, panel);
    await searchAndPickDeclaration(user, panel);
    await user.click(within(panel).getByRole("button", { name: "Lưu phiếu" }));

    await waitFor(() => expect(createSlip).toHaveBeenCalledTimes(1));
    expect(createSlip.mock.calls[0][0]).toEqual({
      optionKey: "support_fixed",
      month: "2026-10",
      staffName: "Trần Văn Minh",
      references: ["106712345670"],
    });
    await waitFor(() => expect(window.location.search).toContain("month=2026-10"));
    expect(toastSuccess).toHaveBeenCalledWith("Đã lưu phiếu điểm, có hiệu lực ngay.", { prefix: false });
  });

  it("phiếu chấm điểm có đủ mức theo cấu hình và gửi grade, không quantity/references", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    await chooseType(user, panel, "Thái độ", /Tinh thần hoạt động nhóm/);
    await user.selectOptions(within(panel).getByLabelText("Nhân viên"), "Trần Văn Minh");

    const gradeSelect = within(panel).getByLabelText("Mức đánh giá");
    expect(within(gradeSelect).getByRole("option", { name: "Rất tốt (+10,0)" })).toBeTruthy();
    expect(within(gradeSelect).getByRole("option", { name: "Tốt (+5,0)" })).toBeTruthy();
    expect(within(gradeSelect).getByRole("option", { name: "Trung bình (0,0)" })).toBeTruthy();
    expect(within(gradeSelect).getByRole("option", { name: "Yếu (−5,0)" })).toBeTruthy();
    expect(within(gradeSelect).getByRole("option", { name: "Kém (−10,0)" })).toBeTruthy();
    await user.selectOptions(gradeSelect, "-5");
    expect(within(panel).getByText("Ghi chú (bắt buộc với phiếu trừ điểm và Hỗ trợ khác)")).toBeTruthy();
    await user.type(within(panel).getByLabelText(/Ghi chú/), "thiếu hợp tác");
    await user.click(within(panel).getByRole("button", { name: "Lưu phiếu" }));

    await waitFor(() => expect(createSlip).toHaveBeenCalledTimes(1));
    expect(createSlip.mock.calls[0][0]).toEqual({
      optionKey: "teamwork",
      month: "2026-11",
      staffName: "Trần Văn Minh",
      grade: -5,
      note: "thiếu hợp tác",
    });
  });

  it("Hoàn thuế theo yêu cầu khách hàng có ô số tờ khai bổ sung và gửi extraQuantity", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    await chooseType(user, panel, "Hoàn thuế", /Theo yêu cầu khách hàng/);
    await user.selectOptions(within(panel).getByLabelText("Nhân viên"), "Trần Văn Minh");
    fireEvent.change(within(panel).getByLabelText("Số lượng"), { target: { value: "2" } });
    fireEvent.change(within(panel).getByLabelText("Số tờ khai bổ sung"), { target: { value: "3" } });
    await user.click(within(panel).getByRole("button", { name: "Lưu phiếu" }));

    await waitFor(() => expect(createSlip).toHaveBeenCalledTimes(1));
    expect(createSlip.mock.calls[0][0]).toEqual({
      optionKey: "tax_refund_customer",
      month: "2026-11",
      staffName: "Trần Văn Minh",
      quantity: 2,
      extraQuantity: 3,
    });
  });

  it("tài khoản có quyền ghi đè điểm gửi totalPoints khi nhập số điểm khác", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    await chooseSupportFixed(user, panel);
    await user.selectOptions(within(panel).getByLabelText("Nhân viên"), "Trần Văn Minh");
    await user.click(within(panel).getByRole("button", { name: "Nhập số điểm khác" }));
    fireEvent.change(within(panel).getByLabelText("Số điểm của phiếu"), { target: { value: "4.25" } });
    await user.click(within(panel).getByRole("button", { name: "Lưu phiếu" }));

    await waitFor(() => expect(createSlip).toHaveBeenCalledTimes(1));
    expect(createSlip.mock.calls[0][0]).toEqual({
      optionKey: "support_fixed",
      month: "2026-11",
      staffName: "Trần Văn Minh",
      quantity: 1,
      totalPoints: 4.25,
    });
  });

  it("lỗi máy chủ hiện nguyên câu trong role=alert và focus chuyển tới thông báo", async () => {
    const user = userEvent.setup();
    createSlip.mockImplementation(() => Promise.reject(new Error("Máy chủ từ chối phiếu này.")));
    const panel = await renderForm();
    await chooseSupportFixed(user, panel);
    await user.selectOptions(within(panel).getByLabelText("Nhân viên"), "Trần Văn Minh");
    await user.click(within(panel).getByRole("button", { name: "Lưu phiếu" }));

    const alert = await within(panel).findByRole("alert");
    expect(alert).toHaveTextContent("Máy chủ từ chối phiếu này.");
    await waitFor(() => expect(document.activeElement).toBe(alert));
  });
});

describe("form phiếu điểm — sửa, prefill và đóng", () => {
  it("sửa phiếu: form điền sẵn và PATCH kèm expectedVersion", async () => {
    const user = userEvent.setup();
    const editable = slip({
      id: "edit-1",
      quantity: 2,
      totalPoints: 0.1,
      note: "ghi chú cũ",
      can: { decide: false, edit: true, delete: true },
      version: 7,
    });
    window.history.replaceState(null, "", "/?tab=adjustments");
    getPage.mockImplementation(() => Promise.resolve(makePage({ items: [editable] })));
    render(<PointSlipsPage />);
    await screen.findByText("Phiếu trong tháng");

    await user.click(screen.getByRole("button", { name: "Trần Văn Minh" }));
    const detail = await screen.findByRole("dialog", { name: "Phiếu điểm" });
    await user.click(within(detail).getByRole("button", { name: "Sửa phiếu" }));
    const form = await screen.findByRole("dialog", { name: "Sửa phiếu điểm" });

    expect(within(form).getByLabelText("Nhân viên")).toHaveValue("Trần Văn Minh");
    expect(within(form).getByLabelText("Số lượng")).toHaveValue(2);
    expect(within(form).getByLabelText("Ghi chú")).toHaveValue("ghi chú cũ");
    await user.click(within(form).getByRole("button", { name: "Lưu phiếu" }));

    await waitFor(() => expect(updateSlip).toHaveBeenCalledTimes(1));
    expect(updateSlip.mock.calls[0][0]).toBe("edit-1");
    expect(updateSlip.mock.calls[0][1]).toEqual({
      optionKey: "support_fixed",
      month: "2026-11",
      staffName: "Trần Văn Minh",
      quantity: 2,
      note: "ghi chú cũ",
    });
    expect(updateSlip.mock.calls[0][2]).toBe(7);
    expect(toastSuccess).toHaveBeenCalledWith("Đã lưu chỉnh sửa phiếu điểm.", { prefix: false });
  });

  it("sửa phiếu có tờ khai, bỏ hết tờ khai: PATCH gửi references rỗng tường minh kèm quantity", async () => {
    const user = userEvent.setup();
    const withRefs = slip({
      id: "edit-refs",
      quantity: 1,
      totalPoints: 0.05,
      references: ["106712345670"],
      companyName: "Công ty TNHH ABC",
      can: { decide: false, edit: true, delete: true },
      version: 4,
    });
    window.history.replaceState(null, "", "/?tab=adjustments");
    getPage.mockImplementation(() => Promise.resolve(makePage({ items: [withRefs] })));
    render(<PointSlipsPage />);
    await screen.findByText("Phiếu trong tháng");

    await user.click(screen.getByRole("button", { name: "Trần Văn Minh" }));
    const detail = await screen.findByRole("dialog", { name: "Phiếu điểm" });
    await user.click(within(detail).getByRole("button", { name: "Sửa phiếu" }));
    const form = await screen.findByRole("dialog", { name: "Sửa phiếu điểm" });

    // Phiếu đang có một tờ khai điền sẵn; bỏ nó thì ô Số lượng hiện lại.
    expect(within(form).getByText("106712345670")).toBeTruthy();
    expect(within(form).queryByLabelText("Số lượng")).toBeNull();
    await user.click(within(form).getByRole("button", { name: "Bỏ tờ khai 106712345670" }));
    const quantityInput = await within(form).findByLabelText("Số lượng");
    fireEvent.change(quantityInput, { target: { value: "2" } });
    await user.click(within(form).getByRole("button", { name: "Lưu phiếu" }));

    await waitFor(() => expect(updateSlip).toHaveBeenCalledTimes(1));
    const intent = updateSlip.mock.calls[0][1];
    // Merge của máy chủ là payload.references ?? current.references: bỏ qua khoá references
    // thì phiếu giữ tờ khai cũ, người dùng không bao giờ xoá hết được (design 3.5, 5.6).
    expect(intent.references).toEqual([]);
    expect(intent.quantity).toBe(2);
  });

  it("sửa phiếu vốn không có tờ khai: không gửi khoá references", async () => {
    const user = userEvent.setup();
    const noRefs = slip({
      id: "edit-norefs",
      quantity: 2,
      totalPoints: 0.1,
      references: [],
      can: { decide: false, edit: true, delete: true },
      version: 2,
    });
    window.history.replaceState(null, "", "/?tab=adjustments");
    getPage.mockImplementation(() => Promise.resolve(makePage({ items: [noRefs] })));
    render(<PointSlipsPage />);
    await screen.findByText("Phiếu trong tháng");

    await user.click(screen.getByRole("button", { name: "Trần Văn Minh" }));
    const detail = await screen.findByRole("dialog", { name: "Phiếu điểm" });
    await user.click(within(detail).getByRole("button", { name: "Sửa phiếu" }));
    const form = await screen.findByRole("dialog", { name: "Sửa phiếu điểm" });
    await user.click(within(form).getByRole("button", { name: "Lưu phiếu" }));

    await waitFor(() => expect(updateSlip).toHaveBeenCalledTimes(1));
    expect(updateSlip.mock.calls[0][1]).not.toHaveProperty("references");
  });

  it("sửa phiếu cancel_staff có declarationPoints 0.8 không tự mở ô ghi đè điểm và xem trước đúng −2,3", async () => {
    const user = userEvent.setup();
    const cancelSlip = slip({
      id: "edit-cancel",
      optionKey: "cancel_staff",
      category: "cancel_staff",
      fullLabel: "Huỷ tờ khai (do lỗi nhân viên)",
      quantity: 1,
      unitPoints: -1.5,
      declarationPoints: 0.8,
      totalPoints: -2.3,
      references: ["106712345670"],
      companyName: "Công ty TNHH ABC",
      note: "khai nhầm",
      can: { decide: false, edit: true, delete: true },
      version: 2,
    });
    window.history.replaceState(null, "", "/?tab=adjustments");
    getPage.mockImplementation(() => Promise.resolve(makePage({ items: [cancelSlip] })));
    render(<PointSlipsPage />);
    await screen.findByText("Phiếu trong tháng");

    await user.click(screen.getByRole("button", { name: "Trần Văn Minh" }));
    const detail = await screen.findByRole("dialog", { name: "Phiếu điểm" });
    await user.click(within(detail).getByRole("button", { name: "Sửa phiếu" }));
    const form = await screen.findByRole("dialog", { name: "Sửa phiếu điểm" });

    expect(within(form).queryByLabelText("Số điểm của phiếu")).toBeNull();
    expect(within(form).getByText("Điểm của tờ khai: −0,8")).toBeTruthy();
    expect(within(form).getByText("−2,3 điểm")).toBeTruthy();
  });

  it("?new=1&ref=...&staff=... mở form điền sẵn tờ khai và nhân viên", async () => {
    const search = `/?tab=adjustments&new=1&ref=10671234567&staff=${encodeURIComponent("Trần Văn Minh")}`;
    const panel = await renderForm({ search });

    expect(within(panel).getByText("10671234567")).toBeTruthy();
    expect(within(panel).getByText("Chưa có trong hệ thống")).toBeTruthy();
    expect(within(panel).getByLabelText("Nhân viên")).toHaveValue("Trần Văn Minh");
  });

  it("đóng khi đã nhập nội dung phải hỏi 'Bỏ phiếu đang nhập?' trước", async () => {
    const user = userEvent.setup();
    const panel = await renderForm();
    await chooseSupportFixed(user, panel);

    confirmMock.mockImplementationOnce(() => Promise.resolve(false));
    await user.click(within(panel).getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1));
    expect(confirmMock).toHaveBeenCalledWith(
      "Nội dung đã nhập sẽ mất.",
      expect.objectContaining({
        title: "Bỏ phiếu đang nhập?",
        confirmLabel: "Bỏ phiếu",
        cancelLabel: "Nhập tiếp",
      }),
    );
    expect(screen.getByRole("dialog", { name: "Thêm phiếu điểm" })).toBeTruthy();

    confirmMock.mockImplementationOnce(() => Promise.resolve(true));
    await user.click(within(panel).getByRole("button", { name: "Huỷ" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Thêm phiếu điểm" })).toBeNull());
  });
});

describe("slip-type-catalog U18: form dùng danh mục động và bỏ loại archived", () => {
  it("U18: bỏ loại archived và nhóm rỗng; hiện loại tự tạo trong nhóm và kiểm tra bắt buộc tờ khai", async () => {
    const user = userEvent.setup();
    const types = makeTypes().map((t) => (t.optionKey === "license_zb99" ? { ...t, status: "archived" } : t));
    types.push({
      optionKey: "custom-need-decl",
      category: "custom-need-decl",
      group: "group-custom",
      groupLabel: "Kiểm tra riêng",
      label: "Kiểm tra hồ sơ đặc biệt",
      name: "Kiểm tra hồ sơ đặc biệt",
      fullLabel: "Kiểm tra riêng (kiểm tra hồ sơ đặc biệt)",
      kind: "quantity",
      unit: 1.5,
      extraUnit: null,
      needsDeclaration: true,
      noteAlways: false,
      noteRequired: false,
      hasExtra: false,
      deductDeclarationPoints: false,
      status: "active",
    });

    const panel = await renderForm({ page: { types } });

    await user.click(within(panel).getByRole("button", { name: "Hỗ trợ" }));
    expect(within(panel).queryByRole("radio", { name: /Xin giấy phép khác/ })).toBeNull();
    expect(within(panel).getByRole("radio", { name: /Xin giấy phép ZB02/ })).toBeTruthy();

    await user.click(within(panel).getByRole("button", { name: "Kiểm tra riêng" }));
    await user.click(within(panel).getByRole("radio", { name: /Kiểm tra hồ sơ đặc biệt/ }));
    expect(within(panel).getByText("+1,5 điểm")).toBeTruthy();

    await user.selectOptions(within(panel).getByLabelText("Nhân viên"), "Trần Văn Minh");
    await user.click(within(panel).getByRole("button", { name: "Lưu phiếu" }));
    expect(await within(panel).findByRole("alert")).toHaveTextContent("Chọn ít nhất một tờ khai liên quan.");
  });
});
