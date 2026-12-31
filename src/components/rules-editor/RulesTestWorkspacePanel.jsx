import React from "react";

import { Input } from "@/components/ui/input.tsx";
import { DateInput } from "@/components/ui/date-input.tsx";
import RuleNumberInput from "@/components/rules-editor/controls/RuleNumberInput.jsx";
import OptionCombobox from "@/components/rules-editor/controls/OptionCombobox.jsx";
import { RULE_TEST_WORKSPACE as COPY } from "@/components/rules-editor/rulesEditorCopy.js";

function formatPoint(value) {
  return Number(value ?? 0).toLocaleString("vi-VN", { maximumFractionDigits: 2 });
}

// Bang tach diem theo phuong phap hieu so: moi phan = tong - tong khi bo phan do.
// Hai cot: bo quy tac da luu (server) va ban dang soan tren man hinh.
function BreakdownTable({ breakdown, labels }) {
  if (!breakdown) return null;
  const colSaved = labels?.saved || COPY.colSaved;
  const colDraft = labels?.draft || COPY.colDraft;
  const rows = [
    { key: "baseAndItems", label: COPY.rowBase },
    { key: "licenses", label: COPY.rowLicenses },
    { key: "co", label: COPY.rowCo },
    { key: "total", label: COPY.rowTotal, strong: true },
  ];
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-ds-border-subtle text-left text-ds-text-secondary">
          <th className="py-1 font-medium" />
          <th className="py-1 text-right font-medium">{colSaved}</th>
          <th className="py-1 text-right font-medium">{colDraft}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className={row.strong ? "border-t border-ds-border-subtle font-semibold" : ""}>
            <td className="py-1">{row.label}</td>
            <td className="py-1 text-right tabular-nums">{formatPoint(breakdown.saved[row.key])}</td>
            <td className="py-1 text-right tabular-nums">{formatPoint(breakdown.draft[row.key])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function LicenseDecisions({ decisions, source }) {
  if (!decisions?.length) return null;
  return <table aria-label={"Căn cứ tính giấy phép " + source} className="w-full text-left text-sm [&_td]:px-2 [&_td]:py-1.5 [&_th]:p-2">
    <thead className="bg-ds-surface-muted text-ds-text-secondary"><tr>
      <th scope="col">Mã</th><th scope="col">Căn cứ theo bộ đang thử</th><th scope="col" className="text-right">Điểm</th>
    </tr></thead>
    <tbody className="divide-y divide-ds-border-subtle">{decisions.map(item =>
      <tr key={item.code} className={item.status === "pending" ? "text-ds-warning-text" : ""}>
        <td>{item.code}</td><td>{item.reason}</td>
        <td className="text-right font-medium tabular-nums">{item.status === "pending" ? "Chờ xác nhận" : formatPoint(item.points)}</td>
      </tr>)}</tbody>
  </table>;
}

export default function RulesTestWorkspacePanel({
  workspace, agencyOptions = [], declarationSearch = "", onDeclarationSearch,
}) {
  const {
    breakdownManual,
    identity,
    changeIdentity,
    breakdownPicked,
    loading,
    loadError,
    pickedKey,
    pickedLabel,
    declarationOptions,
    handlePickDeclaration,
    labels,
    manualAgency,
    manualCoLines,
    manualHasCO,
    manualItems,
    manualLicenses,
    manualType,
    pickedRow,
    setManualAgency,
    setManualCoLines,
    setManualHasCO,
    setManualItems,
    setManualLicenses,
    setManualType,
  } = workspace;
  const declarationEmpty = loading ? "Đang tìm tờ khai…" :
    loadError ? loadError : declarationSearch.length === 1 ? "Nhập thêm ký tự để tìm tờ khai." : COPY.pickEmpty;

  return (
    <div className="space-y-6 rounded border p-3">
      <section className="space-y-3">
        <div className="font-semibold">{COPY.pickedTitle}</div>

        <OptionCombobox
          value={pickedKey}
          valueLabel={pickedLabel}
          onChange={handlePickDeclaration}
          onSearchChange={onDeclarationSearch}
          options={declarationOptions}
          placeholder={COPY.pickPlaceholder}
          searchPlaceholder={COPY.pickSearch}
          emptyLabel={declarationEmpty}
          listHeading={onDeclarationSearch && !declarationSearch ? "50 tờ khai gần nhất" : COPY.pickHeading}
          allowCustom={false}
        />
        {onDeclarationSearch && <p className="text-xs text-ds-text-secondary">
          Tìm trên toàn bộ dữ liệu. Mỗi lượt hiển thị tối đa 50 tờ.
        </p>}

        {pickedRow ? (
          <div className="space-y-2">
            <div className="text-sm text-ds-text-secondary">
              <b>Loại hình:</b> {pickedRow.loai_hinh || pickedRow.loaiHinh || ""} &nbsp;
              <b>Mục hàng:</b> {pickedRow.num_items ?? pickedRow.muc_hang ?? 0} &nbsp;
              <b>MST:</b> {pickedRow.tax_code || pickedRow.mst || ""} &nbsp;
              <b>Cty:</b> {pickedRow.cong_ty || pickedRow.company || ""}
            </div>
            <BreakdownTable breakdown={breakdownPicked} labels={labels} />
            {breakdownPicked?.manual ? <p className="text-sm text-ds-text-secondary">Giữ số giấy phép đã chỉnh tay.</p>
              : <LicenseDecisions decisions={breakdownPicked?.licenseDecisions} source="tờ khai" />}
          </div>
        ) : (
          <div className="text-sm text-ds-text-secondary italic">{COPY.pickOne}</div>
        )}
      </section>

      <section className="space-y-3 border-t border-ds-border-strong pt-4">
        <div className="font-semibold">{COPY.manualTitle}</div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {identity && <>
            <label className="text-sm text-ds-text-secondary">MST doanh nghiệp
              <Input value={identity.tax_code} inputMode="numeric" onChange={e => changeIdentity({ tax_code: e.target.value })} />
            </label>
            <div>
              <label htmlFor="rule-trial-date" className="text-sm text-ds-text-secondary">Ngày khai</label>
              <DateInput id="rule-trial-date" value={identity.date} onChange={e => changeIdentity({ date: e.target.value })} />
            </div>
            <label className="text-sm text-ds-text-secondary">Số tờ khai
              <Input value={identity.so_tk_full} inputMode="numeric" onChange={e => changeIdentity({ so_tk_full: e.target.value })} />
            </label>
            <label className="text-sm text-ds-text-secondary">Bên thuê
              <select className="block h-10 w-full rounded-md border border-ds-border-subtle bg-ds-surface-card px-2 text-ds-text-primary"
                value={identity.payerState} onChange={e => changeIdentity({ payerState: e.target.value })}>
                <option value="direct">Khách trực tiếp</option><option value="agency">Qua đại lý</option><option value="pending">Chưa xác nhận</option>
              </select>
            </label>
            {identity.payerState === "agency" && <label className="text-sm text-ds-text-secondary">MST đại lý
              <Input value={identity.payerTaxCode} inputMode="numeric" onChange={e => {
                const id = e.target.value;
                changeIdentity({ payerTaxCode: id });
                const name = agencyOptions.find(a => a.taxCode === id.replace("-", ""))?.value;
                if (id) setManualAgency(name || "");
              }} />
            </label>}
          </>}
          {(!identity || identity.payerState === "agency") && <div>
            <label className="text-sm text-ds-text-secondary">{COPY.labelAgency}</label>
            <OptionCombobox
              value={manualAgency}
              onChange={name => {
                setManualAgency(name);
                changeIdentity?.({ payerTaxCode: agencyOptions.find(a => a.value === name)?.taxCode || "" });
              }}
              options={agencyOptions}
              placeholder={COPY.labelAgency}
              searchPlaceholder={COPY.agencySearch}
              transformCustom={(text) => text.toUpperCase()}
            />
          </div>}
          <div>
            <label className="text-sm text-ds-text-secondary">{COPY.labelType}</label>
            <Input
              value={manualType}
              onChange={(event) => setManualType(event.target.value.toUpperCase())}
            />
          </div>

          <div>
            <label className="text-sm text-ds-text-secondary">{COPY.labelItems}</label>
            <RuleNumberInput step="1" value={manualItems} onChange={setManualItems} />
          </div>

          <div>
            <label className="text-sm text-ds-text-secondary">{COPY.labelLicenses}</label>
            <Input
              aria-label="Mã giấy phép"
              value={manualLicenses}
              onChange={(event) => setManualLicenses(event.target.value)}
              placeholder={COPY.licensesPlaceholder}
            />
          </div>

          <div className="flex items-center gap-2 text-sm">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={manualHasCO}
                onChange={(event) => setManualHasCO(event.target.checked)}
              />
              {COPY.labelHasCo}
            </label>
          </div>

          <div>
            <label className="text-sm text-ds-text-secondary">{COPY.labelCoLines}</label>
            <RuleNumberInput step="1" value={manualCoLines} onChange={setManualCoLines} />
            <div className="text-xs text-ds-text-secondary mt-1">
              Điểm C/O theo dòng = số dòng × điểm mỗi dòng.
            </div>
          </div>
        </div>

        <BreakdownTable breakdown={breakdownManual} labels={labels} />
        <LicenseDecisions decisions={breakdownManual?.licenseDecisions} source="nhập tay" />
      </section>
    </div>
  );
}
