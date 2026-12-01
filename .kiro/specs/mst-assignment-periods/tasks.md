# Tasks: MST assignment periods

> **Status 30/11/2026: ĐANG IMPLEMENT — nhóm A, B, C, D xong (D8 commit `bdd7fa8`).** Epic bead:
> `cng-itgs`. Nhóm F (danh mục đại lý, R14) thêm ngày 30/11/2026 theo quyết định L6-L11 của Lan,
> chạy trước nhóm E. F1-F6, E1 va E2 xong. **SPEC HOAN THANH 2026-12-02**. Handoff đầy đủ: mục đầu tiên của `progress.md` và
> `task.md` (repo root).
> Làm theo thứ tự đồ thị ở cuối file này.

Read in this order before any task: `AGENTS.md`, `.devin/skills/kpi-delivery-workflow/SKILL.md`,
`requirements.md`, `design.md`, `progress.md`, then the task. For tasks of group D also read
`.devin/skills/kpi-ui-craft/SKILL.md` and open `mockup.html` in a browser. All decisions are in
`requirements.md` section 2; O1 (R14.10) was decided on 2026-12-01 and is implemented.

## Rules for every task

1. One task = one bead = one local commit (if the prompt that started the run allows local
   commits; otherwise leave the work uncommitted and say so). Follow the order of the graph at
   the end. Finish a task completely (rule 6) before the next one.
2. Before editing an existing function: list its callers and the tests that call or mock it
   (`pnpm codegraph:sync`, then `pnpm exec codegraph callers <symbol>`; cross-check with the grep
   tool). A changed signature changes every caller and every mock in the same task.
3. Test first. Where a task has a test table, each row is one red-then-green cycle. Expected
   values come from the tables of `design.md`, never from the code under test.
4. Never: push; `--no-verify`; `--amend` after a failed hook; `git stash`, `git worktree`,
   `git reset --hard`, `git clean`; edit a file under `server-v4/src/migration/files/` other than
   the new `016_*`, the new `017_*` of task F1 and `index.ts`; touch `data/storage.sqlite`, production, or the Docker stack
   `congno-*`; add a dependency; skip or delete a test to get green (the tests of deleted code,
   named in task D7, are the only exception); change the shape of `mst_rows_v2`; print secrets.
5. Stop and ask Lan (in Vietnamese, 2-3 options, a recommendation) only when: a "Stop if" is hit;
   a file or symbol named in the task does not exist; a test outside the task fails and the cause
   is not your change and is not small; three fix attempts on one problem have failed; a visible
   product choice is not covered by the spec. Everything else: decide, note it in `progress.md`,
   continue.
6. A task is finished only when: steps done; its tests green; every "Verify" command run now and
   its last lines pasted into `progress.md`; the task ticked here; the bead closed (create it
   first: `bd create "mst-periods <task id> <short title>" -t task -p 2 --parent <epic id in progress.md>`,
   no parentheses in titles); `task.md` updated (5 lines Done / Verify / Risk / Decision / Next);
   `docs/open-backlog.md` reconciled; `pnpm bd:check` OK; then the commit of rule 1.
7. Commit: stage only the files of the task with `git add -- <paths>`; never `git add -A`; never
   stage `.gitignore`, `data/storage.sqlite`, `.devin/config.local.json`, `.tmp/`. Message in the
   style of `git log --oneline -8`, saying why.
8. Heavy runs (AGENTS.md section 3): one at a time; full suites only through `pnpm test:safe:all`;
   builds only through `pnpm run build:safe`. Single test files:
   `pnpm exec vitest run <file> --maxWorkers=2` (frontend) and the same with `--environment node`
   (files under `tests/server-v4/`).
9. Test stack (AGENTS.md section 8). The API runs `dist/server-v4`: after a server change run
   `pnpm run build:server-v4`, apply migrations with `node .cutover/run-migration.mjs`, restart
   `pwsh -NoProfile -File .cutover/start-api.ps1` in the background. The interface preview is
   `pwsh -NoProfile -File .cutover/run-ui-preview.ps1` (port 4180) after `pnpm run build:safe`.
   Stop the servers you started when the run ends.
10. Shell: when a command goes through WSL bash on this machine, text between backticks is
    executed even inside single quotes or a quoted heredoc. Write and edit files that contain
    backticks with the file tools, not with `sed` or heredocs.

Test MSTs for anything written to the test stack: `0999000011` to `0999000019`. Delete what you
create; print row counts before and after.

---

## Group A: rules and database

- [x] **A1 Period rules as pure functions** (R1, R7.3, T4). Difficulty LOW. — xong 30/11/2026, bead `cng-itgs.1`
  - Files: create `server-v4/src/modules/mst-assignments/mstPeriodRules.ts`; create
    `tests/server-v4/mstPeriodRules.test.js` (copy the import style of
    `tests/server-v4/mstAssignmentChanges.test.js`).
  - Steps:
    1. Write the types and signatures of `design.md` section 3.
    2. `containsDate`, `periodsOverlap`, `dayBefore`, `dayAfter` (string compare; `Date.UTC`).
    3. `resolveAssignee` (cases 3.1), `findOverlappingPairs`, `summarizeTaxCode` (cases 3.2),
       `isRegistrableTaxCode` (section 5.1).
  - Not allowed: reading the clock; importing anything but `normalizePersonName` (from
    `./mstAssignmentChanges.js`); touching other
    files.
  - Tests: every row of tables 3.1 (14 rows) and 3.2 (7 rows) is one test, plus:

    | Input | Expected |
    |---|---|
    | `dayBefore('2026-03-01')` | `'2026-02-28'` |
    | `dayBefore('2026-01-01')` | `'2025-12-31'` |
    | `dayAfter('2024-02-28')` | `'2024-02-29'` |
    | `periodsOverlap` of `2026-01-01..2026-06-30` and `2026-06-30..''` | true |
    | `periodsOverlap` of `2026-01-01..2026-06-30` and `2026-07-01..''` | false |
    | `periodsOverlap` of `''..''` and anything | true |
    | `isRegistrableTaxCode('0101234567')` | true |
    | `isRegistrableTaxCode('0105817335001')` | true |
    | `isRegistrableTaxCode('9999999999998')` | false |
    | `isRegistrableTaxCode('123')`, `('')`, `('01012345678')` | false |

  - Done when: all tests green; the file has no `Date.now`, no `new Date()` without arguments.
  - Verify: `pnpm exec vitest run tests/server-v4/mstPeriodRules.test.js --environment node --maxWorkers=2`;
    `pnpm run typecheck:server-v4`.

- [x] **A2 Migration 016** (R4.2, R4.4, T5). Difficulty MEDIUM.
  - Files: create `server-v4/src/migration/files/016_mst_assignment_periods.ts`; edit
    `server-v4/src/migration/files/index.ts`; edit `tests/server-v4/migrationFiles.test.ts`.
  - Steps:
    1. Copy the layout of `015_mst_assignments_write_path.ts`. `up` and `down` are exactly the SQL
       of `design.md` section 2. Version 16, name `mst_assignment_periods`.
    2. Register it in `index.ts` (import and array).
    3. Extend the migration test the way 015 is covered (version list, checksum, idempotent
       wording: `IF NOT EXISTS`, `CREATE OR REPLACE`, `DROP TRIGGER IF EXISTS`).
    4. `pnpm run build:server-v4`, then `node .cutover/run-migration.mjs` on the test stack. Run
       it a second time: it must report nothing to apply and no error.
  - Not allowed: editing migrations 001-015; `CREATE EXTENSION`; validating or changing existing
    rows.
  - Stop if: `run-migration.mjs` fails for a reason other than your SQL.
  - Done when: on the test stack, `SELECT origin, count(*) FROM mst_assignments GROUP BY origin`
    shows only `manual`, and the trigger `trg_mst_assignments_no_overlap` exists
    (`SELECT tgname FROM pg_trigger WHERE tgname = 'trg_mst_assignments_no_overlap'`). Paste both
    outputs into `progress.md`.
  - Verify: `pnpm exec vitest run tests/server-v4/migrationFiles.test.ts tests/server-v4/migrationEngine.test.js --environment node --maxWorkers=2`;
    `pnpm run typecheck:server-v4`.

- [x] **A3 `POST /batch` refuses overlaps** (R4.1, R4.4, R4.5). Difficulty MEDIUM.
  - Files: edit `server-v4/src/modules/mst-assignments/mstAssignmentChanges.ts`,
    `postgresMstAssignmentsStore.ts`; edit `tests/server-v4/mstAssignmentChanges.test.js`,
    `tests/server-v4/postgresMstAssignmentsStore.test.js`.
  - Steps: `design.md` section 4.1, in that order (pure check in `planChanges`, then the `23P01`
    mapping in the store).
  - Not allowed: changing the request or response of `/batch`; changing the existing 404 and 409
    cases; changing `mstRosterSync.ts`.
  - Tests (stored rows of MST `0999000011`: S1 = `2026-01-01..2026-06-30`, S2 = `2026-07-01..''`):

    | Changes | Expected |
    |---|---|
    | create `2026-06-01..2026-06-15` | 409 `mst_period_overlap`, message contains `0999000011`, `01/06/2026` and `01/01/2026` |
    | create `2025-01-01..2025-12-31` | plan with 1 insert |
    | update S1 to `2026-01-01..2026-07-01` | 409 `mst_period_overlap` |
    | update S2 to `2026-08-01..''` and create `2026-07-01..2026-07-31` | plan with 1 update, 1 insert |
    | update S1 `effective_to` to `2026-03-31` and create `2026-04-01..2026-06-30` (a handover inside S1) | plan with 1 update, 1 insert |
    | delete S2 and create `2026-07-01..''` | plan with 1 delete, 1 insert |
    | stored rows already overlap (S1 and X = `2026-03-01..''`); update only `person_import` of S1 | plan with 1 update (R4.4) |
    | same stored rows; update S1 dates to `2026-01-01..2026-12-31` | 409 `mst_period_overlap` |
    | store: the pool rejects with `{ code: '23P01' }` | `MstAssignmentsHttpError` 409 `mst_period_overlap` |

  - Done when: all rows green and every test that existed in the two test files still passes
    unchanged.
  - Verify: `pnpm exec vitest run tests/server-v4/mstAssignmentChanges.test.js tests/server-v4/postgresMstAssignmentsStore.test.js tests/server-v4/mstAssignmentsService.test.js tests/server-v4/mstRosterSync.test.js tests/server-v4/postgresMstAssignmentsRoute.test.js --environment node --maxWorkers=2`.

