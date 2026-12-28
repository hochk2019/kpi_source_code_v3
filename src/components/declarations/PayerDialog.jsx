import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { requestV4Json } from "@/lib/v4WriteRequest.js";
import { formatDisplayDate } from "../../../packages/domain/src/format.js";

const field = "min-h-10 min-w-0 rounded border border-ds-border-subtle bg-ds-surface-card px-2 text-sm text-ds-text-primary";
const url = "/api/v4/mst-roles/";

function optionsFor(rows) {
  if (!rows.length) return [];
  const common = rows[0].decision.candidates.filter(a =>
    rows.every(r => r.decision.candidates.some(b => b.taxCode === a.taxCode)));
  if (rows.every(r => r.decision.direct)) common.push({ taxCode: "direct", name: "Trực tiếp" });
  return common;
}

export default function PayerDialog({ onClose, onChanged }) {
  const [initial] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const no = params.get("payerNo") || "";
    return params.get("payers") === "1" && /^\d{1,30}$/.test(no) ? no : "";
  });
  const [filter, setFilter] = useState({ q: initial, page: 1 });
  const [query, setQuery] = useState(initial);
  const [data, setData] = useState(null);
  const [ids, setIds] = useState([]);
  const [payer, setPayer] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const items = data?.items ?? [];
  const selected = items.filter(r => ids.includes(r.id));
  const options = optionsFor(selected);
  const primary = selected[0]?.decision.candidates[0]?.taxCode;
  const suggestion = !initial && primary && selected.every(r => r.decision.candidates[0]?.taxCode === primary) ? primary : "";
  const choice = payer || suggestion;
  const select = next => { setIds(next); setPayer(""); setNotice(""); };

  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    setIds([]);
    setPayer("");
    requestV4Json("GET", url + "pending-payers?" + new URLSearchParams(filter))
      .then(result => { if (active) setData(result); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [filter]);

  async function confirm() {
    if (!choice || !ids.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await requestV4Json("POST", url + "confirm-payers", {
        ids, payerTaxCode: choice === "direct" ? null : choice,
      });
      setNotice("Đã xác nhận " + result.changed + " tờ khai.");
      setFilter({ ...filter, page: 1 });
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent className="ds-dialog max-h-[90vh] min-w-0 overflow-y-auto sm:max-w-4xl">
      <DialogHeader>
        <DialogTitle>Xác nhận bên thuê</DialogTitle>
        <DialogDescription>Tờ chờ xác nhận ở tất cả các kỳ. Điểm giấy phép tạm tính chưa áp dụng loại trừ theo đại lý.</DialogDescription>
      </DialogHeader>
      <form className="flex flex-wrap gap-2" onSubmit={event => {
        event.preventDefault();
        setNotice("");
        setFilter({ page: 1, q: query.trim() });
      }}>
        <input className={field + " flex-1"} aria-label="Tìm tờ chờ xác nhận" placeholder="MST, doanh nghiệp, số tờ khai…"
          value={query} onChange={e => setQuery(e.target.value)} />
        <Button type="submit" variant="outline" disabled={busy}>Tìm</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => setFilter({ ...filter })}>Tải lại</Button>
      </form>
      {error && <p role="alert" className="text-sm text-ds-destructive-text">{error}</p>}
      {notice && <p role="status" className="text-sm text-ds-success-text">{notice}</p>}
      {!data && !error && <p role="status">Đang tải…</p>}
      {data && !items.length && <p>Không có tờ khai chờ xác nhận.</p>}
      {items.length > 0 && <>
        <div className="max-h-[43vh] min-w-0 overflow-auto rounded-md border border-ds-border-subtle">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-ds-surface-muted"><tr>
              <th className="p-2"><input type="checkbox" aria-label="Chọn trang này" disabled={busy}
                checked={ids.length === items.length} onChange={e => select(e.target.checked ? items.map(r => r.id) : [])} /></th>
              <th className="p-2">Tờ khai</th><th className="p-2">Doanh nghiệp</th><th className="p-2">Gợi ý</th>
            </tr></thead>
            <tbody>{items.map(r => <tr key={r.id} className="border-t border-ds-border-subtle">
              <td className="p-2"><input type="checkbox" aria-label={"Chọn tờ " + r.number + " " + (r.branch ?? "")}
                checked={ids.includes(r.id)} disabled={busy}
                onChange={e => select(e.target.checked ? [...ids, r.id] : ids.filter(id => id !== r.id))} /></td>
              <td className="whitespace-nowrap p-2">{r.number}{r.branch ? " / " + r.branch : ""}
                <span className="block text-xs text-ds-text-secondary">{formatDisplayDate(r.day)}</span></td>
              <td className="p-2">{r.company}<span className="block text-xs text-ds-text-secondary">{r.mst}</span></td>
              <td className="p-2">{initial ? "Chọn sau khi kiểm tra" : r.decision.candidates[0]?.name || "—"}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>{data.total} tờ · Trang {filter.page}</span>
          {data.total > 50 && <div className="flex gap-2">
            <Button variant="outline" disabled={busy || filter.page === 1} onClick={() => setFilter({ ...filter, page: filter.page - 1 })}>Trước</Button>
            <Button variant="outline" disabled={busy || filter.page * 50 >= data.total} onClick={() => setFilter({ ...filter, page: filter.page + 1 })}>Sau</Button>
          </div>}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1 text-sm">Bên thuê
            <select className={field} aria-label="Bên thuê" value={choice} disabled={busy || !options.length} onChange={e => setPayer(e.target.value)}>
              <option value="" disabled>Chọn bên thuê…</option>
              {options.map(a => <option key={a.taxCode} value={a.taxCode}>
                {a.name}{a.taxCode === "direct" ? "" : " · " + a.taxCode}{a.taxCode === suggestion ? " (gợi ý)" : ""}
              </option>)}
            </select>
          </label>
          <Button disabled={busy || !choice || !ids.length} onClick={confirm}>{busy ? "Đang lưu…" : "Xác nhận " + ids.length + " tờ"}</Button>
        </div>
        {ids.length > 0 && !options.length && <p role="status">Các tờ đã chọn không có bên thuê chung. Hãy chọn từng nhóm.</p>}
      </>}
    </DialogContent>
  </Dialog>;
}
