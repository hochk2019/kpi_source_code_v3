# Design Document: ECUS Sync Redesign

## Overview

This design restructures the "Đồng bộ ECUS" tab into a clear top-to-bottom workflow with collapsible configuration, compact controls, async job execution with progress feedback, and actionable error messages. The redesign reuses existing infrastructure (`backgroundOperationsStore`, `useBackgroundOperations`, `DeclarationsImportJobService`) while introducing new frontend components for progress display, error classification, and polling lifecycle management.

### Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| Reuse `backgroundOperationsStore` for job tracking | Already provides `useSyncExternalStore` integration, operation lifecycle (start/update/complete/remove), and BackgroundStatusIndicator compatibility |
| Polling-based (not WebSocket) status updates | Existing backend has no WS infrastructure; 2s polling is simple, debuggable, and adequate for operations lasting 10–120s |
| Error classification in a pure function | Enables property-based testing of all error → message mappings without UI rendering |
| Timeout persisted server-side (not localStorage) | Allows shared config across devices/operators and consistency with existing `ecus-config` endpoint |
| Collapsible panel via Radix Collapsible | Matches existing design system; provides accessible keyboard/screen-reader support out of the box |

## Architecture

### Component Diagram

```mermaid
graph TD
    subgraph "ECUS Sync Tab (EcusSyncTab.tsx)"
        CP[ConfigPanel<br/>Collapsible]
        CB[ControlsBar<br/>Period + MST + Timeout]
        PE[PreviewEngine<br/>Async preview orchestration]
        CE[CommitEngine<br/>Confirm + async commit]
    end

    subgraph "Shared Hooks"
        UBG[useBackgroundOperations]
        UEP[useEcusPolling]
        UFC[useFormFeedback]
        UDC[useDestructiveConfirm]
    end

    subgraph "UI Components"
        PI[ProgressIndicator<br/>Spinner + elapsed + step]
        EP[ErrorPresenter<br/>Classified error display]
        TB[TimeoutControl<br/>Numeric input [10–600]]
    end

    subgraph "Backend (server-v4)"
        API_CONF[GET/PUT /ecus-config]
        API_PREV[POST /ecus-preview]
        API_COMM[POST /ecus-commit]
        API_JOB[GET /ecus-jobs/:jobId]
        DIJBS[DeclarationsImportJobService]
        SQLB[sqlBridge → SQL Server]
    end

    CP --> API_CONF
    CB --> TB
    PE --> API_PREV
    PE --> UEP
    PE --> PI
    PE --> EP
    CE --> UDC
    CE --> API_COMM
    CE --> UEP
    CE --> PI
    CE --> EP
    UEP --> API_JOB
    UEP --> UBG
    API_PREV --> DIJBS
    API_COMM --> DIJBS
    DIJBS --> SQLB
```

### Data Flow — Async Preview

```mermaid
sequenceDiagram
    participant Op as Operator
    participant UI as PreviewEngine
    participant Poll as useEcusPolling
    participant BG as backgroundOperationsStore
    participant API as POST /ecus-preview
    participant Job as GET /ecus-jobs/:jobId

    Op->>UI: Click "Xem trước"
    UI->>API: POST {range, includeTaxCodes, timeout}
    API-->>UI: {ok: true, job: {id, status: "queued"}}
    UI->>BG: start({id, kind:"sync", label:"Đồng bộ ECUS"})
    UI->>Poll: startPolling(jobId, 2000)
    loop Every 2s
        Poll->>Job: GET /ecus-jobs/:jobId
        Job-->>Poll: {status, step, progress}
        Poll->>BG: update(id, {progress, label: step})
        Poll->>UI: onStatusUpdate(jobRecord)
    end
    Note over Poll: status === "completed" | "failed"
    Poll->>Poll: clearInterval
    Poll->>BG: complete(id, status)
    Poll->>UI: onComplete(jobRecord)
    UI->>Op: Show results table or error
```

### Data Flow — Commit

