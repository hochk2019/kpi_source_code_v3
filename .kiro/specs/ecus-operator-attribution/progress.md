# Progress ledger: ecus-operator-attribution

Epic bead: cng-ubvz. Newest entry on top. After each task append: task id, commit hash, the last
lines of every Verify command, and anything left open.

## 2026-12-06 - Becomes run 2 of the "Tờ khai" upgrade; amendment written (not started)

- Lan asked for MSTs worked by several people to be split automatically from the ECUS history
  and described the shared machine `MRONE`. Second ECUS survey (read only): facts E15 to E21 in
  `amendment-2026-12-06.md`. Result: walking official, draft, provisional machine and skipping
  shared machines resolves MST 2300861878 completely to Đặng Thu Hà or Lê Thị Hồng Hạnh, and the
  MST of declaration 108884673110 except the declarations transmitted only by shared or outside
  machines.
- Written: `amendment-2026-12-06.md` (new rules with test tables, machine kind `shared`, split
  mode per MST, automatic decision `auto`, SQL view for filtering, migration 022, list of run 1
  as the host of the interface), `handoff-prompt.md` (prompt 0 merge, prompt 1 execute, prompt 2
  accept). `tasks.md` header points to the amendment.
- Not verified: the SQL view of amendment section 4 was not run. Task A0 creates it in a
  rolled-back transaction and compares it with `operatorState` before anything is built.
- Order: after task D3 of `.kiro/specs/declarations-page-upgrade/`.
- Next: task A0 (acceptance model of run 1), then A1.

## 2026-12-01 - Spec written (not started)

- Done: requirements.md, design.md, tasks.md written after reading the real ECUS database (SELECT
  only) for declarations 108875275500 (made and transmitted on machine MRHOC) and 108863684750
  (XML import transmitted by machine PG3-PC). The query of design section 4 was run on the real
  database: 7 days, 852 rows, 11.6 seconds; both declarations returned the expected facts.
- Numbers of the survey are in task.md (entry "Khao sat 2026-12-01").
- Decisions of Lan: L1 to L8 in requirements section 2.
- Order: start after spec kpi-reconcile-and-rules is finished (shared files).
- Recommendation to Lan and IT, not a code task: a read-only ECUS account for the KPI system
  instead of sa.
- Next: task A1.