- [x] **A4 `GET /resolve` and `GET /history?mst=` follow the rules** (R1.5, R6). Difficulty MEDIUM.
  - Files: edit `MstAssignmentsRepository.ts`, `mstAssignmentsService.ts`,
    `MstAssignmentsController.ts`, `mstAssignmentAsyncReader.ts`,
    `postgresMstAssignmentAsyncReader.ts`; edit `tests/server-v4/mstAssignmentsService.test.js`,
    `tests/server-v4/postgresMstAssignmentAsyncReader.test.js`.
  - Steps: `design.md` sections 4.2 and 4.3. For `/resolve` the roster is not available in this
    module yet: pass an empty roster (the team is then the period team); B1 does not depend on
    this route.
  - Not allowed: changing `GET /` or `/history` without `mst`.
  - Tests:

    | Case | Expected |
    |---|---|
    | `/resolve` date inside an ended period | that period; `assignee.reason` `ok` |
    | `/resolve` date after an ended period, no other period | `assignment: null`, `assignee.reason` `no_period` (before this task it returned the ended period) |
    | `/resolve?direction=export` on a period without export person | `assignee.staff` `''`, reason `no_person` |
    | `/history?mst=0999000011` | the reader method `readHistoryEntriesForTaxCode` is called with `'0999000011'`; `readHistoryEntries` is not called |
    | reader SQL for one MST | contains `WHERE tax_code = $1` and `LIMIT $2` |
    | `/history` without `mst` | unchanged call of `readHistoryEntries` |

  - Verify: `pnpm exec vitest run tests/server-v4/mstAssignmentsService.test.js tests/server-v4/postgresMstAssignmentAsyncReader.test.js tests/server-v4/postgresMstAssignmentsRoute.test.js --environment node --maxWorkers=2`;
    `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.

- [x] **A5 `GET /overview`** (R7, R12, T8). Difficulty HIGH.
  - Files: create `server-v4/src/modules/mst-assignments/postgresMstPeriodsReader.ts`,
    `mstOverview.ts` (pure: builds the response from the three query results and `today`); edit
    `mstAssignmentsService.ts`, `MstAssignmentsController.ts`, `mstAssignmentsRoutes.ts`,
    `server-v4/src/persistence/runtimePersistence.ts`, `server-v4/src/app/build-v4-app.ts`;
    create `tests/server-v4/mstOverview.test.js`, `tests/server-v4/postgresMstPeriodsReader.test.js`;
    edit `tests/server-v4/postgresMstAssignmentsRoute.test.js`.
  - Steps:
    1. `mstOverview.ts`: `buildOverview({ periods, declarationStats, lastEvents, unassignedDeclarations, unknownTaxCodes, today })`
       returning the JSON of `design.md` section 4.4. Uses `summarizeTaxCode`.
    2. Reader: the three queries of 4.4 plus two counts (`unassignedDeclarations`,
       `unknownTaxCodes`). One method `readOverviewInputs()`.
    3. Wire the reader (4.4 last paragraph). Route `GET /overview` with the access rule of
       section 4. No reader: 501 `not_supported`.
  - Not allowed: a query per MST; changing `MST_ROW_PROJECTION_SQL` (build the longer projection
    next to it).
  - Stop if: `runtimePersistence.ts` has no place where the pool is available in PostgreSQL mode.
  - Tests:

    | Case | Expected |
    |---|---|
    | 3 MSTs: one assigned, one pending (`''..''`, no persons, origin import), one with only an ended period | states `assigned`, `pending`, `expired`; `counts` = total 3, assigned 1, pending 1, expired 1, partial 0, conflict 0 |
    | MST with two overlapping periods | state `conflict` |
    | MST without declarations | `declarations` = `{ total: 0, unassigned: 0, firstDate: null, lastDate: null }` |
    | MST without events | `lastChangedAt: null`, `lastChangedBy: null` |
    | origin | origin of the period with the earliest `created_at` |
    | items order | by `mst` ascending |
    | route, logged in | 200 |
    | route, no session, public viewer off | 401 `auth_required` |
    | route, no session, public viewer on | 200 |
    | route, no reader | 501 `not_supported` |

  - Verify: `pnpm exec vitest run tests/server-v4/mstOverview.test.js tests/server-v4/postgresMstPeriodsReader.test.js tests/server-v4/postgresMstAssignmentsRoute.test.js --environment node --maxWorkers=2`;
    `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.

- [x] **A6 `GET /detail`** (R6, R8). Difficulty MEDIUM. — xong 30/11/2026, bead `cng-itgs.6`
  - Files: create `mstDetail.ts` (pure); edit `postgresMstPeriodsReader.ts`,
    `mstAssignmentsService.ts`, `MstAssignmentsController.ts`, `mstAssignmentsRoutes.ts`; create
    `tests/server-v4/mstDetail.test.js`; edit the route test.
  - Steps: `design.md` section 4.5. `buildDetail({ periods, declarations, history, roster, today })`
    is pure; the reader adds `readPeriodsForTaxCode(mst)` and `readDeclarationsForTaxCode(mst)`.
    The roster for `mismatch` comes from the `teamsReader` passed to the router (add it as an
    optional parameter the same way as the periods reader; without it use an empty roster).
  - Tests (periods P1 `2026-01-01..2026-06-30` Hương / Minh, P2 `2026-07-15..''` Mai / none):

    | Declarations | Expected |
    |---|---|
    | 2026-02-01 import staff Hương; 2026-02-02 import staff `''`; 2026-02-03 import staff "Lê Thị Mai" | P1 `declarations` = `{ total: 3, unassigned: 1, mismatch: 1 }` |
    | 2026-07-05 (any) | `gaps` = `[{ from: '2026-07-01', to: '2026-07-14', declarations: 1 }]` |
    | 2025-11-11 (any) | a gap `{ from: '', to: '2025-12-31', declarations: 1 }` |
    | no declaration in a gap | that gap is not listed |
    | export declaration 2026-08-01 staff "Ai đó" inside P2 (no export person) | not a mismatch |
    | periods order | P2 before P1 |
    | unknown MST | 404 `mst_not_found` |

  - Verify: `pnpm exec vitest run tests/server-v4/mstDetail.test.js tests/server-v4/postgresMstAssignmentsRoute.test.js --environment node --maxWorkers=2`;
    `pnpm run typecheck:server-v4`.

- [x] **A7 Checkpoint A on the real database.** Difficulty MEDIUM. — xong 30/11/2026, bead cng-kh3k
  - Files: create `.cutover/accept-mst-periods-api.mjs` (model:
    `.cutover/accept-save-paths-c2-api.mjs`; helpers from `.cutover/accept-save-paths-lib.mjs`).
  - Steps: build the server, apply migrations, restart the API (rule 9). The script takes
    `--phase a|b|c|cleanup`; phase `a`:
    1. print counts of `mst_assignments`, `mst_assignment_events`, `declarations`,
       `declaration_events`;
    2. `POST /batch` create `0999000011` `2026-01-01..''` with two person names read from an
       existing row: expect 200;
    3. `POST /batch` create `0999000011` `2026-06-01..''`: expect 409 `mst_period_overlap`;
    4. with the superuser connection, in a transaction, insert an overlapping row for
       `0999000011` directly and commit: expect an error with SQLSTATE `23P01`;
    5. handover through `/batch` (update `effective_to` to `2026-06-30`, create `2026-07-01..''`):
       expect 200;
    6. `GET /detail?mst=0999000011`: 2 periods, newest first; `GET /overview`: the item exists,
       state `assigned`;
    7. `GET /history?mst=0999000011`: at least the create and the handover entries.
    Phase `cleanup` deletes periods and events of `0999000011` to `0999000019` and declarations
    whose MST is in that range (with their events and licence codes), then prints the counts
    again; they must equal the counts of step 1.
  - Done when: `node .cutover/accept-mst-periods-api.mjs --phase a` prints only PASS lines, and
    `--phase cleanup` restores the counts. Paste both into `progress.md`.

## Group B: import

