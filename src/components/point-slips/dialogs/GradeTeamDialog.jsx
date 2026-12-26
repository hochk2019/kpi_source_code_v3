import React, { useEffect, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/shared/toast";
import { GRADE_CATEGORIES, findSlipOption, resolveSlipUnits } from "../../../../packages/domain/src/slipPoints.js";
import { formatPoints, gradeBaseLabel, monthLabel } from "../model/slipView.js";
import { FORM, GRADE as copy, fillCopy } from "../pointSlipsCopy.js";

// Hộp thoại chấm điểm thái độ cả tổ (design 5.8, copy 6.8). Máy chủ vẫn quyết
// create/update/delete qua POST /grades; dialog chỉ gửi đúng các ô khác trạng thái đã lưu.

const TEAM_SELECT_CLASS =
  "h-11 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring sm:h-9";
const CELL_SELECT_BASE =
  "h-11 w-full min-w-32 rounded-md border bg-ds-surface-card px-1.5 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring sm:h-8";
const TOUCH_BUTTON_CLASS = "h-11 sm:h-8";

const keyOf = (staffName, category) => `${staffName}|${category}`;
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const storedValueOf = (slip) => (slip && typeof slip.grade === "number" ? String(slip.grade) : "");

function criteriaFromTypes(types) {
  const pageTypes = Array.isArray(types) ? types : [];
  if (pageTypes.length > 0) {
    return pageTypes
      .filter((entry) => entry?.kind === "grade" && entry?.status !== "archived")
      .map((type) => {
        const category = type.category ?? type.optionKey;
        const fallbackOption = findSlipOption(category);
        return {
          category,
          label: type?.fullLabel ?? type?.name ?? fallbackOption?.fullLabel ?? category,
          grades: type?.grades ?? resolveSlipUnits(type.optionKey ?? category, {})?.grades ?? [],
        };
      });
  }
  return GRADE_CATEGORIES.map((category) => {
    const fallbackOption = findSlipOption(category);
    return {
      category,
      label: fallbackOption?.fullLabel ?? category,
      grades: resolveSlipUnits(category, {})?.grades ?? [],
    };
  });
}

/** Phiếu chấm còn hiệu lực theo nghĩa của /grades: pending/approved, không tính rejected. */
function storedGradeMap(items, month, criteria) {
  const categories = new Set((criteria ?? []).map((c) => c.category));
  const map = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || item.month !== month || item.status === "rejected") continue;
    if (!categories.has(item.category)) continue;
    const key = keyOf(item.staffName, item.category);
    if (!map.has(key)) map.set(key, item);
  }
  return map;
}

/** Người active của tổ, cộng người đã có phiếu chấm của tổ trong tháng nhưng không còn active. */
function rowsForTeam(people, items, team, month, criteria) {
  const categories = new Set((criteria ?? []).map((c) => c.category));
  const allPeople = Array.isArray(people) ? people : [];
  const activeRows = allPeople.filter((person) => person?.active && person.team === team);
  const activeNames = new Set(activeRows.map((person) => person.name));
  const gradeNames = new Set();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || item.month !== month || item.status === "rejected" || item.teamName !== team) continue;
    if (!categories.has(item.category)) continue;
    if (!activeNames.has(item.staffName)) gradeNames.add(item.staffName);
  }
  const extras = [];
  const added = new Set();
  for (const person of allPeople) {
    if (!gradeNames.has(person?.name) || added.has(person.name)) continue;
    added.add(person.name);
    extras.push({ name: person.name, team, active: false });
  }
  for (const name of gradeNames) {
    if (added.has(name)) continue;
    added.add(name);
    extras.push({ name, team, active: false });
  }
  return [...activeRows, ...extras];
}

