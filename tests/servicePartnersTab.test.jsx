import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { requestV4Json } from "@/lib/v4WriteRequest.js";
import MstHqContainer from "@/components/MstHqContainer";

const workbook = vi.hoisted(() => ({
  utils: { book_new: vi.fn(), json_to_sheet: vi.fn(() => ({})), book_append_sheet: vi.fn() },
  writeFile: vi.fn(),
}));
vi.mock("@/lib/loadXlsx.js", () => ({ loadXlsx: () => Promise.resolve(workbook) }));
vi.mock("@/lib/v4WriteRequest.js", () => ({ requestV4Json: vi.fn() }));
vi.mock("@/components/layout/PageLayout", () => ({ PageLayout: ({ children }) => <div>{children}</div> }));
vi.mock("@/components/hq-agency-catalog/HqAgencyCatalogTab.jsx", () => ({
  default: ({ canEdit, initialQuery }) => <p>Danh mục HQ {canEdit ? "sửa" : "xem"} {initialQuery}</p>,
}));

const lx = { id: "mst:0310226744", name: "LX PANTOS", taxCode: "0310226744", kind: "agency",
  role: "agency", opensDeclarations: false, handlesServices: true };
const fcl = { id: "agency:1", name: "FCL", taxCode: "0110161401", shortName: "FCL", fullName: "FC LOGISTICS", companyName: "Giao nhận",
  kind: "agency", agencyId: "1" };
const child = { id: "mst:2300944637", taxCode: "2300944637", name: "JAEYOUNG", kind: "company",
  role: "via_agency", agencyTaxCodes: [lx.taxCode, fcl.taxCode] };
const direct = { id: "mst:2301158516", name: "DONGJIE", taxCode: "2301158516", kind: "company",
  role: "direct", opensDeclarations: true, handlesServices: true, service: true, agencyTaxCodes: [lx.taxCode] };
const retail = { id: "mst:0112345678", name: "Đông An", taxCode: "0112345678", kind: "service",
  role: "direct", opensDeclarations: false, handlesServices: true, service: true };
const viaService = { ...child, taxCode: "0000000111", id: "mst:0000000111", kind: "service",
  name: "Khách lẻ qua đại lý", agencyTaxCodes: [fcl.taxCode], opensDeclarations: false };
const items = [lx, fcl, { ...fcl, id: "mst:" + fcl.taxCode, kind: "company" }, direct, child, retail, viaService,
  { id: "agency:2", taxCode: "", name: "Thiếu MST", kind: "agency" },
  { id: "unlisted:3", taxCode: "", name: "Chưa vào danh mục", kind: "unlisted" }];
const mount = (params = "hq", props = {}) => {
  window.history.replaceState({}, "", "/?section=operations&tab=mst-hq&mstTab=" + params);
  render(<MstHqContainer currentUser={{ username: "admin" }} {...props} />);
};

beforeEach(() => {
  vi.clearAllMocks();
  requestV4Json.mockReset().mockImplementation(async (_method, path) => path.endsWith("/partner-links")
    ? { counts: { [lx.taxCode]: 1, [fcl.taxCode]: 2 }, volumes: { [fcl.taxCode]: 13 }, conflicts: [] }
    : { items, canManage: true });
});
afterEach(() => { cleanup(); window.history.replaceState({}, "", "/"); });

