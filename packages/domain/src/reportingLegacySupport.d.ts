export { KPI_ADJUSTMENT_CATEGORY_CONFIG } from './kpiAdjustments.js';

export function roundAdjustmentPoint(value: number, precision?: number): number;
export function normalizeStr(s: unknown): string;
export function normalizeName(name: unknown): string;

export function toISODate(
  d: unknown,
  options?: { preferMonthFirst?: boolean },
): string;

export function isExportByNumber(soTk: unknown): boolean;
export function isImportByNumber(soTk: unknown): boolean;
export function isExportByType(loaiHinh: unknown): boolean;
export function isImportByType(loaiHinh: unknown): boolean;
export function isExportDecl(soTk: unknown, loaiHinh: unknown): boolean;

export interface RosterMember {
  id: string;
  name: string;
  notes?: string;
  aliases?: string[];
}

export interface RosterTeam {
  id: string;
  name: string;
  leadMemberId?: string;
  members: RosterMember[];
}

export interface RosterDepartedMember {
  id: string;
  name: string;
  notes?: string;
  aliases?: string[];
  leftOn: string;
  lastTeamId: string;
}

export interface RosterMembership {
  memberId: string;
  teamId: string;
  from: string | null;
  to: string | null;
}

export interface Roster {
  version: number;
  revision?: number;
  teams: RosterTeam[];
  departed?: RosterDepartedMember[];
  formerTeams?: Array<{ id: string; name: string }>;
  memberships?: RosterMembership[];
}

export function mapMemberNamesToTeams(
  source: Record<string, unknown> | null | undefined,
): Map<string, { team: string; name: string }>;
