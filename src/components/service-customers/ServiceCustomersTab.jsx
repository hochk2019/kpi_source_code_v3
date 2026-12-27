import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import MstRoleProfileDialog from "@/components/mst-roles/MstRoleProfileDialog.jsx";
import usePagination from "@/hooks/usePagination.js";
import NewCustomerDialog from "./NewCustomerDialog.jsx";
import { customerButton, customerInput, customerRole, findCustomers, useCustomers } from "./customers.js";

export default function ServiceCustomersTab({ canEdit = false }) {
  const directory = useCustomers();
  const [dialog, setDialog] = useState(null);
  const [roleCustomer, setRoleCustomer] = useState(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const rows = useMemo(() => {
    const filtered = filter === "service" ? directory.items.filter((row) => row.service)
      : filter ? directory.items.filter((row) => row.kind === filter) : directory.items;
    return findCustomers(filtered, query);
  }, [filter, query, directory.items]);
  const pagination = usePagination(rows);
  const canAdd = canEdit && directory.canManage;
  const reset = (q, kind) => {
    setQuery(q);
    setFilter(kind);
    pagination.setPage(1);
  };

  if (directory.loading) return <p role="status" className="text-sm text-ds-text-secondary">Đang tải khách dịch vụ…</p>;
  if (directory.error) return (
    <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-ds-destructive-text">
      {directory.error}
      <Button type="button" variant="outline" onClick={directory.reload}>Tải lại</Button>
    </div>
  );
  return (
    <section aria-label="Khách dịch vụ" className="min-w-0 space-y-3 text-sm text-ds-text-primary">
      <div className="flex flex-wrap gap-2">
        <input type="search" aria-label="Tìm khách dịch vụ" placeholder="Tìm tên hoặc MST…"
          className={customerInput + " w-full sm:max-w-sm sm:flex-1"} value={query} onChange={(event) => reset(event.target.value, filter)} />
        <select aria-label="Nhóm danh mục" className={customerInput + " max-w-full"} value={filter} onChange={(event) => reset(query, event.target.value)}>
          <option value="">Tất cả đơn vị</option>
          <option value="service">Khách dịch vụ</option>
          <option value="company">Doanh nghiệp</option>
          <option value="agency">Đại lý HQ</option>
          <option value="unlisted">Đại lý chưa bổ sung</option>
        </select>
        {canAdd && <Button type="button" className={customerButton + " sm:ml-auto"} onClick={() => setDialog({})}>Thêm khách dịch vụ</Button>}
      </div>
      <p className="text-ds-text-secondary" aria-live="polite">
        {rows.length} đơn vị. Khách dịch vụ có thể lập phiếu điểm khi chưa phát sinh tờ khai.
        {!canAdd && " Liên hệ quản trị viên để thêm khách."}
      </p>
      <div className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card">
        <table className="w-full min-w-[680px] text-left">
          <thead className="bg-ds-surface-muted text-ds-text-secondary">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Mã số thuế</th>
              <th scope="col" className="px-3 py-2 font-medium">Tên đơn vị</th>
              <th scope="col" className="px-3 py-2 font-medium">Nhóm danh mục</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {pagination.currentPageItems.map((row) => (
              <tr key={row.id} className="border-t border-ds-border-subtle hover:bg-ds-surface-muted">
                <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{row.taxCode || "—"}</td>
                <td className="max-w-sm break-words px-3 py-2 font-medium">{row.name}</td>
                <td className="px-3 py-2">
                  <span className={row.service ? "text-ds-success-text" : "text-ds-text-secondary"}>{customerRole(row)}</span>
                </td>
                <td className="px-3 text-right">
                  {row.kind === "unlisted" ? (
                    <a className="text-ds-accent-strong underline"
                      href={"?section=operations&tab=mst-hq&mstTab=hq&q=" + encodeURIComponent(row.name)}>Bổ sung tại Đại lý HQ</a>
                  ) : row.taxCode ? (
                    <div className="flex flex-wrap justify-end gap-1">
                      <Button type="button" size="sm" variant="ghost" className={customerButton}
                        onClick={() => setRoleCustomer(row)}>Xem vai trò</Button>
                      {canAdd && !row.service && (
                        <Button type="button" size="sm" variant="ghost" className={customerButton}
                          onClick={() => setDialog(row)}>Thêm vai trò dịch vụ</Button>
                      )}
                    </div>
                  ) : "—"}
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={4} className="p-5 text-center text-ds-text-secondary">Không có đơn vị phù hợp.</td></tr>}
          </tbody>
        </table>
      </div>
      {pagination.pageCount > 1 && (
        <div className="flex items-center justify-end gap-3">
          <Button type="button" variant="outline" className={customerButton} disabled={pagination.page === 1} onClick={pagination.previousPage}>Trang trước</Button>
          <span>{pagination.page} / {pagination.pageCount}</span>
          <Button type="button" variant="outline" className={customerButton} disabled={pagination.page >= pagination.pageCount} onClick={pagination.nextPage}>Trang sau</Button>
        </div>
      )}
      {dialog && canAdd && <NewCustomerDialog items={directory.items} initial={dialog} onClose={() => setDialog(null)} onSaved={(item) => {
        directory.apply(item);
        reset(item.taxCode, "service");
        setDialog(null);
      }} />}
      {roleCustomer && (
        <MstRoleProfileDialog profile={{ ...roleCustomer, opensDeclarations: roleCustomer.kind === "company" }}
          onClose={() => setRoleCustomer(null)} />
      )}
    </section>
  );
}
