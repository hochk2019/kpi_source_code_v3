export interface ReportingRange {
  from: string;
  to: string;
}

export interface RuleLicense {
  exclude: {
    codes: string[];
  };
}

export interface RuleReference {
  id: string;
  name: string;
  applyFrom?: string;
  version?: number | string;
  license?: RuleLicense;
  licenseExcludedSummary?: string;
}

export interface ReportingSummary {
  decls: number;
  import: number;
  export: number;
  kpi: number;
  licenses: number;
  licenseCount: number;
  licensedDecls: number;
  items: number;
  co: number;
  coLines: number;
  companyCount: number;
  licenseSummary: string;
}

export interface ReportingTrend {
  series: unknown[];
  comparison: Record<string, unknown> | null;
}

export interface AdjustmentTotalsEntry {
  key: string;
  label?: string;
  order?: unknown;
  points: number;
  quantity: number;
}

export interface AdjustmentAppliedEntry {
  key: string;
  date: string;
  displayDate: string;
  label: string;
  staffName: string;
  teamName: string;
  quantity: number | null;
  unitPoints: number | null;
  references: string[];
  referencesText: string;
  note: string;
  kpi: number;
}

export interface ReportingAdjustments {
  list: unknown[];
  applied: AdjustmentAppliedEntry[];
  totalPoints: number;
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
  appliedCount: number;
  totalsByCategory: Record<string, { points: number; quantity: number }>;
  totalsList: AdjustmentTotalsEntry[];
}

export interface AggregateStatus {
  available: boolean;
  generatedAt: string;
  queryKey: string;
  total: number;
  range: ReportingRange;
}

export interface ReportingViewMeta {
  servedAt: string;
  aggregateStatus: AggregateStatus;
}

export interface KeyedCollection<T> {
  list: T[];
  byKey: Map<string, T>;
}

export interface AdjustmentMetrics {
  totalPoints: number;
  entryCount: number;
  positive: number;
  negative: number;
  neutral: number;
}

export interface DetailRow extends Record<string, unknown> {
  licenseSummary: string;
  licenseExcludedSummary: string;
}

export interface StaffItem {
  key: string;
  name: string;
  teamLabel: string;
  teamNames: string[];
  stats: Record<string, unknown>;
  licenseSummary: string;
  adjustmentSummary: Record<string, unknown>;
  adjustmentTotals: AdjustmentTotalsEntry[];
  adjustmentMetrics: AdjustmentMetrics;
  daily: DailyPoint[];
  licensedDecls: number;
  rowCount: number;
  rowsLoaded: boolean;
  rows: DetailRow[];
  companies: unknown[];
  countOnly?: boolean;
}

export interface TeamMember {
  key: string;
  name: string;
  stats: Record<string, unknown>;
  licenseSummary: string;
}

export interface TeamItem {
  key: string;
  name: string;
  stats: Record<string, unknown>;
  licenseSummary: string;
  adjustmentSummary: Record<string, unknown>;
  adjustmentTotals: AdjustmentTotalsEntry[];
  adjustmentMetrics: AdjustmentMetrics;
  daily: DailyPoint[];
  licensedDecls: number;
  rowCount: number;
  rowsLoaded: boolean;
  rows: DetailRow[];
  members: TeamMember[];
  companies: unknown[];
  countOnly?: boolean;
}

export interface CompanyGroups {
  staff: unknown[];
  teams: unknown[];
}

export interface DailyPoint {
  date: string;
  decls: number;
  kpi: number;
}

export interface PreviousSummary {
  range: ReportingRange;
  summary: { decls: number; kpi: number };
  teams: { key: string; name: string; kpi: number; decls: number }[];
  staff: { key: string; name: string; kpi: number; decls: number; rank: number }[];
}

// spec hq-office-stats design muc 2.2: read model theo chi cuc, displayName resolve
// server-side qua catalog; maHq rong la pseudo-office "Chua ro chi cuc".
export interface ReportingOfficeItem {
  maHq: string;
  displayName: string;
  decls: number;
  share: number;
  loaiHinh: Array<{ code: string; decls: number }>;
  topStaff: { staffKey: string; staffName: string; decls: number } | null;
  staff: Array<{ staffKey: string; staffName: string; decls: number }>;
  imports: number;
  exports: number;
  kpi: number;
  unassigned: number;
  companyCount: number;
  topCompanies: Array<{ mst: string; name: string; decls: number }>;
  timeline: Array<{ key: string; decls: number }>;
  prevDecls: number;
}

