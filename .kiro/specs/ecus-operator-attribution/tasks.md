# Tasks: who really made a declaration

> **Status 2026-12-07: this spec is RUN 2 of the upgrade of "Tờ khai". Ready to start.** Epic bead
> `cng-ubvz`. Run 1 is `.kiro/specs/declarations-page-upgrade/` (accepted, task D3 done). Task A0
> is done: the amendment of 2026-12-06 was merged into `requirements.md`, `design.md` and this
> file, validated and deleted — the three spec files are the only source of truth now
> (shared machines, split mode for MSTs worked by several people, migration 022, the list of
> run 1 instead of the deleted `src/components/dataImporter/`).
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

- [x] **A0 Merge and check** (done 2026-12-07, before this list starts). The amendment of
  2026-12-06 was merged into `requirements.md`, `design.md` and `tasks.md`; file names and
  insertion points were corrected against the real round-1 code; the view
  `declaration_operator_view` was validated on the test stack inside a rolled-back transaction
  against the pure rules — 22/22 rows agree, one real bug of the original view SQL found and
  corrected in design section 2 (comparison pasted in `progress.md`); the migration is 022
  everywhere; the amendment file was deleted.

- [x] **A1 Pure rules** (R3, L1 to L5, T3, T11, T17, T20). Difficulty LOW.
  - Files: create `packages/domain/src/operatorRules.js`, `operatorRules.d.ts`; edit
    `packages/domain/src/index.js`, `index.d.ts`; create `tests/operatorRules.test.js`.
  - Steps: design section 3, functions in the order `normalizePcName`, `samePerson`,
    `transmitOf`, `ownerOn`, `resolveOperator`, `operatorState`, `suggestOwner` (with roster
    aliases), `splitSuggestion`.
  - Not allowed: imports; reading the clock; a default for `declaredAt`.
  - Tests: every row of tables 3.2 (the 16 amendment rows **and** the original 16 rows with
    `draftPc: ''` added), 3.3 (5 rows), 3.4 (suggestOwner rows including the alias rows and the
    `splitSuggestion` rows), plus:

    | Input | Expected |
    |---|---|
    | `normalizePcName('  MrHoc ')`, `(null)` | `'MRHOC'`, `''` |
    | `samePerson('Nguyễn Văn Học', 'nguyen van hoc')` | true |
    | `samePerson('', '')` | false |
    | `ownerOn` with periods `''..'2026-06-30'` and `'2026-07-01'..''`, dates `2026-06-30`, `2026-07-01` | first owner, second owner |
    | `ownerOn(owners, 'MRHOC', '')` | `''` |

  - Verify: `pnpm exec vitest run tests/operatorRules.test.js --maxWorkers=2`;
    `pnpm run typecheck:frontend`; `pnpm run typecheck:server-v4`.

- [x] **A2 Migration 022** (T4, T16). Difficulty MEDIUM.
  - Files: create `server-v4/src/migration/files/022_ecus_operators.ts` (version 22 — amendment T16); edit
    `server-v4/src/migration/files/index.ts`, `tests/server-v4/migrationFiles.test.ts`.
  - Steps: design section 2 — five tables and the view, copying the SQL of the design
    character for character (the view was already validated against the pure rules in A0). Copy
    the overlap function and trigger of
    `016_mst_assignment_periods.ts`, renamed `ecus_machine_owners_no_overlap` /
    `trg_ecus_machine_owners_no_overlap`, comparing rows of the same `pc_name`. Build the server,
    run `node .cutover/run-migration.mjs` twice on the test stack.
  - Not allowed: `CREATE EXTENSION`; editing migrations 001-021.
  - Done when (paste the outputs): the five tables exist; the view exists and returns exactly one
    row per declaration (`SELECT count(*) FROM declaration_operator_view` equals
    `SELECT count(*) FROM declarations`); inserting two overlapping owner rows
    for `ZZTEST-PC1` with SQL fails with code `23P01`; the rows are deleted afterwards.
  - Verify: `pnpm exec vitest run tests/server-v4/migrationFiles.test.ts tests/server-v4/migrationEngine.test.js --environment node --maxWorkers=2`;
    `pnpm run typecheck:server-v4`.

