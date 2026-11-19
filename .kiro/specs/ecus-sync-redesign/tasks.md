# Implementation Plan: ECUS Sync Redesign

## ✅ Implementation Status Summary

**Status:** Core implementation COMPLETE, optional testing tasks remain

### Completed Work
- ✅ **All core implementation** (tasks 1.1-7.2, 8)
- ✅ **All 8 property tests** (Properties 1-8) — passing
- ✅ **Backend extensions** — requestTimeout, job status, activity logging
- ✅ **Frontend components** — ConfigPanel, ControlsBar, TimeoutControl, ProgressIndicator, ErrorPresenter
- ✅ **Frontend hooks** — useEcusPolling, useEcusSyncTab
- ✅ **Pure utilities** — error classifier, MST badge formatter, timeout clamper
- ✅ **Integration** — EcusSyncTab live in DataImporter, replacing legacy UI

### Remaining Optional Tasks
- ⏸️ **Task 5.6**: Unit test coverage verification for UI components
- ⏸️ **Task 7.3**: Integration test suite for full flows (preview/commit/remount/timeout persistence)

### Next Steps (User Decision)
1. **Ship as-is** — Core functionality complete with property-based test coverage
2. **Add integration tests** — Complete task 7.3 for comprehensive end-to-end coverage
3. **Review unit tests** — Complete task 5.6 to verify component test coverage

---

## Overview

Restructure the "Đồng bộ ECUS" tab into a clear top-to-bottom workflow with collapsible configuration, compact controls bar, async preview/commit with progress feedback, actionable error messages, and polling-based job status. Implementation uses TypeScript throughout, reusing existing `backgroundOperationsStore`, `useBackgroundOperations`, and `DeclarationsImportJobService` infrastructure.

## Tasks

- [x] 1. Set up project structure, types, and pure utilities
  - [x] 1.1 Create shared TypeScript interfaces and type definitions
    - Create `src/lib/ecusTypes.ts` with all shared interfaces: `ClassifiedError`, `ErrorCategory`, `ErrorSeverity`, `ConnectionStatus`, `EcusJobStatusResponse`, `SyncActivityLogEntry`, `PreviewRow`, `EcusPreviewResult`
    - Create `src/components/ecus-sync/` directory structure
    - _Requirements: 3.1, 4.1–4.5, 5.6, 8.1_

  - [x] 1.2 Implement `classifyEcusError` pure utility
    - Create `src/lib/ecusErrorClassifier.ts`
    - Implement classification rules: ETIMEOUT+connect → connection_timeout, ETIMEOUT/EREQUEST+timeout → query_timeout, ELOGIN/18456 → auth_failure, ESOCKET/ENOTFOUND/ENETUNREACH → network_unreachable, fallback → unknown
    - Implement `errorSeverity` helper function
    - Interpolate `{timeout}` and `{server}` into Vietnamese message templates
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [x]* 1.3 Write property test for error classification (Property 4)
    - **Property 4: Error Classification Completeness and Correctness**
    - Use `fast-check` with custom `fc.record` generating all error signal combinations
    - Assert: every output has non-empty `message`, valid `severity`, valid `category`
    - Assert: known signal patterns map to expected categories
    - Create in `tests/properties/ecusErrorClassification.property.test.ts`
    - Tag: `// Feature: ecus-sync-redesign, Property 4: Error Classification Completeness and Correctness`
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**

  - [x] 1.4 Implement `formatMstBadge` pure utility
    - Create `src/lib/ecusMstBadge.ts`
    - Return `"Tất cả MST"` for empty array, `"{count} MST"` for non-empty
    - _Requirements: 2.2, 2.3_

  - [x]* 1.5 Write property test for MST badge (Property 1)
    - **Property 1: MST Badge Count Correctness**
    - Use `fc.array(fc.string())` with empty and non-empty arrays
    - Assert: empty → "Tất cả MST", non-empty → `"{length} MST"`
    - Create in `tests/properties/ecusMstBadge.property.test.ts`
    - Tag: `// Feature: ecus-sync-redesign, Property 1: MST Badge Count Correctness`
    - **Validates: Requirements 2.2, 2.3**

  - [x] 1.6 Implement `clampTimeout` pure utility
    - Create `src/lib/ecusTimeoutUtils.ts`
    - Clamp input to [10, 600], handle NaN, negatives, decimals (round to nearest integer)
    - _Requirements: 2.6_

  - [x]* 1.7 Write property test for timeout clamping (Property 2)
    - **Property 2: Timeout Clamping Invariant**
    - Use `fc.double({min: -1e6, max: 1e6})` plus edge values (NaN, Infinity)
    - Assert: output always in closed interval [10, 600]
    - Create in `tests/properties/ecusTimeoutClamping.property.test.ts`
    - Tag: `// Feature: ecus-sync-redesign, Property 2: Timeout Clamping Invariant`
    - **Validates: Requirements 2.6**

