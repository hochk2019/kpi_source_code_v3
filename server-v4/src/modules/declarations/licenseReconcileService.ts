import { createHash } from 'node:crypto';
import { scoreLicenses } from '../../../../packages/domain/src/reportingKpiComputation.js';
import { buildTeamTimeline, resolveTeamMember } from '../../../../packages/domain/src/teamTimeline.js';
import { resolveRuleEntry } from '../../../../packages/domain/src/ruleTimeline.js';
import type { TeamRosterAsyncReader } from '../teams/teamRosterAsyncReader.js';
import type { RuleTimelineEntry } from '../kpi-rules/kpiRulesStore.js';
import type { KpiRuleSet } from '../kpi-rules/kpiRuleDefaults.js';
import { DeclarationsHttpError } from './declarationsService.js';
import {
  classifyLicenseReconcile,
  type ReconcileCandidate,
  type ReconcileChange,
  type ReconcileMode,
  type ReconcileOptions,
  type ReconcilePlan,
} from './licenseReconcilePlan.js';
import type { ApplyReconcileInput, ReconcilePage, ReconcileScope } from './postgresLicenseReconcileStore.js';

export type ReconcileSummary = {
  checked: number;
  changed: number;
  stamped: number;
  skippedNoSource: number;
  skippedReviewed: number;
  skippedManual: number;
  skippedBeforeApplyFrom: number;
  alreadyCurrent: number;
  ruleStamp: string;
  ruleSetName: string;
  failed: string | null;
  licenseImpact?: ReturnType<ReturnType<typeof licenseImpact>['summary']>;
};

export type ActiveLicenseRules = {
  /** Bộ đang dùng trước khi xem thử một bản sửa. */
  baseline?: ActiveLicenseRules | null;
  ruleSet: KpiRuleSet;
  stamp: string;
  applyFrom: string;
  /**
   * Lịch áp dụng (design 5.4 spec kpi-date-effective-scoring): mỗi mốc gồm bản chụp quy tắc của mốc
   * và dấu của bản chụp đó. Rỗng ở chế độ SQLite hoặc khi chưa có mốc nào — đối chiếu như trước.
   */
  timeline?: Array<{ entry: RuleTimelineEntry; ruleSet: KpiRuleSet; stamp: string }>;
};

type Teams = Pick<TeamRosterAsyncReader, 'readTeamRoster'>;
export type LicenseReconcileRules = { load(): Promise<ActiveLicenseRules | null>; teams?: Teams };

export type LicenseReconcileStore = {
  atomic?<T>(work: (store: LicenseReconcileStore) => Promise<T>): Promise<T>;
  readCandidates(scope: ReconcileScope, page: ReconcilePage): Promise<ReconcileCandidate[]>;
  applyChanges(input: ApplyReconcileInput): Promise<{ changed: number; stamped: number }>;
  markManual(ids: string[], now: string): Promise<number>;
};

export type ReconcileRequestOptions = { mode: ReconcileMode; includeManual?: boolean };
export type ReconcileApplyOptions = ReconcileRequestOptions & { expectedWillChange?: number; actor: string; previewToken?: string };

// Mỗi lượt đọc 500 tờ khai (R4.4): không bao giờ nạp mọi tờ khai vào bộ nhớ.
const PAGE_SIZE = 500;
const SAMPLE_LIMIT = 200;

const NO_RULE_SET_MESSAGE = 'Chưa có bộ quy tắc KPI đang áp dụng. Hãy lưu một bộ quy tắc trước.';
const PREVIEW_STALE_MESSAGE = 'Dữ liệu đã thay đổi kể từ lúc xem trước. Hãy xem trước lại rồi đối chiếu.';
// Hai câu ghi vào trường failed của tổng kết (R3.2, R3.5); giao diện tự ghép phần hướng dẫn phía sau.
const RULES_UNREADABLE_FAILURE = 'Chưa đọc được bộ quy tắc KPI nên chưa đối chiếu giấy phép.';
type ReconcilePreviewItem = Omit<ReconcileChange, 'agencyText' | 'rowVersion'>;
const RECONCILE_FAILURE = 'Máy chủ gặp lỗi khi đối chiếu giấy phép.';

function emptySummary(rules: ActiveLicenseRules | null): ReconcileSummary {
  return {
    checked: 0,
    changed: 0,
    stamped: 0,
    skippedNoSource: 0,
    skippedReviewed: 0,
    skippedManual: 0,
    skippedBeforeApplyFrom: 0,
    alreadyCurrent: 0,
    ruleStamp: rules?.stamp ?? '',
    ruleSetName: rules?.ruleSet.name ?? '',
    failed: null,
  };
}

