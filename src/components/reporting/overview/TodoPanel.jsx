import React from "react";

const TONE_STYLES = {
  amber: {
    badge: "bg-[color:var(--ds-warning-soft)] text-[color:var(--ds-warning-text)]",
  },
  red: {
    badge: "bg-[color:var(--ds-destructive-soft)] text-[color:var(--ds-destructive)]",
  },
  blue: {
    badge: "bg-[color:var(--ds-info-soft)] text-[color:var(--ds-info)]",
  },
};

/**
 * "Việc cần xử lý" — up to 5 rows: count badge, text, optional action link (real <a href>).
 * All zero (or nothing actionable) shows the empty state. Rows are produced by
 * the pure buildTodoRows; the panel only renders them.
 */
export function TodoPanel({ rows = [] }) {
  return (
    <section
      aria-label="Việc cần xử lý"
      className="rounded-[8px] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3"
    >
      <h2
        className="mb-2 text-sm font-semibold text-[color:var(--ds-text-primary)]"
        style={{ fontFamily: "var(--font-display)" }}
      >
        Việc cần xử lý
      </h2>
      {rows.length === 0 ? (
        <p className="py-3 text-center text-xs text-[color:var(--ds-text-secondary)]">Không có việc tồn</p>
      ) : (
        <ul className="divide-y divide-[color:var(--ds-border-subtle)]">
          {rows.map((row) => {
            const tone = TONE_STYLES[row.tone] || TONE_STYLES.amber;
            return (
              <li key={row.id} className="flex items-center gap-2 py-1.5" data-testid={`todo-row-${row.id}`}>
                <span
                  className={`inline-flex min-w-[28px] items-center justify-center rounded-[5px] px-1.5 py-0.5 text-xs font-semibold tabular-nums ${tone.badge}`}
                >
                  {row.count}
                </span>
                <span className="min-w-0 flex-1 truncate text-xs text-[color:var(--ds-text-primary)]">{row.text}</span>
                {row.linkLabel && row.href ? (
                  <a
                    href={row.href}
                    className="inline-flex min-h-[24px] shrink-0 items-center rounded-[5px] px-1.5 text-xs font-medium text-[color:var(--ds-accent)] hover:bg-[color:var(--ds-accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ds-accent)]"
                  >
                    {row.linkLabel}
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
