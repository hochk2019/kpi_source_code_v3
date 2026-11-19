/**
 * Declaration cutover policy contracts for the v4 production write cutover.
 *
 * Scope (Task 5.1, part 1 of 2): a versioned + approved policy that declares
 * WHO approved the declaration cutover, WHEN, and WHICH declaration scope has
 * been migrated to the relational (PostgreSQL) write route. The builder
 * validates the contract and freezes it so it cannot be mutated after
 * approval.
 *
 * The companion module {@link ./declarationMigrationGuard} consumes an
 * approved, frozen policy to decide whether an importer write may proceed. The
 * migrated scope is resolved ONLY from this approved policy — never from
 * client-declared input.
 *
 * SAFETY: this module is contract-only. It performs no I/O, mutates no
 * persistence, and carries no secret material. Redaction/evidence contracts
 * for audit entries are reused from {@link ./cutoverControlPlane}.
 */

// ---------------------------------------------------------------------------
// Policy contracts
// ---------------------------------------------------------------------------

/**
 * Importer compatibility guard mode. Mirrors the runtime config value parsed
 * from `KPI_API_IMPORTER_COMPAT_GUARD_MODE` (see apps/api/src/apiRuntimeConfig.js):
 *   - `off`            — guard does not block; writes proceed but provenance is
 *                        still recorded so the decision is auditable.
 *   - `block-migrated` — fail-closed: importer writes targeting a migrated
 *                        declaration scope are rejected before any SQLite write.
 */
export type ImporterCompatGuardMode = 'off' | 'block-migrated';

/** Valid guard modes, used for validation. */
export const IMPORTER_COMPAT_GUARD_MODES: readonly ImporterCompatGuardMode[] =
  Object.freeze(['off', 'block-migrated']);

/**
 * A single migrated-scope marker. Identifies a declaration scope that has been
 * migrated to the relational route and therefore must not be written back into
 * SQLite by the importer. The marker is authored by the approved policy — the
 * importer never supplies it.
 *
 * `scopeKey` is a canonical, normalized identifier for the declaration scope
 * (e.g. a declaration key `soTk_nhanh`, a branch code, or a tax code). The
 * guard matches importer records against these markers.
 */
export interface DeclarationMigratedMarker {
  /** Canonical scope key that has been migrated (never from client input). */
  readonly scopeKey: string;
  /** Kind of scope the key addresses. */
  readonly scopeKind: DeclarationScopeKind;
  /** Correlation/evidence reference for when/why this scope was migrated. */
  readonly markerReference: string;
}

/** The kind of declaration scope a migrated marker addresses. */
export type DeclarationScopeKind = 'declaration-key' | 'branch' | 'tax-code';

/** Valid scope kinds, used for validation. */
export const DECLARATION_SCOPE_KINDS: readonly DeclarationScopeKind[] =
  Object.freeze(['declaration-key', 'branch', 'tax-code']);

/**
 * A versioned, approved declaration cutover policy. Once built it is frozen;
 * the migrated markers are resolved exclusively from `migratedMarkers`.
 */
export interface DeclarationCutoverPolicy {
  /** Monotonic policy version identifier (opaque string, e.g. `2026.02.1`). */
  readonly policyVersion: string;
  /** Plan this policy belongs to. */
  readonly planId: string;
  /** Target environment this policy authorizes. */
  readonly targetEnvironmentId: string;
  /** Rollout group governed by the policy (e.g. `declaration-importer`). */
  readonly rolloutGroupId: string;
  /** Redacted principal who approved the policy. */
  readonly approvedBy: string;
  /** ISO-8601 timestamp of approval. */
  readonly approvedAt: string;
  /** Guard mode the policy mandates for importer writes. */
  readonly guardMode: ImporterCompatGuardMode;
  /** Declaration operations covered by the policy (e.g. `ecus-commit`). */
  readonly effectiveOperations: readonly string[];
  /** Immutable list of migrated-scope markers. */
  readonly migratedMarkers: readonly DeclarationMigratedMarker[];
}

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

/** Normalize a scope key to a stable canonical form for matching. */
export function canonicalizeScopeKey(value: string): string {
  return value.trim().toLowerCase();
}

function requireNonEmpty(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`DeclarationCutoverPolicy: "${field}" must be a non-empty string`);
  }
  return value;
}

