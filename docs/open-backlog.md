# Open Backlog

Last reconciled: 2026-11-20

This file is the canonical source of truth for unfinished work in this repo.

Reconciliation note:
- Reconciled after completing `cng-7z0.29`, `cng-7z0.1`, `cng-7z0.2`, `cng-7z0.3`, `cng-7z0.4`, and `cng-7z0.5`.
- Reconciled again on 2026-03-29 after closing stale beads `cng-7z0.1`, `cng-7z0.2`, `cng-7z0.3`, `cng-7z0.4`, `cng-7z0.5`, `cng-7z0.29`, `cng-2k4.19`, and `cng-2k4.20`, and removing stale open-list entries already reflected in code and `task.md`.
- Reconciled again on 2026-03-29 after completing `cng-7z0.6` and promoting `cng-7z0.7` as the next ready UX slice.
- Reconciled again on 2026-03-29 after shipping the ECUS preflight/retry/resume UX lane: `cng-7z0.9` and `cng-7z0.10` are complete, while `cng-7z0.7` remains open only for true backend-detached queue orchestration.
- Reconciled again on 2026-03-29 after completing `cng-7z0.11`; recent sync history is now persisted in the ECUS sync queue state and surfaced in-panel, while notification/dashboard consumers remain deferred to later slices.
- Reconciled again on 2026-03-29 after closing `cng-7z0.12`, `cng-7z0.13`, stale wizard bead `cng-7z0.15`, and preset-sharing slice `cng-7z0.14`; DataImporter now has worker-backed parsing, stage-level lazy loading, a shipped multi-step workflow guide, and shared filter/column presets, so the next UX-ready item in this lane is actionable failure recovery hints.
- Reconciled again on 2026-03-29 after completing `cng-7z0.16`; DataImporter sync failures now surface actionable recovery hints in the real sync panel, and the remaining open UX work returns to backend-detached ECUS queue orchestration plus MST/navigation slices.
- Reconciled again on 2026-03-30 after completing `cng-7z0.21`; MST assignment exports now ship CSV/XLSX outputs with latest assignee metadata derived from history, so the remaining UX backlog in this lane moves on to navigation/help work.
- Reconciled again on 2026-03-30 after closing stale bead `cng-2k4.18`; the repo already lazy-loads `xlsx` via `src/lib/loadXlsx.js`, so the technical backlog now focuses on the remaining server-v4, module-size, and hygiene items.
- Reconciled again on 2026-03-30 after completing `cng-7z0.24`; Notification Center now keeps unread state until the operator explicitly bulk-marks all items as read, so the navigation backlog narrows to backend-synced pins, global search, and contextual help.
- Reconciled again on 2026-03-30 after completing `cng-7z0.22`; Command Center pin state now persists through the backend compat storage path and shared client cache, so the remaining navigation backlog narrows to permission-aware search plus contextual help.
- Reconciled again on 2026-03-30 after completing `cng-7z0.23`; Command Center search now suggests report workflow shortcuts and account-aware user entries without widening app-shell blast radius, so the remaining navigation backlog is contextual quick-help only.
- Reconciled again on 2026-03-30 after completing `cng-7z0.25` and `cng-2k4.22`; Support Center now surfaces per-tab FAQ/docs guidance with copyable repo references, while repository text normalization now relies on `.gitattributes` plus a clean `pnpm lint`, so the remaining ready work returns to backend cutover and ECUS queue orchestration.
- Reconciled again on 2026-03-30 after advancing `cng-7z0.7` with phase-aware resume semantics and closing stale shipped beads `cng-7z0.26`, `cng-7z0.27`, `cng-7z0.28`, and `cng-7z0.34` that were already reflected as completed in `docs/ux-improvement-backlog.md`.
- Reconciled again on 2026-03-31 after closing `cng-2k4.7`; numbered SQLite migrations are now tracked as completed in `task.md`, and this item is removed from the open technical backlog list.
- Reconciled again on 2026-03-31 after closing `cng-7z0.7`; ECUS sync now supports backend-detached async commit jobs with resume polling, so this item is removed from open UX backlog.
- Reconciled again on 2026-03-31 after closing `cng-2k4.5`; AI assistant backend routes/constants/chat-history are extracted into `server-v4/src/modules/ai/*`, and `cng-2k4.6` is now the active backend-cutover slice.
- Reconciled again on 2026-03-31 after completing `cng-2k4.6`; alert/notification legacy routes and declaration-alert domain logic are now extracted into `server-v4/src/modules/alerts/*`, so backend cutover focus returns to `cng-2k4.2` and `cng-2k4.3`.
- Reconciled again on 2026-03-31 after completing `cng-7z0.31`; frontend performance telemetry and slow-screen dashboard are shipped, and epic `cng-7z0` is closed.
- Reconciled again on 2026-03-31 after completing `cng-2k4.23`; source checklist drift is cleared, and next technical slice `cng-2k4.24` is opened.
- Reconciled again on 2026-03-31 after completing `cng-2k4.24`; skip-to-content keyboard navigation is shipped with regression tests, and epic `cng-2k4` is now closed with no remaining open child beads.
- Reconciled again on 2026-03-31 after importing PLAN.md big-bang execution lanes: opened epic `cng-mbu` with week-mapped child beads and dependency graph, plus single status board `docs/big-bang-execution-status.md`.
- Reconciled again on 2026-03-31 after W1 sign-off (`cng-mbu.1`): ownership matrix da lock trong contract plan, bead `cng-mbu.1` closed, va `cng-mbu.2` duoc mo in-progress.
- Reconciled again on 2026-03-31 after completing `cng-mbu.2`; backend modularization lanes (data-health, duplicate-policy, filter-presets, feedback-training, rules-history, reports-export, notifications parity) da hoan tat va next ready item chuyen sang `cng-mbu.3`.
- Reconciled again on 2026-03-31 after completing `cng-mbu.3`; frontend canonical client migration da dat `api:contract:gate` (legacy usage = 0), `cng-mbu.3` closed, va `cng-mbu.4` duoc chuyen in-progress.
- Reconciled again on 2026-04-01 after completing `cng-mbu.4`; W5-6 parity/rehearsal da dat gate xanh, evidence rehearsal da duoc luu, va next ready item chuyen sang `cng-mbu.5`.
- Reconciled again on 2026-04-01 after completing `cng-mbu.5`; hardening smoke + UAT da dat gate xanh (smoke core, parity, a11y/perf/security/auth, Playwright UAT 19/19), va next ready item chuyen sang `cng-mbu.6`.
- Reconciled again on 2026-04-01 after closing `cng-mbu.6`; release gates da duoc khoa, va bo tai lieu `cng-mbu.7` (runbook, owner matrix, comms plan, hypercare checkpoint log, completion template) da duoc tao de bao phu phase cutover/hypercare.
- Reconciled again on 2026-04-01 after closing `cng-mbu.7`; engineering cutover package and local verification gates are complete, and all child beads under epic `cng-mbu` are now closed.
- Reconciled again on 2026-04-01 after validating full Big-bang engineering gates (`api:contract:gate`, `verify:v4:parity`, `verify:v4:cutover-preflight --dry-run`) and closing epic `cng-mbu`; repository had no open beads before hard-gate execution epic `cng-m2r` was opened.
- Reconciled again on 2026-04-01 after opening hard-gate execution epic `cng-m2r` with phase chain `cng-m2r.1..cng-m2r.6`, plus canonical board `docs/operations/v4-cutover-execution-board.md` and automation gate `pnpm run cutover:check`.
- Reconciled again on 2026-04-01 after closing `cng-m2r.6` and epic `cng-m2r`; UAT smoke + cutover preflight with `--with-uat-smoke` are green, repository cutover board is fully closed, and there are no open beads.
- Reconciled again on 2026-04-02 after opening sync refactor epic `cng-yn6` with child slices `cng-yn6.1..cng-yn6.6`; `cng-yn6.1` is in progress and `task.md` now carries the canonical session notebook for this lane.
- Reconciled again on 2026-04-02 after completing `cng-yn6.1`, `cng-yn6.2`, and `cng-yn6.3`; canonical `/api/v4/shared-sync/*` routes plus storage-client migration are shipped, and next ready work moves to failure isolation + persistence hot path.
- Reconciled again on 2026-04-02 after closing late cleanup bead `cng-yn6.7`; SQLite declarations now persist through canonical live rows with targeted regression tests, so sync lane `cng-yn6` is fully closed again and there are no open beads.
- Reconciled again on 2026-04-02 after opening frontend modernization epic `cng-1wj`; phase chain `cng-1wj.1..cng-1wj.11` now tracks the full shell/state modernization plan.
- Reconciled again on 2026-04-02 after completing phase-0 freeze/design (`cng-1wj.1`, `cng-1wj.2`); source brief `docs/opus-review-v2-modernization-brief-2026-04-02.md` is now the shell/state phase-0 reference, and `cng-1wj.3` is the active shell navigation slice.
- Reconciled again on 2026-04-02 after shipping shell/dashboard/command-center/workflow-guide/async primitives plus wave A state extraction; `cng-1wj.3..cng-1wj.9` are closed, and next ready slice is `cng-1wj.10`.
- Reconciled again on 2026-04-02 after completing `cng-1wj.10`; wave B now extracts report schedules, import column config, and KPI adjustments into dedicated modules, and `cng-1wj.11` is the next ready hardening slice.
- Reconciled again on 2026-04-02 after completing `cng-1wj.11` and closing epic `cng-1wj`; shell/state modernization hardening is green, and the only remaining note in this lane is an explicit deferred follow-up to split `src/lib/kpiAdjustments.js` further when a future KPI-adjustments slice already touches that domain.
- Reconciled again on 2026-04-02 after creating `cng-1se`; the deferred KPI-adjustments follow-up is now tracked as an active standalone bead for internal module decomposition behind the existing facade.
- Reconciled again on 2026-04-03 after landing commit `a54be12` and closing `cng-1se`; KPI adjustments internals are now decomposed behind the same facade/API, and next focused slice `cng-vtn` is opened to continue shrinking `src/lib/store.js` via MST assignment/history extraction.
- Reconciled again on 2026-04-03 after closing `cng-vtn`; MST assignment/history is now extracted behind `src/lib/store.js`, and next ready slice `cng-y29` continues the same decomposition lane for HQ agency/history helpers.
- Reconciled again on 2026-04-03 after closing `cng-y29`; HQ agency/history is now extracted behind `src/lib/store.js`, and next ready slice `cng-gti` continues the decomposition lane for deleted declaration log helpers.
- Reconciled again on 2026-04-03 after closing `cng-gti`; deleted declaration log helpers are now extracted behind `src/lib/store.js`, and next ready slice `cng-d51` continues the decomposition lane for declaration history helpers.
- Reconciled again on 2026-04-03 after closing `cng-d51`; declaration history helpers are now extracted behind `src/lib/store.js`, and next ready slice `cng-bl9` continues the decomposition lane for audit log helpers.
- Reconciled again on 2026-04-03 after opening epic `cng-ro9`; the store decomposition lane now uses canonical board `docs/store-decomposition-execution-board.md`, active bootstrap slice `cng-ro9.1`, and child-bead execution order so another agent can resume safely after context loss or power interruption.
- Reconciled again on 2026-04-03 after closing `cng-ro9.1`; wave-0 bootstrap is complete, `cng-bl9` is now the active wave-1 code slice, and the execution board remains the canonical resume surface for the lane.
- Reconciled again on 2026-04-03 after closing `cng-bl9`; audit log helpers are extracted into `src/lib/auditLog.js` with dedicated tests, and next ready slice is `cng-ro9.2` for rules persistence extraction.
- Reconciled again on 2026-04-03 after closing `cng-ro9.2`; rules persistence is extracted into `src/lib/rulesPersistence.js` with dedicated tests, and next active slice is `cng-ro9.3` for team roster domain extraction.
- Reconciled again on 2026-04-03 after closing `cng-ro9.3`; team roster domain is extracted into `src/lib/teamRoster.js` with dedicated tests, and next active slice is `cng-ro9.4` for declaration read/query extraction.
- Reconciled again on 2026-04-03 after closing `cng-ro9.4`; declaration read/query helpers are extracted into `src/lib/declReadStore.js` with dedicated tests, and next active slice is `cng-ro9.5` for declaration save pipeline extraction.
- Reconciled again on 2026-04-03 after closing `cng-ro9.5`; declaration save/import pipeline is extracted into `src/lib/declWriteStore.js` with dedicated tests, and next active slice is `cng-ro9.6` for declaration lifecycle mutations.
- Reconciled again on 2026-04-07 after closing `cng-ro9.6`; declaration lifecycle mutations are extracted into `src/lib/declMutationStore.js` with dedicated tests, and next active slice is `cng-ro9.7` for shared core helper extraction.
- Reconciled again on 2026-04-07 after closing `cng-ro9.7`; shared core helpers now live in `src/lib/storeCoreHelpers.js` and `src/lib/declMutationHelpers.js`, `store.js` remains a facade/re-export, and next active slice is `cng-ro9.8` for caller migration.
- Reconciled again on 2026-04-07 after landing batch-1 of `cng-ro9.8`; 8 low-risk normalize/helper callers now import `src/lib/storeCoreHelpers.js` directly, while `dataImporterRowUtils` remains in the same open bead because `gitnexus_impact(buildRosterTeams)` is `HIGH`.
- Reconciled again on 2026-04-07 after closing `cng-ro9.8`; batch-2 moved additional low-risk callers to `src/lib/storeCoreHelpers.js`, `src/lib/importColumnConfig.js`, `src/lib/mstAssignments.js`, and `shared/kpiAdjustments.js`, direct `@/lib/store.js` consumers in `src` dropped to 24 files, and next active slice is `cng-ro9.9` for shim lockdown/runtime extraction.
- Reconciled again on 2026-04-08 after closing `cng-ro9.9` and epic `cng-ro9`; `src/lib/store.js` is now a thin deprecated shim that re-exports `src/lib/storeRuntime.js`, the `.8` caller migration/fix batch landed in commit `2111f22`, and the store decomposition program is complete.
- Reconciled again on 2026-04-08 after opening server retirement epic `cng-sr1`; canonical lane surfaces now exist in `docs/server-retirement-execution-board.md`, `docs/server-retirement-inventory.json`, and `task.md`, while `pnpm verify:server-retirement` enforces the frozen direct-import matrix.
- Reconciled again on 2026-04-08 after landing server-retirement waves `cng-sr1.3..cng-sr1.5`; direct-import gate is now `0 runtime / 0 test / 0 mapped target`, and the only remaining open slice is `cng-sr1.6` to replace the temporary testing quarantine that still forwards to `server/index.js`.
- Reconciled again on 2026-09-24 after opening ECUS sync write-fix lane spec `ecus-sync-declaration-write-fix` (requirements+design done) and filing beads: `cng-bp1` (P0 UI-404: backend stale, thieu dist/server-v4 nen route v4 /api/v4/declarations/imports/ecus-* khong mount — fix bang rebuild + restart, xac minh preview fetched=17 tren build moi), `cng-jan` (P2 co_count=0 vi mapper bo qua co_count_num), `cng-6um` (P2 query mac dinh thieu cot nhanh). Spec version-dedup (giu duoi so_tk lon nhat) van la trong tam rieng.
- Reconciled again on 2026-11-19 after completing spec `import-area-redesign` muc 1 (sua job ECUS ket `queued` + import Excel 404 bang `POST /api/v4/declarations/imports/file-commit`) va muc 2 (requirements/design); opened epic `cng-0jr` with children `cng-0jr.1..cng-0jr.5` and follow-ups `cng-2d6`, `cng-on4`, `cng-y5s`, `cng-6va`, `cng-i59`, `cng-3tx`, `cng-wmn`, `cng-lr2` (see section Import Area Redesign).
- Reconciled again on 2026-11-20 after completing spec `import-area-redesign` tasks 1-13; closed `cng-0jr.1..cng-0jr.5`, `cng-on4`, `cng-6va`; opened `cng-0jr.6..cng-0jr.11`.
- Reconciled again on 2026-11-21 after task 14.8 of `import-area-redesign` (Playwright 27/27 mock + 2/2 runtime xanh); closed `cng-0jr.6`, `cng-0jr.8`, `cng-0jr.9`, `cng-yj3`; opened `cng-p37`, `cng-6u2`, `cng-ebm`.

