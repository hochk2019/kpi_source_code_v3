export type ReportDeliveryRun = {
  id: string;
  scheduleId: string;
  periodKey: string;
  recipients: string[];
  status: 'sent' | 'failed';
  error: string;
  attachmentName: string;
  createdAt: string;
};

export type ReportDeliveryStore = {
  listRuns(limit?: number): Promise<ReportDeliveryRun[]>;
  findRun(scheduleId: string, periodKey: string): Promise<ReportDeliveryRun | null>;
  insertRun(run: ReportDeliveryRun): Promise<ReportDeliveryRun>;
};

export function createMemoryReportDeliveryStore(seed: ReportDeliveryRun[] = []): ReportDeliveryStore {
  const runs = [...seed];

  return {
    async listRuns(limit = 100) {
      return runs
        .slice()
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, limit);
    },
    async findRun(scheduleId, periodKey) {
      return runs.find((run) => run.scheduleId === scheduleId && run.periodKey === periodKey) ?? null;
    },
    async insertRun(run) {
      const existing = runs.find((item) => item.scheduleId === run.scheduleId && item.periodKey === run.periodKey);
      if (existing) {
        return existing;
      }
      runs.push(run);
      return run;
    },
  };
}

type Queryable = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>;
};

function asRecipients(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || '').trim()).filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value) as unknown;
      return asRecipients(parsed);
    } catch {
      return value.split(/[;,]/).map((item) => item.trim()).filter(Boolean);
    }
  }
  return [];
}

function mapRow(row: Record<string, unknown>): ReportDeliveryRun {
  return {
    id: String(row.id ?? ''),
    scheduleId: String(row.schedule_id ?? ''),
    periodKey: String(row.period_key ?? ''),
    recipients: asRecipients(row.recipients),
    status: row.status === 'failed' ? 'failed' : 'sent',
    error: String(row.error ?? ''),
    attachmentName: String(row.attachment_name ?? ''),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ''),
  };
}

export function createPostgresReportDeliveryStore(pool: Queryable): ReportDeliveryStore {
  return {
    async listRuns(limit = 100) {
      const result = await pool.query(
        `SELECT id, schedule_id, period_key, recipients, status, error, attachment_name, created_at
         FROM report_delivery_runs
         ORDER BY created_at DESC
         LIMIT $1`,
        [limit],
      );
      return result.rows.map(mapRow);
    },
    async findRun(scheduleId, periodKey) {
      const result = await pool.query(
        `SELECT id, schedule_id, period_key, recipients, status, error, attachment_name, created_at
         FROM report_delivery_runs
         WHERE schedule_id = $1 AND period_key = $2
         LIMIT 1`,
        [scheduleId, periodKey],
      );
      return result.rows[0] ? mapRow(result.rows[0]) : null;
    },
    async insertRun(run) {
      try {
        await pool.query(
          `INSERT INTO report_delivery_runs
            (id, schedule_id, period_key, recipients, status, error, attachment_name, created_at)
           VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8::timestamptz)`,
          [
            run.id,
            run.scheduleId,
            run.periodKey,
            JSON.stringify(run.recipients),
            run.status,
            run.error || null,
            run.attachmentName,
            run.createdAt,
          ],
        );
        return run;
      } catch (error) {
        const code = error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : '';
        if (code === '23505') {
          const existing = await this.findRun(run.scheduleId, run.periodKey);
          if (existing) {
            return existing;
          }
        }
        throw error;
      }
    },
  };
}

type ProjectionLike = {
  readValue(key: string): Promise<unknown>;
  writeValue(key: string, value: unknown): Promise<void>;
};

const PROJECTION_KEY = 'kpi_report_delivery_runs_v1';

export function createProjectionReportDeliveryStore(projections: ProjectionLike): ReportDeliveryStore {
  async function readAll(): Promise<ReportDeliveryRun[]> {
    const stored = await projections.readValue(PROJECTION_KEY);
    return Array.isArray(stored) ? (stored as ReportDeliveryRun[]) : [];
  }

  return {
    async listRuns(limit = 100) {
      const runs = await readAll();
      return runs
        .slice()
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, limit);
    },
    async findRun(scheduleId, periodKey) {
      const runs = await readAll();
      return runs.find((run) => run.scheduleId === scheduleId && run.periodKey === periodKey) ?? null;
    },
    async insertRun(run) {
      const runs = await readAll();
      const existing = runs.find((item) => item.scheduleId === run.scheduleId && item.periodKey === run.periodKey);
      if (existing) {
        return existing;
      }
      runs.push(run);
      await projections.writeValue(PROJECTION_KEY, runs);
      return run;
    },
  };
}
