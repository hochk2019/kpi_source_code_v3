import React, { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { classifyMst, isAssignableMstKind } from "@/lib/mstValidation.js";
import { requestV4Json } from "@/lib/v4WriteRequest.js";
import { toast } from "@/shared/toast";
import { customerButton, customerInput } from "./customers.js";

export default function NewPartnerDialog({ items, onClose, onSaved, onOpenProfile }) {
  const [rawTaxCode, setRawTaxCode] = useState("");
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [role, setRole] = useState("direct");
  const [opensDeclarations, setOpensDeclarations] = useState(false);
  const [handlesServices, setHandlesServices] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const taxInput = useRef(null);
  const nameInput = useRef(null);
  const serviceBox = useRef(null);
  const mst = classifyMst(rawTaxCode);
  const taxCode = isAssignableMstKind(mst.kind) && !mst.leadingZeroLost ? mst.normalized : "";
  const existing = taxCode && items.find((item) => item.taxCode === taxCode);
  const agency = role === "agency";

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (existing) return onOpenProfile(existing);
    if (!taxCode) {
      setError("Nhập MST 10, 12 hoặc 13 chữ số. Giữ đủ số 0 ở đầu.");
      return taxInput.current?.focus();
    }
    if (!name.trim()) {
      setError("Nhập tên doanh nghiệp.");
      return nameInput.current?.focus();
    }
    if (agency && !opensDeclarations && !handlesServices) {
      setError("Chọn ít nhất một công việc của đại lý.");
      return serviceBox.current?.focus();
    }
    setError("");
    setBusy(true);
    try {
      await requestV4Json("POST", "/api/v4/mst-roles/partners", {
        taxCode, name: name.trim(), role, ...(shortName.trim() ? { shortName: shortName.trim() } : {}),
        opensDeclarations: agency && opensDeclarations,
        handlesServices: !agency || handlesServices,
      });
      toast.success("Đã thêm đối tác.", { prefix: false });
      onSaved(taxCode);
    } catch (err) {
      setBusy(false);
      setError(err?.message || "Không lưu được đối tác. Hãy thử lại.");
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent hideClose className="max-h-[90dvh] overflow-y-auto overscroll-contain">
        <DialogTitle>Thêm đối tác</DialogTitle>
        <DialogDescription>Vai trò có hiệu lực từ hôm nay. Nếu MST đã có, mở hồ sơ để sửa vai trò.</DialogDescription>
        <form onSubmit={submit} onChange={() => setError("")} className="grid min-w-0 gap-3 text-sm text-ds-text-primary">
          <label className="grid gap-1">Mã số thuế
            <input ref={taxInput} name="partnerTaxCode" autoComplete="off" inputMode="numeric" disabled={busy}
              className={customerInput} value={rawTaxCode} onChange={(event) => setRawTaxCode(event.target.value)} />
          </label>
          {existing ? (
            <p role="status" className="break-words">MST này đã có hồ sơ <strong>{existing.name}</strong>.</p>
          ) : (
            <>
              <label className="grid gap-1">Tên doanh nghiệp
                <input ref={nameInput} name="partnerName" autoComplete="organization" maxLength={250} disabled={busy}
                  className={customerInput} value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              <label className="grid gap-1">Tên viết tắt (tùy chọn)
                <input maxLength={80} disabled={busy} className={customerInput}
                  value={shortName} onChange={(event) => setShortName(event.target.value)} />
              </label>
              <label className="grid gap-1">Vai trò
                <select name="partnerRole" value={role} className={customerInput}
                  onChange={(event) => setRole(event.target.value)} disabled={busy}>
                  <option value="direct">Khách dịch vụ lẻ</option>
                  <option value="agency">Đại lý thuê Golden</option>
                </select>
              </label>
              {agency ? (
                <fieldset disabled={busy} className="flex flex-wrap gap-x-5">
                  <legend className="font-medium">Phạm vi công việc</legend>
                  <label className="inline-flex min-h-11 items-center gap-2">
                    <input type="checkbox" name="opensDeclarations" checked={opensDeclarations}
                      onChange={(event) => setOpensDeclarations(event.target.checked)} />
                    Mở tờ khai
                  </label>
                  <label className="inline-flex min-h-11 items-center gap-2">
                    <input type="checkbox" name="handlesServices" ref={serviceBox} checked={handlesServices}
                      onChange={(event) => setHandlesServices(event.target.checked)} />
                    Dịch vụ khác
                  </label>
                </fieldset>
              ) : <p className="text-ds-text-secondary">Khách lẻ chỉ làm dịch vụ. Nếu cần mở tờ khai, thêm doanh nghiệp tại Gán MST.</p>}
            </>
          )}
          {error && <p role="alert" className="text-ds-destructive-text">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" className={customerButton} disabled={busy} onClick={onClose}>Hủy</Button>
            <Button type="submit" className={customerButton} disabled={busy}>
              {existing ? "Mở hồ sơ đã có" : busy ? "Đang lưu…" : "Lưu đối tác"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