function freezeMarker(input: DeclarationMigratedMarker): DeclarationMigratedMarker {
  requireNonEmpty(input.scopeKey, 'migratedMarkers[].scopeKey');
  requireNonEmpty(input.markerReference, 'migratedMarkers[].markerReference');
  if (!DECLARATION_SCOPE_KINDS.includes(input.scopeKind)) {
    throw new Error(
      `DeclarationCutoverPolicy: invalid scopeKind "${String(input.scopeKind)}"`,
    );
  }
  return Object.freeze({
    scopeKey: canonicalizeScopeKey(input.scopeKey),
    scopeKind: input.scopeKind,
    markerReference: input.markerReference,
  });
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

/**
 * Build and freeze a {@link DeclarationCutoverPolicy}. Validates required
 * fields, guard mode, scope kinds, and rejects duplicate migrated markers.
 * The resulting object (and its nested arrays/markers) is deeply frozen so an
 * approved policy cannot be mutated after the fact.
 */
export function createDeclarationCutoverPolicy(input: {
  policyVersion: string;
  planId: string;
  targetEnvironmentId: string;
  rolloutGroupId: string;
  approvedBy: string;
  approvedAt: string;
  guardMode: ImporterCompatGuardMode;
  effectiveOperations: readonly string[];
  migratedMarkers: readonly DeclarationMigratedMarker[];
}): DeclarationCutoverPolicy {
  requireNonEmpty(input.policyVersion, 'policyVersion');
  requireNonEmpty(input.planId, 'planId');
  requireNonEmpty(input.targetEnvironmentId, 'targetEnvironmentId');
  requireNonEmpty(input.rolloutGroupId, 'rolloutGroupId');
  requireNonEmpty(input.approvedBy, 'approvedBy');
  requireNonEmpty(input.approvedAt, 'approvedAt');

  if (!IMPORTER_COMPAT_GUARD_MODES.includes(input.guardMode)) {
    throw new Error(
      `DeclarationCutoverPolicy: invalid guardMode "${String(input.guardMode)}"`,
    );
  }

  if (!Array.isArray(input.effectiveOperations) || input.effectiveOperations.length === 0) {
    throw new Error('DeclarationCutoverPolicy: effectiveOperations must be non-empty');
  }
  const operations: string[] = [];
  const opSeen = new Set<string>();
  for (const op of input.effectiveOperations) {
    const normalized = requireNonEmpty(op, 'effectiveOperations[]').trim();
    if (opSeen.has(normalized)) {
      throw new Error(`DeclarationCutoverPolicy: duplicate operation "${normalized}"`);
    }
    opSeen.add(normalized);
    operations.push(normalized);
  }

  const markers: DeclarationMigratedMarker[] = [];
  const markerSeen = new Set<string>();
  for (const marker of input.migratedMarkers ?? []) {
    const frozen = freezeMarker(marker);
    const dedupeKey = `${frozen.scopeKind}::${frozen.scopeKey}`;
    if (markerSeen.has(dedupeKey)) {
      throw new Error(
        `DeclarationCutoverPolicy: duplicate migrated marker ${dedupeKey}`,
      );
    }
    markerSeen.add(dedupeKey);
    markers.push(frozen);
  }

  return Object.freeze({
    policyVersion: input.policyVersion,
    planId: input.planId,
    targetEnvironmentId: input.targetEnvironmentId,
    rolloutGroupId: input.rolloutGroupId,
    approvedBy: input.approvedBy,
    approvedAt: input.approvedAt,
    guardMode: input.guardMode,
    effectiveOperations: Object.freeze([...operations]),
    migratedMarkers: Object.freeze([...markers]),
  });
}

// ---------------------------------------------------------------------------
// Migrated-marker lookup (resolved ONLY from the approved policy)
// ---------------------------------------------------------------------------

/** A resolved scope candidate derived from an importer record. */
export interface DeclarationScopeCandidate {
  readonly scopeKind: DeclarationScopeKind;
  readonly scopeKey: string;
}

/**
 * Look up whether any of the provided scope candidates matches a migrated
 * marker in the approved policy. Returns the first matching marker or
 * `undefined`. The lookup never trusts the candidate to declare "migrated"
 * status — it only compares canonicalized scope keys against the approved
 * policy's marker set.
 */
export function findMigratedMarker(
  policy: DeclarationCutoverPolicy,
  candidates: readonly DeclarationScopeCandidate[],
): DeclarationMigratedMarker | undefined {
  for (const candidate of candidates) {
    const key = canonicalizeScopeKey(candidate.scopeKey);
    const match = policy.migratedMarkers.find(
      (marker) => marker.scopeKind === candidate.scopeKind && marker.scopeKey === key,
    );
    if (match) {
      return match;
    }
  }
  return undefined;
}

/** True if the policy governs the given declaration operation. */
export function policyCoversOperation(
  policy: DeclarationCutoverPolicy,
  operation: string,
): boolean {
  return policy.effectiveOperations.includes(operation.trim());
}
