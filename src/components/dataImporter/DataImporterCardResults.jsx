import React from "react";

function DefaultButtonComponent({ children, ...props }) {
  return (
    <button type="button" {...props}>
      {children}
    </button>
  );
}

function DefaultDeclarationStatusDisplayComponent({ row }) {
  return <div>{row?.status || "—"}</div>;
}

export default function DataImporterCardResults({
  pageRows = [],
  hiddenColumns = new Set(),
  cardGridStyle = undefined,
  selectionEnabled = false,
  selectedKeys = [],
  updatedKeySet = new Set(),
  coMismatchKeySet = new Set(),
  duplicate11KeeperSet = new Set(),
  duplicate11DuplicatesSet = new Set(),
  rosterTeams = [],
  agencyOptions = [],
  historyEnabled = false,
  updateEnabled = false,
  deleteEnabled = false,
  buildRowState,
  onToggleSelect,
  onSelectStaff,
  onSelectTeam,
  onSelectAgency,
  onChangeLicenseCount,
  onToggleHistory,
  onSaveRowChanges,
  onDeleteSingle,
  getCoDisplay,
  getKpiDisplay,
  formatDisplayDate,
  formatHistoryTimestamp,
  humanizeDiffKey,
  declHistoryFieldLabels = {},
  ButtonComponent = DefaultButtonComponent,
  StaffComboboxComponent = null,
  TeamComboboxComponent = null,
  AgencyComboboxComponent = null,
  DeclarationStatusDisplayComponent = DefaultDeclarationStatusDisplayComponent,
}) {
  const renderButton = (buttonProps, children) => React.createElement(ButtonComponent, buttonProps, children);
  const renderStatusDisplay = (row) =>
    React.createElement(DeclarationStatusDisplayComponent, { row, withDetail: true, size: "sm" });

  return (
    <div className="grid gap-3" style={cardGridStyle}>
      {pageRows.length > 0 ? (
        pageRows.map((row, index) => {
          const state = buildRowState(row, index);
          const {
            rowKey,
            rowReadOnly,
            rowReadOnlyReason,
            rowReviewLocked,
            rowDeleted,
            rowEditable,
            canSaveRow,
            rowSaving,
            rowError,
            historyExpanded,
            historyList,
            historyCount,
          } = state;

          const hasPendingDiff = state.hasPendingDiff;
          const readOnlyLabel = rowDeleted
            ? rowReadOnlyReason || "Đã xóa mềm"
            : rowReviewLocked
              ? "Khóa rà soát"
              : rowReadOnlyReason || "Chỉ xem";
          const readOnlyStatus = rowDeleted ? "Không thể cập nhật" : "Chỉ xem";

          return (
            <div
              key={`${rowKey}_${index}`}
              className="flex flex-col gap-3 rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] p-4 shadow-sm transition hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  {!hiddenColumns.has("date") ? (
                    <div className="text-xs text-[color:var(--ds-text-secondary)]">
                      {formatDisplayDate(row.date || row.raw_date || "")}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-1 text-sm font-semibold text-[color:var(--ds-text-primary)]">
                    <span>{row.so_tk_full || row.so_tk || ""}</span>
                    {row.so_tk_suffix ? (
                      <span className="text-[10px] uppercase text-[color:var(--ds-text-muted)]">{row.so_tk_suffix}</span>
                    ) : null}
                    {hasPendingDiff && !rowReadOnly ? (
                      <span className="rounded bg-[color:var(--ds-info-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[color:var(--ds-info)]">
                        Chưa lưu
                      </span>
                    ) : null}
                    {row.reviewed ? (
                      <span className="rounded bg-[color:var(--ds-success-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[color:var(--ds-success-text)]">
                        Đã rà soát
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap gap-1 text-[10px] text-[color:var(--ds-text-secondary)]">
                    {updatedKeySet.has(rowKey) ? (
                      <span className="rounded bg-[color:var(--ds-success-soft)] px-1.5 py-0.5 font-medium text-[color:var(--ds-success-text)]">Cập nhật</span>
                    ) : null}
                    {coMismatchKeySet.has(rowKey) ? (
                      <span className="rounded bg-[color:var(--ds-warning-soft)] px-1.5 py-0.5 font-medium text-[color:var(--ds-warning-text)]">CO lệch</span>
                    ) : null}
                    {duplicate11KeeperSet.has(rowKey) ? (
                      <span className="rounded bg-[color:var(--ds-info-soft)] px-1.5 py-0.5 font-medium text-[color:var(--ds-info)]">Giữ mới nhất</span>
                    ) : null}
                    {duplicate11DuplicatesSet.has(rowKey) ? (
                      <span className="rounded bg-[color:var(--ds-warning-soft)] px-1.5 py-0.5 font-medium text-[color:var(--ds-warning-text)]">Trùng 11 số</span>
                    ) : null}
                    {row.duplicate_review_pending ? (
                      <span className="rounded bg-[color:var(--ds-destructive-soft)] px-1.5 py-0.5 font-medium text-[color:var(--ds-destructive)]">Cần xem lại</span>
                    ) : null}
                    {rowReadOnly ? (
                      <span className="rounded bg-[color:var(--ds-surface-muted)] px-1.5 py-0.5 font-medium text-[color:var(--ds-text-secondary)]">{readOnlyLabel}</span>
                    ) : null}
                  </div>

                  {!hiddenColumns.has("mst") ? (
                    <div className="text-sm text-[color:var(--ds-text-secondary)]">{row.mst || "Chưa có MST"}</div>
                  ) : null}
                </div>

                {selectionEnabled ? (
                  <label className="flex items-center gap-2 text-xs text-[color:var(--ds-text-secondary)]">
                    <input
                      type="checkbox"
                      checked={selectedKeys.includes(rowKey)}
                      onChange={() => onToggleSelect?.(row)}
                      disabled={rowReadOnly}
                    />
                    <span>Chọn</span>
                  </label>
                ) : null}
              </div>

              <div className="grid gap-2 text-sm text-[color:var(--ds-text-primary)] sm:grid-cols-2">
                {!hiddenColumns.has("company") ? (
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-secondary)]">
                      Công ty
                    </div>
                    <div>{row.cong_ty || "—"}</div>
                  </div>
                ) : null}

                {!hiddenColumns.has("type") ? (
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-secondary)]">
                      Loại hình
                    </div>
                    <div>{row.loai_hinh || "—"}</div>
                  </div>
                ) : null}

                {!hiddenColumns.has("items") ? (
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-secondary)]">
                      Mục hàng
                    </div>
                    <div>{row.muc_hang ?? "—"}</div>
                  </div>
                ) : null}

                {!hiddenColumns.has("co") ? (
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-secondary)]">
                      C/O
                    </div>
                    <div className="font-medium text-[color:var(--ds-success)]">{getCoDisplay?.(row) ?? "—"}</div>
                  </div>
                ) : null}

                {!hiddenColumns.has("staff") ? (
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-secondary)]">
                      Nhân viên
                    </div>
                    {rowReadOnly || !StaffComboboxComponent ? (
                      <div>{row.nhan_vien || "—"}</div>
                    ) : (
                      <StaffComboboxComponent
                        value={row.nhan_vien || ""}
                        teamValue={row.team || ""}
                        teams={rosterTeams}
                        onSelect={(selection) => onSelectStaff?.(rowKey, selection)}
                      />
                    )}
                  </div>
                ) : null}

                {!hiddenColumns.has("team") ? (
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-secondary)]">
                      Tổ đội
                    </div>
                    {rowReadOnly || !TeamComboboxComponent ? (
                      <div>{row.team || "—"}</div>
                    ) : (
                      <TeamComboboxComponent
                        value={row.team || ""}
                        teams={rosterTeams}
                        onSelect={({ teamName }) => onSelectTeam?.(rowKey, teamName)}
                      />
                    )}
                  </div>
                ) : null}

                {!hiddenColumns.has("agency") ? (
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-secondary)]">
                      Đại lý
                    </div>
                    {rowReadOnly || !AgencyComboboxComponent ? (
                      <div>{row.agency || row.dai_ly || "—"}</div>
                    ) : (
                      <div className="mt-1">
                        <AgencyComboboxComponent
                          value={row.agency || row.dai_ly || ""}
                          options={agencyOptions}
                          onSelect={(nextValue) => onSelectAgency?.(rowKey, nextValue)}
                          disabled={rowSaving}
                          fullWidth
                        />
                      </div>
                    )}
                  </div>
                ) : null}

                {!hiddenColumns.has("licenses") ? (
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-secondary)]">
                      Số lượng GP
                    </div>
                    {rowReadOnly ? (
                      <div>{row.licenses ?? row.so_luong_gp ?? "—"}</div>
                    ) : (
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className="mt-1 w-full rounded border px-2 py-1"
                        value={row.licenses ?? row.so_luong_gp ?? ""}
                        onChange={(event) => onChangeLicenseCount?.(rowKey, event.target.value)}
                      />
                    )}
                  </div>
                ) : null}

                {!hiddenColumns.has("kpi") ? (
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-secondary)]">
                      KPI
                    </div>
                    <div>{getKpiDisplay?.(row) ?? "-"}</div>
                  </div>
                ) : null}

                {!hiddenColumns.has("status") ? (
                  <div className="sm:col-span-2">
                    <div className="text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-secondary)]">
                      Trạng thái
                    </div>
                    {renderStatusDisplay(row)}
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[color:var(--ds-text-secondary)]">
                {historyEnabled ? (
                  renderButton(
                    {
                      type: "button",
                      size: "sm",
                      variant: historyExpanded ? "secondary" : "outline",
                      className: "text-xs",
                      onClick: () => onToggleHistory?.(rowKey),
                    },
                    <>
                      {historyExpanded ? "Thu gọn nhật ký" : "Xem nhật ký"}
                      {historyCount > 0 ? ` (${historyCount})` : ""}
                    </>,
                  )
                ) : null}

                {updateEnabled ? (
                  rowReadOnly ? (
                    <span className="text-[11px] text-[color:var(--ds-text-muted)]" title={readOnlyLabel || undefined}>
                      {readOnlyStatus}
                    </span>
                  ) : canSaveRow ? (
                    renderButton(
                      {
                        type: "button",
                        size: "sm",
                        className: "text-xs",
                        onClick: () => onSaveRowChanges?.(rowKey),
                        disabled: rowSaving,
                      },
                      rowSaving ? "Đang lưu…" : "Cập nhật",
                    )
                  ) : (
                    <span className="text-[11px] text-[color:var(--ds-text-muted)]">Đã đồng bộ</span>
                  )
                ) : null}

                {deleteEnabled && rowEditable ? (
                  renderButton(
                    {
                      type: "button",
                      size: "sm",
                      variant: "destructive",
                      className: "text-xs",
                      onClick: () => onDeleteSingle?.(row),
                    },
                    "Xóa",
                  )
                ) : null}

                {hasPendingDiff && !rowReadOnly ? (
                  <span className="rounded-full bg-[color:var(--ds-info-soft)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--ds-info)]">
                    Có chỉnh sửa chờ lưu
                  </span>
                ) : null}

                {rowError ? <span className="text-[11px] text-[color:var(--ds-destructive)]">{rowError}</span> : null}
              </div>

              {historyEnabled && historyExpanded ? (
                <div className="space-y-2 rounded border border-[color:var(--ds-callout-info-border)] bg-[color:var(--ds-info-soft)] p-3 text-xs text-[color:var(--ds-text-primary)]">
                  {historyList.length > 0 ? (
                    historyList.map((entry) => {
                      const timestampLabel = formatHistoryTimestamp?.(entry.ts);
                      const actorLabel = entry.actor || "system";

                      return (
                        <div
                          key={entry.id}
                          className="rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] p-2 shadow-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[color:var(--ds-text-secondary)]">
                            <span className="font-medium text-[color:var(--ds-text-primary)]">{timestampLabel}</span>
                            <span>{`Bởi: ${actorLabel}`}</span>
                          </div>
                          <ul className="mt-2 space-y-1">
                            {entry.changes.map((change, idx) => {
                              const label = declHistoryFieldLabels[change.field] || humanizeDiffKey?.(change.field);
                              const beforeEmpty =
                                change.before === "" || change.before === null || change.before === undefined;
                              const afterEmpty =
                                change.after === "" || change.after === null || change.after === undefined;
                              const beforeLabel = beforeEmpty ? "Trống" : change.before;
                              const afterLabel = afterEmpty ? "Trống" : change.after;
                              const beforeClass = beforeEmpty
                                ? "text-[color:var(--ds-text-muted)] italic"
                                : "text-[color:var(--ds-destructive)] line-through decoration-[color:var(--ds-destructive)]";
                              const afterClass = afterEmpty
                                ? "text-[color:var(--ds-text-secondary)] italic"
                                : "text-[color:var(--ds-success-text)] font-medium";

                              return (
                                <li key={`${entry.id}-${idx}`} className="flex flex-wrap items-start gap-2">
                                  <span className="min-w-[8rem] shrink-0 text-[color:var(--ds-text-secondary)]">
                                    {label}
                                  </span>
                                  <span className="flex flex-wrap items-center gap-1">
                                    <span className={beforeClass}>{beforeLabel}</span>
                                    <span className="text-[color:var(--ds-text-muted)]">→</span>
                                    <span className={afterClass}>{afterLabel}</span>
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded border border-dashed border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] p-3 text-center text-[color:var(--ds-text-secondary)]">
                      Chưa có nhật ký chỉnh sửa.
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          );
        })
      ) : (
        <div className="col-span-full rounded border border-dashed border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] p-6 text-center text-sm text-[color:var(--ds-text-secondary)]">
          Không có dữ liệu
        </div>
      )}
    </div>
  );
}
