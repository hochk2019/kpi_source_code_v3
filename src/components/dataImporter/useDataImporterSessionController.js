import { useCallback, useEffect, useState } from "react";

import {
  getDeclHistoryForRow,
  getDeclRows,
  getHQAgencies,
  mapMemberNamesToTeams,
  normalizeName,
  normalizeStr,
  parseAgencyList,
  previewDeclRows,
  refreshDeclRowsFromServer,
  sortDeclRows,
  getTeamRoster,
} from "@/lib/store.js";
import {
  getSyncStatus,
  STORAGE_LIMIT_ERROR_MESSAGE,
  subscribeSyncStatus,
} from "@/lib/storageClient.js";
import { loadRules } from "@/lib/rules.js";
import { fetchWithAuth } from "@/auth/localAuth.js";
import useFilterPresets from "@/hooks/useFilterPresets.js";
import { toast } from "@/shared/toast.js";
import { filterDeclRows } from "../../../packages/domain/src/declSearch.js";
import { formatDateRangeLabel, formatDisplayDate, formatDateTime } from "../../../packages/domain/src/format.js";
import useDataImporterActionGuards from "@/components/dataImporter/useDataImporterActionGuards.js";
import buildDataImporterSessionControllerResult from "@/components/dataImporter/buildDataImporterSessionControllerResult.js";
import useDataImporterColumnConfig from "@/components/dataImporter/useDataImporterColumnConfig.jsx";
import useDataImporterDisplayPreferences from "@/components/dataImporter/useDataImporterDisplayPreferences.js";
import useDataImporterEditAccess from "@/components/dataImporter/useDataImporterEditAccess.js";
import useDataImporterFilterPresets from "@/components/dataImporter/useDataImporterFilterPresets.js";
import useDataImporterImportPreview from "@/components/dataImporter/useDataImporterImportPreview.js";
import useDataImporterLicenseSummary from "@/components/dataImporter/useDataImporterLicenseSummary.js";
import useDataImporterListPreferences from "@/components/dataImporter/useDataImporterListPreferences.js";
import useDataImporterRowHistory from "@/components/dataImporter/useDataImporterRowHistory.js";
import { extractDataImporterErrorMessage } from "@/components/dataImporter/dataImporterResponseErrors.js";
import useDataImporterSessionFilters from "@/components/dataImporter/useDataImporterSessionFilters.js";
import useDataImporterSessionSyncBundle from "@/components/dataImporter/useDataImporterSessionSyncBundle.js";
import useDataImporterSyncStatusToast from "@/components/dataImporter/useDataImporterSyncStatusToast.js";
import { buildRosterTeams } from "@/components/dataImporter/dataImporterRowUtils.js";
import {
  CARD_GRID_COLUMN_OPTIONS,
  CO_FILTER_OPTIONS,
  DATE_RANGE_PRESETS,
  DEFAULT_CARD_GRID_COLUMNS,
  DEFAULT_PAGE_SIZE,
  FILTER_PRESET_SCOPE,
  SERVER_SEARCH_MAX_PAGE_SIZE,
  SERVER_SEARCH_THRESHOLD,
  VIEW_MODES,
} from "@/components/dataImporter/dataImporterConfig.js";
import { ensureCOFields, ensureLicenseFields } from "@/components/dataImporter/dataImporterLicenseUtils.js";

