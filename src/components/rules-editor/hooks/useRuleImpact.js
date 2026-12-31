import { useEffect, useMemo, useState } from "react";
import { previewRuleReconcile } from "@/lib/rules.js";
import { simulateRuleTimelineImpactOnServer } from "@/lib/ruleEditorApi.js";
import { isYmd, vietnamYmd } from "../../../../packages/domain/src/ruleTimeline.js";
import { RULE_IMPACT_DIALOG } from "../rulesEditorCopy.js";
import { hasLicenseHistory } from "../../../../packages/domain/src/licensePolicy.js";

export function needsLicensePreview(previous, next, timeline, from) {
  return Boolean(previous?.license?.exceptions?.length || next?.license?.exceptions?.length || hasLicenseHistory(timeline,from));
}

// Gắn kết quả với cùng bản nháp và ngày hiệu lực. Không cho dùng lại xác nhận từ lần xem trước.
export default function useRuleImpact({ open, mode, effectiveFrom, active, draft, confirmLabel, timeline: savedTimeline }) {
  const required = needsLicensePreview(active, draft, savedTimeline, effectiveFrom);
  const request = useMemo(() => open && isYmd(effectiveFrom) && draft
    ? { effectiveFrom, impactMode: mode, draftRule: draft, collectionActiveId: active?.id, required }
    : null, [open, effectiveFrom, mode, active, draft, required]);
  const [timeline, setTimeline] = useState(null);
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!request) return;
    let cancelled = false;
    const { effectiveFrom, impactMode, draftRule, collectionActiveId, required } = request;
    simulateRuleTimelineImpactOnServer({ effectiveFrom, impactMode, draftRule, collectionActiveId })
      .then(data => {
        if (!cancelled) setTimeline({ request, impact: data?.impact ?? null, warnings: data?.warnings || [] });
      })
      .catch(error => {
        if (!cancelled) setTimeline({ request, error, warnings: [error?.message || "Không thể tính trước tác động quy tắc."] });
      });
    if (required || impactMode === "save") {
      // Không thay mốc cũ của luồng xem trước bộ quy tắc chưa dùng ngoại lệ.
      previewRuleReconcile(required ? { ...draftRule, applyFrom: effectiveFrom } : draftRule)
        .then(data => {
          if (!cancelled) setResult({ request, preview: { status: "ready", data, error: "" } });
        })
        .catch(error => {
          if (!cancelled) setResult({ request, preview: { status: "error", data: null, error: error?.message || "Máy chủ không trả lời." } });
        });
    }
    return () => { cancelled = true; };
  }, [request]);

  const ready = timeline?.request === request;
  const preview = result?.request === request ? result.preview : {
    status: request && (mode === "save" || required) ? "loading" : "idle", data: null, error: "",
  };
  const requiresHistoryApproval = required && isYmd(effectiveFrom) && effectiveFrom < vietnamYmd(new Date());
  const expired = required && draft?.license?.exceptions?.some(item =>
    item.to && item.to < effectiveFrom && !active?.license?.exceptions?.some(old => JSON.stringify(old) === JSON.stringify(item)));
  const previewPending = required && (!ready || !!timeline?.error || !preview.data?.summary || !!preview.data?.summary.failed);
  return {
    open, effectiveFrom, preview, requiresHistoryApproval, previewPending,
    impact: ready ? timeline.impact : null,
    warnings: [...(ready ? timeline.warnings : []), ...(expired
      ? ["Có ngoại lệ mới kết thúc trước ngày áp dụng bộ quy tắc. Ngoại lệ đó sẽ không có tác dụng. Hãy kiểm tra lại ngày áp dụng."] : [])],
    confirmLabel: confirmLabel || (mode === "setDefault" ? RULE_IMPACT_DIALOG.setDefaultConfirm : undefined),
  };
}