- [x] **B1 The import plan resolves the assignee** (R2.1, R2.2, R2.3, R2.5). Difficulty HIGH.
  - Files: edit `server-v4/src/modules/declarations/declarationsImportPlan.ts`,
    `declarationsImportService.ts`, `declarationsImportPreviewPayload.ts`,
    `declarationsFileImportService.ts`, `declarationsRoutes.ts`, `server-v4/src/app/build-v4-app.ts`;
    create `server-v4/src/modules/declarations/importAssigneeLookup.ts` (builds the lookup of
    `design.md` section 5.1 from the two readers); edit `tests/server-v4/declarationsImportPlan.test.ts`;
    create `tests/server-v4/importAssigneeLookup.test.js`; edit
    `tests/server-v4/declarationsImportPreviewPayload.test.js`.
  - Steps: `design.md` section 5.1, top to bottom. Read `mapImportedDeclaration` and
    `mergeDeclarationRows` first; do not change them.
  - Not allowed: changing `mapImportedDeclaration`, `mergeDeclarationRows`, the preview hash, the
    commit SQL; swallowing an error of `load()`.
  - Stop if: `DeclarationsImportService.buildImportPlan` is not the only caller of
    `buildDeclarationImportPlan` in `server-v4/src`.
  - Tests (lookup fake: MST `0999000011` has P1 `2026-01-01..2026-06-30` Hương / Minh in "Tổ 1";
    MST `0999000012` unknown):

    | Raw row | Expected in the plan |
    |---|---|
    | `0999000011`, 2026-03-01, import, no staff | `nhan_vien` and `staff_name_snapshot` = "Nguyễn Thị Hương"; `team` and `team_name_snapshot` = "Tổ 1" |
    | same, export declaration | staff "Trần Văn Minh" |
    | `0999000011`, 2026-09-01, no staff | staff `''` (outside every period, L2) |
    | `0999000011`, 2026-03-01, file staff "Người Khác" | staff "Người Khác" (R2.2) |
    | existing declaration with staff "Cũ", same key, incoming without staff | no change of staff (R2.3) |
    | existing declaration with empty staff, incoming resolves to Hương | commit entry `update` with staff Hương |
    | existing reviewed declaration | untouched (`reviewLocked` counts it) |
    | `0999000012`, 2026-03-01 | staff `''`; `assignment.newTaxCodes` = `['0999000012']` |
    | `9999999999998` | not in `newTaxCodes` |
    | 3 rows without staff after resolution | `assignment.unassigned` = 3 |
    | `autoAssignStaff: false` | `load()` not called; staff stays `''` |
    | no lookup in `deps` | plan equals the plan before this task plus `assignment` |
    | preview payload | `summary.unassigned`, `summary.newTaxCodes` (number), `newTaxCodeSamples` (at most 50) |
    | `load()` rejects | `buildDeclarationImportPlan` rejects with the same error |

  - Done when: all rows green; every test that existed in
    `tests/server-v4/declarationsImport*.test.*` and `declarationsFile*Route.test.js` passes
    unchanged.
  - Verify: `pnpm exec vitest run tests/server-v4/declarationsImportPlan.test.ts tests/server-v4/importAssigneeLookup.test.js tests/server-v4/declarationsImportPreviewPayload.test.js tests/server-v4/declarationsImportMergeBlank.test.ts tests/server-v4/declarationsFileImportRoute.test.js tests/server-v4/declarationsFilePreviewRoute.test.js tests/server-v4/declarationsEcusPreviewContract.test.js --environment node --maxWorkers=2`;
    `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.

- [x] **B2 New MSTs are registered; `POST /discover`** (R3). Difficulty HIGH.
  - Files: edit `mstAssignmentsStore.ts`, `postgresMstAssignmentsStore.ts`,
    `mstAssignmentsService.ts`, `MstAssignmentsController.ts`, `mstAssignmentsRoutes.ts`,
    `mstAssignmentSchemas.ts`, `postgresMstPeriodsReader.ts` (query of the MSTs of declarations
    that have no period, with the company of the newest declaration);
    `server-v4/src/modules/declarations/declarationsImportService.ts`,
    `declarationsFileImportService.ts`, `declarationsRoutes.ts`, `server-v4/src/app/build-v4-app.ts`;
    tests: `tests/server-v4/postgresMstAssignmentsStore.test.js`,
    `tests/server-v4/mstAssignmentsService.test.js`, `tests/server-v4/declarationsFileImportRoute.test.js`,
    create `tests/server-v4/declarationsImportMstRegistration.test.js`.
  - Steps: `design.md` sections 5.2 and 4.6.
  - Not allowed: registering inside the declaration transaction; failing the import when the
    registration fails; registering an MST that already has any period.
  - Tests:

    | Case | Expected |
    |---|---|
    | store: items `0999000012` twice and `9999999999998` | one INSERT parameter set with `0999000012` only |
    | store: returns one row | one event with payload `field: 'origin'`, `to: 'import:file'`; result `added` = `['0999000012']` |
    | store: source `ecus` and `scan` | `to` = `import:ecus`, `scan` |
    | unsupported store | throws 501 |
    | file commit, port resolves 2 | response `mstRegistration` = `{ added: 2, failed: false }`; the port got the distinct `(mst, company)` of the committed entries and source `file` |
    | file commit, port rejects | import result unchanged, `mstRegistration` = `{ added: 0, failed: true }` |
    | file commit, no port | `mstRegistration` = `{ added: 0, failed: false }` |
    | ECUS commit | port called with source `ecus` after `commitImportedDeclarations` resolved, never before |
    | `/discover` `dryRun: true` | `added` 0, no store call, `found` and `skippedInvalid` from the reader |
    | `/discover` without permission | 403 |
    | `/discover` | store called with source `scan`; response has `rows` |

  - Verify: `pnpm exec vitest run tests/server-v4/postgresMstAssignmentsStore.test.js tests/server-v4/mstAssignmentsService.test.js tests/server-v4/declarationsImportMstRegistration.test.js tests/server-v4/declarationsFileImportRoute.test.js --environment node --maxWorkers=2`;
    `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.

- [x] **B3 The wizard sends the option and shows the result; `getMSTFor` follows R1** (R1.5,
  R2.4, R2.5, R3.5). Difficulty MEDIUM.
  - Files: edit `src/lib/mstAssignments.js`;
    `src/components/importWorkspace/importWizard/useImportWizardEffects.ts`,
    `importWizardReducer.ts`, `useImportWizardCommitEffects.ts` (if it builds the commit body),
    `ImportPreviewSummary.tsx`, `ImportResultPanel.tsx`;
    `src/components/importWorkspace/importWorkspaceApi.ts`, `importWorkspaceTypes.ts`,
    `importWorkspaceCopy.review.ts` (and the copy file the result panel reads); tests:
    `tests/mstAssignmentsStore.test.js` and the existing tests of the files above (find them with
    the grep tool on the component names).
  - Steps: `design.md` section 5.3.
  - Not allowed: removing the checkbox; changing `src/lib/importer.js` beyond what `getMSTFor`
    returns; English copy.
  - Tests:

    | Case | Expected |
    |---|---|
    | `getMSTFor` with the fixture of design 3.1: dates 2026-01-01, 2026-06-30, 2026-07-15 | P1, P1, P2 |
    | `getMSTFor` date 2026-07-01 (gap) and 2025-12-31 | null (before this task: P1) |
    | `getMSTFor` without date | null |
    | wizard maps the sheet | `mapSheetRows` called with `autoAssignStaff: false` whatever the checkbox |
    | `previewFile` and `commitFile` bodies | contain `autoAssignStaff` equal to the checkbox |
    | checkbox toggled after a preview | a new preview request is sent |
    | summary with `unassigned: 3`, `newTaxCodes: 2` | texts "Chưa có người phụ trách" with 3 and "MST mới" with 2 are shown |
    | summary with both 0 | neither text is shown |
    | result with `mstRegistration.added: 2` | "Đã thêm 2 MST mới vào danh sách chờ gán" and a link whose `href` ends with `?tab=mst-hq&mstTab=mst&state=pending` |
    | result with `mstRegistration.failed: true` | the failure sentence of design 5.3 |

  - Stop if: a test of the legacy importer (`tests/dataImporter.test.js`, `tests/hqIntegration.test.js`) expects the old fallback of
    `getMSTFor`; list the cases and ask (the new rule is decision L2).
  - Verify: `pnpm exec vitest run tests/mstAssignmentsStore.test.js --maxWorkers=2`, the wizard
    test files you touched, `pnpm run typecheck:frontend`, `pnpm lint`.

- [x] **B4 Checkpoint B on the real database.** Difficulty MEDIUM.
  - Files: edit `.cutover/accept-mst-periods-api.mjs` (phase `b`).
  - Steps: rebuild and restart (rule 9). Phase `b` (after phase `a`, which left `0999000011`
    with two periods):
    1. `POST /api/v4/declarations/imports/file-preview` with 4 rows: `0999000011` 2026-03-01
       import; `0999000011` 2026-07-10 export; `0999000011` 2025-06-01 import; `0999000012`
       2026-03-01 import. Declaration numbers: 12 digits starting with `10` (import) or `30`
       (export) that do not exist (check first). Expect `summary.unassigned` = 2 and
       `summary.newTaxCodes` = 1.
    2. `file-commit` with the preview hash: expect `mstRegistration` = `{ added: 1, failed: false }`.
    3. Read the 4 declarations back: staff of row 1 = import person of period 1; row 2 = export
       person of period 2; rows 3 and 4 empty.
    4. `GET /overview`: `0999000012` has state `pending`, origin `import`; `GET /detail?mst=0999000012`:
       one period `''..''`, history holds the "origin" entry.
    5. `POST /discover` `{ dryRun: true }`: print `found` (the demo data has 24 unknown MSTs; do
       not register them here).
  - Done when: `--phase a`, then `--phase b` print only PASS; `--phase cleanup` restores the
    counts. Paste into `progress.md`.

## Group C: re-apply

