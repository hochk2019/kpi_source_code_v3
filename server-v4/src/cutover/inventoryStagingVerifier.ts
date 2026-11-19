/**
 * Cutover inventory / staging verifier (Task 1.2).
 *
 * Purpose: a LOCAL, side-effect-free gate that validates a Cutover Commit
 * Inventory against a staging manifest and `git diff --check` whitespace
 * results BEFORE an operator creates a scoped functional commit. It never
 * stages, commits, or pushes on behalf of the user; it only produces a
 * verdict + artifact describing why a commit is allowed or blocked.
 *
 * Enforced invariants (Requirements 1.1-1.4, Property 1):
 *  - Every available change has exactly one inventory entry carrying path,
 *    Git status, functional scope and a disposition (include/exclude/defer).
 *  - The staging manifest only references paths/hunks whose inventory entry is
 *    disposition `include` (approved); anything else is a staging violation.
 *  - The two excluded files (`data/storage.sqlite`, `backend-v4-start.log`)
 *    are hard-excluded: they must never carry an `include` disposition and
 *    must never appear in the staging manifest, regardless of caller input.
 *  - A whitespace error blocks the commit unless it has been resolved OR the
 *    offending path/hunk has been excluded from the staging manifest.
 *
 * This module is verifier-only. It does not shell out to git.
 */

// ---------------------------------------------------------------------------
// Hard exclusions (never functional-committed; Requirement 1.3)
// ---------------------------------------------------------------------------

/** Files that must never enter a safe functional commit. Normalized to `/`. */
export const HARD_EXCLUDED_PATHS: readonly string[] = Object.freeze([
  'data/storage.sqlite',
  'backend-v4-start.log',
]);

/** Normalize a repo-relative path so `\\` and `/` compare equal. */
export function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\.\//, '').trim();
}

/** True when a path is one of the hard-excluded files. */
export function isHardExcluded(path: string): boolean {
  const normalized = normalizePath(path);
  return HARD_EXCLUDED_PATHS.some((p) => p === normalized);
}

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

/** Disposition decision recorded for a change in the inventory. */
export type Disposition = 'include' | 'exclude' | 'defer';

/** Git working-tree status of a change (short porcelain-style code). */
export type GitStatus =
  | 'added'
  | 'modified'
  | 'deleted'
  | 'renamed'
  | 'copied'
  | 'untracked';

/** One inventory entry describing an available change. */
export interface InventoryEntry {
  /** Repo-relative path of the change. */
  readonly path: string;
  /** Git working-tree status. */
  readonly gitStatus: GitStatus;
  /** Functional scope / commit bucket (e.g. `control-plane`). */
  readonly scope: string;
  /** Disposition decision for this change. */
  readonly disposition: Disposition;
  /** Optional human-readable rationale. */
  readonly reason?: string;
}

/** A staged unit: a full path, or a specific hunk within a path. */
export interface StagedUnit {
  readonly path: string;
  /** Optional hunk identifier when staging by hunk rather than whole file. */
  readonly hunkId?: string;
}

/** A whitespace finding from `git diff --check` on the staged set. */
export interface WhitespaceFinding {
  readonly path: string;
  readonly hunkId?: string;
  /** True once the whitespace error has been fixed in the staged content. */
  readonly resolved: boolean;
}

