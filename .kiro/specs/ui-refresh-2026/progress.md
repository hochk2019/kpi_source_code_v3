# Progress ledger: UI refresh 2026

Append one block per finished task. After a context reset, read this file and `tasks.md`, then
continue from the first unticked task.

## Baseline (2026-11-26, before task 0.1)

- Branch `feat/system-redesign-2026`. Last commits before this spec's work: `289bb27`, `8bc2c32`,
  `20a7337`.
- `node .cutover/measure-shell.mjs`: `48 PASS, 12 FAIL`. Content width 1128px at 1920 and 1000px
  at 1440.
- Guest requests that fail (tabs dashboard, mst-hq, import, teams, rules, adjustments, reports):
  401 `/api/v4/alerts/notifications`, 401 `/api/v4/alerts/notifications/stream`,
  503 `/api/v4/feedback-training/training-resources`, 503 `/api/v4/feedback-training/feedback/summary`,
  401 `/api/v4/shared-sync/storage/mst_rows_v2`, `mst_history_v1`, `audit_logs_v1`,
  `kpi_adjustments_v1`, `kpi_adjustment_settings_v1`, 401 `/api/v4/rules/history`,
  401 `/api/v4/reporting/schedules`.
- Counts in `src/`: 40 `transition-all`, 26 `backdrop-blur`, 1027 raw palette classes.
- Not part of this spec and never to be staged: `.gitignore` (modified), `data/storage.sqlite`
  (staged deletion), `.devin/config.local.json`.
- Beads: epic `cng-7ft6`; `cng-7ft6.1` task 0.1; `.2` task 0.2; `.3` task 0.3; `.4` task 0.4;
  `.5` task 0.5; `.6` umbrella for Phases 1 to 4 (create one bead per task when you start it and
  close the umbrella at the end).

## Template for each task

```
### <task id> <title> — <date>
- Commit: <hash> <subject>
- Bead: <id> closed
- Inventory: GitNexus offline, static inventory. Callers and tests touched: ...
- Verify (last lines of each command):
  ...
- Decisions made: ...
- Left open / beads opened: ...
```

## Log

### 0.1 Hide the notification bell when it cannot work — 2026-11-27
- Bead: cng-7ft6.1
- Inventory: GitNexus offline, static inventory. Callers: src/App.tsx line 402 only; tests notificationCenter/skipLink unaffected.
- Verify (last lines):
  - vitest notificationAccess+notificationCenter+skipLink: `Test Files 3 passed (3)`, `Tests 11 passed (11)`
  - typecheck:frontend: pass (no output errors)
  - lint: `0 errors, 44 warnings` (pre-existing)
  - build:safe: PASS
  - measure-shell: `/api/v4/alerts/notifications` va `/stream` khong con trong danh sach FAIL (con lai feedback-training + shared-sync + reporting/schedules — thuoc task 0.2/0.3/0.5)
- Decisions: dung `auth` (session that) thay `effectiveAuth` nhu spec ghi; nguoi dung co notificationView mac dinh (khong khai bao) van thay chuong — khop mau quyen hien tai.
- Left open: khong.