- [x] **C1 Re-apply preview and apply** (R5). Difficulty HIGH.
  - Files: create `server-v4/src/modules/mst-assignments/mstReapplyPlan.ts` (pure),
    `postgresMstReapplyStore.ts`; edit `mstAssignmentSchemas.ts`, `mstAssignmentsService.ts`,
    `MstAssignmentsController.ts`, `mstAssignmentsRoutes.ts`,
    `server-v4/src/persistence/runtimePersistence.ts`, `server-v4/src/app/build-v4-app.ts`;
    create `tests/server-v4/mstReapplyPlan.test.js`, `tests/server-v4/postgresMstReapplyStore.test.js`;
    edit `tests/server-v4/postgresMstAssignmentsRoute.test.js`.
  - Steps: `design.md` section 4.7. `classifyReapply(candidates, periodsByMst, roster)` returns
    the six numbers, the `willChange` list (id, key, mst, before and after of staff and team) and
    the samples.
  - Not allowed: clearing a staff name; updating a reviewed declaration; trusting counts or ids
    sent by the browser; any change in `server-v4/src/modules/declarations/`.
  - Stop if: the declaration reader caches rows in memory in PostgreSQL mode (search
    `server-v4/src/modules/declarations/` for a cache that would serve the old staff after the
    update).
  - Tests (period P2 of MST `0999000011`: `2026-07-01..''` import "Lê Thị Mai" team "Tổ 2"):

    | Candidate | Class |
    |---|---|
    | 2026-07-20 import, staff "Nguyễn Thị Hương", not reviewed, not hand-edited | `willChange`, after = "Lê Thị Mai", "Tổ 2" |
    | same, staff "lê thị mai" | `unchanged` |
    | same, staff `''` | `willChange` |
    | 2026-07-20 export (no export person), staff "Ai đó" | `skippedNoAssignee` |
    | 2020-01-01 import, staff "Ai đó" (outside every period) | `skippedNoAssignee` |
    | 2026-07-20 import, staff Hương, reviewed | `skippedReviewed` |
    | 2026-07-20 import, staff Hương, hand-edited | `skippedManual` |
    | reviewed and hand-edited | `skippedReviewed` |
    | 60 `willChange` | `samples` has 50 |
    | store apply, `expectedWillChange` differs | 409 `reapply_stale`, no UPDATE sent |
    | store apply | UPDATE with the ids of `willChange` only; one event per id, `event_type` `mst_reapply`, payload has `key`, `changes` with `nhan_vien`; `team` change only when the team differs |
    | route preview, logged in without `mstEdit` | 200 |
    | route apply without `mstEdit` | 403 |
    | body with 501 MSTs or 0 MSTs | 400 |

  - Verify: `pnpm exec vitest run tests/server-v4/mstReapplyPlan.test.js tests/server-v4/postgresMstReapplyStore.test.js tests/server-v4/postgresMstAssignmentsRoute.test.js --environment node --maxWorkers=2`;
    `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`.

- [x] **C2 Checkpoint C on the real database.** Difficulty MEDIUM.
  - Files: edit `.cutover/accept-mst-periods-api.mjs` (phase `c`).
  - Steps: rebuild and restart. Phase `c` (after `a` and `b`): import 3 more declarations of
    `0999000011` dated 2026-07-11, 2026-07-12, 2026-07-13 (import; they get the import person of
    period 2). Mark the first reviewed and change the staff of the second by hand, both through
    the same API calls the list screen uses (find them in `declarationsRoutes.ts`). Edit period 2
    through `/batch` to another import person. Then:
    1. preview: `willChange` = 1, `skippedReviewed` = 1, `skippedManual` = 1;
    2. apply with `expectedWillChange: 99`: 409 `reapply_stale`; the declarations are unchanged;
    3. apply with 1: `changed` = 1; the third declaration has the new person; the first two are
       unchanged; the history of the third (the declaration events endpoint) shows the change.
  - Stop if: the hand edit is not counted in `skippedManual`: the event shape differs from
    `design.md` 4.7; report the shape you see.
  - Done when: `a`, `b`, `c` print only PASS; `cleanup` restores the counts. Paste into
    `progress.md`.

## Group D: interface

- [x] **D1 Model, API client, save function** (R4.3, R9.5). Difficulty MEDIUM.
  - Files: create `src/components/mst-periods/model/periodChanges.js`, `model/periodDisplay.js`,
    `model/urlState.js`, `mstPeriodsApi.js`, `mstPeriodsCopy.js`; edit `src/lib/mstAssignments.js`,
    `src/lib/storeRuntime.js`, `src/lib/store.js`, `src/lib/apiRoutes.js`; create
    `tests/mstPeriods.periodChanges.test.js`, `tests/mstPeriods.periodDisplay.test.js`,
    `tests/mstPeriods.urlState.test.js`, `tests/mstPeriodsApi.test.js`; edit
    `tests/mstAssignmentsStore.test.js`.
  - Steps: `design.md` sections 3.3, 6.2 (first paragraph), 6.3, 6.4. `periodDisplay.js` also
    exports `filterItems(items, filters, today)` and `rangeText(period)`.
  - Tests: every row H1 to H9 of table 3.3, plus:

    | Case | Expected |
    |---|---|
    | H2 output | the update carries `key` and `expected` equal to the stored row (all 8 fields) and `row.effective_to` = the day before F; `status` of written rows is `''` |
    | `buildEndChange(P, '2025-12-31')` with P from 2026-01-01 | refused |
    | `buildEditChange` end before start | refused |
    | `rangeText` of `''..''`, `2026-01-01..''`, `''..2026-06-30`, `2026-01-01..2026-06-30` | "Từ đầu → nay", "01/01/2026 → nay", "Từ đầu → 30/06/2026", "01/01/2026 → 30/06/2026" |
    | `filterItems` with `state: 'pending'`, `q: 'playwright'`, `staff`, `team`, `origin`, `changed: '7'` | one test each, on 6 fixture items |
    | `filterItems` on 5,000 generated items | returns in under 50ms |
    | `urlState` read of `?mstTab=hq&state=pending&page=3&mst=0101234567` | the object; unknown `state` value is dropped |
    | `urlState` write of defaults | no param in the URL; other params (`tab`, `section`) untouched |
    | `applyMstChanges` | posts to `/batch`; replaces the cache with `rows` only after the answer; a rejected request leaves the cache untouched |

  - Verify: `pnpm exec vitest run tests/mstPeriods.periodChanges.test.js tests/mstPeriods.periodDisplay.test.js tests/mstPeriods.urlState.test.js tests/mstPeriodsApi.test.js tests/mstAssignmentsStore.test.js --maxWorkers=2`;
    `pnpm run typecheck:frontend`; `pnpm lint`.

- [x] **D2 The list** (R7, R12, R13). Difficulty HIGH.
  - Files: create `src/components/mst-periods/useMstOverview.js`, `MstPeriodsTab.jsx`,
    `MstNumbersStrip.jsx`, `MstToolbar.jsx`, `MstTable.jsx`; edit `src/components/MstHqContainer.tsx`;
    create `tests/mstPeriodsTab.test.jsx`; edit `tests/mstHqContainerReadonly.test.jsx`.
  - Steps:
    1. Before screenshots at 1440 and 390, light and dark, of the current tab into
       `.tmp/mst-periods/before/` (navigate by URL after login; wait until rows are there).
    2. Build the read-only list from `GET /overview`: strip, notice line (R7.7, button without
       action until D6), toolbar (search, "Bộ lọc", "Hiển thị"; "Công cụ" and "Thêm MST" appear in
       D4 and D6), table, footer. Layout per `design.md` 6.5 and the mockup.
    3. `MstHqContainer.tsx`: tabs "Gán MST" and "Đại lý HQ" driven by `mstTab`; remove the "Lịch
       sử" tab; render `MstPeriodsTab` for `mst`. Keep `MSTAssignment.tsx` on disk (deleted in D7).
    4. The Đại lý HQ column renders `item.agency` of the overview (server-side join, design 4.4):
       the agents joined by ", ", or the light label "Chưa có đại lý" when null (R7.8).
  - Not allowed: write controls (they come in D4); raw palette classes, `dark:`, `transition-all`,
    `backdrop-blur`, hex colours; a card around the toolbar; emoji.
  - Tests:

    | Case | Expected |
    |---|---|
    | overview with 3 items | 3 rows; columns of R7.1 in order |
    | click "Chờ gán" in the strip | only pending rows; URL has `state=pending`; the button has `aria-pressed="true"` |
    | strip button accessible name | "Lọc: Chờ gán, 1 MST" |
    | type in search | rows filtered; URL has `q=` |
    | open with `?state=pending&q=abc` | filters applied on first render |
    | `unknownTaxCodes: 24` | the notice "24 MST trong tờ khai chưa có trong danh sách." |
    | `unknownTaxCodes: 0` | no notice |
    | loading, error | "Đang tải…"; the error sentence with "Tải lại", which calls the API again |
    | no item | the empty state of design 6.4 |
    | container with `mstTab=hq` in the URL | the HQ tab is shown; no "Lịch sử" tab exists |
    | `canEdit=false` | same rows; no checkbox column |

  - Done when: tests green; in the browser at 1440x900 the first row starts within 220px of the
    top of the content area (measure and paste the number); after screenshots looked at.
  - Verify: `pnpm exec vitest run tests/mstPeriodsTab.test.jsx tests/mstHqContainerReadonly.test.jsx --maxWorkers=2`;
    `pnpm run typecheck:frontend`; `pnpm lint`.

