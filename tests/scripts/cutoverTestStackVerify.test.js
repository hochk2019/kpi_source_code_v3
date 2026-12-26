import { describe, expect, it } from "vitest";

import {
  EXPECTED_TEST_DATABASE,
  assessCutoverStackConfig,
  assessDatabaseProbe,
  formatCutoverVerifyReport,
  parseCutoverEnvText,
  probeCutoverDatabase,
  readCutoverDbConfig,
} from "../../scripts/verify-cutover-test-stack-core.mjs";

const FIXTURE_ENV_OK = `
KPI_CUTOVER_PG_DB=kpi_cutover
KPI_CUTOVER_PG_HOST=127.0.0.1
KPI_CUTOVER_PG_HOST_PORT=25433
KPI_CUTOVER_PG_PORT=25433
KPI_CUTOVER_PG_RUNTIME_USER=runtime_user
KPI_CUTOVER_PG_RUNTIME_PASS=runtime_pass
`;

const FIXTURE_ENV_WRONG_DB = FIXTURE_ENV_OK.replace("kpi_cutover", "kpi_prod");

describe("verify-test-stack-core", () => {
  it("đọc file cấu hình giả và nhận diện đúng kho kpi_cutover với cổng", () => {
    const env = parseCutoverEnvText(FIXTURE_ENV_OK);
    const config = readCutoverDbConfig(env);
    expect(config?.database).toBe(EXPECTED_TEST_DATABASE);
    expect(config?.port).toBe("25433");

    const assessment = assessCutoverStackConfig(config);
    expect(assessment.ok).toBe(true);
    expect(assessment.blockers).toHaveLength(0);
    expect(formatCutoverVerifyReport(assessment)).toContain("kpi_cutover");
    expect(formatCutoverVerifyReport(assessment)).toContain("25433");
  });

  it("từ chối cấu hình trỏ sang kho khác kpi_cutover", () => {
    const config = readCutoverDbConfig(parseCutoverEnvText(FIXTURE_ENV_WRONG_DB));
    const assessment = assessCutoverStackConfig(config);
    expect(assessment.ok).toBe(false);
    expect(assessment.blockers.join(" ")).toMatch(/kpi_prod/);
  });

  it("nhận đúng kho khi Docker chuyển cổng ngoài 25433 vào cổng nội bộ 5432", async () => {
    const probe = await probeCutoverDatabase({
      query: async (sql) => {
        if (sql.includes("current_database")) {
          return { rows: [{ database: "kpi_cutover" }] };
        }
        return { rows: [{ port: 5432 }] };
      },
    });
    expect(probe.ok).toBe(true);

    const wrongDb = assessDatabaseProbe({ database: "postgres", port: 5432 });
    expect(wrongDb.ok).toBe(false);
  });

  it("từ chối máy chủ ngoài máy cục bộ và số cổng bất hợp lệ", () => {
    const config = readCutoverDbConfig(parseCutoverEnvText(FIXTURE_ENV_OK));
    const check = assessCutoverStackConfig({ ...config, host: "192.0.2.5", port: "70000" });
    expect(check.ok).toBe(false);
    expect(check.blockers).toHaveLength(2);
  });
});
