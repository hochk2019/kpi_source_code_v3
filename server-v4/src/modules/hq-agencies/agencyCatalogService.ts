import { planAgencyWrite, type AgencyCatalogInput, type AgencyCatalogWriteValues } from './agencyCatalog.js';
import { AgencyCommercialClientsError, type AgencyCatalogItem, type AgencyCatalogStore } from './agencyCatalogStore.js';
import type { HqAgencyActor } from './hqAgenciesStore.js';
import { buildAgencyOverview, type AgencyOverview } from './agencyOverview.js';
import { agencyLabelProblem } from '../../../../packages/domain/src/agencyLabel.js';

const MAX_SEED_LABELS = 200;

function localIsoDate(date: Date): string {
  const pad = (num: number) => String(num).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export type AgencyCatalogPublicItem = Omit<AgencyCatalogItem, 'labelNormalized'>;

export class AgencyCatalogHttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AgencyCatalogHttpError';
  }
}

export class AgencyCatalogService {
  constructor(
    private readonly store: AgencyCatalogStore | undefined,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Tổng quan Đại lý HQ (spec agency-machine-triage L1): mọi người xem được như danh mục. */
  async overview(): Promise<AgencyOverview & { today: string }> {
    const store = this.requireStore();
    if (!store.readOverviewFacts) throw notSupported();
    const today = localIsoDate(this.now());
    const [catalog, facts] = await Promise.all([store.listItems(), store.readOverviewFacts(today)]);
    return { ...buildAgencyOverview({ catalog, ...facts }), today };
  }

  /** Bổ sung nhanh (L4): tạo đại lý chỉ có tên viết tắt; không truyền labels = mọi tên đang gán chưa có trong danh mục. */
  async seedInUse(actor: HqAgencyActor, labelsInput: unknown): Promise<{ added: number }> {
    this.requireManage(actor);
    const store = this.requireStore();
    if (!store.seedLabels) throw notSupported();
    let labels: string[] | null = null;
    if (labelsInput !== undefined && labelsInput !== null) {
      if (!Array.isArray(labelsInput) || labelsInput.length === 0 || labelsInput.length > MAX_SEED_LABELS) {
        throw new AgencyCatalogHttpError(400, 'invalid_request', 'Danh sách đại lý cần có từ 1 đến 200 tên.');
      }
      labels = labelsInput.map((label) => `${label ?? ''}`.trim());
      const bad = labels.find((label) => agencyLabelProblem(label) !== null);
      if (bad !== undefined) {
        throw new AgencyCatalogHttpError(400, 'invalid_request', `Tên đại lý "${bad}" không hợp lệ (trống hoặc có dấu phẩy, chấm phẩy, gạch đứng).`);
      }
    }
    return { added: await store.seedLabels(labels, actor.username) };
  }

  async listItems(): Promise<{ items: AgencyCatalogPublicItem[] }> {
    const items = await this.requireStore().listItems();
    return { items: items.map(toPublicItem) };
  }

  async createItem(actor: HqAgencyActor, input: AgencyCatalogInput): Promise<{ item: AgencyCatalogPublicItem }> {
    this.requireManage(actor);
    const store = this.requireStore();
    const existing = await store.listItems();
    const plan = planAgencyWrite({ action: 'create', input, existing });
    if (!plan.ok) throwPlanError(plan);
    if (plan.action !== 'create') throw new AgencyCatalogHttpError(500, 'internal_error', 'Lỗi máy chủ.');
    try {
      const item = await store.createItem(plan.value, actor.username);
      return { item: toPublicItem(item) };
    } catch (error) {
      throw await this.mapUniqueViolation(error, store, plan.value);
    }
  }

  async updateItem(actor: HqAgencyActor, id: string, input: AgencyCatalogInput): Promise<{ item: AgencyCatalogPublicItem }> {
    this.requireManage(actor);
    const store = this.requireStore();
    if (!isUuid(id)) throw notFoundError();
    const current = await store.getItemById(id);
    const existing = current ? await store.listItems() : [];
    const plan = planAgencyWrite({ action: 'update', input, current, existing });
    if (!plan.ok) throwPlanError(plan);
    if (plan.action !== 'update') throw new AgencyCatalogHttpError(500, 'internal_error', 'Lỗi máy chủ.');
    try {
      const item = await store.updateItem(id, plan.value, actor.username);
      if (!item) {
        throw new AgencyCatalogHttpError(404, 'not_found', 'Không tìm thấy đại lý.');
      }
      return { item: toPublicItem(item) };
    } catch (error) {
      if (error instanceof AgencyCatalogHttpError) throw error;
      if (error instanceof AgencyCommercialClientsError) throw commercialClientsError(error);
      throw await this.mapUniqueViolation(error, store, plan.value);
    }
  }

  async deleteItem(actor: HqAgencyActor, id: string): Promise<{ ok: true }> {
    this.requireManage(actor);
    const store = this.requireStore();
    if (!isUuid(id)) throw notFoundError();
    const current = await store.getItemById(id);
    const plan = planAgencyWrite({ action: 'delete', current });
    if (!plan.ok) throwPlanError(plan);
    const deleted = await store.deleteItem(id).catch((error: unknown) => {
      if (error instanceof AgencyCommercialClientsError) throw commercialClientsError(error);
      throw error;
    });
    if (!deleted) {
      const fresh = await store.getItemById(id);
      if (!fresh) throw notFoundError();
      throw new AgencyCatalogHttpError(
        409,
        'hq_agency_in_use',
        `Đại lý đang gán cho ${fresh.usageCount} MST. Gỡ đại lý khỏi các MST đó rồi mới xóa được.`,
        { usageCount: fresh.usageCount },
      );
    }
    return { ok: true };
  }

  private requireStore(): AgencyCatalogStore {
    if (!this.store) {
      throw new AgencyCatalogHttpError(
        501,
        'not_supported',
        'Danh mục đại lý chỉ dùng được khi máy chủ chạy PostgreSQL.',
      );
    }
    return this.store;
  }

  private requireManage(actor: HqAgencyActor): void {
    if (!actor.permissions.mstEdit && !actor.permissions.accountManage) {
      throw new AgencyCatalogHttpError(403, 'forbidden', 'Bạn không có quyền quản lý Đại lý HQ.');
    }
  }

  private async mapUniqueViolation(
    error: unknown,
    store: AgencyCatalogStore,
    values: AgencyCatalogWriteValues,
  ): Promise<AgencyCatalogHttpError> {
    if (!error || typeof error !== 'object' || (error as { code?: unknown }).code !== '23505') {
      throw error;
    }
    const constraint = `${(error as { constraint?: unknown }).constraint ?? ''}`;
    if (constraint.includes('tax_code')) {
      const existing = await store.listItems();
      const owner = existing.find((item) => item.taxCode === values.taxCode);
      return new AgencyCatalogHttpError(
        409,
        'hq_agency_duplicate_tax_code',
        `MST ${values.taxCode} đã thuộc đại lý ${owner?.label ?? values.label}.`,
      );
    }
    return new AgencyCatalogHttpError(
      409,
      'hq_agency_duplicate_label',
      `Đã có đại lý dùng tên "${values.label}" trên tờ khai.`,
    );
  }
}

function throwPlanError(plan: { statusCode?: number; code?: string; message?: string; details?: Record<string, unknown> }): never {
  throw new AgencyCatalogHttpError(plan.statusCode ?? 500, plan.code ?? 'internal_error', plan.message ?? 'Lỗi máy chủ.', plan.details);
}

function commercialClientsError(error: AgencyCommercialClientsError): AgencyCatalogHttpError {
  const examples = error.clients.slice(0, 3).map(client => client.name + ' (' + client.taxCode + ')').join(', ');
  return new AgencyCatalogHttpError(
    409,
    'hq_agency_commercial_clients',
    `Đại lý còn ${error.clients.length} khách đang hoặc sẽ liên kết (${examples}). Cập nhật quan hệ của khách trước khi đổi MST hoặc xóa đại lý.`,
    { agencyTaxCode: error.agencyTaxCode, clients: error.clients },
  );
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function notSupported(): AgencyCatalogHttpError {
  return new AgencyCatalogHttpError(501, 'not_supported', 'Danh mục đại lý chỉ dùng được khi máy chủ chạy PostgreSQL.');
}

function notFoundError(): AgencyCatalogHttpError {
  return new AgencyCatalogHttpError(404, 'not_found', 'Không tìm thấy đại lý.');
}

function toPublicItem(item: AgencyCatalogItem): AgencyCatalogPublicItem {
  const { labelNormalized: _labelNormalized, ...publicItem } = item;
  return publicItem;
}