## ECUS Sync Declaration Write Fix

Spec: `.kiro/specs/ecus-sync-declaration-write-fix` (completed 2026-09-25).

- `cng-bp1` (P0, CLOSED 2026-09-24) - ECUS sync UI 404: backend port 5000 that ra dang chay `E:\GPT\kpi_source_code_v3\server\index.js` (codebase v3 cu o thu muc khac), nen route v4 khong mount. Fix: dung process v3 (PID 6988), khoi dong backend v4 tu workspace nay tren port 5000 (`scripts/start-backend.mjs`). Xac minh route v4 mount + login admin + ecus-preview fetched=17 tu SQL Server that.
- `cng-bk3` (P1, CLOSED 2026-09-25) - ECUS declaration suffix version-dedup: canonical 11-digit key now deduplicates Excel/ECUS versions and retains the largest `so_tk_full`/`so_tk_suffix`; validation supplied as targeted integration 11/11, server-v4 build pass, related declarations suite 14/14.
- `cng-jan` (P2, OPEN; out of scope) - ECUS `co_count` luon 0 vi `mapImportedDeclaration` khong doc cot `co_count_num` (them vao `FIELD_ALIASES.co_line_count`).
- `cng-6um` (P2, OPEN; out of scope) - Query ECUS mac dinh thieu cot nhanh nen `nhanh` luon rong; xem xet bo sung cot nhanh vao query.

