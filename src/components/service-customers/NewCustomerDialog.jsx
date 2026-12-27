import React, { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { classifyMst, isAssignableMstKind } from "@/lib/mstValidation.js";
import { toast } from "@/shared/toast";
import { customerInput, customerButton, saveCustomer } from "./customers.js";

export default function NewCustomerDialog({ items, initial = null, onSaved, onClose }) {
  const [taxCode, setTaxCode] = useState(initial?.taxCode ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const taxInput = useRef(null);
  const nameInput = useRef(null);
  const mst = classifyMst(taxCode);
  const digits = isAssignableMstKind(mst.kind) && !mst.leadingZeroLost ? mst.normalized : "";
  const existing = digits && (items.find((item) => item.id === "mst:" + digits)
    ?? items.find((item) => item.kind !== "unlisted" && item.taxCode === digits));
  const useExisting = existing && existing.name !== name.trim();

  const submit = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (busy || useExisting) return;
    if (!digits) {
      setError("Nhập MST 10, 12 hoặc 13 chữ số. Giữ đủ số 0 ở đầu.");
      taxInput.current?.focus();
      return;
    }
    if (!name.trim()) {
      setError("Nhập tên doanh nghiệp.");
      nameInput.current?.focus();
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { item } = await saveCustomer(name.trim(), digits);
      toast.success("Đã lưu khách dịch vụ.", { prefix: false });
      onSaved(item);
    } catch (err) {
      setBusy(false);
      setError(err?.message ?? String(err));
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent hideClose className="max-h-[90vh] overflow-y-auto overscroll-contain">
        <DialogTitle>Thêm khách dịch vụ</DialogTitle>
        <DialogDescription>Khách dịch vụ có thể lập phiếu điểm ngay khi chưa có tờ khai. Việc thêm khách không đổi phân công hay đại lý.</DialogDescription>
        <div className="grid min-w-0 gap-3 text-sm text-ds-text-primary" onKeyDown={(event) => {
          if (event.key === "Enter" && event.target.tagName === "INPUT") void submit(event);
        }}>
          <label className="grid gap-1">Mã số thuế
            <input ref={taxInput} name="serviceTaxCode" autoComplete="off" inputMode="numeric"
              disabled={busy} className={customerInput} value={taxCode}
              onChange={(event) => { setTaxCode(event.target.value); setError(""); }} />
          </label>
          <label className="grid gap-1">Tên doanh nghiệp
            <input ref={nameInput} name="serviceCompany" autoComplete="organization" maxLength={250}
              disabled={busy} className={customerInput} value={name}
              onChange={(event) => { setName(event.target.value); setError(""); }} />
          </label>
          {existing && (
            <div className="grid justify-items-start gap-2 rounded-md bg-ds-surface-muted p-3" role="status">
              <p>MST này đã có hồ sơ <strong>{existing.name}</strong>. {existing.service ? "Đã là khách dịch vụ." : "Giữ tên hồ sơ cũ khi thêm vai trò khách dịch vụ."}</p>
              {useExisting && !existing.service && (
                <Button type="button" variant="outline" className={customerButton} onClick={() => { setName(existing.name); setError(""); }}>Dùng tên đã có</Button>
              )}
            </div>
          )}
          {error && <p role="alert" className="text-ds-destructive-text">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" className={customerButton} disabled={busy} onClick={onClose}>Hủy</Button>
            {existing?.service ? (
              <Button type="button" className={customerButton} onClick={() => onSaved(existing)}>Dùng hồ sơ đã có</Button>
            ) : (
              <Button type="button" className={customerButton} onClick={submit} disabled={busy || Boolean(useExisting)}>{busy ? "Đang lưu…" : "Lưu khách dịch vụ"}</Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