- [x] **D3 The MST panel** (R8). Difficulty MEDIUM.
  - Files: create `MstDetailPanel.jsx`, `PeriodTimeline.jsx`, `MstHistoryList.jsx`; edit
    `MstPeriodsTab.jsx`, `MstTable.jsx`; create `tests/mstDetailPanel.test.jsx`.
  - Steps: `design.md` 6.1 (panel paragraph), 4.5 for the data, 6.4 for the copy. Row click or
    Enter sets `mst=` in the URL; the panel loads `GET /detail`; Esc and the close button remove
    the param and return focus to the row.
  - Tests:

    | Case | Expected |
    |---|---|
    | click a row | panel with MST, company, state; URL has `mst=` |
    | open the page with `?mst=0101234567` | the panel is open |
    | detail with P2 then P1 | two period blocks in that order with the range texts |
    | detail with a gap | "Không có người phụ trách: 01/07/2026 → 14/07/2026, 3 tờ khai" |
    | period with `unassigned: 1` | "1 chưa gán" |
    | history entries | newest first; field labels from the copy table; origin entry reads "Tự thêm từ import Excel" |
    | Esc | panel closed, `mst` param gone, focus on the row |
    | detail request fails | error text with "Tải lại" |
    | `canEdit=false` | no action button in the panel |

  - Verify: `pnpm exec vitest run tests/mstDetailPanel.test.jsx tests/mstPeriodsTab.test.jsx --maxWorkers=2`;
    `pnpm run typecheck:frontend`; `pnpm lint`.

- [x] **D4 Actions** (R9, R4.3, L5, T10, T11). Difficulty HIGH.
  - Files: create `dialogs/AssignDialog.jsx`, `dialogs/assignSave.js`, `dialogs/EditPeriodDialog.jsx`,
    `dialogs/EndPeriodDialog.jsx`; edit `MstPeriodsTab.jsx`, `MstToolbar.jsx`, `MstTable.jsx`,
    `MstDetailPanel.jsx`, `PeriodTimeline.jsx`; create `tests/mstPeriodsActions.test.jsx`,
    `tests/mstPeriodsAssignSave.test.js`.
  - Steps:
    1. "Thêm MST" (toolbar), "Gán cho MST" (row action for a pending MST and its panel),
       "Chuyển giao" (row action and panel) all open `AssignDialog` in the matching mode and build
       their changes with `buildHandoverChanges`. Bulk bar "Gán nhân viên": persons-only, one
       call per selected MST, all changes in one `/batch`; if any MST is refused, list the
       refusals in the dialog and send nothing.
    2. Modes "Thêm MST" and "Gán cho MST" carry the unified part (L5): company and agency fields,
       pre-filled from `detail.suggested` (T11) when the MST is known; the agency field is
       optional and may stay empty. Handover mode hides both fields. The agency input is a plain
       text input with the suggestion as its initial value, plus a combobox of agencies already
       used in other bindings (read them from the overview items) — no free-text person names
       anywhere, but agency IS free text because declaration agency names are free text.
    3. "Áp dụng từ" choices per R9.2; "Từ tờ khai đầu tiên" uses `declarations.firstDate` of the
       overview item and is hidden when null.
    4. `assignSave.js` implements the sequential write of `design.md` 6.2 (T10): agency binding
       first through the existing hq-agencies write path (find and reuse the API function used by
       `hqAgencyManagerModel.js` — do not write a second client), then `applyMstChanges`; both
       outcomes collected and returned for the dialog.
    5. `EditPeriodDialog`, `EndPeriodDialog`, delete with `useAppDialog` confirmation.
    6. Saving and errors per `design.md` 6.2. The team sent is the roster team of the import
       person, else of the export person.
  - Not allowed: optimistic updates; a toast before the 2xx; free-text person names; a second
    hq-agencies write client; writing the agency when its field is empty.
  - Tests:

    | Case | Expected |
    |---|---|
    | "Thêm MST" with a new MST, two persons, date, agency filled | agency save called once with the agency, then `applyMstChanges` with one `create`; toast "Đã thêm MST …"; overview reloaded |
    | "Thêm MST" with agency empty | no agency write at all; only `applyMstChanges` |
    | "Thêm MST" with an MST already in the list | no request; its panel opens |
    | "Gán cho MST" on a pending MST, "Từ đầu", agency pre-filled from `suggested` | one `update` of the pending period (H3) plus the agency save with the suggestion value |
    | agency save fails, persons save succeeds | persons stay saved; inline agency error with "Thử lại phần đại lý"; retry calls only the agency save |
    | agency saved, persons refused 409 `mst_period_overlap` | the server message inline; no duplicate agency write on retry; dialog recomposes from reloaded detail |
    | "Gán nhân viên" bulk on 2 selected pending MSTs | one request with 2 changes, no agency write; toast "Đã gán nhân viên cho 2 MST" |
    | "Chuyển giao" from 2026-07-01 | the note names the current persons and "30/06/2026"; request has `update` then `create` (H2); no company/agency field visible |
    | "Chuyển giao" with the start date of the running period | the H4 message in the dialog; no request |
    | server answers 409 `mst_period_overlap` | the server message is shown in the dialog; the fields keep their values; overview reloaded; no toast |
    | server answers 409 `mst_row_stale` | same handling |
    | network error | toast with the error; dialog stays open |
    | "Kết thúc giai đoạn" with a date | `update` with that `effective_to`; toast "Đã kết thúc giai đoạn" |
    | "Xóa giai đoạn" confirmed | `delete` change; toast "Đã xóa giai đoạn" |
    | "Xóa giai đoạn" cancelled | no request |
    | `canEdit=false` | none of these controls exists |
    | no person chosen | H9 message; save button stays usable |
    | `assignSave` unit: agency empty / agency ok+persons ok / agency fail / persons fail | four rows, exact call order and collected outcomes |

  - Verify: `pnpm exec vitest run tests/mstPeriodsActions.test.jsx tests/mstPeriodsTab.test.jsx tests/mstDetailPanel.test.jsx --maxWorkers=2`;
    `pnpm run typecheck:frontend`; `pnpm lint`.

- [x] **D5 Re-apply dialog** (R5.1, R5.5). Difficulty MEDIUM.
  - Files: create `dialogs/ReapplyDialog.jsx`; edit `MstPeriodsTab.jsx`, `MstDetailPanel.jsx`;
    create `tests/mstReapplyDialog.test.jsx`.
  - Steps: `design.md` 6.2 last paragraph and the copy of 6.4. The dialog shows the counts, the
    sample table, "Áp dụng lại cho {n} tờ khai" (sends `expectedWillChange` = the previewed
    number) and "Để nguyên". On 409 `reapply_stale` it previews again and says so.
  - Tests:

    | Case | Expected |
    |---|---|
    | a save changed persons; preview returns `willChange: 6` | the dialog opens with "6 tờ khai đang ghi người phụ trách khác với giai đoạn." |
    | preview returns `willChange: 0` after a save | no dialog |
    | panel action "Áp dụng lại cho tờ khai", `willChange: 0` | the dialog says "Tờ khai đã khớp với giai đoạn." |
    | skipped counts 1, 2, 3 | "Không đổi: 1 đã duyệt, 2 đã sửa tay, 3 ngoài giai đoạn." |
    | confirm | `applyReapply` called with `expectedWillChange: 6`; toast "Đã áp dụng lại cho 6 tờ khai"; detail reloaded |
    | "Để nguyên" | no apply request |
    | apply answers 409 `reapply_stale` | a new preview is requested; the stale sentence is shown |
    | `canEdit=false` | the panel has no re-apply action |

  - Verify: `pnpm exec vitest run tests/mstReapplyDialog.test.jsx tests/mstPeriodsActions.test.jsx --maxWorkers=2`;
    `pnpm run typecheck:frontend`; `pnpm lint`.

- [x] **D6 Tools** (R10, R3.6, R7.7). Difficulty MEDIUM.
  - Files: create `dialogs/ImportListDialog.jsx`; edit `MstToolbar.jsx`, `MstPeriodsTab.jsx`;
    create `tests/mstPeriodsTools.test.jsx`.
  - Steps:
    1. "Công cụ" menu with the entries of the copy table.
    2. Excel list: parse with `src/components/mst-assignment/model/importSheet.js` exactly as
       `src/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js` does (read it;
       reuse its validation messages) — except the date handling, which follows design 6.7 /
       R10.4: no silent fallback for unparseable dates, invalid rows are listed per line in the
       summary and never written; for each valid MST call `buildHandoverChanges` with the chosen
       date; show the summary of R10.1;
       save with `applyMstChanges(changes, { source: 'import' })`.
    3. Exports: `src/components/mst-assignment/model/exportDataset.js` as
       `src/components/mst-assignment/hooks/useMSTAssignmentExportWorkspace.js`
       uses it, fed with the period rows of the cache (`getMSTMap`), filtered by the MSTs on
       screen for "đang lọc".
    4. Scan: dry run, confirmation with the count, then the real call; replace the cache with
       `rows` (`updateCachedItem` is inside the store: add a small exported function next to
       `applyMstChanges` if none fits); reload the overview. The notice button of D2 runs the same
       flow.
  - Tests:

    | Case | Expected |
    |---|---|
    | file with a new MST, an MST whose running period has other persons, an MST equal to its running period | summary "1 mới, 1 chuyển giao, 1 không đổi" (wording from the copy file); 3 changes at most; the unchanged one sends nothing |
    | file row refused by H5 | listed with its reason; nothing is sent until the user confirms the rest |
    | text date `abc` in a non-empty cell; text date `15/13/2026`; end before start | each row listed with line number, original text and reason; the valid rows alone are sent after "Tiếp tục với {n} dòng hợp lệ"; no silent substitution |
    | every row invalid | nothing is written; message "Không có dòng nào hợp lệ — chưa ghi gì." |
    | text dates `15/03/2026`, `15/03/26`, `2026/03/15` | all parse to `2026-03-15` |
    | export "đang lọc" with 2 MSTs on screen | the dataset holds only periods of those 2 MSTs |
    | scan, dry run `found: 24` | confirmation "Thêm 24 MST có trong tờ khai vào danh sách chờ gán?" |
    | scan confirmed | `discover({ dryRun: false })`; toast "Đã thêm 24 MST vào danh sách chờ gán" |
    | scan, `found: 0` | "Mọi MST trong tờ khai đã có trong danh sách."; no second request |
    | `canEdit=false` | the menu holds only the four exports |

  - Verify: `pnpm exec vitest run tests/mstPeriodsTools.test.jsx --maxWorkers=2`;
    `pnpm run typecheck:frontend`; `pnpm lint`.

