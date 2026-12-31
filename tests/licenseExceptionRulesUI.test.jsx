import React from "react";
import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within, waitFor } from "@testing-library/react";
import RuleLicenseSection from "@/components/rules-editor/RuleLicenseSection.jsx";
import RuleSetOverview from "@/components/rules-editor/RuleSetOverview.jsx";
import { diffRuleSets } from "@/components/rules-editor/model/ruleDiff.js";
import { buildRuleSetWorkbook } from "@/components/rules-editor/ruleSetWorkbook.js";
import { createRulesApi } from "@/lib/rulesApi.js";
import RuleImpactDialog from "@/components/rules-editor/RuleImpactDialog.jsx";
import { findRuleWarnings } from "@/components/rules-editor/model/ruleWarnings.js";
import useRulesTestWorkspace from "@/components/rules-editor/hooks/useRulesTestWorkspace.js";
import useRuleEditorCatalog from "@/components/rules-editor/hooks/useRuleEditorCatalog.js";
import * as ruleEditorApi from "@/lib/ruleEditorApi.js";
import RulesTestWorkspacePanel from "@/components/rules-editor/RulesTestWorkspacePanel.jsx";
import { DEFAULT_RULES } from "@/lib/rules.js";

vi.unmock("@/components/ui/dialog.tsx");

