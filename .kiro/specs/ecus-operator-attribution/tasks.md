# Tasks: who really made a declaration

> **Status 2026-12-06: this spec is RUN 2 of the upgrade of "Tờ khai". Not started. Do not
> start before `amendment-2026-12-06.md` has been merged (task A0 there).** Epic bead
> `cng-ubvz`. Run 1 is `.kiro/specs/declarations-page-upgrade/`; this spec starts only after its
> task D3. Until A0 is done, `amendment-2026-12-06.md` wins over this file, `requirements.md` and
> `design.md` wherever they differ (new rules for shared machines and MSTs worked by several
> people, migration number 022, the list of run 1 instead of `src/components/dataImporter/`).
> Prompt for the executing model: `handoff-prompt.md`.

Read in this order before any task: `AGENTS.md`, `.devin/skills/kpi-delivery-workflow/SKILL.md`,
`requirements.md`, `design.md`, `progress.md`, then the task. For tasks of group D also read
`.devin/skills/kpi-ui-craft/SKILL.md`.

## Rules for every task

1. One task = one bead = one local commit (if the prompt that started the run allows local
   commits; otherwise leave the work uncommitted and say so). Follow the order at the end. Finish
   a task completely (rule 6) before the next one.
2. Before editing an existing function: list its callers and the tests that call or mock it
   (`pnpm codegraph:sync`, then `pnpm exec codegraph callers <symbol>`; cross-check with
   `git grep -n`). A changed signature changes every caller and every mock in the same task.
3. Test first. Where a task has a test table, each row is one red-then-green cycle. Expected
   values come from the tables of `design.md`, never from the code under test.
4. Never: push; `--no-verify`; `--amend` after a failed hook; `git stash`, `git worktree`,
   `git reset --hard`, `git clean`; edit a file under `server-v4/src/migration/files/` other than
   the new `022_*` and `index.ts`; touch `data/storage.sqlite`, production or the Docker stack
   `congno-*`; add a dependency; skip or delete a test to get green; print or store a secret.
5. **ECUS**: never connect to the real ECUS database (`Server` / `ECUS5VNACCS`) from a task. The
   only exception is the optional step of task E3, and only when Lan asks for it in that run.
   Never write a statement for ECUS that is not a single SELECT. Never change
   `ECUS_OPERATOR_QUERY`; if it seems wrong, stop and report.
6. Stop and ask Lan (in Vietnamese, 2-3 options, a recommendation) only when: a "Stop if" is hit;
   a file or symbol named in the task does not exist; a test outside the task fails and the cause
   is not your change and is not small; three fix attempts on one problem have failed; a visible
   product choice is not covered by the spec. Everything else: decide, note it in `progress.md`,
   continue.
7. A task is finished only when: steps done; its tests green; every "Verify" command run now and
   its last lines pasted into `progress.md`; the task ticked here; the bead closed (create it
   first: `bd create "ecus-operators <task id> <short title>" -t task -p 2 --parent cng-ubvz`, no
   parentheses in titles); `task.md` updated (5 lines Done / Verify / Risk / Decision / Next);
   `docs/open-backlog.md` reconciled; `pnpm bd:check` OK; then the commit of rule 1 (stage only
   the files of the task with `git add -- <paths>`).
8. Heavy runs (AGENTS.md section 3): one at a time; full suites only through `pnpm test:safe:all`;
   builds only through `pnpm run build:safe`. Single test files:
   `pnpm exec vitest run <file> --maxWorkers=2` (frontend) and the same with `--environment node`
   (files under `tests/server-v4/`).
9. Test stack (AGENTS.md section 8): after a server change `pnpm run build:server-v4`,
   `node .cutover/run-migration.mjs`, restart `pwsh -NoProfile -File .cutover/start-api.ps1` and
   `.cutover/start-forward.ps1` in the background; interface preview
   `pwsh -NoProfile -File .cutover/run-ui-preview.ps1` (port 4180) after `pnpm run build:safe`.
   The test stack has no ECUS: facts are inserted with SQL by the acceptance scripts. Stop the
   servers you started when the run ends.
10. Shell: on this machine text between backticks, `$name` and `$(...)` are mangled when a
    command goes through WSL bash. Write and edit files that contain them with the file tools,
    not with `sed` or heredocs; check `git diff --stat` after every shell edit.
11. A pure function reads no clock: `today` and `now` are parameters.