/** Cộng phần "không ghi" của một trang vào tổng kết; changed/stamped do nơi gọi tự cộng. */
function addPage(summary: ReconcileSummary, plan: ReconcilePlan, checked: number): void {
  summary.checked += checked;
  summary.skippedNoSource += plan.skippedNoSource;
  summary.skippedReviewed += plan.skippedReviewed;
  summary.skippedManual += plan.skippedManual;
  summary.skippedBeforeApplyFrom += plan.skippedBeforeApplyFrom;
  summary.alreadyCurrent += plan.alreadyCurrent;
}

/**
 * Closure quy tắc theo ngày tờ khai (design 5.4): mốc thắng là mốc của resolveRuleEntry, không có
 * mốc nào khớp (ngày rỗng/không hợp lệ) thì dự phòng về bộ đang áp dụng.
 */
export function buildRulesForDate(rules: ActiveLicenseRules): (ymd: string) => { ruleSet: KpiRuleSet; stamp: string } {
  const timeline = Array.isArray(rules.timeline) ? rules.timeline : [];
  const entries = timeline.map((item) => item.entry);
  const fallback = { ruleSet: rules.ruleSet, stamp: rules.stamp };
  return (ymd) => {
    const hit = resolveRuleEntry(entries, ymd);
    const found = hit ? timeline.find((item) => item.entry === hit) : null;
    return found ? { ruleSet: found.ruleSet, stamp: found.stamp } : fallback;
  };
}

/** Backfill là mode duy nhất ghi tờ đã rà soát, và không bao giờ ghi đè tờ sửa tay (design 4.3). */
function toClassifyOptions(rules: ActiveLicenseRules, options: ReconcileRequestOptions): ReconcileOptions {
  const backfill = options.mode === 'backfill';
  const result: ReconcileOptions = {
    mode: options.mode,
    ruleSet: rules.ruleSet,
    activeStamp: rules.stamp,
    applyFrom: rules.applyFrom,
    includeManual: !backfill && options.includeManual === true,
    includeReviewed: backfill,
  };
  // rule_change không dùng lịch: tờ trước ngày áp dụng đã bị L3 bỏ qua, tờ từ ngày đó trở đi luôn
  // thuộc mốc mới nhất vì các mốc sau đã bị thay khi lưu (T2). Lịch rỗng thì như trước.
  if (options.mode !== 'rule_change' && Array.isArray(rules.timeline) && rules.timeline.length > 0) {
    result.rulesForDate = buildRulesForDate(rules);
  }
  return result;
}

/** Điểm giấy phép của các tờ đủ điều kiện đối chiếu. Giữ nguyên mốc tổ và quy tắc của ngày khai. */
function licenseImpact(rules: ActiveLicenseRules, roster: unknown) {
  const timeline = buildTeamTimeline(roster);
  const previous = buildRulesForDate(rules.baseline ?? rules);
  type Totals = { before: number; after: number };
  const staffTotals = new Map<string, Totals>();
  const teamTotals = new Map<string, Totals>();
  const totals = { before: 0, after: 0 };
  let pending = 0;
  const group = (groups: Map<string, Totals>, name: string) => {
    const item = groups.get(name) ?? { before: 0, after: 0 };
    groups.set(name, item);
    return item;
  };
  const observe: NonNullable<ReconcileOptions['observe']> = (row, result, ruleSet) => {
    const member = resolveTeamMember(timeline, row.staff_name_snapshot, row.declared_at);
    const staff = member.name || row.staff_name_snapshot || 'Chưa gán';
    const team = (member.known ? member.team : row.team_name_snapshot) || 'Chưa gán';
    const included = result.sourceCodes.filter(code => !row.excluded_codes.includes(code));
    const beforePoints = member.countOnly ? 0 : scoreLicenses({
      ...row, licenseSourceCodes: result.sourceCodes, licenseCodes: included,
      licenseReconciled: Boolean(row.rule_stamp), licenses: row.license_count,
      ...(row.rule_stamp === 'manual' && { licenseManualCount: row.license_count }),
    }, previous(row.declared_at).ruleSet).points;
    const afterPoints = member.countOnly ? 0 : scoreLicenses({
      licenseReconciled: true, licenseSourceCodes: result.sourceCodes, licenseCodes: result.includedCodes,
    }, ruleSet).points;
    const pendingCodes = result.pendingCodes ?? [];
    if (pendingCodes.length) pending++;
    for (const total of [totals, group(staffTotals, staff), group(teamTotals, team)]) {
      total.before += Math.round(beforePoints * 100);
      total.after += Math.round(afterPoints * 100);
    }
    return { declarationNo:row.declaration_no_raw || row.declaration_no, taxCode: row.tax_code, staff, team, beforePoints, afterPoints, pendingCodes,
      sourceCodes: result.sourceCodes, includedCodes: result.includedCodes };
  };
  const points = ({ before, after }: Totals) => ({ before: before / 100, after: after / 100, delta: (after - before) / 100 });
  const list = (groups: Map<string, Totals>) => Array.from(groups, ([name, item]) => ({ name, ...points(item) }))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.name.localeCompare(b.name, 'vi'));
  return { observe, summary: () => ({ ...points(totals), pending, byStaff: list(staffTotals), byTeam: list(teamTotals) }) };
}

