import React, { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { RULE_SET_LIST } from "@/components/rules-editor/rulesEditorCopy.js";

// Màn hẹp (dưới 640px, tức 390px trong bảng test) thì danh sách thu thành một ô chọn.
function useNarrowScreen() {
  const [narrow, setNarrow] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches
  );
  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const onChange = (event) => setNarrow(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return narrow;
}

export default function RuleSetList({
  collection,
  activeTab,
  unsaved,
  isReadOnly,
  isDefaultRule,
  onSelectTab,
  onAddRule,
  onSetDefault,
  onSetDefaultButton,
}) {
  const narrow = useNarrowScreen();

  if (narrow) {
    return (
      <div className="space-y-2">
        <select
          aria-label={RULE_SET_LIST.selectAria}
          className="w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-2 py-2 text-sm text-ds-text-primary"
          value={activeTab}
          onChange={(event) => onSelectTab(event.target.value)}
        >
          {collection.sets.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name || RULE_SET_LIST.title}
            </option>
          ))}
        </select>
        {!isReadOnly && (
          <Button variant="outline" onClick={onAddRule}>
            {RULE_SET_LIST.add}
          </Button>
        )}
        <label className="flex items-center gap-2 text-sm text-ds-text-secondary">
          {RULE_SET_LIST.defaultLabel}
          <select
            className="rounded-md border border-ds-border-strong bg-ds-surface-card px-2 py-1 text-sm text-ds-text-primary"
            value={collection.activeId}
            onChange={onSetDefault}
            disabled={isReadOnly}
          >
            {collection.sets.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name || RULE_SET_LIST.title}
              </option>
            ))}
          </select>
        </label>
        {!isDefaultRule && !isReadOnly && (
          <Button variant="outline" onClick={onSetDefaultButton}>
            {RULE_SET_LIST.setDefaultButton}
          </Button>
        )}
      </div>
    );
  }

  return (
    <nav aria-label={RULE_SET_LIST.title} className="space-y-3">
      <div className="text-xs font-medium uppercase tracking-wide text-ds-text-secondary">
        {RULE_SET_LIST.title}
      </div>
      <ul className="space-y-1">
        {collection.sets.map((item) => {
          const isOpen = item.id === activeTab;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-pressed={isOpen}
                className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm ${
                  isOpen
                    ? "border-ds-accent bg-ds-accent-soft text-ds-text-primary"
                    : "border-transparent text-ds-text-secondary hover:bg-ds-surface-muted hover:text-ds-text-primary"
                }`}
              >
                <span className="font-medium">{item.name || RULE_SET_LIST.title}</span>
                {item.id === collection.activeId && (
                  <Badge variant="secondary">{RULE_SET_LIST.activeBadge}</Badge>
                )}
                {isOpen && unsaved && <Badge>{RULE_SET_LIST.unsavedBadge}</Badge>}
              </button>
            </li>
          );
        })}
      </ul>
      {!isReadOnly && (
        <Button variant="outline" onClick={onAddRule}>
          {RULE_SET_LIST.add}
        </Button>
      )}
      <label className="flex items-center gap-2 text-sm text-ds-text-secondary">
        {RULE_SET_LIST.defaultLabel}
        <select
          className="rounded-md border border-ds-border-strong bg-ds-surface-card px-2 py-1 text-sm text-ds-text-primary"
          value={collection.activeId}
          onChange={onSetDefault}
          disabled={isReadOnly}
        >
          {collection.sets.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name || RULE_SET_LIST.title}
            </option>
          ))}
        </select>
      </label>
      {!isDefaultRule && !isReadOnly && (
        <Button variant="outline" onClick={onSetDefaultButton}>
          {RULE_SET_LIST.setDefaultButton}
        </Button>
      )}
    </nav>
  );
}