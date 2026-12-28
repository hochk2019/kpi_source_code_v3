import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Download, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import HqAgencyCatalogTab from "@/components/hq-agency-catalog/HqAgencyCatalogTab.jsx";
import MstRoleProfileDialog from "@/components/mst-roles/MstRoleProfileDialog.jsx";
import { loadXlsx } from "@/lib/loadXlsx.js";
import { localIsoDate } from "@/shared/localIsoDate.js";
import { toast } from "@/shared/toast";
import NewPartnerDialog from "./NewPartnerDialog.jsx";
import { customerButton, customerInput, customerRole, findCustomers, useCustomers } from "./customers.js";

const filters = { all: "Tất cả đối tác", agency: "Đại lý", service: "Khách dịch vụ lẻ", unlisted: "Chưa phân loại" };
const number = new Intl.NumberFormat("vi-VN");
const pageSize = 25;

function readFilters() {
  const params = new URLSearchParams(window.location.search);
  const kind = params.get("partnerKind");
  return {
    kind: Object.hasOwn(filters, kind) ? kind : params.get("mstTab") === "customers" ? "service" : "all",
    query: params.get("partnerQ") || "",
    page: Math.max(1, parseInt(params.get("partnerPage"), 10) || 1),
    catalog: params.get("agency") === "new" ? "" : params.get("hqNames"),
  };
}

function partnerRows(items) {
  const clients = new Map();
  const partners = new Map();
  for (const item of items) {
    if (item.role === "via_agency" && item.taxCode) {
      for (const agency of item.agencyTaxCodes ?? []) {
        if (!clients.has(agency)) clients.set(agency, new Set());
        clients.get(agency).add(item.taxCode);
      }
    }
    // Người mở tờ trực tiếp và khách qua đại lý vẫn tra được ở Gán MST và trên phiếu.
    if (item.kind === "company" || item.role === "via_agency") continue;
    const key = item.taxCode || item.id;
    const kind = item.taxCode ? item.kind : "unlisted";
    if (!partners.has(key) || kind === "agency") partners.set(key, { ...item, kind });
  }
  return [...partners.values()].map((row) => ({
    ...row,
    scope: row.kind === "unlisted" ? "—" : row.opensDeclarations ? (row.handlesServices ? "Mở tờ khai và dịch vụ" : "Mở tờ khai")
      : row.handlesServices || row.kind === "service" ? "Chỉ dịch vụ" : "—",
    clients: row.kind === "agency" ? clients.get(row.taxCode)?.size ?? 0 : null,
  }));
}

async function exportPartners(rows) {
  try {
    const xlsx = await loadXlsx();
    const workbook = xlsx.utils.book_new();
    const sheet = xlsx.utils.json_to_sheet(rows.map((row) => ({
      MST: row.taxCode || "",
      "Tên doanh nghiệp": row.fullName || row.name,
      "Tên viết tắt": row.shortName || "",
      "Vai trò": customerRole(row),
      "Phạm vi công việc": row.scope,
      "Khách qua đại lý": row.clients ?? "",
    })));
    sheet["!cols"] = [18, 49, 19, 26, 25, 19].map((wch) => ({ wch }));
    xlsx.utils.book_append_sheet(workbook, sheet, "Đối tác dịch vụ");
    xlsx.writeFile(workbook, "doi-tac-dich-vu_" + localIsoDate() + ".xlsx");
  } catch {
    toast.error("Không xuất được danh sách đối tác. Hãy thử lại.", { prefix: false });
  }
}

