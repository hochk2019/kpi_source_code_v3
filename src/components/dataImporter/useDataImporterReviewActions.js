import { useCallback } from "react";
import { useAppDialog } from "@/hooks/useAppDialog";
import { createDeclarationsWriteApi } from "@/lib/declarationsWriteApi.js";
import { messageForImportError } from "@/components/importWorkspace/importApiErrors";

export default function useDataImporterReviewActions({
  actor = "system",
  canReviewAlerts = false,
  mode = "source",
  selectedKeys = [],
  rawRows = [],
  ensureEditableKeys,
  keyOfRow,
  markDeclRowsReviewed,
  unmarkDeclRowsReviewed,
  fetchWithAuth,
  refreshDeclRowsFromServer,
  setSelectedKeys,
  setHasUnsaved,
  loadSavedRows,
  fetchAlerts,
}) {
  const { alert } = useAppDialog();

  const handleRefreshAlerts = useCallback(() => {
    fetchAlerts?.();
  }, [fetchAlerts]);

  // W6: chỉ gọi alerts API (server ghi); cache chỉ đổi sau khi API thành công.
  const runReviewRequest = useCallback(
    async (method, keys) => {
      try {
        const result = await createDeclarationsWriteApi(fetchWithAuth)[method](keys);
        const updated = Number(result?.updated ?? result?.result?.updated ?? 0) || 0;
        try {
          await refreshDeclRowsFromServer?.();
        } catch (refreshError) {
          console.warn("Không thể tải lại tờ khai sau khi rà soát", refreshError);
        }
        return updated;
      } catch (err) {
        await alert(messageForImportError(Number(err?.status) || 0, err?.code || "", err?.message));
        return null;
      }
    },
    [alert, fetchWithAuth, refreshDeclRowsFromServer],
  );

  const handleMarkReviewed = useCallback(async () => {
    if (!canReviewAlerts) {
      await alert("Bạn không có quyền đánh dấu đã rà soát các tờ khai.");
      return;
    }

    if (mode !== "saved") {
      await alert("Chỉ đánh dấu rà soát khi đang xem dữ liệu đã lưu.");
      return;
    }

    if (selectedKeys.length === 0) {
      await alert("Chưa chọn tờ khai để đánh dấu.");
      return;
    }

    const allowedKeys = await ensureEditableKeys?.(selectedKeys, "đánh dấu rà soát");
    if (!allowedKeys) {
      return;
    }

    const updated = await runReviewRequest("reviewDeclarations", allowedKeys);
    if (updated === null) {
      return;
    }
    if (updated === 0) {
      await alert("Các tờ khai đã được đánh dấu hoặc không tìm thấy.");
    }

    setSelectedKeys?.([]);
    setHasUnsaved?.(false);
    await loadSavedRows?.({ bypassConfirm: true });
    fetchAlerts?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    actor,
    canReviewAlerts,
    ensureEditableKeys,
    fetchAlerts,
    loadSavedRows,
    mode,
    runReviewRequest,
    selectedKeys,
    setHasUnsaved,
    setSelectedKeys,
  ]);

  const handleUnmarkReviewed = useCallback(async () => {
    if (!canReviewAlerts) {
      await alert("Bạn không có quyền bỏ đánh dấu rà soát các tờ khai.");
      return;
    }

    if (mode !== "saved") {
      await alert("Chỉ bỏ đánh dấu rà soát khi đang xem dữ liệu đã lưu.");
      return;
    }

    if (selectedKeys.length === 0) {
      await alert("Chưa chọn tờ khai để bỏ đánh dấu.");
      return;
    }

    const allowedKeys = await ensureEditableKeys?.(selectedKeys, "bỏ đánh dấu rà soát");
    if (!allowedKeys) {
      return;
    }

    const keySet = new Set(allowedKeys);
    const reviewedKeys = rawRows
      .filter((row) => row && keySet.has(keyOfRow?.(row)) && row.reviewed)
      .map((row) => keyOfRow?.(row));

    if (reviewedKeys.length === 0) {
      await alert("Các tờ khai đã chọn chưa được đánh dấu rà soát.");
      return;
    }

    const updated = await runReviewRequest("unreviewDeclarations", reviewedKeys);
    if (updated === null) {
      return;
    }
    if (updated === 0) {
      await alert("Không tìm thấy tờ khai nào để bỏ đánh dấu.");
    }

    setSelectedKeys?.([]);
    setHasUnsaved?.(false);
    await loadSavedRows?.({ bypassConfirm: true });
    fetchAlerts?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    actor,
    canReviewAlerts,
    ensureEditableKeys,
    fetchAlerts,
    keyOfRow,
    loadSavedRows,
    mode,
    rawRows,
    selectedKeys,
    setHasUnsaved,
    setSelectedKeys,
    runReviewRequest,
  ]);

  return {
    handleRefreshAlerts,
    handleMarkReviewed,
    handleUnmarkReviewed,
  };
}
