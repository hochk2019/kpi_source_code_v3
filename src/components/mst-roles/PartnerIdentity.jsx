import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { isoToDisplayDate } from "@/components/ui/date-input.utils";
import { requestV4Json } from "@/lib/v4WriteRequest.js";
import { customerInput } from "@/components/service-customers/customers.js";

export function NameHistory({ history }) {
  return history?.length ? (
    <details>
      <summary className="cursor-pointer">Lịch sử tên ({history.length})</summary>
      {history.map(row => <p className="break-words py-1 text-xs" key={row.revision}>
        {row.fullName}{row.shortName ? " · " + row.shortName : ""} · {row.changedBy}
        {row.revision !== "0" && " · " + new Date(row.changedAt).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
      </p>)}
    </details>
  ) : null;
}

export function PartnerIdentity({ data, editing, setEditing, onSaved, onReload, formOnly = false }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState("");
  const [full, setFull] = useState(data.fullName);
  const [short, setShort] = useState(data.shortName || "");
  const history = data.nameHistory || [];
  async function submit(event) {
    event.preventDefault();
    if (!full.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await requestV4Json("PUT", "/api/v4/mst-roles/" + data.taxCode + "/names", {
        fullName: full.trim(), shortName: short.trim(), expectedRevision: data.nameRevision ?? null,
      });
      onSaved(result);
      setEditing(false);
      setNotice("Đã lưu tên.");
    } catch (err) { setError(err); }
    finally { setBusy(false); }
  }
  return (
    <div className="mb-3 grid gap-2 border-b border-ds-border-subtle pb-3">
      {editing ? (
        <form aria-label="Sửa tên hồ sơ" className="grid gap-2" onSubmit={submit}>
          <label className="grid gap-1">Tên doanh nghiệp
            <input className={customerInput} maxLength={250} required disabled={busy} value={full}
              onChange={e => setFull(e.target.value)} />
          </label>
          <label className="grid gap-1">Tên viết tắt (tùy chọn)
            <input className={customerInput} maxLength={80} disabled={busy} value={short}
              onChange={e => setShort(e.target.value)} />
          </label>
          <p className="text-xs text-ds-text-secondary">Đổi tên hiển thị cho MST này. Tờ khai, phiếu đã lưu và tên dùng trong quy tắc KPI được giữ nguyên.</p>
          {error && <p role="alert" className="text-ds-destructive-text">{error.message || "Không lưu được tên."}</p>}
          <div className="flex justify-end gap-2">
            {error?.status === 409 && <Button type="button" variant="outline" onClick={onReload}>Tải lại hồ sơ</Button>}
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setEditing(false)}>Hủy</Button>
            <Button type="submit" size="sm" disabled={busy || !full.trim() || error?.status === 409}>Lưu tên</Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1 break-words">
            <span className="text-ds-text-secondary">Tên viết tắt</span> <strong>{data.shortName || "—"}</strong>
            {data.hqLabel && <p className="text-xs text-ds-text-secondary">Tên HQ dùng cho KPI · {data.hqLabel}</p>}
          </div>
          {data.canManage && <Button type="button" variant="outline" size="sm" onClick={() => {
            setFull(data.fullName); setShort(data.shortName || ""); setNotice(""); setError(null); setEditing(true);
          }}>Sửa tên</Button>}
        </div>
      )}
      {notice && <p role="status" className="text-xs text-ds-success-text">{notice}</p>}
      {!formOnly && <NameHistory history={history} />}
    </div>
  );
}

export function PartnerInsights({ mst, profileLayout = false }) {
  const [opened, setOpened] = useState(false);
  if (profileLayout) return <InsightsBody mst={mst} />;
  return (
    <details className="my-3 rounded-md bg-ds-surface-muted p-3" onToggle={event => { if (event.currentTarget.open) setOpened(true); }}>
      <summary className="cursor-pointer font-medium">Tờ khai và dịch vụ</summary>
      {opened && <InsightsBody mst={mst} />}
    </details>
  );
}

function InsightsBody({ mst }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    requestV4Json("GET", "/api/v4/mst-roles/" + mst + "/insights")
      .then(result => { if (active) setData(result); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [mst, retry]);
  return (
    <>
      {!data && !failed && <p role="status">Đang tải…</p>}
      {failed && <p role="alert">Không tải được thống kê. <Button variant="link" onClick={() => { setFailed(false); setRetry(n => n + 1); }}>Thử lại</Button></p>}
      {data && <div className="mt-3 grid gap-2">
        <div className="grid grid-cols-3 gap-2 rounded-md bg-ds-surface-muted p-3">
          {[["Tháng này", data.m0], ["Tháng trước", data.m1], ["90 ngày", data.d90]].map(([label, n]) =>
            <div key={label}><p className="text-xs text-ds-text-secondary">{label}</p><strong>{n} tờ</strong></div>)}
        </div>
        <p className="text-xs text-ds-text-secondary">{data.agency ? "Theo bên thuê đã xác định hoặc tên HQ khớp trên tờ." : "Theo MST trên tờ khai."}</p>
        <p>Tờ gần nhất · {data.lastDate ? isoToDisplayDate(data.lastDate) : "Chưa có"}</p>
        {!!data.machines?.length && <p>Máy truyền trong 90 ngày · {data.machines.map(m => m.pc + " (" + m.declarations + ")").join(", ")}</p>}
        {data.slips && <p>Phiếu thuê dịch vụ đã duyệt trong 90 ngày · {data.slips.count} phiếu · {data.slips.points.toLocaleString("vi-VN")} điểm</p>}
        {data.exclusions && <p>Giấy phép loại trừ theo đại lý · {data.exclusions.join(", ") || "Không có"}</p>}
      </div>}
    </>
  );
}
