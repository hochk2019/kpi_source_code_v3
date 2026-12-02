import { useMemo, useState } from "react";

import { computeKPI } from "@/lib/rules.js";
import { breakdownScore } from "@/components/rules-editor/model/ruleScoreBreakdown.js";

const MAX_DECLARATION_OPTIONS = 50;

// Du lieu cho tab "Thu tinh diem": chon mot to khai da luu hoac nhap tay,
// roi so diem giua ban quy tac da luu (savedRule) va ban dang soan (rule).
export default function useRulesTestWorkspace({ data = [], rule = null, savedRule = null }) {
  const effectiveSavedRule = savedRule || rule;

  const testList = useMemo(() => {
    return data.map((row, index) => {
      const soTkRaw = row?.so_tk ?? row?.soToKhai ?? row?.soTK ?? row?.so_to_khai ?? "";
      const soTk = soTkRaw ? String(soTkRaw).trim() : "";
      const date = row?.date || row?.ngay || "";

      return {
        key: `${index}-${soTk}-${date}`,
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
      const mst = row?.mst || "";
      const hint = [company, loai].filter(Boolean).join(" · ");
      options.push({
        value: item.soTk,
        hint,
        keywords: [item.soTk, company, loai, mst].filter(Boolean).join(" "),
      });
      if (options.length >= MAX_DECLARATION_OPTIONS) break;
    }
    return options;
  }, [testList]);

  const [pickedKey, setPickedKey] = useState("");

  const handlePickDeclaration = (soTk) => {
    const entry = testList.find((item) => item.soTk === soTk);
    setPickedKey(entry ? entry.key : "");
  };

  const pickedEntry = useMemo(
    () => testList.find((item) => item.key === pickedKey) || null,
    [testList, pickedKey]
  );

  const pickedRow = pickedEntry?.row || null;

  const breakdownPicked = useMemo(() => {
    if (!pickedRow) return null;
    return {
      saved: breakdownScore(pickedRow, effectiveSavedRule, computeKPI),
      draft: breakdownScore(pickedRow, rule, computeKPI),
    };
  }, [pickedRow, effectiveSavedRule, rule]);

  const [manualType, setManualType] = useState("A11");
  const [manualItems, setManualItems] = useState(10);
  const [manualLicenses, setManualLicenses] = useState("ZB02,ZB03");
  const [manualAgency, setManualAgency] = useState("G&B");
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
      licenseCodes: codes,
      agency: manualAgency,
      has_co: hasCOFlag,
      co: hasCOFlag ? "Có" : "",
      co_line_count: coLines,
    };
  }, [manualAgency, manualCoLines, manualHasCO, manualItems, manualLicenses, manualType]);

  const breakdownManual = useMemo(
    () => ({
      saved: breakdownScore(manualRow, effectiveSavedRule, computeKPI),
      draft: breakdownScore(manualRow, rule, computeKPI),
    }),
    [manualRow, effectiveSavedRule, rule]
  );

  return {
    breakdownManual,
    breakdownPicked,
    declarationOptions,
    handlePickDeclaration,
    manualAgency,
    manualCoLines,
    manualHasCO,
    manualItems,
    manualLicenses,
    manualRow,
    manualType,
    pickedKey,
    pickedRow,
    setManualAgency,
    setManualCoLines,
    setManualHasCO,
    setManualItems,
    setManualLicenses,
    setManualType,
  };
}
