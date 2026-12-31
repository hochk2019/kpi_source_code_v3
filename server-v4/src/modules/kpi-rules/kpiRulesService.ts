import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { validateLicenseExceptions, hasLicenseHistory } from '../../../../packages/domain/src/licensePolicy.js';

import { ADMIN_ROLE } from '../../../../packages/domain/src/accountRoles.js';
import type { ReconcileSummary } from '../declarations/licenseReconcileService.js';
import { toIsoDate } from '../../legacy/legacy-normalizers.js';
import { KpiRulesRepository } from './KpiRulesRepository.js';
import {
  createDefaultKpiRuleSet,
  type KpiLicenseAgencyExclusion,
  type KpiLicenseCodePoint,
  type KpiRuleBonuses,
  type KpiRuleCollection,
  type KpiRuleGroup,
  type KpiRuleLicense,
  type KpiRuleSet,
  type KpiRuleTier,
} from './kpiRuleDefaults.js';
import { planCreate, planDelete, planRestore, planSave } from './kpiRuleSetMutations.js';
import { isYmd, planSupersede, vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import type {
  KpiRulesActor,
  KpiRulesStore,
  KpiRulesUnitOfWork,
  RuleHistoryEntry,
  StoredRuleCollection,
  StoredRuleSet,
} from './kpiRulesStore.js';

export type KpiRulesListResponse = KpiRuleCollection & {
  ruleSetCount: number;
};

export type KpiRulesCreateDraftResponse = KpiRulesListResponse & {
  ruleSet: KpiRuleSet;
};

export class KpiRulesHttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'KpiRulesHttpError';
  }
}

export function canManageKpiRules(actor: KpiRulesActor): boolean {
  return actor.role === ADMIN_ROLE && actor.permissions.rulesEdit === true;
}

export type KpiRulesWriteResponse = {
  collection: StoredRuleCollection;
  ruleSet?: StoredRuleSet;
  licenseReconcile?: ReconcileSummary | null;
};

export type AfterActiveRuleChange = (input: { actor: string }) => Promise<ReconcileSummary>;

// design 5.3: hai khả năng mà tầng nối dây (build-v4-app) cấp cho module kpi-rules khi chạy PostgreSQL.
export type LicenseReconcilePreviewResult = { summary: ReconcileSummary; sample: unknown[]; willChange: number };
type Confirmation = { confirmLicenseHistory?: boolean; historyToken?: string };
const previewKey = randomBytes(32);

function checkLicense(license: unknown) {
  const errors = validateLicenseExceptions(license);
  if (errors.length) throw new KpiRulesHttpError(400, 'invalid_license_exception', errors[0]);
}

function usesExceptions(rule?: StoredRuleSet) {
  return Boolean((rule?.license as KpiRuleLicense | undefined)?.exceptions?.length);
}

export type KpiRulesLicenseReconcileDeps = {
  afterActiveRuleChange: AfterActiveRuleChange;
  previewDraftRuleSet: (draft: KpiRuleSet) => Promise<LicenseReconcilePreviewResult>;
};

// design 5.3: callback đối chiếu tự ném lỗi (không bao giờ) vẫn được bọc — việc lưu quy tắc không bao giờ hỏng vì đối chiếu.
const RECONCILE_AFTER_SAVE_FAILURE = 'Máy chủ gặp lỗi khi đối chiếu giấy phép.';

function failedReconcileSummary(): ReconcileSummary {
  return {
    checked: 0,
    changed: 0,
    stamped: 0,
    skippedNoSource: 0,
    skippedReviewed: 0,
    skippedManual: 0,
    skippedBeforeApplyFrom: 0,
    alreadyCurrent: 0,
    ruleStamp: '',
    ruleSetName: '',
    failed: RECONCILE_AFTER_SAVE_FAILURE,
  };
}

// Mọi lệnh ghi chạy trong một giao dịch của store (khóa, ghi trọn vẹn hoặc không ghi gì). Service không giữ
// bản sao tập quy tắc trong bộ nhớ: đọc luôn qua nguồn đọc để khớp với GET shared-sync và chạy nhiều tiến trình.
export class KpiRulesService {
  constructor(
    private readonly repository: KpiRulesRepository,
    private readonly store: KpiRulesStore,
    private readonly afterActiveRuleChange?: AfterActiveRuleChange,
    private readonly clock: () => Date = () => new Date(),
    private readonly previewDraft?: KpiRulesLicenseReconcileDeps['previewDraftRuleSet'],
  ) {}