## Import Area Redesign
Spec: `.kiro/specs/import-area-redesign` (tasks muc 1-13 xong 2026-11-20; nghiem thu thuc te: ECUS 7 ngay fetched 546, file-preview/file-commit, delete/restore/duplicates).  
Epic: `cng-0jr` (P1, IN_PROGRESS) - con lai follow-up `cng-0jr.7`, `cng-0jr.10`, `cng-0jr.11`.
Child beads da dong: `cng-0jr.1` (duong ghi W1-W13), `cng-0jr.2` (transaction declarations store), `cng-0jr.3` (ECUS preview contract), `cng-0jr.4` (parser 8MB), `cng-0jr.5` (don code chet); follow-up da dong `cng-on4` (hoa/thuong DeclarationsController), `cng-6va` (test fail co san da sua), `cng-0jr.6` (teams/HQ store dung withPgTransaction, task 14.5), `cng-0jr.8` (Playwright sync-flow + baseline, task 14.4/14.8), `cng-0jr.9` (2 console error, task 14.1), `cng-yj3` (selector mst-hq, task 14.8).
Child beads mo:
- `cng-0jr.7` (P1, task, OPEN) - Ap dung migration `012_declaration_events_audit_no_fk` o moi moi truong (staging/prod) truoc khi bat delete/restore.
- `cng-0jr.10` (P3, task, OPEN) - QA tay responsive 375/768/1024/1440.
- `cng-0jr.11` (P3, chore, OPEN) - Docs lich su con nhac component Nhap lieu cu da xoa.
Follow-up ngoai spec (discovered-from `cng-0jr`):
- `cng-2d6` (P2, bug, OPEN) - `server-v4/src/modules/kpi-rules/postgresKpiRulesAsyncReader.ts:144` `normalizeTimestamp` bien `Date` thanh `''` (chua sua).
- `cng-y5s` (P2, chore, OPEN) - Store PostgreSQL chay DDL `CREATE ... IF NOT EXISTS` khi khoi tao nen can quyen owner; DB test `kpi-cutover-db` da doi owner sang `kpi_cutover_runtime` (workaround). Bo DDL khi migration tao schema, tra owner lai.
- `cng-i59` (P2, bug, OPEN) - Field `ma_hq`, `phan_luong`, `van_don` khong duoc luu o v4 (design RV-40).
- `cng-3tx` (P2, bug, OPEN) - Ghi `audit_logs_v1` tu frontend (`src/lib/auditLog.js:44-48`) van 404 tren v4.
- `cng-wmn` (P2, task, OPEN) - Quyet dinh nghiep vu: admin khong con ghi de to khai da ra soat khi import file (reviewLocked; design RV-39).
- `cng-p37` (P2, bug, OPEN) - `ReportViewer.tsx:542-549` nut header "Xuat bao cao" chi `console.log`; can quyet dinh Excel/PDF/CSV.
- `cng-6u2` (P3, bug, OPEN) - `PageLayout` + `PageHeader` cung render h1 trung tieu de tren moi trang.
- `cng-ebm` (P3, chore, OPEN) - Code chet sau UX redesign (`MSTWorkflowPanel`, `ReportingDashboardOverview`, `ReportingWorkspaceGuidePanel`, `compactSummary`) + class `xl:grid-cols-[2fr,1fr]` sai cu phap Tailwind v4.
- `cng-lr2` (P2, task, OPEN) - Chot quyet dinh mo QĐ-02..QĐ-06 trong `design.md` (spec da trien khai theo phuong an khuyen nghi; can nguoi dung xac nhan).
Rule:
- Every unfinished item from review notes, rollout plans, decomposition plans, or UX backlogs must be in one of two states:
- mapped to an open bead in this file
- explicitly marked deferred or removed in its source document