export default function ServiceCustomersTab({ canEdit = false, currentUser = null, canManageHq = false }) {
  const [view, setView] = useState(readFilters);
  const directory = useCustomers(view.catalog === null ? undefined : null);
  const [adding, setAdding] = useState(false);
  const [profile, setProfile] = useState(null);
  const { kind, query, catalog } = view;
  const canAdd = directory.canManage && (canEdit || currentUser?.permissions?.accountManage);

  useEffect(() => {
    const onPopState = () => setView(readFilters());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function update(patch) {
    const next = { ...view, ...patch };
    setView(next);
    const url = new URL(window.location.href);
    const params = url.searchParams;
    params.set("mstTab", "hq");
    if (next.kind === "all") params.delete("partnerKind"); else params.set("partnerKind", next.kind);
    if (next.query) params.set("partnerQ", next.query); else params.delete("partnerQ");
    if (next.page > 1) params.set("partnerPage", String(next.page)); else params.delete("partnerPage");
    if (next.catalog !== null) params.set("hqNames", next.catalog);
    else { params.delete("hqNames"); params.delete("agency"); }
    window.history.replaceState(window.history.state, "", url);
  }

  const partners = useMemo(() => partnerRows(directory.items), [directory.items]);
  const rows = useMemo(() => findCustomers(
    kind === "all" ? partners : partners.filter((row) => row.kind === kind), query,
  ), [partners, kind, query]);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(view.page, pages);
  const openProfile = (item) => { setAdding(false); setProfile(item); };
  const tools = (
    <Button type="button" variant="outline" className={customerButton}
      onClick={() => update({ catalog: "" })}>Tên và liên kết HQ</Button>
  );

  if (catalog !== null) return (
    <section aria-label="Tên và liên kết HQ" className="min-w-0 space-y-2 text-sm text-ds-text-primary">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" className={customerButton} onClick={() => update({ catalog: null })}>
          <ArrowLeft size={16} aria-hidden="true" />Về danh sách đối tác
        </Button>
        <p className="text-ds-text-secondary">Tên và liên kết HQ dùng trên tờ khai và trong quy tắc KPI.</p>
      </div>
      <HqAgencyCatalogTab currentUser={currentUser} canEdit={canManageHq} initialQuery={catalog} />
    </section>
  );

  return (
    <section aria-label="Đối tác dịch vụ" className="min-w-0 space-y-2 text-sm text-ds-text-primary">
      {directory.loading ? <p role="status" className="text-ds-text-secondary">Đang tải đối tác…</p> :
        directory.error ? (
          <div role="alert" className="flex flex-wrap items-center gap-3">
            <span className="text-ds-destructive-text">{directory.error}</span>
            <Button type="button" variant="outline" onClick={directory.reload}>Tải lại</Button>
            {tools}
          </div>
        ) : (
          <>
            <div role="group" aria-label="Lọc đối tác" className="flex flex-wrap divide-x divide-ds-border-subtle border-b border-ds-border-subtle">
              {Object.entries(filters).map(([key, label]) => {
                const count = key === "all" ? partners.length : partners.filter((row) => row.kind === key).length;
                return (
                  <button key={key} type="button" aria-pressed={kind === key} aria-label={label + " (" + number.format(count) + ")"}
                    onClick={() => update({ kind: key, page: 1 })}
                    className="min-h-11 px-3 py-1 text-left text-xs text-ds-text-secondary hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring aria-pressed:font-medium aria-pressed:text-ds-accent-strong">
                    <span className="block text-lg font-semibold leading-tight tabular-nums">{number.format(count)}</span>{label}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input type="search" name="partnerQ" aria-label="Tìm đối tác" placeholder="Tìm tên, tên viết tắt hoặc MST…"
                className={customerInput + " w-full sm:max-w-sm sm:flex-1"} value={query}
                onChange={(event) => update({ query: event.target.value, page: 1 })} />
              {tools}
              <Button type="button" variant="outline" className={customerButton} disabled={!rows.length} onClick={() => exportPartners(rows)}>
                <Download size={16} aria-hidden="true" />Xuất Excel
              </Button>
              {canAdd && (
                <Button type="button" className={customerButton + " sm:ml-auto"} onClick={() => setAdding(true)}>
                  <Plus size={16} aria-hidden="true" />Thêm đối tác
                </Button>
              )}
            </div>
            <div tabIndex={0} className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card">
              <table aria-label="Danh sách đối tác" className="w-full min-w-[800px] text-left">
                <thead className="bg-ds-surface-muted text-ds-text-secondary">
                  <tr>
                    {["Mã số thuế", "Tên doanh nghiệp", "Tên viết tắt", "Vai trò", "Phạm vi công việc"].map((title) => (
                      <th key={title} scope="col" className="px-3 py-2 font-medium">{title}</th>
                    ))}
                    <th scope="col" className="px-3 py-2 text-right font-medium">Khách qua đại lý</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice((page - 1) * pageSize, page * pageSize).map((row) => (
                    <tr key={row.id} className="border-t border-ds-border-subtle hover:bg-ds-surface-muted">
                      <td className="whitespace-nowrap px-3 py-2 tabular-nums">{row.taxCode || "—"}</td>
                      <td className="max-w-sm break-words px-3 py-2 font-medium">{row.fullName || row.name}</td>
                      <td className="max-w-40 break-words px-3 py-2">{row.shortName || "—"}</td>
                      <td className="px-3 py-2">{customerRole(row)}</td>
                      <td className="px-3 py-2">{row.scope}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{row.clients === null ? "—" : number.format(row.clients)}</td>
                      <td className="px-3 text-right">
                        {row.kind === "unlisted" ? (
                          <Button type="button" variant="ghost" className={customerButton}
                            onClick={() => update({ catalog: row.name })}>{canManageHq ? "Bổ sung tên khai báo" : "Xem tên khai báo"}</Button>
                        ) : (
                          <Button type="button" variant="ghost" className={customerButton}
                            onClick={() => openProfile(row)}>Xem vai trò</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={7} className="p-5 text-center text-ds-text-secondary">
                    Không có đối tác phù hợp.
                    {(query || kind !== "all") && <Button type="button" variant="link" onClick={() => update({ query: "", kind: "all", page: 1 })}>Bỏ lọc</Button>}
                  </td></tr>}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <span aria-live="polite" className="mr-auto text-ds-text-secondary">{number.format(rows.length)} đối tác</span>
              {pages > 1 && <>
                <Button type="button" variant="outline" className={customerButton} disabled={page <= 1} onClick={() => update({ page: page - 1 })}>Trang trước</Button>
                <span>{page} / {pages}</span>
                <Button type="button" variant="outline" className={customerButton} disabled={page >= pages} onClick={() => update({ page: page + 1 })}>Trang sau</Button>
              </>}
            </div>
          </>
        )}
      {adding && canAdd && <NewPartnerDialog items={directory.items} onClose={() => setAdding(false)}
        onOpenProfile={openProfile} onSaved={(taxCode) => {
          setAdding(false);
          update({ query: taxCode, kind: "all", page: 1 });
          directory.reload();
        }} />}
      {profile && <MstRoleProfileDialog profile={profile} onClose={() => setProfile(null)} onRoleSaved={directory.reload} />}
    </section>
  );
}
