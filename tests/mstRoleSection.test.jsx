import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { requestV4Json } from "@/lib/v4WriteRequest.js";
import MstRoleSection from "@/components/mst-roles/MstRoleSection.jsx";
import ServiceCustomersTab from "@/components/service-customers/ServiceCustomersTab.jsx";
import MstRoleProfileDialog from "@/components/mst-roles/MstRoleProfileDialog.jsx";

vi.mock("@/lib/v4WriteRequest.js", () => ({ requestV4Json: vi.fn() }));

const mst = "2300944637";
const agency = { taxCode: "0110161401", name: "FCL" };
const today = "2026-12-27";
const url = "/api/v4/mst-roles/" + mst;
const previous = {
  revision: "4", role: "direct", agencyTaxCode: null, agencyName: null,
  opensDeclarations: true, handlesServices: true, effectiveFrom: today,
  changedBy: "admin", changedAt: "2026-12-27T01:00:00.000Z",
};
const next = {
  ...previous, revision: "5", role: "via_agency", agencyTaxCode: agency.taxCode, agencyName: agency.name,
  effectiveFrom: "2026-12-28",
};
const data = { taxCode: mst, today, canManage: true, current: previous, history: [previous], agencies: [agency] };

beforeEach(() => { requestV4Json.mockReset().mockResolvedValue(data); });
afterEach(cleanup);