/** Khóa cả phạm vi và dữ liệu từng trang, kể cả khi số tờ thay đổi vẫn bằng lần xem trước. */
function previewToken(scope: ReconcileScope, rules: ActiveLicenseRules, options: ReconcileRequestOptions, pages: string[]) {
  // planSave generates version and updatedAt only after preview. They cannot identify a draft.
  const identity = rules.stamp === 'draft'
    ? { from:rules.applyFrom, license:rules.ruleSet.license, baseline:rules.baseline }
    : rules;
  const input = [scope, identity, options.mode, !!options.includeManual, pages];
  const stable = JSON.stringify(input, (_key, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]])) : value);
  return createHash('sha256').update(stable).digest('hex');
}

/**
 * Đối chiếu giấy phép trên máy chủ (design 4.3). Hai đường gọi từ người dùng (preview, apply) ném
 * DeclarationsHttpError; hai đường chạy tự động (reconcileKeys sau khi nhập, reconcileForRuleChange
 * sau khi lưu bộ quy tắc) không bao giờ ném — lỗi nằm trong trường failed để không làm hỏng việc chính.
 */
export class LicenseReconcileService {
  constructor(
    private readonly store: LicenseReconcileStore,
    private readonly rules: LicenseReconcileRules,
    private readonly clock: () => string = () => new Date().toISOString(),
    private readonly teams?: Teams,
  ) {}

  async preview(
    scope: ReconcileScope,
    options: ReconcileRequestOptions,
  ): Promise<{ summary: ReconcileSummary; sample: ReconcilePreviewItem[]; willChange: number; previewToken: string }> {
    const rules = await this.requireRules();
    const summary = emptySummary(rules);
    const sample: ReconcilePreviewItem[] = [];
    const impact = licenseImpact(rules, await this.teams?.readTeamRoster());
    const pages: string[] = [];
    const classify = { ...toClassifyOptions(rules, options), observe: impact.observe };
    await this.forEachPage(scope, classify, async (plan, checked) => {
      addPage(summary, plan, checked);
      summary.changed += plan.willChange.length;
      summary.stamped += plan.willStamp.length;
      if (sample.length < SAMPLE_LIMIT) {
        const next = plan.willChange.slice(0, SAMPLE_LIMIT - sample.length);
        sample.push(...next.map(({ agencyText: _agencyText, rowVersion: _version, ...item }) => item));
      }
    }, hash => { pages.push(hash); });

    summary.licenseImpact = impact.summary();
    return { summary, sample, willChange: summary.changed, previewToken: previewToken(scope, rules, options, pages) };
  }

  async apply(scope: ReconcileScope, options: ReconcileApplyOptions): Promise<ReconcileSummary> {
    const rules = await this.requireRules();

    const pages: string[] = [];
    if (!options.previewToken && (rules.ruleSet.license.exceptions?.length ||
        rules.timeline?.some(r => r.ruleSet.license.exceptions?.length))) {
      throw new DeclarationsHttpError(409, 'preview_stale', PREVIEW_STALE_MESSAGE);
    }
    if (options.expectedWillChange !== undefined || options.previewToken) {
      // Phân lớp trọn phạm vi trước, chưa ghi gì: lệch con số người dùng đã xem thì từ chối.
      let willChange = 0;
      await this.forEachPage(scope, toClassifyOptions(rules, options), async (plan) => {
        willChange += plan.willChange.length;
      }, hash => { pages.push(hash); });
      if (willChange !== options.expectedWillChange ||
          (options.previewToken && options.previewToken !== previewToken(scope, rules, options, pages))) {
        throw new DeclarationsHttpError(409, 'preview_stale', PREVIEW_STALE_MESSAGE);
      }
    }

    const summary = emptySummary(rules);
    if (options.previewToken && this.store.atomic) {
      await this.store.atomic(store =>
        new LicenseReconcileService(store, this.rules, this.clock, this.teams)
          .write(scope, options, rules, options.actor, summary, pages));
    } else {
      await this.write(scope, options, rules, options.actor, summary, options.previewToken ? pages : undefined);
    }
    return summary;
  }

  async reconcileKeys(keys: string[], input: { mode: 'import' | 'keys'; actor: string }): Promise<ReconcileSummary> {
    return this.reconcileQuietly(() => ({ kind: 'keys', keys }), input.mode, input.actor);
  }

