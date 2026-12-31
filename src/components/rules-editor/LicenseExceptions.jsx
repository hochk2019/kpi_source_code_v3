import React, { useEffect, useState } from "react";
import { Calculator, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { DateInput } from "@/components/ui/date-input.tsx";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog.tsx";
import { isYmd, vietnamYmd } from "../../../packages/domain/src/ruleTimeline.js";
import { validateLicenseExceptions } from "../../../packages/domain/src/licensePolicy.js";
import CodeMultiSelect from "./controls/CodeMultiSelect.jsx";
import CompanyTaxCodeInput from "./controls/CompanyTaxCodeInput.jsx";
import InfoHint from "./controls/InfoHint.jsx";
import { exceptionLabels, scopes } from "./model/licenseException.js";

const field = "grid min-w-0 gap-1 text-sm font-medium";
const select = "h-10 rounded-md border border-ds-border-subtle bg-ds-surface-card px-2 font-normal text-ds-text-primary pointer-coarse:min-h-11";
const pageSize = 10;
const cleanId = value => value.trim().replace("-", "");

function newException() {
  const query = new URLSearchParams(window.location.search);
  const taxCode = query.get("licenseMst") || "";
  const declarationNo = query.get("licenseDecl") || "";
  const day = query.get("licenseDay");
  return {
    taxCode: /^\d{10}(?:-?\d{3})?$/.test(taxCode) ? taxCode : "",
    scope: declarationNo ? "declaration" : "direct",
    declarationNo: /^\d{11,12}$/.test(declarationNo) ? declarationNo : "",
    from: isYmd(day) ? day : vietnamYmd(new Date()),
    ...(isYmd(day) && declarationNo ? {to:day} : {}),
    action: "exclude", codes: [], reason: "",
  };
}

function ExceptionDialog({
  target, license, agencyOptions, licenseOptions, companyOptions, catalogStatus, onRefreshCatalog, onClose, onApply,
}) {
  const [draft, setDraft] = useState(target.row || newException);
  const [errors, setErrors] = useState([]);
  useEffect(() => {
    if (!target.remove) onRefreshCatalog?.();
  }, [target.remove, onRefreshCatalog]);
  const update = patch => {
    setDraft(current => ({ ...current, ...patch }));
    setErrors([]);
  };
  const change = key => event => update({ [key]: event.target.value });
  const agencies = new Map();
  for (const item of license.exclude?.agencies || []) if (item.taxCode) agencies.set(cleanId(item.taxCode), item.agency);
  for (const item of agencyOptions) if (item.taxCode) agencies.set(cleanId(item.taxCode), item.value);
  const agencyId = cleanId(draft.agencyTaxCode || "");
  const agencyName = agencies.get(agencyId) || draft.agencyName || "";
  const selected = license.exclude?.agencies?.find(a => a.taxCode ? cleanId(a.taxCode) === agencyId : a.agency === agencyName);
  const scope = draft.scope;
  const submit = () => {
    const row = {
      taxCode: cleanId(draft.taxCode), scope, from: draft.from, action: draft.action,
      codes: draft.codes, reason: draft.reason.trim(),
      ...(["direct","agency"].includes(scope) && draft.legacyAgency?.trim() ? { legacyAgency:draft.legacyAgency.trim() } : {}),
      ...(draft.to ? { to: draft.to } : {}),
      ...(scope === "agency" ? { agencyTaxCode: agencyId, ...(agencyName ? { agencyName } : {}) } : {}),
      ...(scope === "declaration" ? { declarationNo: draft.declarationNo?.trim() || "" } : {}),
    };
    const exceptions = [...(license.exceptions || [])];
    if (target.remove) exceptions.splice(target.index, 1);
    else if (target.row) exceptions[target.index] = row;
    else exceptions.push(row);
    const next = { ...license, exceptions };
    const issues = validateLicenseExceptions(next);
    if (!target.remove && issues.length) return setErrors(issues);
    onApply(next);
    onClose();
  };

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
        onEscapeKeyDown={event => {
          if (event.target?.matches?.('[data-company-search][aria-expanded="true"]')) event.preventDefault();
        }}>
        <DialogHeader>
          <DialogTitle>{target.remove ? "Gỡ ngoại lệ" : target.row ? "Sửa ngoại lệ" : "Thêm ngoại lệ"} giấy phép</DialogTitle>
          <DialogDescription>
            {target.remove ? "Gỡ khỏi bản nháp sẽ trả các mã này về quy tắc còn hiệu lực." :
              "Chọn đúng bên thuê và các mã giấy phép cần xử lý riêng. Chỉ thay đổi KPI sau khi lưu bộ quy tắc."}
          </DialogDescription>
        </DialogHeader>
        {target.remove ? (
          <p>MST {draft.taxCode} · {exceptionLabels(draft).scope} · {draft.codes.join(", ")} · {exceptionLabels(draft).period}</p>
        ) : (
          <div className="grid items-start gap-3 sm:grid-cols-2">
            <CompanyTaxCodeInput value={draft.taxCode} onChange={taxCode => update({ taxCode })}
              options={companyOptions} catalogStatus={catalogStatus} />
            <label className={field}>Phạm vi
              <select value={scope} onChange={change("scope")} className={select}>
                {Object.entries(scopes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {scope === "agency" && <>
              <label className={field} htmlFor="exception-agency-id">MST đại lý
                <Input id="exception-agency-id" value={draft.agencyTaxCode || ""} list="exception-agencies"
                  placeholder="Tìm tên hoặc nhập MST"
                  onChange={e => update({ agencyTaxCode: e.target.value, agencyName: "" })} />
              </label>
              <datalist id="exception-agencies">
                {[...agencies].map(([id,name]) => <option key={id} value={id}>{name}</option>)}
              </datalist>
              <label className={field}>Tên đại lý trên tờ khai
                <Input value={agencyName} readOnly={agencies.has(agencyId)} onChange={change("agencyName")} placeholder="Nếu có tên cũ" />
              </label>
            </>}
            {scope === "declaration" && <label className={field + " sm:col-span-2"}>Số tờ khai
              <Input value={draft.declarationNo || ""} onChange={change("declarationNo")} inputMode="numeric"
                placeholder="Nhập chính xác 11 hoặc 12 chữ số, gồm số sửa đổi nếu có" />
            </label>}
            {["direct","agency"].includes(scope) && <label className={field + " sm:col-span-2"}>Nhãn đại lý cũ (nếu có)
              <Input value={draft.legacyAgency || ""} maxLength={120} onChange={change("legacyAgency")} placeholder="Tên dùng trước đây để tính giấy phép" />
              <span className="font-normal text-ds-text-secondary">Chỉ đối chiếu nhãn trùng khớp của MST này khi chưa có MST bên thuê. Giữ nguyên tên trên tờ cũ.</span>
            </label>}
            {scope === "declaration" && <p className="text-sm text-ds-text-secondary sm:col-span-2">Khi lưu, chọn ngày áp dụng bộ quy tắc không muộn hơn ngày khai của tờ này.</p>}
            <div className={field}>
              <label htmlFor="exception-from">Từ ngày</label>
              <DateInput id="exception-from" value={draft.from} onChange={change("from")} />
            </div>
            <div className={field}>
              <label htmlFor="exception-to">Đến hết ngày (nếu có)</label>
              <DateInput id="exception-to" value={draft.to || ""} onChange={change("to")} />
            </div>
            <label className={field}>Cách tính
              <select className={select} value={draft.action} onChange={change("action")}>
                <option value="exclude">Loại trừ · Khách tự xin</option>
                <option value="include">Tính điểm · Golden xin</option>
              </select>
            </label>
            <div className={field}>
              <span>Mã giấy phép</span>
              <CodeMultiSelect value={draft.codes} onChange={codes => update({ codes })} options={licenseOptions}
                triggerLabel="Mã giấy phép áp dụng" placeholder="Chọn mã giấy phép" searchPlaceholder="Tìm hoặc thêm mã" listHeading="Mã đã ghi nhận" />
            </div>
            {scope === "agency" && selected?.codes?.length > 0 &&
              <div className="flex flex-wrap items-center justify-between rounded-md bg-ds-surface-muted px-3 text-sm sm:col-span-2">
                <span>{selected.agency} đang loại {selected.codes.join(", ")}</span>
                <Button type="button" variant="link" onClick={() => update({ codes: [...selected.codes] })}>Dùng các mã này</Button>
              </div>}
            <label className={field + " sm:col-span-2"}>Lý do
              <Input value={draft.reason} onChange={change("reason")} maxLength={500} placeholder="Ghi rõ ai xin giấy phép và căn cứ áp dụng" />
            </label>
            {draft.action === "include" && !!license.exclude?.codes?.length &&
              <p className="text-sm text-ds-text-secondary sm:col-span-2">Các mã loại trừ chung luôn được bỏ qua ({license.exclude.codes.join(", ")}).</p>}
          </div>
        )}
        {errors.length > 0 && <div role="alert" className="text-sm text-ds-warning-text">{errors.map(error => <p key={error}>{error}</p>)}</div>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Hủy</Button>
          <Button type="button" onClick={submit}>{target.remove ? "Gỡ khỏi bản nháp" : "Áp dụng vào bản nháp"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function LicenseExceptions({
  license, onChange, onTry, licenseOptions = [], agencyOptions = [], companyOptions = [], catalogStatus, onRefreshCatalog,
}) {
  const [target, setTarget] = useState(() => onChange && newException().taxCode ? { linked:true } : null);
  const close = () => {
    if (target?.linked) {
      const url = new URL(window.location.href);
      for (const key of ["licenseMst","licenseDay","licenseDecl"]) url.searchParams.delete(key);
      window.history.replaceState(window.history.state, "", url);
    }
    setTarget(null);
  };
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(0);
  const rows = license.exceptions || [];
  const filtered = rows.map((row,index) => ({ row,index,...exceptionLabels(row) }))
    .filter(item => [item.row.taxCode, item.scope, item.action, item.row.reason, item.codes].join(" ")
      .toLowerCase().includes(filter.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page,pages-1);
  return (
    <section aria-label="Ngoại lệ giấy phép" className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto flex items-center gap-2">
          <h3 className="font-semibold">Ngoại lệ giấy phép{rows.length > 0 && <span className="ml-2 font-normal text-ds-text-secondary">{rows.length}</span>}</h3>
          <InfoHint label="Thứ tự xét giấy phép"
            text="Xét mã loại trừ chung trước. Sau đó xét ngoại lệ theo từng tờ, theo bên thuê, theo MST rồi đến loại trừ theo đại lý." />
        </div>
        {(rows.length > pageSize || filter) && <Input aria-label="Lọc ngoại lệ" className="w-60 max-w-full" value={filter} placeholder="MST, đại lý, mã giấy phép…"
          onChange={e => { setFilter(e.target.value); setPage(0); }} />}
        {onChange && <Button type="button" size="sm" variant="outline" className="pointer-coarse:min-h-11" onClick={() => setTarget({})}>
          <Plus aria-hidden="true" className="size-4" /> Thêm ngoại lệ
        </Button>}
      </div>
      {rows.length === 0 && <p className="text-ds-text-secondary">Chưa có ngoại lệ.</p>}
      {rows.length > 0 && <div className="overflow-x-auto">
        <table role="table" className="w-full text-left max-sm:block [&_td]:px-2 [&_td]:py-2 [&_th]:p-2" aria-label="Danh sách ngoại lệ giấy phép">
          <thead className="bg-ds-surface-muted text-xs text-ds-text-secondary max-sm:sr-only">
            <tr><th scope="col">MST · Phạm vi</th><th scope="col">Hiệu lực</th><th scope="col">Mã giấy phép</th>
              <th scope="col">Cách tính · Lý do</th>{(onTry || onChange) && <th scope="col" className="text-right">Thao tác</th>}</tr>
          </thead>
          <tbody role="rowgroup" className="divide-y divide-ds-border-subtle max-sm:block">
            {filtered.slice(current*pageSize,(current+1)*pageSize).map(({ row,index,scope,period,codes,action }) =>
              <tr key={index} role="row" className="max-sm:grid max-sm:grid-cols-2 max-sm:rounded-md max-sm:bg-ds-surface-muted">
                <td role="cell" className="min-w-0 break-words"><strong className="font-semibold tabular-nums">{row.taxCode}</strong><div className="text-ds-text-secondary">{scope}</div></td>
                <td role="cell" className="min-w-0 break-words tabular-nums">
                  <span aria-hidden="true" className="block text-xs text-ds-text-secondary sm:hidden">Hiệu lực</span>{period}
                </td>
                <td role="cell" className="min-w-0 break-words">
                  <span aria-hidden="true" className="block text-xs text-ds-text-secondary sm:hidden">Mã giấy phép</span>{codes}
                </td>
                <td role="cell" className="min-w-0 max-w-xs break-words"><strong className={row.action === "include" ? "text-ds-success-text" : "text-ds-warning-text"}>{action}</strong>
                  <div className="text-ds-text-secondary">{row.reason}</div></td>
                {(onTry || onChange) && <td role="cell" className="max-sm:col-span-2"><div className="flex justify-end">
                  {onTry && <Button type="button" size="sm" variant="ghost" className="pointer-coarse:min-h-11" aria-label={"Thử tính " + row.taxCode} onClick={() => onTry(row)}>
                    <Calculator className="size-4" aria-hidden="true" /> Thử
                  </Button>}
                  {onChange && <>
                    <Button type="button" size="icon" variant="ghost" className="pointer-coarse:min-h-11 pointer-coarse:min-w-11" aria-label={"Sửa ngoại lệ " + row.taxCode} title="Sửa" onClick={() => setTarget({ row,index })}><Pencil className="size-4" /></Button>
                    <Button type="button" size="icon" variant="ghost" className="pointer-coarse:min-h-11 pointer-coarse:min-w-11" aria-label={"Gỡ ngoại lệ " + row.taxCode} title="Gỡ" onClick={() => setTarget({ row,index,remove:true })}><Trash2 className="size-4" /></Button>
                  </>}
                </div></td>}
              </tr>)}
          </tbody>
        </table>
        {!filtered.length && <p className="py-3 text-center text-ds-text-secondary">Không có ngoại lệ phù hợp.</p>}
      </div>}
      {pages > 1 && <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="outline" size="sm" disabled={!current} onClick={() => setPage(current - 1)}>Trước</Button>
        <span>{current + 1} / {pages}</span>
        <Button type="button" variant="outline" size="sm" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>Sau</Button>
      </div>}
      {target && onChange && <ExceptionDialog target={target} license={license} onClose={close}
        onApply={next => { onChange(next); setFilter(""); setPage(Math.floor((target.index ?? rows.length)/pageSize)); }}
        agencyOptions={agencyOptions} licenseOptions={licenseOptions} companyOptions={companyOptions}
        catalogStatus={catalogStatus} onRefreshCatalog={onRefreshCatalog} />}
    </section>
  );
}