export default function GradeTeamDialog({
  open = false,
  month = "",
  teams = [],
  people = [],
  items = [],
  types = [],
  initialTeam = "",
  onClose = () => {},
  onSubmit = async () => {},
  onSaved = () => {},
}) {
  const criteria = useMemo(() => criteriaFromTypes(types), [types]);
  const defaultTeam = initialTeam && teams.includes(initialTeam) ? initialTeam : teams[0] ?? "";
  const [team, setTeam] = useState(defaultTeam);
  const [draft, setDraft] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [openedStored, setOpenedStored] = useState(() => new Map());
  const [conflicts, setConflicts] = useState([]);
  const openScopeRef = useRef(null);

  useEffect(() => {
    if (!open) {
      openScopeRef.current = null;
      return;
    }
    const scope = JSON.stringify([month, defaultTeam]);
    // Dữ liệu tải lại khi hộp đang mở không đổi phiên bản đã xem hoặc xóa điểm đang nhập.
    if (openScopeRef.current === scope) return;
    openScopeRef.current = scope;
    setTeam(defaultTeam);
    setDraft({});
    setError("");
    setBusy(false);
    setConflicts([]);
    setOpenedStored(storedGradeMap(items, month, criteria));
  }, [open, defaultTeam, month, items, criteria]);

  const liveStored = useMemo(() => storedGradeMap(items, month, criteria), [items, month, criteria]);
  const stored = open ? openedStored : liveStored;
  const rows = useMemo(() => rowsForTeam(people, items, team, month, criteria), [people, items, team, month, criteria]);

  const valueOf = (staffName, category) => {
    const key = keyOf(staffName, category);
    if (hasOwn(draft, key)) return draft[key];
    return storedValueOf(stored.get(key));
  };

  const changes = useMemo(() => {
    const changed = [];
    for (const row of rows) {
      for (const criterion of criteria) {
        const key = keyOf(row.name, criterion.category);
        const before = storedValueOf(stored.get(key));
        const after = hasOwn(draft, key) ? draft[key] : before;
        if (after === before) continue;
        const opened = stored.get(key);
        changed.push({
          staffName: row.name,
          category: criterion.category,
          grade: after === "" ? null : Number(after),
          expectedVersion: opened && typeof opened.version === "number" ? opened.version : 0,
          action: before === "" ? "create" : after === "" ? "delete" : "update",
        });
      }
    }
    return changed;
  }, [rows, criteria, stored, draft]);

  const counts = useMemo(() => ({
    create: changes.filter((entry) => entry.action === "create").length,
    update: changes.filter((entry) => entry.action === "update").length,
    delete: changes.filter((entry) => entry.action === "delete").length,
  }), [changes]);

  const setCell = (staffName, category, value) => {
    const key = keyOf(staffName, category);
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const changeTeam = (nextTeam) => {
    setTeam(nextTeam);
    setDraft({});
    setError("");
    setConflicts([]);
    setOpenedStored(storedGradeMap(items, month, criteria));
  };

  const fillEmptyWithGood = () => {
    setDraft((current) => {
      const next = { ...current };
      for (const row of rows) {
        for (const criterion of criteria) {
          const key = keyOf(row.name, criterion.category);
          const before = storedValueOf(stored.get(key));
          const visible = hasOwn(next, key) ? next[key] : before;
          if (visible === "") next[key] = "5";
        }
      }
      return next;
    });
  };

  const submit = async () => {
    if (!changes.length || busy) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit({
        month,
        entries: changes.map(({ staffName, category, grade, expectedVersion }) => ({
          staffName,
          category,
          grade,
          expectedVersion,
        })),
      });
      toast.success(fillCopy(copy.toastSaved, { n: changes.length, team }), { prefix: false });
      onSaved(team);
      onClose();
    } catch (err) {
      const nextConflicts = Array.isArray(err?.details?.conflicts) ? err.details.conflicts : [];
      setConflicts(nextConflicts);
      setError(nextConflicts.length ? copy.conflict : (err?.message ?? String(err)));
    } finally {
      setBusy(false);
    }
  };

  const gradeLabel = (value) => {
    if (value === null || value === undefined || value === "") return copy.ungraded;
    return formatPoints(value);
  };

  const totalOf = (staffName) => criteria.reduce((sum, criterion) => {
    const value = valueOf(staffName, criterion.category);
    return sum + (value === "" ? 0 : Number(value));
  }, 0);

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onClose() : null)}>
      <DialogContent className="sm:max-w-[900px]" aria-label={copy.title}>
        <DialogTitle className="text-base font-semibold text-ds-text-primary">{copy.title}</DialogTitle>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="grade-team" className="text-sm font-medium text-ds-text-primary">
            {copy.team}
          </label>
          <select
            id="grade-team"
            className={TEAM_SELECT_CLASS}
            value={team}
            onChange={(event) => changeTeam(event.target.value)}
          >
            {teams.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <span className="text-sm text-ds-text-secondary">
            {fillCopy(copy.monthLine, { monthLabel: monthLabel(month), n: rows.length })}
          </span>
          <div className="ml-auto">
            <Button type="button" variant="secondary" size="sm" className={TOUCH_BUTTON_CLASS} disabled={busy || rows.length === 0} onClick={fillEmptyWithGood}>
              {copy.fillGood}
            </Button>
          </div>
        </div>
        <div className="max-h-[55vh] overflow-auto rounded-md border border-ds-border-subtle">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-ds-border-subtle text-left text-xs font-medium text-ds-text-muted">
                <th scope="col" className="px-3 py-2">{copy.colStaff}</th>
                {criteria.map((criterion) => (
                  <th scope="col" key={criterion.category} className="px-3 py-2">
                    {criterion.label}
                  </th>
                ))}
                <th scope="col" className="px-3 py-2 text-right">{copy.colTotal}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name} className="border-b border-ds-border-subtle last:border-b-0">
                  <th scope="row" className="px-3 py-1.5 text-left font-normal text-ds-text-primary">
                    {row.name}
                  </th>
                  {criteria.map((criterion) => {
                    const key = keyOf(row.name, criterion.category);
                    const before = storedValueOf(stored.get(key));
                    const value = hasOwn(draft, key) ? draft[key] : before;
                    const changed = value !== before;
                    return (
                      <td key={criterion.category} className="px-2 py-1.5">
                        <select
                          aria-label={`${criterion.label} của ${row.name}`}
                          value={value}
                          onChange={(event) => setCell(row.name, criterion.category, event.target.value)}
                          className={cn(
                            CELL_SELECT_BASE,
                            changed ? "border-ds-accent" : "border-ds-border-strong",
                          )}
                        >
                          <option value="">{copy.ungraded}</option>
                          {criterion.grades.map((grade) => (
                            <option key={grade.value} value={String(grade.value)}>
                              {fillCopy(FORM.gradeOption, {
                                label: gradeBaseLabel(grade.label),
                                points: formatPoints(grade.value),
                              })}
                            </option>
                          ))}
                        </select>
                      </td>
                    );
                  })}
                  <td className="px-3 py-1.5 text-right font-medium tabular-nums text-ds-text-primary">
                    {formatPoints(totalOf(row.name))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-ds-text-secondary">{copy.hint}</p>
        {error ? (
          <p role="alert" className="text-sm text-ds-destructive-text">
            {error}
          </p>
        ) : null}
        {conflicts.length ? (
          <ul className="space-y-2 text-sm text-ds-text-primary">
            {conflicts.map((conflict) => {
              const criterion = criteria.find((entry) => entry.category === conflict.category);
              return (
                <li key={`${conflict.staffName}|${conflict.category}`}>
                  <p className="font-medium">
                    {fillCopy(copy.conflictCell, {
                      criterion: criterion?.label ?? conflict.category,
                      name: conflict.staffName,
                    })}
                  </p>
                  <p>{fillCopy(copy.conflictYours, { grade: gradeLabel(conflict.yourGrade) })}</p>
                  <p>{fillCopy(copy.conflictTheirs, { grade: gradeLabel(conflict.currentGrade) })}</p>
                </li>
              );
            })}
          </ul>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-ds-text-secondary">
            {fillCopy(copy.summary, { x: counts.create, y: counts.update, z: counts.delete })}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <Button type="button" variant="secondary" size="sm" className={TOUCH_BUTTON_CLASS} onClick={onClose}>
              {copy.cancel}
            </Button>
            <Button type="button" size="sm" className={TOUCH_BUTTON_CLASS} disabled={busy || changes.length === 0} onClick={submit}>
              {changes.length ? fillCopy(copy.save, { n: changes.length }) : copy.noChanges}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