describe("Vai trò MST", () => {
  it("đổi tên và xóa tên viết tắt theo phiên bản riêng, giữ tên HQ", async () => {
    const profile = { ...data, fullName: "Tên cũ", shortName: "ABC", nameRevision: "2", hqLabel: "HQ1" };
    requestV4Json.mockResolvedValueOnce(profile).mockResolvedValueOnce({ ...profile, fullName: "Tên mới", shortName: "" });
    render(<MstRoleSection mst={mst} company="Tên cũ" />);
    fireEvent.click(await screen.findByRole("button", { name: "Sửa tên" }));
    expect(screen.queryByRole("button", { name: "Sửa vai trò" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Tên doanh nghiệp"), { target: { value: "Tên mới" } });
    fireEvent.change(screen.getByLabelText(/Tên viết tắt/), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu tên" }));
    await screen.findByText("Đã lưu tên.");
    expect(requestV4Json).toHaveBeenLastCalledWith("PUT", url + "/names", { fullName: "Tên mới", shortName: "", expectedRevision: "2" });
    expect(screen.getByText(/Tên HQ dùng cho KPI · HQ1/)).toBeTruthy();
  });
  it("không mở liên kết HQ chưa có hồ sơ và hướng dẫn bổ sung MST", async () => {
    requestV4Json.mockResolvedValueOnce({ ...data, isAgency: true, current: null, history: [] })
      .mockResolvedValueOnce({ includesLegacy: true, items: [{ name: "Khách HQ", taxCode: "1234567890", hasProfile: false, source: "legacy", d90: 0 }] });
    render(<MstRoleSection mst={mst} company="Đại lý" onOpenProfile={vi.fn()} />);
    await screen.findByText(/Chưa có hồ sơ · bổ sung ở Gán MST/);
    expect(screen.queryByRole("button", { name: "Khách HQ" })).toBeNull();
  });

  it("nêu rõ nguồn đại lý cũ khi hồ sơ chưa lưu vai trò", async () => {
    requestV4Json.mockResolvedValueOnce({ ...data, current: null, history: [], isAgency: true })
      .mockResolvedValueOnce({ items: [] });
    render(<MstRoleSection mst={mst} company="Đại lý cũ" />);
    expect(await screen.findByText(/Đại lý theo danh mục HQ/)).toBeTruthy();
  });

  it("lưu đồng thời trực tiếp, FCL mặc định và JNB", async () => {
    const jnb = { taxCode: "0110161402", name: "JNB" };
    requestV4Json.mockResolvedValue({ ...data, agencies: [agency, jnb] });
    render(<MstRoleSection mst={mst} company="Khách mẫu" />);
    fireEvent.click(await screen.findByRole("button", { name: "Sửa vai trò" }));
    fireEvent.change(screen.getByLabelText("Vai trò"), { target: { value: "via_agency" } });
    fireEvent.change(screen.getByLabelText("Đại lý thuê Golden"), { target: { value: agency.taxCode } });
    fireEvent.change(screen.getByLabelText("Thêm đại lý"), { target: { value: jnb.taxCode } });
    fireEvent.click(screen.getByLabelText("Cũng làm trực tiếp với Golden"));
    fireEvent.click(screen.getByRole("button", { name: "Lưu vai trò" }));
    await waitFor(() => expect(requestV4Json).toHaveBeenCalledWith("PUT", url, expect.objectContaining({
      agencyTaxCode: agency.taxCode, additionalAgencyTaxCodes: [jnb.taxCode], allowDirect: true,
    })));
  });
  it("lưu vai trò từ ngày được chọn và hiện vai trò dự kiến, giữ thông tin đang áp dụng", async () => {
    render(<MstRoleSection mst={mst} company="JAEYOUNG VINA" opensDeclarations />);
    fireEvent.click(await screen.findByRole("button", { name: "Sửa vai trò" }));
    const editPanel = screen.getByRole("form", { name: "Sửa vai trò MST" });
    fireEvent.change(within(editPanel).getByLabelText("Vai trò"), { target: { value: "via_agency" } });
    fireEvent.change(within(editPanel).getByLabelText("Đại lý thuê Golden"), { target: { value: agency.taxCode } });
    requestV4Json.mockResolvedValueOnce({ agencies: [agency] });
    fireEvent.change(within(editPanel).getByLabelText("Hiệu lực từ ngày"), { target: { value: "28/12/2026" } });
    await within(editPanel).findByRole("option", { name: "FCL (" + agency.taxCode + ")" });
    requestV4Json.mockResolvedValueOnce({ ...data, history: [next, previous], canReviewPayers: true });
    fireEvent.click(within(editPanel).getByRole("button", { name: "Lưu vai trò" }));
    await waitFor(() => expect(requestV4Json).toHaveBeenLastCalledWith("PUT", url, {
      role: "via_agency", agencyTaxCode: agency.taxCode, opensDeclarations: true, handlesServices: true,
      effectiveFrom: "2026-12-28", expectedRevision: "4",
    }));
    expect(await screen.findByText(/đã lưu vai trò từ ngày 28\/12\/2026/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Rà soát đại lý" }).getAttribute("href")).toContain("payers=1&payerMst=" + mst);
    expect(screen.getByText("Chờ hiệu lực")).toBeTruthy();
    expect(screen.getAllByText("Khách trực tiếp")).toHaveLength(2);
  });

  it("đợi danh sách đại lý hiệu lực đúng ngày và bỏ kết quả của ngày tra trước", async () => {
    const futureAgency = { taxCode: "0110161402", name: "Đại lý ngày mai" };
    render(<MstRoleSection mst={mst} company="JAEYOUNG VINA" />);
    fireEvent.click(await screen.findByRole("button", { name: "Sửa vai trò" }));
    fireEvent.change(screen.getByLabelText("Vai trò"), { target: { value: "via_agency" } });
    fireEvent.change(screen.getByLabelText("Đại lý thuê Golden"), { target: { value: agency.taxCode } });
    expect(requestV4Json).toHaveBeenCalledTimes(1);
    let resolveOld;
    requestV4Json.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }));
    fireEvent.change(screen.getByLabelText("Hiệu lực từ ngày"), { target: { value: "28/12/2026" } });
    expect(requestV4Json).toHaveBeenLastCalledWith("GET", url + "/agencies?date=2026-12-28");
    expect(screen.getByRole("button", { name: "Lưu vai trò" }).disabled).toBe(true);
    requestV4Json.mockResolvedValueOnce({ agencies: [futureAgency] });
    fireEvent.change(screen.getByLabelText("Hiệu lực từ ngày"), { target: { value: "29/12/2026" } });
    await screen.findByRole("option", { name: /Đại lý ngày mai/ });
    await act(async () => resolveOld({ agencies: [agency] }));
    expect(screen.queryByRole("option", { name: /FCL/ })).toBeNull();
    expect(screen.getByLabelText("Đại lý thuê Golden").value).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Lưu vai trò" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Chọn đại lý thuê Golden.");
    expect(requestV4Json.mock.calls.every(([method]) => method === "GET")).toBe(true);
  });

  it("cho tải lại danh sách đại lý khi tra theo ngày thất bại", async () => {
    render(<MstRoleSection mst={mst} company="JAEYOUNG VINA" />);
    fireEvent.click(await screen.findByRole("button", { name: "Sửa vai trò" }));
    fireEvent.change(screen.getByLabelText("Vai trò"), { target: { value: "via_agency" } });
    requestV4Json.mockRejectedValueOnce(new Error("Kết nối gián đoạn"));
    fireEvent.change(screen.getByLabelText("Hiệu lực từ ngày"), { target: { value: "28/12/2026" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Kết nối gián đoạn");
    requestV4Json.mockResolvedValueOnce({ agencies: [agency] });
    fireEvent.click(screen.getByRole("button", { name: "Tải lại đại lý" }));
    expect(await screen.findByRole("option", { name: /FCL/ })).toBeTruthy();
    expect(requestV4Json).toHaveBeenLastCalledWith("GET", url + "/agencies?date=2026-12-28");
  });

  it("tài khoản chỉ xem đọc được vai trò nhưng thiếu nút sửa", async () => {
    requestV4Json.mockResolvedValueOnce({ ...data, canManage: false });
    render(<MstRoleSection mst={mst} company="JAEYOUNG VINA" />);
    expect(await screen.findByText("Quan hệ với Golden")).toBeTruthy();
    await screen.findByRole("table", { name: "Lịch sử vai trò" });
    expect(screen.queryByRole("button", { name: "Sửa vai trò" })).toBeNull();
  });

  it("khi dự kiến hiệu lực bị thay đổi ở nơi khác, báo lỗi và cho tải lại", async () => {
    render(<MstRoleSection mst={mst} company="JAEYOUNG VINA" />);
    fireEvent.click(await screen.findByRole("button", { name: "Sửa vai trò" }));
    requestV4Json.mockRejectedValueOnce(Object.assign(new Error("Vai trò vừa được thay đổi."), { status: 409, code: "stale_role" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu vai trò" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Vai trò vừa được thay đổi");
    requestV4Json.mockResolvedValueOnce({ ...data, current: next, history: [next, previous] });
    fireEvent.click(screen.getByRole("button", { name: "Tải lại vai trò" }));
    await waitFor(() => expect(requestV4Json).toHaveBeenLastCalledWith("GET", url));
    expect(await screen.findByRole("button", { name: "Sửa vai trò" })).toBeTruthy();
  });

  it("mở hồ sơ vai trò từ danh mục dù khách chỉ làm dịch vụ", async () => {
    requestV4Json.mockResolvedValueOnce({
      items: [{ id: "mst:" + mst, taxCode: mst, name: "JAEYOUNG VINA", kind: "service", service: true }],
      canManage: true,
    }).mockResolvedValueOnce({ counts: {}, volumes: {}, conflicts: [] }).mockResolvedValueOnce({ ...data, history: [], current: null });
    render(<ServiceCustomersTab canEdit />);
    expect(await screen.findByRole("columnheader", { name: "Vai trò" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Khách dịch vụ lẻ/ })).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: mst }));
    const dialog = await screen.findByRole("dialog", { name: "Hồ sơ đối tác" });
    expect(within(dialog).queryByRole("button", { name: "Đối tác tiếp theo" })).toBeNull();
    fireEvent.click(await within(dialog).findByRole("button", { name: "Sửa vai trò" }));
    expect(within(dialog).getByRole("checkbox", { name: "Mở tờ khai" }).checked).toBe(false);
    expect(within(dialog).getByRole("checkbox", { name: "Dịch vụ khác" }).checked).toBe(true);
  });

  it("chuyển theo kết quả tìm trên mọi trang, bỏ tên HQ chưa có hồ sơ và khóa chuyển khi sửa", async () => {
    const rows = Array.from({ length: 26 }, (_, i) => ({
      id: "mst:" + i, name: "Dịch vụ mẫu " + i, taxCode: String(1000000000 + i), kind: "service",
    }));
    requestV4Json.mockImplementation(async (method, path) => {
      if (path.endsWith("/customers")) return { items: [
        { id: "hq", name: "Mẫu HQ", kind: "unlisted" }, ...rows, { ...agency, kind: "agency" },
      ] };
      if (path.endsWith("/partner-links")) return { counts: {}, volumes: {}, conflicts: [] };
      if (path.endsWith("/insights")) return { m0: 2, m1: 1, d90: 5 };
      const item = rows.find(row => path.endsWith("/" + row.taxCode));
      if (!item) throw new Error("Không được mở dòng ngoài kết quả tìm");
      return { ...data, current: { ...previous, opensDeclarations: false }, taxCode: item.taxCode, fullName: item.name, shortName: "ABC", hqLabel: "ABC" };
    });
    const oldUrl = location.href;
    try {
      render(<ServiceCustomersTab canEdit />);
      fireEvent.change(await screen.findByLabelText("Tìm đối tác"), { target: { value: "mẫu" } });
      fireEvent.click(await screen.findByRole("button", { name: rows[0].name }));
      const dialog = within(await screen.findByRole("dialog", { name: "Hồ sơ đối tác" }));
      expect(await dialog.findByText(rows[0].name, { selector: "p" })).toBeTruthy();
      expect(dialog.getByText("1 / 26")).toBeTruthy();
      expect(dialog.getByText("Khách dịch vụ lẻ")).toBeTruthy();
      fireEvent.click(dialog.getByRole("button", { name: "Đối tác trước" }));
      expect(await dialog.findByText(rows[25].name, { selector: "p" })).toBeTruthy();
      expect(dialog.getByText("26 / 26")).toBeTruthy();
      fireEvent.click(dialog.getByRole("button", { name: "Đối tác tiếp theo" }));
      fireEvent.click(await dialog.findByRole("button", { name: "Sửa tên" }));
      expect(dialog.queryByRole("button", { name: "Đối tác tiếp theo" })).toBeNull();
      fireEvent.click(dialog.getByRole("button", { name: "Hủy" }));
      fireEvent.click(dialog.getByRole("button", { name: "Sửa vai trò" }));
      expect(dialog.queryByRole("button", { name: "Đối tác trước" })).toBeNull();
      fireEvent.click(dialog.getByRole("button", { name: "Hủy" }));
      expect(dialog.getByText("1 / 26")).toBeTruthy();
      expect(dialog.getByRole("tab", { name: "Tờ khai và dịch vụ", selected: true })).toBeTruthy();
      expect(await dialog.findByText("5 tờ")).toBeTruthy();
      fireEvent.mouseDown(dialog.getByRole("tab", { name: "Lịch sử" }), { button: 0 });
      expect(await dialog.findByRole("table", { name: "Lịch sử vai trò" })).toBeTruthy();
      expect(requestV4Json.mock.calls.every(([method]) => method === "GET")).toBe(true);
    } finally { window.history.replaceState({}, "", oldUrl); }
  });

  it("giữ bộ lọc khi xem khách, cập nhật danh sách đại lý sau khi đổi tên khách trong hồ sơ con", async () => {
    const root = { ...agency, kind: "agency", id: "hq" };
    let name = "Công ty Hoa";
    requestV4Json.mockImplementation(async (method, path, body) => {
      if (path.endsWith("/customers")) return { items: [root, { id: "2", name: "DV", taxCode: "0999111222", kind: "service" }] };
      if (path.endsWith("/partner-links")) return { counts: {}, volumes: {}, conflicts: [] };
      if (path.includes("/clients?")) return { includesLegacy: true, items: [{ taxCode: mst, name }] };
      if (path.endsWith(root.taxCode)) return { ...data, ...root, fullName: root.name, isAgency: true, current: null, canManage: false };
      if (path.endsWith("/insights")) return { m0: 0, m1: 0, d90: 0 };
      if (method === "PUT") name = body.fullName;
      return { ...data, fullName: name };
    });
    render(<ServiceCustomersTab canEdit />);
    fireEvent.click(await screen.findByRole("button", { name: root.taxCode }));
    const dialog = within(screen.getByRole("dialog", { name: "Hồ sơ đối tác" }));
    const searchLabel = "Tìm khách theo tên hoặc MST";
    fireEvent.change(await dialog.findByLabelText(searchLabel), { target: { value: "Hoa" } });
    expect(dialog.queryByRole("button", { name: "Sửa tên" })).toBeNull();
    fireEvent.click(await dialog.findByRole("button", { name }));
    expect(dialog.queryByRole("button", { name: "Đối tác trước" })).toBeNull();
    fireEvent.click(await dialog.findByRole("button", { name: "Về hồ sơ trước" }));
    expect(dialog.getByLabelText(searchLabel).value).toBe("Hoa");
    fireEvent.click(dialog.getByRole("button", { name }));
    fireEvent.click(await dialog.findByRole("button", { name: "Sửa tên" }));
    fireEvent.change(dialog.getByLabelText("Tên doanh nghiệp"), { target: { value: "Công ty Hoa Mới" } });
    fireEvent.click(dialog.getByRole("button", { name: "Lưu tên" }));
    fireEvent.click(await dialog.findByRole("button", { name: "Về hồ sơ trước" }));
    expect(await dialog.findByRole("button", { name: "Công ty Hoa Mới" })).toBeTruthy();
    expect(dialog.queryByRole("button", { name: "Công ty Hoa" })).toBeNull();
  });

  it("mở hồ sơ bên thuê và tra khách theo ngày trong cùng hộp thoại", async () => {
    const agencyUrl = "/api/v4/mst-roles/" + agency.taxCode;
    const agentRole = { ...previous, role: "agency" };
    const link = { ...next, effectiveFrom: today };
    const customer = { taxCode: mst, name: "JAEYOUNG VINA", effectiveFrom: today };
    requestV4Json.mockImplementation(async (_method, path) => {
      if (path === url) {
        return { ...data, name: customer.name, current: link, canManage: false, hqAgencies: ["Đại lý KPI"] };
      }
      if (path === agencyUrl) {
        return { ...data, taxCode: agency.taxCode, name: agency.name, isAgency: true, current: agentRole, canManage: false };
      }
      if (path === agencyUrl + "/clients?date=" + today) return { items: [customer] };
      if (path === agencyUrl + "/clients?date=2026-12-29") return { items: [] };
      throw new Error("Đường dẫn thử chưa có dữ liệu");
    });
    render(<MstRoleProfileDialog profile={customer} />);
    const dialog = screen.getByRole("dialog", { name: "Vai trò MST" });
    expect(await within(dialog).findByText("Đại lý gán theo cách cũ")).toBeTruthy();
    expect(within(dialog).getByText("Đại lý KPI")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "FCL" }));
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(await within(dialog).findByRole("button", { name: "JAEYOUNG VINA" })).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Xem khách vào ngày"), { target: { value: "29/12/2026" } });
    expect(await within(dialog).findByText("Chưa có khách qua đại lý vào ngày đã chọn.")).toBeTruthy();
    expect(requestV4Json).toHaveBeenLastCalledWith("GET", agencyUrl + "/clients?date=2026-12-29");
    fireEvent.change(within(dialog).getByLabelText("Xem khách vào ngày"), { target: { value: "27/12/2026" } });
    fireEvent.click(await within(dialog).findByRole("button", { name: "JAEYOUNG VINA" }));
    expect(await within(dialog).findByText("Đại lý KPI")).toBeTruthy();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Sửa vai trò" })).toBeNull();
  });

  it("chỉ đánh dấu chờ hiệu lực cho lần lưu mới nhất của cùng một ngày", async () => {
    requestV4Json.mockResolvedValueOnce({
      ...data, history: [{ ...next, revision: "6" }, next, previous],
    });
    render(<MstRoleSection mst={mst} company="JAEYOUNG VINA" />);
    expect(await screen.findByText("Đã thay thế")).toBeTruthy();
    expect(screen.getAllByText("Chờ hiệu lực")).toHaveLength(1);
  });

  it("báo lỗi ngay trong mục vai trò khi API trả dữ liệu không hợp lệ", async () => {
    requestV4Json.mockResolvedValueOnce({ items: [] });
    render(<MstRoleSection mst={mst} company="JAEYOUNG VINA" />);
    expect((await screen.findByRole("alert")).textContent).toContain("Không tải được vai trò MST");
    expect(screen.getByRole("button", { name: "Tải lại vai trò" })).toBeTruthy();
  });
});