```mermaid
sequenceDiagram
    participant Op as Operator
    participant UI as CommitEngine
    participant Dlg as useDestructiveConfirm
    participant API as POST /ecus-commit
    participant Poll as useEcusPolling

    Op->>UI: Click "Đồng bộ ngay"
    UI->>Dlg: confirm({title, count, warnings})
    Dlg-->>Op: Show confirmation dialog
    Op->>Dlg: Confirm
    Dlg-->>UI: confirmed
    UI->>API: POST {rawRows, async: true, requestTimeout}
    API-->>UI: {ok: true, job: {id, status: "queued"}}
    UI->>Poll: startPolling(jobId, 2000)
    Note over Poll: Same polling lifecycle as preview
    Poll-->>UI: onComplete({status: "completed", result})
    UI->>Op: Toast "Đã đồng bộ {count} tờ khai thành công"
```

## Components and Interfaces

### New Components

#### `EcusSyncTab` (Container)

Orchestrates layout flow: ConfigPanel → ControlsBar → PreviewResults → CommitArea.

```typescript
// src/components/ecus-sync/EcusSyncTab.tsx
interface EcusSyncTabProps {
  /** Initial config loaded from parent DataImporter */
  initialConfig: EcusSyncConfigDocument;
}
```

#### `ConfigPanel`

Collapsible panel displaying SQL Server connection settings.

```typescript
// src/components/ecus-sync/ConfigPanel.tsx
interface ConfigPanelProps {
  config: EcusSyncConnectionConfig;
  connectionStatus: ConnectionStatus;
  onConfigChange: (patch: Partial<EcusSyncConnectionConfig>) => void;
}

type ConnectionStatus = {
  state: 'connected' | 'healthy' | 'error' | 'disconnected' | 'unknown';
  serverName?: string;
  databaseName?: string;
  errorField?: string; // field name to highlight on error
};
```

#### `ControlsBar`

Single-line control strip with period, MST filter badge, and timeout.

```typescript
// src/components/ecus-sync/ControlsBar.tsx
interface ControlsBarProps {
  period: { from: string; to: string };
  onPeriodChange: (period: { from: string; to: string }) => void;
  includeTaxCodes: string[];
  timeout: number; // seconds, clamped [10, 600]
  onTimeoutChange: (seconds: number) => void;
  disabled?: boolean;
}
```

#### `TimeoutControl`

Numeric input with clamping logic.

```typescript
// src/components/ecus-sync/TimeoutControl.tsx
interface TimeoutControlProps {
  value: number;
  onChange: (value: number) => void;
  min?: number; // default 10
  max?: number; // default 600
  disabled?: boolean;
}

/** Pure clamping function — exported for testing */
export function clampTimeout(
  input: number,
  min: number = 10,
  max: number = 600,
): number;
```

#### `ProgressIndicator`

Displays spinner, elapsed time, step label, and cancel button during async operations.

```typescript
// src/components/ecus-sync/ProgressIndicator.tsx
interface ProgressIndicatorProps {
  /** Start epoch (ms) for elapsed calculation */
  startedAt: number;
  /** Current step label, e.g. "Đang truy vấn dữ liệu…" */
  stepLabel?: string;
  /** Optional progress fraction [0, 1] */
  progress?: number;
  /** Whether the cancel button is shown */
  cancellable?: boolean;
  onCancel?: () => void;
}
```

#### `ErrorPresenter`

Renders classified error messages with severity icons and retry action.

```typescript
// src/components/ecus-sync/ErrorPresenter.tsx
interface ErrorPresenterProps {
  error: ClassifiedError;
  onRetry?: () => void;
}

type ErrorSeverity = 'warning' | 'error' | 'info';

interface ClassifiedError {
  category: ErrorCategory;
  severity: ErrorSeverity;
  message: string;
  rawCode?: string;
  rawMessage?: string;
}
```

### New Hooks

#### `useEcusPolling`

Manages the polling lifecycle for a single async job.