## Group B: facts from ECUS

- [x] **B1 Query constant and bridge function** (R1.4, R7.1, T1, T2). Difficulty MEDIUM.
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

- [x] **B2 Store and `recordRange`** (R1.1 to R1.3, R1.6, R2.1). Difficulty MEDIUM.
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

- [x] **B3 Synchronisation hooks and page-store reading** (R1.1 to R1.3, design 5.4, 5.5).
  Difficulty MEDIUM.
  - Files: edit `declarationsImportService.ts`, `declarationsRoutes.ts`,
    `server-v4/src/app/build-v4-app.ts`, `declarations/ecusAutoSyncService.ts` (amendment T18:
    the hook covers every window and backfill commit that fetched from ECUS),
    `declarations/postgresDeclarationPageStore.ts` (view join + flags `mismatch`/`pendingMachine`
    of design 5.5 — the pre-amendment reader change is not built); their tests.
  - Not allowed: calling `recordRange` for Excel commits or when the payload carried `rawRows`;
    letting its failure fail the commit; recomputing states in the browser or the controller.
  - Tests: commit from ECUS → `recordRange` called once with the range of the source and the
    response has `operators`; commit with `rawRows` → not called, `operators: null`; auto-sync
    window commit → `recordRange` called; page store: a row with facts maps to `row.operator`
    with state/actualStaff/transmitPc from the view; no facts → `operator: null`; flags filter
    with `EXISTS` and appear in the counts; the in-memory twin returns `operator: null` and
    matches nothing for the flags.
  - Done when: on the test stack `GET /api/v4/declarations/page?pageSize=1`
    returns a row that has the key `operator`.
  - Verify: the edited test files; `pnpm test:safe:server`; typecheck.

## Group C: machines, settlement, re-apply (server)

- [x] **C1 Module, machines API** (R2, design 5.2 `machinePlan`, 5.3). Difficulty HIGH.
  - Files: create `ecus-operators.module.ts`, `machinePlan.ts`, `ecusOperatorsRoutes.ts` in
    `server-v4/src/modules/ecus-operators/`; extend the store and the service; edit
    `server-v4/src/app/build-v4-app.ts`, `server-v4/src/index.ts`; tests
    `tests/server-v4/machinePlan.test.js`, `tests/server-v4/ecusOperatorsRoutes.test.js`, store
    tests.
  - Steps: register the module the way `hq-agencies` is registered; routes `GET /machines`,
    `PUT /machines/:pcName`, `POST /machines/mark-external`, `GET /mst-summary`, `POST /refetch`.
    Find the permission `POST /api/v4/mst-assignments/batch` checks and use the same for the two
    machine writes. Kind `shared` is valid everywhere (T12) and drops owners like `external`;
    the suggestion reads the roster **with aliases** (T17).
  - Tests: every row of the `machinePlan` table of design 5.2 (including a `shared` kind row), plus:

    | Case | Expected |
    |---|---|
    | `GET /machines` as guest | 200, read only data |
    | pending machine `MRHOC`, roster has one "Nguyễn Văn Học" | `suggestion: { kind: 'staff', staffName: 'Nguyễn Văn Học' }` |
    | pending machine `HABE`, roster member "Đặng Thu Hà" has alias "Hà bé" | `suggestion` names "Đặng Thu Hà" |
    | `PUT` kind `shared` with owners | 200, owners dropped |
    | pending machine, stats `xmlOnly` and 1 tax code, no name match | `suggestion: { kind: 'external' }` |
    | `PUT` without permission | 403 |
    | `PUT` owners overlapping | 409 `machine_owner_overlap`, message names the machine and both ranges as dd/mm/yyyy |
    | store rejects with `{ code: '23P01' }` | 409 `machine_owner_overlap` |
    | `POST /mark-external` with 2 names | both `external`, owners removed |
    | `POST /refetch` of 8 days | 400 |
    | `POST /refetch`, runner throws | 502 `ecus_unavailable` |
    | any route, SQLite mode | 501 `not_supported` |

  - Verify: the test files; typecheck; `pnpm run lint:server-v4`; `pnpm test:safe:server`.

