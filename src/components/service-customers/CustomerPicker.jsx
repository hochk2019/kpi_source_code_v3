import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { lastDayOfMonth } from "../../../packages/domain/src/teamTimeline.js";
import NewCustomerDialog from "./NewCustomerDialog.jsx";
import PayerSuggestion from "./PayerSuggestion.jsx";
import { customerButton, customerInput, customerRole, customerStartMonth, findCustomers, useCustomers } from "./customers.js";

function beneficiariesIn(items, matches) {
  const candidates = new Map();
  for (const item of items) {
    if (!item.taxCode || item.kind === "unlisted") continue;
    if (!candidates.has(item.taxCode) || item.id === "mst:" + item.taxCode) candidates.set(item.taxCode, item);
  }
  const matchedMsts = new Set(matches.map((item) => item.taxCode));
  return Array.from(candidates.values()).filter((item) => matchedMsts.has(item.taxCode));
}

const beneficiaryName = (item) => item.companyName || item.fullName || item.name;

function CustomerSearch({ select, close, suggest, serving = false, date, payer, directory }) {
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const matches = findCustomers(directory.items, query);
  const available = serving ? beneficiariesIn(directory.items, matches) : matches.filter((item) => item.kind !== "unlisted");
  const agencyMst = serving && payer?.kind === "agency" ? payer.taxCode : "";
  const linked = (item) => agencyMst && item.agencyTaxCodes?.includes(agencyMst);
  const rows = agencyMst ? [
    ...available.filter((item) => linked(item) && item.role === "via_agency"),
    ...available.filter((item) => linked(item) && item.role !== "via_agency"),
    ...available.filter((item) => !linked(item)),
  ] : available;
  const searchLabel = serving ? "Tìm doanh nghiệp được phục vụ" : "Tìm bên thuê";
  return (
    <div className="grid min-w-0 gap-2">
      <label className="grid gap-1">{searchLabel}
        <input type="search" autoComplete="off" className={customerInput} value={query}
          onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
          onChange={(event) => setQuery(event.target.value)} placeholder="Gõ tên doanh nghiệp, đại lý hoặc MST…" />
      </label>
      {!date ? (
        <p className="text-xs text-ds-warning-text" role="status">Chọn ngày làm dịch vụ trong tháng tính điểm để xem danh sách.</p>
      ) : directory.error ? (
        <div className="flex flex-wrap items-center gap-2 text-ds-destructive-text" role="alert">
          {directory.error}
          <Button type="button" size="sm" variant="outline" onClick={directory.reload}>Tải lại</Button>
        </div>
      ) : directory.loading ? (
        <p role="status">Đang tải danh mục…</p>
      ) : (
        <>
          <div className="max-h-52 min-w-0 overflow-y-auto overscroll-contain rounded-md border border-ds-border-subtle">
            {rows.slice(0, 20).map((item) => (
              <button type="button" key={item.id} onClick={() => select(item)}
                className="grid w-full gap-0.5 border-b border-ds-border-subtle px-3 py-2 text-left last:border-b-0 hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ds-accent-ring">
                <span className="break-words">{serving ? beneficiaryName(item) : item.name}</span>
                <span className="text-xs text-ds-text-secondary">{serving ? (
                  item.taxCode + (linked(item) ? item.role === "via_agency" ? " · Khách của đại lý" : " · Liên kết HQ cũ" : "")
                ) : (
                  customerRole(item) + (item.taxCode ? " · " + item.taxCode : "")
                )}</span>
              </button>
            ))}
            {!rows.length && <p className="p-3">Chưa tìm thấy đơn vị phù hợp.</p>}
          </div>
          {rows.length > 20 && <p className="text-xs text-ds-text-secondary">Đang hiện 20 trong {rows.length} đơn vị. Nhập thêm ký tự để thu hẹp kết quả.</p>}
          {!serving && matches.length > rows.length && (
            <p className="text-xs text-ds-text-secondary">Còn {matches.length - rows.length} đại lý chỉ có tên. Bổ sung tại Đối tác dịch vụ trước khi chọn.</p>
          )}
          {!directory.canManage && <p className="text-xs text-ds-text-secondary">Liên hệ quản trị viên nếu chưa có khách trong danh mục.</p>}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {!serving && <Button type="button" variant="outline" className={customerButton} onClick={suggest}>Gợi ý bên thuê theo MST</Button>}
        {directory.canManage && <Button type="button" variant="outline" className={customerButton} onClick={() => setAdding(true)}>Thêm khách dịch vụ</Button>}
        <Button type="button" variant="ghost" className={customerButton} onClick={close}>Đóng tìm kiếm</Button>
      </div>
      {adding && <NewCustomerDialog items={directory.items} onSaved={(item) => {
        if (!directory.items.includes(item)) directory.reload();
        select(item);
      }} onClose={() => setAdding(false)} />}
    </div>
  );
}

export default function CustomerPicker({ customer, beneficiary, month, today, onSelect, onSelectBeneficiary, serviceDate, validDate, onDate, onValid }) {
  const [selectionMode, setSelectionMode] = useState(null);
  const [draftDay, setDraftDay] = useState("");
  const inPeriod = month >= customerStartMonth;
  const maxDay = today?.startsWith(month) ? today : lastDayOfMonth(month);
  const day = customer ? serviceDate : draftDay;
  const lookupDay = validDate && day?.startsWith(month + "-") && day <= maxDay ? day : null;
  const changedDay = customer && lookupDay && customer.selectedDay !== lookupDay;
  const searching = selectionMode === "search" || selectionMode === "beneficiary";
  const directory = useCustomers(inPeriod && (searching || changedDay) ? lookupDay : null);
  // Giữ nguyên hồ sơ trên phiếu cũ, chỉ tra lại cùng bên thuê khi đổi ngày.
  const updated = changedDay && directory.items.find((item) =>
    customer.taxCode ? item.taxCode === customer.taxCode : item.id === customer.id);
  const payer = updated || customer;
  if (!inPeriod && !customer) return null;
  return (
    <>
    <fieldset className="grid min-w-0 gap-2 text-sm text-ds-text-primary">
      <legend className="mb-1 font-medium">Bên thuê Golden (không bắt buộc)</legend>
      {customer ? (
        <div className="grid min-w-0 gap-1">
          <strong className="break-words">{payer.name}</strong>
          {changedDay && !updated ? (
            <span role="status" className="text-xs text-ds-warning-text">
              {directory.loading ? "Đang kiểm tra vai trò…" : "Chưa xác định được vai trò vào ngày mới. Kiểm tra lại bên thuê."}
            </span>
          ) : (
            <span className="text-xs text-ds-text-secondary">{customerRole(payer)}{payer.taxCode ? " · " + payer.taxCode : ""}</span>
          )}
        </div>
      ) : <p className="text-xs text-ds-text-secondary">Bên thuê có thể khác doanh nghiệp đứng tên tờ khai.</p>}
      {inPeriod && selectionMode !== "suggestion" && (customer || selectionMode === "search") && (
        <div className="grid gap-1">
          <label htmlFor="service-date" className="font-medium">Ngày làm dịch vụ</label>
          <DateInput key={month} id="service-date" name="serviceDate" value={day}
            min={month + "-01"} max={maxDay}
            onValueChange={customer ? onDate : setDraftDay} onValidityChange={onValid} />
          {day && !day.startsWith(month + "-") && <p className="text-ds-warning-text">Chọn ngày trong tháng tính điểm.</p>}
        </div>
      )}
      {selectionMode === "search" && inPeriod ? (
        <CustomerSearch directory={directory} date={lookupDay} select={(item) => {
          onSelect({ ...item, selectedDay: day });
          if (!customer) onDate(day);
          setSelectionMode(null);
        }} close={() => setSelectionMode(null)}
          suggest={() => setSelectionMode("suggestion")} />
      ) : selectionMode === "suggestion" && inPeriod ? (
        <PayerSuggestion key={month} initialMst={beneficiary?.taxCode} initialDay={lookupDay || maxDay}
          minDay={month + "-01"} maxDay={maxDay}
          onManual={() => setSelectionMode("search")} onClose={() => setSelectionMode(null)}
          onApply={(payer, day, served) => {
            onSelect({ ...payer, selectedDay: day });
            if (served) onSelectBeneficiary(served);
            onDate(day);
            onValid?.(true);
            setSelectionMode(null);
          }}
          onApplyBeneficiary={(served, day) => {
            onSelectBeneficiary(served);
            setDraftDay(day);
            onDate(day);
            onValid?.(true);
            setSelectionMode("search");
          }} />
      ) : (
        <div className="flex flex-wrap gap-2">
          {inPeriod && (
            <Button type="button" className={customerButton} variant="outline" onClick={() => {
              setDraftDay(serviceDate || (today?.startsWith(month + "-") ? today : ""));
              setSelectionMode("search");
            }}>
              {customer ? "Đổi bên thuê" : "Chọn bên thuê"}
            </Button>
          )}
          {customer && <Button type="button" className={customerButton} variant="ghost" onClick={() => onSelect(null)}>Bỏ bên thuê</Button>}
        </div>
      )}
      {!inPeriod && <p className="text-ds-warning-text">Chọn kỳ từ tháng 12/2026 hoặc bỏ bên thuê.</p>}
    </fieldset>
    {inPeriod && (customer || beneficiary) && (
      <fieldset className="grid min-w-0 gap-2 text-sm text-ds-text-primary">
        <legend className="mb-1 font-medium">Doanh nghiệp được phục vụ (không bắt buộc)</legend>
        {beneficiary && (
          <div className="grid gap-0.5">
            <strong className="break-words">{beneficiary.name || beneficiary.taxCode}</strong>
            {beneficiary.name && <span className="text-xs text-ds-text-secondary">{beneficiary.taxCode}</span>}
          </div>
        )}
        {selectionMode === "beneficiary" ? (
          <CustomerSearch serving directory={directory} date={lookupDay} payer={payer} close={() => setSelectionMode(null)} select={(item) => {
            onSelectBeneficiary({ taxCode: item.taxCode, name: beneficiaryName(item) });
            setSelectionMode(null);
          }} />
        ) : selectionMode !== "suggestion" && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" className={customerButton} variant="outline" onClick={() => setSelectionMode("beneficiary")}>
              {beneficiary ? "Đổi doanh nghiệp được phục vụ" : "Chọn doanh nghiệp được phục vụ"}
            </Button>
            {beneficiary && (
              <Button type="button" className={customerButton} variant="ghost" onClick={() => onSelectBeneficiary(null)}>
                Bỏ doanh nghiệp được phục vụ
              </Button>
            )}
          </div>
        )}
      </fieldset>
    )}
    </>
  );
}