```typescript
// src/hooks/useEcusPolling.ts
interface UseEcusPollingOptions {
  /** Polling interval in ms (default 2000) */
  interval?: number;
  /** Max consecutive network failures before giving up (default 3) */
  maxRetries?: number;
  /** Callback on each successful poll */
  onStatusUpdate?: (job: DeclarationsImportJobRecord) => void;
  /** Callback when job reaches terminal state */
  onComplete?: (job: DeclarationsImportJobRecord) => void;
  /** Callback when retries exhausted */
  onRetriesExhausted?: () => void;
}

interface UseEcusPollingReturn {
  /** Start polling for a job */
  startPolling: (jobId: string) => void;
  /** Stop polling (e.g. on cancel) */
  stopPolling: () => void;
  /** Whether currently polling */
  isPolling: boolean;
  /** Current consecutive failure count */
  retryCount: number;
  /** Whether retries are exhausted */
  retriesExhausted: boolean;
}

export function useEcusPolling(options?: UseEcusPollingOptions): UseEcusPollingReturn;
```

#### `useEcusSyncTab`

Top-level state orchestrator for the tab (config, preview data, commit state, errors).

```typescript
// src/hooks/useEcusSyncTab.ts
interface UseEcusSyncTabReturn {
  // Config
  config: EcusSyncConfigDocument;
  connectionStatus: ConnectionStatus;
  updateConfig: (patch: Partial<EcusSyncConfigDocument>) => Promise<void>;

  // Controls
  timeout: number;
  setTimeout: (seconds: number) => void;
  period: { from: string; to: string };
  setPeriod: (period: { from: string; to: string }) => void;

  // Preview
  previewState: 'idle' | 'loading' | 'ready' | 'error';
  previewData: PreviewRow[] | null;
  previewError: ClassifiedError | null;
  startPreview: () => void;
  cancelPreview: () => void;

  // Commit
  commitState: 'idle' | 'confirming' | 'loading' | 'success' | 'error';
  commitError: ClassifiedError | null;
  startCommit: () => void;
  confirmCommit: () => void;
  cancelCommit: () => void;

  // Progress
  activeJobId: string | null;
  elapsedMs: number;
  stepLabel: string;
  progress: number | undefined;
}
```

### Pure Utility Functions

#### `classifyEcusError` — Error Classification

```typescript
// src/lib/ecusErrorClassifier.ts

type ErrorCategory =
  | 'connection_timeout'
  | 'query_timeout'
  | 'auth_failure'
  | 'network_unreachable'
  | 'unknown';

interface RawError {
  code?: string;
  message?: string;
  name?: string;
  number?: number; // SQL Server error number
  originalError?: {
    code?: string;
    message?: string;
  };
}

interface ClassifyErrorContext {
  timeout: number; // configured timeout in seconds
  server?: string; // target server for message interpolation
}

/**
 * Pure function: classifies a raw backend error into a user-facing category
 * with a Vietnamese message and severity level.
 *
 * Exported for property-based testing.
 */
export function classifyEcusError(
  error: RawError,
  context: ClassifyErrorContext,
): ClassifiedError;

/**
 * Pure function: returns the severity icon type for a given error category.
 */
export function errorSeverity(category: ErrorCategory): ErrorSeverity;
```

**Classification Rules:**

| Signal | Category |
|--------|----------|
| `code === 'ETIMEOUT'` and original message contains "connect" | `connection_timeout` |
| `code === 'ETIMEOUT'` or `code === 'EREQUEST'` with timeout-related message | `query_timeout` |
| `code === 'ELOGIN'` or SQL error number 18456 | `auth_failure` |
| `code === 'ESOCKET'` or `code === 'ENOTFOUND'` or `code === 'ENETUNREACH'` | `network_unreachable` |
| None of the above | `unknown` |

#### `formatMstBadge` — MST Badge Formatter

```typescript
// src/lib/ecusMstBadge.ts

/**
 * Pure function: formats the MST filter badge text.
 * Returns "Tất cả MST" for empty arrays, "{count} MST" otherwise.
 */
export function formatMstBadge(includeTaxCodes: string[]): string;
```

