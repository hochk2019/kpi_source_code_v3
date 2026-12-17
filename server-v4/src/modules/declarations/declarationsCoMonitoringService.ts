import {
  createDefaultCoCodeConfig,
  normalizeCoCodeConfig,
  type CoCodeConfigDocument,
} from './declarationCoMonitoring.js';
import { DeclarationsHttpError } from './declarationsService.js';
import type { DeclarationActor, DeclarationsStore } from './declarationsStore.js';

export class DeclarationsCoMonitoringService {
  constructor(
    private readonly store: DeclarationsStore,
    private readonly hooks: { onSourceChanged?: () => void } = {},
  ) {}

  async readCoCodeConfig(actor: DeclarationActor): Promise<CoCodeConfigDocument> {
    this.requireSyncManager(actor);
    return this.readCoCodeConfigInternal();
  }

  async updateCoCodeConfig(
    actor: DeclarationActor,
    patch: Record<string, unknown>,
  ): Promise<CoCodeConfigDocument> {
    this.requireSyncManager(actor);
    const current = await this.readCoCodeConfigInternal();
    const next = normalizeCoCodeConfig({
      ...current,
      ...(patch ?? {}),
      updatedAt: new Date().toISOString(),
      updatedBy: actor.username,
    });
    const saved = await this.store.writeCoCodeConfig(next, actor.username);
    this.hooks.onSourceChanged?.();
    return saved;
  }

  private async readCoCodeConfigInternal(): Promise<CoCodeConfigDocument> {
    const stored = await this.store.readCoCodeConfig();
    return stored ? normalizeCoCodeConfig(stored) : createDefaultCoCodeConfig();
  }

  private requireSyncManager(actor: DeclarationActor): void {
    if (actor.permissions?.syncManage === true) {
      return;
    }

    throw new DeclarationsHttpError(
      403,
      'forbidden',
      'Tài khoản hiện không có quyền quản lý đồng bộ ECUS.',
    );
  }
}
