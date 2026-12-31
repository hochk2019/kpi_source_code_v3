import React, { useEffect, useId, useState } from "react";
import { Building2, Copy, FileText, History, Pencil, SlidersHorizontal, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/shared/toast";
import { DateInput } from "@/components/ui/date-input";
import { isoToDisplayDate } from "@/components/ui/date-input.utils";
import { requestV4Json } from "@/lib/v4WriteRequest.js";
import { rulesForRow } from "@/lib/rules.js";
import { useKpiRuleContext } from "@/components/declarations/useKpiRuleContext.js";
import MstAgencyClients from "./MstAgencyClients.jsx";
import { NameHistory, PartnerIdentity, PartnerInsights } from "./PartnerIdentity.jsx";

const roleLabels = {
  direct: "Khách trực tiếp",
  via_agency: "Khách qua đại lý",
  agency: "Đại lý thuê Golden",
};
const selectStyle = "min-h-10 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-2.5 text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring";
const fieldStyle = "grid gap-1.5 font-medium";

function validateRoleData(result, mst) {
  if (result?.taxCode !== mst || !isoToDisplayDate(result.today) ||
      !Array.isArray(result.history) || !Array.isArray(result.agencies)) {
    throw new Error("Không tải được vai trò MST. Hãy tải lại hồ sơ.");
  }
  return result;
}

function roleScope(entry) {
  if (entry.opensDeclarations) return entry.handlesServices ? "Mở tờ khai và dịch vụ" : "Mở tờ khai";
  return entry.handlesServices ? "Chỉ dịch vụ" : "—";
}

function RoleHistory({ entries, today, initiallyOpen = true }) {
  if (!entries.length) return null;
  const latestByDate = new Map();
  for (const entry of entries) {
    if (!latestByDate.has(entry.effectiveFrom)) latestByDate.set(entry.effectiveFrom, entry.revision);
  }
  return (
    <details className="mt-3 min-w-0" open={initiallyOpen}>
      <summary className="cursor-pointer rounded-md py-2 font-medium focus-visible:outline-2 focus-visible:outline-ds-accent-ring">Lịch sử vai trò</summary>
      <div className="mt-2 w-full min-w-0 overflow-x-auto rounded-md border border-ds-border-subtle" tabIndex={0}>
        <table aria-label="Lịch sử vai trò" className="w-full min-w-[420px] text-left text-xs">
          <thead className="bg-ds-surface-muted text-ds-text-secondary">
            <tr>
              <th scope="col" className="p-2">Áp dụng từ</th>
              <th scope="col" className="p-2">Vai trò</th>
              <th scope="col" className="p-2">Phạm vi công việc</th>
              <th scope="col" className="p-2">Người lưu</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.revision} className="border-t border-ds-border-subtle">
                <td className="p-2">
                  <span className="whitespace-nowrap">{isoToDisplayDate(entry.effectiveFrom)}</span>
                  {latestByDate.get(entry.effectiveFrom) !== entry.revision ? (
                    <span className="block text-ds-text-secondary">Đã thay thế</span>
                  ) : entry.effectiveFrom > today ? <span className="block text-ds-warning-text">Chờ hiệu lực</span> : null}
                </td>
                <td className="p-2">
                  {roleLabels[entry.role]}
                  {entry.agencyName || entry.agencyTaxCode ? (
                    <span className="block text-ds-text-secondary">{[entry.agencyName || entry.agencyTaxCode,
                      ...(entry.additionalAgencies ?? []).map(a => a.name), entry.allowDirect && "Trực tiếp"].filter(Boolean).join(", ")}</span>
                  ) : null}
                </td>
                <td className="p-2">{roleScope(entry)}</td>
                <td className="break-all p-2">{entry.changedBy}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function RoleDetails({ entry, company, hqAgencies, showHqAgencies, onOpenProfile, isAgency, defaults, profileLayout }) {
  const payer = entry?.role === "via_agency" ? entry.agencyName || entry.agencyTaxCode
    : entry?.role === "agency" ? "Theo từng hồ sơ dịch vụ" : company;
  const payerField = entry?.agencyTaxCode && onOpenProfile ? (
    <Button type="button" variant="link" className="h-auto max-w-full whitespace-normal px-0 py-0 text-left"
      onClick={() => onOpenProfile({ taxCode: entry.agencyTaxCode, name: payer })}>{payer}</Button>
  ) : payer;
  const fields = entry ? [
    profileLayout ? ["Phạm vi công việc", roleScope(entry)] : ["Vai trò đang áp dụng", roleLabels[entry.role]],
    [entry.allowDirect || entry.additionalAgencies?.length ? "Đại lý mặc định" : "Bên thuê Golden", payerField],
    ...(entry.additionalAgencies?.length ? [["Đại lý khác", entry.additionalAgencies.map(a => a.name).join(", ")]] : []),
    ...(entry.allowDirect ? [["Làm trực tiếp", "Có"]] : []),
    ...(profileLayout ? [] : [["Phạm vi công việc", roleScope(entry)]]),
    ["Hiệu lực từ", isoToDisplayDate(entry.effectiveFrom)],
  ] : [];
  if (showHqAgencies && (!entry || hqAgencies?.length)) fields.push([entry ? "Đại lý gán theo cách cũ" : "Đại lý HQ dùng cho KPI", hqAgencies?.join(", ") || "Chưa gán đại lý HQ"]);
  return (
    <>
      {!entry && <p className="mt-2 text-ds-text-secondary">
        {isAgency ? "Đại lý theo danh mục HQ. Chưa lưu vai trò theo ngày."
          : defaults?.handlesServices && !defaults.opensDeclarations ? "Khách dịch vụ lẻ theo danh mục cũ. Chưa lưu vai trò theo ngày."
          : "Chưa phân loại vai trò. Hồ sơ vẫn sử dụng phân công và đại lý HQ hiện có."}
      </p>}
      {fields.length > 0 && (
        <dl className={profileLayout ? "mt-3 grid gap-3 rounded-lg border border-ds-border-subtle bg-ds-surface-muted px-4 py-3 sm:grid-cols-[1fr_1.4fr_1fr]" : "mt-2 grid gap-1.5"}>
          {fields.map(([label, value]) => (
            <div key={label} className={profileLayout ? "grid min-w-0 grid-cols-[2fr_3fr] gap-1 sm:block sm:even:border-x sm:even:border-ds-border-strong sm:even:px-4" : "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2"}>
              <dt className="text-ds-text-secondary">{label}</dt>
              <dd className="min-w-0 break-words font-medium">{value || "—"}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

async function copyTaxCode(button, mst) {
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(mst);
    else {
      // HTTP trên mạng LAN có thể không có Clipboard API.
      const selection = window.getSelection();
      selection.selectAllChildren(button.querySelector("span"));
      if (!document.execCommand("copy")) throw new Error();
      selection.removeAllRanges();
    }
    toast.success("Đã sao chép MST.", { prefix: false });
  } catch {
    toast.error("Chưa sao chép được. Hãy chọn MST và sao chép thủ công.", { prefix: false });
  }
}

function ProfileHeading({ data, company, editing, editName, editRole }) {
  const name = data.fullName || data.name || company;
  const serviceOnly = data.current?.role === "direct" && !data.current.opensDeclarations && data.current.handlesServices;
  const label = serviceOnly ? "Khách dịch vụ lẻ" : roleLabels[data.current?.role] || (data.isAgency ? "Đại lý theo danh mục HQ"
    : data.defaults?.handlesServices && !data.defaults.opensDeclarations ? "Khách dịch vụ lẻ" : "Chưa phân loại");
  return (
    <div className="mb-4 flex flex-wrap items-start gap-3">
      <div className="hidden size-12 items-center justify-center rounded-xl bg-ds-surface-muted text-ds-accent-strong sm:flex">
        <Building2 aria-hidden="true" size={25} />
      </div>
      <div className="min-w-0 flex-1 basis-64 break-words" aria-live="polite">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 text-xl font-semibold">{data.shortName || name}</h3>
          <span className="rounded-md bg-ds-surface-muted px-2 py-1 text-xs font-semibold text-ds-accent-strong">{label}</span>
        </div>
        {data.shortName && <p className="mt-1 text-ds-text-secondary">{name}</p>}
        <div className="flex flex-wrap items-center gap-x-2 text-ds-text-secondary">
          MST
          <button type="button" aria-label={"Sao chép MST " + data.taxCode} title="Sao chép MST"
            className="inline-flex cursor-pointer items-center gap-1 py-1 font-medium text-ds-accent-strong hover:underline"
            onClick={event => copyTaxCode(event.currentTarget, data.taxCode)}>
            <span className="select-text">{data.taxCode}</span><Copy size={14} />
          </button>
          {data.hqLabel && data.hqLabel !== data.shortName && <span>Tên HQ dùng cho KPI · {data.hqLabel}</span>}
        </div>
      </div>
      {data.canManage && !editing && <div className="flex flex-wrap gap-2">
        {data.fullName && <Button type="button" size="sm" variant="outline" onClick={editName}><Pencil />Sửa tên</Button>}
        <Button type="button" size="sm" onClick={editRole}><SlidersHorizontal />Sửa vai trò</Button>
      </div>}
    </div>
  );
}

function ProfileTabs({ data, onOpenProfile }) {
  const [count, setCount] = useState(null);
  const agency = data.isAgency || data.current?.role === "agency";
  const trigger = "flex cursor-pointer items-center justify-center gap-1.5 border-b-2 border-transparent py-3 text-xs font-semibold text-ds-text-secondary hover:text-ds-accent-strong focus-visible:outline-2 focus-visible:outline-ds-accent-ring data-[state=active]:border-ds-accent-strong data-[state=active]:text-ds-accent-strong sm:text-sm";
  const icon = "hidden size-4 sm:block";
  return (
    <Tabs defaultValue={agency ? "clients" : "activity"} className="mt-3 min-w-0 gap-4" activationMode="manual">
      <TabsList unstyled aria-label="Thông tin đối tác" className="flex gap-3 border-b border-ds-border-subtle sm:gap-7">
        {agency && <TabsTrigger unstyled value="clients" className={trigger}>
          <Users className={icon} />Khách qua đại lý
          {count != null && <span className="rounded-md bg-ds-surface-muted px-1.5 text-xs">{count}</span>}
        </TabsTrigger>}
        <TabsTrigger unstyled value="activity" className={trigger}><FileText className={icon} />Tờ khai và dịch vụ</TabsTrigger>
        <TabsTrigger unstyled value="history" className={trigger}><History className={icon} />Lịch sử</TabsTrigger>
      </TabsList>
      {agency && <TabsContent value="clients" forceMount className="min-w-0 data-[state=inactive]:hidden">
        <MstAgencyClients mst={data.taxCode} today={data.today} onOpenProfile={onOpenProfile} profileLayout onCountChange={setCount} />
      </TabsContent>}
      <TabsContent value="activity" className="min-w-0 break-words">
        <PartnerInsights mst={data.taxCode} profileLayout />
        {data.hqLabel && <p className="mt-2">Tên HQ dùng cho KPI · {data.hqLabel}</p>}
      </TabsContent>
      <TabsContent value="history" className="grid min-w-0 gap-3">
        <RoleHistory entries={data.history} today={data.today} />
        <NameHistory history={data.nameHistory} />
        {!data.history.length && !data.nameHistory?.length && <p className="text-ds-text-secondary">Chưa có lịch sử thay đổi.</p>}
      </TabsContent>
    </Tabs>
  );
}

function EditRoleForm({ data, opensDeclarations, handlesServices, onSave, onCancel, onReload }) {
  const initial = data.current ?? data.history[0];
  const id = useId();
  const [role, setRole] = useState(initial?.role ?? (data.isAgency ? "agency" : "direct"));
  const [agency, setAgency] = useState(initial?.agencyTaxCode ?? "");
  const [others, setOthers] = useState(initial?.additionalAgencies ?? []);
  const [direct, setDirect] = useState(Boolean(initial?.allowDirect));
  const [opens, setOpens] = useState(initial?.opensDeclarations ?? opensDeclarations);
  const [services, setServices] = useState(initial?.handlesServices ?? handlesServices);
  const [day, setDay] = useState(data.today);
  const [validDay, setValidDay] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [agencyResult, setAgencyResult] = useState(null);
  const [agencyRetry, setAgencyRetry] = useState(0);
  const viaAgency = role === "via_agency";
  const validDateChosen = validDay && day && day >= data.today;
  const lookupDay = viaAgency && validDateChosen && day > data.today ? day : "";
  const agencyData = agencyResult?.day === lookupDay ? agencyResult : null;
  const agencies = lookupDay ? agencyData?.agencies ?? [] : data.agencies;
  const agencyLoading = Boolean(lookupDay && !agencyData);
  const agencyError = agencyData?.error;
  const eligibleAgencies = agencies.filter((option) => option.taxCode !== data.taxCode);
  const selectedAgency = eligibleAgencies.some((option) => option.taxCode === agency);

  useEffect(() => {
    setAgencyResult(null);
    if (!lookupDay) return;
    let active = true;
    const url = "/api/v4/mst-roles/" + encodeURIComponent(data.taxCode) + "/agencies?date=" + encodeURIComponent(lookupDay);
    requestV4Json("GET", url).then((result) => {
      if (!active) return;
      if (!Array.isArray(result?.agencies)) throw new Error("Không tải được danh sách đại lý.");
      setAgencyResult({ day: lookupDay, agencies: result.agencies });
    }).catch((err) => {
      if (active) setAgencyResult({ day: lookupDay, error: err?.message || "Không tải được danh sách đại lý." });
    });
    return () => { active = false; };
  }, [data.taxCode, lookupDay, agencyRetry]);

  async function submit(event) {
    event.preventDefault();
    event.stopPropagation();
    if (busy || agencyLoading || agencyError) return;
    let message = "";
    if (!validDateChosen) message = "Chọn ngày hiệu lực từ hôm nay trở đi.";
    else if (viaAgency && !selectedAgency) message = "Chọn đại lý thuê Golden.";
    else if (viaAgency && others.some(a => !eligibleAgencies.some(b => b.taxCode === a.taxCode))) {
      message = "Có đại lý không còn hiệu lực vào ngày đã chọn. Hãy bỏ đại lý đó.";
    }
    else if (!opens && !services) message = "Chọn ít nhất một phạm vi công việc.";
    if (message) {
      setError({ message });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave({
        role, agencyTaxCode: viaAgency ? agency : null, opensDeclarations: opens, handlesServices: services,
        ...(viaAgency && (others.length || direct) ? { additionalAgencyTaxCodes: others.map(a => a.taxCode), allowDirect: direct } : {}),
        effectiveFrom: day, expectedRevision: data.history[0]?.revision ?? null,
      });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <form aria-label="Sửa vai trò MST" onSubmit={submit} className="mt-3 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <label className={fieldStyle}>Vai trò
        <select className={selectStyle} value={role} disabled={busy} onChange={(event) => setRole(event.target.value)}>
          {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <div className={fieldStyle}>
        <label htmlFor={id}>Hiệu lực từ ngày</label>
        <DateInput id={id} value={day} min={data.today} required disabled={busy}
          onValueChange={setDay} onValidityChange={setValidDay} />
      </div>
      {viaAgency && (
        <div className={fieldStyle}>
          <label htmlFor={id + "-agency"}>Đại lý thuê Golden</label>
          <select id={id + "-agency"} className={selectStyle}
            value={validDateChosen && selectedAgency ? agency : ""} disabled={busy || !validDateChosen || agencyLoading || Boolean(agencyError)}
            onChange={(event) => {
              const code = event.target.value;
              const old = eligibleAgencies.find(a => a.taxCode === agency);
              if (others.some(a => a.taxCode === code)) setOthers(others.flatMap(a => a.taxCode === code ? (old ? [old] : []) : [a]));
              setAgency(code);
            }}>
            <option value="">Chọn đại lý</option>
            {eligibleAgencies.map((option) => (
              <option key={option.taxCode} value={option.taxCode}>{option.name} ({option.taxCode})</option>
            ))}
          </select>
          {agencyLoading && <p role="status" className="text-xs font-normal text-ds-text-secondary">Đang tải đại lý theo ngày hiệu lực…</p>}
          {agencyError && (
            <div className="flex flex-wrap items-center gap-2">
              <p role="alert" className="text-xs font-normal text-ds-destructive-text">{agencyError}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => setAgencyRetry((count) => count + 1)}>
                Tải lại đại lý
              </Button>
            </div>
          )}
          {validDateChosen && !agencyLoading && !agencyError && !eligibleAgencies.length && (
            <p className="text-xs font-normal text-ds-text-secondary">Chưa có đại lý có hiệu lực vào ngày đã chọn.</p>
          )}
          {selectedAgency && <p className="text-xs font-normal text-ds-text-secondary">Đại lý mặc định để gợi ý khi có nhiều bên thuê.</p>}
          {others.map(a => <div key={a.taxCode} className="flex items-center justify-between gap-2">
            <span className="break-words">{a.name} ({a.taxCode})</span>
            <Button type="button" variant="outline" size="sm" aria-label={"Bỏ " + a.name} disabled={busy}
              onClick={() => setOthers(others.filter(b => b.taxCode !== a.taxCode))}>Bỏ</Button>
          </div>)}
          <select aria-label="Thêm đại lý" className={selectStyle} value="" disabled={!selectedAgency || busy || agencyLoading}
            onChange={event => {
              const added = eligibleAgencies.find(a => a.taxCode === event.target.value);
              if (added) setOthers([...others, added]);
            }}>
            <option value="">Thêm đại lý…</option>
            {selectedAgency && eligibleAgencies.filter(a => a.taxCode !== agency && !others.some(b => b.taxCode === a.taxCode))
              .map(a => <option key={a.taxCode} value={a.taxCode}>{a.name} · {a.taxCode}</option>)}
          </select>
          <label className="inline-flex min-h-9 items-center gap-2">
            <input type="checkbox" checked={direct} disabled={busy} onChange={e => setDirect(e.target.checked)} />
            Cũng làm trực tiếp với Golden
          </label>
        </div>
      )}
      <fieldset className="grid gap-1">
        <legend className="mb-1 font-medium">Phạm vi công việc</legend>
        <label className="inline-flex min-h-9 items-center gap-2">
          <input type="checkbox" checked={opens} disabled={busy} onChange={(event) => setOpens(event.target.checked)} />
          Mở tờ khai
        </label>
        <label className="inline-flex min-h-9 items-center gap-2">
          <input type="checkbox" checked={services} disabled={busy} onChange={(event) => setServices(event.target.checked)} />
          Dịch vụ khác
        </label>
      </fieldset>
      <p className="rounded-md bg-ds-surface-muted p-2.5 text-xs text-ds-text-secondary">
        Giữ nguyên phân công nhập, xuất, tờ khai và phiếu đã lưu. Tờ mới có nhiều bên thuê sẽ chờ xác nhận khi thiếu căn cứ.
      </p>
      {error && <p role="alert" className="text-ds-destructive-text">{error.message || "Không lưu được vai trò."}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {error?.code === "stale_role" && (
          <Button type="button" size="sm" variant="outline" onClick={onReload}>Tải lại vai trò</Button>
        )}
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onCancel}>Hủy</Button>
        <Button type="submit" size="sm" disabled={busy || agencyLoading || Boolean(agencyError)}>
          {busy ? "Đang lưu…" : "Lưu vai trò"}
        </Button>
      </div>
    </form>
  );
}

function licenseScopeLabel(entry, mst) {
  if (entry.scope === "declaration") return "Tờ " + entry.declarationNo;
  if (entry.scope === "direct") return "Khách trực tiếp";
  if (entry.scope !== "agency") return "Mọi bên thuê";
  if (entry.taxCode.replace(/-/g, "") !== mst) return "Khách " + entry.taxCode;
  return "Qua " + (entry.agencyName || entry.agencyTaxCode);
}

function MstLicenseExceptions({ taxCode, today }) {
  const context = useKpiRuleContext();
  const rules = rulesForRow({ date: today }, context);
  const mst = taxCode.replace(/-/g, "");
  const relevant = (rules?.license?.exceptions ?? []).filter(entry => (
    entry.from <= today && (!entry.to || today <= entry.to) &&
    (entry.taxCode.replace(/-/g, "") === mst || (entry.scope === "agency" && entry.agencyTaxCode?.replace(/-/g, "") === mst))
  ));
  if (!relevant.length) return null;
  return (
    <section aria-label="Ngoại lệ giấy phép" className="my-3 rounded-md border border-ds-border-subtle px-3">
      <details open={relevant.length <= 3}>
        <summary className="cursor-pointer rounded py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
          Ngoại lệ giấy phép · {relevant.length}
        </summary>
        <ul className="max-h-48 overflow-auto">
          {relevant.map((entry, index) => (
            <li key={index} className="border-t border-ds-border-subtle py-2">
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                <span>{licenseScopeLabel(entry, mst)}</span>
                <span className="break-words font-medium">{entry.action === "include" ? "Tính điểm" : "Loại trừ"} · {entry.codes.join(", ")}</span>
              </div>
              <p className="mt-0.5 text-xs text-ds-text-secondary">
                Từ {isoToDisplayDate(entry.from)}{entry.to && " đến " + isoToDisplayDate(entry.to)}
              </p>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

export default function MstRoleSection({
  mst, company, opensDeclarations = false, handlesServices = true, onOpenProfile, showHqAgencies = true, legacyAssignment, onRoleSaved,
  onProfileEdit, collapseRoleHistory = false,
}) {
  const heading = useId();
  const url = "/api/v4/mst-roles/" + encodeURIComponent(mst);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loadCount, setLoadCount] = useState(0);
  const [editor, setEditor] = useState(null);
  const editing = editor === "role";
  const editingName = editor === "name";
  const profileLayout = Boolean(onProfileEdit);
  function edit(next) {
    setEditor(next);
    onProfileEdit?.(Boolean(next));
    if (next) setNotice("");
  }
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    requestV4Json("GET", url).then((result) => {
      if (active) setData(validateRoleData(result, mst));
    }).catch((err) => {
      if (active) setError(err);
    });
    return () => { active = false; };
  }, [url, mst, loadCount]);

  function reload() {
    edit(null);
    setError(null);
    setData(null);
    setLoadCount((count) => count + 1);
  }

  async function save(intent) {
    const result = await requestV4Json("PUT", url, intent);
    setData(validateRoleData(result, mst));
    edit(null);
    setNotice(<>
      Đã lưu vai trò từ ngày {isoToDisplayDate(intent.effectiveFrom)}.
      {intent.opensDeclarations && <span className="block text-ds-text-secondary">
        Tờ đã nhập vẫn giữ bên thuê cũ. {result.canReviewPayers
          ? <a className="text-ds-accent-strong underline" href={"?section=operations&tab=import&importTab=list&payers=1&payerMst=" + encodeURIComponent(mst)}>Rà soát đại lý</a>
          : "Người có quyền sửa tờ khai có thể rà soát đại lý trong Xác nhận bên thuê."}
      </span>}
    </>);
    onRoleSaved?.();
  }

  return (
    <section aria-labelledby={heading} className={(profileLayout ? "" : "mb-5 ") + "min-w-0 text-sm text-ds-text-primary"}>
      {profileLayout && data && <ProfileHeading data={data} company={company} editing={editor}
        editName={() => edit("name")} editRole={() => edit("role")} />}
      {data?.fullName && !editing && (!profileLayout || editingName) && <PartnerIdentity data={data} editing={editingName}
        formOnly={profileLayout} setEditing={active => edit(active ? "name" : null)}
        onReload={reload} onSaved={result => {
        setData(validateRoleData(result, mst));
        setNotice(profileLayout ? "Đã lưu tên." : "");
        onRoleSaved?.(result);
      }} />}
      <div className={profileLayout ? "sr-only" : "flex flex-wrap items-center justify-between gap-2"}>
        <h3 id={heading} className="font-semibold">Quan hệ với Golden</h3>
        {!profileLayout && data?.canManage && !editor && (
          <Button type="button" size="sm" variant="outline" onClick={() => edit("role")}>Sửa vai trò</Button>
        )}
      </div>
      {error?.status === 501 ? (
        <p className="mt-2 text-ds-text-secondary">Kho dữ liệu hiện tại chưa hỗ trợ sửa vai trò MST.</p>
      ) : error ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p role="alert" className="text-ds-destructive-text">{error.message || "Không tải được vai trò MST."}</p>
          <Button type="button" size="sm" variant="outline" onClick={reload}>Tải lại vai trò</Button>
        </div>
      ) : !data ? (
        <p role="status" className="mt-2 text-ds-text-secondary">Đang tải vai trò MST…</p>
      ) : editing ? (
        <EditRoleForm data={data} opensDeclarations={data.defaults?.opensDeclarations ?? opensDeclarations}
          handlesServices={data.defaults?.handlesServices ?? handlesServices}
          onSave={save} onCancel={() => edit(null)} onReload={reload} />
      ) : profileLayout && editingName ? null : (
        <>
          <RoleDetails entry={data.current} company={data.name || company} hqAgencies={data.hqAgencies}
            isAgency={data.isAgency} defaults={data.defaults}
            showHqAgencies={showHqAgencies} onOpenProfile={onOpenProfile} profileLayout={profileLayout} />
          <MstLicenseExceptions taxCode={data.taxCode} today={data.today} />
          {profileLayout ? <ProfileTabs key={data.current?.revision} data={data} onOpenProfile={onOpenProfile} /> : <>
            {(data.isAgency || data.current?.role === "agency") && (
              <MstAgencyClients mst={mst} today={data.today} onOpenProfile={onOpenProfile} />
            )}
            <PartnerInsights key={data.current?.revision} mst={mst} />
            <RoleHistory entries={data.history} today={data.today} initiallyOpen={!collapseRoleHistory} />
          </>}
          {notice && <p role="status" className="mt-2 text-ds-success-text">{notice}</p>}
        </>
      )}
      {!data?.current && !editing && legacyAssignment}
    </section>
  );
}