describe("Đối tác dịch vụ", () => {
  it("đối chiếu hai nguồn và chỉ ghi nhận sau xác nhận lần hai", async () => {
    requestV4Json.mockResolvedValueOnce({ items, canManage: true })
      .mockResolvedValueOnce({ counts: {}, volumes: {}, canManage: true,
        conflicts: [{ ...direct, legacyNames: ["FCL", "FCL"], legacyCodes: [fcl.taxCode, ""], currentNames: ["Khách trực tiếp"], signature: "rev" }] });
    mount("hq&partnerReview=1");
    expect(await screen.findByText("HQ cũ · FCL (0110161401), FCL (chưa có MST)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Giữ vai trò hiện tại" }));
    expect(requestV4Json).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận giữ vai trò" }));
    await screen.findByText("Không còn quan hệ cần đối chiếu.");
    expect(requestV4Json).toHaveBeenCalledWith("POST", "/api/v4/mst-roles/" + direct.taxCode + "/review-links", { signature: "rev" });
  });
  it("cho phép quản trị tài khoản thêm đối tác khi máy chủ cho phép, giữ quyền HQ riêng", async () => {
    mount("hq", { currentUser: { permissions: { accountManage: true } }, canManageMst: false, canManageHq: false });
    expect(await screen.findByRole("button", { name: "Thêm đối tác" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Công cụ" }));
    fireEvent.click(screen.getByRole("button", { name: "Tên và liên kết HQ" }));
    expect(screen.getByText("Danh mục HQ xem")).toBeTruthy();
  });

  it("hiện đại lý chỉ có vai trò, mỗi MST một dòng và chỉ tính khách qua đại lý", async () => {
    mount();
    const row = (await screen.findByText(lx.name)).closest("tr");
    expect(within(row).getByText("Đại lý thuê Golden")).toBeTruthy();
    expect(within(row).getByText("Chỉ dịch vụ")).toBeTruthy();
    expect(within(row).getByText("1")).toBeTruthy();
    expect(screen.getAllByText(fcl.taxCode)).toHaveLength(1);
    expect(screen.queryByText(child.name)).toBeNull();
    expect(screen.queryByText(viaService.name)).toBeNull();
    expect(screen.queryByText(direct.name)).toBeNull();
    expect(screen.queryByRole("tab", { name: "Khách dịch vụ" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Chưa phân loại/ }));
    expect(screen.getByText("Thiếu MST")).toBeTruthy();
    expect(screen.getByText("Chưa vào danh mục")).toBeTruthy();
    expect(screen.queryByText(lx.name)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Đại lý/ }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "giao nhan" } });
    expect(screen.getByText(fcl.taxCode)).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "fc logistics" } });
    expect(screen.getByText(fcl.taxCode)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
    await waitFor(() => expect(workbook.writeFile).toHaveBeenCalledTimes(1));
    expect(workbook.utils.json_to_sheet.mock.calls[0][0]).toEqual([
      expect.objectContaining({ MST: fcl.taxCode, "Tên viết tắt": "FCL", "Khách qua đại lý": 2 }),
    ]);
  });

  it("liên kết khách cũ mở bộ lọc khách lẻ, quyền sửa HQ độc lập với sửa MST", async () => {
    mount("customers", { canManageMst: false, canManageHq: true });
    expect(await screen.findByText(retail.name)).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Đối tác dịch vụ" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText(lx.name)).toBeNull();
    expect(screen.queryByText(viaService.name)).toBeNull();
    expect(screen.queryByRole("button", { name: "Thêm đối tác" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Công cụ" }));
    fireEvent.click(screen.getByRole("button", { name: "Tên và liên kết HQ" }));
    expect(screen.getByText("Danh mục HQ sửa")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Về danh sách đối tác" }));
    expect(await screen.findByText(retail.name)).toBeTruthy();
  });

  it("liên kết tạo tên HQ mở thẳng công cụ và giữ quyền HQ", () => {
    mount("hq&agency=new", { canManageHq: false });
    expect(screen.getByText("Danh mục HQ xem")).toBeTruthy();
    expect(requestV4Json).not.toHaveBeenCalled();
  });

  it("thêm đại lý chỉ dịch vụ một lần rồi tải lại dữ liệu, trùng MST thì mở hồ sơ", async () => {
    requestV4Json.mockResolvedValueOnce({ items: [direct], canManage: true });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Thêm đối tác" }));
    const mst = screen.getByLabelText("Mã số thuế");
    fireEvent.change(mst, { target: { value: direct.taxCode } });
    expect(screen.getByRole("button", { name: "Mở hồ sơ đã có" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Lưu đối tác" })).toBeNull();
    fireEvent.change(mst, { target: { value: lx.taxCode } });
    fireEvent.change(screen.getByLabelText("Tên doanh nghiệp"), { target: { value: lx.name } });
    fireEvent.change(screen.getByLabelText("Vai trò"), { target: { value: "agency" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Dịch vụ khác" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu đối tác" }));
    expect(screen.getByRole("alert").textContent).toContain("ít nhất một công việc");
    expect(requestV4Json).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("checkbox", { name: "Dịch vụ khác" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu đối tác" }));
    expect(await screen.findByText(lx.name)).toBeTruthy();
    expect(requestV4Json).toHaveBeenNthCalledWith(3, "POST", "/api/v4/mst-roles/partners", {
      taxCode: lx.taxCode, name: lx.name, role: "agency", handlesServices: true, opensDeclarations: false,
    });
    expect(requestV4Json).toHaveBeenCalledTimes(5);
  });

  it("tạo khách lẻ luôn dùng phạm vi chỉ dịch vụ dù vừa đổi từ đại lý", async () => {
    requestV4Json.mockResolvedValueOnce({ items: [], canManage: true });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Thêm đối tác" }));
    fireEvent.change(screen.getByLabelText("Mã số thuế"), { target: { value: retail.taxCode } });
    fireEvent.change(screen.getByLabelText("Tên doanh nghiệp"), { target: { value: retail.name } });
    fireEvent.change(screen.getByLabelText("Vai trò"), { target: { value: "agency" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Mở tờ khai" }));
    fireEvent.change(screen.getByLabelText("Vai trò"), { target: { value: "direct" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu đối tác" }));
    expect(await screen.findByText(retail.name)).toBeTruthy();
    expect(requestV4Json).toHaveBeenNthCalledWith(3, "POST", "/api/v4/mst-roles/partners", {
      taxCode: retail.taxCode, name: retail.name, role: "direct", handlesServices: true, opensDeclarations: false,
    });
  });

  it("mở hồ sơ trùng MST và cập nhật danh mục sau khi sửa vai trò", async () => {
    const data = { taxCode: direct.taxCode, today: "2026-12-30", history: [], agencies: [], current: null, canManage: true };
    const current = { ...retail, effectiveFrom: data.today, revision: "1" };
    let saved = false;
    requestV4Json.mockImplementation(async (method, path) => {
      if (path.endsWith("/customers")) return {
        items: [saved ? { ...direct, kind: "service", opensDeclarations: false } : direct],
        canManage: true,
      };
      if (path.endsWith("/partner-links")) return { counts: {}, volumes: {}, conflicts: [] };
      if (path.endsWith("/insights")) return { m0: 0, m1: 0, d90: 0 };
      if (method === "PUT") {
        saved = true;
        return { ...data, current, history: [current] };
      }
      return data;
    });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Thêm đối tác" }));
    fireEvent.change(screen.getByLabelText("Mã số thuế"), { target: { value: direct.taxCode } });
    fireEvent.click(screen.getByRole("button", { name: "Mở hồ sơ đã có" }));
    fireEvent.click(await screen.findByRole("button", { name: "Sửa vai trò" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Mở tờ khai" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu vai trò" }));
    expect(await screen.findByText(/Đã lưu vai trò/)).toBeTruthy();
    expect(requestV4Json.mock.calls.filter(([method, path]) =>
      method === "GET" && path === "/api/v4/kpi-adjustments/customers")).toHaveLength(2);
    expect(within(await screen.findByRole("table", { name: "Danh sách đối tác", hidden: true })).getByText(direct.name)).toBeTruthy();
  });
});
