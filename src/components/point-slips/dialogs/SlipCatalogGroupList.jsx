import React, { useRef, useState } from "react";
import { Lock, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { stripDiacritics } from "../../../lib/storeCoreHelpers.js";
import {
  formatCatalogPoints,
  isCatalogTypeModified,
  isValidCatalogUnit,
  normalizeCatalogSpaces,
  parseUnitInput,
  validateGroupName,
  validateTypeName,
} from "../model/slipCatalogModel.js";
import { CATALOG as copy, fillCopy } from "../pointSlipsCopy.js";

const BADGE_BASE = "inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium";
const NUMBER_INPUT_CLASS =
  "h-8 w-24 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-right text-sm tabular-nums text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring";
const EXTRA_INPUT_CLASS =
  "h-7 w-20 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-right text-xs tabular-nums text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring";

function normSearch(value) {
  return stripDiacritics(String(value ?? "")).toLowerCase().trim();
}

function TypeBadges({ type }) {
  const badges = [];
  if (type.needsDeclaration) {
    badges.push({ key: "decl", label: copy.badgeNeedsDecl, cls: "bg-ds-surface-muted text-ds-text-secondary" });
  }
  if (type.fault === "staff") {
    badges.push({ key: "fault", label: copy.badgeFaultStaff, cls: "bg-ds-destructive-soft text-ds-destructive-text" });
  } else if (type.fault === "customer") {
    badges.push({ key: "fault", label: copy.badgeFaultCustomer, cls: "bg-ds-success-soft text-ds-success-text" });
  }
  if (type.deductDeclarationPoints) {
    badges.push({ key: "deduct", label: copy.badgeDeductDecl, cls: "bg-ds-surface-muted text-ds-text-secondary" });
  }
  if (type.noteRequired) {
    badges.push({ key: "note", label: copy.badgeNoteRequired, cls: "bg-ds-surface-muted text-ds-text-secondary" });
  }
  if (type.licenseCode) {
    badges.push({
      key: "license",
      label: fillCopy(copy.badgeLicenseCode, { code: type.licenseCode }),
      cls: "bg-ds-surface-muted text-ds-text-secondary",
    });
  }
  if (type.status === "archived") {
    badges.push({ key: "archived", label: copy.badgeArchived, cls: "bg-ds-surface-muted text-ds-text-muted" });
  }
  if (!badges.length) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {badges.map((b) => (
        <span key={b.key} className={cn(BADGE_BASE, b.cls)}>
          {b.label}
        </span>
      ))}
    </div>
  );
}

