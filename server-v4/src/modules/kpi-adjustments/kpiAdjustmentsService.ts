import { randomUUID } from 'node:crypto';

import {
  KpiAdjustmentsRepository,
  sanitizeAdjustment,
  summarizeAdjustments,
  type KpiAdjustmentFilters,
  type KpiAdjustmentRecord,
  type KpiAdjustmentSummary,
} from './KpiAdjustmentsRepository.js';
import {
  cloneAdjustmentSettings,
  type KpiAdjustmentActor,
  type KpiAdjustmentSettingsDocument,
  type KpiAdjustmentSoftDeleteResult,
  type KpiAdjustmentStoredRecord,
  type KpiAdjustmentsStore,
} from './kpiAdjustmentsStore.js';
import { toUsernameKey } from '../auth/authShared.js';
import {
  buildDeleteHistoryEntry,
  buildStatusChangeRecord,
  createAdjustmentHistoryEntry,
  withHistoryTs,
} from './kpiAdjustmentStatusChange.js';
import {
  decideSlipStatus,
  declarationFacts,
  conflictsWithServiceSlip,
  duplicateServiceSlipError,
  resolveSlipFields,
  resolveSlipOptionKey,
  slipCapabilities,
  viewerKindOf,
  type SlipFields,
  type SlipIntent,
} from './slipRules.js';
import {
  buildDefaultSlipCatalog,
  diffSlipCatalog,
  normalizeSlipCatalog,
  onlyMagnitudeChanges,
  restoreSlipCatalog,
  slipFullLabel,
  slipTypeOf,
  validateSlipCatalog,
  SlipCatalogValidationError,
  mergeTypeAliasesOnRename,
} from '../../../../packages/domain/src/slipCatalog.js';
import { GRADE_CATEGORIES, slipOptionKeyOf } from '../../../../packages/domain/src/slipPoints.js';
import { findResolvedSlipOption } from './slipCatalogBridge.js';
import { SLIP_CATALOG_INIT_NOTE } from './slipCatalogStoreShared.js';
import { buildSlipInbox, buildSlipPage, lookupDeclarations } from './slipViews.js';
import { planGradeEntries, planImportRows } from './slipImport.js';
import {
  kpiPointsForLookupRow,
  sumDeclarationPointsForReferences,
  type SlipKpiRuleInputs,
} from './slipDeclarationPoints.js';
import { buildTeamTimeline } from '../../../../packages/domain/src/teamTimeline.js';
import { vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import { normalizeName } from '../../../../packages/domain/src/reportingLegacySupport.js';

export type KpiAdjustmentsListQuery = KpiAdjustmentFilters & {
  limit?: number;
};

export type KpiAdjustmentsListResponse = {
  total: number;
  items: KpiAdjustmentRecord[];
  summary: KpiAdjustmentSummary;
};

export { KpiAdjustmentsHttpError } from './kpiAdjustmentsHttpError.js';
import { KpiAdjustmentsHttpError } from './kpiAdjustmentsHttpError.js';
import { addServiceCustomer, customerDirectory, customerHistory, loadCustomers, snapshotFields } from './serviceCustomers.js';

// Nguồn đọc phục vụ luật ghi phiếu (design 3.5): trang Tổ đội, tờ khai và đồng hồ.
// Test tiêm đồng hồ cố định qua now().
export type SlipReaders = {
  readRoster(): Promise<unknown>;
  readDeclarations(): Promise<unknown[]>;
  readKpiRuleCollection?(): Promise<unknown>;
  now?(): Date;
};

type CompanyIndex = Map<string, ReturnType<typeof declarationFacts>>;

// Nhập Excel dùng chung chỉ mục theo 11 số đầu (sameDeclaration), kể cả tờ đã xóa mềm.
function indexCompanies(declarations: unknown[], references: string[]): CompanyIndex {
  const wanted = new Set(references.map(ref => ref.slice(0, 11)));
  const index: CompanyIndex = new Map();
  for (const raw of declarations) {
    if (!wanted.size) break;
    if (!raw || typeof raw !== 'object') continue;
    const facts = declarationFacts(raw as Record<string, unknown>);
    const key = facts.soTk.slice(0, 11);
    if (wanted.delete(key)) index.set(key, facts);
  }
  return index;
}

export class KpiAdjustmentsService {
  constructor(
    private readonly repository: KpiAdjustmentsRepository,
    private readonly store: KpiAdjustmentsStore,
    private readonly readers: SlipReaders,
  ) {}

  readCustomers(actor: KpiAdjustmentActor, date: unknown = vietnamYmd(this.now())) {
    return customerDirectory(this.store, actor, date);
  }

  addCustomer(actor: KpiAdjustmentActor, input: { taxCode: string; name: string }) {
    return addServiceCustomer(this.store, actor, input);
  }

  async listAdjustments(query: KpiAdjustmentsListQuery = {}): Promise<KpiAdjustmentsListResponse> {
    const matches = await this.repository.listAdjustments(query);
    const limit = Number.isFinite(query.limit) && query.limit && query.limit > 0 ? Math.floor(query.limit) : null;

    return {
      total: matches.length,
      items: limit ? matches.slice(0, limit) : matches,
      summary: summarizeAdjustments(matches),
    };
  }

  // Trang Điểm cộng trừ đọc theo tháng (design 4.1): rows đã sanitize từ repository,
  // ghép roster + settings rồi qua buildSlipPage thuần. actor null = khách (đã qua guard).
  async readPage(actor: KpiAdjustmentActor | null, month?: string) {
    const today = vietnamYmd(this.now());
    const monthKey = typeof month === 'string' && /^\d{4}-\d{2}$/.test(month) ? month : today.slice(0, 7);
    const [rows, roster, settings] = await Promise.all([
      this.repository.listAdjustments({}),
      this.readers.readRoster(),
      this.store.readSettings(),
    ]);
    const catalog = await this.loadCatalog(settings);
    const rowsWithTs = rows.map((row) => ({ ...row, history: withHistoryTs(row.history) }));
    return buildSlipPage({ month: monthKey, today, rows: rowsWithTs, roster, settings, actor, catalog });
  }

  // Hộp thư của chuông thông báo (design 4.2): chỉ cần rows, phân loại theo actor.
  async readInbox(actor: KpiAdjustmentActor) {
    const [rows, settings] = await Promise.all([
      this.repository.listAdjustments({}),
      this.store.readSettings(),
    ]);
    const catalog = await this.loadCatalog(settings);
    const rowsWithTs = rows.map((row) => ({ ...row, history: withHistoryTs(row.history) }));
    return buildSlipInbox({ rows: rowsWithTs, actor, catalog, settings: settings as Record<string, unknown> });
  }

  // Tra cứu tờ khai cho form thêm phiếu (design 4.3): người có quyền thao tác điểm
  // cộng trừ mới được tra; ghép rows sống + roster + tờ khai thô qua hàm thuần.
  async lookupDeclarations(actor: KpiAdjustmentActor, q: string) {
    this.requireSubmitter(actor);
    const [rows, roster, declarations] = await Promise.all([
      this.repository.listAdjustments({}),
      this.readers.readRoster(),
      this.readers.readDeclarations(),
    ]);
    const timeline = buildTeamTimeline(roster);
    const rules = await this.kpiRuleInputs();
    const kpiPointsOf = (facts: ReturnType<typeof declarationFacts>) => {
      const row = (declarations as Record<string, unknown>[]).find(
        (candidate) => declarationFacts(candidate).soTk === facts.soTk,
      );
      return row ? kpiPointsForLookupRow(row as Record<string, unknown>, rules) : 0;
    };
    return lookupDeclarations({
      q,
      declarations: declarations as Record<string, unknown>[],
      rows,
      timeline,
      kpiPointsOf,
    });
  }

  // Chấm điểm cả tổ (design 4.5): chỉ người duyệt. Một dòng hỏng thì không viết gì;
  // hợp lệ thì áp từng hành động của planGradeEntries và đếm kết quả.
  async saveGrades(
    actor: KpiAdjustmentActor,
    body: { month: string; entries: { staffName: string; category: string; grade: number | null; expectedVersion?: number }[] },
  ): Promise<{ created: number; updated: number; deleted: number; unchanged: number }> {
    this.requireApprover(actor);
    const ctx = await this.ruleContext(actor);
    const apply = (store: KpiAdjustmentsStore) => this.applyGradeBatch(actor, body, ctx, store);
    if (typeof this.store.runInTransaction === 'function') {
      return this.store.runInTransaction(apply);
    }
    return apply(this.store);
  }

  private async applyGradeBatch(
    actor: KpiAdjustmentActor,
    body: { month: string; entries: { staffName: string; category: string; grade: number | null; expectedVersion?: number }[] },
    ctx: Awaited<ReturnType<KpiAdjustmentsService['ruleContext']>>,
    store: KpiAdjustmentsStore,
  ): Promise<{ created: number; updated: number; deleted: number; unchanged: number }> {
    const rows = await this.repository.listAdjustments({ month: body.month });
    const conflicts = collectGradeVersionConflicts(body.entries, rows as Record<string, unknown>[], body.month);
    if (conflicts.length > 0) {
      throw new KpiAdjustmentsHttpError(
        409,
        'version_conflict',
        'Một số ô đã được người khác sửa. Đối chiếu hai bản rồi lưu lại.',
        { conflicts },
      );
    }
    const plan = planGradeEntries({
      month: body.month,
      entries: body.entries,
      rows: rows as Record<string, unknown>[],
      settings: ctx.settings,
      catalog: ctx.catalog,
      timeline: ctx.timeline,
      today: ctx.today,
      actor,
    });
    if (!plan.ok) {
      throw new KpiAdjustmentsHttpError(400, 'invalid_request', plan.message);
    }

    const counts = { created: 0, updated: 0, deleted: 0, unchanged: 0 };
    for (const action of plan.actions) {
      if (action.type === 'skip') {
        counts.unchanged += 1;
        continue;
      }
      const nowIso = this.now().toISOString();
      if (action.type === 'create') {
        // Bước 6 của 3.5 cho phiếu chấm điểm: approved ngay, statusDetail ghi đè (4.5).
        const history = [
          createAdjustmentHistoryEntry({ action: 'create', actor: actor.username, detail: '' }),
          createAdjustmentHistoryEntry({ action: 'status.approved', actor: actor.username, detail: 'Chấm điểm cả tổ' }),
        ];
        const record = {
          id: randomUUID(),
          category: action.category,
          month: action.month,
          status: 'approved',
          staffName: action.staffName,
          teamName: action.teamName,
          quantity: 1,
          unitPoints: action.grade,
          totalPoints: action.grade,
          references: [],
          note: '',
          createdAt: nowIso,
          updatedAt: nowIso,
          history,
          createdBy: actor.username,
          updatedBy: actor.username,
          approvedAt: nowIso,
          approvedBy: actor.username,
          version: 1,
        } as KpiAdjustmentStoredRecord;
        await store.createAdjustment(record);
        counts.created += 1;
      } else if (action.type === 'update') {
        const current = await readExistingFromStore(store, action.id);
        const history = Array.isArray(current.history) ? current.history.slice() : [];
        history.push(createAdjustmentHistoryEntry({ action: 'update', actor: actor.username, detail: 'Chấm điểm cả tổ' }));
        if (action.wasPending) {
          history.push(createAdjustmentHistoryEntry({ action: 'status.approved', actor: actor.username, detail: 'Chấm điểm cả tổ' }));
        }
        const record = {
          ...current,
          status: 'approved',
          quantity: 1,
          unitPoints: action.grade,
          totalPoints: action.grade,
          updatedAt: nowIso,
          updatedBy: actor.username,
          approvedAt: action.wasPending ? nowIso : current.approvedAt,
          approvedBy: action.wasPending ? actor.username : current.approvedBy,
          history,
          version: (current.version ?? 1) + 1,
        } as KpiAdjustmentStoredRecord;
        try {
          await store.updateAdjustment(record);
        } catch (error) {
          throw toVersionConflict(error);
        }
        counts.updated += 1;
      } else {
        const current = await readExistingFromStore(store, action.id);
        try {
          await store.softDeleteAdjustment({
            id: current.id,
            actor: actor.username,
            deletedAt: nowIso,
            expectedVersion: current.version ?? 1,
            historyEntry: buildDeleteHistoryEntry(actor.username, nowIso),
          });
        } catch (error) {
          throw toVersionConflict(error);
        }
        counts.deleted += 1;
      }
    }
    return counts;
  }

  async readSettings(actor: KpiAdjustmentActor): Promise<KpiAdjustmentSettingsDocument> {
    this.requireSubmitter(actor);
    return this.store.readSettings();
  }

  async updateSettings(
    actor: KpiAdjustmentActor,
    patch: Record<string, unknown>,
  ): Promise<KpiAdjustmentSettingsDocument> {
    this.requireApprover(actor);
    const hasCategoryPatch =
      patch.categories && typeof patch.categories === 'object' && !Array.isArray(patch.categories)
        ? Object.keys(patch.categories as Record<string, unknown>).length > 0
        : false;
    if (hasCategoryPatch && (await this.store.hasSlipCatalogDocument())) {
      throw new KpiAdjustmentsHttpError(
        410,
        'settings_categories_moved',
        'Mức điểm nay sửa ở Danh mục loại phiếu.',
      );
    }
    const current = await this.store.readSettings();
    const next = mergeSettingsPatch(current, patch, actor.username);
    return this.store.writeSettings(next);
  }

  private now(): Date {
    return this.readers.now ? this.readers.now() : new Date();
  }

  private async ruleContext(actor: KpiAdjustmentActor) {
    // SQLite dự phòng: không mở hai kết nối song song vào cùng file (tránh SQLITE_BUSY).
    const settings = await this.store.readSettings();
    const catalog = await this.loadCatalog(settings);
    const timeline = buildTeamTimeline(await this.readers.readRoster());
    const today = vietnamYmd(this.now());
    return { actor, settings, timeline, today, catalog };
  }

  private async loadCatalog(presetSettings?: KpiAdjustmentSettingsDocument) {
    if (await this.store.hasSlipCatalogDocument()) {
      const raw = await this.store.readSlipCatalogDocument();
      return normalizeSlipCatalog(raw);
    }
    const settings = presetSettings ?? (await this.store.readSettings());
    const catalog = buildDefaultSlipCatalog({ categories: settings.categories });
    const savedAt = this.now().toISOString();
    const normalized = normalizeSlipCatalog({
      ...catalog,
      version: 1,
      savedAt,
      savedBy: 'Hệ thống',
    });
    await this.store.saveSlipCatalogDocument({
      catalog: normalized as unknown as Record<string, unknown>,
      version: 1,
      savedAt,
      savedBy: 'Hệ thống',
      note: SLIP_CATALOG_INIT_NOTE,
      changes: [],
    });
    return normalized;
  }

  private catalogPermissions(actor: KpiAdjustmentActor | null) {
    const permissions = actor?.permissions ?? {};
    const canManage = Boolean(permissions.adjustManageTypes);
    const canEditPoints = Boolean(permissions.adjustApprove || permissions.adjustManageTypes);
    return { canManage, canEditPoints };
  }

  async readCatalog(actor: KpiAdjustmentActor | null) {
    const catalog = await this.loadCatalog();
    const usage = await this.store.countSlipUsageByOptionKey();
    const types = (catalog.types ?? []).map((type) => ({
      ...type,
      usage: Number(usage[type.key] ?? 0),
    }));
    const perms = this.catalogPermissions(actor);
    return {
      catalog: { ...catalog, types },
      canManage: perms.canManage,
      canEditPoints: perms.canEditPoints,
    };
  }

  async listCatalogVersions(actor: KpiAdjustmentActor | null) {
    await this.loadCatalog();
    const versions = await this.store.listSlipCatalogVersions();
    return { versions };
  }

  async readCatalogVersionDetail(_actor: KpiAdjustmentActor | null, version: number) {
    const detail = await this.store.readSlipCatalogVersion(version);
    if (!detail) {
      throw new KpiAdjustmentsHttpError(404, 'not_found', 'Không tìm thấy phiên bản danh mục.');
    }
    return detail;
  }

  async saveCatalog(
    actor: KpiAdjustmentActor,
    body: { baseVersion: number; groups: unknown[]; types: unknown[]; note?: string },
  ) {
    const current = await this.loadCatalog();
    if (body.baseVersion !== current.version) {
      throw new KpiAdjustmentsHttpError(
        409,
        'catalog_conflict',
        'Danh mục vừa được người khác lưu. Hãy tải lại để xem bản mới nhất.',
      );
    }
    const after = normalizeSlipCatalog({
      version: current.version,
      savedAt: current.savedAt,
      savedBy: current.savedBy,
      groups: body.groups,
      types: body.types,
    });
    const changes = diffSlipCatalog(current, after);
    if (!changes.length) {
      throw new KpiAdjustmentsHttpError(400, 'no_changes', 'Không có thay đổi để lưu.');
    }
    const canManage = Boolean(actor.permissions.adjustManageTypes);
    const canApproveOnly =
      Boolean(actor.permissions.adjustApprove) && !canManage && onlyMagnitudeChanges(changes);
    if (!canManage && !canApproveOnly) {
      throw new KpiAdjustmentsHttpError(
        403,
        'forbidden_manage',
        'Bạn không có quyền quản lý danh mục phiếu điểm.',
      );
    }
    const usage = await this.store.countSlipUsageByOptionKey();
    try {
      validateSlipCatalog(current, after, { usageByKey: usage });
    } catch (error) {
      if (error instanceof SlipCatalogValidationError) {
        throw new KpiAdjustmentsHttpError(400, error.code, error.message);
      }
      throw error;
    }
    const note = `${body.note ?? ''}`.trim().slice(0, 200);
    const savedAt = this.now().toISOString();
    const nextVersion = current.version + 1;
    const mergedTypes = after.types.map((type) => {
      const beforeType = slipTypeOf(current, type.key);
      if (beforeType && beforeType.name !== type.name) {
        const oldLabel = slipFullLabel(current, beforeType);
        return mergeTypeAliasesOnRename(type, oldLabel);
      }
      return type;
    });
    const nextCatalog = normalizeSlipCatalog({
      ...after,
      types: mergedTypes,
      version: nextVersion,
      savedAt,
      savedBy: actor.name || actor.username,
    });
    await this.store.saveSlipCatalogDocument({
      catalog: nextCatalog as unknown as Record<string, unknown>,
      version: nextVersion,
      savedAt,
      savedBy: actor.name || actor.username,
      note,
      changes,
    });
    const usageAfter = await this.store.countSlipUsageByOptionKey();
    return {
      catalog: {
        ...nextCatalog,
        types: nextCatalog.types.map((type) => ({ ...type, usage: Number(usageAfter[type.key] ?? 0) })),
      },
      version: {
        version: nextVersion,
        savedAt,
        savedBy: actor.name || actor.username,
        note,
        changes,
      },
    };
  }

  async restoreCatalogVersion(
    actor: KpiAdjustmentActor,
    version: number,
    body: { baseVersion: number; note?: string },
  ) {
    if (!actor.permissions.adjustManageTypes) {
      throw new KpiAdjustmentsHttpError(
        403,
        'forbidden_manage',
        'Bạn không có quyền quản lý danh mục phiếu điểm.',
      );
    }
    const current = await this.loadCatalog();
    if (body.baseVersion !== current.version) {
      throw new KpiAdjustmentsHttpError(
        409,
        'catalog_conflict',
        'Danh mục vừa được người khác lưu. Hãy tải lại để xem bản mới nhất.',
      );
    }
    const snapshot = await this.store.readSlipCatalogSnapshot(version);
    if (!snapshot) {
      throw new KpiAdjustmentsHttpError(404, 'not_found', 'Không tìm thấy phiên bản danh mục.');
    }
    const usage = await this.store.countSlipUsageByOptionKey();
    const restored = restoreSlipCatalog(current, normalizeSlipCatalog(snapshot), { usageByKey: usage });
    const changes = [`Khôi phục phiên bản v${version}`, ...diffSlipCatalog(current, restored)];
    const note = `${body.note ?? ''}`.trim().slice(0, 200);
    const savedAt = this.now().toISOString();
    const nextVersion = current.version + 1;
    try {
      validateSlipCatalog(current, restored, { usageByKey: usage });
    } catch (error) {
      if (error instanceof SlipCatalogValidationError) {
        throw new KpiAdjustmentsHttpError(400, error.code, error.message);
      }
      throw error;
    }
    const nextCatalog = normalizeSlipCatalog({
      ...restored,
      version: nextVersion,
      savedAt,
      savedBy: actor.name || actor.username,
    });
    await this.store.saveSlipCatalogDocument({
      catalog: nextCatalog as unknown as Record<string, unknown>,
      version: nextVersion,
      savedAt,
      savedBy: actor.name || actor.username,
      note,
      changes,
    });
    const usageAfter = await this.store.countSlipUsageByOptionKey();
    return {
      catalog: {
        ...nextCatalog,
        types: nextCatalog.types.map((type) => ({ ...type, usage: Number(usageAfter[type.key] ?? 0) })),
      },
      version: {
        version: nextVersion,
        savedAt,
        savedBy: actor.name || actor.username,
        note,
        changes,
      },
    };
  }

  private async kpiRuleInputs(): Promise<SlipKpiRuleInputs> {
    const raw = this.readers.readKpiRuleCollection ? await this.readers.readKpiRuleCollection() : null;
    const collection = raw && typeof raw === 'object' ? raw : {};
    const timeline = Array.isArray((collection as { timeline?: unknown }).timeline)
      ? ((collection as { timeline: SlipKpiRuleInputs['timeline'] }).timeline)
      : [];
    return { timeline, ruleCollection: collection };
  }

  private async slipContextForIntent(
    base: Awaited<ReturnType<KpiAdjustmentsService['ruleContext']>>,
    intent: SlipIntent,
  ) {
    const optionKey = resolveSlipOptionKey(intent);
    const customers = intent.customerId ? await loadCustomers(this.store) : undefined;
    const references = Array.isArray(intent.references) ? intent.references : [];
    if (optionKey !== 'cancel_staff' || references.length === 0) {
      return { ...base, customers, declarationPoints: optionKey === 'cancel_staff' ? 0 : null };
    }
    const declarations = (await this.readers.readDeclarations()) as Record<string, unknown>[];
    const rules = await this.kpiRuleInputs();
    const declarationPoints = sumDeclarationPointsForReferences(optionKey, references, declarations, rules);
    return { ...base, customers, declarationPoints };
  }

  private declarationPointsForImport(optionKey: string, references: string[], declarations: Record<string, unknown>[], rules: SlipKpiRuleInputs) {
    return sumDeclarationPointsForReferences(optionKey, references, declarations, rules);
  }

  // Bước 3 của design 3.5: phiếu chấm điểm — một người, một tháng, một loại chỉ một phiếu sống.
  private async assertNoDuplicateGrade(fields: { optionKey: string; category: string; month: string; staffName: string }, skipId?: string) {
    if (!GRADE_CATEGORIES.includes(fields.category)) return;
    const rows = await this.repository.listAdjustments({ month: fields.month });
    const duplicated = rows.some(
      (row) =>
        row.id !== skipId &&
        row.category === fields.category &&
        row.status !== 'rejected' &&
        normalizeName(row.staffName) === normalizeName(fields.staffName),
    );
    if (duplicated) {
      const catalog = await this.loadCatalog();
      const option = findResolvedSlipOption(fields.optionKey, catalog, undefined);
      const fullLabel = option?.fullLabel ?? fields.category;
      const [year, month] = fields.month.split('-');
      throw new KpiAdjustmentsHttpError(
        409,
        'duplicate_grade',
        `${fields.staffName} đã có phiếu "${fullLabel}" của tháng ${month}/${year}. Mở phiếu đó để sửa.`,
      );
    }
  }

  // Phiếu cũ dùng số đầu tiên. Phiếu dịch vụ hiển thị từng doanh nghiệp, không gán
  // MST của tờ đầu cho tất cả các tờ khi có nhiều khách hoặc thiếu một số tờ.
  private async snapshotCompany(
    fields: SlipFields, existingIndex?: CompanyIndex,
  ): Promise<{ companyName?: string; taxCode?: string }> {
    const references = fields.customerId ? fields.references : fields.references.slice(0, 1);
    if (!references.length) return {};
    const index = existingIndex ?? indexCompanies(await this.readers.readDeclarations(), references);
    const matches = references.map(ref => index.get(ref.slice(0, 11)));
    const names = new Set(matches.map(row => row?.company).filter(Boolean));
    const codes = new Set(matches.map(row => row?.mst));
    return { companyName: [...names].join(' / ') || undefined, taxCode: codes.size === 1 ? matches[0]?.mst || undefined : undefined };
  }

  // Phan dung phieu dung chung cho createAdjustment va commitImport (design 3.5 buoc 6):
  // quyet dinh trang thai theo 3.3 roi ghi mot phieu moi vao kho.
  private async insertNewAdjustment(
    actor: KpiAdjustmentActor,
    fields: SlipFields,
    autoApprove: { enabled: boolean; updatedBy: string | null; note: string | null },
    createDetail: string,
    companyIndex?: CompanyIndex,
  ): Promise<KpiAdjustmentRecord> {
    const kind = viewerKindOf(actor);
    const decision = decideSlipStatus({
      kind: kind === 'approver' ? 'approver' : 'submitter',
      isCreate: true,
      currentStatus: null,
      actorUsername: actor.username,
      autoApprove,
    });

    const company = await this.snapshotCompany(fields, companyIndex);
    const nowIso = this.now().toISOString();
    const history = [
      createAdjustmentHistoryEntry({ action: 'create', actor: actor.username, detail: customerHistory(fields, createDetail) }),
    ];
    if (decision.status === 'approved') {
      history.push(
        createAdjustmentHistoryEntry({ action: 'status.approved', actor: decision.statusActor, detail: decision.statusDetail }),
      );
    }

    const record: KpiAdjustmentStoredRecord = {
      id: randomUUID(),
      ...snapshotFields(fields),
      category: fields.category,
      month: fields.month,
      status: decision.status,
      staffName: fields.staffName,
      teamName: fields.teamName,
      quantity: fields.quantity,
      unitPoints: fields.unitPoints,
      totalPoints: fields.totalPoints,
      references: fields.references,
      note: fields.note,
      createdAt: nowIso,
      updatedAt: nowIso,
      history,
      mode: fields.mode,
      licenseCode: fields.licenseCode,
      companyName: company.companyName,
      taxCode: company.taxCode,
      extraQuantity: fields.extraQuantity,
      extraUnitPoints: fields.extraUnitPoints,
      declarationPoints: fields.declarationPoints ?? null,
      createdBy: actor.username,
      updatedBy: actor.username,
      approvedAt: decision.status === 'approved' ? nowIso : undefined,
      approvedBy: decision.status === 'approved' ? decision.statusActor : undefined,
      rejectedAt: undefined,
      rejectedBy: undefined,
      version: 1,
    } as KpiAdjustmentStoredRecord;

    const stored = await this.store.createAdjustment(record);
    return toOutputRecord(stored);
  }

  private async assertNoDuplicateService(fields: SlipFields, skipId?: string) {
    if (!fields.customerId) return;
    const existing = await this.repository.listAdjustments({ month: fields.month });
    if (existing.some(row => row.id !== skipId && conflictsWithServiceSlip(row,fields))) throw duplicateServiceSlipError();
  }

  async createAdjustment(
    actor: KpiAdjustmentActor,
    payload: Record<string, unknown>,
  ): Promise<KpiAdjustmentRecord> {
    const ctx = await this.slipContextForIntent(await this.ruleContext(actor), payload as SlipIntent);
    const fields = resolveSlipFields(payload as SlipIntent, ctx);
    await this.assertNoDuplicateGrade(fields);
    await this.assertNoDuplicateService(fields);
    return this.insertNewAdjustment(actor, fields, ctx.settings.autoApprove, fields.note);
  }

  // Nhap tu Excel (design 4.6): preview chi lap ke hoach, commit lap lai ke hoach roi
  // tao cac dong hop le qua dung duong tao phieu. Qua 500 dong: khong lam gi ca.
  private async planImport(
    actor: KpiAdjustmentActor,
    rows: Record<string, unknown>[],
  ) {
    this.requireSubmitter(actor);
    if (rows.length > 500) {
      throw new KpiAdjustmentsHttpError(400, 'invalid_request', 'File có quá 500 dòng. Tách thành nhiều file rồi nhập lại.');
    }
    const ctx = await this.ruleContext(actor);
    const existing = await this.repository.listAdjustments({});
    const declarations = rows.some(row => String(row.declarations ?? '').trim())
      ? (await this.readers.readDeclarations()) as Record<string, unknown>[]
      : [];
    const rules = await this.kpiRuleInputs();
    const plan = planImportRows({
      rows,
      customers: rows.some(row => row.customerId) ? await loadCustomers(this.store) : undefined,
      existing: existing as Record<string, unknown>[],
      settings: ctx.settings,
      catalog: ctx.catalog,
      timeline: ctx.timeline,
      today: ctx.today,
      actor,
      declarationPointsFor: (optionKey, references) =>
        this.declarationPointsForImport(optionKey, references, declarations, rules),
    });
    return { ctx, plan, declarations };
  }

  async previewImport(
    actor: KpiAdjustmentActor,
    body: { rows: Record<string, unknown>[] },
  ): Promise<{ rows: unknown[]; valid: number; invalid: number }> {
    const rows = Array.isArray(body?.rows) ? body.rows : [];
    const { plan } = await this.planImport(actor, rows);
    return plan;
  }

  async commitImport(
    actor: KpiAdjustmentActor,
    body: { rows: Record<string, unknown>[] },
  ): Promise<{ created: number; skipped: { row: number; message: string }[] }> {
    const rows = Array.isArray(body?.rows) ? body.rows : [];
    const { ctx, plan, declarations } = await this.planImport(actor, rows);
    const companyIndex = indexCompanies(declarations, plan.rows.flatMap(row =>
      Array.isArray(row.fields?.references) ? row.fields.references as string[] : []));
    let created = 0;
    const skipped: { row: number; message: string }[] = [];
    for (const planned of plan.rows) {
      if (!planned.ok || !planned.fields) {
        skipped.push({ row: planned.row, message: planned.message });
        continue;
      }
      const note = typeof planned.fields.note === 'string' ? planned.fields.note : '';
      const detail = note ? `Nhập từ Excel (dòng ${planned.row}). ${note}` : `Nhập từ Excel (dòng ${planned.row})`;
      try {
        await this.insertNewAdjustment(actor, planned.fields as unknown as SlipFields, ctx.settings.autoApprove, detail, companyIndex);
        created += 1;
      } catch (error) {
        if (!(error instanceof KpiAdjustmentsHttpError) || error.code !== 'duplicate_service') throw error;
        skipped.push({ row: planned.row, message:error.message });
      }
    }
    return { created, skipped };
  }

  async updateAdjustment(
    actor: KpiAdjustmentActor,
    adjustmentId: string,
    payload: Record<string, unknown>,
  ): Promise<KpiAdjustmentRecord> {
    const normalizedId = `${adjustmentId ?? ''}`.trim();
    if (!normalizedId) {
      throw new KpiAdjustmentsHttpError(400, 'invalid_request', 'Thiếu mã phiếu điểm cần cập nhật.');
    }

    const current = await this.store.readAdjustmentById(normalizedId);
    if (!current) {
      throw new KpiAdjustmentsHttpError(404, 'not_found', 'Không tìm thấy phiếu điểm.');
    }

    assertExpectedVersion(current, payload.expectedVersion);

    // Từ chối theo bảng 3.4. Người duyệt được sửa mọi phiếu qua API (kể cả chờ duyệt,
    // xem ghi chú ở 3.4); người đề xuất chỉ sửa phiếu của mình khi còn chờ duyệt hoặc bị từ chối.
    const kind = viewerKindOf(actor);
    if (kind === 'submitter') {
      const own = isSameUser(current.createdBy, actor.username);
      if (!own) {
        throw new KpiAdjustmentsHttpError(403, 'edit_forbidden', 'Bạn chỉ được sửa phiếu do mình tạo.');
      }
      if (current.status === 'approved') {
        throw new KpiAdjustmentsHttpError(403, 'edit_forbidden', 'Phiếu đã duyệt chỉ người duyệt mới sửa được.');
      }
    }

    // Body là bản vá: trường không gửi giữ giá trị hiện có của phiếu.
    const previousKey =
      slipOptionKeyOf(trimSlipStr(current.category), current.licenseCode) || trimSlipStr(current.category);
    const intent: SlipIntent & { preserveArchivedType?: boolean } = {
      customerId: (payload.customerId ?? current.customerId) as string | undefined,
      beneficiaryTaxCode: (payload.beneficiaryTaxCode ??
        (payload.customerId === '' && payload.serviceDate === '' ? '' : current.beneficiaryTaxCode)) as string | undefined,
      serviceDate: (payload.serviceDate ?? current.serviceDate) as string | undefined,
      optionKey: payload.optionKey as string | undefined,
      category: (payload.category ?? current.category) as string | undefined,
      licenseCode: (payload.licenseCode ?? current.licenseCode) as string | undefined,
      month: (payload.month ?? current.month) as string | undefined,
      staffName: (payload.staffName ?? current.staffName) as string | undefined,
      quantity: (payload.quantity ?? current.quantity) as number | undefined,
      // Phiếu chấm điểm không có cột grade riêng: mức chấm nằm ở unitPoints (design 4.1:
      // "grade: unitPoints for grade slips"). Với phiếu số lượng, grade bị computeSlipPoints bỏ qua.
      grade: (payload.grade ?? current.unitPoints) as number | undefined,
      extraQuantity: (payload.extraQuantity ?? current.extraQuantity) as number | undefined,
      references: (payload.references ?? current.references) as string[] | undefined,
      note: (payload.note ?? current.note) as string | undefined,
      totalPoints: payload.totalPoints as number | undefined,
    };
    const nextKey = resolveSlipOptionKey(intent) || previousKey;
    intent.preserveArchivedType = nextKey === previousKey;

    const ctx = await this.slipContextForIntent(await this.ruleContext(actor), intent);
    const fields = resolveSlipFields(intent, { ...ctx, current });
    await this.assertNoDuplicateGrade(fields, current.id);
    await this.assertNoDuplicateService(fields, current.id);

    const decision = decideSlipStatus({
      kind: kind === 'approver' ? 'approver' : 'submitter',
      isCreate: false,
      currentStatus: current.status,
      actorUsername: actor.username,
      autoApprove: ctx.settings.autoApprove,
    });

    // Công ty: có tờ khai thì chụp lại; body không gửi tờ khai và phiếu vốn không có thì giữ nguyên.
    let companyName: string | undefined;
    let taxCode: string | undefined;
    if (fields.references.length > 0) {
      const company = await this.snapshotCompany(fields);
      companyName = company.companyName;
      taxCode = company.taxCode;
    } else if (payload.references === undefined && (!current.references || current.references.length === 0)) {
      companyName = current.companyName;
      taxCode = current.taxCode;
    }

    const nowIso = this.now().toISOString();
    const history = Array.isArray(current.history) ? current.history.slice() : [];
    const detail = current.customerId && !fields.customerId
      ? 'Bỏ liên kết bên thuê ' + current.customerName + '. ' + fields.note
      : customerHistory(fields, fields.note);
    history.push(createAdjustmentHistoryEntry({ action: 'update', actor: actor.username, detail }));
    if (decision.changed) {
      history.push(
        createAdjustmentHistoryEntry({
          action: `status.${decision.status}`,
          actor: decision.statusActor,
          detail: decision.statusDetail,
        }),
      );
    }

    const becomingApproved = decision.status === 'approved' && decision.changed;
    const record = {
      ...current,
      ...snapshotFields(fields),
      category: fields.category,
      month: fields.month,
      status: decision.status,
      staffName: fields.staffName,
      teamName: fields.teamName,
      quantity: fields.quantity,
      unitPoints: fields.unitPoints,
      totalPoints: fields.totalPoints,
      references: fields.references,
      note: fields.note,
      updatedAt: nowIso,
      history,
      mode: fields.mode,
      licenseCode: fields.licenseCode,
      companyName,
      taxCode,
      extraQuantity: fields.extraQuantity,
      extraUnitPoints: fields.extraUnitPoints,
      declarationPoints: fields.declarationPoints ?? null,
      updatedBy: actor.username,
      approvedAt: becomingApproved ? nowIso : decision.status === 'approved' ? current.approvedAt : undefined,
      approvedBy: becomingApproved ? decision.statusActor : decision.status === 'approved' ? current.approvedBy : undefined,
      rejectedAt: decision.status === 'rejected' ? current.rejectedAt : undefined,
      rejectedBy: decision.status === 'rejected' ? current.rejectedBy : undefined,
      version: (current.version ?? 1) + 1,
    } as KpiAdjustmentStoredRecord;

    try {
      const stored = await this.store.updateAdjustment(record);
      return toOutputRecord(stored);
    } catch (error) {
      throw toVersionConflict(error);
    }
  }

  /** Duyệt hoặc từ chối (KT-01): lý do lưu trong lịch sử, ghi chú của người tạo giữ nguyên (QĐ-04). */
  async changeStatus(
    actor: KpiAdjustmentActor,
    adjustmentId: string,
    input: { status: 'approved' | 'rejected'; reason?: string; expectedVersion?: number },
  ): Promise<KpiAdjustmentRecord> {
    if (!actor.permissions.adjustApprove) {
      throw new KpiAdjustmentsHttpError(403, 'forbidden', 'Bạn không có quyền duyệt phiếu điểm.');
    }
    const current = await this.readExisting(adjustmentId);
    // Kiểm quyền trước, kiểm phiên bản sau: người tạo tự duyệt luôn nhận 403, kể cả khi gửi phiên bản cũ.
    if (isSameUser(current.createdBy, actor.username)) {
      throw new KpiAdjustmentsHttpError(403, 'self_approval_forbidden', 'Bạn không thể tự duyệt phiếu do mình tạo.');
    }
    if (input.status === 'rejected' && !normalizeText(input.reason)) {
      throw new KpiAdjustmentsHttpError(400, 'reason_required', 'Nhập lý do từ chối để người tạo biết cần sửa gì.');
    }
    assertExpectedVersion(current, input.expectedVersion);
    if (current.status === input.status) {
      return toOutputRecord(current);
    }

    const record = buildStatusChangeRecord(current, {
      status: input.status,
      reason: normalizeText(input.reason),
      actor: actor.username,
      now: new Date().toISOString(),
    });
    try {
      return toOutputRecord(await this.store.updateAdjustment(record));
    } catch (error) {
      throw toVersionConflict(error);
    }
  }

  /** Xóa mềm: quyền xóa theo bảng 3.4 (người duyệt xóa mọi phiếu; người tạo xóa phiếu của mình khi chờ duyệt hoặc bị từ chối). */
  async deleteAdjustment(
    actor: KpiAdjustmentActor,
    adjustmentId: string,
    input: { expectedVersion?: number } = {},
  ): Promise<KpiAdjustmentSoftDeleteResult> {
    const current = await this.readExisting(adjustmentId);
    if (!slipCapabilities(current, actor).delete) {
      throw new KpiAdjustmentsHttpError(403, 'delete_forbidden', 'Bạn chỉ được xóa phiếu do mình tạo khi phiếu còn chờ duyệt hoặc bị từ chối.');
    }
    assertExpectedVersion(current, input.expectedVersion);

    const now = new Date().toISOString();
    try {
      return await this.store.softDeleteAdjustment({
        id: current.id,
        actor: actor.username,
        deletedAt: now,
        expectedVersion: current.version ?? 1,
        historyEntry: buildDeleteHistoryEntry(actor.username, now),
      });
    } catch (error) {
      throw toVersionConflict(error);
    }
  }

  private async readExisting(adjustmentId: string): Promise<KpiAdjustmentStoredRecord> {
    const normalizedId = `${adjustmentId ?? ''}`.trim();
    if (!normalizedId) {
      throw new KpiAdjustmentsHttpError(400, 'invalid_request', 'Thiếu mã phiếu điểm cần cập nhật.');
    }
    const current = await this.store.readAdjustmentById(normalizedId);
    if (!current) {
      throw new KpiAdjustmentsHttpError(404, 'not_found', 'Không tìm thấy phiếu điểm.');
    }
    return current;
  }

  private requireSubmitter(actor: KpiAdjustmentActor): void {
    if (!actor.permissions.adjustSubmit && !actor.permissions.adjustApprove) {
      throw new KpiAdjustmentsHttpError(403, 'forbidden', 'Bạn không có quyền thao tác phiếu điểm.');
    }
  }

  private requireApprover(actor: KpiAdjustmentActor): void {
    if (!actor.permissions.adjustApprove) {
      throw new KpiAdjustmentsHttpError(403, 'forbidden', 'Bạn không có quyền cấu hình hoặc duyệt phiếu điểm.');
    }
  }
}

function mergeSettingsPatch(
  current: KpiAdjustmentSettingsDocument,
  patch: Record<string, unknown>,
  actor: string,
): KpiAdjustmentSettingsDocument {
  const next = cloneAdjustmentSettings(current);
  const timestamp = new Date().toISOString();
  const patchCategories =
    patch.categories && typeof patch.categories === 'object' && !Array.isArray(patch.categories)
      ? (patch.categories as Record<string, unknown>)
      : {};

  for (const [category, value] of Object.entries(patchCategories)) {
    const categoryKey = normalizeText(category);
    if (!categoryKey || !value || typeof value !== 'object' || Array.isArray(value)) {
      continue;
    }

    const currentCategory = next.categories[categoryKey] ? { ...next.categories[categoryKey] } : {};
    applyObjectPatch(currentCategory, value as Record<string, unknown>);

    if (Object.keys(currentCategory).length > 0) {
      next.categories[categoryKey] = currentCategory;
    } else {
      delete next.categories[categoryKey];
    }
  }

  if (patch.autoApprove && typeof patch.autoApprove === 'object' && !Array.isArray(patch.autoApprove)) {
    const autoPatch = patch.autoApprove as Record<string, unknown>;
    if (Object.prototype.hasOwnProperty.call(autoPatch, 'enabled')) {
      next.autoApprove.enabled = autoPatch.enabled === true;
      next.autoApprove.updatedAt = timestamp;
      next.autoApprove.updatedBy = actor;
    }
    if (Object.prototype.hasOwnProperty.call(autoPatch, 'note')) {
      next.autoApprove.note = normalizeNullableText(autoPatch.note);
      next.autoApprove.updatedAt = timestamp;
      next.autoApprove.updatedBy = actor;
    }
  }

  next.updatedAt = timestamp;
  next.updatedBy = actor;
  return next;
}

function applyObjectPatch(target: Record<string, unknown>, patch: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(patch)) {
    const field = normalizeText(key);
    if (!field) {
      continue;
    }

    if (value === null) {
      delete target[field];
      continue;
    }

    if (Array.isArray(value)) {
      target[field] = value.slice();
      continue;
    }

    if (value && typeof value === 'object') {
      const nested = target[field] && typeof target[field] === 'object' && !Array.isArray(target[field])
        ? { ...(target[field] as Record<string, unknown>) }
        : {};
      applyObjectPatch(nested, value as Record<string, unknown>);
      if (Object.keys(nested).length > 0) {
        target[field] = nested;
      } else {
        delete target[field];
      }
      continue;
    }

    target[field] = value;
  }
}