- [x] **D7 Remove the old screen** (design 6.6, R13.7). Difficulty HIGH.
  - Steps:
    1. With the grep tool list every importer of `src/components/MSTAssignment.tsx`,
       `src/hooks/useMSTQuickFilters.js` and of each file under `src/components/mst-assignment/`.
       Expected importers outside the folder: `MstHqContainer.tsx` (already switched in D2),
       `KPIAdjustments.tsx` (`table/PageSizeControl.jsx`, kept), the new `mst-periods` files
       (`model/importSheet.js`, `model/exportDataset.js`, kept; `model/rowIdentity.js` is imported
       by `exportDataset.js`, kept).
    2. Rewrite the "Gán MST" block of `tests/v4SavePaths.bugCondition.hooks.test.jsx` and
       `tests/v4SavePaths.preservation.hooks.test.jsx` against `MstPeriodsTab` with a fake API:
       the cache changes only after a 2xx; a failed save keeps the typed values and shows the
       Vietnamese error; a read-only user sends nothing; an unchanged form sends nothing. Keep the
       ids of the cases in the test names.
    3. Rewrite the block "Luồng quản trị – Gán MST" of `tests/e2e.admin-flows.test.jsx` (2 tests)
       against the new tab: add an MST through the dialog; filter by state.
    4. Delete `src/components/MSTAssignment.tsx`, `src/hooks/useMSTQuickFilters.js` and its test
       if one exists, and under `src/components/mst-assignment/` everything except
       `table/PageSizeControl.jsx`, `model/importSheet.js`, `model/exportDataset.js`,
       `model/rowIdentity.js`,
       `hooks/useMSTAssignmentPageSize.js` (dependency of the kept PageSizeControl).
       Exception clarified after the step-1 stop condition fired: `model/statusDate.js` is not kept
       in place — MOVE it to `src/components/mst-periods/model/` (the new screen is its only
       post-D7 consumer), update importers, and move its test `mstAssignment.status-date.test.js`
       along under a fitting new name instead of deleting it; keep `mstAssignment.pagination.test.jsx`
       since it tests the kept PageSizeControl+hook.
    5. Delete only these tests: `tests/mstAssignment.column-visibility.test.jsx`,
       `mstAssignment.column-widths.test.jsx`, `mstAssignment.company-name.test.jsx`,
       `mstAssignment.create-row-state.test.js`, `mstAssignment.displaySelectors.test.js`,
       `mstAssignment.history-formatting.test.js`, `mstAssignment.layout-hooks.test.jsx`,
       `mstAssignment.person-columns.test.jsx`, `mstAssignment.status-date.test.js`,
       `mstAssignment.status-view-model.test.js`, `mstAssignment.timeline.test.jsx`,
       `mstAssignmentAddFormPanel.test.jsx`, `mstAssignmentDataTablePanel.test.jsx`,
       `mstAssignmentHistoryFilterPanel.test.jsx`, `mstAssignmentStaffCombobox.test.jsx`,
       `mstAssignmentStaffFilterPanel.test.jsx`, `mstAssignmentTimelinePanel.test.jsx`, and every
       `tests/useMSTAssignment*.test.jsx`. Keep `mstAssignment.exportDataset.test.js`,
       `mstAssignment.import-sheet.test.js`, `mstAssignment.row-identity.test.js`,
       `mstAssignment.pagination.test.jsx` (if it tests `PageSizeControl`; if it tests a deleted
       hook, delete it and say so), `tests/excelSerialDate.test.js`, and every
       `tests/mstAssignmentsStore*`, `mstAssignmentsApi*`, `mstSaveFlow*`, `mstValidation*`,
       `mstAssignmentChanges*` test.
    6. Remove unused keys `mst.*` from `src/lib/i18n.js` only if no file references them.
    7. Add `tests/mstPeriods.surface.test.js` modelled on `tests/dataImporter.surface.test.js`:
       no raw palette class, no `dark:`, no `transition-all`, no `backdrop-blur`, no hex colour
       in `src/components/mst-periods/`.
  - Stop if: step 1 finds an importer that is not in the expected list.
  - Done when: the grep of step 1 finds nothing deleted still imported; `pnpm run typecheck:frontend`
    and `pnpm lint` pass; `pnpm test:safe` (frontend group) passes.
  - Verify: `pnpm exec vitest run tests/v4SavePaths.bugCondition.hooks.test.jsx tests/v4SavePaths.preservation.hooks.test.jsx tests/e2e.admin-flows.test.jsx tests/mstPeriods.surface.test.js --maxWorkers=2`;
    `pnpm run typecheck:frontend`; `pnpm lint`; `pnpm test:safe`.

- [x] **D8 Tab "Đại lý HQ": tokens** (R11). Difficulty MEDIUM.
  - Files: edit `src/components/HQAgencyManager.tsx`,
    `src/components/hq-agency-manager/HQAgencyManagerControls.jsx`, `HQAgencyTable.jsx`; create
    `tests/hqAgencyManager.surface.test.js`.
  - Steps:
    1. Write the guard test first (model: `tests/dataImporter.surface.test.js`) and see it fail
       (about 180 hits).
    2. Replace classes with the mapping of `design.md` section 7. Read the diff of commit
       `47bf988` for the same patterns. If you script the replacement, the script must change
       only these three files and only `className` strings; review the whole diff by eye.
    3. Before and after screenshots of the tab (1440 and 390, light, dark and high contrast) with
       real rows; look at each.
  - Not allowed: changing behaviour, markup structure, `data-testid`, or copy.
  - Done when: guard green; `tests/hqAgency*.test.*` pass unchanged.
  - Verify: `pnpm exec vitest run tests/hqAgencyManager.surface.test.js tests/hqAgencyManager.test.jsx tests/hqAgencyManagerControls.test.jsx tests/hqAgencyTable.test.jsx tests/hqAgencyManagerModel.test.js --maxWorkers=2`;
    `pnpm lint`.

## Group F: agency catalog (R14, design 7A) — added 2026-11-30, runs before group E

Read `requirements.md` L6 to L11, T12 to T16, R14 and `design.md` section 7A before any task of
this group. Expected texts, status codes and the label table come from design 7A, never from the
code under test.

