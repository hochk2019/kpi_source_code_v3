import type { Request, Response } from 'express';
import { z } from 'zod';

import { BaseController } from '../../http/BaseController.js';
import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import { TeamPlanError } from './teamRosterPlan.js';
import type { TeamsActor } from './teamsStore.js';
import { TeamsHttpError, TeamsService } from './teamsService.js';

const replaceRosterBodySchema = z.union([
  z
    .object({
      version: z.unknown().optional(),
      teams: z.array(z.unknown()).optional(),
    })
    .passthrough(),
  z.array(z.unknown()),
]);

const historyQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  before: z.coerce.number().int().min(1).optional(),
});

// Design 5.4: lệnh là discriminated union trên `type`, khớp đúng 11 kiểu của teamRosterPlan.
const teamCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('createTeam'), name: z.string(), kind: z.enum(['team', 'management']).optional() }),
  z.object({ type: z.literal('renameTeam'), teamId: z.string(), name: z.string() }),
  z.object({ type: z.literal('reorderTeams'), teamIds: z.array(z.string()) }),
  z.object({ type: z.literal('removeTeam'), teamId: z.string() }),
  z.object({ type: z.literal('setTeamLead'), teamId: z.string(), memberId: z.string().nullable() }),
  z.object({ type: z.literal('addMember'), teamId: z.string(), name: z.string(), aliases: z.array(z.string()).optional(), notes: z.string().optional() }),
  z.object({ type: z.literal('updateMember'), memberId: z.string(), name: z.string().optional(), aliases: z.array(z.string()).optional(), notes: z.string().optional() }),
  z.object({
    type: z.literal('moveMember'),
    memberId: z.string(),
    toTeamId: z.string(),
    from: z.string(),
    updateDeclarations: z.boolean().optional(),
    expectedDeclarations: z.number().optional(),
    expectedDeclarationFingerprint: z.string().optional(),
  }),
  z.object({ type: z.literal('leaveMember'), memberId: z.string(), from: z.string() }),
  z.object({
    type: z.literal('changePeriodStart'),
    memberId: z.string(),
    from: z.string(),
    newFrom: z.string(),
    updateDeclarations: z.boolean().optional(),
    expectedDeclarations: z.number().optional(),
    expectedDeclarationFingerprint: z.string().optional(),
  }),
  z.object({ type: z.literal('changeLeaveDate'), memberId: z.string(), leftOn: z.string(), newLeftOn: z.string() }),
  z.object({ type: z.literal('returnMember'), memberId: z.string(), teamId: z.string(), from: z.string() }),
  z.object({ type: z.literal('removeMember'), memberId: z.string() }),
]);

const commandsBodySchema = z.object({
  expectedRevision: z.number().int(),
  command: teamCommandSchema,
});

const movePreviewBodySchema = z.object({
  memberId: z.string().min(1),
  toTeamId: z.string().min(1),
  from: z.string().min(1),
});

const dateChangePreviewBodySchema = z.object({
  memberId: z.string().min(1),
  from: z.string().min(1),
  newFrom: z.string().min(1),
});

export class TeamsController extends BaseController {
  constructor(
    private readonly teamsService: TeamsService,
    private readonly authStore?: AuthStore,
  ) {
    super();
  }

  async list(req: Request, res: Response): Promise<void> {
    void req;

    try {
      const roster = await this.teamsService.listTeams();
      this.handleSuccess(res, roster);
    } catch (error) {
      this.handleError(error, res, 'list teams');
    }
  }

  async replace(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActor(req);
      const payload = replaceRosterBodySchema.parse(req.body ?? {});
      const roster = await this.teamsService.replaceRoster(actor, payload);
      this.handleSuccess(res, roster);
    } catch (error) {
      this.handleTeamsError(error, res, 'replace teams');
    }
  }

  async getOverview(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActorOrNull(req);
      this.handleSuccess(res, await this.teamsService.getOverview(actor, req));
    } catch (error) {
      this.handleTeamsError(error, res, 'read teams overview');
    }
  }

  async getHistory(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActorOrNull(req);
      const query = historyQuerySchema.parse(req.query ?? {});
      this.handleSuccess(res, await this.teamsService.getHistory(actor, req, { limit: query.limit, before: query.before ?? null }));
    } catch (error) {
      this.handleTeamsError(error, res, 'read teams history');
    }
  }

  async postMovePreview(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActorOrNull(req);
      const body = movePreviewBodySchema.parse(req.body ?? {});
      this.handleSuccess(res, await this.teamsService.previewMove(actor, body));
    } catch (error) {
      this.handleTeamsError(error, res, 'preview team move');
    }
  }

  async postDateChangePreview(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActorOrNull(req);
      const body = dateChangePreviewBodySchema.parse(req.body ?? {});
      this.handleSuccess(res, await this.teamsService.previewDateChange(actor, body));
    } catch (error) {
      this.handleTeamsError(error, res, 'preview team date change');
    }
  }

  async postCommands(req: Request, res: Response): Promise<void> {
    try {
      const actor = await this.readActorOrNull(req);
      const body = commandsBodySchema.parse(req.body ?? {});
      this.handleSuccess(res, await this.teamsService.runCommand(actor, body));
    } catch (error) {
      this.handleTeamsError(error, res, 'apply team command');
    }
  }

  private async readActorOrNull(req: Request): Promise<TeamsActor | null> {
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account) {
      return null;
    }

    return {
      username: account.username,
      role: account.role,
      name: account.name,
      permissions: account.permissions,
      memberId: account.memberId,
      memberName: account.memberName,
      teamId: account.teamId,
      teamName: account.teamName,
    };
  }

  private async readActor(req: Request): Promise<TeamsActor> {
    const account = await readSessionAccount(this.authStore, readSessionTokenFromRequest(req));
    if (!account) {
      throw new TeamsHttpError(401, 'auth_required', 'Bạn cần đăng nhập để thao tác tổ đội.');
    }

    return {
      username: account.username,
      role: account.role,
      name: account.name,
      permissions: account.permissions,
      memberId: account.memberId,
      memberName: account.memberName,
      teamId: account.teamId,
      teamName: account.teamName,
    };
  }

  private handleTeamsError(error: unknown, res: Response, context: string): void {
    if (error instanceof TeamsHttpError || error instanceof TeamPlanError) {
      res.status(error.statusCode).json({
        ok: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
      return;
    }

    this.handleError(error, res, context);
  }
}
