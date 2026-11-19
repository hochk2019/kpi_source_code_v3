import { useCallback } from "react";
import { useAppDialog } from "@/hooks/useAppDialog";
import { messageForImportError } from "@/components/importWorkspace/importApiErrors";

export default function useDataImporterRowMutations({
  actor = "system",
  mode = "source",
  isReadOnlyForEdits = false,
  selectedKeys = [],
  editingRestrictionMessage = "",
  reviewLockMessage = "",
  ensureEditableKeys,
  ensureHardDeleteKeys,
  filterEditableKeys,
  filterHardDeleteKeys,
  isRowEditable,
  keyOfRow,
  softDeleteDeclRows,
  hardDeleteDeclRows,
  restoreDeclRows,
  refreshDeclRowsFromServer,
  pushAuditLog,
  setHasUnsaved,
  setSelectedKeys,
  loadSavedRows,
  fetchAlerts,
}) {
  const { alert, confirm } = useAppDialog();

  const refreshAfterDelete = useCallback(async () => {
    try {
      await refreshDeclRowsFromServer?.();
    } catch (refreshError) {
      console.warn("Không thể tải lại tờ khai sau khi xóa", refreshError);
    }
  }, [refreshDeclRowsFromServer]);

  const alertDeleteError = useCallback(
    (err) => alert(messageForImportError(Number(err?.status) || 0, err?.code || "", err?.message)),
    [alert],
  );

  const deleteRowsByKeys = useCallback(async (keys, { alreadyFiltered = false } = {}) => {
    if (!Array.isArray(keys) || keys.length === 0) return;

    let allowedKeys = keys;
    if (!alreadyFiltered) {
      const { allowed, blocked, reviewLocked, reviewLockedKeys } = filterEditableKeys(keys);

      if (!allowed.length) {
        if (reviewLocked > 0) {
          await alert(
            `Không thể đánh dấu xóa ${reviewLocked.toLocaleString("vi-VN")} tờ khai đã được rà soát. ${reviewLockMessage}`
          );
          pushAuditLog?.({
            actor,
            action: "decl.delete.blocked",
            detail: `Chặn đánh dấu xóa ${reviewLocked.toLocaleString("vi-VN")} tờ khai do review lock`,
            meta: { keys: reviewLockedKeys, reason: "review lock" },
          });
        } else if (blocked > 0 && editingRestrictionMessage) {
          await alert(editingRestrictionMessage);
        }
        return;
      }

      if (reviewLocked > 0) {
        await alert(
          `Đã bỏ qua ${reviewLocked.toLocaleString("vi-VN")} tờ khai đã được rà soát (không thể đánh dấu xóa).`
        );
        pushAuditLog?.({
          actor,
          action: "decl.delete.partial-blocked",
          detail: `Bỏ qua ${reviewLocked.toLocaleString("vi-VN")} tờ khai khi đánh dấu xóa do review lock`,
          meta: { keys: reviewLockedKeys, reason: "review lock" },
        });
      } else if (blocked > 0 && editingRestrictionMessage) {
        await alert(`Đã bỏ qua ${blocked} tờ khai không thuộc phạm vi của bạn khi đánh dấu xóa.`);
      }

      allowedKeys = allowed;
    }

    let result;
    try {
      result = await softDeleteDeclRows(allowedKeys, { actor });
    } catch (err) {
      await alertDeleteError(err);
      return;
    }
    const parts = [];

    if (result.deleted > 0) {
      parts.push(`Đã đánh dấu xóa ${result.deleted.toLocaleString("vi-VN")} tờ khai.`);
    }
    if (result.alreadyDeleted > 0) {
      parts.push(`Bỏ qua ${result.alreadyDeleted.toLocaleString("vi-VN")} tờ khai đã bị xóa trước đó.`);
    }
    if (result.reviewLocked > 0) {
      parts.push(`Bỏ qua ${result.reviewLocked.toLocaleString("vi-VN")} tờ khai đã được rà soát (chỉ quản trị viên được xoá).`);
    }
    if (result.missing > 0) {
      parts.push(`Không tìm thấy ${result.missing.toLocaleString("vi-VN")} tờ khai trong dữ liệu hiện tại.`);
    }

    if (parts.length > 0) {
      await alert(parts.join("\n"));
    }

    if (result.deleted > 0) {
      await refreshAfterDelete();
      setHasUnsaved(false);
      loadSavedRows?.({ bypassConfirm: true });
      fetchAlerts?.();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    actor,
    alertDeleteError,
    editingRestrictionMessage,
    fetchAlerts,
    filterEditableKeys,
    loadSavedRows,
    pushAuditLog,
    refreshAfterDelete,
    reviewLockMessage,
    setHasUnsaved,
    softDeleteDeclRows,
  ]);

  const hardDeleteRowsByKeys = useCallback(async (keys, { alreadyFiltered = false } = {}) => {
    if (!Array.isArray(keys) || keys.length === 0) return;

    let allowedKeys = keys;
    if (!alreadyFiltered) {
      const { allowed, blocked, reviewLocked, reviewLockedKeys } = filterHardDeleteKeys(keys);

      if (!allowed.length) {
        if (reviewLocked > 0) {
          await alert(
            `Không thể xóa vĩnh viễn ${reviewLocked.toLocaleString("vi-VN")} tờ khai đã được rà soát. ${reviewLockMessage}`
          );
          pushAuditLog?.({
            actor,
            action: "decl.delete.hard.blocked",
            detail: `Chặn xóa vĩnh viễn ${reviewLocked.toLocaleString("vi-VN")} tờ khai do review lock`,
            meta: { keys: reviewLockedKeys, reason: "review lock" },
          });
        } else if (blocked > 0 && editingRestrictionMessage) {
          await alert(editingRestrictionMessage);
        }
        return;
      }

      if (reviewLocked > 0) {
        await alert(
          `Đã bỏ qua ${reviewLocked.toLocaleString("vi-VN")} tờ khai đã được rà soát (không thể xóa vĩnh viễn).`
        );
        pushAuditLog?.({
          actor,
          action: "decl.delete.hard.partial-blocked",
          detail: `Bỏ qua ${reviewLocked.toLocaleString("vi-VN")} tờ khai khi xóa vĩnh viễn do review lock`,
          meta: { keys: reviewLockedKeys, reason: "review lock" },
        });
      } else if (blocked > 0 && editingRestrictionMessage) {
        await alert(`Đã bỏ qua ${blocked} tờ khai không thuộc phạm vi của bạn khi xóa vĩnh viễn.`);
      }

      allowedKeys = allowed;
    }

    let result;
    try {
      result = await hardDeleteDeclRows(allowedKeys, { actor });
    } catch (err) {
      await alertDeleteError(err);
      return;
    }
    const parts = [];

    if (result.removed > 0) {
      parts.push(`Đã xóa vĩnh viễn ${result.removed.toLocaleString("vi-VN")} tờ khai.`);
    }
    if (result.reviewLocked > 0) {
      parts.push(`Bỏ qua ${result.reviewLocked.toLocaleString("vi-VN")} tờ khai đã được rà soát (chỉ quản trị viên được xoá vĩnh viễn).`);
    }
    if (result.missing > 0) {
      parts.push(`Không tìm thấy ${result.missing.toLocaleString("vi-VN")} tờ khai trong dữ liệu hiện tại.`);
    }

    if (parts.length > 0) {
      await alert(parts.join("\n"));
    }

    if (result.removed > 0) {
      const removedSet = new Set(result.keys);
      await refreshAfterDelete();
      setHasUnsaved(false);
      setSelectedKeys((prev) => prev.filter((key) => !removedSet.has(key)));
      loadSavedRows?.({ bypassConfirm: true });
      fetchAlerts?.();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    actor,
    alertDeleteError,
    editingRestrictionMessage,
    fetchAlerts,
    filterHardDeleteKeys,
    hardDeleteDeclRows,
    loadSavedRows,
    pushAuditLog,
    refreshAfterDelete,
    reviewLockMessage,
    setHasUnsaved,
    setSelectedKeys,
  ]);

  const handleDeleteSelected = useCallback(async () => {
    if (isReadOnlyForEdits) {
      await alert("Bạn không có quyền đánh dấu xóa tờ khai.");
      return;
    }

    if (mode !== "saved") {
      await alert("Chỉ có thể đánh dấu xóa khi đang xem dữ liệu đã lưu.");
      return;
    }

    if (selectedKeys.length === 0) {
      await alert("Chưa chọn tờ khai để đánh dấu xóa.");
      return;
    }

    const allowedKeys = await ensureEditableKeys(selectedKeys, "đánh dấu xóa");
    if (!allowedKeys) {
      return;
    }

    if (!await confirm(`Bạn chắc chắn muốn đánh dấu xóa ${allowedKeys.length} tờ khai đã chọn?`, { variant: "destructive", confirmLabel: "Xóa" })) {
      return;
    }

    deleteRowsByKeys(allowedKeys, { alreadyFiltered: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    deleteRowsByKeys,
    ensureEditableKeys,
    isReadOnlyForEdits,
    mode,
    selectedKeys,
  ]);

  const handleHardDeleteSelected = useCallback(async () => {
    if (isReadOnlyForEdits) {
      await alert("Bạn không có quyền xóa vĩnh viễn tờ khai.");
      return;
    }

    if (mode !== "saved") {
      await alert("Chỉ có thể xóa vĩnh viễn khi đang xem dữ liệu đã lưu.");
      return;
    }

    if (selectedKeys.length === 0) {
      await alert("Chưa chọn tờ khai để xóa vĩnh viễn.");
      return;
    }

    const allowedKeys = await ensureHardDeleteKeys(selectedKeys, "xóa vĩnh viễn");
    if (!allowedKeys) {
      return;
    }

    if (
      !await confirm(
        `Bạn chắc chắn muốn xóa vĩnh viễn ${allowedKeys.length.toLocaleString("vi-VN")} tờ khai đã chọn? Hành động không thể khôi phục.`,
        { variant: "destructive", confirmLabel: "Xóa" }
      )
    ) {
      return;
    }

    hardDeleteRowsByKeys(allowedKeys, { alreadyFiltered: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ensureHardDeleteKeys,
    hardDeleteRowsByKeys,
    isReadOnlyForEdits,
    mode,
    selectedKeys,
  ]);

  const handleDeleteSingle = useCallback(async (row) => {
    if (isReadOnlyForEdits) {
      await alert("Bạn không có quyền đánh dấu xóa tờ khai.");
      return;
    }

    if (mode !== "saved") {
      await alert("Chỉ có thể đánh dấu xóa khi đang xem dữ liệu đã lưu.");
      return;
    }

    if (row?.reviewed) {
      await alert(reviewLockMessage || "Tờ khai đã được rà soát, không thể chỉnh sửa.");
      return;
    }

    if (!isRowEditable(row)) {
      if (editingRestrictionMessage) {
        await alert(editingRestrictionMessage);
      }
      return;
    }

    if (!await confirm("Đánh dấu xóa tờ khai này?", { variant: "destructive", confirmLabel: "Xóa" })) return;
    deleteRowsByKeys([keyOfRow(row)], { alreadyFiltered: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    deleteRowsByKeys,
    editingRestrictionMessage,
    isReadOnlyForEdits,
    isRowEditable,
    keyOfRow,
    mode,
    reviewLockMessage,
  ]);

  const handleHardDeleteSingle = useCallback(async (row) => {
    if (isReadOnlyForEdits) {
      await alert("Bạn không có quyền xóa vĩnh viễn tờ khai.");
      return;
    }

    if (mode !== "saved") {
      await alert("Chỉ có thể xóa vĩnh viễn khi đang xem dữ liệu đã lưu.");
      return;
    }

    if (!row) {
      return;
    }

    const allowedKeys = await ensureHardDeleteKeys([keyOfRow(row)], "xóa vĩnh viễn");
    if (!allowedKeys) {
      return;
    }

    if (!await confirm("Bạn chắc chắn muốn xóa vĩnh viễn tờ khai này? Hành động không thể khôi phục.", { variant: "destructive", confirmLabel: "Xóa" })) {
      return;
    }

    hardDeleteRowsByKeys(allowedKeys, { alreadyFiltered: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ensureHardDeleteKeys,
    hardDeleteRowsByKeys,
    isReadOnlyForEdits,
    keyOfRow,
    mode,
  ]);

  const handleRestoreSingle = useCallback(async (row) => {
    if (isReadOnlyForEdits) {
      await alert("Bạn không có quyền khôi phục tờ khai.");
      return;
    }

    if (mode !== "saved") {
      await alert("Chỉ có thể khôi phục khi đang xem dữ liệu đã lưu.");
      return;
    }

    if (!row) {
      return;
    }

    const key = keyOfRow(row);
    let result;
    try {
      result = await restoreDeclRows([key], {
        actor,
        detail: "Khôi phục tờ khai bị xóa mềm từ giao diện Import Data",
      });
    } catch (err) {
      await alertDeleteError(err);
      return;
    }

    if (result.restored > 0) {
      await alert("Đã khôi phục 1 tờ khai.");
      await refreshAfterDelete();
      setHasUnsaved(false);
      loadSavedRows?.({ bypassConfirm: true });
      fetchAlerts?.();
      return;
    }

    if (result.skipped > 0) {
      await alert("Tờ khai đã ở trạng thái hoạt động.");
      return;
    }

    if (Array.isArray(result.failedKeys) && result.failedKeys.length > 0) {
      const reason = result.failedKeys[0]?.reason;
      if (reason === "review-locked") {
        await alert(`Không thể khôi phục tờ khai do đã bị khóa rà soát. ${reviewLockMessage}`);
      } else {
        await alert("Không thể khôi phục tờ khai. Vui lòng thử lại.");
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    actor,
    alertDeleteError,
    fetchAlerts,
    isReadOnlyForEdits,
    keyOfRow,
    loadSavedRows,
    mode,
    restoreDeclRows,
    reviewLockMessage,
    setHasUnsaved,
  ]);

  return {
    deleteRowsByKeys,
    hardDeleteRowsByKeys,
    handleDeleteSelected,
    handleHardDeleteSelected,
    handleDeleteSingle,
    handleHardDeleteSingle,
    handleRestoreSingle,
  };
}
