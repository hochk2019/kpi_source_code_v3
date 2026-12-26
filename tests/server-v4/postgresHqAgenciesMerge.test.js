import { describe, expect, it } from 'vitest';

import { PostgresHqAgenciesStore } from '../../server-v4/src/modules/hq-agencies/postgresHqAgenciesStore.ts';

const NOW = '2026-12-25T03:00:00.000Z';

function createMergePool(initial = null) {
  const log = [];
  const state = {
    binding: initial
      ? { id: '11111111-1111-1111-1111-111111111111', mst: initial.mst, company: initial.company, agents: [...initial.agents] }
      : null,
  };

  const query = async (sql, params = []) => {
    const text = `${sql}`;
    log.push({ sql: text, params });
    if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') return { rows: [] };
    if (text.includes('pg_advisory_xact_lock')) return { rows: [] };
    if (text.includes('FROM tax_code_agency_bindings') && text.includes('FOR UPDATE')) {
      return state.binding
        ? { rows: [{ id: state.binding.id, company_name: state.binding.company }] }
        : { rows: [] };
    }
    if (text.includes('FROM tax_code_agency_binding_agents') && text.includes('SELECT')) {
      return { rows: (state.binding?.agents ?? []).map((agent_name, index) => ({ agent_name, agent_order: index })) };
    }
    if (text.includes('INSERT INTO tax_code_agency_bindings')) {
      const company = params[2];
      if (!state.binding) {
        state.binding = { id: '11111111-1111-1111-1111-111111111111', mst: params[1], company, agents: [] };
      } else if (company) {
        state.binding.company = company;
      }
      return { rows: [{ id: state.binding.id }] };
    }
    if (text.includes('DELETE FROM tax_code_agency_binding_agents')) {
      if (state.binding) state.binding.agents = [];
      return { rows: [], rowCount: 1 };
    }
    if (text.includes('INSERT INTO tax_code_agency_binding_agents')) {
      state.binding.agents[params[1]] = params[2];
      return { rows: [], rowCount: 1 };
    }
    return { rows: [{ id: state.binding?.id ?? '11111111-1111-1111-1111-111111111111' }], rowCount: 1 };
  };

  return {
    log,
    state,
    query,
    connect: async () => ({ query, release() {} }),
  };
}

describe('PostgresHqAgenciesStore.mergeBinding (M03)', () => {
  it('MST thuộc A: thêm B giữ A+B và tên cũ khi tên gửi lên trống', async () => {
    const pool = createMergePool({ mst: '0100000001', company: 'Công ty An Phát', agents: ['G&B'] });
    const stored = await new PostgresHqAgenciesStore(pool).mergeBinding(
      {
        mst: '0100000001',
        company: '',
        agents: ['FCL'],
        agent: 'FCL',
        updatedAt: NOW,
        updatedBy: 'admin',
      },
      [],
    );

    expect(stored.agents).toEqual(['G&B', 'FCL']);
    expect(stored.company).toBe('Công ty An Phát');
    expect(pool.state.binding.agents).toEqual(['G&B', 'FCL']);
    expect(pool.state.binding.company).toBe('Công ty An Phát');
    expect(pool.log.some(({ sql }) => sql.includes('pg_advisory_xact_lock'))).toBe(true);
    expect(pool.log.some(({ sql }) => sql.includes('FOR UPDATE'))).toBe(true);
  });

  it('bấm lại cùng đại lý không nhân đôi liên kết', async () => {
    const pool = createMergePool({ mst: '0100000001', company: 'Công ty An Phát', agents: ['G&B', 'FCL'] });
    const stored = await new PostgresHqAgenciesStore(pool).mergeBinding(
      {
        mst: '0100000001',
        company: '',
        agents: ['FCL'],
        agent: 'FCL',
        updatedAt: NOW,
        updatedBy: 'admin',
      },
      [],
    );

    expect(stored.agents).toEqual(['G&B', 'FCL']);
  });
});