  async previewLicenses(actor: KpiRulesActor, draft: KpiRuleSet, preview: KpiRulesLicenseReconcileDeps['previewDraftRuleSet']) {
    this.requireRulesManage(actor);
    checkLicense(draft.license);
    const result = await preview(draft);
    // Bind the acknowledgement to the dates, rules and previewed records. Ignore version metadata.
    const input = [actor.username, draft.id, draft.applyFrom, draft.license, draft.groups, draft.bonuses, result];
    const canonical = JSON.stringify(input, (_key, v) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
    const historyToken = createHmac('sha256', previewKey).update(canonical).digest('hex');
    return { ...result, historyToken };
  }

  private async checkActivation(actor: KpiRulesActor, uow: KpiRulesUnitOfWork, target: StoredRuleSet,
    effectiveFrom: string, request: Confirmation) {
    checkLicense(target.license);
    if (effectiveFrom >= vietnamYmd(this.clock())) return;
    const active = uow.collection.sets.find(s => s.id === uow.collection.activeId);
    if (!usesExceptions(target) && !usesExceptions(active) && !hasLicenseHistory(await uow.readTimeline(), effectiveFrom)) return;
    if (request.confirmLicenseHistory === true && request.historyToken && this.previewDraft) {
      const draft = { ...target, applyFrom: effectiveFrom } as unknown as KpiRuleSet;
      const latest = await this.previewLicenses(actor, draft, this.previewDraft);
      if (latest.historyToken === request.historyToken) return;
    }
    throw new KpiRulesHttpError(409, 'license_history_confirmation',
      'Vui lòng xem lại tác động giấy phép và xác nhận đúng kỳ trước khi áp dụng cho dữ liệu cũ.');
  }

  // spec kpi-date-effective-scoring T7: ngày áp dụng từ body; trống thì hôm nay theo giờ Việt Nam;
  // sai ngày thật (2026-02-30) thì 400 trước khi mở giao dịch.
  private resolveEffectiveFrom(input: unknown): string {
    const raw = typeof input === 'string' ? input.trim() : '';
    if (!raw) {
      return vietnamYmd(this.clock());
    }
    if (!isYmd(raw)) {
      throw new KpiRulesHttpError(400, 'invalid_effective_from', 'Ngày áp dụng không hợp lệ.');
    }
    return raw;
  }

  /** Đóng dấu ngày áp dụng lên bộ đang áp dụng, giữ nguyên phiên bản và thời điểm cập nhật (T8). */
  private async stampInForceApplyFrom(uow: KpiRulesUnitOfWork, applyFrom: string): Promise<void> {
    const after = await uow.readCollection();
    const inForce = after.sets.find((entry) => entry.id === after.activeId);
    if (inForce && inForce.applyFrom !== applyFrom) {
      await uow.updateRuleSet({ ...inForce, applyFrom });
    }
  }

  // design 4.2: ghi mốc cho bộ đang áp dụng sau ghi. Lịch rỗng thì ghi mốc gốc là bộ đang áp dụng
  // TRƯỚC giao dịch (T4) rồi đọc lại; mọi mốc từ ngày áp dụng trở đi bị thay. Lỗi ghi thì ném ra
  // để hoàn tác toàn bộ giao dịch — không bao giờ ghi mốc ngoài giao dịch.
  private async recordInForce(
    uow: KpiRulesUnitOfWork,
    input: { before: StoredRuleCollection; effectiveFrom: string; action: string; actor: string },
  ): Promise<void> {
    const after = await uow.readCollection();
    const inForce = after.sets.find((entry) => entry.id === after.activeId);
    if (!inForce) {
      return;
    }
    let timeline = await uow.readTimeline();
    if (timeline.length === 0) {
      const beforeActive = input.before.sets.find((entry) => entry.id === input.before.activeId);
      if (beforeActive) {
        await uow.appendTimelineEntry({
          effectiveFrom: null,
          ruleSetId: beforeActive.id,
          ruleVersion: typeof beforeActive.version === 'number' ? beforeActive.version : 0,
          ruleName: beforeActive.name,
          action: 'baseline',
          actor: input.actor,
          rules: beforeActive as Record<string, unknown>,
        }, []);
        timeline = await uow.readTimeline();
      }
    }
    const supersededIds = planSupersede(timeline, input.effectiveFrom);
    await uow.appendTimelineEntry({
      effectiveFrom: input.effectiveFrom,
      ruleSetId: inForce.id,
      ruleVersion: typeof inForce.version === 'number' ? inForce.version : 0,
      ruleName: inForce.name,
      action: input.action,
      actor: input.actor,
      rules: inForce as Record<string, unknown>,
    }, supersededIds);
  }

  /** Gọi callback đối chiếu sau khi giao dịch đã ghi xong; null khi bộ vừa ghi không phải bộ đang áp dụng. */
  private async runReconcileAfterSave(shouldRun: boolean, actor: KpiRulesActor): Promise<ReconcileSummary | null> {
    if (!shouldRun || !this.afterActiveRuleChange) {
      return null;
    }
    try {
      return await this.afterActiveRuleChange({ actor: actor.username });
    } catch (error) {
      console.error('[kpi-rules] reconcile after rule change failed', error instanceof Error ? error.message : error);
      return failedReconcileSummary();
    }
  }

  async getRuleCollection(): Promise<KpiRulesListResponse> {
    return summarizeCollection(await this.repository.getRuleCollection());
  }

  async createRuleSetDraft(
    actor: KpiRulesActor,
    payload: Record<string, unknown>,
  ): Promise<KpiRulesCreateDraftResponse> {
    this.requireRulesManage(actor);
    const collection = await this.repository.getRuleCollection();
    const activeRuleSet = collection.sets.find((entry) => entry.id === collection.activeId) ?? collection.sets[0];
    const nextRuleSet = buildRuleSetDraft(activeRuleSet ?? createDefaultKpiRuleSet(), payload);
    checkLicense(nextRuleSet.license);

    // Chỉ chèn một dòng cho bản nháp, không ghi lại các bộ khác.
    return this.store.runInTransaction(async (uow) => {
      await uow.insertRuleSet(nextRuleSet as unknown as StoredRuleSet);
      const persisted = (await uow.readCollection()) as unknown as KpiRuleCollection;
      return { ...summarizeCollection(persisted), ruleSet: nextRuleSet };
    });
  }

  async activateRuleSet(
    actor: KpiRulesActor,
    ruleSetId: string,
    input: Confirmation & { effectiveFrom?: string; expectedVersion?: number } = {},
  ): Promise<KpiRulesListResponse & { collection: StoredRuleCollection; licenseReconcile?: ReconcileSummary | null }> {
    this.requireRulesManage(actor);
    const normalizedId = `${ruleSetId ?? ''}`.trim();
    if (!normalizedId) {
      throw new KpiRulesHttpError(400, 'invalid_request', 'Thiếu bộ quy tắc KPI cần kích hoạt.');
    }
    const effectiveFrom = this.resolveEffectiveFrom(input.effectiveFrom);

    const result = await this.store.runInTransaction(async (uow) => {
      const stored = uow.collection.sets.find((entry) => entry.id === normalizedId);
      if (!stored) {
        throw new KpiRulesHttpError(404, 'not_found', 'Không tìm thấy bộ quy tắc KPI.');
      }
      if (
        input.expectedVersion !== undefined &&
        input.expectedVersion !== null &&
        Number(input.expectedVersion) !== (stored.version ?? 0)
      ) {
        throw new KpiRulesHttpError(
          409,
          'stale_rule_set',
          'Bộ quy tắc đã được cập nhật. Vui lòng xem lại tác động trước khi xác nhận.',
        );
      }
      await this.checkActivation(actor, uow, stored, effectiveFrom, input);
      if (uow.collection.activeId !== normalizedId) {
        await uow.setActive(normalizedId);
      }
      // Đặt mặc định luôn ghi mốc (kể cả khi bộ đã mặc định sẵn): ngày áp dụng có thể đổi.
      await this.stampInForceApplyFrom(uow, effectiveFrom);
      await this.recordInForce(uow, { before: uow.collection, effectiveFrom, action: 'activate', actor: actor.username });
      const collection = await uow.readCollection();
      return { ...summarizeCollection(collection as unknown as KpiRuleCollection), collection };
    });
    // Kích hoạt thành công nghĩa là bộ đó đang áp dụng: đối chiếu lại theo design 5.3.
    const licenseReconcile = await this.runReconcileAfterSave(true, actor);
    return { ...result, licenseReconcile };
  }

  /** Nút "Thêm bộ mới": chèn một bộ, không ghi lịch sử. */
  async createRuleSet(
    actor: KpiRulesActor,
    input: Confirmation & { ruleSet: StoredRuleSet; setAsDefault?: boolean; effectiveFrom?: string },
  ): Promise<KpiRulesWriteResponse> {
    this.requireRulesManage(actor);
    const now = new Date().toISOString();
    const effectiveFrom = this.resolveEffectiveFrom(input.effectiveFrom);
    const result = await this.store.runInTransaction(async (uow) => {
      const plan = planCreate(uow.collection, input.ruleSet, now);
      checkLicense(plan.ruleSet.license);
      const reconcile = Boolean(input.setAsDefault && (usesExceptions(plan.ruleSet) ||
        usesExceptions(uow.collection.sets.find(s => s.id === uow.collection.activeId))));
      if (input.setAsDefault) await this.checkActivation(actor, uow, plan.ruleSet, effectiveFrom, input);
      const ruleSetToInsert = input.setAsDefault ? { ...plan.ruleSet, applyFrom: effectiveFrom } : plan.ruleSet;
      await uow.insertRuleSet(ruleSetToInsert);
      if (input.setAsDefault) {
        await uow.setActive(plan.ruleSet.id);
        await this.recordInForce(uow, { before: uow.collection, effectiveFrom, action: 'create', actor: actor.username });
      }
      return { collection: await uow.readCollection(), ruleSet: ruleSetToInsert, reconcile };
    });
    const licenseReconcile = await this.runReconcileAfterSave(result.reconcile, actor);
    return { collection: result.collection, ruleSet: result.ruleSet, licenseReconcile };
  }

  /** Lưu, import JSON vào bộ hiện tại, khôi phục phiên bản: mỗi lần ghi thêm một mục lịch sử (KT-13). */
  async saveRuleSet(
    actor: KpiRulesActor,
    ruleId: string,
    body: Confirmation & { ruleSet: StoredRuleSet; expectedVersion?: number; setAsDefault?: boolean; action?: 'save' | 'import' | 'restore'; effectiveFrom?: string },
  ): Promise<KpiRulesWriteResponse> {
    this.requireRulesManage(actor);
    const now = new Date().toISOString();
    const effectiveFrom = this.resolveEffectiveFrom(body.effectiveFrom);
    const result = await this.store.runInTransaction(async (uow) => {
      const plan = planSave(uow.collection, ruleId, body, now);
      const willBeInForce = Boolean(body.setAsDefault) || uow.collection.activeId === ruleId;
      if (willBeInForce) await this.checkActivation(actor, uow, plan.ruleSet, effectiveFrom, body);
      else checkLicense(plan.ruleSet.license);
      // T8: lưu bộ đang áp dụng thì ngày áp dụng do máy chủ đóng dấu, giá trị giao diện gửi bị ghi đè.
      const ruleSetToSave = willBeInForce ? { ...plan.ruleSet, applyFrom: effectiveFrom } : plan.ruleSet;
      await uow.updateRuleSet(ruleSetToSave);
      if (body.setAsDefault && uow.collection.activeId !== ruleId) {
        await uow.setActive(ruleId);
      }
      await uow.appendHistory({
        ruleId,
        version: ruleSetToSave.version ?? 0,
        name: ruleSetToSave.name,
        action: body.action ?? 'save',
        actor: actor.username,
        rules: ruleSetToSave,
      });
      if (willBeInForce) {
        await this.recordInForce(uow, { before: uow.collection, effectiveFrom, action: body.action ?? 'save', actor: actor.username });
      }
      return { collection: await uow.readCollection(), ruleSet: ruleSetToSave };
    });
    // Chỉ đối chiếu khi bộ vừa lưu là bộ đang áp dụng sau ghi (kể cả khi setAsDefault vừa bật nó lên).
    const isActive = (result.collection as unknown as KpiRuleCollection).activeId === ruleId;
    const licenseReconcile = await this.runReconcileAfterSave(isActive, actor);
    return { ...result, licenseReconcile };
  }

  async deleteRuleSet(
    actor: KpiRulesActor,
    ruleId: string,
    input: { expectedVersion?: number } = {},
  ): Promise<KpiRulesWriteResponse> {
    this.requireRulesManage(actor);
    return this.store.runInTransaction(async (uow) => {
      planDelete(uow.collection, ruleId, input.expectedVersion);
      await uow.deleteRuleSet(ruleId);
      // design 5.3: xóa bộ không đối chiếu — licenseReconcile luôn null.
      return { collection: await uow.readCollection(), licenseReconcile: null };
    });
  }

  /** Khôi phục toàn bộ từ file sao lưu: thay tập quy tắc, ghi lịch sử cho từng bộ. */
  async restoreCollection(
    actor: KpiRulesActor,
    input: Confirmation & { collection: { activeId: string; sets: StoredRuleSet[] }; effectiveFrom?: string },
  ): Promise<KpiRulesWriteResponse> {
    this.requireRulesManage(actor);
    const effectiveFrom = this.resolveEffectiveFrom(input.effectiveFrom);
    const result = await this.store.runInTransaction(async (uow) => {
      const next = planRestore(input.collection);
      for (const entry of next.sets) checkLicense(entry.license);
      const active = next.sets.find(entry => entry.id === next.activeId);
      if (active) await this.checkActivation(actor, uow, active, effectiveFrom, input);
      await uow.replaceAll(next);
      for (const entry of next.sets) {
        await uow.appendHistory({
          ruleId: entry.id,
          version: entry.version ?? 0,
          name: entry.name,
          action: 'restore_collection',
          actor: actor.username,
          rules: entry,
        });
      }
      await this.stampInForceApplyFrom(uow, effectiveFrom);
      await this.recordInForce(uow, { before: uow.collection, effectiveFrom, action: 'restore_collection', actor: actor.username });
      return { collection: await uow.readCollection() };
    });
    // Khôi phục toàn bộ luôn thay bộ đang áp dụng: đối chiếu lại khi tập mới có bộ mặc định.
    const hasActive = Boolean((result.collection as unknown as KpiRuleCollection).activeId);
    const licenseReconcile = await this.runReconcileAfterSave(hasActive, actor);
    return { ...result, licenseReconcile };
  }

  async listHistory(query: { limit: number; ruleId?: string }): Promise<RuleHistoryEntry[]> {
    if (typeof this.store.listHistory !== 'function') {
      throw new KpiRulesHttpError(501, 'persistence_unsupported', 'Chế độ lưu dự phòng (SQLite) chưa lưu lịch sử quy tắc.');
    }
    return this.store.listHistory(query);
  }

  private requireRulesManage(actor: KpiRulesActor): void {
    if (!canManageKpiRules(actor)) {
      throw new KpiRulesHttpError(403, 'forbidden', 'Bạn không có quyền quản lý bộ quy tắc KPI.');
    }
  }
}

function summarizeCollection(collection: KpiRuleCollection): KpiRulesListResponse {
  return {
    ...collection,
    ruleSetCount: collection.sets.length,
  };
}

function buildRuleSetDraft(baseRuleSet: KpiRuleSet, payload: Record<string, unknown>): KpiRuleSet {
  const now = new Date().toISOString();
  const nextName = normalizeText(payload.name);
  if (!nextName) {
    throw new KpiRulesHttpError(400, 'invalid_request', 'Tên bộ quy tắc KPI không được để trống.');
  }

  return {
    ...cloneRuleSet(baseRuleSet),
    id: randomUUID(),
    name: nextName,
    description: readOptionalText(payload.description) ?? baseRuleSet.description,
    applyFrom: normalizeApplyFrom(payload.applyFrom) ?? baseRuleSet.applyFrom,
    updatedAt: now,
    groups: mergeGroups(baseRuleSet.groups, payload.groups),
    license: mergeLicense(baseRuleSet.license, payload.license),
    bonuses: mergeBonuses(baseRuleSet.bonuses, payload.bonuses),
  };
}

function mergeGroups(
  baseGroups: Record<string, KpiRuleGroup>,
  patch: unknown,
): Record<string, KpiRuleGroup> {
  const nextGroups: Record<string, KpiRuleGroup> = {};
  for (const [key, value] of Object.entries(baseGroups)) {
    nextGroups[key] = cloneGroup(value);
  }

  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return nextGroups;
  }

