import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDisplayDate } from "../../../../packages/domain/src/format.js";
import { operatorReviewApi } from "./operatorReviewApi.js";

const fieldClass = "min-h-9 max-w-full rounded border border-ds-border-subtle bg-ds-surface-card px-2 text-ds-text-primary";
const kinds = {
  cover: "Làm hộ", transmit: "Truyền hộ", draft: "Nháp hộ", provisional: "Truyền nháp hộ",
  review: "Cần xác minh", xml: "XML cần xem",
};
const sources = {
  pending: "Cần xử lý", suggestion: "Xử lý tại đây", list: "Xử lý ở danh sách", additional: "Gợi ý thêm",
  settled: "Đã chốt thủ công", manual: "Đã xác minh", auto: "Đã xử lý tự động", undo: "Đã hoàn tác",
  edited: "Đã sửa tay", reviewed: "Đã rà soát", split: "Đã tự chia", preview: "Chỉ xem",
};
const decisionTime = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric",
});

function reviewLabel(item) {
  const label = sources[item.source];
  if (item.source === "settled") {
    if (item.afterStaff && item.afterStaff !== item.staff) return label + " · Đã đổi người sau khi chốt";
    if (item.decision === "keep") return label + " · Giữ người được gán";
    return item.afterStaff ? label + " · Tính cho " + item.afterStaff : label;
  }
  if (["reviewed", "edited", "split", "list"].includes(item.source) ||
    (item.decision && ["review", "xml"].includes(item.kind))) return label;
  return [label, kinds[item.kind]].filter(Boolean).join(" · ");
}
const stages = [["draft", "Nhập nháp"], ["provisional", "Truyền nháp"], ["official", "Truyền chính thức"]];
const emptyQuery = { from: "", to: "", mst: "", kind: "", source: "", previewSplit: "", page: 1 };

function ReviewSettings({ initial, onSaved, api }) {
  const [form, setForm] = useState({ ...initial, list: initial.taxCodes.join(", ") });
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const set = (key, value) => setForm(prev => ({ ...prev, [key]: value }));
  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setStatus("");
    try {
      const { mode, scope, from, list } = form;
      const taxCodes = [...new Set(list.split(/[\s,;]+/).filter(Boolean).map(value => value.replace(/-/g,"")))];
      await api.saveSettings({ mode,scope,from,taxCodes });
      setStatus("Đã lưu chế độ.");
      onSaved();
    } catch (err) {
      setStatus(err.message);
    } finally {
      setSaving(false);
    }
  };
  return <form className="space-y-2 border-b border-ds-border-subtle pb-3" onSubmit={save}>
    <div className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-xs text-ds-text-secondary">
        Chế độ
        <select className={fieldClass} value={form.mode} onChange={ev => set("mode",ev.target.value)}>
          <option value="off">Tắt</option><option value="suggest">Chỉ gợi ý</option><option value="auto">Tự xử lý</option>
        </select>
      </label>
      {form.mode === "auto" ? <>
        <label className="grid gap-1 text-xs text-ds-text-secondary">
          Phạm vi
          <select className={fieldClass} value={form.scope} onChange={ev => set("scope",ev.target.value)}>
            <option value="selected">MST được chọn</option><option value="all">Toàn hệ thống trừ MST đang chia</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs text-ds-text-secondary">
          Áp dụng từ ngày khai
          <input className={fieldClass} type="date" min="2026-12-01" required value={form.from} onChange={ev => set("from",ev.target.value)} />
        </label>
        {form.scope === "selected" ? <label className="grid min-w-0 flex-1 gap-1 text-xs text-ds-text-secondary">
          MST tự xử lý
          <input required className={fieldClass} value={form.list} placeholder="Ngăn cách bằng dấu phẩy"
            onChange={ev => set("list",ev.target.value)} />
        </label> : null}
      </> : null}
      <Button type="submit" size="sm" disabled={saving}>{saving ? "Đang lưu…" : "Lưu chế độ"}</Button>
    </div>
    {form.mode === "auto" ? <p className="text-xs text-ds-text-secondary">
      Chỉ áp dụng cho tờ mới ghi sau khi bật. Tờ cũ và MST đang chia có thể xem trước ở dưới.
    </p> : null}
    {status ? <p className="text-sm text-ds-text-secondary" role="status">{status}</p> : null}
  </form>;
}

