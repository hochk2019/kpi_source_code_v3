import React, { useMemo } from "react";

import { explainKPI } from "../../../packages/domain/src/kpiExplain.js";
import { detectGroup } from "../../../packages/domain/src/reportingKpiComputation.js";
import { resolveTeamMember } from "../../../packages/domain/src/teamTimeline.js";
import { rulesForRow as resolveRulesForRow } from "@/lib/rules.js";
import { useTeamTimeline } from "@/lib/useTeamTimeline.js";
import { NAMES as SLIP_NAMES } from "../point-slips/pointSlipsCopy.js";
import { KPI, SLIPS, fillCopy } from "./declarationsCopy.js";
import { useKpiRuleContext } from "./useKpiRuleContext.js";
import { declarationLicenses } from "./model/rowView.js";

// Tab "Điểm KPI" trong panel chi tiết (design 7.4 bullet 3): tong + cac dong explainKPI + ten bo
// quy tac; danh sach phieu diem lien quan voi link sang tab Dieu chinh; nut "Them phieu diem"
// (an voi khach). computeKPI/explainKPI doc loaiHinh/num_items trong khi detail payload dung
// customs_type_code/item_count — component map mot lan truoc khi boc tach.

const fmt1 = (value) =>
  Number(value || 0).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const fmtSigned = (value) => {
  const n = Number(value || 0);
  const text = Math.abs(n).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  return `${n >= 0 ? "+" : "−"}${text}`;
};

const fmtDeducted = (value) => {
  const abs = Math.abs(Number(value || 0)).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  return `−${abs}`;
};

const asText = (value) => (value === null || value === undefined || value === "" ? "" : String(value));

function kpiInputRow(row) {
  return {
    ...row,
    loaiHinh: asText(row?.customs_type_code) || asText(row?.loaiHinh),
    num_items: Number(row?.item_count ?? row?.num_items ?? 0) || 0,
  };
}

// Chọn bộ quy tắc theo ngày tờ khai, cùng ngữ cảnh với ô Điểm của bảng (useKpiRuleContext).
// row.date có sẵn trong payload chi tiết; declared_at là dự phòng cho hàng thiếu trường date.
function resolveRules(row, rulesProp, kpiContext) {
  if (rulesProp) return rulesProp;
  const date = (asText(row?.date) || asText(row?.declared_at)).slice(0, 10);
  return resolveRulesForRow({ date }, kpiContext);
}

const SLIP_STATUS_LABEL = {
  pending: SLIP_NAMES.statusPending,
  approved: SLIP_NAMES.statusApproved,
  rejected: SLIP_NAMES.statusRejected,
};

function slipMonthDisplay(month) {
  const match = /^(\d{4})-(\d{2})/.exec(asText(month));
  return match ? `${match[2]}/${match[1]}` : asText(month);
}

function LicenseBreakdown({ row, rules, canEdit, countOnly }) {
  const { manual, decisions, count } = declarationLicenses(row, rules);
  if (!manual && !decisions.length) return null;
  const mst = asText(row.tax_code || row.mst).replace(/-/g, "");
  const no = asText(row.so_tk_full || row.so_tk);
  const validTarget = /^\d{10}(?:\d{3})?$/.test(mst) && /^\d{11,12}$/.test(no);
  return (
    <section aria-label="Chi tiết giấy phép" className="rounded-md border border-ds-border-subtle px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ds-text-primary">Chi tiết giấy phép</h3>
        {canEdit && validTarget && !manual && (
          <a className="text-sm font-medium text-ds-accent-strong underline focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            href={"/?section=performance&tab=rules&licenseMst=" + mst + "&licenseDecl=" + no +
              "&licenseDay=" + encodeURIComponent(asText(row.date || row.declared_at).slice(0,10))}>
            Ngoại lệ cho tờ này
          </a>
        )}
      </div>
      {manual && <p className="mt-1 text-sm text-ds-text-secondary">Tính theo số lượng đã chỉnh tay · {count} giấy phép</p>}
      {decisions.map(({ code, status, reason, points }) => (
        <div key={code} className="mt-2 grid grid-cols-[auto_1fr] items-baseline gap-x-2 border-t border-ds-border-subtle pt-2 text-sm">
          <span className="font-mono font-medium text-ds-text-primary">{code}</span>
          <span className={status === "pending" ? "text-right text-ds-warning-text" : "text-right text-ds-text-primary"}>
            {status === "pending" ? "Chờ xác nhận" : status === "exclude" ? "Loại trừ" :
              countOnly ? "Chỉ đếm tờ" : points.toLocaleString("vi-VN") + " điểm"}
          </span>
          <span className="col-span-2 mt-0.5 break-words text-xs text-ds-text-secondary">{reason}</span>
        </div>
      ))}
    </section>
  );
}

