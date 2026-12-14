import type { Request } from 'express';

import { vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import type { AuthStore } from '../auth/authStore.js';
import { isPublicViewerRequest } from '../auth/publicViewer.js';
import { TeamsRepository } from './TeamsRepository.js';
import type { TeamCommand } from './teamRosterPlan.js';
import { normalizeTeamRoster, type TeamRoster } from './teamRosterDocument.js';
import { buildTeamsOverview } from './teamsOverview.js';
import type { TeamsActor, TeamsStore } from './teamsStore.js';

export type TeamsListResponse = {
  version: 1;
  teams: Array<{
    id: string;
    name: string;
    memberCount: number;
    members: Array<{
      id: string;
      name: string;
      notes?: string;
    }>;
  }>;
};

export class TeamsHttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'TeamsHttpError';
  }
}

// P2 (design 3.3): hai lệnh sửa ngày cần quyền ghi đè dữ liệu, vai trò không còn ý nghĩa.
function canEditTeamDates(permissions: { dataOverride?: boolean; accountManage?: boolean }): boolean {
  return permissions.dataOverride === true || permissions.accountManage === true;
}

const EDIT_DATES_FORBIDDEN_MESSAGE = 'Bạn cần quyền "Thao tác dữ liệu nâng cao" để sửa ngày.';

export class TeamsService {
  constructor(
    private readonly repository: TeamsRepository,
    private readonly store: TeamsStore,
    private readonly authStore?: AuthStore,
  ) {}

  async listTeams(): Promise<TeamsListResponse> {
    const roster = await this.repository.listRoster();
    return mapRosterForClient(roster);
  }

  async replaceRoster(actor: TeamsActor, payload: unknown): Promise<TeamsListResponse> {
    this.requireTeamsManage(actor);
    const roster = normalizeTeamRoster(payload);
    const { roster: persisted } = await this.store.writeRosterWithSync(roster, { actor: actor.username });
    return mapRosterForClient(persisted);
  }

  async getOverview(actor: TeamsActor | null, req: Request) {
    this.requireActorOrPublicViewer(actor, req);
    const roster = await this.repository.listRoster();
    const today = vietnamYmd(new Date());
    const canEdit = Boolean(actor && (actor.permissions.teamsEdit || actor.permissions.accountManage));
    const canEditDates = Boolean(actor && canEditTeamDates(actor.permissions));
    const accounts = actor?.permissions.accountManage && this.authStore
      ? (await this.authStore.listAccounts()).map((account) => ({ username: account.username, memberId: account.memberId ?? null }))
      : null;
    const degraded = typeof this.store.readOverviewFacts !== 'function';
    const facts = degraded
      ? { runningMst: [], staffCounts: [] }
      : await this.store.readOverviewFacts!(today);
    const overview = buildTeamsOverview({ roster, runningMst: facts.runningMst, staffCounts: facts.staffCounts, accounts });
    // Store không hỗ trợ đọc số liệu (bản lưu dự phòng): trang vẫn mở được với roster, các danh sách cần xử lý rỗng (design 5.4).
    const attention = degraded
      ? { unknownStaff: [], departedWithMst: [], unknownMstStaff: [], teamsWithoutLead: [], membersWithoutAccount: [] }
      : overview.attention;
    return { roster, mstByMember: overview.mstByMember, attention, accountByMember: overview.accountByMember, canEdit, canEditDates, today };
  }

  async getHistory(actor: TeamsActor | null, req: Request, query: { limit: number; before: number | null }) {
    this.requireActorOrPublicViewer(actor, req);
    if (typeof this.store.readHistory !== 'function') {
      throw this.notSupported();
    }
    return this.store.readHistory({ limit: query.limit, before: query.before });
  }

  async previewMove(actor: TeamsActor | null, body: { memberId: string; toTeamId: string; from: string }) {
    this.requireTeamsManage(this.requireActor(actor));
    if (typeof this.store.previewMove !== 'function') {
      throw this.notSupported();
    }
    return this.store.previewMove({ memberId: body.memberId, toTeamId: body.toTeamId, from: body.from });
  }

  async previewDateChange(actor: TeamsActor | null, body: { memberId: string; from: string; newFrom: string }) {
    const caller = this.requireTeamsManage(this.requireActor(actor));
    if (!canEditTeamDates(caller.permissions)) {
      throw new TeamsHttpError(403, 'admin_required', EDIT_DATES_FORBIDDEN_MESSAGE);
    }
    if (typeof this.store.previewDateChange !== 'function') {
      throw this.notSupported();
    }
    return this.store.previewDateChange({ memberId: body.memberId, from: body.from, newFrom: body.newFrom });
  }

  async runCommand(actor: TeamsActor | null, body: { expectedRevision: number; command: TeamCommand }) {
    const caller = this.requireTeamsManage(this.requireActor(actor));
    if (typeof this.store.applyCommand !== 'function') {
      throw this.notSupported();
    }
    // Design 2.6: hai lệnh sửa ngày chỉ dành cho quản trị viên — chặn ở service, trước mọi thao tác store.
    if ((body.command.type === 'changePeriodStart' || body.command.type === 'changeLeaveDate') && !canEditTeamDates(caller.permissions)) {
      throw new TeamsHttpError(403, 'admin_required', EDIT_DATES_FORBIDDEN_MESSAGE);
    }
    const result = await this.store.applyCommand({
      command: body.command,
      expectedRevision: body.expectedRevision,
      actor: caller.username,
      today: vietnamYmd(new Date()),
      now: new Date().toISOString(),
    });
    return { roster: result.roster, mstSync: result.mstSync, declarations: result.declarations };
  }

  private requireActor(actor: TeamsActor | null): TeamsActor {
    if (!actor) {
      throw new TeamsHttpError(401, 'auth_required', 'Bạn cần đăng nhập để thao tác tổ đội.');
    }
    return actor;
  }

  private requireActorOrPublicViewer(actor: TeamsActor | null, req: Request): void {
    if (!actor && !isPublicViewerRequest(req)) {
      throw new TeamsHttpError(401, 'auth_required', 'Bạn cần đăng nhập để thao tác tổ đội.');
    }
  }

  private notSupported(): TeamsHttpError {
    return new TeamsHttpError(501, 'not_supported', 'Tính năng Tổ đội mới chỉ dùng được khi máy chủ chạy PostgreSQL.');
  }

  private requireTeamsManage(actor: TeamsActor): TeamsActor {
    if (!actor.permissions.teamsEdit && !actor.permissions.accountManage) {
      throw new TeamsHttpError(403, 'forbidden', 'Bạn không có quyền quản lý tổ đội.');
    }
    return actor;
  }
}

function mapRosterForClient(roster: TeamRoster): TeamsListResponse {
  return {
    version: roster.version,
    teams: roster.teams.map((team) => ({
      id: team.id,
      name: team.name,
      memberCount: team.members.length,
      members: team.members.map((member) => ({ ...member })),
    })),
  };
}
