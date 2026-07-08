# Requirements Document

## Introduction

Redesign of the "Đồng bộ ECUS" tab within the existing Import Data page of the KPI Calculator application. This redesign addresses UX problems in the current synchronization workflow: lack of progress feedback during long-running SQL queries, generic error messages that don't guide operators, cramped layout mixing configuration with results, and absence of timeout configurability from the UI. The scope is limited to the internal layout and behavior of the ECUS sync tab — no changes to surrounding Import Data page structure.

## Glossary

- **ECUS_Sync_Tab**: The "Đồng bộ ECUS" tab within the Import Data page, serving as the container for all ECUS synchronization UI
- **Config_Panel**: The collapsible configuration section displaying SQL Server connection settings, MST filters, and schedule controls
- **Controls_Bar**: The compact single-line control strip containing period selector, MST filter summary, and timeout setting
- **Preview_Engine**: The frontend component responsible for initiating async preview jobs, polling for results, and displaying elapsed time
- **Commit_Engine**: The frontend component handling sync commit execution with confirmation, progress tracking, and result notification
- **Progress_Indicator**: A visual component displaying real-time elapsed time, step progression, and estimated completion during async operations
- **Error_Presenter**: The component responsible for parsing backend error responses and rendering actionable guidance messages
- **Timeout_Control**: A UI control allowing operators to configure the SQL query timeout value (in seconds) before executing preview or sync
- **Async_Job**: A server-side background operation tracked via DeclarationsImportJobService, polled from the frontend for status updates
- **Operator**: A user with syncManage permission who configures and executes ECUS synchronization

## Requirements

### Requirement 1: Collapsible Configuration Panel

**User Story:** As an Operator, I want the ECUS connection configuration to collapse after successful connection, so that screen space is freed for the sync workflow controls and results.

#### Acceptance Criteria

1. THE Config_Panel SHALL render in a collapsible container with expand/collapse toggle
2. WHEN the ECUS SQL Server connection status is "connected" or "healthy", THE Config_Panel SHALL auto-collapse and display a connection status badge in its header
3. WHEN the Config_Panel is collapsed, THE ECUS_Sync_Tab SHALL display the connection status badge (server name, database name, status indicator) in the panel header without requiring expansion
4. WHEN the Operator clicks the expand toggle on a collapsed Config_Panel, THE Config_Panel SHALL expand to reveal full connection settings
5. IF the ECUS SQL Server connection status changes to "error" or "disconnected", THEN THE Config_Panel SHALL auto-expand and highlight the failing field

### Requirement 2: Compact Controls Bar

**User Story:** As an Operator, I want period selection, MST filter summary, and timeout setting on a single compact line, so that I can quickly configure and launch a sync without scrolling.

#### Acceptance Criteria

1. THE Controls_Bar SHALL render period selector, MST filter indicator, and Timeout_Control in a single horizontal row below the Config_Panel
2. THE Controls_Bar SHALL display the active MST filter as a summary badge showing the count of included tax codes (e.g., "3 MST") with a popover for the full list
3. WHEN no MST filter is active, THE Controls_Bar SHALL display "Tất cả MST" as the filter indicator
4. THE Timeout_Control SHALL present a numeric input field with the current timeout value in seconds, defaulting to 120 seconds
5. WHEN the Operator changes the Timeout_Control value, THE ECUS_Sync_Tab SHALL apply the new timeout to all subsequent preview and commit API requests
6. THE Timeout_Control SHALL enforce a minimum value of 10 seconds and a maximum value of 600 seconds

### Requirement 3: Async Preview with Progress Indicator

**User Story:** As an Operator, I want to see a progress indicator with elapsed time during preview data fetching, so that I know the application is working and not frozen.

#### Acceptance Criteria

1. WHEN the Operator initiates a preview operation, THE Preview_Engine SHALL submit the request as an Async_Job via the ecus-preview endpoint
2. WHILE the Async_Job is in progress, THE Progress_Indicator SHALL display an animated spinner with elapsed time counting up in seconds (updated every second)
3. WHILE the Async_Job is in progress, THE Progress_Indicator SHALL display the current step label (e.g., "Đang kết nối SQL Server…", "Đang truy vấn dữ liệu…", "Đang xử lý kết quả…")
4. WHEN the Async_Job completes successfully, THE Preview_Engine SHALL replace the Progress_Indicator with the results table within 500ms of receiving the completion signal
5. THE Progress_Indicator SHALL display a "Hủy" (Cancel) button allowing the Operator to abort the in-progress preview operation
6. WHEN the Operator clicks "Hủy", THE Preview_Engine SHALL send a cancellation request and return to the idle state with a "Đã hủy" notification

### Requirement 4: Actionable Error Messages

**User Story:** As an Operator, I want error messages to explain what went wrong and suggest a fix, so that I can resolve sync failures without developer assistance.

#### Acceptance Criteria