- [x] **C2 Settlement** (R4, design 5.2 `settlePlan`, 5.3). Difficulty HIGH.
  - Files: create `settlePlan.ts`; extend store, service, routes; tests
    `tests/server-v4/settlePlan.test.js`, route and store tests. (The pre-amendment search filter
    in `declSearch.js` is **not** built — replaced by the page flags of B3, amendment T15/T19.)
  - Tests: every row of the `settlePlan` table and its extra cases — including the amendment rows:
    decision `auto` counts as `operator_decided` for re-apply but `settlePlan` treats `auto` like
    no decision for `actual`/`keep` and `clear` on an `auto` row restores `staff_before` — plus:

    | Case | Expected |
    |---|---|
    | store `applySettlement` with 2 `actual` changes | one transaction; declarations UPDATE whose text contains `reviewed = FALSE`; 2 decision upserts; 2 events `operator_decision` |
    | `POST /settle` with `expectedWillChange` different from the plan | 409 `preview_stale`, nothing written |
    | `POST /settle` choice `clear` on an `actual` decision | staff restored to `staff_before`, decision row deleted, event written |
    | user without the permission to edit declarations | 403 |

  - Verify: the test files; typecheck; lint; `pnpm test:safe:server`.

- [x] **C3 Re-apply leaves settled declarations alone** (R6, design 5.6). Difficulty LOW.
  - Files: edit `mst-assignments/mstReapplyPlan.ts`, `postgresMstReapplyStore.ts`,
    `src/components/mst-periods/dialogs/ReapplyDialog.jsx`; tests
    `tests/server-v4/mstReapplyPlan.test.js`, `tests/server-v4/postgresMstReapplyStore.test.js`,
    the dialog test.
  - Tests: candidate with `operator_decided: true` that would change → `skippedOperatorDecision`
    1, `willChange` 0, also with `includeManual: true`; reviewed and decided → `skippedReviewed`;
    unchanged and decided → `unchanged`; the dialog shows "1 làm hộ đã chốt".
  - Verify: the test files; `pnpm test:safe:server`; the dialog test.

- [x] **C4 Split mode** (R4A, design 5.2 `splitPlan.ts`/`classifySplit`, 5.2 last part). Difficulty HIGH.
  - Files: create `server-v4/src/modules/ecus-operators/splitPlan.ts`; extend store, service,
    routes (`PUT /machines/mst-mode` — or the route shape design 5.3 gives, `POST /split/preview`,
    `POST /split`); extend `GET /mst-summary` with the split lines of design 6.4; wire
    `applySplitForRange` into `recordRange` (design 5.2: runs after facts are stored, failure is
    reported in `operators.failed` and never fails the sync); tests
    `tests/server-v4/splitPlan.test.js`, route and store tests.
  - Tests: every row of the `classifySplit` 6-row table of design 5.2, plus:

    | Case | Expected |
    |---|---|
    | MST without a `mst_operator_modes` row | no rewrite at all |
    | declaration already credited to the resolved operator | nothing written, counted `alreadyOk` |
    | reviewed declaration whose staff would change | skipped, counted in the preview line |
    | declaration settled `keep` by a person | never rewritten |
    | staff no longer equal to what `auto` wrote (hand edit) | skipped |
    | no operator resolved (shared/empty facts) | `skippedUnresolved` |
    | `POST /split` with stale preview number | 409 `preview_stale`, nothing written |
    | split failure inside `recordRange` | sync result still ok; `operators.failed` carries the sentence |
    | mode switched off | later syncs rewrite nothing; existing `auto` decisions stay |

  - Verify: the test files; typecheck; `pnpm run lint:server-v4`; `pnpm test:safe:server`.

