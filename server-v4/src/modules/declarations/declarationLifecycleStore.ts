import { DeclarationsHttpError } from './declarationsService.js';
import type { DeclarationActor } from './declarationsStore.js';

export type DeclarationLifecycleTarget = { key: string; soTk: string; nhanh: string };

export type DeclarationLifecycleOutcome = {
  key: string;
  outcome: 'done' | 'not_found' | 'already' | 'review_locked';
};

/** Nhóm tờ khai trùng (N5): `delete` giữ keeper và xóa mềm removeKeys; `review` chỉ ghi dấu "đã xem xét trùng". */
export type DuplicateResolutionGroup =
  | {
      resolution: 'delete';
      prefix: string;
      keeperKey: string;
      removeKeys: string[];
      keeperPatch?: Record<string, unknown>;
      keeperReviewed?: boolean;
    }
  | { resolution: 'review'; prefix: string; keys: string[]; note?: string };

export type DuplicateResolutionResult = {
  deleteGroups: number;
  reviewGroups: number;
  removed: number;
  marked: number;
  skippedReviewLocked: number;
};

export type DuplicateReviewMarks = Record<string, { note: string; actor: string; updatedAt: string }>;

export interface DeclarationLifecycleStore {
  softDelete(
    targets: DeclarationLifecycleTarget[],
    actor: DeclarationActor,
    reason: string,
  ): Promise<DeclarationLifecycleOutcome[]>;
  restore(keys: string[], actor: DeclarationActor, reason: string): Promise<DeclarationLifecycleOutcome[]>;
  hardDelete(keys: string[], actor: DeclarationActor, reason: string): Promise<DeclarationLifecycleOutcome[]>;
  resolveDuplicates(
    groups: DuplicateResolutionGroup[],
    actor: DeclarationActor,
  ): Promise<DuplicateResolutionResult>;
  readDuplicateReviewMarks(): Promise<DuplicateReviewMarks>;
}

export const LIFECYCLE_UNAVAILABLE_MESSAGE =
  'Chức năng xoá/khôi phục tờ khai chưa sẵn sàng trên máy chủ này.';

export function createLifecycleUnavailableError(): DeclarationsHttpError {
  return new DeclarationsHttpError(503, 'lifecycle_unavailable', LIFECYCLE_UNAVAILABLE_MESSAGE);
}

export function createNoopDeclarationLifecycleStore(): DeclarationLifecycleStore {
  const unavailable = async (): Promise<never> => {
    throw createLifecycleUnavailableError();
  };
  return {
    softDelete: unavailable,
    restore: unavailable,
    hardDelete: unavailable,
    resolveDuplicates: unavailable,
    readDuplicateReviewMarks: unavailable,
  };
}