## Data Models

### Job Status (Backend → Frontend)

```typescript
// Returned by GET /ecus-jobs/:jobId
interface EcusJobStatusResponse {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  actor: string;
  reason: string;
  from: string;
  to: string;
  createdAt: string;   // ISO 8601
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  // Extended fields for progress (added in this redesign)
  step?: string;       // e.g. "connecting", "querying", "processing"
  progress?: number;   // [0, 1] if available
  result: {
    imported: number;
    skipped: number;
    errors: number;
  } | null;
  error: {
    message: string;
    code?: string;
    number?: number;
  } | null;
}
```

### Preview Result (existing, unchanged)

```typescript
interface EcusPreviewResult {
  rows: PreviewRow[];
  limited: boolean;
  fetched: number;
  range: { from: string; to: string };
}

interface PreviewRow {
  so_tk: string;
  ngay_dang_ky: string;
  loai_hinh: string;
  mst: string;
  cong_ty: string;
  muc_hang: number;
  license_count: number;
  license_codes: string;
  co_count_num: number;
}
```

### ECUS Config (extended with requestTimeout)

```typescript
// Extends existing EcusSyncConfigDocument
interface EcusSyncConfigDocument {
  // ... existing fields (connection, schedule, etc.)
  connection: {
    // ... existing fields
    requestTimeout?: number; // seconds, default 120
  };
}
```

### Sync Activity Log Entry