## Group D: browser

Before D1: screenshots of "Gán MST và Đại lý" and of the declarations list at 1440 and 390,
light and dark, into `.tmp/ecus-operators/before/`.

- [x] **D1 Tab "Máy tính"** (R2.5, R2.6, design 6.1). Difficulty MEDIUM.
  - Files: `src/components/ecus-machines/*` (design section 1), `MstHqContainer.tsx`; tests
    `tests/machineModel.test.js`, `tests/ecusMachinesApi.test.js`, `tests/machinesTab.test.jsx`.
    Kind `shared` ("Máy chung") is a fourth choice everywhere (T12); a shared machine shows the
    badge "Máy chung", never has owners, and the counter line reads the amendment shape
    ("17 của nhân viên · 2 máy chung · 86 máy ngoài · 3 chờ quy đổi").
  - Tests:

    | Case | Expected |
    |---|---|
    | `assignOwner([], 'A', '')` | `[{ staffName: 'A', effectiveFrom: '', effectiveTo: '' }]` |
    | `changeOwner([{ A, '', '' }], 'B', '2026-12-01')` | A ends `2026-11-30`; B from `2026-12-01`, open |
    | `changeOwner` with a date not after the start of the running period | throws "Ngày đổi phải sau ngày bắt đầu của người đang phụ trách." |
    | table | pending machines first; the suggestion shown with the button "Gán" |
    | machine with kind `shared` | badge "Máy chung", no owner column content, no overlap check |
    | "Gán" on a suggestion, server answers 200 | `PUT` sent with kind `staff` and the owner; toast only after the response; row updated |
    | server answers 409 | the sentence shown in the dialog; dialog stays open; no toast |
    | "Đánh dấu N máy gợi ý là máy ngoài" | one `POST /machines/mark-external` with those names |
    | guest | table visible, no action |
    | URL `?tab=mst-hq&mstTab=machines` | the tab is selected |

  - Verify: the tests; `pnpm run typecheck:frontend`; `pnpm lint`.

- [x] **D2 List: strip numbers, badges, panel block** (R4.1, R5.1, design 6.2, amendment T19).
  Difficulty MEDIUM.
  - Files: the run-1 list `src/components/declarations/` — `DeclNumbersStrip.jsx`,
    `DeclTable.jsx`, `DeclDetailPanel.jsx`, `useDeclarationsPage.js`, `declarationsApi.js`,
    `declarationsCopy.js`; `src/components/declarations/operator/*` except `SettleDialog.jsx`.
    No new column: the state badge goes inside "Trạng thái"; the detail panel tab "Thông tin"
    gets the block "Người truyền" of design 6.2.
  - Tests: `rowOperatorState` uses `row.operatorState` when present and computes otherwise; each
    badge of the table of 6.2 including "Tự chia" and "Chỉ có máy chung" (muted); the strip
    numbers "{n} lệch người làm" and "{n} máy chờ quy đổi" toggle the flags `mismatch` /
    `pendingMachine` of the page request and survive reloads like the other flags; strip entries
    hidden at 0; the pending number links to the machines tab; the panel block shows the resolved
    person or machine, the source in words, the three machines with times, and "Tờ nhập từ XML"
    when so; an `unassigned` row shows the suggestion with the button "Gán cho <người>" (one
    `POST /bulk`); guest sees badges and the panel block.
  - Verify: the tests; typecheck; lint.

- [x] **D3 "Xử lý lệch" dialog and the handover deep link** (R4.2 to R4.5, T10, design 6.3).
  Difficulty HIGH.
  - Files: `SettleDialog.jsx`, `operatorApi.js`, `operatorCopy.js`, the bulk bar of the run-1
    list `src/components/declarations/DeclBulkBar.jsx` (button "Xử lý lệch" appears when the
    selection has rows in state `mismatch`/`pending_machine`);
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