  for (const [rawKey, rawPatch] of Object.entries(patch as Record<string, unknown>)) {
    if (!rawPatch || typeof rawPatch !== 'object' || Array.isArray(rawPatch)) {
      continue;
    }

    const patchRecord = rawPatch as Record<string, unknown>;
    const nextKey = normalizeText(patchRecord.key) || rawKey.trim();
    if (!nextKey) {
      continue;
    }

    const baseGroup = nextGroups[nextKey] ?? {
      key: nextKey,
      title: nextKey,
      description: '',
      codes: [],
      base: 0,
      perItem: 0,
      tierMode: 'per_item',
      tiers: [],
    };

    nextGroups[nextKey] = {
      key: nextKey,
      title: readOptionalText(patchRecord.title) ?? baseGroup.title,
      description:
        Object.prototype.hasOwnProperty.call(patchRecord, 'description')
          ? normalizeText(patchRecord.description)
          : baseGroup.description,
      codes: Array.isArray(patchRecord.codes)
        ? normalizeStringArray(patchRecord.codes).map((entry) => entry.toUpperCase())
        : baseGroup.codes.slice(),
      base: normalizeFiniteNumber(patchRecord.base, baseGroup.base),
      perItem: normalizeFiniteNumber(patchRecord.perItem, baseGroup.perItem),
      tierMode: readOptionalText(patchRecord.tierMode) ?? baseGroup.tierMode,
      tiers: Array.isArray(patchRecord.tiers) ? normalizeTiers(patchRecord.tiers) : cloneTiers(baseGroup.tiers),
    };
  }