Test data for anything written to the test stack: declaration numbers `999000000021` to
`999000000029`, MST `0999000031`, machines `ZZTEST-PC1` to `ZZTEST-PC5`. Delete what you create;
print row counts before and after.

---

## Group A: rules and database

- [ ] **A1 Pure rules** (R3, L1 to L5, T3). Difficulty LOW.
  - Files: create `packages/domain/src/operatorRules.js`, `operatorRules.d.ts`; edit
    `packages/domain/src/index.js`, `index.d.ts`; create `tests/operatorRules.test.js`.
  - Steps: design section 3, functions in the order `normalizePcName`, `samePerson`,
    `transmitOf`, `ownerOn`, `operatorState`, `suggestOwner`.
  - Not allowed: imports; reading the clock; a default for `declaredAt`.
  - Tests: every row of tables 3.2 (16 rows), 3.3 (5 rows), 3.4 (7 rows), plus:

    | Input | Expected |
    |---|---|
    | `normalizePcName('  MrHoc ')`, `(null)` | `'MRHOC'`, `''` |
    | `samePerson('Nguyễn Văn Học', 'nguyen van hoc')` | true |
    | `samePerson('', '')` | false |
    | `ownerOn` with periods `''..'2026-06-30'` and `'2026-07-01'..''`, dates `2026-06-30`, `2026-07-01` | first owner, second owner |
    | `ownerOn(owners, 'MRHOC', '')` | `''` |

  - Verify: `pnpm exec vitest run tests/operatorRules.test.js --maxWorkers=2`;
    `pnpm run typecheck:frontend`; `pnpm run typecheck:server-v4`.

- [ ] **A2 Migration 019** (T4). Difficulty MEDIUM.
  - Files: create `server-v4/src/migration/files/022_ecus_operators.ts` (version 22 — amendment T16); edit
    `server-v4/src/migration/files/index.ts`, `tests/server-v4/migrationFiles.test.ts`.
  - Steps: design section 2. Copy the overlap function and trigger of
    `016_mst_assignment_periods.ts`, renamed `ecus_machine_owners_no_overlap` /
    `trg_ecus_machine_owners_no_overlap`, comparing rows of the same `pc_name`. Build the server,
    run `node .cutover/run-migration.mjs` twice on the test stack.
  - Not allowed: `CREATE EXTENSION`; editing migrations 001-018.
  - Done when (paste the outputs): the four tables exist; inserting two overlapping owner rows
    for `ZZTEST-PC1` with SQL fails with code `23P01`; the rows are deleted afterwards.
  - Verify: `pnpm exec vitest run tests/server-v4/migrationFiles.test.ts tests/server-v4/migrationEngine.test.js --environment node --maxWorkers=2`;
    `pnpm run typecheck:server-v4`.

## Group B: facts from ECUS

- [ ] **B1 Query constant and bridge function** (R1.4, R7.1, T1, T2). Difficulty MEDIUM.
  - Files: create `packages/backend-shared/src/ecus/operatorQuery.js`, `operatorQuery.d.ts`; edit
    `bridgeService.js`, `bridgeService.d.ts`, `index.js`, `index.d.ts` of the same folder; edit
    `server-v4/src/modules/declarations/ecusCoDiscrepancyRunner.ts`; create
    `tests/server-v4/ecusOperatorQuery.test.js`, `tests/server-v4/ecusOperatorFetch.test.js`.
  - Steps: design section 4. Copy the query text character for character.
  - Tests:

    | Case | Expected |
    |---|---|
    | query text, case-insensitive whole words | none of INSERT, UPDATE, DELETE, MERGE, DROP, ALTER, CREATE, TRUNCATE, EXEC, EXECUTE, INTO |
    | query text | contains `@from` and `@to`; every `dbo.` table reference is followed (after its alias) by `WITH (NOLOCK)` (count of `dbo.` equals count of `WITH (NOLOCK)`); no `;` |
    | query text | does not contain ` AS off` |
    | `fetchDeclarationOperators` with a fake pool, range of 7 days | one `query` call with the constant; inputs `from` and `to` set; returns the recordset |
    | range of 8 days | rejects with "Khoảng ngày lấy thông tin máy tối đa 7 ngày." and no query |
    | no server configured | rejects with the same sentence `fetchDeclarations` uses |

  - Verify: the two test files with `--environment node`; `pnpm run typecheck:server-v4`;
    `pnpm test:safe:server`.

