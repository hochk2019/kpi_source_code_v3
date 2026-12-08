export interface TeamTimelinePeriod {
  teamId: string;
  team: string;
  /** 'yyyy-mm-dd' hoặc null (từ đầu). */
  from: string | null;
  /** 'yyyy-mm-dd' hoặc null (đến nay). */
  to: string | null;
}

export interface TeamTimelinePerson {
  memberId: string;
  name: string;
  active: boolean;
  leftOn: string | null;
  periods: TeamTimelinePeriod[];
}

export interface TeamTimeline {
  byKey: Map<string, TeamTimelinePerson>;
  kindLookup: { byId: Map<string, true>; byName: Map<string, true> };
}

export interface TeamMemberResolution {
  known: boolean;
  name: string;
  team: string;
  memberId: string;
  /** true khi tổ của period được chọn là nhóm quản lý: chỉ đếm số tờ, không tính điểm. */
  countOnly: boolean;
}

/** 'yyyy-mm' -> ngày cuối tháng 'yyyy-mm-dd'; không phải yyyy-mm: ''. */
export function lastDayOfMonth(ym: unknown): string;

/** Dựng timeline từ roster đã sanitize; không bao giờ ném lỗi. */
export function buildTeamTimeline(roster: unknown): TeamTimeline;

/** Tổ của người có tên rawName tại ngày ymd (design mục 3). */
export function resolveTeamMember(timeline: TeamTimeline, rawName: unknown, ymd: unknown): TeamMemberResolution;

/** Các period của một người, cũ trước; không có period: một period tổ hiện tại from/to null; không có trong roster: []. */
export function periodsOfMember(roster: unknown, memberId: unknown): TeamTimelinePeriod[];
