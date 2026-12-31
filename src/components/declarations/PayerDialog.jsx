import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { requestV4Json } from "@/lib/v4WriteRequest.js";
import LicensePreviewCodes from "./LicensePreviewCodes.jsx";
import { formatDisplayDate } from "../../../packages/domain/src/format.js";

const field = "min-h-11 lg:min-h-10 min-w-0 rounded border border-ds-border-subtle bg-ds-surface-card px-2 text-sm text-ds-text-primary";
const url = "/api/v4/mst-roles/";
const keyOf = a => a.legacyKey || a.taxCode;
const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });
const modes = { pending: "Chờ xác nhận", review: "Rà soát đại lý" };

function proposal(decision) {
  if (decision.state === "direct") return "direct";
  return decision.state === "agency" ? decision.payerLegacyKey || decision.payerTaxCode : "";
}

function initialFilter() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("payers") === "1") {
    const no = params.get("payerNo") || "";
    const mst = params.get("payerMst") || "";
    if (/^\d{1,30}$/.test(no)) return { q: no, page: 1, mode: "pending" };
    if (/^\d{10}(?:\d{2}|-?\d{3})?$/.test(mst)) {
      const exactMst = mst.replace("-", "");
      return { q: exactMst, exactMst, page: 1, mode: "review" };
    }
  }
  return { q: "", page: 1, mode: "pending" };
}

function optionsFor(rows) {
  if (!rows.length) return [];
  const common = rows[0].decision.candidates.filter(a =>
    keyOf(a) && rows.every(r => r.decision.candidates.some(b => keyOf(b) === keyOf(a))));
  if (rows.every(r => r.decision.direct)) common.push({ taxCode: "direct", name: "Trực tiếp" });
  return common;
}

