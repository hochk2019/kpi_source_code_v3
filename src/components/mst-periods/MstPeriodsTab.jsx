import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  getHQAgencies,
  getMSTHistoryEntries,
  getMSTMap,
  getTeamRoster,
  HQ_KEY,
  MST_HISTORY_KEY,
  MST_KEY,
  replaceMstRowsFromServer,
  subscribeTeamRoster,
} from "@/lib/store.js";
import { refreshSharedKeys } from "@/lib/storageClient.js";
import { loadXlsx } from "@/lib/loadXlsx.js";
import { useAppDialog } from "@/hooks/useAppDialog";
import { toast } from "@/shared/toast";
import { buildMSTAssignmentExportRows } from "@/components/mst-assignment/model/exportDataset.js";
import { computeStatusDisplay } from "./model/statusDate.js";
import useMstOverview from "./useMstOverview.js";
import { createMstPeriodsApi } from "./mstPeriodsApi.js";
import { createEcusMachinesApi } from "@/components/ecus-machines/ecusMachinesApi.js";
import { createTeamRosterApi } from "@/components/team-roster/teamRosterApi.js";
import { normalizeName } from "@/lib/storeCoreHelpers.js";
import MstNumbersStrip from "./MstNumbersStrip.jsx";
import MstToolbar from "./MstToolbar.jsx";
import MstTable from "./MstTable.jsx";
import MstDetailPanel from "./MstDetailPanel.jsx";
import { useAgencyCatalog } from "@/components/hq-agency-catalog/useAgencyCatalog.js";
import AssignDialog from "./dialogs/AssignDialog.jsx";
import ReapplyDialog from "./dialogs/ReapplyDialog.jsx";
import ImportListDialog from "./dialogs/ImportListDialog.jsx";
import {
  defaultReapplyPeriod,
  filterItems,
  isServiceOnlyMst,
  periodKey,
  reapplyScopeOfPeriod,
  sortPeriodsNewestFirst,
  stateLabel,
} from "./model/periodDisplay.js";
import { affectedReapplyScopeFromChanges } from "./model/periodChanges.js";
import { readMstPeriodsUrlState, writeMstPeriodsUrlState } from "./model/urlState.js";
import { MST_PERIODS_COPY, fillCopyTemplate } from "./mstPeriodsCopy.js";

const copy = MST_PERIODS_COPY;

const DEFAULT_PAGE_SIZE = 25;
const errorText = (error) => error?.message || String(error || "");

// Tab Gán MST (design 6.1/6.5): strip số liệu, notice quét MST, toolbar, bảng, footer phân trang.
// D3 thêm panel chi tiết mở theo param `mst`; D4 nối các dialog ghi; D5 nối áp dụng lại cho tờ khai.
// Trạng thái lọc/panel sống trong URL (design 6.3); lọc và phân trang chạy trên trình duyệt qua filterItems của D1.

const collectPeriods = (item) => [item?.current, item?.latest].filter(Boolean);

const buildOptions = (items, pick) => {
  const values = new Set();
  for (const item of items) {
    for (const period of collectPeriods(item)) {
      for (const value of pick(period)) {
        if (value) values.add(value);
      }
    }
  }
  return [...values].sort((a, b) => a.localeCompare(b, "vi"));
};