const VERSION_CONFLICT_MESSAGE = 'Phiếu điểm đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.';

function toVersionConflict(error: unknown): unknown {
  return error instanceof Error && error.message === 'version_conflict'
    ? new KpiAdjustmentsHttpError(409, 'version_conflict', VERSION_CONFLICT_MESSAGE)
    : error;
}

function assertExpectedVersion(current: KpiAdjustmentStoredRecord, expected: unknown): void {
  if (expected === undefined || expected === null || expected === '') {
    return;
  }
  if (Number(expected) !== (current.version ?? 1)) {
    throw new KpiAdjustmentsHttpError(409, 'version_conflict', VERSION_CONFLICT_MESSAGE);
  }
}

type GradeConflict = {
  staffName: string;
  category: string;
  expectedVersion: number;
  currentVersion: number;
  currentGrade: number | null;
  yourGrade: number | null;
};

function collectGradeVersionConflicts(
  entries: { staffName: string; category: string; grade: number | null; expectedVersion?: number }[],
  rows: Record<string, unknown>[],
  month: string,
): GradeConflict[] {
  const conflicts: GradeConflict[] = [];
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (entry.expectedVersion === undefined || entry.expectedVersion === null) continue;
    const expectedVersion = Number(entry.expectedVersion);
    if (!Number.isFinite(expectedVersion)) continue;
    const live = rows.find(
      (row) =>
        row.category === entry.category &&
        row.month === month &&
        row.status !== 'rejected' &&
        !row.deletedAt &&
        normalizeName(typeof row.staffName === 'string' ? row.staffName : '') === normalizeName(entry.staffName),
    );
    const currentVersion = live ? Number(live.version ?? 1) : 0;
    if (currentVersion === expectedVersion) continue;
    conflicts.push({
      staffName: entry.staffName,
      category: entry.category,
      expectedVersion,
      currentVersion,
      currentGrade: live && typeof live.totalPoints === 'number' ? live.totalPoints : live ? Number(live.unitPoints) : null,
      yourGrade: entry.grade,
    });
  }
  return conflicts;
}

