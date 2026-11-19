import { describe, expect, it } from 'vitest';

import {
  verifyInventoryStaging,
  isHardExcluded,
  normalizePath,
  HARD_EXCLUDED_PATHS,
} from '../../server-v4/src/cutover/inventoryStagingVerifier.ts';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function entry(overrides = {}) {
  return {
    path: 'server-v4/src/foo.ts',
    gitStatus: 'modified',
    scope: 'control-plane',
    disposition: 'include',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Path helpers
// ---------------------------------------------------------------------------

describe('path helpers', () => {
  it('normalizePath collapses backslashes and ./ prefixes', () => {
    expect(normalizePath('data\\storage.sqlite')).toBe('data/storage.sqlite');
    expect(normalizePath('./backend-v4-start.log')).toBe('backend-v4-start.log');
  });

  it('isHardExcluded matches both excluded files regardless of separator', () => {
    expect(isHardExcluded('data/storage.sqlite')).toBe(true);
    expect(isHardExcluded('data\\storage.sqlite')).toBe(true);
    expect(isHardExcluded('backend-v4-start.log')).toBe(true);
    expect(isHardExcluded('server-v4/src/foo.ts')).toBe(false);
  });

  it('exposes exactly the two hard-excluded files', () => {
    expect([...HARD_EXCLUDED_PATHS].sort()).toEqual(
      ['backend-v4-start.log', 'data/storage.sqlite'],
    );
  });
});

// ---------------------------------------------------------------------------
// Happy path
// ---------------------------------------------------------------------------

describe('verifyInventoryStaging - allow', () => {
  it('allows a clean include/exclude/defer inventory with approved staging', () => {
    const result = verifyInventoryStaging({
      inventory: [
        entry({ path: 'server-v4/src/a.ts', disposition: 'include' }),
        entry({ path: 'server-v4/src/b.ts', disposition: 'exclude' }),
        entry({ path: 'docs/notes.md', disposition: 'defer' }),
      ],
      stagingManifest: [{ path: 'server-v4/src/a.ts' }],
      whitespaceFindings: [],
    });
    expect(result.ok).toBe(true);
    expect(result.commitAllowed).toBe(true);
    expect(result.violations).toHaveLength(0);
    expect(result.artifact.verdict).toBe('allow');
    expect(result.artifact.approvedPaths).toEqual(['server-v4/src/a.ts']);
    expect(result.artifact.excludedPaths).toEqual(['server-v4/src/b.ts']);
    expect(result.artifact.deferredPaths).toEqual(['docs/notes.md']);
  });

  it('allows staging a specific approved hunk', () => {
    const result = verifyInventoryStaging({
      inventory: [entry({ path: 'server-v4/src/a.ts', disposition: 'include' })],
      stagingManifest: [{ path: 'server-v4/src/a.ts', hunkId: 'h1' }],
    });
    expect(result.ok).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// One-entry-per-change enforcement
// ---------------------------------------------------------------------------

describe('verifyInventoryStaging - inventory integrity', () => {
  it('flags duplicate inventory entries for the same change', () => {
    const result = verifyInventoryStaging({
      inventory: [
        entry({ path: 'server-v4/src/a.ts' }),
        entry({ path: 'server-v4/src/a.ts', disposition: 'exclude' }),
      ],
      stagingManifest: [],
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.code)).toContain(
      'DUPLICATE_INVENTORY_ENTRY',
    );
  });

  it('flags a change with an invalid/missing disposition', () => {
    const result = verifyInventoryStaging({
      inventory: [entry({ path: 'server-v4/src/a.ts', disposition: 'maybe' })],
      stagingManifest: [],
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.code)).toContain('MISSING_DISPOSITION');
  });
});

// ---------------------------------------------------------------------------
// Hard exclusions
// ---------------------------------------------------------------------------

describe('verifyInventoryStaging - hard exclusions', () => {
  it('rejects marking a hard-excluded file as include', () => {
    const result = verifyInventoryStaging({
      inventory: [entry({ path: 'data/storage.sqlite', disposition: 'include' })],
      stagingManifest: [],
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.code)).toContain(
      'HARD_EXCLUDED_INCLUDE',
    );
    // A hard-excluded include must not count as approved.
    expect(result.artifact.approvedPaths).not.toContain('data/storage.sqlite');
  });

  it('rejects staging a hard-excluded file even if inventory excludes it', () => {
    const result = verifyInventoryStaging({
      inventory: [
        entry({ path: 'backend-v4-start.log', disposition: 'exclude' }),
      ],
      stagingManifest: [{ path: 'backend-v4-start.log' }],
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.code)).toContain(
      'HARD_EXCLUDED_STAGED',
    );
  });

  it('allows the excluded files when correctly dispositioned as exclude and not staged', () => {
    const result = verifyInventoryStaging({
      inventory: [
        entry({ path: 'data/storage.sqlite', disposition: 'exclude' }),
        entry({ path: 'backend-v4-start.log', disposition: 'exclude' }),
        entry({ path: 'server-v4/src/a.ts', disposition: 'include' }),
      ],
      stagingManifest: [{ path: 'server-v4/src/a.ts' }],
    });
    expect(result.ok).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Staging integrity
// ---------------------------------------------------------------------------

describe('verifyInventoryStaging - staging integrity', () => {
  it('flags a staged path with no inventory entry', () => {
    const result = verifyInventoryStaging({
      inventory: [entry({ path: 'server-v4/src/a.ts', disposition: 'include' })],
      stagingManifest: [{ path: 'server-v4/src/ghost.ts' }],
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.code)).toContain(
      'STAGED_WITHOUT_INVENTORY',
    );
  });

  it('flags a staged path that is excluded/deferred (not approved)', () => {
    const result = verifyInventoryStaging({
      inventory: [entry({ path: 'server-v4/src/a.ts', disposition: 'defer' })],
      stagingManifest: [{ path: 'server-v4/src/a.ts' }],
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.code)).toContain('STAGED_NOT_APPROVED');
  });
});

// ---------------------------------------------------------------------------
// Whitespace gating
// ---------------------------------------------------------------------------

describe('verifyInventoryStaging - whitespace gate', () => {
  it('blocks commit on an unresolved whitespace error in a staged file', () => {
    const result = verifyInventoryStaging({
      inventory: [entry({ path: 'server-v4/src/a.ts', disposition: 'include' })],
      stagingManifest: [{ path: 'server-v4/src/a.ts' }],
      whitespaceFindings: [{ path: 'server-v4/src/a.ts', resolved: false }],
    });
    expect(result.ok).toBe(false);
    expect(result.artifact.whitespaceBlocking).toBe(1);
    expect(result.violations.map((v) => v.code)).toContain(
      'UNRESOLVED_WHITESPACE',
    );
  });

  it('allows commit when the whitespace error is resolved', () => {
    const result = verifyInventoryStaging({
      inventory: [entry({ path: 'server-v4/src/a.ts', disposition: 'include' })],
      stagingManifest: [{ path: 'server-v4/src/a.ts' }],
      whitespaceFindings: [{ path: 'server-v4/src/a.ts', resolved: true }],
    });
    expect(result.ok).toBe(true);
  });

  it('allows commit when the offending path is excluded from staging', () => {
    const result = verifyInventoryStaging({
      inventory: [
        entry({ path: 'server-v4/src/a.ts', disposition: 'include' }),
        entry({ path: 'server-v4/src/dirty.ts', disposition: 'exclude' }),
      ],
      stagingManifest: [{ path: 'server-v4/src/a.ts' }],
      whitespaceFindings: [{ path: 'server-v4/src/dirty.ts', resolved: false }],
    });
    expect(result.ok).toBe(true);
    expect(result.artifact.whitespaceBlocking).toBe(0);
  });

  it('blocks a hunk-level whitespace error covered by a whole-file staged entry', () => {
    const result = verifyInventoryStaging({
      inventory: [entry({ path: 'server-v4/src/a.ts', disposition: 'include' })],
      stagingManifest: [{ path: 'server-v4/src/a.ts' }],
      whitespaceFindings: [
        { path: 'server-v4/src/a.ts', hunkId: 'h2', resolved: false },
      ],
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.code)).toContain(
      'UNRESOLVED_WHITESPACE',
    );
  });
});
