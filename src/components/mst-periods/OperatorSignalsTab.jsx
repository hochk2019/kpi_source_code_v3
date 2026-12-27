import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDisplayDate } from "../../../packages/domain/src/format.js";
import { acknowledgeOperatorSignal, readOperatorSignals, SIGNALS_EVENT } from "./operatorSignalsApi.js";

const kinds = { handover: "Có thể đã chuyển giao", share: "Nhiều người cùng làm", assist: "Hỗ trợ lặp lại" };
const stages = { full: "Làm trọn tờ", draft: "Nhập nháp", provisional: "Truyền nháp", official: "Truyền chính thức" };
const linkClass = "text-ds-accent underline-offset-2 hover:underline";
const dateText = (day) => formatDisplayDate(day) || "—";

function SignalDetails({ row, busy, onAck }) {
  const direction = row.isExport ? "chiều xuất" : "chiều nhập";
  const mstLink = new URLSearchParams({ section: "operations", tab: "mst-hq", mst: row.mst });
  return <div className="space-y-3 border-t border-ds-border-subtle px-3 py-3">
    <p className="text-sm text-ds-text-primary">
      {row.person} · {stages[row.stage]} {row.hits}/{row.total} tờ đã xác định người làm · {row.days} ngày
    </p>
    <p className="text-xs text-ds-text-secondary">
      Giai đoạn xem {dateText(row.firstDay)} – {dateText(row.lastDay)}. Kiểm tra phân công {direction} trước khi lưu thay đổi.
    </p>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm">
      <thead className="bg-ds-surface-muted text-ds-text-secondary"><tr>
        {["Số tờ khai", "Ngày khai", "Nhập nháp", "Truyền nháp", "Truyền chính thức"].map(label => <th key={label} scope="col" className="px-3 py-2">{label}</th>)}
      </tr></thead>
      <tbody>{row.rows.map(decl => {
        const target = new URLSearchParams({ section: "operations", tab: "import", importTab: "list", q: decl.no,
          range: "custom", from: decl.day, to: decl.day, decl: decl.key });
        return <tr key={decl.key} className="border-b border-ds-border-subtle">
          <td className="px-3 py-2"><a className={linkClass} href={"?" + target}>{decl.no}</a></td>
          <td className="px-3 py-2">{dateText(decl.day)}</td>
          <td className="px-3 py-2">{decl.draft || "—"}</td><td className="px-3 py-2">{decl.provisional || "—"}</td><td className="px-3 py-2">{decl.official || "—"}</td>
        </tr>;
      })}</tbody>
    </table></div>
    <div className="flex flex-wrap items-center gap-2">
      <a className={linkClass} href={"?" + mstLink}>Mở Gán MST để kiểm tra</a>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onAck(row, "support")}>Xác nhận hỗ trợ</Button>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onAck(row, "later")}>Nhắc lại sau 7 ngày</Button>
    </div>
  </div>;
}

export default function OperatorSignalsTab() {
  const [days, setDays] = useState(90);
  const [opened, setOpened] = useState("");
  const [items, setItems] = useState(null);
  const [page,setPage] = useState(1);
  const [paging,setPaging] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    void readOperatorSignals(days,false,page).then(result => {
      if (!active) return;
      setItems(result.items ?? []);
      setPaging({ count:result.count, page:result.page ?? 1, size:result.size ?? 25 });
      if (days === 90) window.dispatchEvent(new CustomEvent(SIGNALS_EVENT, { detail: { count: result.count } }));
    }).catch(err => { if (active) { setItems([]); setError(err.message); } });
    return () => { active = false; };
  }, [days, page, revision]);

  const reload = useCallback(() => { setItems(null); setError(""); setRevision(n => n + 1); }, []);
  const ack = async (row, action) => {
    setBusy(true);
    setError("");
    try {
      await acknowledgeOperatorSignal(row, days, action);
      setOpened("");
      reload();
      if (days !== 90) window.dispatchEvent(new CustomEvent(SIGNALS_EVENT));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return <section className="space-y-3 py-3" aria-label="Cần xem phân công">
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2 text-sm text-ds-text-secondary">
        Khoảng xem
        <select value={days} disabled={busy} onChange={event => { setDays(Number(event.target.value)); setPage(1); setOpened(""); setError(""); setItems(null); }}
          className="rounded border border-ds-border-subtle bg-ds-surface-card px-2 py-1.5 text-ds-text-primary">
          <option value={90}>90 ngày</option><option value={30}>30 ngày</option>
        </select>
      </label>
      <span role="status" className="text-sm text-ds-text-secondary">{items ? (paging?.count ?? 0) + " dấu hiệu cần xem" : "Đang tải…"}</span>
      <Button type="button" size="sm" variant="outline" onClick={reload} disabled={busy}>Tải lại</Button>
    </div>
    {error ? <p role="alert" className="text-sm text-ds-destructive-text">{error}</p> : null}
    {items?.length === 0 && !error ? <p className="text-sm text-ds-text-secondary">Chưa có dấu hiệu cần xem trong khoảng đã chọn.</p> : null}
    {items?.length ? <div className="divide-y divide-ds-border-subtle rounded-md border border-ds-border-subtle bg-ds-surface-card">
      {items.map(row => <article key={row.id}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <div className="min-w-0">
            <p className="font-medium text-ds-text-primary">{row.company || row.mst}</p>
            <p className="text-sm text-ds-text-secondary">{row.mst} · {row.isExport ? "Xuất" : "Nhập"} · {row.assignee} / {row.person} · <span>{kinds[row.kind]}</span></p>
          </div>
          <Button type="button" variant="outline" size="sm" aria-expanded={opened === row.id}
            onClick={() => setOpened(opened === row.id ? "" : row.id)}>{opened === row.id ? "Thu gọn" : "Xem tờ khai"}</Button>
        </div>
        {opened === row.id ? <SignalDetails row={row} busy={busy} onAck={ack} /> : null}
      </article>)}
    </div> : null}
    {items && paging && paging.count > paging.size ? <div className="flex items-center gap-2 text-sm text-ds-text-secondary">
      <Button type="button" size="sm" variant="outline" disabled={busy || paging.page === 1}
        onClick={() => { setPage(paging.page - 1); setItems(null); setOpened(""); }}>Trang trước</Button>
      <span>{paging.page}/{Math.ceil(paging.count/paging.size)}</span>
      <Button type="button" size="sm" variant="outline" disabled={busy || paging.page * paging.size >= paging.count}
        onClick={() => { setPage(paging.page + 1); setItems(null); setOpened(""); }}>Trang sau</Button>
    </div> : null}
  </section>;
}