- [ ] **B2 Store and `recordRange`** (R1.1 to R1.3, R1.6, R2.1). Difficulty MEDIUM.
  - Files: create `server-v4/src/modules/ecus-operators/postgresEcusOperatorsStore.ts`,
    `ecusOperatorsService.ts`; tests `tests/server-v4/postgresEcusOperatorsStore.test.js`,
    `tests/server-v4/ecusOperatorsService.test.js`.
  - Steps: `upsertFacts`, `ensureMachines` of design 5.1; `mapOperatorRow` and `recordRange` of
    design 4 (last paragraph) and 5.3 (last paragraph).
  - Tests:

    | Case | Expected |
    |---|---|
    | raw row of declaration 108875275500 (design 4: official `MRHOC` `2026-12-01 17:13:12`, local 1, provisional `MRHOC` `2026-12-01 15:24:01`, draft `MRHOC` 31 `2026-12-01 15:23:57`, xml 0) | mapped facts with the same values, booleans true/false |
    | raw row of 108863684750 (xml 1, official `PG3-PC` `2026-11-27 00:00:00`, local 0, no draft) | `isImportXml` true, `officialLocal` false, `draftPc` `''`, `draftFields` 0 |
    | machine name ` MrHoc ` | `MRHOC` |
    | two raw rows with the same number, one without `official_pc` | the one with `official_pc` kept |
    | `so_tk` empty | row skipped |
    | `recordRange` of 20 days | `fetchOperators` called 3 times with consecutive ranges of at most 7 days, oldest first; counts added |
    | step 2 throws | resolves; `failed` starts with "Chưa lấy được thông tin máy từ ECUS:"; step 1 stored; step 3 not called |
    | 3 machine names, 1 new | `machinesAdded` 1 |

  - Verify: the two test files; `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.

- [ ] **B3 Synchronisation hook and reading** (R1.1 to R1.3, design 5.4, 5.5 first paragraph).
  Difficulty MEDIUM.
  - Files: edit `declarationsImportService.ts`, `declarationsRoutes.ts`,
    `server-v4/src/app/build-v4-app.ts`, `postgresDeclarationAsyncReader.ts`; their tests.
  - Not allowed: calling `recordRange` for Excel commits or when the payload carried `rawRows`;
    letting its failure fail the commit.
  - Tests: commit from ECUS → `recordRange` called once with the range of the source and the
    response has `operators`; commit with `rawRows` → not called, `operators: null`; reader: a
    joined row maps to `row.operator` with the facts and `decision`; no facts → `operator: null`.
  - Done when: on the test stack `GET /api/v4/declarations/page?pageSize=1`
    returns a row that has the key `operator`.
  - Verify: the edited test files; `pnpm test:safe:server`; typecheck.

## Group C: machines, settlement, re-apply (server)

- [ ] **C1 Module, machines API** (R2, design 5.2 `machinePlan`, 5.3). Difficulty HIGH.
  - Files: create `ecus-operators.module.ts`, `machinePlan.ts`, `ecusOperatorsRoutes.ts` in
    `server-v4/src/modules/ecus-operators/`; extend the store and the service; edit
    `server-v4/src/app/build-v4-app.ts`, `server-v4/src/index.ts`; tests
    `tests/server-v4/machinePlan.test.js`, `tests/server-v4/ecusOperatorsRoutes.test.js`, store
    tests.
  - Steps: register the module the way `hq-agencies` is registered; routes `GET /machines`,
    `PUT /machines/:pcName`, `POST /machines/mark-external`, `GET /mst-summary`, `POST /refetch`.
    Find the permission `POST /api/v4/mst-assignments/batch` checks and use the same for the two
    machine writes.
  - Tests: every row of the `machinePlan` table of design 5.2, plus:

    | Case | Expected |
    |---|---|
    | `GET /machines` as guest | 200, read only data |
    | pending machine `MRHOC`, roster has one "Nguyễn Văn Học" | `suggestion: { kind: 'staff', staffName: 'Nguyễn Văn Học' }` |
    | pending machine, stats `xmlOnly` and 1 tax code, no name match | `suggestion: { kind: 'external' }` |
    | `PUT` without permission | 403 |
    | `PUT` owners overlapping | 409 `machine_owner_overlap`, message names the machine and both ranges as dd/mm/yyyy |
    | store rejects with `{ code: '23P01' }` | 409 `machine_owner_overlap` |
    | `POST /mark-external` with 2 names | both `external`, owners removed |
    | `POST /refetch` of 8 days | 400 |
    | `POST /refetch`, runner throws | 502 `ecus_unavailable` |
    | any route, SQLite mode | 501 `not_supported` |

  - Verify: the test files; typecheck; `pnpm run lint:server-v4`; `pnpm test:safe:server`.

- [ ] **C2 Settlement and search filter** (R4, design 5.2 `settlePlan`, 5.3, 5.5). Difficulty HIGH.
  - Files: create `settlePlan.ts`; extend store, service, routes; edit
    `declarations/declarationsController.ts`, `packages/domain/src/declSearch.js`; tests
    `tests/server-v4/settlePlan.test.js`, route and store tests, the declSearch test.
  - Tests: every row of the `settlePlan` table and its extra cases, plus:

    | Case | Expected |
    |---|---|
    | store `applySettlement` with 2 `actual` changes | one transaction; declarations UPDATE whose text contains `reviewed = FALSE`; 2 decision upserts; 2 events `operator_decision` |
    | `POST /settle` with `expectedWillChange` different from the plan | 409 `preview_stale`, nothing written |
    | `POST /settle` choice `clear` on an `actual` decision | staff restored to `staff_before`, decision row deleted, event written |
    | user without the permission to edit declarations | 403 |
    | search with `operatorState=mismatch` over rows in states mismatch, match, external | 1 row |

  - Verify: the test files; typecheck; lint; `pnpm test:safe:server`.

- [ ] **C3 Re-apply leaves settled declarations alone** (R6, design 5.6). Difficulty LOW.
  - Files: edit `mst-assignments/mstReapplyPlan.ts`, `postgresMstReapplyStore.ts`,
    `src/components/mst-periods/dialogs/ReapplyDialog.jsx`; tests
    `tests/server-v4/mstReapplyPlan.test.js`, `tests/server-v4/postgresMstReapplyStore.test.js`,
    the dialog test.
  - Tests: candidate with `operator_decided: true` that would change → `skippedOperatorDecision`
    1, `willChange` 0, also with `includeManual: true`; reviewed and decided → `skippedReviewed`;
    unchanged and decided → `unchanged`; the dialog shows "1 làm hộ đã chốt".
  - Verify: the test files; `pnpm test:safe:server`; the dialog test.

## Group D: browser

Before D1: screenshots of "Gán MST và Đại lý" and of the declarations list at 1440 and 390,
light and dark, into `.tmp/ecus-operators/before/`.

- [ ] **D1 Tab "Máy tính"** (R2.5, R2.6, design 6.1). Difficulty MEDIUM.
  - Files: `src/components/ecus-machines/*` (design section 1), `MstHqContainer.tsx`; tests
    `tests/machineModel.test.js`, `tests/ecusMachinesApi.test.js`, `tests/machinesTab.test.jsx`.
  - Tests:

    | Case | Expected |
    |---|---|
    | `assignOwner([], 'A', '')` | `[{ staffName: 'A', effectiveFrom: '', effectiveTo: '' }]` |
    | `changeOwner([{ A, '', '' }], 'B', '2026-12-01')` | A ends `2026-11-30`; B from `2026-12-01`, open |
    | `changeOwner` with a date not after the start of the running period | throws "Ngày đổi phải sau ngày bắt đầu của người đang phụ trách." |
    | table | pending machines first; the suggestion shown with the button "Gán" |
    | "Gán" on a suggestion, server answers 200 | `PUT` sent with kind `staff` and the owner; toast only after the response; row updated |
    | server answers 409 | the sentence shown in the dialog; dialog stays open; no toast |
    | "Đánh dấu N máy gợi ý là máy ngoài" | one `POST /machines/mark-external` with those names |
    | guest | table visible, no action |
    | URL `?tab=mst-hq&mstTab=machines` | the tab is selected |

  - Verify: the tests; `pnpm run typecheck:frontend`; `pnpm lint`.

- [ ] **D2 List: column, badge, cards, filter** (R4.1, R5.1, design 6.2). Difficulty MEDIUM.
  - Files: `src/components/declarations/operator/*` except `SettleDialog.jsx`; the edits named in
    design section 1 for the list.
  - Tests: `rowOperatorState` uses `row.operatorState` when present and computes otherwise; the
    cell shows the staff name for a mapped machine and the machine name otherwise; each badge of
    the table of 6.2; URL `?operatorState=mismatch` starts the filter and
    `loadSavedRows({ preserveFilters: true })` keeps it; cards hidden at 0; the pending card links
    to the machines tab; guest sees column and badges.
  - Verify: the tests; typecheck; lint.

- [ ] **D3 "Xử lý lệch" dialog and the handover deep link** (R4.2 to R4.5, T10, design 6.3).
  Difficulty HIGH.
  - Files: `SettleDialog.jsx`, `operatorApi.js`, `operatorCopy.js`, the selection bar of the list;
    `src/components/mst-periods/model/urlState.js`, `MstPeriodsTab.jsx`; tests.
  - Tests:

    | Case | Expected |
    |---|---|
    | open with 3 selected keys | preview requested with those keys and choice `actual` |
    | change the choice | preview requested again with the new choice |
    | primary button | `/settle` called with `expectedWillChange`; toast after the response; list reloaded with `preserveFilters: true`; machines data refreshed |
    | 409 `preview_stale` | sentence shown; preview requested again |
    | `willChange` 0 | primary button disabled; the reasons shown |
    | MST section | one line per MST and actual operator with the count and a link carrying `mst`, `handoverTo`, `handoverFrom` |
    | `urlState` parse of `?mst=0999000031&handoverTo=Tr%E1%BA%A7n%20Th%E1%BB%8B%20B&handoverFrom=2026-07-23` | the three values; serialising a state without them adds nothing |
    | `MstPeriodsTab` with those parameters | panel of the MST open, handover dialog open with person and date prefilled, parameters removed from the URL |
    | read-only user | no "Xử lý lệch" |

  - Verify: the tests; `pnpm test:safe`; typecheck; lint.

- [ ] **D4 MST panel line, suggestion for unassigned rows, wizard line, "Lấy lại thông tin máy"**
  (R1.5, R5.2, R5.3, design 6.4). Difficulty MEDIUM.
  - Tests: panel line "90 ngày qua: 12/15 tờ do Học (máy MRHOC) truyền" from a fake summary; hidden
    at total 0 and on error; staff cell of an `unassigned` row shows "Gợi ý: …"; wizard line for
    `operators` with and without `failed`; refetch of 20 days → 3 requests in order, progress
    text, stop at the first failure with the sentence.
  - Verify: the tests; typecheck; lint; `pnpm run build:safe`.

## Group E: real acceptance

- [ ] **E1 API acceptance on the test stack** (R7.2). Difficulty MEDIUM.
  - Files: create `.cutover/accept-ecus-operators-api.mjs` (structure of
    `.cutover/accept-mst-periods-api.mjs`; database access the way `accept-save-paths-lib.mjs`
    does it).
  - Phases (PASS/FAIL per check, exit 1 on any FAIL):
    - `a` setup: print row counts of `declarations`, `declaration_operators`,
      `declaration_operator_decisions`, `ecus_machines`, `ecus_machine_owners`,
      `declaration_events`, `mst_assignments`. File-commit four declarations of MST `0999000031`
      (`999000000021` to `...024`, dates in the current month). Assign the MST to an existing
      roster member P1 through the API of "Gán MST". Insert facts with SQL: `...021` official
      `ZZTEST-PC1` local; `...022` official `ZZTEST-PC2` local; `...023` xml, official
      `ZZTEST-PC3`, not local; `...024` only provisional `ZZTEST-PC4` local. Insert the four
      machines as `pending`.
    - `b` machines: `GET /machines` lists the four with `declarations90 >= 1`; `PUT` `ZZTEST-PC1`
      → staff P1; `PUT` `ZZTEST-PC2` → staff P2 (another roster member); overlapping owners → 409;
      guest `GET` 200, guest `PUT` 401.
    - `c` states through `/imports/search`: `...021` `match`; `...022` `mismatch` with
      `operatorActualStaff` P2; `...023` `external`; `...024` `pending_machine`;
      `operatorState=mismatch` returns exactly `...022`.
    - `d` settlement: preview `actual` for `...022` → `willChange` 1; apply with a wrong expected
      number → 409; apply → staff of `...022` is P2 in the database, an event `operator_decision`
      exists, state `settled_actual`; re-apply preview of "Gán MST" for the MST →
      `skippedOperatorDecision` 1 and `...022` not in `willChange`; `clear` → staff back to P1,
      state `mismatch`; `keep` → state `settled_keep`, staff still P1; mark `...022` reviewed and
      try `actual` → `skippedReviewed` 1.
    - `e` owner by date: `PUT` `ZZTEST-PC2` owners P2 until yesterday's date of the declaration
      minus one day → state of `...022` (after `clear`) is `pending_machine`.
    - `cleanup`: delete the declarations, their events, facts, decisions, machines, owners and the
      MST period; print the counts (equal to phase `a`).
  - Done when: only PASS; counts equal; output pasted into `progress.md`.

- [ ] **E2 Browser acceptance** (R7.2). Difficulty MEDIUM.
  - Files: create `.cutover/accept-ecus-operators-ui.mjs` (copy
    `.cutover/accept-mst-periods-ui.mjs`; 1 worker; port 4180).
  - Checks (after phases `a` and `b` of E1):
    1. tab "Máy tính": the four machines listed; `ZZTEST-PC4` shows "Chờ quy đổi"; assign it to P1
       in the dialog: toast, row shows P1; reload: still so;
    2. list: cards "Lệch người làm (1)" and no "Máy chờ quy đổi" for the test rows after step 1;
       click the mismatch card: URL has `operatorState=mismatch`, the list shows `...022`; reload
       keeps the filter; column "Người truyền" shows P2 and the badge "Lệch người làm"; `...023`
       shows "XML từ máy ngoài";
    3. select `...022`, "Xử lý lệch": preview shows 1; apply "Tính cho người làm thực tế": toast;
       the row leaves the mismatch filter; without the filter it shows staff P2 and "Làm hộ";
    4. "Xử lý lệch" → "Bỏ quyết định" on it: back to P1 and "Lệch người làm";
    5. the MST link of the dialog opens "Gán MST" with the handover dialog prefilled (do not save);
    6. the MST panel shows the line "90 ngày qua: …";
    7. guest: column, badges and the machines table visible; no action; no failed request;
    8. no request with status >= 400 other than the known `PUT .../shared-sync/storage/(decl_history_v1|audit_logs_v1)` 404 (bead `cng-3tx`);
    9. screenshots light, dark, high contrast at 1440 and light at 390 into
       `.tmp/ecus-operators/after/`; open and look at each;
    10. phase `cleanup` of E1.
  - Done when: only PASS lines; `node .cutover/measure-shell.mjs --tabs mst-hq,import` reports 0
    FAIL; the UI skill review (section 11) run on the files of group D, findings fixed; output
    pasted into `progress.md`.

- [ ] **E3 Final gates and bookkeeping.** Difficulty LOW.
  - Steps:
    1. `pnpm test:safe:all`; `pnpm lint`; `pnpm run typecheck:frontend`;
       `pnpm run typecheck:server-v4`; `pnpm run build:safe`; E1 all phases; E2.
    2. Optional, **only when Lan asks in this run**: write `.cutover/check-ecus-operator-query.mjs`
       (reads the ECUS connection from the configuration of the running API or from environment
       variables; password only from `ECUS_RO_PW`; one day; runs `ECUS_OPERATOR_QUERY`; prints the
       mapped facts of the declaration numbers given as arguments and the elapsed time) and run it
       for `108875275500` on `2026-12-01` (expected: official and draft machine `MRHOC`, not XML)
       and `108863684750` on `2026-11-27` (expected: XML, official machine `PG3-PC`, not local).
    3. Open a bead for the legacy writes of the bridge to ECUS (requirements E14). Update
       `progress.md`, `task.md`, `docs/open-backlog.md`; `pnpm bd:check`. Stop the servers you
       started.
  - Report to Lan in Vietnamese: what changed for users; how to try it (URLs, steps); the go-live
    order (apply migration 019, deploy, run one ECUS synchronisation or "Lấy lại thông tin máy" for
    the months wanted, then map the machines in the tab "Máy tính", starting with the suggestions);
    the recommendation of a read-only ECUS account; what is left.

## Order

```
A1 -> A2 -> B1 -> B2 -> B3
B3 -> C1 -> C2 -> C3
C1 -> D1;  C2 -> D2 -> D3 (needs C3 for the re-apply text);  C1, B3 -> D4
D1, D3, D4 -> E1 -> E2 -> E3
```

Run it in this single order: A1, A2, B1, B2, B3, C1, C2, C3, D1, D2, D3, D4, E1, E2, E3.
