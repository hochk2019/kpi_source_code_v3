import { useMemo, useState } from "react";

import { computeKPI } from "@/lib/rules.js";
import { evaluateStoredLicenses, previewLicenseRow } from "../../../../packages/domain/src/licensePolicy.js";
import { vietnamYmd } from "../../../../packages/domain/src/ruleTimeline.js";
import { breakdownScore } from "@/components/rules-editor/model/ruleScoreBreakdown.js";
import { formatYmdDate, RULE_TEST_WORKSPACE as COPY } from "@/components/rules-editor/rulesEditorCopy.js";

const MAX_DECLARATION_OPTIONS = 50;

// Du lieu cho tab "Thu tinh diem": chon mot to khai da luu hoac nhap tay,
// roi so diem giua ban quy tac da luu (savedRule) va ban dang soan (rule).
// resolveSavedRule (design 6.4 spec kpi-date-effective-scoring): bo dang sua la bo dang ap dung
// thi phia "hien tai" cham theo quy tac cua ngay to khai; null thi mot bo tinh cho moi to.
export default function useRulesTestWorkspace({
  data = [],
  loading = false,
  error = "",
  rule = null,
  savedRule = null,
  resolveSavedRule = null,
}) {
  const effectiveSavedRule = savedRule || rule;

  const testList = useMemo(() => {
    return data.map((row) => {
      const soTkRaw = row?.so_tk_full || row?.so_tk || row?.soToKhai || row?.soTK || row?.so_to_khai || "";
      const number = String(soTkRaw).trim();
      const branch = String(row?.branch_code ?? row?.nhanh ?? "");
      const soTk = /^\d{11}$/.test(number) && /^\d$/.test(branch) ? number + branch : number;

      return {
        key: row?.declaration_id || soTk,
        soTk,
        row,
      };
    });
  }, [data]);

  // OptionCombobox tu loc theo keywords: so tk, cong ty, loai hinh, MST.
  const declarationOptions = useMemo(() => {
    const options = [];
    for (const item of testList) {
      if (!item.soTk) continue;
      const row = item.row;
      const company = row?.cong_ty || row?.company || row?.customer || "";
      const loai = row?.loai_hinh || row?.loaiHinh || "";
      const mst = row?.tax_code || row?.mst || "";
      const date = row?.date || row?.ngay;
      const hint = [company, mst, date && formatYmdDate(date), loai].filter(Boolean).join(" · ");
      options.push({
        value: item.key,
        label: item.soTk,
        hint,
        keywords: [item.soTk, company, loai, mst].filter(Boolean),
      });
      if (options.length >= MAX_DECLARATION_OPTIONS) break;
    }
    return options;
  }, [testList]);

  const [pickedEntry, setPickedEntry] = useState(null);
  const handlePickDeclaration = key => setPickedEntry(testList.find(item => item.key === key) || null);

  const pickedRow = pickedEntry?.row || null;

  const breakdownPicked = useMemo(() => {
    if (!pickedRow) return null;
    const savedForRow = resolveSavedRule ? resolveSavedRule(pickedRow) : effectiveSavedRule;
    const draftRow = previewLicenseRow(pickedRow, rule);
    const manual = pickedRow.licenseRuleStamp === "manual" || pickedRow.licenseManualCount != null;
    return {
      saved: breakdownScore(pickedRow, savedForRow, computeKPI),
      draft: breakdownScore(draftRow, rule, computeKPI),
      manual, licenseDecisions: manual ? [] : evaluateStoredLicenses(draftRow, rule).decisions,
    };
  }, [pickedRow, effectiveSavedRule, rule, resolveSavedRule]);

  const [manualType, setManualType] = useState("A11");
  const [manualItems, setManualItems] = useState(10);
  const [manualLicenses, setManualLicenses] = useState("ZB02,ZB03");
  const [manualAgency, setManualAgency] = useState("G&B");
  const [identity, setIdentity] = useState(() => ({
    tax_code: "", so_tk_full: "", date: vietnamYmd(new Date()), payerState: "agency", payerTaxCode: "",
  }));
  const changeIdentity = patch => setIdentity(previous => ({ ...previous, ...patch }));
  const tryException = row => {
    setManualAgency(row.agencyName || "");
    setManualLicenses(row.codes.join(", "));
    setIdentity({
      tax_code: row.taxCode, so_tk_full: row.declarationNo || "", date: row.from,
      payerState: row.scope === "agency" ? "agency" : row.scope === "direct" ? "direct" : "pending",
      payerTaxCode: row.agencyTaxCode || "",
    });
  };
  const [manualHasCO, setManualHasCO] = useState(true);
  const [manualCoLines, setManualCoLines] = useState(0);

  const manualRow = useMemo(() => {
    const codes = manualLicenses
      .split(",")
      .map((code) => code.trim().toUpperCase())
      .filter(Boolean);

    const coLines = Number(manualCoLines || 0);
    const hasCOFlag = manualHasCO || coLines > 0;

    return {
      loaiHinh: manualType,
      num_items: Number(manualItems || 0),
      ...identity,
      licenseCodes: [...new Set(codes)],
      licenseSourceCodes: [...new Set(codes)],
      agency: identity.payerState === "agency" ? manualAgency : "",
      payerTaxCode: identity.payerState === "agency" ? identity.payerTaxCode : "",
      has_co: hasCOFlag,
      co: hasCOFlag ? "Có" : "",
      co_line_count: coLines,
    };
  }, [identity, manualAgency, manualCoLines, manualHasCO, manualItems, manualLicenses, manualType]);

  const breakdownManual = useMemo(
    () => ({
      saved: breakdownScore(manualRow, resolveSavedRule ? resolveSavedRule(manualRow) : effectiveSavedRule, computeKPI),
      draft: breakdownScore(manualRow, rule, computeKPI),
      licenseDecisions: evaluateStoredLicenses(manualRow, rule).decisions,
    }),
    [manualRow, effectiveSavedRule, rule, resolveSavedRule]
  );

  // Nhan hai cot (design 6.4): cham theo ngay to khai thi noi ro "theo ngay to khai".
  const labels = resolveSavedRule
    ? { saved: COPY.colSavedInForce, draft: COPY.colDraftInForce }
    : { saved: COPY.colSaved, draft: COPY.colDraft };

  return {
    breakdownManual,
    identity,
    changeIdentity,
    tryException,
    breakdownPicked,
    loading,
    loadError: error,
    declarationOptions,
    handlePickDeclaration,
    labels,
    manualAgency,
    manualCoLines,
    manualHasCO,
    manualItems,
    manualLicenses,
    manualRow,
    manualType,
    pickedKey: pickedEntry?.key || "",
    pickedLabel: pickedEntry?.soTk || "",
    pickedRow,
    setManualAgency,
    setManualCoLines,
    setManualHasCO,
    setManualItems,
    setManualLicenses,
    setManualType,
  };
}
