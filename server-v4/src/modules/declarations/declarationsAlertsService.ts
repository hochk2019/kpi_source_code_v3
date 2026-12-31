import { evaluateLicensePolicy } from '../../../../packages/domain/src/licensePolicy.js';
import { buildRulesForDate, type LicenseReconcileRules } from './licenseReconcileService.js';
import type { DeclarationsRepository } from './DeclarationsRepository.js';
import {
  buildDeclarationAlertsPayload,
  createDefaultDeclarationAlertConfig,
  createDefaultDeclarationAlertState,
  evaluateDeclarationAlerts,
  normalizeDeclarationAlertConfig,
  normalizeDeclarationAlertState,
  type DeclarationAlertConfigDocument,
  type DeclarationAlertSummary,
  type DeclarationAlertsPayload,
} from './declarationAlerts.js';
import { DeclarationsHttpError } from './declarationsService.js';
import type { DeclarationActor, DeclarationsStore } from './declarationsStore.js';

export type DeclarationsAlertMutationResponse = {
  updated: number;
  summary: DeclarationAlertSummary;
};

export class DeclarationsAlertsService {
  constructor(
    private readonly repository: DeclarationsRepository,
    private readonly store: DeclarationsStore,
    private readonly rules?: LicenseReconcileRules,
  ) {}

  async listAlerts(actor: DeclarationActor): Promise<DeclarationAlertsPayload> {
    this.requireAlertsManager(actor);
    const { config, evaluation } = await this.evaluateAndPersist(actor.username, 'read');
    return buildDeclarationAlertsPayload({
      config,
      state: evaluation.state,
    });
  }

  /**
   * Đọc cảnh báo cho khách chỉ-xem (KPI_V4_PUBLIC_VIEWER): cùng payload như
   * listAlerts nhưng bỏ qua cổng alertsManage — dữ liệu cảnh báo suy ra từ
   * danh sách tờ khai vốn đã công khai. Chỉ gọi khi isPublicViewerRequest.
   */
  async listAlertsPublic(actor: DeclarationActor): Promise<DeclarationAlertsPayload> {
    const { config, evaluation } = await this.evaluateAndPersist(actor.username, 'read');
    return buildDeclarationAlertsPayload({
      config,
      state: evaluation.state,
    });
  }

  async readAlertConfig(actor: DeclarationActor): Promise<DeclarationAlertConfigDocument> {
    this.requireAlertsManager(actor);
    return this.readConfig();
  }

  async updateAlertConfig(
    actor: DeclarationActor,
    patch: Record<string, unknown>,
  ): Promise<{
    config: DeclarationAlertConfigDocument;
    summary: DeclarationAlertSummary;
  }> {
    this.requireAlertsManager(actor);
    const current = await this.readConfig();
    const next = normalizeDeclarationAlertConfig({
      ...current,
      ...(patch ?? {}),
    });

    await this.store.writeDeclarationAlertConfig(next, actor.username);
    const { evaluation } = await this.evaluateAndPersist(actor.username, 'alert-config', next);
    return {
      config: next,
      summary: evaluation.summary,
    };
  }

  async markReviewed(
    actor: DeclarationActor,
    keys: readonly string[],
  ): Promise<DeclarationsAlertMutationResponse> {
    this.requireAlertsManager(actor);
    const normalizedKeys = normalizeAlertKeys(keys);
    const active = await this.rules?.load();
    if (active) {
      const rulesOn = buildRulesForDate(active);
      const rows = await this.repository.listDeclarationsByKeys(normalizedKeys);
      for (const row of rows) {
        if (row.reviewed || row.licenseRuleStamp === 'manual') continue;
        const { pendingCodes } = evaluateLicensePolicy(row, rulesOn(String(row.date ?? row.declared_at ?? '')).ruleSet);
        if (pendingCodes.length) {
          throw new DeclarationsHttpError(409, 'license_pending',
            `Tờ ${row.so_tk_full || row.so_tk} cần xác nhận bên thuê để tính giấy phép ${pendingCodes.join(', ')} trước khi đánh dấu đã rà soát.`);
        }
      }
    }
    const updated = await this.store.markDeclarationsReviewed(normalizedKeys, actor.username);
    const { evaluation } = await this.evaluateAndPersist(actor.username, 'manual-review');
    return {
      updated,
      summary: evaluation.summary,
    };
  }

  async unmarkReviewed(
    actor: DeclarationActor,
    keys: readonly string[],
  ): Promise<DeclarationsAlertMutationResponse> {
    this.requireAlertsManager(actor);
    const normalizedKeys = normalizeAlertKeys(keys);
    const updated = await this.store.unmarkDeclarationsReviewed(normalizedKeys, actor.username);
    const { evaluation } = await this.evaluateAndPersist(actor.username, 'manual-unreview');
    return {
      updated,
      summary: evaluation.summary,
    };
  }

  private async evaluateAndPersist(
    actor: string,
    reason: string,
    nextConfig?: DeclarationAlertConfigDocument,
  ): Promise<{
    config: DeclarationAlertConfigDocument;
    evaluation: ReturnType<typeof evaluateDeclarationAlerts>;
  }> {
    const config = nextConfig ? normalizeDeclarationAlertConfig(nextConfig) : await this.readConfig();
    const state = await this.readState();
    const rows = await this.repository.listDeclarations();
    const evaluation = evaluateDeclarationAlerts({
      rows,
      config,
      state,
    });

    await this.store.writeDeclarationAlertState(evaluation.state, actor || reason);
    return {
      config,
      evaluation,
    };
  }

  private async readConfig(): Promise<DeclarationAlertConfigDocument> {
    const stored = await this.store.readDeclarationAlertConfig();
    return stored ? normalizeDeclarationAlertConfig(stored) : createDefaultDeclarationAlertConfig();
  }

  private async readState() {
    const stored = await this.store.readDeclarationAlertState();
    return stored ? normalizeDeclarationAlertState(stored) : createDefaultDeclarationAlertState();
  }

  private requireAlertsManager(actor: DeclarationActor): void {
    if (actor.permissions?.alertsManage === true) {
      return;
    }

    throw new DeclarationsHttpError(
      403,
      'forbidden',
      'Tài khoản hiện không có quyền quản lý cảnh báo tờ khai.',
    );
  }
}

function normalizeAlertKeys(keys: readonly string[]): string[] {
  if (!Array.isArray(keys)) {
    return [];
  }

  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const key of keys) {
    const next = `${key ?? ''}`.trim();
    if (!next || seen.has(next)) {
      continue;
    }

    seen.add(next);
    normalized.push(next);
  }

  return normalized;
}