function ReviewCase({ item, onSaved, api }) {
  const [action,setAction] = useState("");
  const [staff,setStaff] = useState(item.target || item.staff);
  const [reason,setReason] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const decide = async (next) => {
    setBusy(true);
    setError("");
    try {
      await api.decide({ action:next,key:item.key,token:item.token,staff,reason });
      setAction("");
      await onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return <div className="space-y-2 border-t border-ds-border-subtle p-3 text-sm text-ds-text-secondary">
    {item.reason ? <p>{item.reason}</p> : null}
    {item.source === "list" ? <p className="font-medium text-ds-warning-text">
      Quay lại Danh sách tờ khai, chọn tờ này rồi bấm “Xử lý lệch” để kiểm tra và chốt.
    </p> : null}
    {item.source === "additional" ? <p>Người đang nhận điểm đã khớp với đề xuất. Có thể bỏ qua nếu chỉ cần xử lý tờ lệch.</p> : null}
    <p>Phụ trách {item.assignee || "chưa rõ"} · Đang tính cho {item.staff || "chưa gán"}
      {item.target && ["suggestion","preview"].includes(item.source) ? " · Đề xuất tính cho " + item.target : ""}</p>
    <dl className="grid gap-2 sm:grid-cols-3">
      {stages.map(([id,label])=>{
        const entry = item.evidence?.[id];
        return <div key={id}><dt className="font-medium text-ds-text-primary">{label}</dt>
          <dd>{entry?.person || (!entry?.pc ? "Chưa rõ" : "Máy " + entry.pc)}
            {entry?.person && entry.pc ? " · " + entry.pc : ""}</dd>
          {entry?.at ? <dd className="text-xs">{formatDisplayDate(entry.at.slice(0,10))} {entry.at.slice(11,19)}</dd> : null}
        </div>;
      })}
    </dl>
    {item.evidence?.localDraftEditor ? <p>Có nhật ký sửa tại Golden của {item.evidence.localDraftEditor}.</p> : null}
    {item.decidedBy ? <p>KPI trước khi chốt {item.beforeStaff || "chưa gán"} · {item.decidedBy}
      {item.decidedAt && Number.isFinite(Date.parse(item.decidedAt)) ? " · " + decisionTime.format(new Date(item.decidedAt)) : ""}</p> : null}
    {item.afterStaff && item.afterStaff !== item.staff ? <p className="text-ds-warning-text">
      Khi chốt, tờ này được tính cho {item.afterStaff}. Người đang nhận điểm đã thay đổi.
    </p> : null}
    {item.legacy ? <p>Trước 01/12/2026 · chỉ xem bằng chứng.</p> : null}
    {item.split ? <p>MST đang chia theo người truyền. Xem người nhận điểm dự kiến trước khi đổi cách xử lý trong Gán MST.</p> : null}
    {item.protected ? <p>Chỉ xem. Không thể ghi đè quyết định hoặc dữ liệu đã được bảo vệ tại đây.</p> : null}
    {item.evidenceChanged ? <p className="text-ds-warning-text">Bằng chứng đã đổi kể từ lần chốt. Hãy kiểm tra các công đoạn trước khi điều chỉnh.</p> : null}
    {error ? <p role="alert" className="text-ds-destructive-text">{error}</p> : null}
    {item.canDecide ? <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void decide("keep")}>Giữ người phụ trách</Button>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setAction("assign")}>Xác minh người làm</Button>
      {item.canUndo ? <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setAction("undo")}>Hoàn tác</Button> : null}
    </div> : null}
    {action ? <div className="flex flex-wrap items-end gap-2">
      {action === "assign" ? <label className="grid gap-1">
        Người được tính KPI
        <select className={fieldClass} value={staff} onChange={ev=>setStaff(ev.target.value)}>
          <option value="">Chọn nhân viên</option>
          {item.choices.map(name=><option key={name} value={name}>{name}</option>)}
        </select>
      </label> : null}
      <label className="grid min-w-0 grow gap-1">
        Lý do
        <input className={fieldClass} value={reason} maxLength={500} onChange={ev=>setReason(ev.target.value)} />
      </label>
      <Button type="button" size="sm" disabled={busy || !reason.trim() || (action === "assign" && !staff)} onClick={() => void decide(action)}>
        {action === "undo" ? "Xác nhận hoàn tác" : "Lưu quyết định"}
      </Button>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setAction("")}>Hủy</Button>
    </div> : null}
  </div>;
}