- [x] **F1 Server: catalog table, label rule, API, binding check** (R14.2 to R14.5, R14.8).
  Difficulty HIGH.
  - Files: create `packages/domain/src/agencyLabel.js`, `agencyLabel.d.ts`;
    `server-v4/src/migration/files/017_customs_agencies.ts` (register in `index.ts`);
    in `server-v4/src/modules/hq-agencies/`: `agencyCatalog.ts` (types, `planAgencyWrite`),
    `agencyCatalogStore.ts` (interface), `postgresAgencyCatalogStore.ts`,
    `agencyCatalogService.ts`, `AgencyCatalogController.ts`; edit `hqAgenciesRoutes.ts`,
    `hqAgenciesService.ts` (binding check), `hq-agencies.module.ts`,
    `server-v4/src/app/build-v4-app.ts` (wiring). Tests: `tests/server-v4/agencyLabel.test.js`,
    `agencyCatalogRules.test.js`, `postgresAgencyCatalogStore.test.js`,
    `postgresAgencyCatalogRoute.test.js`; extend `tests/server-v4/migrationFiles.test.ts`;
    create `.cutover/accept-agency-catalog-api.mjs`.
  - Steps:
    1. List every writer of `tax_code_agency_bindings` / `tax_code_agency_binding_agents` and of
       the key `hq_agencies_v1` on the server (grep `server-v4/src`). **Stop if** a writer other
       than `HqAgenciesService` (through its stores) is still reachable by a request.
    2. `agencyLabel.js` from design 7A.1, one test per table row, plus the agreement test with
       `normalizeAgentName` (export it from `postgresHqAgenciesStore.ts`).
    3. Migration 017 exactly as design 7A.2; `migrationFiles.test.ts` covers it like 016.
    4. `planAgencyWrite` (pure) from the table of 7A.3, one test per row.
    5. Store, service, controller, routes of 7A.3. Reads follow `listBindings` for who may read
       (guest included when the public viewer is on); writes follow `assertCanManage`. In
       SQLite fallback mode the four routes answer 501 (T15) — follow how module
       mst-assignments answers 501 for its PostgreSQL-only routes.
    6. Binding check T14 in `upsertBinding` (PostgreSQL mode only). Existing tests that post
       bindings get a catalog fixture; none is deleted or skipped.
    7. `pnpm run build:server-v4`, restart the API (`.cutover/start-api.ps1`), run the
       acceptance script against the test stack. It uses the tax codes `0999000021` to
       `0999000023` and labels starting with `ZZ-TEST`, prints counts of `customs_agencies` and
       of bindings before and after, and deletes everything it created.
  - Not allowed: an id column on the bindings (T12); changing the shape of `GET /` or of
    `hq_agencies_v1`; a SQLite implementation of the catalog; editing migrations 001 to 016.
  - Test table (route level, fake pool; and again in the acceptance script on the real DB):

    | Input | Expected |
    |---|---|
    | `GET /catalog` after 017 on a DB holding agent "FCL" | item `{ label: "FCL", shortName: "FCL", taxCode: "", fullName: "", needsReview: true, usageCount: 1 }` |
    | `GET /catalog` as guest, public viewer on | 200 |
    | `POST /catalog` without session | 401; without `mstEdit`/`accountManage` 403 |
    | `POST` `{ taxCode: "0999000021", fullName: "Công ty TNHH ZZ-TEST Một Việt Nam", shortName: "" }` | 201, label "ZZ-TEST Một" |
    | `POST` same label again with tax code `0999000022` | 409 `hq_agency_duplicate_label` |
    | `POST` tax code `0999000021` again with another name | 409 `hq_agency_duplicate_tax_code` |
    | `POST` tax code "123" | 400 `invalid_request`, message of 7A.3 |
    | `POST` short name "A, B" | 400 `invalid_request` |
    | `PUT` unassigned agency, short name "ZZ-TEST-1" | 200, label "ZZ-TEST-1" |
    | binding `POST /` for MST `0999000023` with agents `["zz-test-1"]` | 2xx, stored agent "ZZ-TEST-1"; catalog `usageCount` 1 |
    | binding `POST /` with agents `["ZZ-TEST-1", "Không Có"]` | 409 `hq_agency_unknown`, `details.unknown = ["Không Có"]`, binding unchanged |
    | `PUT` assigned agency with short name "ZZ-TEST-2" | 409 `hq_agency_label_locked` |
    | `PUT` assigned agency, same short name, new full name and tax code | 200, label unchanged |
    | `DELETE` assigned agency | 409 `hq_agency_in_use`, `details.usageCount = 1` |
    | binding `POST /` for `0999000023` with agents `[]`, then `DELETE` the agency | 2xx then 200 |
    | `DELETE` unknown id | 404 |
    | saving an existing real binding unchanged (acceptance script only) | 2xx |

  - Done when: tests green; acceptance script prints only PASS and equal counts before/after.
  - Verify: `pnpm exec vitest run tests/server-v4/agencyLabel.test.js tests/server-v4/agencyCatalogRules.test.js tests/server-v4/postgresAgencyCatalogStore.test.js tests/server-v4/postgresAgencyCatalogRoute.test.js tests/server-v4/migrationFiles.test.ts tests/server-v4/postgresHqAgenciesRoute.test.js --environment node --maxWorkers=2`;
    `pnpm run typecheck:server-v4`; `pnpm run lint:server-v4`;
    `node .cutover/accept-agency-catalog-api.mjs`.

- [x] **F2 Tab "Đại lý HQ" becomes the catalog: list, add, edit, delete** (R14.1 to R14.4,
  R14.8, R14.9, R13). Difficulty HIGH.
  - Files: edit `src/lib/hqAgencies.js` (split regex); create `src/lib/hqAgencyCatalogApi.js`;
    create under `src/components/hq-agency-catalog/`: `useAgencyCatalog.js`,
    `model/agencyCatalogModel.js`, `HqAgencyCatalogTab.jsx`, `AgencyTable.jsx`,
    `AgencyFormDialog.jsx`, `DeleteAgencyDialog.jsx`, `hqAgencyCatalogCopy.js`; edit
    `src/components/MstHqContainer.tsx`, `src/components/mst-periods/model/urlState.js`.
    Tests: `tests/hqAgencyCatalogModel.test.js`, `tests/hqAgencyCatalogApi.test.js`,
    `tests/hqAgencyCatalogTab.test.jsx`, `tests/hqAgencyCatalog.surface.test.js` (guard, model
    `tests/hqAgencyManager.surface.test.js`, scanning the new folder recursively); extend
    `tests/hqAgenciesStore.test.js`.
  - Steps:
    1. R14.9 first: failing test "`parseAgencyList('FC LOGISTICS, G&B')` gives
       `['FC LOGISTICS', 'G&B']`", then the regex. List the callers of `parseAgencyList` and
       run their tests.
    2. API client and hook (design 7A.4). The hook exposes `{ items, loading, error, reload }`.
    3. Model: filter, sort, `resolveAgencyToken`, `resolveAgencyCell`.
    4. Tab, table, form dialog, delete dialog with the copy table of 7A.4. The form checks with
       `planAgencyWrite`'s messages before sending and shows the live label preview.
    5. `MstHqContainer` renders the new tab for `mstTab=hq`; `agency=new` in the URL opens the
       add dialog. The old `HQAgencyManager` is no longer imported there (its files are deleted
       in F6).
    6. `pnpm run build:safe`, restart the preview, then in the browser on the test stack: add
       `ZZ-TEST` agency, edit it, delete it; screenshots light, dark, high contrast at 1440 and
       light at 390 into `.tmp/hq-agency-catalog/`; guest: list visible, no write control, no
       401/403. Look at each screenshot. Leave no test agency behind (count before = after).
  - Not allowed: editing bindings from this tab; a new dependency; raw palette classes, `dark:`,
    `transition-all`, `backdrop-blur`, hex colours; emoji.
  - Test table (`HqAgencyCatalogTab` rendered with a fake API):

    | Input | Expected |
    |---|---|
    | 3 items, one `needsReview` | 3 rows; badge "Cần bổ sung" on one; notice "1 đại lý cần bổ sung MST hoặc tên đầy đủ." |
    | click "Chỉ xem các đại lý này" | 1 row; action text becomes "Xem tất cả" |
    | search "fc logis" | only the matching row |
    | `canEdit=false` | no "Thêm đại lý", no "Sửa", no "Xóa", no import entry; export stays |
    | add: full name "Công ty TNHH FC LOGISTICS Việt Nam", no short name | preview "Tên trên tờ khai: FC LOGISTICS" |
    | add with tax code "123" | inline error "MST đại lý phải có 10 hoặc 13 chữ số.", no request |
    | add valid, API answers 201 | one `create` call, toast "Đã thêm đại lý FC LOGISTICS", `reload` called, dialog closed |
    | add valid, API answers 409 `hq_agency_duplicate_label` | dialog open, values kept, server message shown, no toast |
    | edit an item with `usageCount: 2` | short-name field disabled; `lockedNote` with 2 |
    | delete an item with `usageCount: 0`, confirm | one `remove` call, toast "Đã xóa đại lý {label}" |
    | delete an item with `usageCount: 2` | blocked text with 2, no "Xóa đại lý" button, no request |
    | list request fails | "Không tải được danh mục đại lý." and "Thử lại" calls `reload` |
    | URL `agency=new`, `canEdit=true` | add dialog open |

  - Done when: tests and guard green; screenshots looked at; no test data left.
  - Verify: `pnpm exec vitest run tests/hqAgencyCatalogModel.test.js tests/hqAgencyCatalogApi.test.js tests/hqAgencyCatalogTab.test.jsx tests/hqAgencyCatalog.surface.test.js tests/hqAgenciesStore.test.js tests/hqIntegration.test.js --maxWorkers=2`;
    `pnpm lint`; `pnpm run typecheck:frontend`.

- [x] **F3 Catalog: Excel import and export** (R14.1). Difficulty MEDIUM.
  - Files: create `src/components/hq-agency-catalog/ImportAgenciesDialog.jsx`,
    `model/agencyImport.js` (pure classification); edit `HqAgencyCatalogTab.jsx`,
    `hqAgencyCatalogCopy.js`. Tests: `tests/hqAgencyCatalogImport.test.js`,
    `tests/hqAgencyCatalogImportDialog.test.jsx`.
  - Steps: design 7A.4 "Catalog import". Parse the workbook the way
    `src/components/mst-periods/dialogs/ImportListDialog.jsx` does (`loadXlsx`,
    `normalizeWorkbookCellText`). Classification is the pure function
    `classifyAgencyImportRows(rows, items)`. Export through
    `src/components/mst-assignment/model/exportDataset.js`.
  - Test table (`classifyAgencyImportRows`, catalog = one assigned agency "FCL" with tax code
    `0100000001` and one unassigned "G&B" without tax code):

    | Row | Expected |
    |---|---|
    | MST `0100000002`, name "Công ty TNHH ABC Việt Nam", no short name | "mới", label "ABC" |
    | MST `0100000001`, name changed, short name "FCL" | "cập nhật" |
    | MST `0100000001`, same name, short name "FCL" | "không đổi" |
    | MST `0100000001`, short name "FC" | error: the locked message of 7A.3 with the MST count |
    | no MST, short name "G&B", name "Công ty G&B" | error "MST đại lý phải có 10 hoặc 13 chữ số." |
    | MST "12", name "X" | same error |
    | MST `0100000003`, no name | error "Nhập tên đại lý." |
    | two rows giving the same label | the second is an error: duplicate label message |
    | MST `0100000004`, short name "G&B" (label of another agency) | error: duplicate label message |
    | all rows invalid | no write; text "Không có dòng nào hợp lệ — chưa ghi gì." |

    Dialog: with 2 valid and 1 invalid row the button reads "Tiếp tục với 2 dòng hợp lệ"; after
    it, exactly 2 API calls; one of them refused: its line and the server message are listed,
    the toast counts only the saved ones.
  - Not allowed: writing any row before the user pressed the button; guessing a tax code.
  - Verify: `pnpm exec vitest run tests/hqAgencyCatalogImport.test.js tests/hqAgencyCatalogImportDialog.test.jsx tests/hqAgencyCatalogTab.test.jsx tests/hqAgencyCatalog.surface.test.js --maxWorkers=2`;
    `pnpm lint`; `pnpm run typecheck:frontend`.