```typescript
interface SyncActivityLogEntry {
  timestamp: string;  // ISO 8601
  operation: 'preview' | 'commit';
  outcome: 'success' | 'error' | 'cancelled';
  rowCount: number;
  durationMs: number;
  jobId?: string;
  errorMessage?: string;
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: MST Badge Count Correctness

*For any* non-empty array of tax code strings, `formatMstBadge(codes)` SHALL return `"{codes.length} MST"`, and for any empty array it SHALL return `"Tất cả MST"`.

**Validates: Requirements 2.2, 2.3**

### Property 2: Timeout Clamping Invariant

*For any* numeric input value (including negatives, zero, decimals, and values exceeding bounds), `clampTimeout(input)` SHALL return a value in the closed interval [10, 600].

**Validates: Requirements 2.6**

### Property 3: Timeout Propagation to API Requests

*For any* valid timeout value `t` in [10, 600] set via `TimeoutControl`, the next preview or commit API request payload SHALL include `requestTimeout: t`.

**Validates: Requirements 2.5**

### Property 4: Error Classification Completeness and Correctness

*For any* raw error object, `classifyEcusError(error, context)` SHALL return exactly one `ClassifiedError` with a non-empty `message`, a valid `severity`, and a `category` from the defined set. Furthermore, for errors matching known signal patterns (ETIMEOUT+connect → connection_timeout, ETIMEOUT/EREQUEST+timeout → query_timeout, ELOGIN/18456 → auth_failure, ESOCKET/ENOTFOUND/ENETUNREACH → network_unreachable), the classification SHALL match the expected category.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**

### Property 5: Commit Activity Log Invariant

*For any* completed commit operation (success or failure), the sync activity log SHALL contain an entry with a valid ISO timestamp, the correct `rowCount`, a non-negative `durationMs`, and an `outcome` matching the job's terminal status.

**Validates: Requirements 5.6**

### Property 6: Timeout Unit Conversion (Seconds → Milliseconds)

*For any* configured `requestTimeout` value `t` (integer, seconds), the backend SQL query request timeout SHALL be set to `t * 1000` milliseconds. If no custom timeout is configured, the value SHALL be `120 * 1000 = 120000` ms.

**Validates: Requirements 6.4, 6.5**

### Property 7: Terminal Job Status Halts Polling

*For any* job status response where `status` is `"completed"` or `"failed"`, the polling mechanism SHALL stop immediately (clear interval) and not issue further GET requests for that job ID.

**Validates: Requirements 8.3**

### Property 8: Polling Retry Bound

*For any* sequence of consecutive network failures during polling, the retry count SHALL never exceed 3. After 3 consecutive failures, polling SHALL stop and the "retries exhausted" state SHALL be activated.

**Validates: Requirements 8.4, 8.5**

## Error Handling

### Error Classification Map

| Error Signal | Category | Severity | Vietnamese Message Template |
|---|---|---|---|
| `ETIMEOUT` + connect context | `connection_timeout` | warning | "Hết thời gian kết nối ({timeout}s). Thử tăng thời gian chờ hoặc kiểm tra kết nối mạng đến SQL Server." |
| `ETIMEOUT` / `EREQUEST` + query context | `query_timeout` | warning | "Truy vấn quá thời gian cho phép ({timeout}s). Thử thu hẹp khoảng thời gian hoặc tăng timeout." |
| `ELOGIN` / SQL 18456 | `auth_failure` | error | "Xác thực thất bại. Kiểm tra tài khoản và mật khẩu SQL Server trong cấu hình." |
| `ESOCKET` / `ENOTFOUND` / `ENETUNREACH` | `network_unreachable` | error | "Không thể kết nối đến máy chủ {server}. Kiểm tra địa chỉ IP và tường lửa." |
| Unmatched | `unknown` | info | Raw error code + message + "Liên hệ quản trị viên nếu lỗi tiếp tục xảy ra." |

### Retry Strategy

- **Preview**: Error shown via `ErrorPresenter` with "Thử lại" button. Clicking retries the full preview.
- **Commit**: Error shown via `ErrorPresenter`; preview data preserved in state so operator can retry commit without re-fetching preview.
- **Polling network failure**: Automatic retry (up to 3×) with "Mất kết nối — đang thử lại…" inline warning. After 3 failures: full error + manual "Tải lại trạng thái" button.

### Cancellation

- Preview cancel: POST to a cancel endpoint (or abort the fetch request) + return to idle.
- Commit cancel: Only available during the confirmation dialog. Once committed, the async job cannot be cancelled from the frontend (backend will run to completion).

## Testing Strategy

### Property-Based Tests (fast-check, 100+ iterations each)

| Property | Function Under Test | Generator Strategy |
|----------|--------------------|--------------------|
| P1: MST badge | `formatMstBadge` | `fc.array(fc.string())` with empty and non-empty |
| P2: Timeout clamping | `clampTimeout` | `fc.double({min: -1e6, max: 1e6})` plus edge values |
| P3: Timeout propagation | Integration (hook + mock API) | `fc.integer({min: 10, max: 600})` |
| P4: Error classification | `classifyEcusError` | Custom `fc.record` generating all error signal combinations |
| P5: Commit log invariant | Activity logger function | `fc.record` with varying outcomes, counts, durations |
| P6: Timeout conversion | Backend handler | `fc.integer({min: 10, max: 600})` |
| P7: Terminal status halts | `useEcusPolling` (mocked timer) | `fc.constantFrom('completed', 'failed')` |
| P8: Polling retry bound | `useEcusPolling` (mocked fetch) | `fc.integer({min: 1, max: 10})` sequences of failures |

**Library**: `fast-check` (already available in project test infrastructure via vitest)
**Config**: Each property test runs minimum 100 iterations.
**Tag format**: `// Feature: ecus-sync-redesign, Property {N}: {title}`

### Unit Tests (vitest + @testing-library/react)

- ConfigPanel: renders collapsed/expanded based on connection status
- ControlsBar: renders all three controls, MST badge popover
- ProgressIndicator: elapsed time updates, cancel button visibility
- ErrorPresenter: renders correct icon, message, retry button for each category
- TimeoutControl: min/max enforcement in UI, debounced onChange

### Integration Tests

- Full preview flow: mock API → start job → poll sequence → display results
- Full commit flow: confirmation dialog → async commit → poll → success toast
- Tab remount: verify in-progress job detected and polling resumes
- Timeout persistence: change timeout → PUT config → reload → verify value

### Smoke Tests

- Tab renders without errors with default config
- Vietnamese labels present in all user-facing text
