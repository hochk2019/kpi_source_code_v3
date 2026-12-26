import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import pg from 'pg';

import {
  assessCutoverStackConfig,
  formatCutoverVerifyReport,
  parseCutoverEnvText,
  probeCutoverDatabase,
  readCutoverDbConfig,
} from './verify-cutover-test-stack-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function parseArgs(argv) {
  let envFile = path.join(repoRoot, '.env.cutover.local');
  let probeDb = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--probe-db') probeDb = true;
    else if (arg === '--env-file') {
      envFile = argv[i + 1] ?? envFile;
      i += 1;
    }
  }
  return { envFile, probeDb };
}

async function main() {
  const { envFile, probeDb } = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(envFile)) {
    console.error(`Không tìm thấy file cấu hình: ${envFile}`);
    process.exit(1);
  }

  const env = parseCutoverEnvText(fs.readFileSync(envFile, 'utf8'));
  const config = readCutoverDbConfig(env);
  const assessment = assessCutoverStackConfig(config);
  console.log(formatCutoverVerifyReport(assessment));

  if (!assessment.ok) {
    process.exit(1);
  }

  if (!probeDb) {
    process.exit(0);
  }

  const client = new pg.Client({
    host: config.host,
    port: Number(config.port),
    database: config.database,
    user: config.runtimeUser,
    password: config.runtimePass,
    connectionTimeoutMillis: 5_000,
  });

  try {
    await client.connect();
    const probe = await probeCutoverDatabase({
      query: async (sql) => client.query(sql),
    });
    if (!probe.ok) {
      console.error('Kiểm tra kết nối kho thử thất bại:');
      for (const reason of probe.blockers) console.error(`- ${reason}`);
      process.exit(1);
    }
    console.log(`Đã xác nhận kho đang chạy: ${probe.database} (cổng nội bộ ${probe.port ?? 'n/a'}, cổng truy cập ${config.port}).`);
  } catch (error) {
    console.error(
      'Không kết nối được PostgreSQL thử — bật container kpi-cutover-db trước, không đổi cấu hình tự ý.',
    );
    console.error('Mã lỗi kết nối', error?.code ?? 'unknown');
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
}

main();