export default function DeclKpiTab({ row, slips = [], isGuest = false, rules: rulesProp = null, canEditRules = false }) {
  const kpiContext = useKpiRuleContext();
  const rules = useMemo(() => resolveRules(row, rulesProp, kpiContext), [row, rulesProp, kpiContext]);
  const explained = useMemo(() => explainKPI(kpiInputRow(row), rules), [row, rules]);

  // Tờ khai do quản lý làm đúng ngày quản lý (design 4.3): chỉ đếm số tờ — câu thông báo + tổng 0.
  const teamTimeline = useTeamTimeline();
  const countOnly = useMemo(() => {
    const date = (asText(row?.date) || asText(row?.declared_at)).slice(0, 10);
    return resolveTeamMember(teamTimeline, asText(row?.staff_name_snapshot), date).countOnly === true;
  }, [teamTimeline, row]);

  const typeCode = asText(row?.customs_type_code) || asText(row?.loaiHinh);
  const grouped = detectGroup(typeCode, rules).group !== null;
  const fullNumber = asText(row?.so_tk_full) || asText(row?.so_tk);
  const slipList = Array.isArray(slips) ? slips : [];

  return (
    <div className="flex flex-col gap-2">
      {/* spec unknown-type-codes R5: ma chua phan loai van hien tong va cac phan co diem
          (giay phep, C/O — explainKPI tu loai phan goc/muc hang vi chung la 0), kem dong
          "Cho phan loai" thay cho cau "chua duoc tinh diem" cu. */}
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 rounded-md bg-ds-surface-muted px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-ds-text-primary">{KPI.title}</h3>
          <p className="mt-0.5 break-words text-xs text-ds-text-secondary">{fillCopy(KPI.ruleSet, { name: asText(rules?.name) || "—" })}</p>
          {countOnly && <p className="mt-1 text-xs text-ds-text-secondary">{KPI.countOnly}</p>}
        </div>
        <strong className="text-xl font-semibold tabular-nums text-ds-text-primary">{fmt1(countOnly ? 0 : explained.total)}</strong>
      </div>
      {grouped ? null : (
        <p className="text-xs text-ds-warning-text">{fillCopy(KPI.pendingClassification, { code: typeCode })}</p>
      )}
      {explained.parts.map((part) => (
        <div key={part.key} className="flex items-baseline justify-between gap-3 px-1 text-sm">
          <span className="text-ds-text-secondary">{part.label}</span>
          <b className="font-semibold tabular-nums text-ds-text-primary">{fmt1(part.points)}</b>
        </div>
      ))}
      <LicenseBreakdown row={row} rules={rules} canEdit={canEditRules && !isGuest} countOnly={countOnly} />
      <h3 className="mt-1 border-t border-ds-border-subtle pt-3 text-sm font-semibold text-ds-text-primary">{SLIPS.title}</h3>
      {slipList.length === 0 ? (
        <p className="text-sm text-ds-text-muted">{SLIPS.empty}</p>
      ) : (
        slipList.map((slip) => (
          <a
            key={slip.id}
            href={`?tab=adjustments&month=${encodeURIComponent(asText(slip.month))}&slip=${encodeURIComponent(asText(slip.id))}`}
            className="flex flex-col rounded-sm text-sm leading-6 hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 flex-1 break-words text-ds-text-primary">
                {slipMonthDisplay(slip.month)} · {asText(slip.label)}
                {asText(slip.staffName) ? ` · ${asText(slip.staffName)}` : ""}
              </span>
              <b className="shrink-0 text-right font-semibold tabular-nums text-ds-text-primary">
                {fmtSigned(slip.points)} · {SLIP_STATUS_LABEL[slip.status] ?? asText(slip.status)}
              </b>
            </span>
            {Number(slip.declarationPoints) > 0 ? (
              <span className="text-xs text-ds-text-muted">
                {fillCopy(SLIPS.declarationPointsDeducted, { points: fmtDeducted(slip.declarationPoints) })}
              </span>
            ) : null}
          </a>
        ))
      )}

      {isGuest ? null : (
        <div className="mt-2">
          <a
            href={`?tab=adjustments&new=1&ref=${encodeURIComponent(fullNumber)}`}
            className="inline-flex h-8 items-center rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm font-medium text-ds-text-primary hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
          >
            {SLIPS.add}
          </a>
        </div>
      )}
    </div>
  );
}
