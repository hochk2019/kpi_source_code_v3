export const HQ_HISTORY_LIMIT = 500;

const DECL_PATCH_BATCH_SIZE = 200;
const AGENCY_SPLIT_REGEX = /[\s,;|\n]+/;

const HQ_SAVE_STEP_LABELS = Object.freeze({
  "mst-company": "tên công ty ở Gán MST",
  declarations: "Đại lý HQ trên tờ khai",
});

/** Đại lý HQ đã lưu xong nhưng một bước kéo theo (tên công ty ở Gán MST, Đại lý HQ trên tờ khai) chưa chạy được. */
export class HqSaveStepError extends Error {
  constructor(failedSteps) {
    super("Đã lưu Đại lý HQ nhưng chưa cập nhật xong dữ liệu liên quan.");
    this.name = "HqSaveStepError";
    this.agenciesSaved = true;
    this.failedSteps = failedSteps;
  }
}

/** Câu hiện cho người dùng: nói rõ Đại lý HQ đã lưu và bước nào chưa xong; lỗi khác trả nguyên câu của lỗi. */
export function formatHqSaveStepError(error) {
  if (!(error instanceof HqSaveStepError)) {
    return error?.message || "";
  }
  const steps = error.failedSteps.map((entry) => `${HQ_SAVE_STEP_LABELS[entry.step] || entry.step} (${entry.message})`);
  return `Đã lưu Đại lý HQ. Chưa cập nhật được: ${steps.join("; ")}. Vui lòng thử lại.`;
}

