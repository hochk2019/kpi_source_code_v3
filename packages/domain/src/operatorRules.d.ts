export interface OperatorFacts {
  isImportXml: boolean;
  officialPc: string;
  officialAt: string;
  officialLocal: boolean;
  provisionalPc: string;
  provisionalAt: string;
  draftPc: string;
  draftFields: number;
  draftLastAt: string;
}

export interface MachineOwnerPeriod {
  pcName: string;
  staffName: string;
  effective_from: string;
  effective_to: string;
}

export interface TransmitInfo {
  pc: string;
  at: string;
  kind: 'official' | 'provisional' | 'none';
  local: boolean;
}

export interface ResolveOperatorInput {
  facts: OperatorFacts | null;
  machines: Map<string, string>;
  owners: readonly MachineOwnerPeriod[];
  declaredAt: string;
}

export interface ResolvedOperator {
  pc: string;
  source: 'official' | 'draft' | 'provisional' | 'none';
  outcome: 'staff' | 'pending' | 'external' | 'shared_only' | 'none';
  staff: string;
}

export type OperatorStateName =
  | 'no_data'
  | 'settled_actual'
  | 'settled_keep'
  | 'auto_split'
  | 'external'
  | 'pending_machine'
  | 'shared_only'
  | 'unassigned'
  | 'match'
  | 'mismatch';

export interface OperatorStateInput extends ResolveOperatorInput {
  decision: '' | 'actual' | 'keep' | 'auto';
  assignee: string;
}

export interface OperatorStateResult {
  state: OperatorStateName;
  actualStaff: string;
  transmitPc: string;
  transmitSource: 'official' | 'draft' | 'provisional' | 'none';
}

export interface RosterMemberNames {
  name: string;
  aliases?: readonly string[];
}

export interface StaffDeclarationCount {
  staffName: string;
  declarations: number;
}

export declare function normalizePcName(value: unknown): string;
export declare function fold(text: unknown): string;
export declare function samePerson(a: unknown, b: unknown): boolean;
export declare function transmitOf(facts: OperatorFacts | null): TransmitInfo;
export declare function ownerOn(owners: readonly MachineOwnerPeriod[], pcName: string, isoDate: string): string;
export declare function resolveOperator(input: ResolveOperatorInput): ResolvedOperator;
export declare function operatorState(input: OperatorStateInput): OperatorStateResult;
export declare function suggestOwner(pcName: string, roster: readonly RosterMemberNames[]): string;
export declare function splitSuggestion(
  byStaff: readonly StaffDeclarationCount[],
  options?: { minTotal?: number; minShare?: number },
): { suggest: boolean; people: string[] } | null;
