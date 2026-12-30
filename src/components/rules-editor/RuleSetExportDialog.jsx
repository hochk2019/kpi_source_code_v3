import React, { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { isoToDisplayDate } from "@/components/ui/date-input.utils";
import { savedRuleEdition } from "./model/savedRuleEdition.js";

export default function RuleSetExportDialog({ collection, initialId, onClose }) {
  const [selectedId, setSelectedId] = useState(initialId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saved = collection.sets.find((item) => item.id === selectedId);
  const entry = saved ? savedRuleEdition(saved, collection) : null;
  const close = () => { if (!busy) onClose(); };

  async function download() {
    if (!entry || busy) return;
    setBusy(true);
    setError("");
    try {
      const { downloadRuleSetWorkbook } = await import("./ruleSetWorkbook.js");
      await downloadRuleSetWorkbook(entry);
      onClose();
    } catch {
      setError("Không thể tạo file Excel. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[560px]">
        <DialogTitle>Xuất Excel để in</DialogTitle>
        <DialogDescription>File Excel lấy phiên bản đã lưu của bộ quy tắc được chọn.</DialogDescription>
        <label className="grid gap-1.5 text-sm font-medium">
          Bộ quy tắc cần in
          <select
            className="min-h-10 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-3 focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            value={selectedId} disabled={busy} onChange={(event) => {
              setSelectedId(event.target.value);
              setError("");
            }}
          >
            {!saved && <option value="">Chọn bộ quy tắc</option>}
            {collection.sets.map((item) => <option key={item.id} value={item.id}>
              {item.name || "Bộ quy tắc"}{item.version ? ` · Phiên bản ${item.version}` : ""}
            </option>)}
          </select>
        </label>
        {entry && <section className="overflow-hidden rounded-lg border border-ds-border-subtle">
          <header className="bg-ds-surface-muted px-4 py-3">
            <h3 className="break-words font-semibold">{saved.name || "Bộ quy tắc KPI"}</h3>
            <p className="text-sm text-ds-text-secondary">
              {[`Phiên bản ${saved.version ?? "—"}`, entry.effectiveFrom && `Hiệu lực từ ${isoToDisplayDate(entry.effectiveFrom)}`, entry.status].filter(Boolean).join(" · ")}
            </p>
          </header>
          <ul className="space-y-1 px-4 py-3 text-sm">
            <li>Nhóm loại hình và bậc điểm</li>
            <li>Giấy phép và loại trừ theo đại lý HQ</li>
            <li>Điểm cộng C/O và phân luồng</li>
          </ul>
          <p className="border-t border-ds-border-subtle px-4 py-2 text-sm text-ds-text-secondary">
            Một sheet · Khổ A4 dọc · Lặp tên bộ và phiên bản trên mỗi trang in
          </p>
        </section>}
        {error && <p role="alert" className="text-sm text-ds-destructive-text">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={close}>Hủy</Button>
          <Button type="button" disabled={!entry || busy} onClick={() => void download()}>
            <Download className="size-4" aria-hidden="true" />
            {busy ? "Đang tạo file…" : "Tải Excel"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
