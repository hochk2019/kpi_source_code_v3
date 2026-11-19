import {
  normalizeDeclarationPatch,
  type DeclarationActor,
  type NormalizedDeclarationPatch,
} from './declarationsStore.js';
import type {
  DuplicateResolutionGroup,
  DuplicateResolutionResult,
  DuplicateReviewMarks,
} from './declarationLifecycleStore.js';

export const DUPLICATE_REVIEW_MARKS_KEY = 'duplicate_review_marks_v1';

export type PreparedDuplicateGroup =
  | {
      kind: 'delete';
      prefix: string;
      keeperKey: string;
      removeKeys: string[];
      patch: NormalizedDeclarationPatch | null;
      keeperReviewed: boolean;
    }
  | { kind: 'review'; prefix: string; keys: string[]; note: string };

export function createEmptyDuplicateResult(): DuplicateResolutionResult {
  return { deleteGroups: 0, reviewGroups: 0, removed: 0, marked: 0, skippedReviewLocked: 0 };
}

export function prepareDuplicateGroups(
  groups: readonly DuplicateResolutionGroup[] | null | undefined,
): PreparedDuplicateGroup[] {
  const prepared: PreparedDuplicateGroup[] = [];
  for (const group of Array.isArray(groups) ? groups : []) {
    if (group.resolution === 'delete') {
      const keeperKey = text(group.keeperKey);
      const removeKeys = uniqueKeys(group.removeKeys).filter((key) => key !== keeperKey);
      if (!keeperKey || removeKeys.length === 0) {
        continue;
      }
      // `kpi` và `reviewed` không nằm trong declarationPatchSchema: bỏ kpi, reviewed → keeperReviewed.
      const { kpi: _kpi, reviewed, ...rest } = isRecord(group.keeperPatch) ? group.keeperPatch : {};
      const normalized = normalizeDeclarationPatch(rest);
      prepared.push({
        kind: 'delete',
        prefix: text(group.prefix),
        keeperKey,
        removeKeys,
        patch: normalized.requestedFields.length > 0 ? normalized : null,
        keeperReviewed: (group.keeperReviewed ?? reviewed) === true,
      });
    } else if (group.resolution === 'review') {
      const keys = uniqueKeys(group.keys);
      if (keys.length > 0) {
        prepared.push({ kind: 'review', prefix: text(group.prefix), keys, note: text(group.note) });
      }
    }
  }
  return prepared;
}

export function duplicateRemoveReason(prefix: string): string {
  return `duplicate:${prefix}`;
}

/** Nhóm delete xóa dấu của mọi key trong nhóm; nhóm review ghi dấu cho từng key. Trả số key được ghi dấu. */
export function applyDuplicateMarks(
  marks: DuplicateReviewMarks,
  group: PreparedDuplicateGroup,
  actor: DeclarationActor,
  updatedAt: string,
): number {
  if (group.kind === 'delete') {
    for (const key of [group.keeperKey, ...group.removeKeys]) {
      delete marks[key];
    }
    return 0;
  }
  for (const key of group.keys) {
    marks[key] = { note: group.note, actor: actor.username, updatedAt };
  }
  return group.keys.length;
}

export function normalizeDuplicateReviewMarks(raw: unknown): DuplicateReviewMarks {
  const marks: DuplicateReviewMarks = {};
  if (!isRecord(raw)) {
    return marks;
  }
  for (const [key, value] of Object.entries(raw)) {
    if (!key || !isRecord(value)) {
      continue;
    }
    marks[key] = { note: text(value.note), actor: text(value.actor), updatedAt: text(value.updatedAt) };
  }
  return marks;
}

function uniqueKeys(keys: unknown): string[] {
  return [...new Set((Array.isArray(keys) ? keys : []).map((key) => text(key)).filter(Boolean))];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : `${value ?? ''}`.trim();
}
