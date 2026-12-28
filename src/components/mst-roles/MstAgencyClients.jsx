import React, { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { isoToDisplayDate } from "@/components/ui/date-input.utils";
import { requestV4Json } from "@/lib/v4WriteRequest.js";

export default function MstAgencyClients({ mst, today, onOpenProfile }) {
  const id = useId();
  const [day, setDay] = useState(today);
  const [validDay, setValidDay] = useState(true);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const lookupDay = validDay ? day : "";
  const lookup = result?.day === lookupDay ? result : null;

  useEffect(() => {
    if (!lookupDay) return;
    let active = true;
    setResult(null);
    requestV4Json("GET", "/api/v4/mst-roles/" + encodeURIComponent(mst) + "/clients?date=" + encodeURIComponent(lookupDay))
      .then((data) => {
        if (!active) return;
        if (!Array.isArray(data?.items)) throw new Error("Không tải được danh sách khách.");
        setResult({ day: lookupDay, items: data.items, includesLegacy: data.includesLegacy });
      })
      .catch((error) => {
        if (active) setResult({ day: lookupDay, error: error?.message || "Không tải được danh sách khách." });
      });
    return () => { active = false; };
  }, [mst, lookupDay, retry]);

  return (
    <section aria-labelledby={id + "-heading"} className="mt-4 grid min-w-0 gap-2 border-t border-ds-border-subtle pt-3">
      <h4 id={id + "-heading"} className="font-semibold">Khách qua đại lý</h4>
      <div className="grid max-w-48 gap-1">
        <label htmlFor={id} className="text-xs text-ds-text-secondary">Xem khách vào ngày</label>
        <DateInput id={id} value={day} required onValueChange={setDay} onValidityChange={setValidDay} />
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
                  {({ legacy: "Liên kết HQ cũ", confirmed: "Theo vai trò", conflict: "Cần đối chiếu", reviewed: "Đã đối chiếu" })[item.source]}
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