async function readExistingFromStore(store: KpiAdjustmentsStore, adjustmentId: string): Promise<KpiAdjustmentStoredRecord> {
  const normalizedId = `${adjustmentId ?? ''}`.trim();
  if (!normalizedId) {
    throw new KpiAdjustmentsHttpError(400, 'invalid_request', 'Thiếu mã phiếu điểm cần cập nhật.');
  }
  const current = await store.readAdjustmentById(normalizedId);
  if (!current) {
    throw new KpiAdjustmentsHttpError(404, 'not_found', 'Không tìm thấy phiếu điểm.');
  }
  return current;
}

function isSameUser(left: unknown, right: unknown): boolean {
  const key = toUsernameKey(left);
  return Boolean(key) && key === toUsernameKey(right);
}

function toOutputRecord(record: KpiAdjustmentStoredRecord): KpiAdjustmentRecord {
  const sanitized = sanitizeAdjustment({ ...record, history: withHistoryTs(record.history) }, 0);
  if (!sanitized) {
    throw new KpiAdjustmentsHttpError(500, 'internal_error', 'Không thể chuẩn hoá phiếu điểm.');
  }
  return sanitized;
}

function normalizeText(value: unknown): string {
  return `${value ?? ''}`.trim();
}

function trimSlipStr(value: unknown): string {
  return `${value ?? ''}`.trim();
}

function normalizeNullableText(value: unknown): string | null {
  const normalized = normalizeText(value);
  return normalized || null;
}
