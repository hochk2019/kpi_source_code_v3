import React, { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import LicensePreviewCodes from "../LicensePreviewCodes.jsx";

const UNSELECTED = "__unselected__";
const pointFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const points = (value) => pointFormat.format(value);

function AgencyPreview({ preview }) {
  const { before, after, delta, skippedReviewed, changed, items } = preview;
  return (
    <section aria-label="Điểm KPI dự kiến" className="flex min-w-0 flex-col gap-2">
      <dl className="grid grid-cols-3 gap-3 rounded-md bg-ds-surface-muted px-3 py-2 text-sm">
        {[
          ["Trước", points(before)], ["Sau", points(after)], ["Chênh lệch", delta > 0 ? "+" + points(delta) : points(delta)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-ds-text-secondary">{label}</dt>
            <dd className="font-semibold tabular-nums text-ds-text-primary">{value}</dd>
          </div>
        ))}
      </dl>
      {skippedReviewed > 0 && <p className="text-sm text-ds-warning-text">Bỏ qua {skippedReviewed} tờ đã rà soát.</p>}
      {changed === 0 && <p className="text-sm text-ds-text-secondary">Không có tờ nào cần lưu.</p>}
      {items.length > 0 && (
        <div className="max-h-64 overflow-auto rounded-md border border-ds-border-subtle">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-ds-surface-muted text-ds-text-secondary">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Tờ khai</th>
                <th scope="col" className="px-3 py-2 font-medium">Đại lý trước → sau</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Điểm</th>
              </tr>
            </thead>
            <tbody className="text-ds-text-primary">
              {items.map((item) => (
                <tr key={item.id} className="border-t border-ds-border-subtle align-top">
                  <td className="px-3 py-2">
                    <span className="whitespace-nowrap font-medium">{item.number}{item.branch && ` / ${item.branch}`}</span>
                    <p className="text-xs text-ds-text-secondary">{item.company}</p>
                  </td>
                  <td className="px-3 py-2">
                    {item.beforeAgency} → {item.afterAgency}
                    {item.status === "reviewed" ? <p className="text-xs text-ds-warning-text">Đã rà soát</p> : null}
                    {item.beforeLicenses !== item.afterLicenses && (
                      <p className="text-xs text-ds-text-secondary">
                        Giấy phép tính điểm {item.beforeLicenses} → {item.afterLicenses}
                      </p>
                    )}
                    <LicensePreviewCodes item={item} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    {points(item.before)} → {points(item.after)}
                    {item.countOnly && <p className="text-xs text-ds-text-secondary">Chỉ đếm số tờ</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function AgencyEditDialog({ ids, mode, api, onClose, onApplied }) {
  const selectId = useId();
  const triggerRef = useRef(typeof document === "undefined" ? null : document.activeElement);
  const [catalog, setCatalog] = useState(null);
  const [chosen, setChosen] = useState(UNSELECTED);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const title = mode === "single" ? "Sửa đại lý tờ khai" : `Gán đại lý cho ${ids.length} tờ khai`;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await api.listManualAgencies();
        if (active) setCatalog(data.items);
      } catch (err) {
        if (active) setError(err.message);
      }
    })();
    return () => { active = false; };
  }, [api]);

  const selection = { ids, agencyKey: chosen || null, mode };
  const showPreview = async () => {
    setBusy("preview");
    setError("");
    setPreview(null);
    try {
      setPreview(await api.previewAgencyEdit(selection));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  const save = async () => {
    if (!preview?.changed) return;
    setBusy("save");
    setError("");
    let result;
    try {
      result = await api.applyAgencyEdit({ ...selection, token: preview.token });
    } catch (err) {
      setPreview(null);
      setError(err.message);
    } finally {
      setBusy("");
    }
    if (result) {
      onClose();
      onApplied(result);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        aria-label={title}
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          if (!(triggerRef.current instanceof HTMLElement) || !triggerRef.current.isConnected) return;
          event.preventDefault();
          triggerRef.current.focus();
        }}
      >
        <DialogTitle className="text-base font-semibold text-ds-text-primary">{title}</DialogTitle>
        <div className="flex flex-col gap-1">
          <label htmlFor={selectId} className="text-sm font-medium text-ds-text-primary">Đại lý</label>
          <select
            id={selectId}
            className="w-full rounded-md border border-ds-border-subtle bg-ds-surface-card px-3 py-2 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
            value={chosen}
            disabled={!!busy || catalog === null}
            onChange={(event) => {
              setChosen(event.target.value);
              setPreview(null);
              setError("");
            }}
          >
            <option disabled value={UNSELECTED}>
              {catalog === null ? (error ? "Chưa tải được danh mục" : "Đang tải đại lý…") : "Chọn đại lý…"}
            </option>
            <option value="">Bỏ gán đại lý</option>
            <option value="direct">Khách trực tiếp thuê Golden</option>
            {(catalog ?? []).map((item) => (
              <option key={item.key} value={item.key}>{item.name} · {item.taxCode || "Chưa có MST"}</option>
            ))}
          </select>
        </div>
        {error && <p role="alert" className="text-sm text-ds-destructive-text">{error}</p>}
        {preview && <AgencyPreview preview={preview} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={!!busy}>Hủy</Button>
          {preview ? (
            <Button type="button" disabled={!!busy || !preview.changed} onClick={save}>
              {busy === "save" ? "Đang lưu…" : "Lưu đại lý"}
            </Button>
          ) : (
            <Button type="button" disabled={!!busy || chosen === UNSELECTED} onClick={showPreview}>
              {busy === "preview" ? "Đang tính điểm…" : "Xem trước KPI"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