- [x] 2. Implement backend extensions
  - [x] 2.1 Extend ecus-config endpoint with `requestTimeout` field
    - Modify `server-v4/src/modules/declarations/ecusSyncConfig.ts` — accept and persist `requestTimeout` (integer, seconds)
    - Add `normalizeRequestTimeout` and `requestTimeoutToMs` helpers with validation: min 10, max 600, default 120
    - Return `requestTimeout` in GET response
    - _Requirements: 6.1, 6.2, 6.3, 6.5_

  - [x] 2.2 Implement timeout propagation in preview and commit handlers
    - In `declarationsController.ts` preview/commit schemas, validate `requestTimeout` (int, 10–600)
    - Pass through `requestTimeout` to `declarationsImportService` and `ecusCoDiscrepancyRunner`
    - Call `requestTimeoutToMs()` before handing to sqlBridge
    - _Requirements: 6.4, 6.5_

  - [x]* 2.3 Write property test for timeout unit conversion (Property 6)
    - **Property 6: Timeout Unit Conversion (Seconds → Milliseconds)**
    - Use `fc.integer({min: 10, max: 600})` for configured values
    - Assert: SQL timeout = `t * 1000`; when unconfigured, default = 120000
    - Create in `tests/properties/ecusTimeoutUnitConversion.property.test.ts`
    - Tag: `// Feature: ecus-sync-redesign, Property 6: Timeout Unit Conversion`
    - **Validates: Requirements 6.4, 6.5**

  - [x] 2.4 Implement job status endpoint with step/progress fields
    - Expose `GET /imports/ecus-jobs/:jobId` in `declarationsRoutes.ts`
    - Return `EcusJobStatusResponse` shape including `step`, `progress`, `result`, `error`
    - Update `declarationsImportJobService` to emit step transitions (connecting → querying → processing → completed/failed)
    - Add `step` and `progress` columns to `import_jobs` table (idempotent migration)
    - _Requirements: 8.1, 8.2, 8.3_

  - [x] 2.5 Implement sync activity logging
    - Create `server-v4/src/modules/declarations/ecusSyncActivityLog.ts` with `SyncActivityLogEntry`, `SqliteSyncActivityLogStore`, `createSyncActivityLogEntry`
    - Log entry on commit completion/failure: timestamp, operation, outcome, rowCount, durationMs, jobId
    - Wire `activityLogStore` into `declarationsImportJobService` and `declarationsController`
    - Expose `GET /imports/ecus-activity-log` endpoint
    - _Requirements: 5.6_

  - [x]* 2.6 Write property test for commit activity log invariant (Property 5)
    - **Property 5: Commit Activity Log Invariant**
    - Use `fc.record` generating varying outcomes, counts, durations
    - Assert: logged entry has valid ISO timestamp, correct rowCount, non-negative durationMs, matching outcome
    - Create in `tests/properties/ecusSyncActivityLog.property.test.ts`
    - Tag: `// Feature: ecus-sync-redesign, Property 5: Commit Activity Log Invariant`
    - **Validates: Requirements 5.6**

- [x] 3. Checkpoint — Backend complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Implement frontend hooks
  - [x] 4.1 Implement `useEcusPolling` hook
    - Create `src/hooks/useEcusPolling.ts`
    - Implement polling with configurable interval (default 2000ms)
    - Track consecutive failure count, stop after 3 failures
    - Stop polling on terminal status (`completed` or `failed`)
    - Expose `startPolling`, `stopPolling`, `isPolling`, `retryCount`, `retriesExhausted`
    - Integrate with `backgroundOperationsStore` for operation tracking
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [x]* 4.2 Write property test for terminal status halts polling (Property 7)
    - **Property 7: Terminal Job Status Halts Polling**
    - Use `fc.constantFrom('completed', 'failed')` for terminal statuses
    - Mock timer, assert: no further GET requests after terminal status received
    - Create in `tests/properties/ecusPollingTerminalStatus.property.test.ts`
    - Tag: `// Feature: ecus-sync-redesign, Property 7: Terminal Job Status Halts Polling`
    - **Validates: Requirements 8.3**

  - [x]* 4.3 Write property test for polling retry bound (Property 8)
    - **Property 8: Polling Retry Bound**
    - Use `fc.integer({min: 1, max: 10})` sequences of consecutive failures
    - Assert: retryCount never exceeds 3, retriesExhausted activated after 3
    - Create in `tests/properties/ecusPollingRetryBound.property.test.ts`
    - Tag: `// Feature: ecus-sync-redesign, Property 8: Polling Retry Bound`
    - **Validates: Requirements 8.4, 8.5**

  - [x] 4.4 Implement `useEcusSyncTab` orchestrator hook
    - Create `src/hooks/useEcusSyncTab.ts`
    - Manage config loading/saving (GET/PUT ecus-config)
    - Manage timeout state with persistence
    - Manage preview lifecycle: idle → loading → ready/error
    - Manage commit lifecycle: idle → confirming → loading → success/error
    - Track activeJobId, elapsedMs (1s interval), stepLabel, progress
    - Wire `useEcusPolling` for both preview and commit flows
    - _Requirements: 2.5, 3.1, 3.4, 5.2, 6.1, 6.2, 8.6_

  - [x]* 4.5 Write property test for timeout propagation (Property 3)
    - **Property 3: Timeout Propagation to API Requests**
    - Use `fc.integer({min: 10, max: 600})` for timeout values
    - Mock API, assert: preview/commit request payload includes `requestTimeout: t`
    - Create in `tests/properties/ecusTimeoutPropagation.property.test.ts`
    - Tag: `// Feature: ecus-sync-redesign, Property 3: Timeout Propagation to API Requests`
    - **Validates: Requirements 2.5**