export default function PayerDialog({ onClose, onChanged }) {
  const [filter, setFilter] = useState(initialFilter);
  const [query, setQuery] = useState(filter.q);
  const review = filter.mode === "review";
  const [data, setData] = useState(null);
  const [ids, setIds] = useState([]);
  const [payer, setPayer] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState(null);
  const [stale, setStale] = useState(false);
  const items = data?.items ?? [];
  const selected = items.filter(r => ids.includes(r.id));
  const options = optionsFor(selected);
  const select = next => {
    const rows = items.filter(r => next.includes(r.id));
    const first = rows.length ? proposal(rows[0].decision) : "";
    const same = first && rows.every(r => proposal(r.decision) === first);
    setIds(next);
    setPayer(same && optionsFor(rows).some(a => keyOf(a) === first) ? first : "");
    setNotice("");
    setPreview(null);
  };

  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    setIds([]);
    setPayer("");
    setPreview(null);
    setStale(false);
    requestV4Json("GET", url + "pending-payers?" + new URLSearchParams(filter))
      .then(result => { if (active) setData(result); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [filter]);

  async function submit() {
    if (!payer || !ids.length || busy || stale) return;
    setBusy(true);
    setError("");
    try {
      const body = { ids, payerTaxCode: payer === "direct" ? null : payer, mode: filter.mode };
      if (!preview) {
        const result = await requestV4Json("POST", url + "preview-payers", body);
        if (!result?.token || result.items?.length !== ids.length || !ids.every(id => result.items.some(r => r.id === id))) {
          throw new Error("Bản xem trước chưa đủ tờ khai. Hãy tải lại danh sách.");
        }
        setPreview(result);
        return;
      }
      const result = await requestV4Json("POST", url + "confirm-payers", { ...body, token: preview.token });
      setPreview(null);
      setNotice("Đã xác nhận " + result.changed + " tờ khai.");
      setFilter({ ...filter, page: 1 });
      onChanged();
    } catch (err) {
      setPreview(null);
      setStale(err.status === 409);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent className="ds-dialog max-h-[90vh] min-w-0 grid-cols-[minmax(0,1fr)] overflow-y-auto overscroll-contain sm:max-w-5xl">
      <DialogHeader>
        <DialogTitle>Xác nhận bên thuê</DialogTitle>
        <DialogDescription>{review
          ? "Từ 01/12/2026, rà soát tờ thiếu đại lý hoặc đã tự gán khác với quan hệ có hiệu lực ngày khai."
          : "Tờ chờ xác nhận ở tất cả các kỳ. Nếu điểm giấy phép phụ thuộc vào bên thuê, hệ thống sẽ chờ xác nhận trước khi cộng điểm cho mã đó."}</DialogDescription>
      </DialogHeader>
      {!preview && <>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Danh sách bên thuê">
        {Object.entries(modes).map(([mode,label]) => <Button key={mode} aria-pressed={filter.mode === mode}
          variant={filter.mode === mode ? "default" : "outline"} disabled={busy}
          onClick={() => { setNotice(""); setQuery(filter.q); setFilter({ ...filter, mode, page: 1 }); }}>{label}</Button>)}
      </div>
      <form className="flex flex-wrap gap-2" onSubmit={event => {
        event.preventDefault();
        if (busy) return;
        setNotice("");
        const q = query.trim();
        setFilter({ mode: filter.mode, page: 1, q, ...(q === filter.exactMst ? { exactMst: q } : {}) });
      }}>
        <input className={field + " flex-1"} name="payerQuery" disabled={busy}
          aria-label={review ? "Tìm tờ cần rà soát" : "Tìm tờ chờ xác nhận"} placeholder="MST, doanh nghiệp, số tờ khai…"
          value={query} onChange={e => setQuery(e.target.value)} />
        <Button type="submit" variant="outline" disabled={busy}>Tìm</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => setFilter({ ...filter })}>Tải lại</Button>
      </form>
      </>}
      {error && <p role="alert" className="text-sm text-ds-destructive-text">{error}</p>}
      {notice && <p role="status" className="text-sm text-ds-success-text">{notice}</p>}
      {!data && !error && <p role="status">Đang tải…</p>}
      {data && !items.length && <p>{review ? "Không có tờ khai cần rà soát." : "Không có tờ khai chờ xác nhận."}</p>}
      {preview && <>
        <p role="status" className="text-sm">
          {ids.length} tờ khai. Tổng KPI <strong>{number.format(preview.before)} → {number.format(preview.after)} điểm</strong>
          {" (" + (preview.delta > 0 ? "+" : "") + number.format(preview.delta) + " điểm). Chưa lưu thay đổi."}
        </p>
        <div className="max-h-[45vh] overflow-auto rounded-md border border-ds-border-subtle">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-ds-surface-muted"><tr>
              <th className="p-2">Tờ khai</th><th className="hidden p-2 sm:table-cell">Doanh nghiệp</th>
              <th className="hidden p-2 sm:table-cell">Bên thuê cũ</th><th className="hidden p-2 sm:table-cell">Bên thuê mới</th>
              <th className="hidden p-2 text-right sm:table-cell">Điểm trước</th><th className="hidden p-2 text-right sm:table-cell">Điểm sau</th>
              <th className="p-2 text-right sm:hidden">Trước → Sau</th>
            </tr></thead>
            <tbody>{selected.map(r => {
              const item = preview.items.find(i => i.id === r.id);
              return <tr key={r.id} className="border-t border-ds-border-subtle">
                <td className="whitespace-nowrap p-2">{r.number}{r.branch ? " / " + r.branch : ""}
                  <span className="block text-xs text-ds-text-secondary">{formatDisplayDate(r.day)}</span>
                  <span className="block text-xs text-ds-text-secondary sm:hidden">MST {r.mst}</span>
                  <LicensePreviewCodes item={item} />
                </td>
                <td className="hidden p-2 sm:table-cell">{r.company}<span className="block text-xs text-ds-text-secondary">{r.mst}</span></td>
                <td className="hidden p-2 sm:table-cell">{item.beforeAgency || "—"}</td><td className="hidden p-2 sm:table-cell">{item.afterAgency || "Trực tiếp"}</td>
                <td className="hidden p-2 text-right tabular-nums sm:table-cell">{number.format(item.before)}</td>
                <td className="hidden p-2 text-right tabular-nums sm:table-cell">{number.format(item.after)}</td>
                <td className="break-words p-2 text-right tabular-nums sm:hidden">
                  {item.beforeAgency || "—"} → {item.afterAgency || "Trực tiếp"}
                  <span className="block font-medium">{number.format(item.before)} → {number.format(item.after)} điểm</span>
                </td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={() => setPreview(null)}>Đổi lựa chọn</Button>
          <Button disabled={busy} onClick={submit}>{busy ? "Đang lưu…" : "Xác nhận " + ids.length + " tờ"}</Button>
        </div>
      </>}
      {!preview && items.length > 0 && <>
        <div className="max-h-[43vh] min-w-0 overflow-auto rounded-md border border-ds-border-subtle">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-ds-surface-muted"><tr>
              <th className="p-2"><input type="checkbox" aria-label="Chọn trang này" disabled={busy}
                checked={ids.length === items.length} onChange={e => select(e.target.checked ? items.map(r => r.id) : [])} /></th>
              <th className="p-2">Tờ khai</th><th className="p-2">Doanh nghiệp</th><th className="p-2">Hiện tại</th>
              <th className="p-2">Bên thuê theo ngày khai</th>
            </tr></thead>
            <tbody>{items.map(r => <tr key={r.id} className="border-t border-ds-border-subtle">
              <td className="p-2"><input type="checkbox" aria-label={"Chọn tờ " + r.number + " " + (r.branch ?? "")}
                checked={ids.includes(r.id)} disabled={busy}
                onChange={e => select(e.target.checked ? [...ids, r.id] : ids.filter(id => id !== r.id))} /></td>
              <td className="whitespace-nowrap p-2">{r.number}{r.branch ? " / " + r.branch : ""}
                <span className="block text-xs text-ds-text-secondary">{formatDisplayDate(r.day)}</span></td>
              <td className="p-2">{r.company}<span className="block text-xs text-ds-text-secondary">{r.mst}</span></td>
              <td className="p-2">{r.agency || "—"}
                {r.decision.rawAgency && <span className="block text-xs text-ds-warning-text">Nguồn nhập: {r.decision.rawAgency}</span>}
              </td>
              <td className="p-2">{optionsFor([r]).map(a => a.name).join(", ") || "Chưa có bên thuê phù hợp"}
                <span className="block text-xs text-ds-text-secondary">{r.decision.source === "legacy" ? "Liên kết HQ cũ" : "Vai trò MST"}</span>
              </td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>{number.format(data.total)} tờ · Trang {filter.page}/{Math.ceil(data.total / 50)}</span>
          {data.total > 50 && <div className="flex gap-2">
            <Button variant="outline" disabled={busy || filter.page === 1} onClick={() => setFilter({ ...filter, page: filter.page - 1 })}>Trước</Button>
            <Button variant="outline" disabled={busy || filter.page * 50 >= data.total} onClick={() => setFilter({ ...filter, page: filter.page + 1 })}>Sau</Button>
          </div>}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1 text-sm">Bên thuê
            <select className={field} name="payer" aria-label="Bên thuê" value={payer} disabled={busy || !options.length} onChange={e => setPayer(e.target.value)}>
              <option value="" disabled>Chọn bên thuê…</option>
              {options.map(a => <option key={keyOf(a)} value={keyOf(a)}>
                {a.name}{a.taxCode === "direct" ? "" : " · " + (a.taxCode || "Chưa có MST")}
              </option>)}
            </select>
          </label>
          <Button disabled={busy || stale || !payer || !ids.length} onClick={submit}>{busy ? "Đang tính điểm…" : "Xem trước KPI"}</Button>
        </div>
        {ids.length > 0 && !options.length && <p role="status">{selected.some(r => !optionsFor([r]).length)
          ? "Kiểm tra vai trò MST có hiệu lực vào ngày khai rồi tải lại danh sách."
          : "Các tờ đã chọn không có bên thuê chung. Hãy chọn từng nhóm."}</p>}
      </>}
    </DialogContent>
  </Dialog>;
}
