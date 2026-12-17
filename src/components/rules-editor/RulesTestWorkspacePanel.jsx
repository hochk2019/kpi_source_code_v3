import React from "react";

import { Input } from "@/components/ui/input.tsx";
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

export default function RulesTestWorkspacePanel({ workspace, agencyOptions = [] }) {
  const {
    breakdownManual,
    breakdownPicked,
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

  return (
    <div className="space-y-6 rounded border p-3">
      <section className="space-y-3">
        <div className="font-semibold">{COPY.pickedTitle}</div>

        <OptionCombobox
          value={pickedRow?.so_tk || pickedRow?.soToKhai || ""}
          onChange={handlePickDeclaration}
          options={declarationOptions}
          placeholder={COPY.pickPlaceholder}
          searchPlaceholder={COPY.pickSearch}
          emptyLabel={COPY.pickEmpty}
          listHeading={COPY.pickHeading}
          allowCustom={false}
        />

        {pickedRow ? (
          <div className="space-y-2">
            <div className="text-sm text-ds-text-secondary">
              <b>Loại hình:</b> {pickedRow.loai_hinh || pickedRow.loaiHinh || ""} &nbsp;
              <b>Mục hàng:</b> {pickedRow.num_items ?? pickedRow.muc_hang ?? 0} &nbsp;
              <b>MST:</b> {pickedRow.mst || ""} &nbsp;
              <b>Cty:</b> {pickedRow.cong_ty || pickedRow.company || ""}
            </div>
            <BreakdownTable breakdown={breakdownPicked} labels={labels} />
          </div>
        ) : (
          <div className="text-sm text-ds-text-secondary italic">{COPY.pickOne}</div>
        )}
      </section>

      <section className="space-y-3 border-t border-ds-border-strong pt-4">
        <div className="font-semibold">{COPY.manualTitle}</div>

        <div className="grid gap-4 md:grid-cols-2">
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
              value={manualLicenses}
              onChange={(event) => setManualLicenses(event.target.value)}
              placeholder={COPY.licensesPlaceholder}
            />
          </div>

          <div>
            <label className="text-sm text-ds-text-secondary">{COPY.labelAgency}</label>
            <OptionCombobox
              value={manualAgency}
              onChange={setManualAgency}
              options={agencyOptions}
              placeholder={COPY.labelAgency}
              searchPlaceholder={COPY.agencySearch}
              transformCustom={(text) => text.toUpperCase()}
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
      </section>
    </div>
  );
}
