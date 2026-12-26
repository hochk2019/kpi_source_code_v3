/** @typedef {{ host: string; port: string; database: string; runtimeUser: string; runtimePass: string }} CutoverDbConfig */

export const EXPECTED_TEST_DATABASE = 'kpi_cutover';
export const EXPECTED_DB_CONTAINER = 'kpi-cutover-db';
export const DEFAULT_API_PORT = '5001';
export const DEFAULT_UI_PORT = '4180';

const ENV_LINE_RE = /^([A-Z0-9_]+)=(.*)$/;

/**
 * @param {string} text
 * @returns {Record<string, string>}
 */
export function parseCutoverEnvText(text) {
  const env = {};
  for (const line of String(text).split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = ENV_LINE_RE.exec(trimmed);
    if (match) env[match[1]] = match[2];
  }
  return env;
}

/**
 * @param {Record<string, string>} env
 * @returns {CutoverDbConfig | null}
 */
export function readCutoverDbConfig(env) {
  if (!env || typeof env !== 'object') return null;
  const host = env.KPI_CUTOVER_PG_HOST;
  const port = env.KPI_CUTOVER_PG_PORT || env.KPI_CUTOVER_PG_HOST_PORT;
  const database = env.KPI_CUTOVER_PG_DB;
  const runtimeUser = env.KPI_CUTOVER_PG_RUNTIME_USER;
  const runtimePass = env.KPI_CUTOVER_PG_RUNTIME_PASS;
  if (!host || !port || !database || !runtimeUser || !runtimePass) return null;
  return { host, port, database, runtimeUser, runtimePass };
}

/**
 * @param {CutoverDbConfig} config
 */
export function assessCutoverStackConfig(config) {
  const lines = [];
  const blockers = [];

  if (!config) {
    blockers.push('Thiếu biến KPI_CUTOVER_PG_* trong file cấu hình môi trường thử.');
    return { ok: false, lines, blockers, config: null };
  }

  lines.push(`Kho dữ liệu thử (cấu hình): ${config.database}`);
  lines.push(`Cổng PostgreSQL (máy host): ${config.port} @ ${config.host}`);
  lines.push(`API mục tiêu: 127.0.0.1:${DEFAULT_API_PORT}`);
  lines.push(`Giao diện mục tiêu: 127.0.0.1:${DEFAULT_UI_PORT}`);

  if (config.database !== EXPECTED_TEST_DATABASE) {
    blockers.push(
      `Sai tên kho: cấu hình ghi "${config.database}", chỉ cho phép "${EXPECTED_TEST_DATABASE}".`,
    );
  }

  if (!['127.0.0.1', 'localhost', '::1'].includes(config.host)) {
    blockers.push('Kho thử phải truy cập qua địa chỉ cục bộ của máy.');
  }
  if (!/^\d+$/.test(config.port) || Number(config.port) < 1 || Number(config.port) > 65535) {
    blockers.push('Cổng PostgreSQL của kho thử không hợp lệ.');
  }
  const ok = blockers.length === 0;
  if (ok) {
    lines.push('Cấu hình khớp kho thử kpi_cutover — có thể tiếp tục bước tiếp theo.');
  } else {
    lines.push('Dừng: không tự đổi sang kho khác. Sửa file cấu hình hoặc Docker cutover rồi chạy lại.');
  }

  return { ok, lines, blockers, config };
}

/**
 * @param {{ database: string; port: string | number }} observed
 */
export function assessDatabaseProbe(observed) {
  const blockers = [];
  if (observed.database !== EXPECTED_TEST_DATABASE) {
    blockers.push(
      `Kho đang kết nối là "${observed.database}", không phải "${EXPECTED_TEST_DATABASE}".`,
    );
  }
  // Docker có thể công bố một cổng khác với cổng PostgreSQL trả về.
  return { ok: blockers.length === 0, blockers };
}

/**
 * @param {{ ok: boolean; lines: string[]; blockers: string[] }} assessment
 */
export function formatCutoverVerifyReport(assessment) {
  const out = [...assessment.lines];
  if (assessment.blockers?.length) {
    out.push('Lý do dừng:');
    for (const reason of assessment.blockers) out.push(`- ${reason}`);
  }
  return out.join('\n');
}

/**
 * @param {{ query: (sql: string) => Promise<{ rows: Array<Record<string, unknown>> }> }} deps
 */
export async function probeCutoverDatabase(deps) {
  const dbRow = await deps.query('SELECT current_database() AS database');
  const portRow = await deps.query('SELECT inet_server_port() AS port');
  const database = String(dbRow.rows[0]?.database ?? '');
  const port = portRow.rows[0]?.port ?? null;
  const assessment = assessDatabaseProbe({ database, port });
  return {
    database,
    port,
    ...assessment,
  };
}