Current open epics:
- `cng-sr1` - Server Dependency Retirement Program
- `cng-0jr` - Import Area Redesign (spec `.kiro/specs/import-area-redesign` xong muc 1-14; con follow-up `cng-0jr.7`, `cng-0jr.10`, `cng-0jr.11`)

Current highest-priority ready items:
- `cng-sr1.6` - server-entrypoint-retirement-and-delete (active wave to remove the temporary `@kpi/backend-shared/testing` quarantine and delete `server/`)
- `cng-0jr.7` - ap dung migration 012 (declaration_events bo FK) o moi moi truong

## Frontend Modernization Shell/State

Epic: `cng-1wj` (closed)  
Source set: `Opus_review_v2.md`, Stitch design deliverables, `task.md`

- `cng-1wj.1` - opus-review-fact-check-freeze (closed; source brief locked in `docs/opus-review-v2-modernization-brief-2026-04-02.md`)
- `cng-1wj.2` - shell-design-stitch-foundation (closed; Stitch project `projects/2389602522155416936`, design system `assets/ec04f12fca7146309a2f634e5bbe79e9`)
- `cng-1wj.3` - shell-navigation-contract (closed)
- `cng-1wj.4` - shell-unified-header-layout (closed)
- `cng-1wj.5` - dashboard-landing (closed)
- `cng-1wj.6` - command-center-refactor (closed)
- `cng-1wj.7` - workflow-guide-stateful-panel (closed)
- `cng-1wj.8` - shell-loading-empty-error-primitives (closed)
- `cng-1wj.9` - state-extraction-wave-a (closed; shell navigation, command center, dashboard summary moved to dedicated hooks/selectors)
- `cng-1wj.10` - state-extraction-wave-b (closed; report schedules, import column config, and KPI adjustments extracted behind `store.js` facades)
- `cng-1wj.11` - modernization-regression-hardening (closed; runtime shell smoke and regression matrix xanh)

