import React from 'react';
import { rowReconcileState } from './reconcileState.js';
import { RECONCILE_COPY } from './reconcileCopy.js';

const BASE = 'inline-flex items-center gap-1 whitespace-nowrap text-xs leading-5';

/**
 * Nhãn trạng thái đối chiếu giấy phép của một dòng tờ khai.
 * - stale: nổi bật bằng màu cảnh báo (cần hành động).
 * - current/frozen/manual: chữ mờ, không nền — trạng thái ổn.
 * - none: gạch ngang, có aria-label.
 * - Dòng không mang dữ liệu đối chiếu (SQLite mode): không render gì.
 */
export default function ReconcileStateBadge({ row, activeRule }) {
  const state = rowReconcileState(row, activeRule);
  if (!state) {
    return null;
  }
  const copy = RECONCILE_COPY.states[state];
  if (!copy) {
    return null;
  }

  if (state === 'stale') {
    return (
      <span
        className={`${BASE} rounded-full bg-[color:var(--ds-warning-soft)] px-2 py-0.5 font-medium text-[color:var(--ds-warning-text)]`}
      >
        {copy.text}
      </span>
    );
  }

  if (state === 'none') {
    return (
      <span className={`${BASE} text-[color:var(--ds-text-muted)]`} aria-label={copy.ariaLabel}>
        {copy.text}
      </span>
    );
  }

  if (state === 'manual') {
    return (
      <span className={`${BASE} text-[color:var(--ds-text-muted)]`} title={copy.title}>
        {copy.text}
        <span className="rounded-full border border-[color:var(--ds-border-subtle)] px-1.5 text-[10px] leading-4">
          {copy.small}
        </span>
      </span>
    );
  }

  return (
    <span className={`${BASE} text-[color:var(--ds-text-muted)]`} title={copy.title}>
      {copy.text}
    </span>
  );
}
