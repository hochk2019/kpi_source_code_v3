// admin-area-upgrade B4 (design 5.2): kieu dung chung cho todo rules.

export type TodoAction = {
  label: string;
  href: string;
  requires: string[];
};

export type Todo = {
  id: string;
  level: 'incident' | 'todo';
  text: string;
  action: TodoAction | null;
};

/** Shape toi thieu cua trang thai dong bo ECUS ma rule sync-failing can (port readSyncStatus). */
export type SyncStatusInput = {
  consecutiveFailures?: number;
  lastAttemptAt?: string | null;
  lastError?: string | null;
};

/** Shape toi thieu cua trang thai sao luu ma rule backup-stale can (port readBackupStatus). */
export type BackupStatusInput = {
  enabled?: boolean;
  lastSuccessAt?: string | null;
  lastError?: string | null;
  settingsChangedAt?: string | null;
};

export type NewMachineLoginPair = {
  ip: string;
  username: string;
  machineName: string | null;
};

export type StoredCheckFinding = {
  id: string;
  count: number;
  sample: string[];
};

/**
 * Deps cua engine todo: moi rule doc nguon cua no qua mot reader.
 * Reader vang mat = khong co nguon du lieu -> rule tra null (khong phai loi).
 * Reader throw -> rule bi bo qua va id cua no vao degraded (design 5.2).
 */
export type TodoRuleDeps = {
  now?: () => number;
  readSyncStatus?: () => Promise<SyncStatusInput | null>;
  readBackupStatus?: () => Promise<BackupStatusInput | null>;
  countDeclarationsWithoutStaff?: () => Promise<number>;
  countUnassignedMst?: () => Promise<number>;
  countServiceDeclarations?: () => Promise<number>;
  countPendingSlips?: () => Promise<number>;
  countDuplicateDeclarationGroups?: () => Promise<number>;
  readUnknownTypeCodes?: () => Promise<string[]>;
  listStaffWithoutAccount?: () => Promise<string[]>;
  listDepartedAccounts?: () => Promise<string[]>;
  listStaleAccounts?: () => Promise<string[]>;
  listNewMachineLogins?: () => Promise<NewMachineLoginPair[]>;
  readStoredCheckFindings?: () => Promise<StoredCheckFinding[]>;
};
