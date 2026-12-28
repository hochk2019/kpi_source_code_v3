import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { requestV4Json } from "@/lib/v4WriteRequest.js";

export default function PartnerReview({ links, onOpen, onReload, initiallyOpen }) {
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!links?.conflicts?.length && !initiallyOpen) return null;
  async function confirm(row) {
    if (busy) return;
    setBusy(true);
    try {
      await requestV4Json("POST", "/api/v4/mst-roles/" + row.taxCode + "/review-links", { signature: row.signature });
      onReload();
    } catch (err) { setError(err.message || "Chưa lưu được xác nhận."); }
    finally { setBusy(false); setSelected(null); }
  }
  return (
    <details open={initiallyOpen} className="rounded-md border border-ds-border-subtle bg-ds-surface-card p-3">
      <summary className="cursor-pointer font-semibold text-ds-warning-text">Cần đối chiếu ({links.conflicts.length})</summary>
      <p className="my-2 text-xs text-ds-text-secondary">
        {links.conflicts.length ? "Danh sách khách ưu tiên vai trò hiện tại. Mở hồ sơ để sửa nếu sai. Xác nhận sẽ giữ liên kết HQ cũ trên chứng từ." : "Không còn quan hệ cần đối chiếu."}
      </p>
      {error && <p role="alert">{error} <Button variant="link" onClick={onReload}>Tải lại</Button></p>}
      {links.conflicts.map(row => <div key={row.taxCode} className="flex flex-wrap items-center gap-2 border-t border-ds-border-subtle py-2">
        <div className="min-w-48 flex-1 break-words">
          <strong>{row.name} · {row.taxCode}</strong>
          <p>HQ cũ · {row.legacyNames.map((name, i) => name + " (" + (row.legacyCodes[i] || "chưa có MST") + ")").join(", ")}</p>
          <p>Hiện tại · {row.currentNames.map((name, i) => row.codes?.[i] ? name + " (" + row.codes[i] + ")" : name).join(", ")}</p>
        </div>
        {row.hasProfile === false ? <span>Chưa có hồ sơ · bổ sung ở Gán MST</span> :
          <Button type="button" size="sm" variant="outline" onClick={() => onOpen(row)}>Mở hồ sơ</Button>}
        {links.canManage && (selected === row.signature ? <>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setSelected(null)}>Hủy</Button>
          <Button size="sm" disabled={busy} onClick={() => confirm(row)}>Xác nhận giữ vai trò</Button>
        </> : <Button size="sm" disabled={busy} onClick={() => { setError(""); setSelected(row.signature); }}>Giữ vai trò hiện tại</Button>)}
      </div>)}
    </details>
  );
}