  return nextGroups;
}

function mergeLicense(baseLicense: KpiRuleLicense, patch: unknown): KpiRuleLicense {
  const nextLicense = cloneLicense(baseLicense);
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return nextLicense;
  }

  const patchRecord = patch as Record<string, unknown>;
  if ('exceptions' in patchRecord) nextLicense.exceptions = structuredClone(patchRecord.exceptions) as KpiRuleLicense['exceptions'];
  nextLicense.defaultPoints = normalizeFiniteNumber(patchRecord.defaultPoints, nextLicense.defaultPoints);
  if (Array.isArray(patchRecord.codePoints)) {
    nextLicense.codePoints = normalizeCodePoints(patchRecord.codePoints);
  }

  if (patchRecord.exclude && typeof patchRecord.exclude === 'object' && !Array.isArray(patchRecord.exclude)) {
    const excludePatch = patchRecord.exclude as Record<string, unknown>;
    if (Array.isArray(excludePatch.codes)) {
      nextLicense.exclude.codes = normalizeStringArray(excludePatch.codes).map((entry) => entry.toUpperCase());
    }
    if (Array.isArray(excludePatch.agencies)) {
      nextLicense.exclude.agencies = normalizeAgencyExclusions(excludePatch.agencies);
    }
  }

  return nextLicense;
}