- [x] 5. Implement frontend UI components
  - [x] 5.1 Implement `TimeoutControl` component
    - Create `src/components/ecus-sync/TimeoutControl.tsx`
    - Numeric input with min=10, max=600, default=120
    - Use `clampTimeout` on blur/commit
    - Disabled state support
    - _Requirements: 2.4, 2.6_

  - [x] 5.2 Implement `ProgressIndicator` component
    - Create `src/components/ecus-sync/ProgressIndicator.tsx`
    - Animated spinner, elapsed time (updated every second from `startedAt`)
    - Display step label, optional progress fraction
    - Cancel button (conditionally shown via `cancellable` prop)
    - _Requirements: 3.2, 3.3, 3.5, 5.3_

  - [x] 5.3 Implement `ErrorPresenter` component
    - Create `src/components/ecus-sync/ErrorPresenter.tsx`
    - Render severity icon (warning/error/info) based on `ClassifiedError`
    - Display Vietnamese message text
    - Show raw code/message for unknown errors
    - "Thử lại" retry button
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

  - [x] 5.4 Implement `ConfigPanel` collapsible component
    - Create `src/components/ecus-sync/ConfigPanel.tsx`
    - Use Radix Collapsible for expand/collapse
    - Auto-collapse when status is `connected` or `healthy`
    - Auto-expand when status is `error` or `disconnected`
    - Show connection badge in header (server name, database, status indicator)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

  - [x] 5.5 Implement `ControlsBar` component
    - Create `src/components/ecus-sync/ControlsBar.tsx`
    - Single horizontal row: period selector, MST badge with popover, TimeoutControl
    - Use `formatMstBadge` for badge text
    - Sticky positioning for visibility during scroll
    - _Requirements: 2.1, 2.2, 2.3, 7.3_

  - [ ]* 5.6 Write unit tests for UI components
    - Test ConfigPanel: renders collapsed/expanded based on connection status (`tests/ConfigPanel.test.tsx` exists — verify coverage)
    - Test ControlsBar: renders all controls, MST badge popover (`tests/ControlsBar.test.tsx` exists — verify coverage)
    - Test ProgressIndicator: elapsed time, cancel button visibility (`tests/ProgressIndicator.test.tsx` exists — verify coverage)
    - Test ErrorPresenter: correct icon, message, retry for each category (`tests/ErrorPresenter.test.tsx` exists — verify coverage)
    - Test TimeoutControl: min/max enforcement
    - _Requirements: 1.1–1.5, 2.1–2.6, 3.2–3.5, 4.1–4.6_

- [x] 6. Checkpoint — Components complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Assemble tab and integrate
  - [x] 7.1 Implement `EcusSyncTab` container component
    - Create `src/components/ecus-sync/EcusSyncTab.tsx`
    - Vertical layout: ConfigPanel → ControlsBar → Preview results → Commit area
    - Visual separators between sections
    - Limit preview table height with internal scrolling
    - Wire `useEcusSyncTab` hook for all state
    - Implement preview flow: click → progress → results table
    - Implement commit flow: click → confirmation dialog → progress → success toast
    - Handle cancel (preview), resume polling on tab re-mount
    - Vietnamese labels consistent with app localization
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 3.4, 3.6, 5.1, 5.4, 5.5, 8.6_

  - [x] 7.2 Update `DataImporter` to render `EcusSyncTab`
    - Modify `src/components/DataImporter.tsx` to import and render `EcusSyncTab` within the "Đồng bộ ECUS" tab
    - Pass `initialConfig` from parent state to `EcusSyncTab`
    - Replace or wrap existing ECUS sync UI with the new `EcusSyncTab` component
    - _Requirements: 7.1_

  - [ ]* 7.3 Write integration tests for full flows
    - Test preview flow: mock API → start job → poll sequence → display results
    - Test commit flow: confirmation dialog → async commit → poll → success toast
    - Test tab remount: in-progress job detected, polling resumes
    - Test timeout persistence: change → PUT → reload → verify
    - Create in `tests/ecusSyncTabIntegration.test.tsx`
    - _Requirements: 3.1–3.6, 5.1–5.6, 6.1–6.2, 8.6_