const createExportTimestamp = (now) =>
  `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;

export default function MstPeriodsTab({ currentUser, canEdit = true }) {
  // Bản thân object error không cần hiện: câu lỗi cố định của copy đã nói đủ việc và cách xử lý.
  const { status, data: overview, reload } = useMstOverview();
  // Sau khi lưu vai trò, không cho thao tác trên danh sách cũ nếu tải lại thất bại.
  const data = status === "ready" ? overview : null;
  // ecus-operator-attribution R4A.5: badge "Chia theo người truyền"; lỗi đọc thì không có badge.
  const [splitMsts, setSplitMsts] = useState([]);
  useEffect(() => {
    let alive = true;
    createEcusMachinesApi()
      .listMstModes()
      .then((list) => {
        if (alive) setSplitMsts(list);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [status]);
  const agencyCatalog = useAgencyCatalog();
  const apiRef = useRef(null);
  if (apiRef.current === null) apiRef.current = createMstPeriodsApi();
  const rosterApiRef = useRef(null);
  if (rosterApiRef.current === null) rosterApiRef.current = createTeamRosterApi();

  // Roster v4 (canonical + tên gọi khác) để bộ lọc nhân viên khớp cả khi MST ghi bí danh —
  // vd link "Xem ở Gán MST" từ trang Tổ đội gửi tên đầy đủ còn MST lưu "Hà bé".
  const [rosterDoc, setRosterDoc] = useState(null);
  useEffect(() => {
    let cancelled = false;
    rosterApiRef.current
      .getOverview()
      .then((data) => { if (!cancelled) setRosterDoc(data?.roster ?? null); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const memberKeyOf = useMemo(() => {
    if (!rosterDoc) return null;
    const canon = (value) => normalizeName(String(value ?? "").replace(/\s+/g, " "));
    const map = new Map();
    const addName = (raw, id) => {
      const key = canon(raw);
      if (key && id && !map.has(key)) map.set(key, id);
    };
    const members = [
      ...(rosterDoc.teams ?? []).flatMap((team) => team.members ?? []),
      ...(rosterDoc.departed ?? []),
    ];
    for (const member of members) {
      addName(member.name, member.id);
      for (const alias of member.aliases ?? []) addName(alias, member.id);
    }
    if (!map.size) return null;
    return (name) => map.get(canon(name)) ?? null;
  }, [rosterDoc]);

  const [urlState, setUrlState] = useState(() => readMstPeriodsUrlState(window.location.search));
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [assignDialogState, setAssignDialogState] = useState(null);
  const [reapplyState, setReapplyState] = useState(null);
  const [selection, setSelectedMsts] = useState([]);
  const [panelReloadToken, setPanelReloadToken] = useState(0);
  const [roster, setRoster] = useState(() => getTeamRoster());
  const rowRefs = useRef(new Map());

  useEffect(() => subscribeTeamRoster((nextRoster) => setRoster(nextRoster)), []);

  // Cache gán MST chỉ ở trong bộ nhớ và không nạp lúc khởi động app (DEFERRED_BOOTSTRAP_STORAGE_KEYS):
  // mở trang phải nạp lại từ máy chủ, không thì xuất/nhập Excel của menu Công cụ đọc dữ liệu rỗng
  // hoặc cũ. Không cần setState sau nạp — công cụ đọc cache đồng bộ đúng lúc chạy (cùng cách
  // TeamManager nạp MST_KEY/MST_HISTORY_KEY).
  useEffect(() => {
    refreshSharedKeys([MST_KEY, MST_HISTORY_KEY, HQ_KEY]).catch((error) =>
      console.warn("Không thể nạp dữ liệu gán MST từ máy chủ", error),
    );
  }, []);

  useEffect(() => {
    const onPopState = () => setUrlState(readMstPeriodsUrlState(window.location.search));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const applyPatch = useCallback((patch) => {
    setUrlState(writeMstPeriodsUrlState(patch));
  }, []);

  const items = useMemo(() => (Array.isArray(data?.items) ? data.items : []), [data]);
  // Một MST đã chọn có thể vừa được đổi sang chỉ dịch vụ trong hồ sơ.
  const selectedMsts = useMemo(() => {
    const excluded = new Set(items.filter(isServiceOnlyMst).map((item) => item.mst));
    return selection.filter((mst) => !excluded.has(mst));
  }, [items, selection]);
  const today = data?.today ?? "";

  const filters = useMemo(
    () => ({
      q: urlState.q,
      state: urlState.state,
      staff: urlState.staff,
      team: urlState.team,
      origin: urlState.origin,
      changed: urlState.changed,
    }),
    [urlState],
  );

  const filteredItems = useMemo(() => filterItems(items, filters, today, memberKeyOf), [items, filters, today, memberKeyOf]);

  const staffOptions = useMemo(
    () => buildOptions(items, (period) => [period.person_import, period.person_export]),
    [items],
  );
  const teamOptions = useMemo(() => buildOptions(items, (period) => [period.team]), [items]);

  const handleOpenAddMst = useCallback(() => {
    setAssignDialogState({ mode: "add" });
  }, []);
  const closeAssignDialog = useCallback(() => setAssignDialogState(null), []);
  const handleExistingMst = useCallback(
    (mst) => {
      setAssignDialogState(null);
      applyPatch({ mst });
    },
    [applyPatch],
  );

  const openAssignForMst = useCallback(
    async (mst, mode, prefill = {}) => {
      try {
        const detail = await apiRef.current.getDetail(mst);
        const overviewItem = items.find((item) => item.mst === mst) ?? {
          mst,
          company: detail?.company || "",
          declarations: { total: 0, unassigned: 0, firstDate: null },
        };
        if (mode !== "agency" && (isServiceOnlyMst(detail) || isServiceOnlyMst(overviewItem))) {
          // Link chuyển giao có thể được tạo trước khi đổi phạm vi sang chỉ dịch vụ.
          applyPatch({ mst });
          if (detail?.state !== overviewItem.state) void reload();
          return;
        }
        setAssignDialogState({ mode, mst, overviewItem, detail, ...prefill });
      } catch (error) {
        toast.error(errorText(error), { prefix: false });
      }
    },
    [items, applyPatch, reload],
  );

  const handleRowAssign = useCallback((item) => openAssignForMst(item.mst, "assign"), [openAssignForMst]);
  const handleRowHandover = useCallback((item) => openAssignForMst(item.mst, "handover"), [openAssignForMst]);

  // ecus-operator-attribution design 6.3: link "Mở Gán MST" mang mst + handoverTo + handoverFrom —
  // panel của MST mở theo `mst`, dialog chuyển giao mở điền sẵn, rồi bỏ hai tham số khỏi URL.
  const handoverLinkHandled = useRef(false);
  useEffect(() => {
    if (handoverLinkHandled.current || status !== "ready" || !canEdit) return;
    const linkState = readMstPeriodsUrlState(window.location.search);
    if (!linkState.mst || !linkState.handoverTo) return;
    handoverLinkHandled.current = true;
    void openAssignForMst(linkState.mst, "handover", {
      prefillPerson: linkState.handoverTo,
      prefillFrom: linkState.handoverFrom,
    }).then(() => writeMstPeriodsUrlState({ handoverTo: "", handoverFrom: "" }));
  }, [status, canEdit, openAssignForMst]);

  const toggleRowSelection = useCallback((mst, checked) => {
    setSelectedMsts((current) => {
      const next = new Set(current);
      if (checked) next.add(mst);
      else next.delete(mst);
      return [...next];
    });
  }, []);
  const toggleAllRows = useCallback((msts, checked) => {
    setSelectedMsts((current) => {
      const next = new Set(current);
      for (const mst of msts) {
        if (checked) next.add(mst);
        else next.delete(mst);
      }
      return [...next];
    });
  }, []);
  const clearSelection = useCallback(() => setSelectedMsts([]), []);
  const openBulkAssign = useCallback(() => {
    const selectedSet = new Set(selectedMsts);
    const bulkItems = items.filter((item) => selectedSet.has(item.mst));
    if (bulkItems.length > 0) setAssignDialogState({ mode: "bulk", bulkItems });
  }, [items, selectedMsts]);

  // D5/R5.1: xem trước áp dụng lại cho các MST vừa lưu. Tự động sau khi lưu thì chỉ mở dialog
  // khi có tờ khai sẽ đổi (willChange > 0) và im lặng khi lỗi; người dùng bấm tay trong panel
  // (alwaysOpen) thì luôn mở — kể cả khi không có gì để đổi — và báo lỗi bằng toast.
  const runReapplyPreview = useCallback(
    async (msts, { alwaysOpen = false, scope = null, periods = null, selectedPeriodKey = "" } = {}) => {
      const requestScope = scope && typeof scope === "object" ? scope : {};
      try {
        const preview = await apiRef.current.previewReapply({ msts, ...requestScope });
        if (alwaysOpen || Number(preview?.willChange) > 0) {
          setReapplyState({ msts, preview, scope: requestScope, periods, selectedPeriodKey });
        }
      } catch (error) {
        if (alwaysOpen) toast.error(errorText(error), { prefix: false });
        else console.warn("Không xem trước được áp dụng lại cho tờ khai", error);
      }
    },
    [],
  );

  const handlePanelReapplyPreview = useCallback(
    (mst, { alwaysOpen = false, scope = null, periods = null } = {}) => {
      if (!Array.isArray(periods)) {
        return runReapplyPreview([mst], { alwaysOpen, scope });
      }
      const orderedPeriods = sortPeriodsNewestFirst(periods);
      const defaultPeriod = defaultReapplyPeriod(orderedPeriods, today);
      const defaultScope = scope ?? (defaultPeriod ? reapplyScopeOfPeriod(defaultPeriod) : {});
      return runReapplyPreview([mst], {
        alwaysOpen,
        scope: defaultScope,
        periods: orderedPeriods,
        selectedPeriodKey: defaultPeriod ? periodKey(defaultPeriod) : "",
      });
    },
    [runReapplyPreview, today],
  );

  const handleReapplyApplied = useCallback(async () => {
    await reload();
    if (urlState.mst) setPanelReloadToken((value) => value + 1);
  }, [reload, urlState.mst]);

  const closeReapplyDialog = useCallback(() => setReapplyState(null), []);

  const handleAssignmentDataChanged = useCallback(async (payload = {}) => {
    await reload();
    if (urlState.mst) setPanelReloadToken((value) => value + 1);
    clearSelection();
    // Lưu đổi người/ngày giai đoạn (mọi mode trừ "agency" chỉ ghi đại lý) → xem trước áp dụng lại
    // trong đúng khoảng của giai đoạn vừa bị đụng tới. Nếu một lô bulk có nhiều khoảng khác nhau,
    // không đoán một khoảng chung sai; người dùng vẫn có thể chạy tay từ panel từng MST.
    const msts = Array.isArray(payload?.msts) ? payload.msts : [];
    if (payload?.mode && payload.mode !== "agency" && msts.length > 0 && Array.isArray(payload?.changes)) {
      const affected = affectedReapplyScopeFromChanges(payload.changes);
      if (affected.status === "ok") await runReapplyPreview(msts, { scope: affected.scope });
      else if (affected.status === "mixed") {
        console.warn("Bỏ qua xem trước áp dụng lại vì các MST vừa lưu có phạm vi giai đoạn khác nhau", msts);
      }
    }
  }, [reload, urlState.mst, clearSelection, runReapplyPreview]);

  const handleAssignmentReloadContext = useCallback(async () => {
    await reload();
    if (urlState.mst) setPanelReloadToken((value) => value + 1);
    if (assignDialogState?.mst) {
      const detail = await apiRef.current.getDetail(assignDialogState.mst);
      setAssignDialogState((current) => (current ? { ...current, detail } : current));
    }
  }, [reload, urlState.mst, assignDialogState?.mst]);

  const handlePanelDataChanged = useCallback(async () => {
    setSelectedMsts((current) => current.filter((mst) => mst !== urlState.mst));
    await reload();
  }, [reload, urlState.mst]);

  // ===== D6: menu Công cụ (R10) — nhập Excel, xuất Excel/CSV, quét MST từ tờ khai =====
  const appDialog = useAppDialog();
  const [importDialogOpen, setImportDialogOpen] = useState(false);

  // Quét MST (R3.6/R7.7): dry run trước; 0 thì báo đã đủ và dừng; có thì hỏi xác nhận kèm số
  // lượng rồi mới gọi thật. Cache thay bằng rows máy chủ trả về, rồi tải lại overview.
  const runScan = useCallback(async () => {
    try {
      const dry = await apiRef.current.discover({ dryRun: true });
      const found = Number(dry?.found) || 0;
      if (found <= 0) {
        toast.info(copy.scan.none, { prefix: false });
        return;
      }
      const confirmed = await appDialog.confirm(fillCopyTemplate(copy.scan.confirm, { n: found }), {
        confirmLabel: fillCopyTemplate(copy.scan.confirmButton, { n: found }),
      });
      if (!confirmed) return;
      const result = await apiRef.current.discover({ dryRun: false });
      await replaceMstRowsFromServer(result?.rows);
      toast.success(fillCopyTemplate(copy.scan.toast, { n: Number(result?.added) || 0 }), { prefix: false });
      await reload();
    } catch (error) {
      toast.error(errorText(error), { prefix: false });
    }
  }, [appDialog, reload]);

  // Một dòng mỗi giai đoạn. Hồ sơ chưa có giai đoạn vẫn có một dòng với các ô phân công để trống.
  const runExport = useCallback(
    async (scope, format) => {
      try {
        const targets = scope === "all" ? items : filteredItems;
        const byMst = new Map(targets.map((item) => [item.mst, item]));
        const rows = getMSTMap().filter((row) =>
          (scope === "all" || byMst.has(row.mst)) && byMst.get(row.mst)?.periodCount !== 0,
        );
        const profiles = targets.filter((item) => item.periodCount === 0);
        for (const { mst, company } of profiles) rows.push({ mst, company });
        if (!rows.length) {
          toast.info(copy.tools.exportEmpty, { prefix: false });
          return;
        }
        const xlsx = await loadXlsx();
        const bindingsByMst = new Map(getHQAgencies().map((row) => [row.mst, row]));
        const data = buildMSTAssignmentExportRows({
          rows: rows.map((row) => ({ ...row, agency: { agents: bindingsByMst.get(row.mst)?.agents || [] } })),
          computeStatusDisplay: (row) => {
            const item = byMst.get(row.mst);
            return isServiceOnlyMst(item) ? stateLabel(item) : computeStatusDisplay(row);
          },
          historyEntries: getMSTHistoryEntries().filter((entry) => byMst.get(entry.mst)?.periodCount !== 0),
        });
        const worksheet = xlsx.utils.json_to_sheet(data);
        const workbook = xlsx.utils.book_new();
        xlsx.utils.book_append_sheet(workbook, worksheet, "Gan MST");
        const fileName = `gan-mst-${scope === "all" ? "toan-bo" : "loc"}-${createExportTimestamp(new Date())}.${format}`;
        if (format === "csv") {
          xlsx.writeFile(workbook, fileName, { bookType: "csv" });
        } else {
          xlsx.writeFile(workbook, fileName);
        }
      } catch (error) {
        console.error(error);
        toast.error(copy.tools.exportError, { prefix: false });
      }
    },
    [filteredItems, items],
  );

  const handleToolAction = useCallback(
    (action) => {
      if (action === "import") {
        setImportDialogOpen(true);
        return;
      }
      if (action === "scan") {
        void runScan();
        return;
      }
      const match = /^export-(xlsx|csv)-(filtered|all)$/.exec(String(action));
      if (match) void runExport(match[2] === "all" ? "all" : "filtered", match[1]);
    },
    [runScan, runExport],
  );

  const closeImportDialog = useCallback(() => setImportDialogOpen(false), []);

  // Nhập xong danh sách: tải lại overview rồi xem trước áp dụng lại cho các MST vừa ghi
  // (cùng quy tắc sau-khi-lưu của tab ở design 6.2 — chỉ mở dialog khi willChange > 0).
  const handleImportSaved = useCallback(
    async ({ msts = [] } = {}) => {
      await reload();
      if (msts.length > 0) await runReapplyPreview(msts);
    },
    [reload, runReapplyPreview],
  );

  const pageCount = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const currentPage = Math.min(Math.max(1, urlState.page), pageCount);
  const pageRows = useMemo(
    () => filteredItems.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredItems, currentPage, pageSize],
  );

  const handleSelectState = useCallback(
    (state) => applyPatch({ state, page: 1 }),
    [applyPatch],
  );
  const handleQueryChange = useCallback(
    (q) => applyPatch({ q, page: 1 }),
    [applyPatch],
  );
  const handleFilterChange = useCallback(
    (patch) => applyPatch({ ...patch, page: 1 }),
    [applyPatch],
  );
  const handlePageChange = useCallback(
    (page) => applyPatch({ page }),
    [applyPatch],
  );
  const handlePageSizeChange = useCallback(
    (size) => {
      setPageSize(size);
      applyPatch({ page: 1 });
    },
    [applyPatch],
  );
  const handleOpenMst = useCallback(
    (mst) => applyPatch({ mst }),
    [applyPatch],
  );
  const registerMstRow = useCallback((mst, node) => {
    if (node) rowRefs.current.set(mst, node);
    else rowRefs.current.delete(mst);
  }, []);

  const handleClosePanel = useCallback(() => {
    const closedMst = urlState.mst;
    applyPatch({ mst: "" });
    if (!closedMst) return;
    // Đợi panel unmount khỏi cây rồi trả focus về đúng hàng; Radix đang giữ focus trong dialog.
    window.setTimeout(() => {
      rowRefs.current.get(closedMst)?.focus();
    }, 0);
  }, [applyPatch, urlState.mst]);
  const handleClearFilters = useCallback(
    () => applyPatch({ q: "", state: "", staff: "", team: "", origin: "", changed: "", page: 1 }),
    [applyPatch],
  );

  const unknownTaxCodes = Number(data?.unknownTaxCodes) || 0;

  // Khung lọc (strip/toolbar) render ngay từ render đầu để tham số URL áp dụng tức thì (R7.5);
  // vùng nội dung đổi theo trạng thái tải: đang tải / lỗi / rỗng / bảng.
  let content = null;
  if (status === "loading") {
    content = <div className="py-10 text-sm text-ds-text-secondary">{copy.loading}</div>;
  } else if (status === "error") {
    content = (
      <div className="py-10">
        <p className="text-sm text-ds-text-primary">{copy.error.text}</p>
        <Button type="button" variant="outline" className="mt-3" onClick={() => reload()}>
          {copy.error.retry}
        </Button>
      </div>
    );
  } else if (items.length === 0) {
    content = (
      <div className="rounded-md border border-ds-border-subtle bg-ds-surface-card px-4 py-10 text-center">
        <p className="text-sm text-ds-text-primary">{copy.empty.title}</p>
        {canEdit ? (
          <Button type="button" className="mt-3" onClick={handleOpenAddMst}>
            {copy.empty.action}
          </Button>
        ) : null}
      </div>
    );
  } else if (filteredItems.length === 0) {
    content = (
      <div className="rounded-md border border-ds-border-subtle bg-ds-surface-card px-4 py-10 text-center">
        <p className="text-sm text-ds-text-primary">{copy.empty.filteredTitle}</p>
        <Button type="button" variant="outline" className="mt-3" onClick={handleClearFilters}>
          {copy.empty.filteredAction}
        </Button>
      </div>
    );
  } else {
    content = (
      <>
        {canEdit && selectedMsts.length > 0 ? (
          <div className="mb-2 flex flex-wrap items-center gap-3 rounded-md border border-ds-border-subtle bg-ds-surface-card px-3 py-2 text-sm text-ds-text-primary">
            <span>{fillCopyTemplate(copy.bulkBar.selected, { n: selectedMsts.length })}</span>
            <Button type="button" size="sm" className="ml-auto" onClick={openBulkAssign}>
              {copy.bulkBar.assign}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={clearSelection}>
              {copy.bulkBar.clear}
            </Button>
          </div>
        ) : null}
        <MstTable
          rows={pageRows}
          onOpenMst={handleOpenMst}
          registerRow={registerMstRow}
          canEdit={canEdit}
          selectedMsts={selectedMsts}
          onToggleRow={toggleRowSelection}
          onToggleAll={toggleAllRows}
          onAssignMst={handleRowAssign}
          onHandoverMst={handleRowHandover}
          splitMsts={splitMsts}
        />
        <div className="flex flex-wrap items-center gap-3 pt-2.5 text-sm text-ds-text-secondary">
          <span className="tabular-nums">{fillCopyTemplate(copy.footer.total, { n: filteredItems.length })}</span>
          <span className="ml-auto tabular-nums">{fillCopyTemplate(copy.footer.perPage, { n: pageSize })}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentPage <= 1}
            onClick={() => handlePageChange(currentPage - 1)}
          >
            {copy.footer.prev}
          </Button>
          <span className="tabular-nums">
            {fillCopyTemplate(copy.footer.pageOf, { page: currentPage, pages: pageCount })}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentPage >= pageCount}
            onClick={() => handlePageChange(currentPage + 1)}
          >
            {copy.footer.next}
          </Button>
        </div>
      </>
    );
  }

  return (
    <div data-testid="mst-periods-tab">
      {data ? (
        <MstNumbersStrip
          counts={data?.counts}
          unassignedDeclarations={data?.unassignedDeclarations}
          activeState={urlState.state}
          onSelectState={handleSelectState}
        />
      ) : null}

      {unknownTaxCodes > 0 ? (
        <div className="mt-1 flex items-center gap-3 rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-1 text-sm text-ds-warning-text">
          <span>{fillCopyTemplate(copy.notice.unknownTaxCodes, { n: unknownTaxCodes })}</span>
          {canEdit ? (
            <button
              type="button"
              onClick={() => void runScan()}
              className="ml-auto rounded-md border border-current px-2.5 py-1 text-sm font-medium transition-colors hover:bg-ds-warning/10"
            >
              {copy.notice.scan}
            </button>
          ) : null}
        </div>
      ) : null}

      <MstToolbar
        query={urlState.q}
        onQueryChange={handleQueryChange}
        filters={filters}
        onFilterChange={handleFilterChange}
        staffOptions={staffOptions}
        teamOptions={teamOptions}
        pageSize={pageSize}
        onPageSizeChange={handlePageSizeChange}
        canEdit={canEdit && status === "ready"}
        onAddMst={handleOpenAddMst}
        onToolAction={handleToolAction}
      />

      {content}

      {urlState.mst ? (
        <MstDetailPanel
          mst={urlState.mst}
          open
          today={today}
          activeView={urlState.mstView}
          onViewChange={(mstView) => applyPatch({ mstView })}
          canEdit={canEdit}
          showCommercialRole={Boolean(currentUser)}
          roster={roster}
          reloadToken={panelReloadToken}
          onClose={handleClosePanel}
          onDataChanged={handlePanelDataChanged}
          onRequestAssign={openAssignForMst}
          onPreviewReapply={handlePanelReapplyPreview}
        />
      ) : null}

      {importDialogOpen ? (
        <ImportListDialog
          open
          onClose={closeImportDialog}
          onSaved={handleImportSaved}
          actor={currentUser?.username || "system"}
          agencyItems={agencyCatalog.items}
          agencyCatalogLoading={agencyCatalog.loading}
          agencyCatalogError={agencyCatalog.error}
          onAgencyCatalogReload={agencyCatalog.reload}
        />
      ) : null}

      {reapplyState ? (
        <ReapplyDialog
          open
          msts={reapplyState.msts}
          preview={reapplyState.preview}
          scope={reapplyState.scope}
          periods={reapplyState.periods}
          selectedPeriodKey={reapplyState.selectedPeriodKey}
          onClose={closeReapplyDialog}
          onApplied={handleReapplyApplied}
        />
      ) : null}

      {assignDialogState ? (
        <AssignDialog
          key={`${assignDialogState.mode}-${assignDialogState.mst || "new"}`}
          open
          mode={assignDialogState.mode}
          initialMst={assignDialogState.mst || ""}
          overviewItem={assignDialogState.overviewItem || null}
          detail={assignDialogState.detail || null}
          bulkItems={assignDialogState.bulkItems || []}
          roster={roster}
          agencyItems={agencyCatalog.items}
          agencyLoading={agencyCatalog.loading}
          agencyCatalogError={agencyCatalog.error}
          onAgencyCatalogReload={agencyCatalog.reload}
          existingMsts={items.map((item) => item.mst)}
          actor={currentUser?.username || "system"}
          loadDetail={(mst) => apiRef.current.getDetail(mst)}
          prefillPerson={assignDialogState.prefillPerson || ""}
          prefillFrom={assignDialogState.prefillFrom || ""}
          onClose={closeAssignDialog}
          onExistingMst={handleExistingMst}
          onDataChanged={handleAssignmentDataChanged}
          onReloadContext={handleAssignmentReloadContext}
        />
      ) : null}
    </div>
  );
}