/** Full input to the verifier. */
export interface VerifierInput {
  /** All available changes, one entry expected per change path. */
  readonly inventory: readonly InventoryEntry[];
  /** The explicit staged path/hunk manifest for the pending commit. */
  readonly stagingManifest: readonly StagedUnit[];
  /** `git diff --check` findings over the staged set. */
  readonly whitespaceFindings?: readonly WhitespaceFinding[];
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

export type ViolationCode =
  | 'DUPLICATE_INVENTORY_ENTRY'
  | 'MISSING_DISPOSITION'
  | 'HARD_EXCLUDED_INCLUDE'
  | 'HARD_EXCLUDED_STAGED'
  | 'STAGED_WITHOUT_INVENTORY'
  | 'STAGED_NOT_APPROVED'
  | 'UNRESOLVED_WHITESPACE';

export interface Violation {
  readonly code: ViolationCode;
  readonly path: string;
  readonly hunkId?: string;
  readonly message: string;
}

export interface VerifierResult {
  /** True only when zero violations were found. */
  readonly ok: boolean;
  /** True when a safe functional commit may proceed (alias of `ok`). */
  readonly commitAllowed: boolean;
  readonly violations: readonly Violation[];
  /** Deterministic artifact summarizing what was checked. */
  readonly artifact: VerificationArtifact;
}

/** Local, persistable summary of the verification (no secrets, no side effects). */
export interface VerificationArtifact {
  readonly inventoryCount: number;
  readonly stagedCount: number;
  readonly approvedPaths: readonly string[];
  readonly excludedPaths: readonly string[];
  readonly deferredPaths: readonly string[];
  readonly hardExcludedPaths: readonly string[];
  readonly whitespaceBlocking: number;
  readonly verdict: 'allow' | 'block';
}

// ---------------------------------------------------------------------------
// Verifier
// ---------------------------------------------------------------------------

function stagedKey(unit: { path: string; hunkId?: string }): string {
  return `${normalizePath(unit.path)}\u0000${unit.hunkId ?? ''}`;
}

/**
 * Verify a cutover inventory + staging manifest + whitespace findings.
 * Pure function: no I/O, no mutation of inputs.
 */
export function verifyInventoryStaging(input: VerifierInput): VerifierResult {
  const violations: Violation[] = [];

  // 1) Exactly one inventory entry per change path, each with a disposition.
  const byPath = new Map<string, InventoryEntry[]>();
  for (const entry of input.inventory) {
    const key = normalizePath(entry.path);
    const list = byPath.get(key) ?? [];
    list.push(entry);
    byPath.set(key, list);
  }

  const approved = new Set<string>();
  const excluded = new Set<string>();
  const deferred = new Set<string>();

  for (const [path, entries] of byPath) {
    if (entries.length > 1) {
      violations.push({
        code: 'DUPLICATE_INVENTORY_ENTRY',
        path,
        message: `Change "${path}" has ${entries.length} inventory entries; expected exactly one.`,
      });
    }
    // Evaluate every entry so duplicates cannot smuggle a bad disposition.
    for (const entry of entries) {
      const disposition = entry.disposition;
      if (
        disposition !== 'include' &&
        disposition !== 'exclude' &&
        disposition !== 'defer'
      ) {
        violations.push({
          code: 'MISSING_DISPOSITION',
          path,
          message: `Change "${path}" has no valid disposition.`,
        });
        continue;
      }

      if (disposition === 'include') {
        // Hard-excluded files may never be approved for a functional commit.
        if (isHardExcluded(path)) {
          violations.push({
            code: 'HARD_EXCLUDED_INCLUDE',
            path,
            message: `"${path}" is hard-excluded and cannot be included in a functional commit.`,
          });
        } else {
          approved.add(path);
        }
      } else if (disposition === 'exclude') {
        excluded.add(path);
      } else {
        deferred.add(path);
      }
    }
  }

  // 2) Staging manifest only references approved paths; never hard-excluded.
  const stagedKeys = new Set<string>();
  for (const unit of input.stagingManifest) {
    const path = normalizePath(unit.path);
    stagedKeys.add(stagedKey(unit));

    if (isHardExcluded(path)) {
      violations.push({
        code: 'HARD_EXCLUDED_STAGED',
        path,
        hunkId: unit.hunkId,
        message: `"${path}" is hard-excluded and must never be staged.`,
      });
      continue;
    }
    if (!byPath.has(path)) {
      violations.push({
        code: 'STAGED_WITHOUT_INVENTORY',
        path,
        hunkId: unit.hunkId,
        message: `Staged "${path}" has no inventory entry.`,
      });
      continue;
    }
    if (!approved.has(path)) {
      violations.push({
        code: 'STAGED_NOT_APPROVED',
        path,
        hunkId: unit.hunkId,
        message: `Staged "${path}" is not disposition "include" (approved).`,
      });
    }
  }

  // 3) Whitespace errors block unless resolved OR excluded from staging.
  let whitespaceBlocking = 0;
  for (const finding of input.whitespaceFindings ?? []) {
    if (finding.resolved) continue;
    const stagedExact = stagedKeys.has(stagedKey(finding));
    // A file-level staged entry (no hunkId) also covers hunk-level findings.
    const stagedWholeFile = stagedKeys.has(
      stagedKey({ path: finding.path }),
    );
    const stillStaged = stagedExact || stagedWholeFile;
    if (stillStaged) {
      whitespaceBlocking += 1;
      violations.push({
        code: 'UNRESOLVED_WHITESPACE',
        path: normalizePath(finding.path),
        hunkId: finding.hunkId,
        message: `Unresolved whitespace error in staged "${normalizePath(
          finding.path,
        )}"; resolve it or exclude the path/hunk before committing.`,
      });
    }
  }

  const ok = violations.length === 0;
  const artifact: VerificationArtifact = Object.freeze({
    inventoryCount: input.inventory.length,
    stagedCount: input.stagingManifest.length,
    approvedPaths: Object.freeze([...approved].sort()),
    excludedPaths: Object.freeze([...excluded].sort()),
    deferredPaths: Object.freeze([...deferred].sort()),
    hardExcludedPaths: Object.freeze([...HARD_EXCLUDED_PATHS]),
    whitespaceBlocking,
    verdict: ok ? 'allow' : 'block',
  });

  return Object.freeze({
    ok,
    commitAllowed: ok,
    violations: Object.freeze([...violations]),
    artifact,
  });
}
