# Progress: KPI points by declaration date

Ledger of the run. After every task append: task id, bead id, commit hash, the last lines of each
Verify command, decisions taken under rule 5 of `tasks.md`, and anything left open.

## 2026-12-04 — spec written

- Lan's decisions: 1A (ngày tờ khai decides), 2A (every change of the rules in force asks the start
  date, default today), 3A (the past is frozen at go-live, no replay of earlier saves).
- Review facts used by the spec (probe on the test stack `kpi_cutover`, read only):
  one rule set (`rule-v2`, active, version 78, `applyFrom` 2026-12-02, 1 307 bytes);
  79 history snapshots over 3 days, largest 1 326 bytes; 375 declarations dated 2026-09-04 to
  2026-11-26, none without date.
- Technical decisions T1 to T16 are in `requirements.md` section 2. Two of them change visible
  behaviour and were reported to Lan with the spec: T9 (the set in force cannot be deleted any more)
  and T2 (a save from D replaces every rule period that starts on or after D).
- Next: task A1.

## 2026-12-04 — A1 pure module `ruleTimeline.js` (bead `cng-ot2n.1`)

- Files: new `packages/domain/src/ruleTimeline.js`, `ruleTimeline.d.ts`, `tests/ruleTimeline.test.js`.
- Red first: the test file failed with `Failed to resolve import "../packages/domain/src/ruleTimeline.js"`.
- Verify (run now):
  - `pnpm exec vitest run tests/ruleTimeline.test.js --maxWorkers=2` → `Test Files 1 passed (1)`, `Tests 26 passed (26)`.
  - Node import from the repo root → `exports: applyPlannedEntry,isYmd,normalizeRuleTimeline,planSupersede,resolveRuleEntry,resolveRuleForDate,ruleTimelineKey,timelinePeriods,vietnamYmd`.
  - `pnpm lint` → exit 0, `22 problems (0 errors, 22 warnings)` (baseline, none in the new files).
  - `pnpm run typecheck:frontend` exit 0; `pnpm run typecheck:server-v4` exit 0.
- Decisions under rule 5: `resolveRuleEntry` does not rely on the order of its input (it scans for the
  latest start date), so a caller that forgets to normalise still gets the right entry;
  `applyPlannedEntry` with an invalid start date returns the timeline unchanged (the entry is dropped
  by `normalizeRuleTimeline`). Extra tests beyond the design tables: `isYmd`, `resolveRuleForDate`,
  `applyPlannedEntry`, `ruleTimelineKey`, no mutation of the input.
- Open: nothing.