export function createHQAgencyStore({
  getItem = () => null,
  declarationsWriteApi = null,
  patchDeclRows = null,
  updateCachedItem = () => { },
  getDeclarationKey = (row) => String(row?.key ?? ""),
  declKey = "decl_rows_v1",
  pushAuditLog = null,
  normalizeStr = (value) => String(value ?? "").trim(),
  normalizeMST = (value) => String(value ?? "").replace(/\D/g, ""),
  safeParse = (_json, fallback) => fallback,
  getMSTMap = () => [],
  syncMstCompanyNames = async () => ({ updated: 0, rows: [] }),
  getDeclRows = () => [],
  hqKey = "hq_agencies_v1",
  hqHistoryKey = "hq_history_v1",
  historyLimit = HQ_HISTORY_LIMIT,
} = {}) {
  function getHQAgenciesRaw() {
    return safeParse(getItem(hqKey), []);
  }

  function parseAgencyList(value) {
    if (Array.isArray(value)) {
      return Array.from(
        new Set(value.map((item) => normalizeStr(item)).filter(Boolean)),
      );
    }

    const text = normalizeStr(value);
    if (!text) return [];

    return Array.from(
      new Set(
        text
          .split(AGENCY_SPLIT_REGEX)
          .map((item) => normalizeStr(item))
          .filter(Boolean),
      ),
    );
  }

  function formatAgencyList(list) {
    if (!Array.isArray(list) || list.length === 0) return "";
    return list.join(", ");
  }

  function sanitizeAgencyRow(row) {
    const record = row && typeof row === "object" ? row : {};
    const mst = normalizeMST(record?.mst);
    if (!mst) return null;

    const company = normalizeStr(
      record?.company ?? record?.cong_ty ?? record?.customer ?? "",
    );
    const agents = parseAgencyList(
      record?.agents ??
      record?.agent ??
      record?.agency ??
      record?.dai_ly ??
      record?.dai_ly_hq ??
      record?.["Đại lý HQ"] ??
      record?.["Dai ly HQ"],
    );

    return {
      mst,
      company,
      agent: formatAgencyList(agents),
      agents,
    };
  }

  function getHQAgencies() {
    const raw = getHQAgenciesRaw();
    const rows = Array.isArray(raw) ? raw : [];
    const sanitized = rows.map(sanitizeAgencyRow).filter(Boolean);
    sanitized.sort((a, b) => {
      const byCompany = a.company.localeCompare(b.company, "vi", { sensitivity: "base" });
      if (byCompany !== 0) return byCompany;
      return a.mst.localeCompare(b.mst);
    });
    return sanitized;
  }

  function mapHQAgenciesByMST() {
    const map = new Map();
    for (const row of getHQAgencies()) {
      if (!row) continue;
      map.set(row.mst, row);
    }
    return map;
  }

  function mergeAgencyEntries(target = [], incoming = []) {
    const merged = new Set();

    for (const value of Array.isArray(target) ? target : []) {
      const normalized = normalizeStr(value);
      if (normalized) merged.add(normalized);
    }

    for (const value of Array.isArray(incoming) ? incoming : []) {
      const normalized = normalizeStr(value);
      if (normalized) merged.add(normalized);
    }

    return Array.from(merged);
  }

  function getHQHistoryEntries(limit = historyLimit) {
    const raw = safeParse(getItem(hqHistoryKey), []);
    const list = Array.isArray(raw) ? raw.filter((entry) => entry && entry.mst) : [];
    if (!Number.isFinite(limit) || limit <= 0) return list;
    return list.slice(0, limit);
  }

  function getHQHistoryForMST(mst, limit = 50) {
    const target = normalizeMST(mst);
    if (!target) return [];

    const entries = getHQHistoryEntries(historyLimit).filter((entry) => entry.mst === target);
    if (!Number.isFinite(limit) || limit <= 0) return entries;
    return entries.slice(0, limit);
  }

  function applyAgenciesToDeclRows(rows, agencyMapParam = null) {
    const list = Array.isArray(rows) ? rows : [];
    const agencyMap =
      agencyMapParam instanceof Map ? agencyMapParam : mapHQAgenciesByMST();
    if (!agencyMap || agencyMap.size === 0) return list;

    return list.map((row) => {
      const mst = normalizeMST(row?.mst);
      if (!mst) return row;

      const info = agencyMap.get(mst);
      if (!info) return row;

      const desiredCompany = normalizeStr(info?.company ?? "");
      const desiredAgents = Array.isArray(info?.agents)
        ? info.agents.map((value) => normalizeStr(value)).filter(Boolean)
        : parseAgencyList(info?.agent);
      const desiredAgent = desiredAgents.length > 0 ? formatAgencyList(desiredAgents) : "";

      let next = row;
      const ensureClone = () => {
        if (next === row) {
          next = { ...row };
        }
      };

      if (desiredCompany) {
        const currentCompany = normalizeStr(row?.cong_ty ?? row?.customer ?? "");
        if (currentCompany !== desiredCompany) {
          ensureClone();
          next.cong_ty = desiredCompany;
          next.customer = desiredCompany;
        }
      }

      if (desiredAgent) {
        const currentAgent = normalizeStr(
          row?.agency ??
          row?.dai_ly ??
          row?.dai_ly_hq ??
          row?.["Đại lý HQ"] ??
          row?.["Dai ly HQ"] ??
          "",
        );
        if (currentAgent !== desiredAgent) {
          ensureClone();
          next.agency = desiredAgent;
          next.dai_ly = desiredAgent;
          next.dai_ly_hq = desiredAgent;
          next["Đại lý HQ"] = desiredAgent;
          next["Dai ly HQ"] = desiredAgent;
        }
      }

      if (desiredAgents.length > 0) {
        ensureClone();
        next.agents = desiredAgents;
      }

      return next;
    });
  }

  /** Cập nhật Đại lý HQ trên các tờ khai đang có theo `agencyByMst` (Map MST → Đại lý HQ); PATCH theo lô 200 dòng. */
  async function syncDeclarationsWithAgencies(agencyByMst, { actor = "system" } = {}) {
    const existingDecls = getDeclRows();
    const reannotatedDecls = applyAgenciesToDeclRows(existingDecls, agencyByMst);
    const agencyOf = (row) => normalizeStr(row?.agency ?? "");
    const patches = [];
    const cacheRows = existingDecls.slice();

    reannotatedDecls.forEach((row, index) => {
      if (row === existingDecls[index]) return;
      if (agencyOf(row) === agencyOf(existingDecls[index])) return;
      const key = getDeclarationKey(row);
      if (!key) return;
      patches.push({ key, updates: { agency: row.agency } });
      cacheRows[index] = row;
    });
    if (patches.length === 0) return 0;

    if (typeof patchDeclRows !== "function") {
      throw new Error("patchDeclRows chưa được cấu hình cho hqAgencyStore.");
    }
    for (let i = 0; i < patches.length; i += DECL_PATCH_BATCH_SIZE) {
      await patchDeclRows(patches.slice(i, i + DECL_PATCH_BATCH_SIZE), {
        actor,
        detail: "Đồng bộ Đại lý HQ với dữ liệu tờ khai hiện có",
      });
    }
    updateCachedItem(declKey, JSON.stringify(cacheRows));
    return patches.length;
  }

  async function upsertHQAgencies(rows, { actor = "system", detail = "" } = {}) {
    const previousRows = getHQAgencies();
    const sanitized = Array.isArray(rows) ? rows.map(sanitizeAgencyRow).filter(Boolean) : [];
    const dedup = new Map();

    for (const row of sanitized) {
      const prev = dedup.get(row.mst) || {};
      dedup.set(row.mst, {
        mst: row.mst,
        company: row.company || prev.company || "",
        agents: mergeAgencyEntries(prev.agents, row.agents),
      });
    }

    const finalRows = Array.from(dedup.values()).map((row) => ({
      mst: row.mst,
      company: row.company || "",
      agents: mergeAgencyEntries([], row.agents),
      agent: formatAgencyList(row.agents),
    }));

    finalRows.sort((a, b) => {
      const byCompany = a.company.localeCompare(b.company, "vi", { sensitivity: "base" });
      if (byCompany !== 0) return byCompany;
      return a.mst.localeCompare(b.mst);
    });

    // W8: máy chủ giữ danh mục và tự ghi lịch sử; cache chỉ đổi sau khi mọi lệnh API thành công.
    if (!declarationsWriteApi) {
      throw new Error("declarationsWriteApi chưa được cấu hình cho hqAgencyStore.");
    }
    const agentsKey = (row) => formatAgencyList(row?.agents ?? parseAgencyList(row?.agent));
    const previousByMst = new Map(previousRows.map((row) => [row.mst, row]));
    const finalMsts = new Set(finalRows.map((row) => row.mst));

    for (const row of previousRows) {
      if (finalMsts.has(row.mst)) continue;
      await declarationsWriteApi.deleteHqAgency(row.mst);
    }
    for (const row of finalRows) {
      const prev = previousByMst.get(row.mst);
      if (prev && prev.company === row.company && agentsKey(prev) === agentsKey(row)) continue;
      await declarationsWriteApi.upsertHqAgency({
        mst: row.mst,
        company: row.company,
        agents: row.agents,
      });
    }
    updateCachedItem(hqKey, JSON.stringify(finalRows));

    if (typeof pushAuditLog === "function") {
      pushAuditLog({
        actor,
        action: "hq.save",
        detail: detail || `Cập nhật ${finalRows.length} cấu hình đại lý HQ`,
      });
    }

    const finalByMst = new Map(finalRows.map((row) => [row.mst, row]));

    // Đại lý HQ đã lưu xong. Hai bước kéo theo chạy lần lượt và đều chạy dù bước trước lỗi; bước lỗi được báo đích danh.
    const failedSteps = [];
    try {
      const items = [];
      for (const row of getMSTMap()) {
        const info = finalByMst.get(row.mst);
        if (!info || !info.company || normalizeStr(row.company) === info.company) continue;
        if (!items.some((item) => item.mst === row.mst)) items.push({ mst: row.mst, company: info.company });
      }
      if (items.length > 0) {
        await syncMstCompanyNames(items, { actor });
      }
    } catch (error) {
      failedSteps.push({ step: "mst-company", message: error?.message || "lỗi không rõ" });
    }
    try {
      await syncDeclarationsWithAgencies(finalByMst, { actor });
    } catch (error) {
      failedSteps.push({ step: "declarations", message: error?.message || "lỗi không rõ" });
    }
    if (failedSteps.length > 0) {
      throw new HqSaveStepError(failedSteps);
    }

    return finalRows.length;
  }

  async function saveHQAgencyRow(row, { actor = "system", previousMst = "", detail = "" } = {}) {
    const sanitized = sanitizeAgencyRow(row);
    if (!sanitized) {
      throw new Error("Mã số thuế không hợp lệ khi lưu đại lý HQ");
    }

    const targetMst = sanitized.mst;
    const prevKey = normalizeMST(previousMst);
    const current = getHQAgencies();
    const preserved = [];

    for (const item of current) {
      if (!item?.mst) continue;
      if (item.mst === targetMst) continue;
      if (prevKey && item.mst === prevKey) continue;
      preserved.push(item);
    }

    preserved.push({
      mst: sanitized.mst,
      company: sanitized.company,
      agents: sanitized.agents,
      agent: sanitized.agent,
    });

    await upsertHQAgencies(preserved, {
      actor,
      detail: detail || `Cập nhật đại lý HQ cho MST ${targetMst}`,
    });

    return sanitized;
  }

  async function deleteHQAgencyRow(mst, { actor = "system", detail = "" } = {}) {
    const target = normalizeMST(mst);
    if (!target) return 0;

    const current = getHQAgencies();
    const next = current.filter((row) => row?.mst !== target);
    if (next.length === current.length) return 0;

    await upsertHQAgencies(next, {
      actor,
      detail: detail || `Xóa đại lý HQ cho MST ${target}`,
    });

    return 1;
  }

  return {
    applyAgenciesToDeclRows,
    deleteHQAgencyRow,
    formatAgencyList,
    getHQAgencies,
    getHQAgenciesRaw,
    getHQHistoryEntries,
    getHQHistoryForMST,
    mapHQAgenciesByMST,
    parseAgencyList,
    saveHQAgencyRow,
    syncDeclarationsWithAgencies,
    upsertHQAgencies,
  };
}