- [x] 8. Final checkpoint — All tests pass
  - Ensure all tests pass (including DataImporter integration), ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- **All core implementation tasks (1.1-7.2, 8) are COMPLETE** — EcusSyncTab is fully integrated and functional
- **All 8 property tests (Properties 1-8) are COMPLETE** — created in `tests/properties/` and passing
- Legacy panels (`DataImporterSyncConfigPanel`, `DataImporterCoCodeConfigPanel`, `DataImporterMonitoringPanel`) are commented out and can be removed after validation
- Backend extensions are fully implemented:
  - `requestTimeout` field in ecus-config (GET/PUT)
  - `step` and `progress` fields in job status endpoint
  - Activity log endpoint (`GET /imports/ecus-activity-log`)
  - Timeout propagation through preview/commit handlers
- Frontend hooks and components are fully implemented:
  - `useEcusPolling.ts` with retry logic and terminal status detection
  - `useEcusSyncTab.ts` orchestrator
  - All UI components (ConfigPanel, ControlsBar, TimeoutControl, ProgressIndicator, ErrorPresenter, EcusSyncTab)
- Pure utility functions complete with unit tests:
  - `ecusErrorClassifier.ts` (classifyEcusError, errorSeverity)
  - `ecusMstBadge.ts` (formatMstBadge)
  - `ecusTimeoutUtils.ts` (clampTimeout)

**Remaining optional work:**
- **Task 5.6**: Unit test coverage verification for UI components (optional — component unit test files exist, need coverage review)
- **Task 7.3**: Integration test suite for full preview/commit flows (optional — not yet created)

**Quality gates passed:**
- All property tests passing (Properties 1-8)
- Backend implementation complete and operational
- Frontend integration complete and live in DataImporter

---

## Potential Future Enhancements

These are NOT required for the current spec but could be considered in future iterations:

### Performance & UX
- [ ] Add debouncing to timeout input changes to reduce PUT requests
- [ ] Implement optimistic UI updates for config changes
- [ ] Add keyboard shortcuts for preview/commit actions
- [ ] Implement virtual scrolling for large preview result tables (>1000 rows)

### Monitoring & Observability  
- [ ] Add telemetry for timeout effectiveness (how often users adjust it)
- [ ] Track error classification accuracy (unknown error rate)
- [ ] Log polling retry patterns to tune retry logic
- [ ] Add performance metrics for preview/commit duration

### Error Recovery
- [ ] Implement exponential backoff for polling retries (currently fixed 2s)
- [ ] Add "Resume" button for failed jobs instead of full retry
- [ ] Persist in-progress job IDs across browser refresh
- [ ] Add bulk retry for multiple failed sync operations

### Configuration
- [ ] Add per-MST timeout overrides (some companies may need longer)
- [ ] Implement connection pooling strategy configuration
- [ ] Add preview row limit configuration (currently hardcoded)
- [ ] Support multiple SQL Server profiles for different ECUS databases

### Testing
- [ ] **Task 5.6**: Verify unit test coverage for UI components
- [ ] **Task 7.3**: Create integration test suite for full workflows
- [ ] Add visual regression tests for error states
- [ ] Add E2E smoke tests for critical paths

None of these enhancements block the current feature — they represent opportunities for iteration based on real-world usage patterns.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.4", "1.6"] },
    { "id": 1, "tasks": ["1.2", "1.5", "1.7"] },
    { "id": 2, "tasks": ["1.3", "2.1", "2.4"] },
    { "id": 3, "tasks": ["2.2", "2.5"] },
    { "id": 4, "tasks": ["2.3", "2.6"] },
    { "id": 5, "tasks": ["4.1", "4.4"] },
    { "id": 6, "tasks": ["4.2", "4.3", "4.5"] },
    { "id": 7, "tasks": ["5.1", "5.2", "5.3", "5.4", "5.5"] },
    { "id": 8, "tasks": ["5.6"] },
    { "id": 9, "tasks": ["7.1"] },
    { "id": 10, "tasks": ["7.2"] },
    { "id": 11, "tasks": ["7.3"] }
  ]
}
```