## KPI Adjustments Follow-up

- No open child tasks currently tracked for this follow-up; `cng-1se` is closed in commit `a54be12`.

## Store Decomposition Program

Epic: `cng-ro9` (closed)  
Canonical board: `docs/store-decomposition-execution-board.md`

- Historical completed slices before epic bootstrap:
  - `cng-vtn` - store-mst-assignment-extraction (closed; MST assignment + MST history helpers are now extracted behind the existing facade with dedicated regression coverage)
  - `cng-y29` - store-hq-agency-extraction (closed; HQ agency rows + HQ history helpers are now extracted behind the existing facade with dedicated regression coverage)
  - `cng-gti` - store-deleted-decl-log-extraction (closed; deleted declaration log helpers are now extracted behind the existing facade with focused regression coverage for storage/filter/limit behavior)
  - `cng-d51` - store-decl-history-extraction (closed; declaration history helpers are now extracted behind the existing facade with focused regression coverage for sanitize/persist/read behavior)
- Active/resume-safe child chain:
  - `cng-ro9.1` - store-decomposition-bootstrap (closed; wave-0 anti-drop bootstrap for board, bead graph, notebook, and backlog reconcile)
  - `cng-bl9` - store-audit-log-extraction (closed; wave-1 audit facade extraction behind the existing store shim)
  - `cng-ro9.2` - store-rules-persistence-extraction (closed; wave-1 rules persistence facade extraction behind `src/lib/store.js` with dedicated module coverage)
  - `cng-ro9.3` - store-team-roster-extraction (closed; wave-2 team roster domain extraction behind `src/lib/store.js` with dedicated module coverage)
  - `cng-ro9.4` - store-decl-read-extraction (closed; wave-3 declaration read/query split behind `src/lib/store.js` with dedicated module coverage in `src/lib/declReadStore.js`)
  - `cng-ro9.5` - store-decl-save-pipeline-extraction (closed; wave-3 declaration save/import pipeline split behind `src/lib/store.js` with dedicated module coverage in `src/lib/declWriteStore.js`)
  - `cng-ro9.6` - store-decl-mutations-extraction (closed; wave-3 declaration lifecycle mutations split into `src/lib/declMutationStore.js` with dedicated module coverage)
  - `cng-ro9.7` - store-core-helpers-extraction (closed; wave-4 shared core helper extraction into dedicated helper modules while keeping `store.js` as facade)
  - `cng-ro9.8` - store-caller-migration (closed; wave-5 low-risk caller migration landed in 2 batches and reduced residual source imports enough to proceed to shim phase)
  - `cng-ro9.9` - store-shim-lockdown (closed; wave-6 moved the heavy runtime facade into `src/lib/storeRuntime.js` and left `src/lib/store.js` as a thin deprecated compatibility shim)