- [x] **F4 "Gán MST": agencies picked from the catalog** (R14.5, R14.6). Difficulty MEDIUM.
  - Files: create `src/components/mst-periods/dialogs/AgencyMultiSelect.jsx`; edit
    `AssignDialog.jsx`, `assignSave.js`, `MstPeriodsTab.jsx`, `mstPeriodsCopy.js`. Tests: extend
    `tests/mstPeriodsAssignSave.test.js` and the dialog tests of D4 (find them with the grep
    tool: files rendering `AssignDialog`); create `tests/mstPeriodsAgencyMultiSelect.test.jsx`.
  - Steps: design 7A.5. Before editing `saveAgencyBinding` / `saveUnifiedAssignment`, list their
    callers and mocks (rule 2) and update all of them in this task.
  - Test table:

    | Input | Expected |
    |---|---|
    | catalog "FCL", "G&B"; type "g&" | only "G&B" listed; choosing it adds a chip |
    | two chips, save in assign mode | `saveAgency` called once with `agents: ["FCL", "G&B"]` |
    | search with no match | "Không có đại lý phù hợp." and the link "Thêm đại lý trong tab Đại lý HQ" with href `?tab=mst-hq&mstTab=hq&agency=new`, `target="_blank"` |
    | add mode, `detail.suggested.agency = "fcl"` | chip "FCL" pre-selected |
    | add mode, suggestion "XYZ" not in the catalog | no chip; line "Tờ khai ghi đại lý \"XYZ\" — chưa có trong danh mục." |
    | add mode, nothing selected | no agency write (as before) |
    | "Gán đại lý" mode, MST has "FCL", remove the chip | button "Gỡ đại lý"; save calls `removeAgencyBinding` once; toast "Đã gỡ đại lý của MST {mst}" |
    | "Gán đại lý" mode, MST has none, nothing selected | error "Chọn đại lý hoặc bấm Hủy.", no request |
    | server answers 409 `hq_agency_unknown` | message inline, dialog open, catalog `reload` called |
    | window gets focus again | catalog `reload` called |
    | `canEdit=false` | unchanged from D4: no write action |

  - Not allowed: free-text agency input; registering an agency from this dialog.
  - Verify: the D4 verify command of this file plus
    `tests/mstPeriodsAgencyMultiSelect.test.jsx`; `pnpm lint`; `pnpm run typecheck:frontend`.

- [x] **F5 "Gán MST": Excel import and export with the column "Đại lý"** (R14.7, T16).
  Difficulty HIGH.
  - Files: edit `src/components/mst-assignment/model/importSheet.js` (alias key),
    `src/components/mst-periods/dialogs/ImportListDialog.jsx`, the export code of the menu
    "Công cụ" (find it from `MstToolbar.jsx`), `mstPeriodsCopy.js`. Tests: extend
    `tests/mstPeriodsTools.test.jsx` and the import tests of D6.
  - Steps: design 7A.6, in its order. The nine cases of D6 must stay green unchanged.
  - Test table (catalog: "FCL" tax code `0100000001`, "FC LOGISTICS" no tax code; MST
    `0999000031` has agencies ["FCL"]):

    | Row | Expected |
    |---|---|
    | cell "Đại lý" empty | no agency change; classification as in D6 |
    | cell "fcl" for an MST without agency | valid; `agencyChange`; binding gets ["FCL"] |
    | cell "0100000001" | resolved to "FCL" |
    | cell "FCL; FC LOGISTICS" | two agencies, in this order |
    | cell "FCL" for `0999000031`, same persons | "không đổi", no request at all |
    | cell "FC LOGISTICS" for `0999000031`, same persons | valid; summary "…, 1 cập nhật đại lý"; no period request; one `upsertHQAgencies` call |
    | cell "ABC" (unknown) | error row "Dòng {line}: không tìm thấy đại lý \"ABC\" trong danh mục"; nothing of the row written |
    | cell "FCL, ABC" | error row naming "ABC" |
    | period batch refused by the server | no agency write |
    | period batch ok, `upsertHQAgencies` rejects | text "Đã nhập giai đoạn. Chưa lưu được đại lý: …"; button "Lưu lại đại lý" repeats only the agency call |
    | export | a column "Đại lý" with "FCL, FC LOGISTICS" for an MST having both |

  - Not allowed: creating an agency from the import; clearing agencies on an empty cell;
    changing the period classification of D6.
  - Verify: `pnpm exec vitest run tests/mstPeriodsTools.test.jsx <the D6 import test files> --maxWorkers=2`;
    `pnpm lint`; `pnpm run typecheck:frontend`.

- [x] **F6 Downstream, removal of the old screen, real-stack check** (R14.9, R14.10, design
  7A.7). Difficulty MEDIUM.
  - Steps:
    1. Rules editor options include the catalog labels (test first).
    2. O1 only if Lan answered "yes" (see `progress.md`): union of exclusions for a declaration
       with several agencies in `src/lib/rules.js` and `src/lib/importer.js`, table-tested
       ("A, B" with A excluding code X and B excluding Y excludes X and Y; a single agency
       behaves as before; unknown agency text excludes nothing). Otherwise skip and leave R14.10
       open.
    3. Delete the old screen and its tests (list in 7A.7) after the grep tool shows no importer
       left. **Stop if** an importer outside that list exists.
    4. Open a bead for "history of agency changes in the MST panel" (out of scope note of
       requirements section 4) and record it in `docs/open-backlog.md`.
    5. `pnpm run build:safe`, restart API and preview; on the test stack, through the browser:
       add an agency `ZZ-TEST` in "Đại lý HQ", assign it to test MST `0999000032` in "Gán MST",
       check the list shows it, try to delete the agency (blocked message), remove it from the
       MST, delete the agency. Counts of `customs_agencies`, bindings and periods before =
       after.
  - Verify: `pnpm exec vitest run tests/hqAgencyCatalog.surface.test.js tests/hqAgencyCatalogTab.test.jsx tests/mstPeriodsTools.test.jsx tests/hqAgenciesStore.test.js tests/hqIntegration.test.js --maxWorkers=2`
    plus the rules tests touched; `pnpm lint`; `pnpm run typecheck:frontend`;
    `pnpm run typecheck:server-v4`.

## Group E: acceptance

- [x] **E1 Browser acceptance** (R7.6, R8, R9, R12, R13). Difficulty MEDIUM.
  - Files: create `.cutover/accept-mst-periods-ui.mjs` (Playwright, 1 worker, port 4180;
    `openSession` from `.cutover/accept-save-paths-lib.mjs`).
  - Steps: `pnpm run build:safe`, restart API and preview (rule 9). The script:
    1. creates `0999000013` (period from 2026-01-01) through the API;
    2. admin, 1440x900: first row top minus content top is at most 220; "Chờ gán" filters and
       the URL changes; search finds `0999000013`; row click opens the panel; Esc closes it;
    3. handover of `0999000013` from 2026-07-01 through the dialog: toast text, two periods in
       the panel, range "01/01/2026 → 30/06/2026";
    4. handover again from 2026-07-01: the H4 message, no request sent;
    5. guest context: list and panel visible, no write control, no response 401 or 403; the
       same on `mstTab=hq` (the catalog of group F);
    6. no horizontal scroll of the page at 390; no English label among "Import", "Lead", "XLSX
       (lọc)";
    7. screenshots light, dark, high contrast at 1440 and light at 390 into
       `.tmp/mst-periods/after/`; open and look at each;
    8. deletes `0999000013` (periods and events) and prints counts before and after.
  - Done when: only PASS lines; `node .cutover/measure-shell.mjs --tabs mst-hq` reports 0 FAIL;
    the UI skill review (section 11) run on the files of group D, findings fixed.

- [x] **E2 Final gates and bookkeeping.** Difficulty LOW.
  - Steps: `pnpm test:safe:all`; `pnpm lint`; `pnpm run typecheck:frontend`;
    `pnpm run typecheck:server-v4`; `pnpm run build:safe`;
    `node .cutover/accept-mst-periods-api.mjs` phases `a`, `b`, `c`, `cleanup`. Tick task 3.3 in
    `.kiro/specs/ui-refresh-2026/tasks.md` with a pointer to this spec. Update `progress.md`,
    `task.md`, `docs/open-backlog.md` (close `cng-wqrd`: the hook it describes is deleted);
    `pnpm bd:check`. Stop the servers you started.
  - Report to Lan in Vietnamese: what changed for users, how to try it (URL, steps), the 24
    unknown MSTs still to add with "Quét MST từ tờ khai" (Lan decides when), what is left.

## Order

```
A1 -> A2 -> A3 -> A4 -> A5 -> A6 -> A7
A1 -> B1 -> B2 -> B3 -> B4        (B1 needs A1; B2 needs A2; B4 needs A7)
A6 -> C1 -> C2                    (C2 needs B4)
A5, A6 -> D1 -> D2 -> D3 -> D4 -> D5 (needs C1) -> D6 (needs B2) -> D7
D8 any time after A7 (independent of the rest)
D8 -> F1 -> F2 -> F3              (group F added 2026-11-30)
F2 -> F4 -> F5 -> F6              (F4 needs D4; F5 needs D6)
D7, C2, F6 -> E1 -> E2
```

Run it in this single order: A1, A2, A3, A4, A5, A6, A7, B1, B2, B3, B4, C1, C2, D1, D2, D3, D4,
D5, D6, D7, D8, F1, F2, F3, F4, F5, F6, E1, E2.
