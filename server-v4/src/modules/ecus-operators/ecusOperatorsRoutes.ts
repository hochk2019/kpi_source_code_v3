/**
 * ecusOperatorsRoutes: API may tinh cua spec ecus-operator-attribution (design 5.3).
 * Doc (GET) cho moi nguoi dang nhap va khach chi-xem; ghi may can quyen "Gán MST"
 * (mstEdit hoac accountManage, cung quyen POST /api/v4/mst-assignments/batch);
 * /refetch can dataOverride hoac accountManage (P6). Khong co pool PostgreSQL (che do SQLite): moi route 501 (T7).
 */
import express, { type Request, type Response, type Router } from 'express';
import type { Pool } from 'pg';

import type { DomainModule } from '../../app/domain-module.js';
import { BaseController } from '../../http/BaseController.js';
import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import { allowPublicViewer, isPublicViewerRequest } from '../auth/publicViewer.js';
import {
  createEcusMachinesService,
  readMachinesRoster,
  type EcusMachinesService,
  type MachinesStoreLike,
} from './ecusOperatorsService.js';
import { EcusOperatorsHttpError } from './machinePlan.js';
import { createPostgresEcusOperatorsStore } from './postgresEcusOperatorsStore.js';
import { acknowledgeSignal, readSignals } from './operatorSignalInbox.js';
import { vietnamDay } from './operatorEvidence.js';
import { decideOperatorReview, readOperatorReviewCases, readOperatorReviewSettings, saveOperatorReviewSettings } from './operatorReviewService.js';

type OperatorsRunner = {
  fetchOperators(range: { from: string; to: string }, options?: { requestTimeout?: number }): Promise<unknown[]>;
};

export type EcusOperatorsRouterDeps = {
  pool?: Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>;
  /** Thay store that (test). Khong co pool lan store thi moi route 501. */
  store?: MachinesStoreLike;
  runner?: OperatorsRunner;
  authStore?: AuthStore;
  teamsReader?: { readTeamRoster(): Promise<unknown> };
  now?: () => Date;
};

const NOT_SUPPORTED_MESSAGE = 'Chức năng này cần cơ sở dữ liệu PostgreSQL.';

class EcusOperatorsController extends BaseController {
  constructor(
    private readonly service: EcusMachinesService | null,
    private readonly authStore?: AuthStore,
    private readonly deps: EcusOperatorsRouterDeps = {},
  ) {
    super();
  }

  async listMachines(req: Request, res: Response): Promise<void> {
    await this.run(res, 'list ecus machines', async () => {
      await this.requireReader(req);
      return { ok: true, machines: await this.requireService().listMachines() };
    });
  }

  async updateMachine(req: Request, res: Response): Promise<void> {
    await this.run(res, 'update ecus machine', async () => {
      const actor = await this.requireMstEditor(req);
      const machine = await this.requireService().updateMachine(
        String(req.params.pcName ?? ''),
        (req.body ?? {}) as Record<string, unknown>,
        actor,
      );
      return { ok: true, machine };
    });
  }

  /** Spec agency-machine-triage L2–L4: máy chờ quy đổi theo nhóm bằng chứng, máy nhân viên thiếu giai đoạn đầu. */
  async triage(req: Request, res: Response): Promise<void> {
    await this.run(res, 'read ecus machine triage', async () => {
      await this.requireReader(req);
      return { ok: true, ...(await this.requireService().triage()) };
    });
  }

  async writeTriageSettings(req: Request, res: Response): Promise<void> {
    await this.run(res, 'write ecus machine triage settings', async () => {
      const actor = await this.requireMstEditor(req);
      const settings = await this.requireService().writeTriageSettings((req.body ?? {}) as Record<string, unknown>, actor);
      return { ok: true, settings };
    });
  }

  async markExternal(req: Request, res: Response): Promise<void> {
    await this.run(res, 'mark ecus machines external', async () => {
      const actor = await this.requireMstEditor(req);
      const updated = await this.requireService().markExternal((req.body ?? {}) as Record<string, unknown>, actor);
      return { ok: true, updated };
    });
  }

  async mstSummary(req: Request, res: Response): Promise<void> {
    await this.run(res, 'read mst operator summary', async () => {
      await this.requireReader(req);
      return { ok: true, ...(await this.requireService().mstSummary(req.query.mst)) };
    });
  }

  async signals(req: Request, res: Response): Promise<void> {
    await this.run(res, 'operator signals', async () => {
      await this.requireMstEditor(req);
      const pool = this.requirePool();
      return readSignals(pool, await readMachinesRoster(this.deps.teamsReader),
        vietnamDay(this.deps.now?.()), req.query.days, req.query.countOnly === '1', req.query.page ?? 1);
    });
  }