const exception = {
  taxCode: "0104498189", scope: "agency", agencyTaxCode: "0103440965", agencyName: "G&B",
  from: "2026-01-01", action: "include", codes: ["CZ02", "CZ05"], reason: "Golden xin giấy phép",
};
const license = {
  defaultPoints: 2, codePoints: [{ code: "CZ02", points: 5 }],
  exclude: { codes: ["HDGC"], agencies: [{ agency: "G&B", taxCode: "0103440965", codes: ["CZ02", "CZ05"] }] },
  exceptions: [exception],
};
const snapshot = { ...DEFAULT_RULES, license };
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Ngoại lệ giấy phép trên trang Quy tắc KPI", () => {
  it("gom điểm, mã loại trừ và ngoại lệ trong cùng mục Giấy phép ở chế độ xem", () => {
    render(<RuleSetOverview groups={{}} license={license} bonuses={{}} />);
    const section = within(screen.getByRole("region", { name: "Giấy phép", exact: true }));
    expect(section.getByText("Điểm mặc định")).toBeVisible();
    expect(section.getByText("HDGC")).toBeVisible();
    expect(section.getByRole("table", { name: "Điểm theo mã" })).toHaveTextContent("CZ02");
    expect(section.getByRole("table", { name: "Loại trừ theo đại lý" })).toHaveTextContent("G&B");
    expect(section.getByRole("table", { name: "Danh sách ngoại lệ giấy phép" })).toHaveTextContent("0104498189");
    expect(section.queryByRole("button", { name: "Thêm ngoại lệ" })).toBeNull();
  });

  it("hiện mã loại trừ từng đại lý và mở ngoại lệ từ cùng mục Giấy phép khi chỉnh sửa", () => {
    render(<RuleLicenseSection licenseConfig={{ ...license, exceptions: [] }} onLicenseChange={vi.fn()} />);
    const section = within(screen.getByRole("region", { name: "Giấy phép", exact: true }));
    const agencies = within(section.getByRole("table", { name: "Loại trừ theo đại lý" }));
    expect(agencies.getByText("CZ02, CZ05")).toBeVisible();
    expect(section.getByText("Chưa có ngoại lệ.")).toBeVisible();
    fireEvent.click(section.getByRole("button", { name: "Thêm ngoại lệ" }));
    expect(screen.getByRole("dialog", { name: "Thêm ngoại lệ giấy phép" })).toBeVisible();
  });

  it("mở ngoại lệ từ tờ khai cũ đúng một lần, dùng chính ngày khai",()=>{
    const here = window.location.href;
    try {
      window.history.replaceState(null,"","/?licenseMst=0104498189&licenseDecl=108079881450&licenseDay=2026-01-05");
      render(<RuleLicenseSection licenseConfig={license} onLicenseChange={vi.fn()} />);
      const dialog = within(screen.getByRole("dialog"));
      expect(dialog.getByLabelText("Số tờ khai")).toHaveValue("108079881450");
      expect(dialog.getByLabelText("MST doanh nghiệp")).toHaveValue("0104498189");
      fireEvent.click(dialog.getByText("Hủy"));
      expect(window.location.search).not.toContain("licenseMst");
    } finally { window.history.replaceState(null,"",here); }
  });
  it("hiển thị MST, ngày và lý do trong chế độ xem, không cho sửa", () => {
    render(<RuleSetOverview groups={{}} license={license} bonuses={{}} />);
    expect(screen.getByText("0104498189")).toBeInTheDocument();
    expect(screen.getByText(/01\/01\/2026/)).toBeInTheDocument();
    expect(screen.getByText(exception.reason)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Thêm ngoại lệ/ })).toBeNull();
  });

  it("sửa ngoại lệ theo tờ khai chỉ thay đúng phạm vi của bản nháp", () => {
    const onLicenseChange = vi.fn();
    render(<RuleLicenseSection licenseConfig={license} onLicenseChange={onLicenseChange} />);
    fireEvent.click(screen.getByRole("button", { name: /Sửa ngoại lệ 0104498189/ }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Phạm vi"), { target: { value: "declaration" } });
    fireEvent.change(dialog.getByLabelText("Số tờ khai"), { target: { value: "108079881450" } });
    fireEvent.click(dialog.getByText("Áp dụng vào bản nháp"));
    const updated = onLicenseChange.mock.calls[0][0];
    expect(updated.exceptions[0]).toMatchObject({ scope: "declaration", declarationNo: "108079881450" });
    expect(updated.exceptions[0].agencyTaxCode).toBeUndefined();
    expect(license.exceptions[0].scope).toBe("agency");
    expect(updated.exclude).toEqual(license.exclude);
  });

  it("tìm doanh nghiệp theo tên không dấu hoặc MST chi nhánh rồi lưu đúng MST", () => {
    const onLicenseChange = vi.fn();
    render(<RuleLicenseSection licenseConfig={license} onLicenseChange={onLicenseChange}
      companyOptions={[
        { value: "0104498189", hint: "CÔNG TY TNHH AK SPECIALTY VINA" },
        { value: "0310195581001", hint: "CHI NHÁNH GIAO NHẬN KORNET TẠI HÀ NỘI" },
      ]} />);
    fireEvent.click(screen.getByRole("button", { name: "Thêm ngoại lệ" }));
    const dialog = within(screen.getByRole("dialog"));
    const field = dialog.getByRole("combobox", { name: "MST doanh nghiệp" });
    fireEvent.change(field, { target: { value: "giao nhan kornet" } });
    expect(dialog.getByRole("option", { name: /KORNET/ })).toBeVisible();
    fireEvent.keyDown(field, { key: "Escape" });
    expect(dialog.queryByRole("listbox")).toBeNull();
    fireEvent.change(field, { target: { value: "0310195581-00" } });
    expect(dialog.getByRole("option", { name: /KORNET/ })).toBeVisible();
    fireEvent.keyDown(field, { key: "ArrowDown" });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(field).toHaveValue("0310195581001");
    fireEvent.change(dialog.getByLabelText("Lý do"), { target: { value: "Khách tự xin" } });
    fireEvent.click(dialog.getByRole("button", { name: "Mã giấy phép áp dụng" }));
    const search = screen.getByPlaceholderText("Tìm hoặc thêm mã");
    fireEvent.change(search, { target: { value: "XJ02" } });
    fireEvent.click(screen.getByRole("option", { name: /Thêm mã "XJ02"/ }));
    fireEvent.click(dialog.getByText("Áp dụng vào bản nháp"));
    expect(onLicenseChange.mock.calls[0][0].exceptions.at(-1)).toMatchObject({
      taxCode: "0310195581001", codes: ["XJ02"],
    });
  });

  it("hiện kết quả khi gõ đủ MST hoặc rời ô tìm kiếm, rồi chọn đúng doanh nghiệp", () => {
    render(<RuleLicenseSection licenseConfig={license} onLicenseChange={vi.fn()}
      companyOptions={[
        { value: "2300646077", hint: "Công Ty TNHH ENSHU SANKO Việt Nam" },
        { value: "2300782217", hint: "CÔNG TY TNHH SANCHINE (VIỆT NAM)." },
      ]} />);
    fireEvent.click(screen.getByRole("button", { name: "Thêm ngoại lệ" }));
    const dialog = within(screen.getByRole("dialog"));
    const field = dialog.getByRole("combobox", { name: "MST doanh nghiệp" });
    fireEvent.change(field, { target: { value: "2300646077" } });
    expect(dialog.getByRole("option", { name: /ENSHU SANKO.*2300646077/ })).toBeVisible();
    fireEvent.change(field, { target: { value: "sanchine" } });
    fireEvent.blur(field, { relatedTarget: dialog.getByLabelText("Phạm vi") });
    fireEvent.click(dialog.getByRole("option", { name: /SANCHINE.*2300782217/ }));
    expect(field).toHaveValue("2300782217");
    expect(dialog.getByRole("status")).toHaveTextContent("SANCHINE");
    expect(dialog.queryByRole("listbox")).toBeNull();
  });

  it("tải lại danh mục khi mở ngoại lệ và chọn được mã mới có trên tờ khai", async () => {
    const onLicenseChange = vi.fn();
    const fetchCatalog = vi.spyOn(ruleEditorApi, "fetchRuleEditorCatalog")
      .mockResolvedValueOnce({ licenseOptions: [{ value: "CZ02", count: 7 }] })
      .mockResolvedValueOnce({ licenseOptions: [{ value: "CZ02", count: 7 }, { value: "XJ02", count: 1 }] });
    function Demo() {
      const catalog = useRuleEditorCatalog();
      return <RuleLicenseSection licenseConfig={license} onLicenseChange={onLicenseChange}
        licenseOptions={catalog.licenseOptions} onRefreshCatalog={catalog.reload} />;
    }
    render(<Demo />);
    await waitFor(() => expect(fetchCatalog).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Thêm ngoại lệ" }));
    await waitFor(() => expect(fetchCatalog).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole("button", { name: "Mã giấy phép áp dụng" }));
    fireEvent.change(screen.getByPlaceholderText("Tìm hoặc thêm mã"), { target: { value: "XJ02" } });
    fireEvent.click(await screen.findByRole("option", { name: /XJ02 1 tờ/ }));
    expect(screen.getByText("XJ02", { selector: "[data-slot=badge]" })).toBeInTheDocument();
    fireEvent.click(screen.getByText("Mã giấy phép áp dụng"));
    const dialog = within(screen.getByRole("dialog", { name: "Thêm ngoại lệ giấy phép" }));
    fireEvent.change(dialog.getByLabelText("MST doanh nghiệp"), { target: { value: "2300284356" } });
    fireEvent.change(dialog.getByLabelText("Lý do"), { target: { value: "Khách tự xin" } });
    fireEvent.click(dialog.getByText("Áp dụng vào bản nháp"));
    expect(onLicenseChange.mock.calls[0][0].exceptions.at(-1)).toMatchObject({
      taxCode: "2300284356", codes: ["XJ02"],
    });
  });

  it("báo xung đột, so sánh theo MST và in đủ ngoại lệ trong một sheet", async () => {
    const changes = diffRuleSets({}, snapshot);
    expect(changes.find(d => d.path === "license.exceptions")?.after).toContain("0104498189");
    expect(findRuleWarnings({ license: { ...license, exceptions: [exception, { ...exception, action: "exclude" }] } })
      .some(w => w.kind === "license_exception")).toBe(true);
    const book = await buildRuleSetWorkbook({ snapshot, effectiveFrom: "2026-01-01" });
    expect(book.worksheets).toHaveLength(1);
    const text = JSON.stringify(book.worksheets[0].getSheetValues());
    for (const part of ["0104498189", "0103440965", exception.reason, "01/01/2026", "Tính điểm"]) expect(text).toContain(part);
  });

  it("không thể duyệt hồi tố khi thiếu xác nhận, hiển thị tác động riêng của giấy phép", () => {
    const onConfirm = vi.fn();
    const preview = { status: "ready", data: { historyToken: "verified", summary: {
      licenseImpact: { before: 7, after: 5, delta: -2, pending: 1, byStaff: [{ name: "Lan", before: 7, after: 5, delta: -2 }], byTeam: [] },
    } } };
    render(<RuleImpactDialog open requiresHistoryApproval effectiveFrom="2026-01-01" preview={preview} onConfirm={onConfirm} />);
    const btn = screen.getByRole("button", { name: "Lưu và áp dụng" });
    expect(btn).toBeDisabled();
    expect(screen.getByText("Lan")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đã kiểm tra/ }));
    fireEvent.click(btn);
    expect(onConfirm).toHaveBeenCalledWith({ confirmLicenseHistory: true, historyToken: "verified" });
  });

  it("truyền xác nhận và mã xem trước qua các lệnh ghi", async () => {
    const request = vi.fn();
    const api = createRulesApi({ request });
    const approval = { confirmLicenseHistory: true, historyToken: "abc" };
    await api.saveRuleSet("r", { ruleSet: snapshot, ...approval });
    await api.activateRuleSet("r", approval);
    await api.restoreRuleCollection({}, approval);
    for (const args of request.mock.calls) expect(args[2]).toMatchObject(approval);
  });

  it("thử đúng AK qua G&B, loại HDGC, tờ có ZK02 chưa rõ bên thuê không tự nhận là trực tiếp", () => {
    function Demo() {
      const workspace = useRulesTestWorkspace({ rule: snapshot, savedRule: snapshot });
      return <RulesTestWorkspacePanel workspace={workspace} />;
    }
    render(<Demo />);
    fireEvent.change(screen.getByLabelText("MST doanh nghiệp"), { target: { value: exception.taxCode } });
    fireEvent.change(screen.getByLabelText("MST đại lý"), { target: { value: exception.agencyTaxCode } });
    fireEvent.change(screen.getByLabelText("Mã giấy phép"), { target: { value: "CZ02, CZ05, HDGC" } });
    const detail = within(screen.getByRole("table", { name: "Căn cứ tính giấy phép nhập tay" }));
    expect(detail.getByText("HDGC")).toBeInTheDocument();
    expect(detail.getByText("5")).toBeInTheDocument();
    expect(detail.getByText("2")).toBeInTheDocument();
    expect(detail.getByText("0")).toBeInTheDocument();
  });
});
