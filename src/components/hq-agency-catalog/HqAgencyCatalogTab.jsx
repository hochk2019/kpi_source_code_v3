import { localIsoDate } from "@/shared/localIsoDate.js";
import React, { useCallback, useMemo, useRef, useState } from "react";
import { ChevronDown, Plus, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { SearchField } from "@/components/designSystem/shellPrimitives.tsx";
import PageSizeControl from "@/components/mst-assignment/table/PageSizeControl.jsx";
import { toast } from "@/shared/toast";
import { createHqAgencyCatalogApi } from "@/lib/hqAgencyCatalogApi.js";
import { loadXlsx } from "@/lib/loadXlsx.js";
import {
  readMstPeriodsUrlState,
  writeMstPeriodsUrlState,
} from "@/components/mst-periods/model/urlState.js";
import AgencyTable from "./AgencyTable.jsx";
import AgencyFormDialog from "./AgencyFormDialog.jsx";
import DeleteAgencyDialog from "./DeleteAgencyDialog.jsx";
import ImportAgenciesDialog from "./ImportAgenciesDialog.jsx";
import { useAgencyCatalog } from "./useAgencyCatalog.js";
import { filterAgencies, sortAgencies } from "./model/agencyCatalogModel.js";
import { HQ_AGENCY_CATALOG_COPY, fillAgencyCopy } from "./hqAgencyCatalogCopy.js";

const copy = HQ_AGENCY_CATALOG_COPY;
const DEFAULT_PAGE_SIZE = 15;

export default function HqAgencyCatalogTab({ currentUser: _currentUser, canEdit = false, api: apiProp = null }) {
  const apiRef = useRef(null);
  if (apiRef.current === null) apiRef.current = apiProp ?? createHqAgencyCatalogApi();
  const api = apiRef.current;
  const { items, loading, error, reload } = useAgencyCatalog({ api });
  const [query, setQuery] = useState("");
  const [needsReviewOnly, setNeedsReviewOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [formState, setFormState] = useState(() => {
    const state = readMstPeriodsUrlState(window.location.search);
    return canEdit && state.agency === "new" ? { mode: "add", item: null } : null;
  });
  const [deleteItem, setDeleteItem] = useState(null);
  const [importOpen, setImportOpen] = useState(false);

  const filtered = useMemo(
    () => sortAgencies(filterAgencies(items, { query, needsReviewOnly })),
    [items, query, needsReviewOnly],
  );
  const reviewCount = useMemo(() => items.filter((item) => item.needsReview).length, [items]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const emptyText = items.length === 0 ? copy.empty : copy.noMatch;


  const exportExcel = useCallback(async () => {
    try {
      const xlsx = await loadXlsx();
      const rows = filtered.map((item) => ({
        MST: item.taxCode || "",
        "Tên đại lý": item.fullName || "",
        "Tên viết tắt": item.shortName || "",
        "Tên trên tờ khai": item.label || "",
        "Đang gán": Number(item.usageCount || 0),
      }));
      const worksheet = xlsx.utils.json_to_sheet(rows);
      const workbook = xlsx.utils.book_new();
      xlsx.utils.book_append_sheet(workbook, worksheet, "Dai ly HQ");
      const stamp = localIsoDate();
      xlsx.writeFile(workbook, `danh-muc-dai-ly-hq_${stamp}.xlsx`);
    } catch (error) {
      console.error(error);
      toast.error(copy.exportError, { prefix: false });
    }
  }, [filtered]);

  const handleToolAction = useCallback((action) => {
    if (action === "import") setImportOpen(true);
    if (action === "export") exportExcel();
  }, [exportExcel]);

  const updateQuery = useCallback((value) => {
    setQuery(value);
    setPage(1);
  }, []);

  const closeForm = useCallback(() => {
    setFormState(null);
    if (readMstPeriodsUrlState(window.location.search).agency) {
      writeMstPeriodsUrlState({ agency: "" });
    }
  }, []);

  const handleSaved = useCallback(async (item, mode) => {
    toast.success(fillAgencyCopy(mode === "edit" ? copy.toasts.saved : copy.toasts.added, { label: item.label }), { prefix: false });
    closeForm();
    await reload().catch(() => {});
  }, [closeForm, reload]);

  const handleDeleted = useCallback(async (item) => {
    toast.success(fillAgencyCopy(copy.toasts.deleted, { label: item.label }), { prefix: false });
    setDeleteItem(null);
    await reload().catch(() => {});
  }, [reload]);

  return (
    <div className="space-y-2" data-testid="hq-agency-catalog-tab">
      <div className="mt-1 mb-1 flex flex-wrap items-center gap-2">
        <SearchField
          label={copy.search}
          hideLabel
          value={query}
          onChange={(event) => updateQuery(event.target.value)}
          onClear={() => updateQuery("")}
          placeholder={copy.search}
          className="w-full max-w-xs"
        />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" className="h-9 px-3">
              <Wrench className="h-4 w-4" aria-hidden="true" />
              {copy.tools}
              <ChevronDown className="h-4 w-4 opacity-60" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {canEdit ? (
              <DropdownMenuItem onSelect={() => handleToolAction("import")}>{copy.importExcel}</DropdownMenuItem>
            ) : null}
            {canEdit ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem onSelect={() => handleToolAction("export")}>{copy.exportExcel}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {canEdit ? (
          <Button type="button" className="ml-auto h-9 px-3" onClick={() => setFormState({ mode: "add", item: null })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {copy.add}
          </Button>
        ) : null}
      </div>

      {reviewCount > 0 ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text">
          <span>{fillAgencyCopy(copy.notice, { n: reviewCount })}</span>
          <button
            type="button"
            className="font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring"
            onClick={() => {
              setNeedsReviewOnly((value) => !value);
              setPage(1);
            }}
          >
            {needsReviewOnly ? copy.noticeShowAll : copy.noticeShowOnly}
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive">
          <span>{copy.loadError}</span>
          <Button type="button" variant="outline" className="h-8 px-2" onClick={() => reload().catch(() => {})}>
            {copy.retry}
          </Button>
        </div>
      ) : (
        <>
          {loading && items.length === 0 ? (
            <div className="py-8 text-center text-ds-text-muted" aria-live="polite">
              {copy.loading}
            </div>
          ) : (
          <AgencyTable rows={pageRows} canEdit={canEdit} onEdit={(item) => setFormState({ mode: "edit", item })} onDelete={setDeleteItem} emptyText={emptyText} />
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ds-text-secondary">
            <PageSizeControl value={pageSize} onChange={(value) => { setPageSize(value); setPage(1); }} />
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" className="h-8 px-2" disabled={safePage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
                {copy.previousPage}
              </Button>
              <span className="tabular-nums">{safePage}/{pageCount}</span>
              <Button type="button" variant="outline" className="h-8 px-2" disabled={safePage >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}>
                {copy.nextPage}
              </Button>
            </div>
          </div>
        </>
      )}
      {loading ? <span className="sr-only">{copy.loadingShort}</span> : null}

      {formState ? (
        <AgencyFormDialog
          key={`${formState.mode}-${formState.item?.id ?? "new"}`}
          open
          mode={formState.mode}
          item={formState.item}
          items={items}
          api={api}
          onClose={closeForm}
          onSaved={handleSaved}
        />
      ) : null}
      {importOpen ? (
        <ImportAgenciesDialog open items={items} api={api} reload={reload} onClose={() => setImportOpen(false)} />
      ) : null}
      {deleteItem ? (
        <DeleteAgencyDialog open item={deleteItem} api={api} onClose={() => setDeleteItem(null)} onDeleted={handleDeleted} />
      ) : null}
    </div>
  );
}
