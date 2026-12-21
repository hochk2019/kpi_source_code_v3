import { describe, expect, it } from 'vitest';

import { leadingSqlVerb } from '../../server-v4/src/persistence/pgWriteVersion.ts';
import { createPostgresEcusOperatorsStore } from '../../server-v4/src/modules/ecus-operators/postgresEcusOperatorsStore.ts';
import { PostgresAgencyCatalogStore } from '../../server-v4/src/modules/hq-agencies/postgresAgencyCatalogStore.ts';

// Bộ đếm phiên bản dữ liệu coi câu bắt đầu bằng WITH là câu GHI (xoá cache báo cáo). Các câu đọc của
// tab Đại lý HQ / Máy tính (spec agency-machine-triage) phải bắt đầu bằng SELECT, nếu không mỗi lần mở
// tab sẽ làm báo cáo tính lại từ đầu.
function recordingPool() {
  const texts: string[] = [];
  return {
    texts,
    query: async (text: string) => {
      texts.push(text);
      return { rows: [], rowCount: 0 };
    },
  };
}

describe('câu đọc phân loại máy và tổng quan đại lý không làm tăng phiên bản dữ liệu', () => {
  it('readMachineEvidence, readOwnerGaps, readTriageSettings: chỉ SELECT', async () => {
    const pool = recordingPool();
    const store = createPostgresEcusOperatorsStore({ pool: pool as never });
    await store.readMachineEvidence('2025-11-16');
    await store.readOwnerGaps();
    await store.readTriageSettings();
    expect(pool.texts.length).toBe(7);
    expect(pool.texts.map(leadingSqlVerb)).toEqual(pool.texts.map(() => 'SELECT'));
  });

  it('readOverviewFacts: chỉ SELECT', async () => {
    const pool = recordingPool();
    await new PostgresAgencyCatalogStore(pool as never).readOverviewFacts('2026-12-21');
    expect(pool.texts.length).toBe(4);
    expect(pool.texts.map(leadingSqlVerb)).toEqual(['SELECT', 'SELECT', 'SELECT', 'SELECT']);
  });
});
