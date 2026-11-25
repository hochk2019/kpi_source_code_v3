import { describe, expect, it, vi } from 'vitest';

import { writeSharedSyncValue } from '../../server-v4/src/app/shared-sync/sharedSyncStorage.ts';

describe('writeSharedSyncValue write guard', () => {
  it.each(['decl_rows_v1', 'import_logs_v1', 'ui_layout_config_v1', 'kpi_adjustments_v1', 'kpi_rules_v2', 'mst_rows_v2', 'mst_history_v1'])('does not write key %s on the server', async (key) => {
    const touch = vi.fn();
    const persistence = new Proxy({}, { get: () => ({ writeRoster: touch, writeRosterWithSync: touch, writeValue: touch }) });

    await expect(writeSharedSyncValue(persistence, key, [])).resolves.toBeUndefined();
    expect(touch).not.toHaveBeenCalled();
  });
});
