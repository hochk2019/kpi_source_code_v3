import React, { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { classifyMst, isAssignableMstKind } from "@/lib/mstValidation.js";
import { toast } from "@/shared/toast";
import { customerInput, customerButton, customerRole, saveCustomer } from "./customers.js";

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

  const submit = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (busy || existing) return;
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
      const profile = await saveCustomer(name.trim(), digits);
      toast.success("Đã lưu khách dịch vụ.", { prefix: false });
      onSaved({
        id: "mst:" + profile.taxCode, taxCode: profile.taxCode, name: profile.name,
        kind: "service", service: true, role: "direct",
      });
    } catch (err) {
      setBusy(false);
      setError(err?.message ?? String(err));
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent hideClose className="max-h-[90vh] overflow-y-auto overscroll-contain">
        <DialogTitle>Thêm khách dịch vụ</DialogTitle>
        <DialogDescription>Hồ sơ mới là khách dịch vụ lẻ từ hôm nay. Nếu MST đã có, chọn hồ sơ đó để giữ nguyên vai trò.</DialogDescription>
        <div className="grid min-w-0 gap-3 text-sm text-ds-text-primary" onKeyDown={(event) => {
          if (event.key === "Enter" && event.target.tagName === "INPUT") void submit(event);
        }}>
          <label className="grid gap-1">Mã số thuế
            <input ref={taxInput} name="serviceTaxCode" autoComplete="off" inputMode="numeric"
              disabled={busy} className={customerInput} value={taxCode}
              onChange={(event) => { setTaxCode(event.target.value); setError(""); }} />
          </label>
          {existing ? (
            <p className="break-words" role="status"><strong>{existing.name}</strong> · {customerRole(existing)}</p>
          ) : (
            <label className="grid gap-1">Tên doanh nghiệp
              <input ref={nameInput} name="serviceCompany" autoComplete="organization" maxLength={250}
                disabled={busy} className={customerInput} value={name}
                onChange={(event) => { setName(event.target.value); setError(""); }} />
            </label>
          )}
          {error && <p role="alert" className="text-ds-destructive-text">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" className={customerButton} disabled={busy} onClick={onClose}>Hủy</Button>
            {existing ? (
              <Button type="button" className={customerButton} onClick={() => onSaved(existing)}>Dùng hồ sơ đã có</Button>
            ) : (
              <Button type="button" className={customerButton} onClick={submit} disabled={busy}>{busy ? "Đang lưu…" : "Lưu khách dịch vụ"}</Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