  async acknowledge(req: Request, res: Response): Promise<void> {
    await this.run(res, 'acknowledge operator signal', async () => {
      const actor = await this.requireMstEditor(req);
      return acknowledgeSignal(this.requirePool(), await readMachinesRoster(this.deps.teamsReader),
        vietnamDay(this.deps.now?.()), req.body, actor);
    });
  }

  async reviewCases(req: Request, res: Response): Promise<void> {
    await this.run(res, 'read operator review cases', async () => {
      const account = await this.requireLogin(req);
      const preview = req.query.previewSplit === '1' && typeof req.query.mst === 'string' && req.query.mst.trim() && !req.query.key;
      if (!account.permissions.importEdit && !account.permissions.accountManage && !(preview && account.permissions.mstEdit)) {
        throw new EcusOperatorsHttpError(403, 'forbidden', 'Bạn không có quyền xem phương án xử lý lệch.');
      }
      return readOperatorReviewCases(this.requirePool(), await readMachinesRoster(this.deps.teamsReader),
        req.query, this.deps.now?.() ?? new Date());
    });
  }

  async decideReview(req: Request, res: Response): Promise<void> {
    await this.run(res, 'decide operator review', async () => {
      const actor = await this.requireDeclarationEditor(req);
      return decideOperatorReview(this.requirePool(), await readMachinesRoster(this.deps.teamsReader),
        req.body ?? {}, actor, this.deps.now?.() ?? new Date());
    });
  }

  async reviewSettings(req: Request, res: Response): Promise<void> {
    await this.run(res, 'read operator review settings', async () => {
      const account = await this.requireLogin(req);
      const canManage = Boolean(account.permissions.accountManage);
      if (!canManage && !account.permissions.importEdit) {
        throw new EcusOperatorsHttpError(403, 'forbidden', 'Bạn không có quyền xem phương án xử lý lệch.');
      }
      return { settings: await readOperatorReviewSettings(this.requirePool()), canManage };
    });
  }

  async writeReviewSettings(req: Request, res: Response): Promise<void> {
    await this.run(res, 'write operator review settings', async () => {
      const account = await this.requireLogin(req);
      if (!account.permissions.accountManage) {
        throw new EcusOperatorsHttpError(403, 'forbidden', 'Cần quyền quản lý tài khoản để đổi chế độ tự xử lý lệch.');
      }
      return { settings: await saveOperatorReviewSettings(this.requirePool(), req.body ?? {},
        this.deps.now?.() ?? new Date(), account.username), canManage: true };
    });
  }

  private requirePool(): NonNullable<EcusOperatorsRouterDeps['pool']> {
    if (!this.deps.pool) throw new EcusOperatorsHttpError(501, 'not_supported', NOT_SUPPORTED_MESSAGE);
    return this.deps.pool;
  }

  async settlePreview(req: Request, res: Response): Promise<void> {
    await this.run(res, 'preview operator settlement', async () => {
      await this.requireDeclarationEditor(req);
      return { ok: true, ...(await this.requireService().settlePreview((req.body ?? {}) as Record<string, unknown>)) };
    });
  }

  async settle(req: Request, res: Response): Promise<void> {
    await this.run(res, 'apply operator settlement', async () => {
      const actor = await this.requireDeclarationEditor(req);
      const changed = await this.requireService().settle((req.body ?? {}) as Record<string, unknown>, actor);
      return { ok: true, changed };
    });
  }

  async listMstModes(req: Request, res: Response): Promise<void> {
    await this.run(res, 'list mst operator modes', async () => {
      await this.requireReader(req);
      return { ok: true, taxCodes: await this.requireService().listMstModes() };
    });
  }

  async putMstMode(req: Request, res: Response): Promise<void> {
    await this.run(res, 'put mst operator mode', async () => {
      const actor = await this.requireMstEditor(req);
      const mode = await this.requireService().putMstMode((req.body ?? {}) as Record<string, unknown>, actor);
      return { ok: true, mode };
    });
  }

  async splitPreview(req: Request, res: Response): Promise<void> {
    await this.run(res, 'preview operator split', async () => {
      await this.requireDeclarationEditor(req);
      return { ok: true, ...(await this.requireService().splitPreview((req.body ?? {}) as Record<string, unknown>)) };
    });
  }

  async split(req: Request, res: Response): Promise<void> {
    await this.run(res, 'apply operator split', async () => {
      const actor = await this.requireDeclarationEditor(req);
      const changed = await this.requireService().split((req.body ?? {}) as Record<string, unknown>, actor);
      return { ok: true, changed };
    });
  }

