import React, { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/shared/toast";
import { createDeclarationsApi } from "./declarationsApi.js";
import AssignDialog from "./dialogs/AssignDialog.jsx";
import AgencyEditDialog from "./dialogs/AgencyEditDialog.jsx";
import ReconcileDialog from "./dialogs/ReconcileDialog.jsx";
import ConfirmDeleteDialog from "./dialogs/ConfirmDeleteDialog.jsx";
import SettleDialog from "./operator/SettleDialog.jsx";
import { OPERATOR_COPY } from "./operator/operatorCopy.js";
import { rowOperatorState } from "./operator/operatorState.js";
import { BULK, RESULT, deleteResultMessage, fillCopy, keysKeptAfterDelete } from "./declarationsCopy.js";

// Thanh hành động hàng loạt (design 7.6): hiện phía trên bảng khi có ít nhất một tờ được
// chọn và chỉ với người có quyền sửa. "Chọn tất cả … khớp bộ lọc" gọi keysOnly=1 qua
// api.getKeys với đúng bộ lọc hiện tại; tổng trên 500 thì thay nút bằng câu giới hạn
// (R6.2). Sau mỗi hành động thành công: toast câu kết quả rồi onDone — cha xoá lựa chọn
// và tải lại danh sách. Lỗi request hiện qua toast.error; lỗi trong dialog do dialog giữ.

const BULK_LIMIT = 500;
// ecus-operator-attribution design 6.3: "Xử lý lệch" khi lựa chọn có tờ lệch người làm hoặc máy chờ quy đổi;
// gồm cả các trạng thái đã chốt để đường "Bỏ quyết định đã chốt" với tới được (lỗi tìm thấy khi nghiệm thu E2).
const SETTLE_STATES = new Set(["mismatch", "pending_machine", "settled_actual", "settled_keep", "auto_split"]);

export default function DeclBulkBar({
  keys = [],
  total = 0,
  urlState,
  canEdit = false,
  canReview = false,
  api: apiProp,
  reconcileApi,
  rows = [],
  operatorApi,
  onSelectionChange = () => {},
  onDone = () => {},
}) {
  const fallbackApi = useMemo(() => createDeclarationsApi(), []);
  const api = apiProp || fallbackApi;
  const [dialog, setDialog] = useState(null); // 'staff' | 'agency' | 'reconcile' | 'delete' | null
  const [busy, setBusy] = useState("");
  const selectedRows = useMemo(() => {
    const wanted = new Set(keys);
    return (Array.isArray(rows) ? rows : []).filter((row) => wanted.has(row?.key));
  }, [keys, rows]);
  const canSettle = selectedRows.some((row) => SETTLE_STATES.has(rowOperatorState(row)));

  if ((!canEdit && !canReview) || keys.length === 0) return null;

  const count = keys.length;

  const fail = (error) => {
    toast.error(error?.message || String(error), { prefix: false });
  };

  /** Câu kết quả gán từ trả lời POST /bulk (design 7.6 + copy 7.8): luôn có phần đã gán;
   *  thêm phần giữ nguyên khi có tờ không đổi/đã rà soát; thêm phần lỗi — máy chủ chỉ liệt
   *  tối đa 20 lỗi nên tổng lỗi suy ra từ các bộ đếm. */
  const assignSentence = (answer) => {
    const changed = Number(answer?.changed) || 0;
    const unchanged = Number(answer?.unchanged) || 0;
    const locked = Number(answer?.skippedReviewed) || 0;
    const failedTotal = Math.max(0, count - changed - unchanged - locked);
    let sentence = fillCopy(RESULT.assigned, { changed });
    if (unchanged > 0 || locked > 0) sentence += fillCopy(RESULT.assignedKept, { unchanged, locked });
    if (failedTotal > 0) sentence += fillCopy(RESULT.assignedFailed, { failed: failedTotal });
    return sentence;
  };

  const selectAll = async () => {
    setBusy("selectAll");
    try {
      const result = await api.getKeys(urlState);
      onSelectionChange(Array.isArray(result?.keys) ? result.keys : []);
    } catch (error) {
      fail(error);
    } finally {
      setBusy("");
    }
  };

  const submitAssign = async (value) => {
    const answer = await api.bulk(keys, { nhan_vien: value });
    toast.success(assignSentence(answer), { prefix: false });
    onDone();
  };

  const runReview = async (undo) => {
    setBusy(undo ? "unreview" : "review");
    try {
      const answer = undo ? await api.unreview(keys) : await api.review(keys);
      const n = Number(answer?.updated) || 0;
      if (n > 0) {
        toast.success(fillCopy(undo ? RESULT.unreviewed : RESULT.reviewed, { n }), { prefix: false });
      } else {
        toast.error("Trạng thái rà soát không thay đổi. Vui lòng kiểm tra lại danh sách.", { prefix: false });
      }
      onDone();
    } catch (error) {
      fail(error);
    } finally {
      setBusy("");
    }
  };

  const submitDelete = async (reason) => {
    const response = await api.deleteRows(keys, reason);
    toast.success(deleteResultMessage(response), { prefix: false });
    const remaining = keysKeptAfterDelete(keys, response);
    if (remaining.length > 0) {
      onSelectionChange(remaining);
      onDone({ keepSelection: true });
    } else {
      onDone();
    }
  };

  const anyBusy = Boolean(busy);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-ds-border-subtle bg-ds-surface-card px-3 py-2">
      <span className="text-sm font-medium text-ds-text-primary">{fillCopy(BULK.selected, { n: count })}</span>
      {total <= BULK_LIMIT ? (
        <button
          type="button"
          onClick={selectAll}
          disabled={anyBusy}
          className="text-sm font-medium text-ds-accent-strong underline-offset-2 hover:underline disabled:opacity-50"
        >
          {fillCopy(BULK.selectAll, { total })}
        </button>
      ) : (
        <span className="text-sm text-ds-text-muted">{BULK.limit}</span>
      )}
      <span className="flex flex-wrap items-center gap-2">
        {canEdit ? (
          <>
            <Button type="button" variant="outline" size="sm" disabled={anyBusy} onClick={() => setDialog("staff")}>
              {BULK.assignStaff}
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={anyBusy || count > BULK_LIMIT} onClick={() => setDialog("agency")}>
              {BULK.assignAgency}
            </Button>
          </>
        ) : null}
        {canReview ? (
          <>
            <Button type="button" variant="outline" size="sm" disabled={anyBusy} onClick={() => runReview(false)}>
              {BULK.review}
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={anyBusy} onClick={() => runReview(true)}>
              {BULK.unreview}
            </Button>
          </>
        ) : null}
        {canEdit ? (
          <>
            <Button type="button" variant="outline" size="sm" disabled={anyBusy} onClick={() => setDialog("reconcile")}>
              {BULK.reconcile}
            </Button>
            {canSettle ? (
              <Button type="button" variant="outline" size="sm" disabled={anyBusy} onClick={() => setDialog("settle")}>
                {OPERATOR_COPY.settle.bulkButton}
              </Button>
            ) : null}
            <Button type="button" variant="outline" size="sm" disabled={anyBusy} onClick={() => setDialog("delete")}>
              {BULK.delete}
            </Button>
          </>
        ) : null}
        <Button type="button" variant="ghost" size="sm" disabled={anyBusy} onClick={() => onSelectionChange([])}>
          {BULK.clear}
        </Button>
      </span>

      <AssignDialog
        open={dialog === "staff"}
        count={count}
        onClose={() => setDialog(null)}
        onSubmit={submitAssign}
      />
      {dialog === "agency" && (
        <AgencyEditDialog
          key={JSON.stringify(keys)}
          ids={keys}
          mode="bulk"
          api={api}
          onClose={() => setDialog(null)}
          onApplied={(answer) => {
            toast.success(assignSentence(answer), { prefix: false });
            onDone();
          }}
        />
      )}
      <ReconcileDialog
        open={dialog === "reconcile"}
        keys={keys}
        api={reconcileApi}
        onClose={() => setDialog(null)}
        onApplied={() => {
          setDialog(null);
          onDone();
        }}
      />
      <SettleDialog
        open={dialog === "settle"}
        keys={keys}
        rows={selectedRows}
        api={operatorApi}
        onClose={() => setDialog(null)}
        onApplied={() => {
          setDialog(null);
          onDone();
        }}
      />
      <ConfirmDeleteDialog
        open={dialog === "delete"}
        count={count}
        onClose={() => setDialog(null)}
        onSubmit={submitDelete}
      />
    </div>
  );
}