function mergeBonuses(baseBonuses: KpiRuleBonuses, patch: unknown): KpiRuleBonuses {
  const nextBonuses = cloneBonuses(baseBonuses);
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return nextBonuses;
  }

  const patchRecord = patch as Record<string, unknown>;
  if (patchRecord.co && typeof patchRecord.co === 'object' && !Array.isArray(patchRecord.co)) {
    const coPatch = patchRecord.co as Record<string, unknown>;
    if (typeof coPatch.enabled === 'boolean') {
      nextBonuses.co.enabled = coPatch.enabled;
    }
    nextBonuses.co.label = readOptionalText(coPatch.label) ?? nextBonuses.co.label;
    nextBonuses.co.points = normalizeFiniteNumber(coPatch.points, nextBonuses.co.points);
    nextBonuses.co.perLine = normalizeFiniteNumber(coPatch.perLine, nextBonuses.co.perLine);
  }

  return nextBonuses;
}

function cloneRuleSet(ruleSet: KpiRuleSet): KpiRuleSet {
  return JSON.parse(JSON.stringify(ruleSet)) as KpiRuleSet;
}

function cloneGroup(group: KpiRuleGroup): KpiRuleGroup {
  return {
    ...group,
    codes: group.codes.slice(),
    tiers: cloneTiers(group.tiers),
  };
}