## Server Dependency Retirement Program

Epic: `cng-sr1`
Canonical board: `docs/server-retirement-execution-board.md`
Frozen inventory: `docs/server-retirement-inventory.json`

- `cng-sr1.1` - bootstrap-and-inventory-freeze (closed; board/notebook/backlog surfaces, frozen direct-import inventory, `packages/backend-shared` skeleton, and `pnpm verify:server-retirement` are in place)
- `cng-sr1.2` - sqlite-snapshot-and-persistence-extraction (closed; `server-v4` and wave-2 tests now import SQLite/snapshot/projection helpers from `@kpi/backend-shared/persistence`, and direct-import gate dropped to 8 runtime / 31 test refs)
- `cng-sr1.3` - reporting-export-observability-extraction (closed; reporting/export/observability helpers and the legacy report bridge now flow through `@kpi/backend-shared/reporting`)
- `cng-sr1.4` - ecus-and-auth-bootstrap-extraction (closed; ECUS bridge plus auth/bootstrap/runtime helpers now flow through `@kpi/backend-shared/{ecus,auth,runtime}`)
- `cng-sr1.5` - legacy-test-and-orphan-helper-migration (closed; all direct runtime/test imports from `server/**` are removed and the verifier baseline is fully zeroed)
- `cng-sr1.6` - server-entrypoint-retirement-and-delete (in progress; replace the temporary `@kpi/backend-shared/testing` quarantine that still forwards to `server/index.js`, then delete `server/`)