- [x] **D4 MST panel: split mode, panel line, wizard line, "Lấy lại thông tin máy"**
  (R1.5, R4A, R5.2, R5.3, design 6.4). Difficulty MEDIUM.
  - Files: `src/components/mst-periods/MstDetailPanel.jsx`, `mst-periods/dialogs/ReapplyDialog.jsx`
    siblings (the split apply dialog of design 6.4), the wizard result component of run 1; tests.
  - Tests: panel line "90 ngày qua: 12/15 tờ do Học (máy MRHOC) truyền" from a fake summary; hidden
    at total 0 and on error; the switch "Nhiều người cùng làm: tính theo người truyền" writes the
    mode through the API and needs the permission of "Gán MST"; the suggestion "MST này có {n}
    người cùng làm trong 90 ngày qua: {tên}…" shows when the summary passes the bar of T20 and the
    mode is off; the button "Áp dụng cho tờ khai đã có…" opens the range dialog, the preview line
    matches design 6.4, apply only on the primary button, 409 `preview_stale` re-requests the
    preview; a split MST shows the badge "Chia theo người truyền" in the MST list; wizard/sync
    line for `operators` with and without `failed` and with the "tự chia K tờ" clause; refetch of
    20 days → 3 requests in order, progress text, stop at the first failure with the sentence.
  - Verify: the tests; typecheck; lint; `pnpm run build:safe`.

## Group E: real acceptance

- [x] **E1 API acceptance on the test stack** (R7.2). Difficulty MEDIUM.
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
      machines as `pending` — plus amendment fixture: a fifth machine `ZZTEST-PC5` of kind
      `shared` with a declaration `...025` whose only facts use it (expected `shared_only`), and
      a second MST `0999000032` in split mode with two people P2/P3 where facts resolve
      declarations to each (expected `auto_split` states after the apply; a reviewed declaration
      unchanged; switching the mode off stops later changes).
    - `b` machines: `GET /machines` lists the four with `declarations90 >= 1`; `PUT` `ZZTEST-PC1`
      → staff P1; `PUT` `ZZTEST-PC2` → staff P2 (another roster member); overlapping owners → 409;
      guest `GET` 200, guest `PUT` 401.
    - `c` states through the run-1 page request `GET /api/v4/declarations/page`: `...021` `match`;
      `...022` `mismatch` with `operatorActualStaff` P2; `...023` `external`; `...024`
      `pending_machine`; `...025` `shared_only`; flags `mismatch=true` return exactly `...022`,
      `pendingMachine=true` exactly `...024`.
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

- [x] **E2 Browser acceptance** (R7.2). Difficulty MEDIUM. DONE 2026-12-08 boi nguoi nghiem thu doc lap: 18/18 PASS (.tmp/accept-e2-run3.txt), measure-shell 32/32 0 FAIL, 11 anh da xem tung anh; 2 loi nho phat hien da sua kem test hoi quy (nut Xu ly lech cho to da chot; nhan theme high-contrast).
  - Files: create `.cutover/accept-ecus-operators-ui.mjs` (copy
    `.cutover/accept-mst-periods-ui.mjs`; 1 worker; port 4180).
  - Checks (after phases `a` and `b` of E1):
    1. tab "Máy tính": the four machines listed; `ZZTEST-PC4` shows "Chờ quy đổi"; assign it to P1
       in the dialog: toast, row shows P1; reload: still so;
    2. list: the strip shows "1 lệch người làm" and no pending-machine number for the test rows
       after step 1; click the mismatch number: the page request carries `mismatch=true`, the list
       shows `...022`; reload keeps the flag; the badge "Lệch người làm" shows in "Trạng thái" of
       `...022` and the detail panel block "Người truyền" names P2; `...023` shows the state
       "XML từ máy ngoài"; `...025` shows "Chỉ có máy chung";
    3. select `...022`, "Xử lý lệch": preview shows 1; apply "Tính cho người làm thực tế": toast;
       the row leaves the mismatch filter; without the filter it shows staff P2 and "Làm hộ";
    4. "Xử lý lệch" → "Bỏ quyết định" on it: back to P1 and "Lệch người làm";
    5. the MST link of the dialog opens "Gán MST" with the handover dialog prefilled (do not save);
    6. the MST panel shows the line "90 ngày qua: …";
    7. guest: badges, the panel block and the machines table visible; no action; no failed request;
    8. no request with status >= 400 other than the known `PUT .../shared-sync/storage/(decl_history_v1|audit_logs_v1)` 404 (bead `cng-3tx`);
    9. screenshots light, dark, high contrast at 1440 and light at 390 into
       `.tmp/ecus-operators/after/`; open and look at each;
    10. phase `cleanup` of E1.
  - Done when: only PASS lines; `node .cutover/measure-shell.mjs --tabs mst-hq,import` reports 0
    FAIL; the UI skill review (section 11) run on the files of group D, findings fixed; output
    pasted into `progress.md`.

