import React, { useEffect, useId, useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { customerInput, findCustomers } from "@/components/service-customers/customers.js";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { isoToDisplayDate } from "@/components/ui/date-input.utils";
import { requestV4Json } from "@/lib/v4WriteRequest.js";

const sources = { legacy: "Liên kết HQ cũ", confirmed: "Theo vai trò", conflict: "Cần đối chiếu", reviewed: "Đã đối chiếu" };

function ClientGrid({ lookup, query, onOpenProfile }) {
  const rows = findCustomers(lookup.items, query);
  const withStats = lookup.includesLegacy;
  const columns = withStats
    ? "grid-cols-[1.2fr_1fr_1rem] sm:grid-cols-[2.2fr_1.6fr_1fr_1fr_1rem]"
    : "grid-cols-[1fr_auto_1rem]";
  if (!rows.length) return <p role="status" className="py-4 text-center text-ds-text-secondary">Không tìm thấy khách theo tên hoặc MST.</p>;
  return (
    <div className="max-h-[40dvh] min-w-0 overflow-y-auto overscroll-contain rounded-lg border border-ds-border-subtle bg-ds-surface-card">
      <div className={`sticky top-0 hidden items-center gap-3 bg-ds-surface-muted px-3 py-2 text-xs font-semibold text-ds-text-secondary sm:grid ${columns}`}>
        <span>Doanh nghiệp / MST</span>
        {withStats && <span>Phụ trách</span>}
        <span className={withStats ? "" : "w-24"}>Hiệu lực từ</span>
        {withStats && <span className="text-right">Tờ của khách<br />90 ngày</span>}
      </div>
      <ul className="divide-y divide-ds-border-subtle">
        {rows.map(item => {
          const canOpen = onOpenProfile && item.hasProfile !== false;
          const same = item.personImport && item.personImport === item.personExport;
          const count = item.d90?.toLocaleString("vi-VN") ?? "—";
          const from = item.effectiveFrom ? isoToDisplayDate(item.effectiveFrom) : "—";
          const content = (
            <>
              <span className="min-w-0 break-words">
                <span className={canOpen ? "font-semibold text-ds-accent-strong" : "font-semibold"}>{item.name}</span>
                <span className="block text-xs tabular-nums text-ds-text-secondary">
                  {item.taxCode}
                  {withStats && <span className="sm:hidden"> · {count} tờ / 90 ngày</span>}
                </span>
                {withStats && <>
                  {item.source && <span className={item.source === "confirmed" ? "sr-only" :
                    item.source === "conflict" ? "block text-xs text-ds-warning-text" : "block text-xs text-ds-text-secondary"}>
                    {sources[item.source]}
                  </span>}
                  {item.reviewedBy && <span className="block text-xs text-ds-text-secondary">Đối chiếu bởi {item.reviewedBy}</span>}
                  {item.effectiveFrom && <span className="block text-xs text-ds-text-secondary sm:hidden">Từ {from}</span>}
                </>}
                {item.hasProfile === false && <span className="block text-xs text-ds-warning-text">Chưa có hồ sơ · bổ sung ở Gán MST</span>}
              </span>
              {withStats && <span className="min-w-0 break-words">
                {same ? <>{item.personImport}<span className="block text-xs text-ds-text-secondary">Nhập và xuất</span></> :
                  <><span className="block">Nhập · {item.personImport || "—"}</span>
                    <span className="block">Xuất · {item.personExport || "—"}</span></>}
              </span>}
              <span className={withStats ? "hidden tabular-nums sm:block" : "w-24 tabular-nums"}>{from}</span>
              {withStats && <span className="hidden text-right tabular-nums sm:block">{count}</span>}
              {canOpen && <ChevronRight aria-hidden="true" className="size-4 text-ds-text-secondary" />}
            </>
          );
          const row = `grid w-full items-center gap-2 px-3 py-2.5 text-left sm:gap-3 ${columns}`;
          return (
            <li key={item.taxCode}>
              {canOpen ? (
                <button type="button" aria-label={item.name} onClick={() => onOpenProfile(item)}
                  className={row + " cursor-pointer hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ds-accent-ring"}>
                  {content}
                </button>
              ) : <div className={row}>{content}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function MstAgencyClients({ mst, today, onOpenProfile, profileLayout = false, onCountChange }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [day, setDay] = useState(today);
  const [validDay, setValidDay] = useState(true);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const lookupDay = validDay ? day : "";
  const lookup = result?.mst === mst && result.day === lookupDay ? result : null;
  const count = lookup?.items?.length ?? null;
  useEffect(() => { onCountChange?.(count); }, [count, onCountChange]);

  useEffect(() => {
    if (!lookupDay) return;
    let active = true;
    setResult(null);
    requestV4Json("GET", "/api/v4/mst-roles/" + encodeURIComponent(mst) + "/clients?date=" + encodeURIComponent(lookupDay))
      .then((data) => {
        if (!active) return;
        if (!Array.isArray(data?.items)) throw new Error("Không tải được danh sách khách.");
        setResult({ mst, day: lookupDay, items: data.items, includesLegacy: data.includesLegacy });
      })
      .catch((error) => {
        if (active) setResult({ mst, day: lookupDay, error: error?.message || "Không tải được danh sách khách." });
      });
    return () => { active = false; };
  }, [mst, lookupDay, retry]);

  return (
    <section aria-label="Khách qua đại lý" className={profileLayout ? "grid min-w-0 gap-3" : "mt-4 grid min-w-0 gap-2 border-t border-ds-border-subtle pt-3"}>
      {!profileLayout && <h4 className="font-semibold">Khách qua đại lý</h4>}
      <div className={profileLayout ? "flex flex-wrap items-center justify-between gap-2" : "grid max-w-48 gap-1"}>
        {profileLayout && <div className="relative flex min-w-36 flex-1 items-center sm:max-w-76">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 size-4 text-ds-text-secondary" />
          <input type="search" aria-label="Tìm khách theo tên hoặc MST" placeholder="Tên hoặc MST"
            value={query} onChange={e => setQuery(e.target.value)} className={customerInput + " w-full pl-9"} />
        </div>}
        <div className={profileLayout ? "flex items-center gap-2" : "grid gap-1"}>
          <label htmlFor={id} className={profileLayout ? "max-sm:sr-only text-sm text-ds-text-secondary" : "text-xs text-ds-text-secondary"}>Xem khách vào ngày</label>
          <div className={profileLayout ? "w-36" : undefined}>
            <DateInput id={id} value={day} required onValueChange={setDay} onValidityChange={setValidDay} />
          </div>
        </div>
      </div>
      {lookupDay && lookupDay !== today && <p className="text-xs text-ds-text-secondary">
        Chỉ xem quan hệ có ngày hiệu lực. Liên kết HQ cũ chỉ hiển thị khi xem hôm nay.
      </p>}
      {!lookupDay ? (
        <p className="text-xs text-ds-text-secondary">Nhập ngày để xem danh sách khách.</p>
      ) : !lookup ? (
        <p role="status" className="text-xs text-ds-text-secondary">Đang tải danh sách khách…</p>
      ) : lookup.error ? (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-xs text-ds-destructive-text">{lookup.error}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => setRetry((count) => count + 1)}>Tải lại danh sách khách</Button>
        </div>
      ) : profileLayout && lookup.items.length ? (
        <ClientGrid lookup={lookup} query={query} onOpenProfile={onOpenProfile} />
      ) : lookup.items.length ? (
        <ul className="divide-y divide-ds-border-subtle">
          {lookup.items.map((item) => (
            <li key={item.taxCode} className="flex flex-wrap items-baseline justify-between gap-x-2 py-1">
              {onOpenProfile && item.hasProfile !== false ? (
                <Button type="button" variant="link" className="h-auto max-w-full whitespace-normal px-0 py-1 text-left"
                  onClick={() => onOpenProfile(item)}>{item.name}</Button>
              ) : <span className="break-words">{item.name}</span>}
              <span className="text-xs text-ds-text-secondary">
                {item.taxCode}{item.effectiveFrom && " · từ " + isoToDisplayDate(item.effectiveFrom)}
                {lookup.includesLegacy && <span className="block">
                  {sources[item.source]}
                  {" · " + item.d90 + " tờ của khách trong 90 ngày"}
                  {item.hasProfile === false && <span className="block text-ds-warning-text">Chưa có hồ sơ · bổ sung ở Gán MST</span>}
                  {(item.personImport || item.personExport) && <span className="block">Nhập · {item.personImport || "—"} / Xuất · {item.personExport || "—"}</span>}
                  {item.reviewedBy && <span className="block">Đối chiếu bởi {item.reviewedBy}</span>}
                </span>}
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="text-xs text-ds-text-secondary">Chưa có khách qua đại lý vào ngày đã chọn.</p>}
    </section>
  );
}