## System Redesign 2026 — Backend Coverage

Spec: `.kiro/specs/system-redesign-2026`

- `cng-4gc` - Reconstruct full AI assistant backend in Server_V4 (open; task 7.4 audit shipped a thin `/api/v4/ai/*` module returning 503 `AI_NOT_CONFIGURED` in `server-v4/src/modules/ai/aiRoutes.ts` because the legacy AI backend was deleted with `server/`. Rebuild provider dispatch, config persistence, KPI snapshot, insights generation, and cache, then wire `registerAiRoutes` deps into the AI domain module.)

## Hard-gate Cutover Program

Epic: `cng-m2r` (closed)  
Source set: `docs/operations/v4-cutover-execution-board.md`, `task.md`

- `cng-m2r.1` - Phase 0 Re-baseline contract/parity gates (closed)
- `cng-m2r.2` - Phase 1 Remove frontend legacy auth fallbacks (closed)
- `cng-m2r.3` - Phase 2 Remove server-v4 legacy compat routes (closed)
- `cng-m2r.4` - Phase 3 Migrate scripts off `server/index.js` (closed)
- `cng-m2r.5` - Phase 4 Decommission legacy runtime entrypoint (closed)
- `cng-m2r.6` - Phase 5 Big-bang cutover window + hypercare (closed; UAT smoke blockers resolved)

