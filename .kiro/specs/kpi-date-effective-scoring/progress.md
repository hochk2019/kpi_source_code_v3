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