export default function SlipCatalogGroupList({
  serverCatalog,
  draft,
  searchQuery = "",
  showArchived = false,
  canManage = false,
  canEditPoints = false,
  unitInputs = {},
  extraInputs = {},
  onUnitChange = () => {},
  onExtraChange = () => {},
  onRenameGroup = () => {},
  onDeleteGroup = () => {},
  onRenameType = () => {},
  onAddType = () => {},
  onEditType = () => {},
  onMoveType = () => {},
  onToggleArchiveType = () => {},
  onDeleteType = () => {},
}) {
  const [editingGroupKey, setEditingGroupKey] = useState(null);
  const [groupNameInput, setGroupNameInput] = useState("");
  const [groupNameError, setGroupNameError] = useState("");
  const skipGroupBlurRef = useRef(false);

  const [editingTypeKey, setEditingTypeKey] = useState(null);
  const [typeNameInput, setTypeNameInput] = useState("");
  const [typeNameError, setTypeNameError] = useState("");
  const skipTypeBlurRef = useRef(false);

  const q = normSearch(searchQuery);
  const sortedGroups = [...(draft?.groups ?? [])].sort((a, b) => a.order - b.order);
  const allTypes = draft?.types ?? [];

  const startGroupEdit = (group) => {
    setEditingGroupKey(group.key);
    setGroupNameInput(group.name);
    setGroupNameError("");
    skipGroupBlurRef.current = false;
  };

  const commitGroupEdit = (group) => {
    const err = validateGroupName(groupNameInput, sortedGroups, group.key);
    if (err) {
      setGroupNameError(err);
      return;
    }
    skipGroupBlurRef.current = true;
    onRenameGroup(group.key, normalizeCatalogSpaces(groupNameInput));
    setEditingGroupKey(null);
    setGroupNameError("");
  };

  const cancelGroupEdit = () => {
    skipGroupBlurRef.current = true;
    setEditingGroupKey(null);
    setGroupNameError("");
  };

  const startTypeEdit = (type) => {
    setEditingTypeKey(type.key);
    setTypeNameInput(type.name);
    setTypeNameError("");
    skipTypeBlurRef.current = false;
  };

  const commitTypeEdit = (type) => {
    const err = validateTypeName(typeNameInput, type.group, allTypes, type.key);
    if (err) {
      setTypeNameError(err);
      return;
    }
    skipTypeBlurRef.current = true;
    onRenameType(type.key, normalizeCatalogSpaces(typeNameInput));
    setEditingTypeKey(null);
    setTypeNameError("");
  };

  const cancelTypeEdit = () => {
    skipTypeBlurRef.current = true;
    setEditingTypeKey(null);
    setTypeNameError("");
  };

  const renderedGroups = sortedGroups
    .map((group) => {
      const groupTypes = allTypes.filter((t) => t.group === group.key).sort((a, b) => a.order - b.order);
      const groupMatches = q ? normSearch(group.name).includes(q) : true;
      const visibleTypes = groupTypes.filter((t) => {
        if (!showArchived && t.status === "archived") return false;
        if (q && !groupMatches && !normSearch(t.name).includes(q)) return false;
        return true;
      });
      if (q && visibleTypes.length === 0) return null;
      return { group, groupTypes, visibleTypes };
    })
    .filter(Boolean);

  if (q && renderedGroups.length === 0) {
    return <p className="py-8 text-center text-sm text-ds-text-muted">{copy.emptySearch}</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {renderedGroups.map(({ group, groupTypes, visibleTypes }) => {
        const canDeleteGroup = canManage && !group.system && groupTypes.length === 0;
        const isEditingGroup = editingGroupKey === group.key;

        return (
          <section
            key={group.key}
            data-testid={`catalog-group-${group.key}`}
            aria-label={group.name}
            className="rounded-md border border-ds-border-subtle bg-ds-surface-card"
          >
            <div className="flex min-h-[40px] items-center justify-between gap-2 rounded-t-md border-b border-ds-border-subtle bg-ds-surface-muted px-3 py-1.5">
              {isEditingGroup ? (
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <input
                    type="text"
                    autoFocus
                    aria-label={copy.groupNameLabel}
                    maxLength={60}
                    value={groupNameInput}
                    aria-invalid={Boolean(groupNameError)}
                    onChange={(event) => {
                      setGroupNameInput(event.target.value);
                      if (groupNameError) setGroupNameError("");
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        commitGroupEdit(group);
                      } else if (event.key === "Escape") {
                        event.preventDefault();
                        event.stopPropagation();
                        cancelGroupEdit();
                      }
                    }}
                    onBlur={() => {
                      if (skipGroupBlurRef.current) {
                        skipGroupBlurRef.current = false;
                        return;
                      }
                      commitGroupEdit(group);
                    }}
                    className="h-8 w-full max-w-xs rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
                  />
                  {groupNameError ? (
                    <p role="alert" className="text-xs text-ds-destructive-text">
                      {groupNameError}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <h3 className="truncate text-sm font-semibold text-ds-text-primary">{group.name}</h3>
                  <span className="shrink-0 text-xs tabular-nums text-ds-text-muted">
                    {fillCopy(copy.groupCount, { n: groupTypes.length })}
                  </span>
                </div>
              )}

              {canManage && !isEditingGroup ? (
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="h-8 w-8 text-ds-text-secondary"
                    aria-label={copy.renameGroupAria}
                    onClick={() => startGroupEdit(group)}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  {canDeleteGroup ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="h-8 w-8 text-ds-destructive-text"
                      aria-label={copy.deleteGroupAria}
                      onClick={() => onDeleteGroup(group.key)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div>
              {visibleTypes.map((type, idx) => {
                const isArchived = type.status === "archived";
                const isModified = isCatalogTypeModified(serverCatalog, type);
                const isEditingType = editingTypeKey === type.key;
                const indexInGroup = groupTypes.findIndex((t) => t.key === type.key);
                const isFirst = indexInGroup <= 0;
                const isLast = indexInGroup >= groupTypes.length - 1;
                const canDeleteType = !type.system && !(Number(type.usage) > 0);
                const unitValue = unitInputs[type.key] ?? String(type.unit ?? 0);
                const unitInvalid = type.kind === "quantity" && unitInputs[type.key] !== undefined && !isValidCatalogUnit(parseUnitInput(unitValue));
                const hasExtra = type.extraUnit !== null && type.extraUnit !== undefined;
                const extraValue = extraInputs[type.key] ?? String(type.extraUnit ?? 0);
                const extraInvalid = hasExtra && extraInputs[type.key] !== undefined && !isValidCatalogUnit(parseUnitInput(extraValue));

                return (
                  <div
                    key={type.key}
                    data-testid={`catalog-row-${type.key}`}
                    className={cn(
                      "grid min-h-[48px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_112px_72px_72px_32px]",
                      idx > 0 && "border-t border-ds-border-subtle",
                      isModified && "border-l-2 border-l-ds-accent",
                      isArchived && "text-ds-text-muted",
                    )}
                  >
                    {/* Cột 1: Tên + nhãn */}
                    <div className="min-w-0">
                      {isEditingType ? (
                        <div className="flex flex-col gap-1">
                          <input
                            type="text"
                            autoFocus
                            aria-label={copy.fieldTypeName}
                            maxLength={80}
                            value={typeNameInput}
                            aria-invalid={Boolean(typeNameError)}
                            onChange={(event) => {
                              setTypeNameInput(event.target.value);
                              if (typeNameError) setTypeNameError("");
                            }}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                commitTypeEdit(type);
                              } else if (event.key === "Escape") {
                                event.preventDefault();
                                event.stopPropagation();
                                cancelTypeEdit();
                              }
                            }}
                            onBlur={() => {
                              if (skipTypeBlurRef.current) {
                                skipTypeBlurRef.current = false;
                                return;
                              }
                              commitTypeEdit(type);
                            }}
                            className="h-8 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
                          />
                          {typeNameError ? (
                            <p role="alert" className="text-xs text-ds-destructive-text">
                              {typeNameError}
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {canManage ? (
                            <button
                              type="button"
                              onClick={() => startTypeEdit(type)}
                              className={cn(
                                "min-h-8 rounded-sm text-left text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ds-accent-ring",
                                isArchived ? "text-ds-text-muted" : "text-ds-text-primary",
                              )}
                            >
                              {type.name}
                            </button>
                          ) : (
                            <span
                              className={cn(
                                "text-sm font-medium",
                                isArchived ? "text-ds-text-muted" : "text-ds-text-primary",
                              )}
                            >
                              {type.name}
                            </span>
                          )}
                          {type.system ? (
                            <span
                              title={copy.systemLockTitle}
                              className="inline-flex items-center text-ds-text-muted"
                            >
                              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                              <span className="sr-only">{copy.systemLockTitle}</span>
                            </span>
                          ) : null}
                        </div>
                      )}
                      <TypeBadges type={type} />
                    </div>

                    {/* Cột 2: Điểm */}
                    <div className="flex flex-col items-end justify-center gap-1">
                      {type.kind === "grade" ? (
                        <span className="text-sm tabular-nums text-ds-text-secondary">{copy.gradeRange}</span>
                      ) : canEditPoints || canManage ? (
                        <>
                          <input
                            type="number"
                            step="0.05"
                            inputMode="decimal"
                            aria-label={`${copy.fieldUnit}: ${type.name}`}
                            aria-invalid={unitInvalid}
                            value={unitValue}
                            onChange={(event) => onUnitChange(type.key, event.target.value)}
                            className={cn(NUMBER_INPUT_CLASS, unitInvalid && "border-ds-destructive")}
                          />
                          {unitInvalid ? (
                            <p role="alert" className="text-right text-[11px] text-ds-destructive-text">
                              {copy.errInvalidUnit}
                            </p>
                          ) : null}
                          {hasExtra ? (
                            <div className="flex flex-col items-end gap-0.5">
                              <input
                                type="number"
                                step="0.05"
                                inputMode="decimal"
                                aria-label={`${copy.fieldExtraUnit}: ${type.name}`}
                                aria-invalid={extraInvalid}
                                value={extraValue}
                                onChange={(event) => onExtraChange(type.key, event.target.value)}
                                className={cn(EXTRA_INPUT_CLASS, extraInvalid && "border-ds-destructive")}
                              />
                              <span className="text-[11px] text-ds-text-muted">{copy.unitExtra}</span>
                            </div>
                          ) : null}
                        </>
                      ) : (
                        <>
                          <span className="text-sm tabular-nums text-ds-text-primary">
                            {formatCatalogPoints(type.unit, { plusPositive: true })}
                          </span>
                          {hasExtra ? (
                            <span className="text-xs tabular-nums text-ds-text-muted">
                              {formatCatalogPoints(type.extraUnit, { plusPositive: true })} {copy.unitExtra}
                            </span>
                          ) : null}
                        </>
                      )}
                    </div>

                    {/* Cột 3: Đơn vị */}
                    <div className="text-xs text-ds-text-muted">
                      {type.kind === "grade" ? copy.unitGrade : copy.unitEach}
                    </div>

                    {/* Cột 4: Đã dùng */}
                    <div className="text-right text-xs tabular-nums text-ds-text-muted">
                      {Number(type.usage) > 0 ? fillCopy(copy.usageCount, { n: type.usage }) : copy.usageZero}
                    </div>

                    {/* Cột 5: Menu thao tác */}
                    <div className="flex justify-end">
                      {canManage ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              className="h-8 w-8 text-ds-text-secondary"
                              aria-label={fillCopy(copy.menuAria, { name: type.name })}
                            >
                              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => onEditType(type)}>
                              {copy.menuEdit}
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={isFirst} onSelect={() => onMoveType(type.key, -1)}>
                              {copy.menuMoveUp}
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={isLast} onSelect={() => onMoveType(type.key, 1)}>
                              {copy.menuMoveDown}
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onToggleArchiveType(type.key)}>
                              {isArchived ? copy.menuUnarchive : copy.menuArchive}
                            </DropdownMenuItem>
                            {canDeleteType ? (
                              <DropdownMenuItem variant="destructive" onSelect={() => onDeleteType(type.key)}>
                                {copy.menuDelete}
                              </DropdownMenuItem>
                            ) : null}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>

            {canManage ? (
              <div className="border-t border-ds-border-subtle px-3 py-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 text-ds-text-secondary hover:text-ds-text-primary"
                  onClick={() => onAddType(group.key)}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {copy.addType}
                </Button>
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
