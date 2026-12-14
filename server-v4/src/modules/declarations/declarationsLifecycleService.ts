import type { DeclarationsRepository } from './DeclarationsRepository.js';
import type {
  DeclarationLifecycleOutcome,
  DeclarationLifecycleStore,
  DeclarationLifecycleTarget,
  DuplicateResolutionGroup,
  DuplicateResolutionResult,
  DuplicateReviewMarks,
} from './declarationLifecycleStore.js';
import { DeclarationsHttpError } from './declarationsService.js';
import type { DeclarationActor } from './declarationsStore.js';

export type DeclarationLifecycleResult = {
  done: number;
  notFound: number;
  already: number;
  reviewLocked: number;
  outcomes: DeclarationLifecycleOutcome[];
};

export const DELETE_FORBIDDEN_MESSAGE = 'Bạn không có quyền xoá tờ khai.';
export const HARD_DELETE_FORBIDDEN_MESSAGE = 'Chỉ quản trị viên được xoá vĩnh viễn tờ khai.';
export const RESTORE_FORBIDDEN_MESSAGE = 'Bạn không có quyền khôi phục tờ khai.';

export const DUPLICATE_FORBIDDEN_MESSAGE = 'Bạn không có quyền xử lý tờ khai trùng.';
export const DUPLICATE_REVIEW_LOCKED_MESSAGE =
  'Nhóm trùng có tờ khai đã rà soát, chỉ quản trị viên được xử lý.';

function canEdit(actor: DeclarationActor): boolean {
  return Boolean(actor.permissions.importEdit || actor.permissions.accountManage);
}

export function summarizeOutcomes(outcomes: DeclarationLifecycleOutcome[]): DeclarationLifecycleResult {
  const count = (kind: DeclarationLifecycleOutcome['outcome']) =>
    outcomes.filter((item) => item.outcome === kind).length;
  return {
    done: count('done'),
    notFound: count('not_found'),
    already: count('already'),
    reviewLocked: count('review_locked'),
    outcomes,
  };
}

export class DeclarationsLifecycleService {
  constructor(
    private readonly repository: DeclarationsRepository,
    private readonly lifecycleStore: DeclarationLifecycleStore,
  ) {}

  async deleteDeclarations(
    actor: DeclarationActor,
    input: { keys: string[]; mode: 'soft' | 'hard'; reason?: string },
  ): Promise<DeclarationLifecycleResult> {
    const isAdmin = Boolean(actor.permissions.dataOverride || actor.permissions.accountManage);
    if (input.mode === 'hard') {
      if (!isAdmin) {
        throw new DeclarationsHttpError(403, 'forbidden', HARD_DELETE_FORBIDDEN_MESSAGE);
      }
    } else if (!canEdit(actor)) {
      throw new DeclarationsHttpError(403, 'forbidden', DELETE_FORBIDDEN_MESSAGE);
    }

    const keys = [...new Set(input.keys)];
    const rows = await this.repository.listDeclarationsByKeys(keys);
    const rowByKey = new Map(rows.map((row) => [row.key, row]));
    const reason = input.reason ?? '';

    const locked = new Set<string>();
    const missing = new Set<string>();
    const targets: DeclarationLifecycleTarget[] = [];
    for (const key of keys) {
      const row = rowByKey.get(key);
      if (!row) {
        // Hard delete: store tự xác định not_found; soft cần soTk/nhanh nên không có hàng = not_found.
        if (input.mode === 'soft') missing.add(key);
        else targets.push({ key, soTk: '', nhanh: '' });
        continue;
      }
      if (row.reviewed && !isAdmin) {
        locked.add(key);
        continue;
      }
      targets.push({ key, soTk: row.so_tk, nhanh: row.nhanh });
    }

    let storeOutcomes: DeclarationLifecycleOutcome[] = [];
    if (targets.length > 0) {
      storeOutcomes =
        input.mode === 'hard'
          ? await this.lifecycleStore.hardDelete(targets.map((t) => t.key), actor, reason)
          : await this.lifecycleStore.softDelete(targets, actor, reason);
    }
    return summarizeOutcomes(this.mergeOutcomes(keys, storeOutcomes, locked, missing));
  }

  async restoreDeclarations(
    actor: DeclarationActor,
    input: { keys: string[]; reason?: string },
  ): Promise<DeclarationLifecycleResult> {
    if (!canEdit(actor)) {
      throw new DeclarationsHttpError(403, 'forbidden', RESTORE_FORBIDDEN_MESSAGE);
    }
    const keys = [...new Set(input.keys)];
    const outcomes = await this.lifecycleStore.restore(keys, actor, input.reason ?? '');
    return summarizeOutcomes(outcomes);
  }

  async resolveDuplicates(
    actor: DeclarationActor,
    input: { groups: DuplicateResolutionGroup[] },
  ): Promise<DuplicateResolutionResult> {
    if (!canEdit(actor)) {
      throw new DeclarationsHttpError(403, 'forbidden', DUPLICATE_FORBIDDEN_MESSAGE);
    }
    if (!actor.permissions.dataOverride && !actor.permissions.accountManage) {
      const keys = [
        ...new Set(
          input.groups.flatMap((group) =>
            group.resolution === 'delete' ? [group.keeperKey, ...group.removeKeys] : group.keys,
          ),
        ),
      ];
      const rows = await this.repository.listDeclarationsByKeys(keys);
      if (rows.some((row) => row.reviewed)) {
        throw new DeclarationsHttpError(409, 'review_locked', DUPLICATE_REVIEW_LOCKED_MESSAGE);
      }
    }
    return this.lifecycleStore.resolveDuplicates(input.groups, actor);
  }

  readDuplicateMarks(): Promise<DuplicateReviewMarks> {
    return this.lifecycleStore.readDuplicateReviewMarks();
  }

  private mergeOutcomes(
    keys: string[],
    storeOutcomes: DeclarationLifecycleOutcome[],
    locked: Set<string>,
    missing: Set<string>,
  ): DeclarationLifecycleOutcome[] {
    const byKey = new Map(storeOutcomes.map((item) => [item.key, item]));
    return keys.map((key) => {
      if (locked.has(key)) return { key, outcome: 'review_locked' as const };
      if (missing.has(key)) return { key, outcome: 'not_found' as const };
      return byKey.get(key) ?? { key, outcome: 'not_found' as const };
    });
  }
}
