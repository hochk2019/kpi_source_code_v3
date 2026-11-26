import React from "react";

import { BulkActionBar } from "@/components/designSystem/primitives.jsx";

/**
 * Thanh thao tác hàng loạt — chỉ hiện khi có dòng được chọn.
 * "Chọn tất cả kết quả lọc" nằm ở chân bảng (DataImporterResultsFooter).
 */
export default function DataImporterSelectionActions({
  selectedCount = 0,
  filteredKeysLength = 0,
  filteredSelected: _filteredSelected = false,
  shouldUseServerSearch: _shouldUseServerSearch = false,
  canReview = false,
  canUnreview = false,
  canEdit = false,
  canDelete = false,
  onSelectFiltered: _onSelectFiltered,
  onMarkReviewed,
  onUnmarkReviewed,
  onDeleteSelected,
  onHardDeleteSelected,
  onApplyLicenseExclusion,
  onExportSelected,
  onClearSelection,
}) {
  const actions = [
    {
      id: "reviewed",
      label: "Đánh dấu đã rà soát",
      variant: "primary",
      onClick: onMarkReviewed,
      disabled: !canReview,
    },
    {
      id: "unreviewed",
      label: "Bỏ đánh dấu đã rà soát",
      variant: "secondary",
      onClick: onUnmarkReviewed,
      disabled: !canUnreview,
    },
    {
      id: "license-check",
      label: "Đối chiếu giấy phép",
      variant: "secondary",
      onClick: onApplyLicenseExclusion,
      disabled: selectedCount === 0,
      disabledReason: "Đối chiếu lại giấy phép theo bộ quy tắc và loại bỏ mã bị loại trừ",
    },
    {
      id: "export",
      label: "Xuất Excel",
      variant: "secondary",
      onClick: onExportSelected,
      disabled: selectedCount === 0,
      disabledReason: "Xuất Excel danh sách tờ khai đã chọn",
    },
  ];
  if (canEdit) {
    actions.push(
      {
        id: "mark-deleted",
        label: "Đánh dấu xóa",
        variant: "destructive",
        onClick: onDeleteSelected,
        disabled: !canDelete,
      },
      {
        id: "hard-delete",
        label: "Xóa vĩnh viễn",
        variant: "destructive",
        onClick: onHardDeleteSelected,
        disabled: !canDelete,
      },
    );
  }
  return (
    <BulkActionBar
      selectedCount={selectedCount}
      totalCount={filteredKeysLength || undefined}
      actions={actions}
      onClear={onClearSelection}
    />
  );
}
