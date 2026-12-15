import React from 'react';
import { Command as CommandIcon } from 'lucide-react';

import { t } from '@/lib/i18n.js';

// admin-area-upgrade E3 (design 11.2, copy 10.7): danh sach ket qua Ctrl K.
// Muc server la lien ket that (<a href> — mo dung trang qua deep-link); muc command cuc bo
// la nut bam. Khong animation class tren danh sach. Moi muc kem mot cau hint copy 10.7.

function hintForEntry(entry) {
  if (entry.type === 'server-item') {
    return t(`command.hint.${entry.kind}`);
  }
  return t('command.hint.navigation');
}

function rowClassName(active) {
  return `flex w-full items-start justify-between gap-3 rounded-xl border border-transparent px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ds-accent-ring)] ${
    active
      ? 'bg-[color:var(--ds-accent-soft)] text-[color:var(--ds-accent-strong)] shadow-sm'
      : 'text-[color:var(--ds-text-primary)] hover:bg-[color:var(--ds-surface-muted)]'
  }`;
}

function EntryBody({ icon, title, subtitle, hint }) {
  const RowIcon = icon || CommandIcon;
  return (
    <>
      <div className="flex flex-1 items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg bg-[color:var(--ds-accent-soft)] text-[color:var(--ds-accent)]">
          <RowIcon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span>
          <span className="block text-sm font-semibold leading-tight">{title}</span>
          {subtitle ? (
            <span className="mt-0.5 block text-xs text-[color:var(--ds-text-muted)]">{subtitle}</span>
          ) : null}
        </span>
      </div>
      <span className="ml-3 shrink-0 pt-1 text-xs text-[color:var(--ds-text-muted-soft)]">{hint}</span>
    </>
  );
}

function ServerItemRow({ entry, active, onHover }) {
  return (
    <a
      href={entry.href}
      onMouseEnter={onHover}
      className={rowClassName(active)}
    >
      <EntryBody
        icon={CommandIcon}
        title={entry.title}
        subtitle={entry.subtitle}
        hint={hintForEntry(entry)}
      />
    </a>
  );
}

function CommandRow({ command, active, onRun, onHover, hint }) {
  const Icon = command.icon || CommandIcon;

  if (command.href) {
    return (
      <a href={command.href} onMouseEnter={onHover} className={rowClassName(active)}>
        <EntryBody icon={Icon} title={command.label} subtitle={command.description} hint={hint} />
      </a>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onRun(command)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onRun(command);
        }
      }}
      onMouseEnter={onHover}
      className={rowClassName(active)}
    >
      <EntryBody icon={Icon} title={command.label} subtitle={command.description} hint={hint} />
    </div>
  );
}

export default function CommandCenterResultsList({
  entries,
  highlightedIndex,
  onRunEntry,
  onHoverEntry,
}) {
  const selectable = entries.filter((entry) => entry.type === 'server-item' || entry.type === 'command');
  const indexOfEntry = (entry) =>
    selectable.findIndex((item) =>
      item.type === 'server-item' ? item.id === entry.id : item.command.id === entry.command.id,
    );

  return (
    <ul className="grid gap-1">
      {entries.map((entry) => {
        if (entry.type === 'header') {
          return (
            <li
              key={entry.id}
              className="px-3 pt-4 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--ds-text-muted-soft)] first:pt-0"
            >
              {entry.title}
            </li>
          );
        }

        const entryIndex = indexOfEntry(entry);
        const active = entryIndex === highlightedIndex;

        if (entry.type === 'server-item') {
          return (
            <li key={entry.id}>
              <ServerItemRow
                entry={entry}
                active={active}
                onHover={() => onHoverEntry(entryIndex)}
              />
            </li>
          );
        }

        return (
          <li key={entry.command.id}>
            <CommandRow
              command={entry.command}
              active={active}
              onRun={() => onRunEntry(entry)}
              onHover={() => onHoverEntry(entryIndex)}
              hint={hintForEntry(entry)}
            />
          </li>
        );
      })}
    </ul>
  );
}
