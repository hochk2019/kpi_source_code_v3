import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { requestV4Json } from "@/lib/v4WriteRequest.js";
import ServiceCustomersTab from "@/components/service-customers/ServiceCustomersTab.jsx";
import SlipFormPanel from "@/components/point-slips/SlipFormPanel.jsx";
import SlipDetailPanel from "@/components/point-slips/SlipDetailPanel.jsx";
import { buildExportRows, buildServiceTemplate, sheetRowsToImportRows } from "@/components/point-slips/model/excel.js";
import { filterSlips } from "@/components/point-slips/model/slipView.js";

vi.mock("@/lib/v4WriteRequest.js", () => ({ requestV4Json: vi.fn() }));
vi.mock("@/shared/toast", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/hooks/useAppDialog", () => ({ useAppDialog: () => ({ confirm: vi.fn() }) }));

const company = { id: "mst:0001234567", taxCode: "0001234567", name: "Công ty Đông An", kind: "company", service: false };
const agency = { id: "agency:1", taxCode: "0123456789", name: "Đại lý Thắng", kind: "agency", service: false };
const missing = { id: "unlisted:A", taxCode: "", name: "Đại lý ngoài", kind: "unlisted", service: false };
const customers = [company, agency, missing];
const props = {
  pageMonth: "2026-12",
  today: "2026-12-17",
  initialStaff: "An",
  viewer: { kind: "approver" },
  people: [{ name: "An", team: "I", active: true }],
  types: [{ optionKey: "support_fixed", fullLabel: "Thông quan", name: "Thông quan", label: "Thông quan", group: "support", groupLabel: "Hỗ trợ", kind: "quantity", unit: 1 }],
};
const saved = {
  id: "1", optionKey: "support_fixed", kind: "quantity", staffName: "An", status: "approved", month: "2026-12",
  customerId: agency.id, customerName: agency.name, customerTaxCode: agency.taxCode, customerKind: "agency",
  serviceDate: "2026-12-13", companyName: company.name, taxCode: company.taxCode, references: ["12345678901"],
  quantity: 1, totalPoints: 1, history: [], can: {},
};

beforeEach(() => {
  requestV4Json.mockReset().mockResolvedValue({ items: customers, canManage: true });
});
afterEach(cleanup);

describe("Danh mục khách dịch vụ", () => {
  it("đối chiếu tên khi trùng MST, chỉ thêm vai trò sau khi xác nhận", async () => {
    render(<ServiceCustomersTab canEdit />);
    fireEvent.click(await screen.findByRole("button", { name: "Thêm khách dịch vụ" }));
    fireEvent.change(screen.getByLabelText("Mã số thuế"), { target: { value: company.taxCode } });
    fireEvent.change(screen.getByLabelText("Tên doanh nghiệp"), { target: { value: "Tên khác" } });
    const useExisting = screen.getByRole("button", { name: "Dùng tên đã có" });
    expect(requestV4Json).toHaveBeenCalledTimes(1);
    fireEvent.click(useExisting);
    requestV4Json.mockResolvedValueOnce({ item: { ...company, service: true } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu khách dịch vụ" }));
    await waitFor(() => expect(requestV4Json).toHaveBeenCalledWith("POST", "/api/v4/kpi-adjustments/customers", {
      taxCode: company.taxCode, name: company.name,
    }));
    expect(await screen.findByText(company.name)).toBeTruthy();
  });

  it("không cho nhân viên thêm khách khi thiếu quyền và chỉ rõ đại lý chưa bổ sung", async () => {
    requestV4Json.mockResolvedValue({ items: customers, canManage: false });
    render(<ServiceCustomersTab canEdit />);
    expect(await screen.findByText(missing.name)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Thêm khách dịch vụ" })).toBeNull();
    expect(screen.getByText(/Bổ sung.*Đại lý HQ/)).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "dong an" } });
    expect(screen.getByText(company.name)).toBeTruthy();
    expect(screen.queryByText(missing.name)).toBeNull();
  });

  it("chọn đúng tên hồ sơ MST khi công ty và đại lý trùng mã nhưng tên khác", async () => {
    requestV4Json.mockResolvedValue({ items: [{ ...agency, taxCode: company.taxCode }, company], canManage: true });
    render(<ServiceCustomersTab canEdit />);
    fireEvent.click(await screen.findByRole("button", { name: "Thêm khách dịch vụ" }));
    fireEvent.change(screen.getByLabelText("Mã số thuế"), { target: { value: company.taxCode } });
    fireEvent.click(screen.getByRole("button", { name: "Dùng tên đã có" }));
    expect(screen.getByLabelText("Tên doanh nghiệp").value).toBe(company.name);
  });
});

describe("Phiếu dịch vụ", () => {
  it("chỉ dùng bên thuê gợi ý theo MST và ngày khi người dùng xác nhận", async () => {
    const onSubmit = vi.fn();
    render(<SlipFormPanel {...props} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Hỗ trợ" }));
    fireEvent.click(screen.getByRole("radio", { name: /Thông quan/ }));
    fireEvent.click(screen.getByRole("button", { name: "Chọn bên thuê" }));
    fireEvent.click(await screen.findByRole("button", { name: "Gợi ý bên thuê theo MST" }));
    const day = screen.getByLabelText("Ngày làm dịch vụ để tra cứu");
    expect(day.value).toBe("17/12/2026");
    fireEvent.change(day, { target: { value: "13/12/2026" } });
    fireEvent.change(screen.getByLabelText("MST doanh nghiệp được phục vụ"), { target: { value: company.taxCode } });
      requestV4Json.mockResolvedValueOnce({ payer: agency, alternativePayers: [company], beneficiary: { taxCode: company.taxCode, name: company.name } });
    fireEvent.click(screen.getByRole("button", { name: "Tra bên thuê" }));
      expect(await screen.findByRole("button", { name: "Trực tiếp (" + company.taxCode + ")" })).toBeTruthy();
    await waitFor(() => expect(requestV4Json).toHaveBeenLastCalledWith(
      "GET", "/api/v4/mst-roles/" + company.taxCode + "/payer?date=2026-12-13",
    ));
    expect(screen.queryByRole("button", { name: "Bỏ bên thuê" })).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Dùng gợi ý" }));
    expect(screen.getByLabelText("Ngày làm dịch vụ").value).toBe("13/12/2026");
    fireEvent.click(screen.getByRole("button", { name: "Lưu phiếu" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      month: "2026-12", optionKey: "support_fixed", staffName: "An", quantity: 1, customerId: agency.id, serviceDate: "2026-12-13",
      beneficiaryTaxCode: company.taxCode,
    }, null));
  });

  it("chọn và bỏ doanh nghiệp được phục vụ độc lập với bên thuê, chỉ hiện một lựa chọn theo MST", async () => {
    requestV4Json.mockResolvedValue({
      items: [{ ...agency, taxCode: company.taxCode }, company, agency, missing], canManage: true,
    });
    const onSubmit = vi.fn().mockRejectedValue(new Error("Thử lại"));
    render(<SlipFormPanel {...props} slip={saved} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Chọn doanh nghiệp được phục vụ" }));
    const search = await screen.findByLabelText("Tìm doanh nghiệp được phục vụ");
    fireEvent.change(search, { target: { value: company.taxCode } });
    expect(screen.getAllByRole("button", { name: new RegExp(company.taxCode) })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /Công ty Đông An/ }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu phiếu" }));
    await screen.findByText("Thử lại");
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ customerId: agency.id, beneficiaryTaxCode: company.taxCode });
    fireEvent.click(screen.getByRole("button", { name: "Bỏ doanh nghiệp được phục vụ" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu phiếu" }));
    await waitFor(() => expect(onSubmit.mock.calls[1][0]).not.toHaveProperty("beneficiaryTaxCode"));
  });

  it("bỏ kết quả tra cứu cũ khi ngày thay đổi và giữ bên thuê đã lưu khi đóng tra cứu", async () => {
    let resolveOld;
    render(<SlipFormPanel {...props} slip={saved} />);
    fireEvent.click(screen.getByRole("button", { name: "Đổi bên thuê" }));
    fireEvent.click(await screen.findByRole("button", { name: "Gợi ý bên thuê theo MST" }));
    const day = screen.getByLabelText("Ngày làm dịch vụ để tra cứu");
    expect(day.value).toBe("13/12/2026");
    fireEvent.change(screen.getByLabelText("MST doanh nghiệp được phục vụ"), { target: { value: company.taxCode } });
    requestV4Json.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }));
    fireEvent.click(screen.getByRole("button", { name: "Tra bên thuê" }));
    fireEvent.change(day, { target: { value: "14/12/" } });
    expect(day.value).toBe("14/12/");
    await act(async () => resolveOld({ payer: company }));
    expect(screen.queryByRole("button", { name: "Dùng gợi ý" })).toBeNull();
    fireEvent.change(day, { target: { value: "14/12/2026" } });
    requestV4Json.mockResolvedValueOnce({ payer: null });
    fireEvent.click(screen.getByRole("button", { name: "Tra bên thuê" }));
    expect(await screen.findByText(/chưa có gợi ý bên thuê/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Chọn bên thuê thủ công" }));
    fireEvent.click(screen.getByRole("button", { name: "Đóng tìm kiếm" }));
    expect(screen.getByText(agency.name)).toBeTruthy();
    expect(screen.getByLabelText("Ngày làm dịch vụ").value).toBe("13/12/2026");
  });

  it("chọn đại lý độc lập với tờ khai, chỉ gửi mã và ngày, không cho chọn tên chưa có trong danh mục", async () => {
    const onSubmit = vi.fn();
    render(<SlipFormPanel {...props} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Hỗ trợ" }));
    fireEvent.click(screen.getByRole("radio", { name: /Thông quan/ }));
    fireEvent.click(screen.getByRole("button", { name: "Chọn bên thuê" }));
    const button = await screen.findByRole("button", { name: /Đại lý Thắng/ });
    expect(screen.queryByRole("button", { name: /Đại lý ngoài/ })).toBeNull();
    fireEvent.click(button);
    fireEvent.click(screen.getByRole("button", { name: "Lưu phiếu" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      month: "2026-12", optionKey: "support_fixed", staffName: "An", quantity: 1, customerId: agency.id, serviceDate: "2026-12-17",
    }, null));
  });

  it("sửa ghi chú giữ liên kết, bỏ liên kết phải tường minh", async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error("Thử lại"));
    render(<SlipFormPanel {...props} slip={saved} onSubmit={onSubmit} />);
    expect(screen.getByText(agency.name)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Lưu phiếu" }));
    await screen.findByText("Thử lại");
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ customerId: agency.id, serviceDate: "2026-12-13" });
    fireEvent.click(screen.getByRole("button", { name: "Bỏ bên thuê" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu phiếu" }));
    await waitFor(() => expect(onSubmit.mock.calls[1][0]).toMatchObject({ customerId: "", serviceDate: "" }));
  });

  it("thêm khách chi nhánh ngay trên phiếu, không tự lưu phiếu và chặn ngày sai tháng", async () => {
    const onSubmit = vi.fn();
    render(<SlipFormPanel {...props} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Hỗ trợ" }));
    fireEvent.click(screen.getByRole("radio", { name: /Thông quan/ }));
    fireEvent.click(screen.getByRole("button", { name: "Chọn bên thuê" }));
    fireEvent.click(await screen.findByRole("button", { name: "Thêm khách dịch vụ" }));
    const item = { id: "mst:0001234567003", name: "Chi nhánh B", taxCode: "0001234567003", service: true, kind: "service" };
    requestV4Json.mockResolvedValueOnce({ item });
    fireEvent.change(screen.getByLabelText("Mã số thuế"), { target: { value: "0001234567-003" } });
    fireEvent.change(screen.getByLabelText("Tên doanh nghiệp"), { target: { value: item.name } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu khách dịch vụ" }));
    expect(await screen.findByText(item.name)).toBeTruthy();
    expect(requestV4Json).toHaveBeenLastCalledWith("POST", "/api/v4/kpi-adjustments/customers", { name: item.name, taxCode: item.taxCode });
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Ngày làm dịch vụ"), { target: { value: "30/11/2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu phiếu" }));
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Ngày làm dịch vụ"), { target: { value: "03/12/2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu phiếu" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      customerId: item.id, serviceDate: "2026-12-03",
    }), null));
  });

  it("hiển thị, tìm theo bên thuê và giữ riêng công ty đứng tên tờ", () => {
    render(<SlipDetailPanel slip={saved} types={props.types} />);
    expect(screen.getByText(company.name)).toBeTruthy();
    expect(screen.getByText(agency.name)).toBeTruthy();
    expect(screen.getByText("13/12/2026")).toBeTruthy();
    expect(filterSlips([saved], { q: "dai ly thang" })).toHaveLength(1);
    expect(filterSlips([saved], { q: agency.taxCode })).toHaveLength(1);
  });

  it("Excel nhập lại đúng mã bên thuê và ngày dịch vụ, mẫu riêng chỉ cho đơn vị hợp lệ", () => {
    const [record] = buildExportRows([saved]);
    expect(record["Công ty"]).toBe(company.name);
    expect(record["Bên thuê dịch vụ"]).toBe(agency.name);
    expect(record["Ngày làm dịch vụ"]).toBe("13/12/2026");
    const [imported] = sheetRowsToImportRows([Object.keys(record), Object.values(record)]);
    expect(imported).toMatchObject({ customerId: agency.id, serviceDate: "2026-12-13" });
    const { customerRows, dataRows } = buildServiceTemplate(props.types, customers);
    expect(customerRows).toHaveLength(3);
    expect(dataRows[0]).toContain("Mã bên thuê");
    expect(dataRows[0]).toContain("Ngày làm dịch vụ");
    expect(sheetRowsToImportRows([dataRows[0], ["An", "Thông quan", "12/2026", "", "1", "", "", "", "0001234567", "9/12/2026"]])[0])
      .toMatchObject({ customerId: "0001234567", serviceDate: "2026-12-09" });
  });

  it("dùng tên và MST của cả hai bên trong tra cứu và giữ MST doanh nghiệp khi xuất rồi nhập lại", () => {
    const row = { ...saved, beneficiaryName: "Nhà máy Minh Thành", beneficiaryTaxCode: "0123456712" };
    expect(filterSlips([row], { q: "minh thanh" })).toHaveLength(1);
    expect(filterSlips([row], { q: row.beneficiaryTaxCode })).toHaveLength(1);
    const [record] = buildExportRows([row]);
    expect(record["Doanh nghiệp được phục vụ"]).toBe("Nhà máy Minh Thành");
    expect(sheetRowsToImportRows([Object.keys(record), Object.values(record)])[0]).toMatchObject({
      customerId: agency.id, beneficiaryTaxCode: "0123456712", serviceDate: "2026-12-13",
    });
    expect(buildExportRows([saved])[0]).not.toHaveProperty("Doanh nghiệp được phục vụ");
  });
});