## Big-bang Program (PLAN.md) [closed]

Epic: `cng-mbu` (closed)  
Source set: `E:/OneDrive - MSFT/Desktop/PLAN.md`, `docs/big-bang-execution-status.md`, `task.md`

- `cng-mbu.1` - W1 Contract and Architecture Freeze (closed)
- `cng-mbu.2` - W2-3 Backend Full Modularization (closed)
- `cng-mbu.3` - W3-5 Frontend Redesign Canonical Client (closed)
- `cng-mbu.4` - W5-6 Integration and Behavior Parity (closed; depends on `cng-mbu.2`, `cng-mbu.3`)
- `cng-mbu.5` - W6-7 Hardening and UAT (closed; depends on `cng-mbu.4`)
- `cng-mbu.6` - Release Gates and Acceptance Closure (closed; depends on `cng-mbu.4`, `cng-mbu.5`)
- `cng-mbu.7` - W8 Big-bang Cutover and Hypercare (closed; depends on `cng-mbu.6`)
- `cng-mbu.8` - Context Continuity and Session Bootstrap (closed)

## Technical Stabilization

Epic: `cng-2k4` (closed)
Source set: `Gemini_review_V1.md`, `docs/gemini-review-v1-factcheck-2026-03-25.md`, `docs/server-v4-rollout-plan-2026-03-25.md`, `frontend-wave1-decomposition.md`, `task.md`

- No open child tasks currently tracked in BD for epic `cng-2k4` (epic closed).

## Sync Latency And Disconnect Refactor

Epic: `cng-yn6`
Source set: user latency/disconnect investigation, `task.md`

- `cng-yn6.1` - SYNC-1 notebook and baseline (closed)
- `cng-yn6.2` - SYNC-2 canonical shared-sync server-v4 routes (closed)
- `cng-yn6.3` - SYNC-3 migrate storage client to canonical shared-sync API (closed)
- `cng-yn6.4` - SYNC-4 isolate sync failures and LAN retry policy (closed)
- `cng-yn6.5` - SYNC-5 optimize persistence hot path (closed)
- `cng-yn6.6` - SYNC-6 verify contract, regression, and perf (closed)
- `cng-yn6.7` - SYNC-6 cleanup SQLite declaration row-level persistence + notebook/backlog reconcile (closed)

## UX Improvement Backlog

Epic: `cng-7z0`
Source set: `docs/ux-improvement-backlog.md`

### KPI Adjustments

### ECUS Declaration Sync

### MST Assignment And Staffing

### Navigation And Notifications

### Reporting And Automation

### Reliability, QA, And Accessibility

- No open child tasks currently tracked in BD for epic `cng-7z0` (epic closed).

## Reconciliation Workflow

- Before ending a session, compare `bd ready --json`, `task.md`, and this file.
- If a new unfinished item appears during implementation or review, create its bead in the same session and add it here immediately.
- When closing a bead, update the source doc and `task.md` in the same session.
- If an item is intentionally deferred or removed, note that explicitly in the source doc instead of leaving an orphan unchecked line.
