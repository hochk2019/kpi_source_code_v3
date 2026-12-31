import type { Pool } from 'pg';

type DeclarationIdentity = { number: string; mst: string; branch: string };

export type PendingDeclaration = DeclarationIdentity & {
  date: string;
  source: 'ecus' | 'file';
  ownerUsername?: string;
  sourceId: string;
  reason: 'official' | 'channel' | 'verify';
  rowNumber: number;
  message: string;
};

// Khi có bản chính thức, dọn cả bản chờ cũ hơn, giữ bản sửa có hậu tố cao hơn.
function family(row: DeclarationIdentity): string {
  return JSON.stringify([row.number.slice(0, 11), row.mst, row.branch]);
}

const recordSql = `
WITH accepted AS (
  SELECT * FROM jsonb_to_recordset($2::jsonb) AS a(number text, mst text, branch text)
), resolved AS (
  DELETE FROM declaration_pending p USING accepted a
  WHERE p.tax_code = a.mst AND p.branch_code = a.branch
    AND left(p.declaration_no, 11) = left(a.number, 11)
    AND p.declaration_no <= a.number
)
INSERT INTO declaration_pending (declaration_no, tax_code, branch_code, source, detail)
SELECT item->>'number', item->>'mst', item->>'branch', item->>'source', item
FROM jsonb_array_elements($1::jsonb) AS input(item)
ON CONFLICT (declaration_no, tax_code, branch_code, source)
DO UPDATE SET detail = EXCLUDED.detail`;

export class PostgresDeclarationPending {
  constructor(private readonly pool: Pick<Pool, 'query'>) {}

  async list(): Promise<PendingDeclaration[]> {
    const result = await this.pool.query<{ detail: PendingDeclaration }>(
      'SELECT detail FROM declaration_pending ORDER BY updated_at DESC, declaration_no, tax_code, branch_code, source',
    );
    return result.rows.map(row => row.detail);
  }

  async record(pending: PendingDeclaration[], accepted: DeclarationIdentity[]): Promise<void> {
    if (!pending.length && !accepted.length) return;
    const latest = new Map<string, DeclarationIdentity>();
    for (const input of accepted) {
      const row = input.number.length === 11 ? { ...input, number: input.number + '0' } : input;
      const key = family(row);
      if ((latest.get(key)?.number ?? '') < row.number) latest.set(key, row);
    }
    const queued = new Map<string, PendingDeclaration>();
    for (const row of pending) {
      if ((latest.get(family(row))?.number ?? '') >= row.number) continue;
      queued.set(JSON.stringify([row.number, row.mst, row.branch, row.source]), row);
    }
    await this.pool.query(recordSql, [JSON.stringify([...queued.values()]), JSON.stringify([...latest.values()])]);
  }
}