export interface ReportingViewModel {
  meta: ReportingViewMeta;
  summary: ReportingSummary;
  trend: ReportingTrend;
  daily: DailyPoint[];
  previous: PreviousSummary | null;
  ruleMode: "single" | "timeline";
  rulePeriodsInRange: number;
  adjustments: ReportingAdjustments;
  range: ReportingRange;
  rules: RuleReference;
  companies: CompanyGroups;
  offices: ReportingOfficeItem[];
  officesPreviousOnly: Array<{ maHq: string; displayName: string; decls: number }>;
  officesTimelineUnit: "day" | "month";
  /** Kỳ so sánh do máy chủ tính (spec company-view-redo T1); null khi kỳ không hợp lệ. */
  comparison: { from: string; to: string; sameDays: boolean } | null;
  staff: KeyedCollection<StaffItem>;
  teams: KeyedCollection<TeamItem>;
}

export interface ScheduleItem {
  id: string;
  name: string;
  frequency: string;
  time: string;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  formats: string[];
  formatsSummary: string;
  recipients: string[];
  recipientsSummary: string;
  deliveryChannels: string[];
  deliveryStatus: string;
  lastDeliveryAt: string;
  lastDeliveryError: string;
  active: boolean;
  lastRun: string;
  nextRun: string;
}

export interface ReportingSchedulesViewModel {
  total: number;
  aggregateStatus: AggregateStatus;
  deliveryRuntime: { enabled: boolean; smtpConfigured: boolean; senderAddress?: string };
  items: ScheduleItem[];
  byId: Map<string, ScheduleItem>;
}

export interface ReportingQuery {
  from?: string;
  to?: string;
  ruleId?: string;
  limit?: number;
  /** false: máy chủ bỏ dòng tờ khai (rows=0); true: rows=1; vắng mặt: như cũ. */
  rows?: boolean;
}

export function createEmptyReportingViewModel(
  range?: Partial<ReportingRange>,
  currentRules?: Record<string, unknown> | null,
): ReportingViewModel;

export function createEmptyReportingSchedulesViewModel(): ReportingSchedulesViewModel;

export function buildReportingViewModel(input?: {
  meta?: Record<string, unknown>;
  summary?: Record<string, unknown>;
  staff?: Record<string, unknown>;
  teams?: Record<string, unknown>;
  currentRules?: Record<string, unknown> | null;
}): ReportingViewModel;

export function buildReportingSchedulesViewModel(
  input?: Record<string, unknown>,
): ReportingSchedulesViewModel;

export function normalizeStoredReportingScheduleItems(
  items?: unknown[],
): ScheduleItem[];

export function mergeReportingScheduleItems(
  remoteItems?: unknown[],
  localItems?: unknown[],
): ScheduleItem[];

export function fetchReportingSchedules(
  query?: ReportingQuery,
): Promise<ReportingSchedulesViewModel>;

export function testSendReportingSchedule(
  id: string,
  confirmation?: { senderAddress: string; recipients: string[] },
): Promise<{ ok: boolean; error?: string; run?: unknown }>;

export function loadLocalReportingScheduleItems(): ScheduleItem[];

export function subscribeReportingSchedules(
  listener: (viewModel: ReportingSchedulesViewModel) => void,
): () => void;

export function saveReportingSchedule(
  entry: Record<string, unknown>,
  options?: Record<string, unknown>,
): Promise<ScheduleItem>;

export function deleteReportingSchedule(
  id: string,
  options?: Record<string, unknown>,
): Promise<boolean>;

export function fetchReportingViewModel(
  query?: ReportingQuery,
  currentRules?: Record<string, unknown> | null,
): Promise<ReportingViewModel>;

export function fetchReportingDetailRows(query?: {
  from?: string;
  to?: string;
  ruleId?: string;
  scope: "staff" | "team";
  key: string;
}): Promise<DetailRow[]>;

export function fetchDashboardSummary(
  query?: ReportingQuery,
  currentRules?: Record<string, unknown> | null,
): Promise<ReportingViewModel>;
