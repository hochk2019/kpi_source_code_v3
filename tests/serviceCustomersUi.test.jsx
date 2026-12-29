import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { requestV4Json } from "@/lib/v4WriteRequest.js";
import ServiceCustomersTab from "@/components/service-customers/ServiceCustomersTab.jsx";
import NewCustomerDialog from "@/components/service-customers/NewCustomerDialog.jsx";
import SlipFormPanel from "@/components/point-slips/SlipFormPanel.jsx";
import SlipDetailPanel from "@/components/point-slips/SlipDetailPanel.jsx";
import ImportSlipsDialog from "@/components/point-slips/dialogs/ImportSlipsDialog.jsx";
import { loadXlsx } from "@/lib/loadXlsx.js";
import { buildExportRows, buildServiceTemplate, sheetRowsToImportRows } from "@/components/point-slips/model/excel.js";
import { filterSlips } from "@/components/point-slips/model/slipView.js";

vi.mock("@/lib/v4WriteRequest.js", () => ({ requestV4Json: vi.fn() }));
vi.mock("@/lib/loadXlsx.js", () => ({ loadXlsx: vi.fn() }));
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
  const initialUrl = window.location.href;
  afterEach(() => window.history.replaceState({}, "", initialUrl));
  it("đối chiếu tên khi trùng MST và dùng lại hồ sơ mà không thay đổi vai trò", async () => {
    const onSaved = vi.fn();
    render(<NewCustomerDialog items={customers} onSaved={onSaved} />);
    fireEvent.change(screen.getByLabelText("Tên doanh nghiệp"), { target: { value: "Tên khác" } });
    fireEvent.change(screen.getByLabelText("Mã số thuế"), { target: { value: company.taxCode } });
    expect(screen.getByText(company.name)).toBeTruthy();
    const useExisting = screen.getByRole("button", { name: "Dùng hồ sơ đã có" });
    expect(requestV4Json).not.toHaveBeenCalled();
    fireEvent.click(useExisting);
    expect(requestV4Json).not.toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalledWith(company);
  });

  it("không cho nhân viên thêm khách khi thiếu quyền và chỉ rõ đại lý chưa bổ sung", async () => {
    requestV4Json.mockResolvedValue({ items: customers, canManage: false });
    render(<ServiceCustomersTab canEdit />);
    expect(await screen.findByText(missing.name)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Thêm đối tác" })).toBeNull();
    expect(screen.getByRole("button", { name: missing.name }).title).toBe("Xem tên khai báo");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "dai ly thang" } });
    expect(screen.getByText(agency.name)).toBeTruthy();
    expect(screen.queryByText(missing.name)).toBeNull();
  });

  it("mở cùng hồ sơ bằng MST, tên đầy đủ hoặc tên viết tắt trong bảng 7 cột", async () => {
    const row = { ...agency, fullName: "Công ty TNHH Đại lý Thắng", shortName: "DLT" };
    requestV4Json.mockImplementation(async (_method, path) => {
      if (path.endsWith("/customers")) return { items: [row, missing] };
      if (path.endsWith("/partner-links")) return { counts: {}, volumes: {}, conflicts: [] };
      if (path.includes("/clients?")) return { items: [] };
      return { ...row, today: "2026-12-29", isAgency: true, canManage: false, history: [], agencies: [] };
    });
    render(<ServiceCustomersTab canManageHq />);
    await screen.findByText(row.fullName);
    expect(screen.getAllByRole("columnheader")).toHaveLength(7);
    expect(screen.queryByRole("columnheader", { name: "Thao tác" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Xem hồ sơ" })).toBeNull();
    for (const name of [row.taxCode, row.fullName, row.shortName]) {
      fireEvent.click(screen.getByRole("button", { name }));
      expect(await screen.findByRole("dialog", { name: "Hồ sơ đối tác" })).toBeTruthy();
      expect(await screen.findByRole("button", { name: "Sao chép MST " + row.taxCode })).toBeTruthy();
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    }
    const legacy = screen.getByRole("button", { name: missing.name });
    expect(legacy.title).toBe("Bổ sung tên khai báo");
    fireEvent.click(legacy);
    expect(new URLSearchParams(location.search).get("hqNames")).toBe(missing.name);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("chọn đúng tên hồ sơ MST khi công ty và đại lý trùng mã nhưng tên khác", async () => {
    const onSaved = vi.fn();
    render(<NewCustomerDialog items={[{ ...agency, taxCode: company.taxCode }, company]} onSaved={onSaved} />);
    fireEvent.change(screen.getByLabelText("Mã số thuế"), { target: { value: company.taxCode } });
    fireEvent.click(screen.getByRole("button", { name: "Dùng hồ sơ đã có" }));
    expect(onSaved).toHaveBeenCalledWith(company);
    expect(requestV4Json).not.toHaveBeenCalled();
  });
});

describe("Phiếu dịch vụ", () => {
  it("đối tác trên phiếu xét lại vai trò khi đổi ngày nhưng giữ tên và mã cũ nếu quay lại ngày đã lưu", async () => {
    const revised = { ...agency, name: "Đông Á", kind: "company", id: "mst:" + agency.taxCode };
    requestV4Json.mockResolvedValueOnce({ items: [{ ...agency, taxCode: "2222333344", name: "Đại lý khác" }, revised] });
    const onSubmit = vi.fn();
    render(<SlipFormPanel {...props} slip={saved} onSubmit={onSubmit} />);
    expect(screen.getByText(agency.name)).toBeTruthy();
    expect(requestV4Json).not.toHaveBeenCalled();
    const day = screen.getByLabelText("Ngày làm dịch vụ");
    fireEvent.change(day, { target: { value: "14/12/2026" } });
    expect(await screen.findByText(revised.name)).toBeTruthy();
    expect(screen.getByText(/Doanh nghiệp · 0123456789/)).toBeTruthy();
    fireEvent.change(day, { target: { value: "13/12/2026" } });
    expect(screen.getByText(agency.name)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Lưu phiếu" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      customerId: agency.id, serviceDate: "2026-12-13",
    }), saved));
  });

  it("đối tác trên phiếu tìm được theo tên đầy đủ và tên ngắn, dùng ngày dịch vụ và mã MST của đại lý", async () => {
    const partner = { ...agency, id: "mst:" + agency.taxCode, name: "LX PANTOS", shortName: "LXP", fullName: "CÔNG TY TNHH LX PANTOS VIỆT NAM", service: true };
    requestV4Json.mockResolvedValue({ items: [partner, { ...company, role: "via_agency", kind: "service" }, missing] });
    const onSubmit = vi.fn();
    render(<SlipFormPanel {...props} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Hỗ trợ" }));
    fireEvent.click(screen.getByRole("radio", { name: /Thông quan/ }));
    fireEvent.click(screen.getByRole("button", { name: "Chọn bên thuê" }));
    expect(await screen.findByText(/Đối tác dịch vụ/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Công ty Đông An.*Khách qua đại lý/ })).toBeTruthy();
    expect(requestV4Json).toHaveBeenCalledWith("GET", "/api/v4/kpi-adjustments/customers?date=2026-12-17");
    fireEvent.change(screen.getByLabelText("Ngày làm dịch vụ"), { target: { value: "12/12/2026" } });
    const search = screen.getByLabelText("Tìm bên thuê");
    fireEvent.change(search, { target: { value: "viet nam" } });
    expect(await screen.findByRole("button", { name: /LX PANTOS.*Đại lý thuê Golden/ })).toBeTruthy();
    expect(requestV4Json).toHaveBeenLastCalledWith("GET", "/api/v4/kpi-adjustments/customers?date=2026-12-12");
    fireEvent.change(search, { target: { value: "lxp" } });
    fireEvent.click(screen.getByRole("button", { name: /LX PANTOS/ }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu phiếu" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      customerId: partner.id, serviceDate: "2026-12-12",
    }), null));
  });

  it("đối tác trên phiếu ưu tiên khách của đại lý trước giới hạn 20 dòng, vẫn tìm được khách khác khi đổi ngày", async () => {
    const others = Array.from({ length: 24 }, (_, i) => ({
      ...company, id: "mst:10000000" + (10 + i), taxCode: "10000000" + (10 + i), name: "Đơn vị " + i,
    }));
    const client = { ...company, role: "via_agency", agencyTaxCodes: ["1111111111", agency.taxCode] };
    others[22].agencyTaxCodes = [agency.taxCode];
    requestV4Json.mockResolvedValueOnce({ items: [...others, client] }).mockResolvedValueOnce({ items: others });
    render(<SlipFormPanel {...props} slip={saved} />);
    fireEvent.click(screen.getByRole("button", { name: "Chọn doanh nghiệp được phục vụ" }));
    const first = await screen.findByRole("button", { name: /Công ty Đông An.*Khách của đại lý/ });
    expect(screen.getAllByRole("button", { name: /Công ty Đông An|Đơn vị/ })[0]).toBe(first);
    expect(screen.getAllByRole("button", { name: /Đơn vị/ })[0]).toBe(screen.getByRole("button", { name: /Đơn vị 22.*Liên kết HQ cũ/ }));
    expect(requestV4Json).toHaveBeenCalledWith("GET", "/api/v4/kpi-adjustments/customers?date=2026-12-13");
    fireEvent.change(screen.getByLabelText("Ngày làm dịch vụ"), { target: { value: "14/12/2026" } });
    expect(await screen.findByRole("button", { name: /Đơn vị 0/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Công ty Đông An/ })).toBeNull();
    expect(requestV4Json).toHaveBeenLastCalledWith("GET", "/api/v4/kpi-adjustments/customers?date=2026-12-14");
    fireEvent.change(screen.getByLabelText("Tìm doanh nghiệp được phục vụ"), { target: { value: "Đơn vị 23" } });
    expect(screen.getByRole("button", { name: /Đơn vị 23/ })).toBeTruthy();
    expect(screen.getByText(agency.name)).toBeTruthy();
  });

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
    requestV4Json.mockResolvedValueOnce({ taxCode: item.taxCode, name: item.name, today: props.today });
    fireEvent.change(screen.getByLabelText("Mã số thuế"), { target: { value: "0001234567-003" } });
    fireEvent.change(screen.getByLabelText("Tên doanh nghiệp"), { target: { value: item.name } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu khách dịch vụ" }));
    expect(await screen.findByText(item.name)).toBeTruthy();
    expect(requestV4Json).toHaveBeenLastCalledWith("POST", "/api/v4/mst-roles/partners", {
      name: item.name, taxCode: item.taxCode, role: "direct", opensDeclarations: false, handlesServices: true,
    });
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
    expect(record["Bên thuê Golden"]).toBe(agency.name);
    expect(record["Vai trò bên thuê"]).toBe("Đại lý thuê Golden");
    expect(record["Ngày làm dịch vụ"]).toBe("13/12/2026");
    const [imported] = sheetRowsToImportRows([Object.keys(record), Object.values(record)]);
    expect(imported).toMatchObject({ customerId: agency.id, serviceDate: "2026-12-13" });
    const { customerRows, dataRows } = buildServiceTemplate(props.types, customers);
    expect(customerRows).toHaveLength(3);
    expect(customerRows[0]).toContain("Bên thuê Golden");
    expect(dataRows[0]).toContain("Mã bên thuê");
    expect(dataRows[0]).toContain("Ngày làm dịch vụ");
    expect(sheetRowsToImportRows([dataRows[0], ["An", "Thông quan", "12/2026", "", "1", "", "", "", "0001234567", "9/12/2026"]])[0])
      .toMatchObject({ customerId: "0001234567", serviceDate: "2026-12-09" });
  });

  it("xem trước Excel đối chiếu tên bên thuê và tên doanh nghiệp được phục vụ từ máy chủ theo ngày của từng dòng", async () => {
    const { dataRows } = buildServiceTemplate(props.types, customers);
    const sheets = [dataRows[0], ["An", "Thông quan", "12/2026", "", "1", "", "", "", agency.id, "9/12/2026", company.taxCode]];
    loadXlsx.mockResolvedValueOnce({
      read: () => ({ SheetNames: ["Sheet1"], Sheets: { Sheet1: {} } }),
      utils: { sheet_to_json: () => sheets },
    });
    const onPreview = vi.fn().mockResolvedValue({
      valid: 1, invalid: 0,
      rows: [{ row: 2, ok: true, fields: { customerName: agency.name, beneficiaryName: company.name } }],
    });
    render(<ImportSlipsDialog open onPreview={onPreview} />);
    fireEvent.change(document.querySelector('input[type="file"]'), {
      target: { files: [{ name: "test.xlsx", arrayBuffer: async () => new ArrayBuffer(0) }] },
    });
    expect(await screen.findByText(/Bên thuê Golden.*Đại lý Thắng.*09\/12\/2026/)).toBeTruthy();
    expect(screen.getByText(/Doanh nghiệp được phục vụ.*Công ty Đông An/)).toBeTruthy();
    expect(onPreview).toHaveBeenCalledWith([expect.objectContaining({
      customerId: agency.id, beneficiaryTaxCode: company.taxCode, serviceDate: "2026-12-09",
    })]);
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