- [x] **E3 Final gates and bookkeeping.** Difficulty LOW. DONE 2026-12-08 boi nguoi nghiem thu doc lap: test:safe:all 636/636 file 6333 xanh 0 fail; lint 0 loi; 2 typecheck sach; build:safe PASS; E1 chay lai 2 lan 51/51; them nghiem thu ECUS that chi-doc tren DB nhap theo yeu cau cua Lan (25 to MST 2300861878 ve dung Ha 14/Hanh 11, 0 sai). Epic cng-ubvz dong; follow-up cng-ujs6 (T15 — Lan da duyet phuong an bo dau trong SQL), cng-nzkl (test chap chon). Commit cuc bo e0a501e, chua push.
  - Steps:
    1. `pnpm test:safe:all`; `pnpm lint`; `pnpm run typecheck:frontend`;
       `pnpm run typecheck:server-v4`; `pnpm run build:safe`; E1 all phases; E2.
    2. Optional, **only when Lan asks in this run**: write `.cutover/check-ecus-operator-query.mjs`
       (reads the ECUS connection from the configuration of the running API or from environment
       variables; password only from `ECUS_RO_PW`; one day; runs `ECUS_OPERATOR_QUERY`; prints the
       mapped facts of the declaration numbers given as arguments and the elapsed time) and run it
       for `108875275500` on `2026-12-01` (expected: official and draft machine `MRHOC`, not XML)
       and `108863684750` on `2026-11-27` (expected: XML, official machine `PG3-PC`, not local).
       Amendment addition: compare the split resolution of MST `2300861878` over 30 days with the
       evidence E15 of the requirements (184 declarations, about 84 MSHANH and 75 HABE) — machine
       counts from the stored facts, read-only.
    3. Open a bead for the legacy writes of the bridge to ECUS (requirements E14). Update
       `progress.md`, `task.md`, `docs/open-backlog.md`; `pnpm bd:check`. Stop the servers you
       started.
  - Report to Lan in Vietnamese: what changed for users; how to try it (URLs, steps); the go-live
    order (apply migration 022, deploy, run one ECUS synchronisation or "Lấy lại thông tin máy" for
    the months wanted, then map the machines in the tab "Máy tính", starting with the suggestions);
    the recommendation of a read-only ECUS account; what is left.

## Order

```
A1 -> A2 -> B1 -> B2 -> B3
B3 -> C1 -> C2 -> C3 -> C4
C1 -> D1;  C2 -> D2 -> D3 (needs C3 for the re-apply text);  C1, B3, C4 -> D4
D1, D3, D4 -> E1 -> E2 -> E3
```

Run it in this single order: A1, A2, B1, B2, B3, C1, C2, C3, C4, D1, D2, D3, D4, E1, E2, E3.
