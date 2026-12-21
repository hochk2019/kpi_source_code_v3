import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HQ_AGENCY_CATALOG_COPY, fillAgencyCopy } from "./hqAgencyCatalogCopy.js";
import { agentsAfter } from "./model/agencyOverviewModel.js";

const copy = HQ_AGENCY_CATALOG_COPY.overview;
const DIALOG_CLASS = "border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-md";
const FIELD_CLASS =
  "h-9 w-full rounded-md border border-ds-border-subtle bg-ds-surface-card px-2 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring";

// Một hộp thoại cho 3 việc với doanh nghiệp của đại lý đang chọn (spec agency-machine-triage L1):
// mode "move" (chuyển sang đại lý khác), "remove" (gỡ), "add" (thêm doanh nghiệp vào đại lý).
// Lưu bằng saveBinding: thay cả danh sách đại lý của MST, giữ các đại lý khác của doanh nghiệp.
export default function AgencyCompanyDialog({ mode, agency, company, agencyLabels, api, onClose, onSaved }) {
  const [target, setTarget] = useState("");
  const [mst, setMst] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const label = agency?.label ?? "";
  const name = company?.company || company?.mst || "";
  const targets = (agencyLabels ?? []).filter((value) => value !== label);

  const save = async () => {
    setError("");
    let body;
    if (mode === "move") {
      if (!target) return setError(copy.needTarget);
      body = { mst: company.mst, company: company.company, agents: agentsAfter(company, label, "move", target) };
    } else if (mode === "remove") {
      body = { mst: company.mst, company: company.company, agents: agentsAfter(company, label, "remove") };
    } else {
      const cleanMst = mst.replace(/\s+/g, "");
      if (!cleanMst) return setError(copy.needMst);
      const existing = (agency?.companies ?? []).find((item) => item.mst === cleanMst);
      body = { mst: cleanMst, company: companyName.trim() || existing?.company || "", agents: agentsAfter(existing ?? { otherAgencies: [] }, label, "add") };
    }
    setSaving(true);
    try {
      await api.saveBinding(body);
      const toastName = body.company || body.mst;
      const message =
        mode === "move" ? fillAgencyCopy(copy.moved, { company: toastName, label: target })
        : mode === "remove" ? fillAgencyCopy(copy.removed, { company: toastName, label })
        : fillAgencyCopy(copy.added, { company: toastName, label });
      onSaved?.(message);
    } catch (caught) {
      setError(caught?.message || copy.saveError);
    } finally {
      setSaving(false);
    }
  };

  const title =
    mode === "move" ? fillAgencyCopy(copy.moveTitle, { company: name })
    : mode === "remove" ? fillAgencyCopy(copy.removeTitle, { company: name, label })
    : fillAgencyCopy(copy.addTitle, { label });

  return (
    <Dialog open onOpenChange={(next) => { if (!next && !saving) onClose?.(); }}>
      <DialogContent className={DIALOG_CLASS}>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ds-text-primary">{title}</DialogTitle>
            <DialogDescription className="text-sm text-ds-text-secondary">
              {mode === "remove" ? fillAgencyCopy(copy.removeBody, { label }) : mode === "add" ? copy.addHint : company?.mst}
            </DialogDescription>
          </DialogHeader>
          {mode === "move" ? (
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{copy.moveTarget}</span>
              <select name="target" className={FIELD_CLASS} value={target} onChange={(event) => setTarget(event.target.value)}>
                <option value="">{copy.movePlaceholder}</option>
                {targets.map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>
          ) : null}
          {mode === "add" ? (
            <>
              <label className="grid gap-1 text-sm">
                <span className="font-medium">{copy.addMst}</span>
                <input name="mst" inputMode="numeric" autoComplete="off" className={FIELD_CLASS} value={mst} onChange={(event) => setMst(event.target.value)} placeholder="0101234567…" />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="font-medium">{copy.addCompanyName}</span>
                <input name="company" autoComplete="off" className={FIELD_CLASS} value={companyName} onChange={(event) => setCompanyName(event.target.value)} />
              </label>
            </>
          ) : null}
          {error ? <p className="text-sm text-ds-destructive" role="alert">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onClose?.()} disabled={saving}>{copy.cancel}</Button>
            <Button type="submit" variant={mode === "remove" ? "destructive" : "default"} disabled={saving}>
              {saving ? copy.saving : mode === "move" ? copy.moveSave : mode === "remove" ? copy.removeConfirm : copy.addSave}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
