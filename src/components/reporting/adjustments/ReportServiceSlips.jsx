import React, { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchField } from "@/components/designSystem/shellPrimitives.tsx";
import usePagination from "@/hooks/usePagination.js";
import { stripDiacritics } from "@/lib/storeCoreHelpers.js";
import { formatDisplayDate } from "../../../../packages/domain/src/format.js";
import { filterAdjustmentsInRange } from "./adjustmentsStats.js";

const fold = (value) => stripDiacritics(value).toLowerCase().replace(/đ/g, "d")
  .replace(/(\d)-(?=\d)/g, "$1").trim();
const points = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2, signDisplay: "exceptZero" });

function Party({ name, taxCode }) {
  return (
    <div className="max-w-xs break-words">
      <div>{name || taxCode || "—"}</div>
      {name && taxCode && <small className="text-ds-text-secondary">{taxCode}</small>}
    </div>
  );
}

export default function ReportServiceSlips({ slips, range }) {
  const heading = useId();
  const [payer, setPayer] = useState("");
  const [beneficiary, setBeneficiary] = useState("");
  const services = useMemo(() => filterAdjustmentsInRange(slips, range)
    .filter((slip) => slip.serviceDate)
    .sort((left, right) => right.serviceDate.localeCompare(left.serviceDate)), [slips, range]);
  const payerQuery = fold(payer);
  const beneficiaryQuery = fold(beneficiary);
  const filtering = Boolean(payerQuery || beneficiaryQuery);
  const matches = useMemo(() => services.filter((row) =>
    fold([row.customerName, row.customerTaxCode].join(" ")).includes(payerQuery)
    && fold([row.beneficiaryName, row.beneficiaryTaxCode].join(" ")).includes(beneficiaryQuery)),
  [services, payerQuery, beneficiaryQuery]);
  const pages = usePagination(matches);
  if (!services.length) return null;
  const setQuery = (setter, value) => {
    setter(value);
    pages.setPage(1);
  };

  return (
    <section aria-labelledby={heading} className="min-w-0 rounded-lg border border-ds-border-subtle bg-ds-surface-card p-3">
      <h3 id={heading} className="mb-2 text-sm font-semibold">Tra phiếu dịch vụ</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <SearchField label="Lọc theo bên thuê" value={payer} placeholder="Tên hoặc MST…"
          onChange={(event) => setQuery(setPayer, event.target.value)} onClear={() => setQuery(setPayer, "")} />
        <SearchField label="Lọc theo doanh nghiệp được phục vụ" value={beneficiary} placeholder="Tên hoặc MST…"
          onChange={(event) => setQuery(setBeneficiary, event.target.value)} onClear={() => setQuery(setBeneficiary, "")} />
      </div>
      {filtering && (
        <>
          <p role="status" className="my-2 text-xs text-ds-text-secondary">{matches.length} phiếu phù hợp</p>
          {matches.length > 0 && (
            <div className="overflow-x-auto">
              <table aria-label="Phiếu dịch vụ đã lọc" className="w-full min-w-[44rem] text-left text-sm">
                <thead className="bg-ds-surface-muted text-xs text-ds-text-secondary">
                  <tr>
                    <th className="p-2" scope="col">Ngày làm dịch vụ</th>
                    <th className="p-2" scope="col">Bên thuê</th>
                    <th className="p-2" scope="col">Doanh nghiệp được phục vụ</th>
                    <th className="p-2" scope="col">Nhân viên</th>
                    <th className="p-2" scope="col">Trạng thái</th>
                    <th className="p-2 text-right" scope="col">Điểm</th>
                  </tr>
                </thead>
                <tbody>
                  {pages.currentPageItems.map((row) => (
                    <tr key={row.id || [row.serviceDate, row.createdAt, row.staffName, row.label].join("|")}
                      className="border-b border-ds-border-subtle">
                      <td className="whitespace-nowrap p-2">{formatDisplayDate(row.serviceDate)}</td>
                      <td className="p-2"><Party name={row.customerName} taxCode={row.customerTaxCode} /></td>
                      <td className="p-2"><Party name={row.beneficiaryName} taxCode={row.beneficiaryTaxCode} /></td>
                      <td className="p-2">{row.staffName || "—"}</td>
                      <td className="whitespace-nowrap p-2">{({ approved: "Đã duyệt", pending: "Chờ duyệt", rejected: "Từ chối" })[row.status] || "—"}</td>
                      <td className="p-2 text-right tabular-nums">{points.format(Number(row.totalPoints) || 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pages.pageCount > 1 && (
            <div className="mt-2 flex items-center justify-end gap-2 text-xs">
              <Button type="button" size="sm" variant="outline" disabled={pages.page === 1} onClick={pages.previousPage}>Trang trước</Button>
              <span>{pages.page} / {pages.pageCount}</span>
              <Button type="button" size="sm" variant="outline" disabled={pages.page === pages.pageCount} onClick={pages.nextPage}>Trang sau</Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