function cloneTiers(tiers: readonly KpiRuleTier[]): KpiRuleTier[] {
  return tiers.map((entry) => ({ ...entry }));
}

function cloneLicense(license: KpiRuleLicense): KpiRuleLicense {
  return {
    defaultPoints: license.defaultPoints,
    ...(license.exceptions ? { exceptions: structuredClone(license.exceptions) } : {}),
    codePoints: license.codePoints.map((entry) => ({ ...entry })),
    exclude: {
      codes: license.exclude.codes.slice(),
      agencies: license.exclude.agencies.map((entry) => ({
        agency: entry.agency,
        ...(entry.taxCode ? { taxCode: entry.taxCode } : {}),
        codes: entry.codes.slice(),
      })),
    },
  };
}

function cloneBonuses(bonuses: KpiRuleBonuses): KpiRuleBonuses {
  return {
    co: {
      ...bonuses.co,
    },
    channel: {
      ...bonuses.channel,
    },
  };
}

function normalizeTiers(input: readonly unknown[]): KpiRuleTier[] {
  return input
    .map((entry) => normalizeTier(entry))
    .filter((entry): entry is KpiRuleTier => Boolean(entry));
}

function normalizeTier(input: unknown): KpiRuleTier | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return null;
  }

  const record = input as Record<string, unknown>;
  return {
    minItems: normalizeFiniteNumber(record.minItems, 0),
    points: normalizeFiniteNumber(record.points, 0),
  };
}

