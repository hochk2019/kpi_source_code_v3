import type { EcusStatus } from '../importWorkspaceTypes';

export type EcusConnectionState =
  | { state: 'loading' }
  | { state: 'ready'; label: string; checkedAt: string; activeProfileName?: string }
  | { state: 'not_configured'; activeProfileName?: string }
  | { state: 'timeout'; message: string; activeProfileName?: string }
  | { state: 'error'; message: string; activeProfileName?: string };

/** Ánh xạ phản hồi `readEcusStatus()` sang trạng thái kết nối hiển thị. */
function activeProfileName(status: EcusStatus): string | undefined {
  const name = status.config?.activeProfile?.name;
  return typeof name === 'string' && name.trim() ? name : undefined;
}

export function mapEcusStatusToConnection(status: EcusStatus): EcusConnectionState {
  const db = status.database as { ok?: unknown; state?: unknown; message?: unknown };
  const profileName = activeProfileName(status);
  if (db.ok === true) {
    const conn = status.config?.connection;
    return {
      state: 'ready',
      label: `${conn?.server ?? ''}/${conn?.database ?? ''}`,
      checkedAt: status.backend.checkedAt,
      activeProfileName: profileName,
    };
  }
  if (db.state === 'not_configured') return { state: 'not_configured', activeProfileName: profileName };
  const message = typeof db.message === 'string' ? db.message : '';
  if (db.state === 'timeout') return { state: 'timeout', message, activeProfileName: profileName };
  return { state: 'error', message, activeProfileName: profileName };
}