  async refetch(req: Request, res: Response): Promise<void> {
    await this.run(res, 'refetch ecus operators', async () => {
      const account = await this.requireLogin(req);
      if (!account.permissions.dataOverride && !account.permissions.accountManage) {
        throw new EcusOperatorsHttpError(403, 'forbidden', 'Bạn không có quyền thực hiện thao tác này.');
      }
      const service = this.requireService();
      const operators = await service.refetch((req.body ?? {}) as Record<string, unknown>, account.username);
      return { ok: true, operators };
    });
  }

  /** 501 truoc ca kiem tra dang nhap: che do SQLite khong co chuc nang nay voi bat ky ai (T7). */
  private requireService(): EcusMachinesService {
    if (!this.service) {
      throw new EcusOperatorsHttpError(501, 'not_supported', NOT_SUPPORTED_MESSAGE);
    }
    return this.service;
  }

  private async requireReader(req: Request) {
    this.requireService();
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account && !isPublicViewerRequest(req)) {
      throw new EcusOperatorsHttpError(401, 'auth_required', 'Bạn cần đăng nhập.');
    }
    return account;
  }

  private async requireLogin(req: Request) {
    this.requireService();
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account) {
      throw new EcusOperatorsHttpError(401, 'auth_required', 'Bạn cần đăng nhập.');
    }
    return account;
  }

  private async requireMstEditor(req: Request): Promise<string> {
    const account = await this.requireLogin(req);
    if (!account.permissions.mstEdit && !account.permissions.accountManage) {
      throw new EcusOperatorsHttpError(403, 'forbidden', 'Bạn không có quyền thực hiện thao tác này.');
    }
    return account.username;
  }

  /** Quyen sua to khai: cung quyen POST /declarations/bulk (importEdit hoac accountManage). */
  private async requireDeclarationEditor(req: Request): Promise<string> {
    const account = await this.requireLogin(req);
    if (!account.permissions.importEdit && !account.permissions.accountManage) {
      throw new EcusOperatorsHttpError(403, 'forbidden', 'Bạn không có quyền thực hiện thao tác này.');
    }
    return account.username;
  }

  private async run(res: Response, context: string, fn: () => Promise<Record<string, unknown>>): Promise<void> {
    try {
      res.json(await fn());
    } catch (error) {
      if (error instanceof EcusOperatorsHttpError) {
        res.status(error.statusCode).json({ ok: false, error: { code: error.code, message: error.message } });
        return;
      }
      this.handleError(error, res, context);
    }
  }
}

export function buildEcusOperatorsRouter(domainModule: DomainModule, deps: EcusOperatorsRouterDeps = {}): Router {
  const router = express.Router();
  const store = deps.store ?? (deps.pool ? createPostgresEcusOperatorsStore({ pool: deps.pool }) : undefined);
  const service =
    store && deps.runner
      ? createEcusMachinesService({
          store,
          runner: deps.runner,
          readRoster: () => readMachinesRoster(deps.teamsReader),
          now: deps.now,
        })
      : null;
  const controller = new EcusOperatorsController(service, deps.authStore, deps);

  router.get('/__meta', (_req, res) => {
    res.json({ ok: true, module: domainModule });
  });
  router.get('/machines', allowPublicViewer, (req, res) => void controller.listMachines(req, res));
  router.get('/machines/triage', allowPublicViewer, (req, res) => void controller.triage(req, res));
  router.put('/machines/triage-settings', (req, res) => void controller.writeTriageSettings(req, res));
  router.post('/machines/mark-external', (req, res) => void controller.markExternal(req, res));
  router.put('/machines/:pcName', (req, res) => void controller.updateMachine(req, res));
  router.get('/mst-summary', allowPublicViewer, (req, res) => void controller.mstSummary(req, res));
  router.get('/signals', (req, res) => void controller.signals(req, res));
  router.post('/signals/ack', (req, res) => void controller.acknowledge(req, res));
  router.get('/review', (req, res) => void controller.reviewCases(req, res));
  router.post('/review/decision', (req, res) => void controller.decideReview(req, res));
  router.get('/review/settings', (req, res) => void controller.reviewSettings(req, res));
  router.put('/review/settings', (req, res) => void controller.writeReviewSettings(req, res));
  router.post('/settle/preview', (req, res) => void controller.settlePreview(req, res));
  router.post('/settle', (req, res) => void controller.settle(req, res));
  router.get('/mst-modes', allowPublicViewer, (req, res) => void controller.listMstModes(req, res));
  router.put('/mst-mode', (req, res) => void controller.putMstMode(req, res));
  router.post('/split/preview', (req, res) => void controller.splitPreview(req, res));
  router.post('/split', (req, res) => void controller.split(req, res));
  router.post('/refetch', (req, res) => void controller.refetch(req, res));

  return router;
}
