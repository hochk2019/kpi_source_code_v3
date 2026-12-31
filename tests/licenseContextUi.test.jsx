import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import DeclKpiTab from "@/components/declarations/DeclKpiTab.jsx";
import DeclDetailOverview from "@/components/declarations/DeclDetailOverview.jsx";
import DeclTable from "@/components/declarations/DeclTable.jsx";
import { declRowView } from "@/components/declarations/model/rowView.js";
import { rowToExportCells } from "@/components/declarations/exportDeclarations.js";
import MstRoleSection from "@/components/mst-roles/MstRoleSection.jsx";
import { requestV4Json } from "@/lib/v4WriteRequest.js";
import { DEFAULT_RULES } from "../packages/domain/src/reportingKpiComputation.js";

const mst = "0104498189";
const agency = { taxCode: "0103440965", name: "G&B" };
const today = "2026-12-30";
const pairing = {
  taxCode: mst, scope: "agency", agencyTaxCode: agency.taxCode, agencyName: agency.name,
  from: "2026-12-01", to: today, codes: ["CZ02"], action: "include", reason: "Golden xin giấy phép",
};
const rules = {
  ...DEFAULT_RULES,
  license: {
    defaultPoints: 2, codePoints: [{ code: "CZ02", points: 5 }],
    exclude: { codes: ["HDGC"], agencies: [{ agency: "G&B", taxCode: agency.taxCode, codes: ["CZ02", "CZ05"] }] },
    exceptions: [pairing, { ...pairing, from: "2026-10-01", to: "2026-10-30", codes: ["OLD"] }],
  },
};
const row = {
  so_tk: "30933642290", so_tk_full: "309336422901", mst, declared_at: today,
  customs_type_code: "A11", payerState: "pending", payerCandidates: [agency], allowDirect: true,
  licenseSourceCodes: ["CZ02", "CZ05", "HDGC"], licenseCodes: ["CZ02"],
  licenseExcludedCodes: ["HDGC", "CZ05"], license_count: 1, licenseReconciled: true,
};

vi.mock("@/lib/v4WriteRequest.js", () => ({ requestV4Json: vi.fn() }));
vi.mock("@/components/declarations/useKpiRuleContext.js", () => ({
  useKpiRuleContext: () => ({ timeline: [], fallback: rules, today }),
}));
afterEach(cleanup);

describe("Tờ khai và hồ sơ MST cùng đọc chính sách giấy phép", () => {
  it("giải thích từng mã, giữ số tờ đủ 12 chữ số khi mở quy tắc", () => {
    render(<DeclKpiTab row={row} canEditRules />);
    const section = screen.getByRole("region", { name: "Chi tiết giấy phép" });
    expect(section.textContent).toMatch(/CZ02.*5 điểm/);
    expect(section.textContent).toMatch(/CZ05.*Chờ xác nhận/);
    expect(section.textContent).toMatch(/HDGC.*Loại trừ chung/);
    expect(screen.getByRole("link", { name: /Ngoại lệ cho tờ này/ }).getAttribute("href"))
      .toBe("/?section=performance&tab=rules&licenseMst=0104498189&licenseDecl=309336422901&licenseDay=2026-12-30");
  });

  it("giữ kết quả đã lưu, không mở đường sửa khi chỉ xem", () => {
    render(<DeclKpiTab row={{ ...row, reviewed: true, payerState: "agency", payerTaxCode: agency.taxCode,
      licenseCodes: [], license_count: 0 }} isGuest />);
    expect(screen.getByText(/Theo kết quả đối chiếu đã lưu/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Ngoại lệ cho tờ này/ })).toBeNull();
  });

  it("giấy phép chỉnh tay không chấm lại điểm theo mã nguồn", () => {
    render(<DeclKpiTab row={{ ...row, licenseManualCount: 1, licenseRuleStamp: "manual" }} />);
    expect(screen.getByText(/Tính theo số lượng đã chỉnh tay/)).toBeTruthy();
    expect(screen.queryByText("5 điểm")).toBeNull();
    expect(screen.queryByText("Chờ xác nhận")).toBeNull();
  });

  it("chỉ gạch mã loại trừ, mở xác nhận bên thuê đúng tờ đang xem", () => {
    render(<DeclDetailOverview row={row} onEditAgency={vi.fn()} />);
    expect(screen.getByText("HDGC").tagName).toBe("S");
    expect(screen.getByText("CZ05").tagName).not.toBe("S");
    expect(screen.getByRole("link", { name: "Xác nhận bên thuê" }).getAttribute("href")).toContain("payerNo=30933642290");
  });

  it("đánh dấu KPI còn chờ bên thuê trên bảng", () => {
    const view = declRowView(row, rules);
    render(<DeclTable total={1} rows={[{ ...view, points: 1 }]} />);
    expect(screen.getByText("KPI tạm tính").title).toContain("CZ05");
    const cells = rowToExportCells(row, () => 1, () => view);
    expect(cells[9]).toBe("CZ02");
    expect(cells[17]).toContain("CZ05");
  });

  it("không dùng mã gốc để điền lại hàng đã chỉnh về 0", () => {
    const manual = { ...row, license_count: 0, licenseRuleStamp: "manual", licenseManualCount: 0 };
    const view = declRowView(manual, rules);
    expect(view.licenseCount).toBe(0);
    expect(view.licenseCodes).toEqual([]);
    expect(view.pendingLicenseCodes).toEqual([]);
  });

  it.each([[mst, "Khách", /G&B/], [agency.taxCode, "Đại lý", /0104498189/]])(
    "hồ sơ %s chỉ hiển thị ngoại lệ đúng hạn, biết cặp khách và đại lý",
    async (taxCode, company, partner) => {
      const current = { role: taxCode === mst ? "via_agency" : "agency", agencyTaxCode: agency.taxCode,
        agencyName: agency.name, effectiveFrom: today, opensDeclarations: true };
      requestV4Json.mockResolvedValueOnce({ current, history: [], today, taxCode, agencies: [agency] })
        .mockResolvedValue({ clients: [] });
      render(<MstRoleSection mst={taxCode} company={company} />);
      const exceptions = await screen.findByRole("region", { name: "Ngoại lệ giấy phép" });
      expect(exceptions.textContent).toMatch(partner);
      expect(exceptions.textContent).toContain("CZ02");
      expect(exceptions.textContent).toContain("30/12/2026");
      expect(exceptions.textContent).not.toContain("OLD");
    },
  );
});