function normalizeCodePoints(input: readonly unknown[]): KpiLicenseCodePoint[] {
  return input
    .map((entry) => normalizeCodePoint(entry))
    .filter((entry): entry is KpiLicenseCodePoint => Boolean(entry));
}

function normalizeCodePoint(input: unknown): KpiLicenseCodePoint | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return null;
  }

  const record = input as Record<string, unknown>;
  const code = normalizeText(record.code).toUpperCase();
  if (!code) {
    return null;
  }

  return {
    code,
    points: normalizeFiniteNumber(record.points, 0),
  };
}

function normalizeAgencyExclusions(input: readonly unknown[]): KpiLicenseAgencyExclusion[] {
  return input
    .map((entry) => normalizeAgencyExclusion(entry))
    .filter((entry): entry is KpiLicenseAgencyExclusion => Boolean(entry));
}

function normalizeAgencyExclusion(input: unknown): KpiLicenseAgencyExclusion | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return null;
  }

  const record = input as Record<string, unknown>;
  const agency = normalizeText(record.agency);
  if (!agency) {
    return null;
  }

  return {
    agency,
    ...(record.taxCode ? { taxCode: normalizeText(record.taxCode) } : {}),
    codes: Array.isArray(record.codes)
      ? normalizeStringArray(record.codes).map((entry) => entry.toUpperCase())
      : [],
  };
}

function normalizeApplyFrom(value: unknown): string | null {
  const normalized = toIsoDate(value);
  return normalized ? `${normalized}T00:00:00.000Z` : null;
}

function normalizeStringArray(value: readonly unknown[]): string[] {
  return value.map((entry) => normalizeText(entry)).filter(Boolean);
}

function normalizeText(value: unknown): string {
  return `${value ?? ''}`.trim();
}

function readOptionalText(value: unknown): string | null {
  const normalized = normalizeText(value);
  return normalized || null;
}

function normalizeFiniteNumber(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const normalized = Number(value);
  return Number.isFinite(normalized) ? normalized : fallback;
}