1. IF the preview or commit operation fails due to a connection timeout, THEN THE Error_Presenter SHALL display "Hết thời gian kết nối ({timeout}s). Thử tăng thời gian chờ hoặc kiểm tra kết nối mạng đến SQL Server."
2. IF the preview or commit operation fails due to a query timeout, THEN THE Error_Presenter SHALL display "Truy vấn quá thời gian cho phép ({timeout}s). Thử thu hẹp khoảng thời gian hoặc tăng timeout."
3. IF the preview or commit operation fails due to authentication failure, THEN THE Error_Presenter SHALL display "Xác thực thất bại. Kiểm tra tài khoản và mật khẩu SQL Server trong cấu hình."
4. IF the preview or commit operation fails due to a network unreachable error, THEN THE Error_Presenter SHALL display "Không thể kết nối đến máy chủ {server}. Kiểm tra địa chỉ IP và tường lửa."
5. IF the preview or commit operation fails with an unknown error, THEN THE Error_Presenter SHALL display the raw error code and message along with "Liên hệ quản trị viên nếu lỗi tiếp tục xảy ra."
6. THE Error_Presenter SHALL render each error message with an icon indicating severity (warning for timeout, error for auth/network, info for unknown) and a "Thử lại" (Retry) action button

### Requirement 5: Commit Workflow with Confirmation and Progress

**User Story:** As an Operator, I want a confirmation step before committing synced data with real-time progress, so that I don't accidentally overwrite data and can monitor the commit operation.

#### Acceptance Criteria

1. WHEN the Operator clicks "Đồng bộ ngay", THE Commit_Engine SHALL display a confirmation dialog showing the count of rows to be imported and any conflict warnings
2. WHEN the Operator confirms the commit dialog, THE Commit_Engine SHALL submit the commit as an Async_Job via the ecus-commit endpoint
3. WHILE the commit Async_Job is in progress, THE Progress_Indicator SHALL display step progression with elapsed time identical to the preview progress behavior
4. WHEN the commit Async_Job completes successfully, THE Commit_Engine SHALL display a success toast notification showing "Đã đồng bộ {count} tờ khai thành công" and the elapsed time
5. IF the commit Async_Job fails, THEN THE Commit_Engine SHALL display the error via the Error_Presenter and preserve the preview data for retry without re-fetching
6. WHEN the commit completes (success or failure), THE ECUS_Sync_Tab SHALL log the operation in the sync activity history with timestamp, row count, duration, and outcome

### Requirement 6: Timeout Configuration Persistence

**User Story:** As an Operator, I want my timeout setting to persist between sessions, so that I don't have to reconfigure it each time I use ECUS sync.

#### Acceptance Criteria

1. WHEN the Operator changes the Timeout_Control value, THE ECUS_Sync_Tab SHALL persist the value to the server-side ECUS configuration
2. WHEN the ECUS_Sync_Tab loads, THE Timeout_Control SHALL display the previously saved timeout value from the server configuration
3. THE backend ecus-config endpoint SHALL accept a requestTimeout field (integer, seconds) and include it in the stored configuration
4. WHEN the ecus-preview or ecus-commit endpoint is called, THE backend SHALL use the configured requestTimeout value (converted to milliseconds) as the SQL query timeout for that request
5. IF no custom timeout is configured, THEN THE backend SHALL use the default value of 120 seconds

### Requirement 7: Layout Restructure — Visual Hierarchy

**User Story:** As an Operator, I want the ECUS sync tab to follow a clear top-to-bottom flow (config → controls → results), so that I can complete the sync workflow without confusion or excessive scrolling.

#### Acceptance Criteria

1. THE ECUS_Sync_Tab SHALL organize content in a vertical flow: Config_Panel (top) → Controls_Bar → Preview results area → Commit action area (bottom)
2. THE ECUS_Sync_Tab SHALL use visual separators (spacing or dividers) between the Config_Panel, Controls_Bar, and results area to establish clear section boundaries
3. WHILE preview results are displayed, THE Controls_Bar SHALL remain visible (sticky or within viewport) so the Operator can adjust parameters without scrolling up
4. THE ECUS_Sync_Tab SHALL limit the preview results table to a maximum visible height with internal scrolling, preventing the table from pushing commit controls out of view
5. THE ECUS_Sync_Tab SHALL render all Vietnamese labels and messages consistent with the existing application localization patterns

### Requirement 8: Polling-Based Job Status Updates

**User Story:** As an Operator, I want the UI to poll for job progress without requiring page refresh, so that I see real-time status updates for long-running operations.

#### Acceptance Criteria

1. WHEN an Async_Job is created for preview or commit, THE ECUS_Sync_Tab SHALL poll the job status endpoint at an interval of 2 seconds
2. WHILE polling, THE Progress_Indicator SHALL update its display with the latest job status (step label, progress percentage if available, elapsed time)
3. WHEN the polled job status indicates completion (success or failure), THE ECUS_Sync_Tab SHALL stop polling immediately and display the final result
4. IF a polling request fails due to network error, THEN THE ECUS_Sync_Tab SHALL retry polling up to 3 times before displaying a "Mất kết nối — đang thử lại…" warning
5. IF all polling retries are exhausted, THEN THE ECUS_Sync_Tab SHALL display "Không thể lấy trạng thái công việc. Kiểm tra kết nối mạng." with a manual refresh button
6. WHEN the Operator navigates away from the ECUS_Sync_Tab and returns, THE ECUS_Sync_Tab SHALL detect any in-progress Async_Job and resume polling from the current state