export default function useDataImporterSessionController({
  currentUser,
  canEdit,
  canImportUpload,
  canManageSync,
  canManageAlerts,
  allowAdminUploadOverride,
  mainSearchHelpTextId,
  fileRef,
  rawRows,
  setRawRows,
  showDeletedRows,
  setShowDeletedRows,
  query,
  setQuery,
  quickMST,
  setQuickMST,
  quickCompany,
  setQuickCompany,
  statusFilters,
  setStatusFilters,
  setPage,
  mode,
  setMode,
  setSelectedFile,
  previewSource,
  setPreviewSource,
  syncPreviewMeta,
  setSyncPreviewMeta,
  selectedKeys,
  setSelectedKeys,
  hasUnsaved,
  setHasUnsaved,
  updateBaselineSnapshot,
  keyOfRow,
}) {
  const actor = currentUser?.username || "guest";
  // Tài khoản khách (public viewer): chỉ đọc — tắt các đường dữ liệu riêng/đòi quyền.
  const isViewer = currentUser?.role === "viewer";
  const {
    pageSize,
    setPageSize,
    pageSizeMode,
    setPageSizeMode,
    pageSizeCustomInput,
    setPageSizeCustomInput,
    viewMode,
    setViewMode,
    freezeColumnsEnabled,
    setFreezeColumnsEnabled,
    cardGridColumns,
    setCardGridColumns,
  } = useDataImporterDisplayPreferences();

  useDataImporterSyncStatusToast({
    getSyncStatus,
    subscribeSyncStatus,
    storageLimitErrorMessage: STORAGE_LIMIT_ERROR_MESSAGE,
    notifyError: toast.error,
  });

  const {
    presets: savedPresets,
    loading: presetLoading,
    error: presetError,
    clearError: clearPresetError,
    refresh: refreshPresetList,
    createPreset: createFilterPreset,
    updatePreset: updateFilterPreset,
    deletePreset: deleteFilterPreset,
  } = useFilterPresets(FILTER_PRESET_SCOPE, { enabled: !isViewer });

  const [datePreset, setDatePreset] = useState("none");
  const [filterNoStaff, setFilterNoStaff] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("noStaff") === "1",
  );
  const [filterNoTeam, setFilterNoTeam] = useState(false);
  const [filterNeedsReconcile, setFilterNeedsReconcile] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("needsReconcile") === "1",
  );
  const [filterDuplicate11, setFilterDuplicate11] = useState(false);
  const [coFilterMode, setCoFilterMode] = useState("all");
  const [coFilterMin, setCoFilterMin] = useState(5);
  const [searchRange, setSearchRange] = useState({ from: "", to: "" });
  const [rules, setRules] = useState(() => loadRules());
  const [rowSaveStatus, setRowSaveStatus] = useState({});

  // Ghi lọc "Cần đối chiếu lại" lên URL để tải lại trang vẫn giữ lọc (R5.1, nghiệm thu E2).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const onUrl = url.searchParams.get("needsReconcile") === "1";
    if (filterNeedsReconcile === onUrl) return;
    if (filterNeedsReconcile) {
      url.searchParams.set("needsReconcile", "1");
    } else {
      url.searchParams.delete("needsReconcile");
    }
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, [filterNeedsReconcile]);

  const {
    rowHistoryExpanded,
    rowHistoryEntries,
    setRowHistoryExpanded,
    setRowHistoryEntries,
    refreshRowHistory,
    handleToggleHistory,
  } = useDataImporterRowHistory({
    getDeclHistoryForRow,
  });

  const isReadOnlyForEdits = !canEdit;
  const canReviewAlerts = canEdit || canManageAlerts;
  const canViewSavedRows = canEdit || canManageAlerts || canManageSync || canImportUpload;

  const {
    agencyOptions,
    blockedEditNoticeRef,
    canAutoReconcile,
    editingRestrictionMessage,
    isAdminRole,
    isRowEditable,
    memberTeamMap,
    rosterTeams,
    sanitizeRowUpdates,
  } = useDataImporterEditAccess({
    currentUser,
    canEdit,
    rawRows,
    getTeamRoster,
    buildRosterTeams,
    mapMemberNamesToTeams,
    getHQAgencies,
    parseAgencyList,
    normalizeStr,
    normalizeName,
  });

  const {
    columnWidths,
    columnConfigOpen,
    columnDraftHidden,
    columnDraftError,
    columnHiddenSet,
    totalBaseColumns,
    totalConfigColumns,
    visibleColumnCount,
    setColumnConfigOpen,
    setColumnDraftHidden,
    setColumnDraftError,
    registerHeaderRef,
    renderResizeHandle,
    handleToggleColumnDraft,
    handleApplyColumnConfig,
    handleResetColumnConfig,
  } = useDataImporterColumnConfig({
    actor,
    isAdminRole,
  });

  const reviewLockMessage =
    "Tờ khai đã được rà soát. Chỉ quản trị viên mới có thể chỉnh sửa hoặc xóa.";

  const isRowReviewLocked = useCallback(
    (row) => !!(row && typeof row === "object" && row.reviewed) && !isAdminRole,
    [isAdminRole],
  );

  const {
    deletedRowCount,
    baseFilterInputs,
    normalizedFilters,
    deletedDialogOpen,
    hardDeletedLoading,
    hardDeletedError,
    deletedEntries,
    softDeletedCount,
    hardDeletedCount,
    deletedTotalCount,
    deletedRangeLabel,
    openDeletedDialog,
    handleDeletedDialogOpenChange,
    handleHardDeletedRetry,
    shouldUseServerSearch,
    pageResetKey,
    queryFilterControlsProps,
  } = useDataImporterSessionFilters({
    rawRows,
    mode,
    pageSize,
    query,
    quickMST,
    quickCompany,
    statusFilters,
    searchRange,
    filterNoStaff,
    filterNoTeam,
    filterNeedsReconcile,
    filterDuplicate11,
    coFilterMode,
    coFilterMin,
    showDeletedRows,
    fetchWithAuth,
    filterDeclRows,
    keyOfRow,
    extractErrorMessage: extractDataImporterErrorMessage,
    formatDateTime,
    formatDisplayDate,
    formatDateRangeLabel,
    mainSearchHelpTextId,
    datePreset,
    setQuery,
    setPage,
    setDatePreset,
    setSearchRange,
    setFilterNoStaff,
    setFilterNoTeam,
    setFilterNeedsReconcile,
    setCoFilterMode,
    setCoFilterMin,
  });

  const { effectivePreviewRows, canUploadFiles, importPreview } =
    useDataImporterImportPreview({
      rawRows,
      mode,
      previewSource,
      actor,
      canImportUpload,
      allowAdminUploadOverride,
      isAdminRole,
      syncPreviewMeta,
      previewDeclRows,
    });
  const {
    handleOpenColumnConfig,
    handleToolbarViewModeChange,
    handleToolbarFreezeColumnsEnabledChange,
    handleToolbarCardGridColumnsChange,
    handleToolbarPageSizeSelect,
    handleToolbarPageSizeCustomInput,
    handleToolbarToggleShowDeletedRows,
  } = useDataImporterListPreferences({
    columnHiddenSet,
    pageSize,
    defaultPageSize: DEFAULT_PAGE_SIZE,
    maxPageSize: SERVER_SEARCH_MAX_PAGE_SIZE,
    viewModes: VIEW_MODES,
    cardGridColumnOptions: CARD_GRID_COLUMN_OPTIONS,
    defaultCardGridColumns: DEFAULT_CARD_GRID_COLUMNS,
    setColumnDraftHidden,
    setColumnDraftError,
    setColumnConfigOpen,
    setPageSizeMode,
    setPageSizeCustomInput,
    setPage,
    setPageSize,
    setViewMode,
    setFreezeColumnsEnabled,
    setCardGridColumns,
    setShowDeletedRows,
  });

  const { filterEditableKeys, filterHardDeleteKeys, ensureEditableKeys, ensureHardDeleteKeys } =
    useDataImporterActionGuards({
      rawRows,
      keyOfRow,
      isRowEditable,
      isRowReviewLocked,
      editingRestrictionMessage,
      reviewLockMessage,
    });
  const {
    selectedPresetId,
    appliedPreset,
    appliedPresetUpdatedAt,
    presetSaving,
    presetBusy,
    handleSelectPreset,
    handleApplySelectedPreset,
    handleSavePresetAsNew,
    handleOverwriteSelectedPreset,
    handleDeleteSelectedPreset,
    handleRefreshPresetList,
  } = useDataImporterFilterPresets({
    savedPresets,
    presetLoading,
    clearError: clearPresetError,
    refreshPresetList,
    createFilterPreset,
    updateFilterPreset,
    deleteFilterPreset,
    datePreset,
    query,
    quickMST,
    quickCompany,
    statusFilters,
    searchRange,
    filterNoStaff,
    filterNoTeam,
    filterNeedsReconcile,
    filterDuplicate11,
    coFilterMode,
    coFilterMin,
    setDatePreset,
    setQuery,
    setQuickMST,
    setQuickCompany,
    setStatusFilters,
    setSearchRange,
    setFilterNoStaff,
    setFilterNoTeam,
    setFilterNeedsReconcile,
    setFilterDuplicate11,
    setCoFilterMode,
    setCoFilterMin,
    setPage,
  });
  const {
    licenseExcludeSet,
    licenseAgencyExcludeMap,
    getLicenseExcludeSetForRow,
    summarizeLicenseSnapshot,
  } = useDataImporterLicenseSummary({ rules });
  const {
    coMismatchKeySet,
    handleRefreshCoDiscrepancy,
    loadSavedRows,
    syncConfig,
    alertSummary,
    alertLoading,
    fetchSyncConfig,
    fetchAlerts,
    handleRefreshAlerts,
    handleMarkReviewed,
    handleUnmarkReviewed,
    alertEntries,
    outstandingAlerts,
    summaryCards,
    lastAlertEvaluated,
    syncLastRunLabel,
    lastSyncSummary,
    lastSyncRangeLabel,
    lastSyncRunAtLabel,
  } = useDataImporterSessionSyncBundle({
    actor,
    activeRules: rules,
    canReviewAlerts,
    canManageSync,
    hasUnsaved,
    mode,
    rawRows,
    selectedKeys,
    showDeletedRows,
    fileRef,
    loadRules,
    getDeclRows,
    sortDeclRows,
    ensureLicenseFields,
    ensureCOFields,
    updateBaselineSnapshot,
    setRules,
    setRawRows,
    setRowSaveStatus,
    setRowHistoryExpanded,
    setRowHistoryEntries,
    setMode,
    setPage,
    setQuery,
    setSelectedFile,
    setPreviewSource,
    setSyncPreviewMeta,
    setFilterNoStaff,
    setFilterNoTeam,
    setFilterNeedsReconcile,
    setFilterDuplicate11,
    setCoFilterMode,
    setCoFilterMin,
    setSelectedKeys,
    setHasUnsaved,
    fetchWithAuth,
    refreshDeclRowsFromServer,
    ensureEditableKeys,
    keyOfRow,
    formatDateRangeLabel,
    formatDisplayDate,
  });

  return buildDataImporterSessionControllerResult({
    identity: {
      actor,
      rules,
      setRules,
    },
    rowHistory: {
      rowSaveStatus,
      setRowSaveStatus,
      rowHistoryExpanded,
      rowHistoryEntries,
      setRowHistoryExpanded,
      setRowHistoryEntries,
      refreshRowHistory,
      handleToggleHistory,
    },
    access: {
      isReadOnlyForEdits,
      canReviewAlerts,
      canViewSavedRows,
      agencyOptions,
      blockedEditNoticeRef,
      canAutoReconcile,
      editingRestrictionMessage,
      isAdminRole,
      isRowEditable,
      memberTeamMap,
      rosterTeams,
      sanitizeRowUpdates,
      reviewLockMessage,
      isRowReviewLocked,
    },
    columnConfig: {
      columnWidths,
      columnConfigOpen,
      columnDraftHidden,
      columnDraftError,
      columnHiddenSet,
      totalBaseColumns,
      totalConfigColumns,
      visibleColumnCount,
      setColumnConfigOpen,
      setColumnDraftHidden,
      setColumnDraftError,
      registerHeaderRef,
      renderResizeHandle,
      handleToggleColumnDraft,
      handleApplyColumnConfig,
      handleResetColumnConfig,
    },
    filters: {
      filterDuplicate11,
      setFilterDuplicate11,
      deletedRowCount,
      baseFilterInputs,
      normalizedFilters,
      deletedDialogOpen,
      hardDeletedLoading,
      hardDeletedError,
      deletedEntries,
      softDeletedCount,
      hardDeletedCount,
      deletedTotalCount,
      deletedRangeLabel,
      openDeletedDialog,
      handleDeletedDialogOpenChange,
      handleHardDeletedRetry,
      shouldUseServerSearch,
      pageResetKey,
    },
    preview: {
      effectivePreviewRows,
      canUploadFiles,
      importPreview,
    },
    listPreferences: {
      pageSize,
      setPageSize,
      pageSizeMode,
      setPageSizeMode,
      pageSizeCustomInput,
      setPageSizeCustomInput,
      viewMode,
      setViewMode,
      freezeColumnsEnabled,
      setFreezeColumnsEnabled,
      cardGridColumns,
      setCardGridColumns,
      handleOpenColumnConfig,
      handleToolbarViewModeChange,
      handleToolbarFreezeColumnsEnabledChange,
      handleToolbarCardGridColumnsChange,
      handleToolbarPageSizeSelect,
      handleToolbarPageSizeCustomInput,
      handleToolbarToggleShowDeletedRows,
    },
    actionGuards: {
      filterEditableKeys,
      filterHardDeleteKeys,
      ensureEditableKeys,
      ensureHardDeleteKeys,
    },
    presets: {
      selectedPresetId,
      appliedPreset,
      appliedPresetUpdatedAt,
      presetSaving,
      presetBusy,
      savedPresets,
      presetLoading,
      presetError,
      clearPresetError,
      handleSelectPreset,
      handleApplySelectedPreset,
      handleSavePresetAsNew,
      handleOverwriteSelectedPreset,
      handleDeleteSelectedPreset,
      handleRefreshPresetList,
    },
    license: {
      licenseExcludeSet,
      licenseAgencyExcludeMap,
      getLicenseExcludeSetForRow,
      summarizeLicenseSnapshot,
    },
    sync: {
      handleRefreshCoDiscrepancy,
      coMismatchKeySet,
      loadSavedRows,
      syncConfig,
      alertSummary,
      alertLoading,
      fetchSyncConfig,
      fetchAlerts,
      handleRefreshAlerts,
      handleMarkReviewed,
      handleUnmarkReviewed,
      alertEntries,
      outstandingAlerts,
      summaryCards,
      lastAlertEvaluated,
      syncLastRunLabel,
      lastSyncSummary,
      lastSyncRangeLabel,
      lastSyncRunAtLabel,
    },
    queryFilters: {
      queryFilterControlsProps,
    },
  });
}