export default function OperatorReviewDialog({ open, onClose, onChanged, focusKey = "", previewMst = "", api = operatorReviewApi }) {
  const initial = { ...emptyQuery, source:focusKey || previewMst ? "" : "pending",
    key:focusKey, mst:previewMst, previewSplit:previewMst ? "1" : "" };
  const [query,setQuery] = useState(initial);
  const [filters,setFilters] = useState(initial);
  const [selected,setSelected] = useState(focusKey);
  const [settings,setSettings] = useState(null);
  const [result,setResult] = useState(null);
  const [error,setError] = useState("");
  const [version,setVersion] = useState(0);

  useEffect(()=>{
    if (!open || focusKey || previewMst) return;
    let active = true;
    void api.settings().then(data => { if(active) setSettings(data); })
      .catch(err=>{ if(active) setError(err.message); });
    return ()=>{active=false};
  },[open,api,focusKey,previewMst]);
  useEffect(()=>{
    if (!open) return;
    let active = true;
    void api.read(query).then(data=>{ if(active) setResult(data); })
      .catch(err=>{ if(active) { setError(err.message); setResult({items:[],total:0}); }});
    return ()=>{active=false};
  },[open,api,query,version]);

  const reload = useCallback(() => { setVersion(n=>n+1); setResult(null); setError(""); }, []);
  const update = (patch) => { setQuery({ ...filters, ...patch }); setResult(null); setError(""); };
  const updateFilter = (key,value) => setFilters(prev => {
    const next = { ...prev, [key]:value };
    if (key === "mst" && !value) next.previewSplit = "";
    if (next.previewSplit !== prev.previewSplit) next.source = next.previewSplit ? "" : "pending";
    return next;
  });
  const shown = result?.items ?? [];
  const last = Math.ceil((result?.total || 0)/(result?.size || 30));
  const page = result?.page || 1;
  return <Dialog open={open} onOpenChange={value=>{if(!value)onClose?.()}}>
    <DialogContent className="ds-dialog max-h-[88vh] overflow-y-auto overscroll-contain sm:max-w-4xl">
      <DialogHeader>
        <DialogTitle>{previewMst ? "Xem trước cách tính theo công đoạn" : "Xử lý lệch ECUS"}</DialogTitle>
        <DialogDescription>{previewMst ? "MST " + previewMst + ". Đối chiếu người đang nhận điểm và người dự kiến." :
          focusKey ? "Kiểm tra căn cứ và người được tính điểm." : "Chọn “Tất cả” để xem cả lịch sử. “Gợi ý thêm” là những tờ đã đúng người nhận điểm."}</DialogDescription>
      </DialogHeader>
      {!focusKey && settings?.canManage ? <ReviewSettings api={api} initial={settings.settings} onSaved={reload} /> : null}
      {!focusKey && settings && !settings.canManage ? <p className="text-sm text-ds-text-secondary">Chế độ do quản trị viên cài đặt.</p> : null}
      {!focusKey ? <form className="flex flex-wrap items-end gap-2 text-xs text-ds-text-secondary"
        onSubmit={ev=>{ev.preventDefault();update({ page:1 });}}>
        <label className="grid gap-1">Từ ngày<input type="date" className={fieldClass} value={filters.from} onChange={ev=>updateFilter("from",ev.target.value)}/></label>
        <label className="grid gap-1">Đến ngày<input type="date" className={fieldClass} value={filters.to} onChange={ev=>updateFilter("to",ev.target.value)}/></label>
        {!previewMst ? <label className="grid gap-1">Mã số thuế<input className={fieldClass} value={filters.mst} onChange={ev=>updateFilter("mst",ev.target.value.trim())}/></label> : null}
        <label className="grid gap-1">Trạng thái<select className={fieldClass} value={filters.source} onChange={ev=>updateFilter("source",ev.target.value)}>
          <option value="">Tất cả</option>{Object.entries(sources)
            .filter(([value])=>!filters.previewSplit || !["pending","list","additional","suggestion"].includes(value))
            .map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select></label>
        <label className="grid gap-1">Công việc<select className={fieldClass} value={filters.kind} onChange={ev=>updateFilter("kind",ev.target.value)}>
          <option value="">Tất cả</option>{Object.entries(kinds).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select></label>
        {!previewMst ? <label className="flex gap-1 py-2.5"><input type="checkbox" checked={filters.previewSplit === "1"} disabled={!filters.mst}
          onChange={ev=>updateFilter("previewSplit",ev.target.checked ? "1":"")}/>Xem trước MST đang chia</label> : null}
        <Button type="submit" variant="outline" size="sm">Lọc tờ khai</Button>
      </form> : null}
      {error ? <p className="text-sm text-ds-destructive-text" role="alert">{error}</p> : null}
      {!result && !error ? <p className="text-sm text-ds-text-secondary">Đang tải…</p> : null}
      {result && !error && !focusKey ? <p role="status" className="text-xs text-ds-text-secondary">
        {sources[query.source] || "Tất cả"} · {result.total} tờ
        {result.from && result.to ? " · " + formatDisplayDate(result.from) + " – " + formatDisplayDate(result.to) : ""}
      </p> : null}
      {result && !shown.length && !error ? <p className="text-sm text-ds-text-secondary">
        {query.source === "pending" ? "Không còn tờ cần xử lý theo bộ lọc này." : "Chưa có trường hợp phù hợp."}
      </p> : null}
      {shown.length ? <div className="divide-y divide-ds-border-subtle rounded-md border border-ds-border-subtle">{shown.map(item=>
        <article key={item.key}>
          <button type="button" aria-expanded={selected === item.key}
            onClick={()=>setSelected(selected === item.key ? "" : item.key)}
            className="flex w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-3 py-2.5 text-left hover:bg-ds-surface-muted">
            <span className="min-w-0 break-words font-medium text-ds-text-primary">{item.no} · {item.company || item.mst}</span>
            <span className="text-sm text-ds-text-secondary">{formatDisplayDate(item.day)} · {reviewLabel(item)}</span>
          </button>
          {selected === item.key ? <ReviewCase key={item.token} item={item} api={api}
            onSaved={async()=>{reload();await onChanged?.()}}/> : null}
        </article>)}</div> : null}
      {last > 1 ? <div className="flex items-center gap-2 text-sm text-ds-text-secondary">
        <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={()=>update({ ...query,page:page-1 })}>Trang trước</Button>
        <span>{page}/{last}</span>
        <Button type="button" variant="outline" size="sm" disabled={page >= last} onClick={()=>update({ ...query,page:page+1 })}>Trang sau</Button>
      </div> : null}
    </DialogContent>
  </Dialog>;
}
