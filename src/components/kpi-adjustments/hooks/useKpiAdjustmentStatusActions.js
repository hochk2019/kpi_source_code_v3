import { useCallback, useMemo } from "react";

import {
  getKpiAdjustments,
  removeKpiAdjustment,
  updateKpiAdjustmentStatus,
} from "@/lib/store.js";
import { isOwnAdjustment } from "@/components/kpi-adjustments/model/adjustmentPermissions.js";

const SELF_APPROVAL_MESSAGE = "Bạn không thể tự duyệt điểm KPI do mình tạo.";
const NO_APPROVE_PERMISSION_MESSAGE = "Bạn không có quyền duyệt điểm KPI bổ sung.";

const needsStatus = (item, status) => Boolean(item) && item.status !== status;

/**
 * Duyệt, từ chối, xóa phiếu điểm KPI +/- (đơn lẻ và hàng loạt).
 * Mọi thao tác chờ máy chủ xác nhận rồi mới cập nhật danh sách; lỗi hiện đúng câu của máy chủ.
 */
export function useKpiAdjustmentStatusActions({
  actor,
  currentUsername,
  permissions,
  selectedAdjustments,
  setAdjustments,
  toggleSelection,
  alert,
  confirm,
}) {
  const canApprove = permissions?.adjustApprove === true;
  const selected = useMemo(() => (Array.isArray(selectedAdjustments) ? selectedAdjustments : []), [selectedAdjustments]);

  const bulkApproveCount = useMemo(() => selected.filter((item) => needsStatus(item, "approved")).length, [selected]);
  const bulkRejectCount = useMemo(() => selected.filter((item) => needsStatus(item, "rejected")).length, [selected]);

  const handleDelete = useCallback(
    async (entry) => {
      if (!entry) return false;
      const confirmed = await confirm("Bạn có chắc chắn muốn xóa mục điểm KPI bổ sung này?", {
        variant: "destructive",
        confirmLabel: "Xóa",
      });
      if (!confirmed) return false;
      try {
        await removeKpiAdjustment(entry.id, { actor, permissions: permissions || {} });
        setAdjustments(getKpiAdjustments());
        return true;
      } catch (err) {
        console.error(err);
        await alert(err?.message || "Không thể xóa mục điểm KPI bổ sung. Vui lòng thử lại.");
        return false;
      }
    },
    [actor, alert, confirm, permissions, setAdjustments],
  );

  /** Trả `true` khi máy chủ đã xác nhận (nơi gọi chỉ đóng hộp thoại khi `true`). */
  const handleStatusChange = useCallback(
    async (entry, status, noteOverride = null) => {
      if (!entry) return false;
      if (!canApprove) {
        await alert(NO_APPROVE_PERMISSION_MESSAGE);
        return false;
      }
      let note = noteOverride != null ? noteOverride : "";
      if (status === "rejected" && noteOverride == null) {
        note = window.prompt("Nhập lý do từ chối (tuỳ chọn)", "") || "";
      }
      try {
        await updateKpiAdjustmentStatus(entry.id, status, { actor, note, permissions: permissions || {} });
        setAdjustments(getKpiAdjustments());
        return true;
      } catch (err) {
        console.error(err);
        await alert(err?.message || "Không thể cập nhật trạng thái. Vui lòng thử lại.");
        return false;
      }
    },
    [actor, alert, canApprove, permissions, setAdjustments],
  );

  const handleBulkStatusChange = useCallback(
    async (status) => {
      if (!canApprove) {
        await alert(NO_APPROVE_PERMISSION_MESSAGE);
        return;
      }
      const entries = selected.filter((item) => needsStatus(item, status));
      if (entries.length === 0) return;

      const actionLabel = status === "approved" ? "duyệt" : "từ chối";
      const confirmed = await confirm(
        `Bạn có chắc chắn muốn ${actionLabel} ${entries.length} mục điểm KPI bổ sung đã chọn?`,
      );
      if (!confirmed) return;

      let note = "";
      if (status === "rejected") {
        note = window.prompt("Nhập lý do từ chối cho các mục đã chọn (tuỳ chọn)", "") || "";
      }

      // Gửi tuần tự từng phiếu; phiếu lỗi giữ trạng thái cũ, vẫn được chọn và được liệt kê kèm lý do.
      const succeeded = [];
      const failed = [];
      for (const entry of entries) {
        if (isOwnAdjustment(entry, currentUsername)) {
          failed.push({ entry, reason: SELF_APPROVAL_MESSAGE });
          continue;
        }
        try {
          await updateKpiAdjustmentStatus(entry.id, status, { actor, note, permissions: permissions || {} });
          succeeded.push(entry);
        } catch (err) {
          console.error(err);
          failed.push({ entry, reason: err?.message || "Không thể cập nhật trạng thái." });
        }
      }

      setAdjustments(getKpiAdjustments());
      for (const entry of succeeded) {
        toggleSelection(entry.id, false);
      }
      const summary = `Đã ${actionLabel} ${succeeded.length}/${entries.length} phiếu.`;
      const lines = failed.map(({ entry, reason }) => `• ${entry.staffName || "Chưa rõ"} – ${entry.month || "?"}: ${reason}`);
      await alert([summary, ...lines].join("\n"));
    },
    [actor, alert, canApprove, confirm, currentUsername, permissions, selected, setAdjustments, toggleSelection],
  );

  return { bulkApproveCount, bulkRejectCount, handleDelete, handleStatusChange, handleBulkStatusChange };
}

export default useKpiAdjustmentStatusActions;