  async reconcileForRuleChange(input: { actor: string }): Promise<ReconcileSummary> {
    return this.reconcileQuietly((rules) => ({ kind: 'from', from: rules.applyFrom || null }), 'rule_change', input.actor);
  }

  async markManual(ids: string[]): Promise<void> {
    await this.store.markManual(ids, this.clock());
  }

  private async requireRules(): Promise<ActiveLicenseRules> {
    const rules = await this.rules.load();
    if (!rules) {
      throw new DeclarationsHttpError(409, 'no_rule_set', NO_RULE_SET_MESSAGE);
    }
    return rules;
  }

  /** Đường tự động: mọi lỗi thành một câu tiếng Việt trong trường failed, kèm các con số đã ghi được. */
  private async reconcileQuietly(
    scopeOf: (rules: ActiveLicenseRules) => ReconcileScope,
    mode: ReconcileMode,
    actor: string,
  ): Promise<ReconcileSummary> {
    let rules: ActiveLicenseRules | null = null;
    try {
      rules = await this.rules.load();
    } catch (error) {
      console.error('[license-reconcile] read rules failed', error instanceof Error ? error.message : error);
    }
    if (!rules) {
      return { ...emptySummary(null), failed: RULES_UNREADABLE_FAILURE };
    }

    const summary = emptySummary(rules);
    try {
      await this.write(scopeOf(rules), { mode }, rules, actor, summary);
    } catch (error) {
      console.error('[license-reconcile] reconcile failed', error instanceof Error ? error.message : error);
      summary.failed = RECONCILE_FAILURE;
    }
    return summary;
  }

  /** Ghi từng trang; tổng kết được cộng dồn tại chỗ để lỗi giữa chừng vẫn giữ các con số đã ghi. */
  private async write(
    scope: ReconcileScope,
    options: ReconcileRequestOptions,
    rules: ActiveLicenseRules,
    actor: string,
    summary: ReconcileSummary,
    pages?: string[],
  ): Promise<void> {
    let pageIndex = 0;
    await this.forEachPage(scope, toClassifyOptions(rules, options), async (plan, checked) => {
      // Mỗi tờ phải được ghi dấu của snapshot đã đối chiếu nó (R4.1): gom lô theo dấu —
      // không có lịch thì mọi tờ cùng một dấu nên vẫn đúng một lời gọi mỗi trang như trước.
      const groups = new Map<string, { changes: typeof plan.willChange; stamps: typeof plan.willStamp }>();
      for (const change of plan.willChange) {
        const group = groups.get(change.ruleStamp) ?? { changes: [], stamps: [] };
        group.changes.push(change);
        groups.set(change.ruleStamp, group);
      }
      for (const stamp of plan.willStamp) {
        const group = groups.get(stamp.ruleStamp) ?? { changes: [], stamps: [] };
        group.stamps.push(stamp);
        groups.set(stamp.ruleStamp, group);
      }
      for (const [ruleStamp, group] of groups) {
        const written = await this.store.applyChanges({
          changes: group.changes,
          stamps: group.stamps,
          ruleStamp,
          mode: options.mode,
          actor,
          now: this.clock(),
        });
        summary.changed += written.changed;
        summary.stamped += written.stamped;
        if (pages && written.changed + written.stamped !== group.changes.length + group.stamps.length) {
          throw new DeclarationsHttpError(409, 'preview_stale', PREVIEW_STALE_MESSAGE);
        }
      }
      addPage(summary, plan, checked);
    }, pages ? hash => {
      if (hash !== pages[pageIndex++]) throw new DeclarationsHttpError(409, 'preview_stale', PREVIEW_STALE_MESSAGE);
    } : undefined);
    if (pages && pages.length !== pageIndex) throw new DeclarationsHttpError(409, 'preview_stale', PREVIEW_STALE_MESSAGE);
  }

  /** Đọc ứng viên theo trang (keyset theo id) cho tới khi một trang ngắn hơn PAGE_SIZE. */
  private async forEachPage(
    scope: ReconcileScope,
    classifyOptions: ReconcileOptions,
    visit: (plan: ReconcilePlan, checked: number) => Promise<void>,
    onPage?: (hash: string) => void,
  ): Promise<void> {
    let afterId = '';
    let pageLength = 0;
    do {
      const page = await this.store.readCandidates(scope, { afterId, limit: PAGE_SIZE });
      pageLength = page.length;
      if (pageLength > 0) {
        onPage?.(createHash('sha256').update(JSON.stringify(page)).digest('hex'));
        await visit(classifyLicenseReconcile(page, classifyOptions), pageLength);
        afterId = page[pageLength - 1].id;
      }
    } while (pageLength === PAGE_SIZE);
  }
}
