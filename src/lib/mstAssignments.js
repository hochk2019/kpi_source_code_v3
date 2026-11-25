export const MST_ASSIGNMENT_STATUS = Object.freeze({
  PENDING: "Chưa gán nhân viên",
  ASSIGNED: "Đã gán nhân viên",
});

const MST_ROW_FIELDS = ["mst", "company", "person_import", "person_export", "team", "effective_from", "effective_to", "status"];
const fieldText = (value) => String(value ?? "").trim();
const toWireRow = (row) => Object.fromEntries(MST_ROW_FIELDS.map((field) => [field, fieldText(row?.[field])]));
const wireKey = (row) => `${fieldText(row?.mst)}__${fieldText(row?.effective_from)}__${fieldText(row?.effective_to)}`;
const sameWireRow = (a, b) => MST_ROW_FIELDS.every((field) => a[field] === b[field]);
const SERVER_ROW_ERROR_REASONS = Object.freeze({
  mst_row_conflict: "conflict",
  mst_row_not_found: "not-found",
  mst_row_stale: "stale",
  invalid_request: "invalid",
});

/**
 * Lô thay đổi gửi máy chủ, so theo khóa dòng (MST + ngày bắt đầu + ngày kết thúc) trên các dòng đã chuẩn hóa:
 * chỉ có ở `nextRows` → create; chỉ có ở `baselineRows` → delete; có ở cả hai và khác ít nhất một trường → update.
 * Dòng giống hệt không được gửi. `update`/`delete` kèm `expected` (dòng gốc) để máy chủ nhận ra dòng đã bị người khác sửa.
 */
export function buildMstChanges(baselineRows, nextRows, resolveExpected = (row) => row) {
  const toMap = (rows) => new Map((Array.isArray(rows) ? rows : []).map((row) => [wireKey(row), toWireRow(row)]));
  const baseline = toMap(baselineRows);
  const next = toMap(nextRows);
  const keyOf = (row) => ({ mst: row.mst, effective_from: row.effective_from, effective_to: row.effective_to });
  const changes = [];
  for (const [key, row] of baseline) {
    if (!next.has(key)) changes.push({ op: "delete", key: keyOf(row), expected: resolveExpected(row) });
  }
  for (const [key, row] of next) {
    const before = baseline.get(key);
    if (before && !sameWireRow(before, row)) changes.push({ op: "update", key: keyOf(before), expected: resolveExpected(before), row });
  }
  for (const [key, row] of next) {
    if (!baseline.has(key)) changes.push({ op: "create", row });
  }
  return changes;
}

export function createMSTAssignmentStore({
  getItem = () => null,
  updateCachedItem = () => { },
  refreshSharedKeys = async () => { },
  mstApi = null,
  pushAuditLog = null,
  normalizeStr = (value) => String(value ?? "").trim(),
  normalizeMST = (value) => String(value ?? "").replace(/\D/g, ""),
  normalizeName = (value) => normalizeStr(value).toLowerCase(),
  toISODate = () => "",
  pickFirstValue = (_source, _keys, fallback) => fallback,
  safeParse = (_json, fallback) => fallback,
  mstKey = "mst_rows_v2",
  mstHistoryKey = "mst_history_v1",
  historyLimit = 500,
} = {}) {
  const mstStatusLookup = new Map(
    Object.values(MST_ASSIGNMENT_STATUS).map((label) => [normalizeName(label), label]),
  );

  function sanitizeMSTStatus(value) {
    const raw = normalizeStr(value);
    if (!raw) return "";

    const normalizedKey = normalizeName(raw);
    if (mstStatusLookup.has(normalizedKey)) {
      return mstStatusLookup.get(normalizedKey);
    }
    return raw;
  }

  function inferDefaultMSTStatus(row) {
    const hasImport = Boolean(normalizeStr(row?.person_import || ""));
    const hasExport = Boolean(normalizeStr(row?.person_export || ""));
    if (hasImport && hasExport) {
      return MST_ASSIGNMENT_STATUS.ASSIGNED;
    }
    return MST_ASSIGNMENT_STATUS.PENDING;
  }

  function compareMSTRows(a, b) {
    const byMST = a.mst.localeCompare(b.mst);
    if (byMST !== 0) return byMST;

    const fromA = a.effective_from || "";
    const fromB = b.effective_from || "";
    if (fromA !== fromB) {
      return fromA.localeCompare(fromB);
    }

    const toA = a.effective_to || "9999-12-31";
    const toB = b.effective_to || "9999-12-31";
    return toA.localeCompare(toB);
  }

  function makeMSTRowKey(row) {
    if (!row) return "";
    const mst = normalizeMST(row.mst);
    const effective = toISODate(row?.effective_from) || "";
    const effectiveTo = toISODate(row?.effective_to) || "";
    return `${mst || ""}__${effective}__${effectiveTo}`;
  }

  function getMSTHistoryEntries(limit = historyLimit) {
    const raw = safeParse(getItem(mstHistoryKey), []);
    const entries = Array.isArray(raw) ? raw : [];
    const normalized = entries
      .map((entry) => {
        if (!entry || !entry.mst) return null;
        const timestamp = entry.timestamp || new Date().toISOString();
        return {
          id: entry.id || `mst-${entry.mst}-${entry.field || "field"}-${timestamp}`,
          mst: normalizeMST(entry.mst),
          field: entry.field || "",
          from: normalizeStr(entry.from),
          to: normalizeStr(entry.to),
          actor: normalizeStr(entry.actor) || "system",
          timestamp,
          rowKey:
            entry.rowKey ||
            makeMSTRowKey({
              mst: entry.mst,
              effective_from: entry.effective_from || "",
              effective_to: entry.effective_to || "",
            }),
          type: entry.type || "update",
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        const timeA = new Date(a.timestamp || 0).getTime();
        const timeB = new Date(b.timestamp || 0).getTime();
        return timeB - timeA;
      });

    if (!Number.isFinite(limit) || limit <= 0) {
      return normalized;
    }
    return normalized.slice(0, limit);
  }

  function sanitizeMSTRow(rowInput) {
    const row = rowInput && typeof rowInput === "object" ? rowInput : {};
    const mst = normalizeMST(
      pickFirstValue(row, ["mst", "MST", "ma_so_thue", "maSoThue", "tax_code", "taxCode"], row?.mst),
    );
    if (!mst) return null;

    const companyRaw = pickFirstValue(row, ["company", "company_name", "companyName", "tenCongTy"], row?.company);
    const personImportRaw = pickFirstValue(
      row,
      [
        "person_import",
        "personImport",
        "nguoi_phu_trach_nhap",
        "nguoiPhuTrachNhap",
        "import_person",
        "importPerson",
      ],
      row?.person_import,
    );
    const personExportRaw = pickFirstValue(
      row,
      [
        "person_export",
        "personExport",
        "nguoi_phu_trach_xuat",
        "nguoiPhuTrachXuat",
        "export_person",
        "exportPerson",
      ],
      row?.person_export,
    );
    const teamRaw = pickFirstValue(row, ["team", "team_name", "teamName"], row?.team);
    const effectiveFromRaw = pickFirstValue(
      row,
      ["effective_from", "effectiveFrom", "from", "start", "valid_from"],
      row?.effective_from,
    );
    const effectiveToRaw = pickFirstValue(
      row,
      ["effective_to", "effectiveTo", "to", "end", "valid_to"],
      row?.effective_to,
    );
    const statusRaw = pickFirstValue(row, ["status", "trang_thai"], row?.status);

    const sanitized = {
      mst,
      company: normalizeStr(companyRaw ?? ""),
      person_import: normalizeStr(personImportRaw ?? ""),
      person_export: normalizeStr(personExportRaw ?? ""),
      team: normalizeStr(teamRaw ?? ""),
      effective_from: toISODate(effectiveFromRaw) || "",
      effective_to: toISODate(effectiveToRaw) || "",
    };

    const resolvedStatus = sanitizeMSTStatus(statusRaw ?? "");
    sanitized.status = resolvedStatus || inferDefaultMSTStatus(sanitized);

    return sanitized;
  }

  function getMSTRowsRaw() {
    return safeParse(getItem(mstKey), []);
  }

  function getMSTMap() {
    const raw = getMSTRowsRaw();
    const rows = Array.isArray(raw) ? raw : [];
    return rows.map(sanitizeMSTRow).filter(Boolean).sort(compareMSTRows);
  }

  /** Dòng gốc gửi kèm để máy chủ nhận ra dòng đã bị người khác sửa: dùng đúng giá trị máy chủ đang giữ (trong cache). */
  function createExpectedResolver() {
    const raw = getMSTRowsRaw();
    const cachedByKey = new Map();
    for (const entry of Array.isArray(raw) ? raw : []) {
      const sanitized = sanitizeMSTRow(entry);
      if (sanitized) cachedByKey.set(wireKey(sanitized), { sanitized: toWireRow(sanitized), raw: toWireRow(entry) });
    }
    return (row) => {
      const cached = cachedByKey.get(wireKey(row));
      return cached && sameWireRow(cached.sanitized, row) ? cached.raw : row;
    };
  }

  /** Gửi lô thay đổi; máy chủ xác nhận rồi mới ghi cache bằng danh sách máy chủ trả về và tải lại lịch sử. */
  async function sendChanges(changes, { source, detail }) {
    if (typeof mstApi?.saveMstChanges !== "function") {
      throw new Error("Chưa cấu hình API lưu gán MST.");
    }
    const data = await mstApi.saveMstChanges({ changes, source, detail: detail || undefined });
    if (!Array.isArray(data?.rows)) {
      throw new Error("Máy chủ không trả về danh sách gán MST đã lưu. Vui lòng tải lại trang.");
    }
    updateCachedItem(mstKey, data.rows);
    try {
      await refreshSharedKeys([mstHistoryKey]);
    } catch (error) {
      console.warn("Đã lưu gán MST nhưng chưa tải lại được lịch sử", error);
    }
    return data;
  }

  /**
   * Lưu bảng gán MST: chỉ gửi các dòng khác với `baseline` (mặc định là dữ liệu đang có trong cache; trang Gán MST
   * truyền dữ liệu lúc tải trang để dòng người khác vừa thêm không bị coi là đã xóa).
   */
  async function upsertMSTRows(rows, { actor = "system", detail = "", baseline = null, source = "table" } = {}) {
    const sanitized = Array.isArray(rows) ? rows.map((row) => sanitizeMSTRow(row)).filter(Boolean) : [];
    sanitized.sort(compareMSTRows);
    const baselineRows = Array.isArray(baseline) ? baseline.map((row) => sanitizeMSTRow(row)).filter(Boolean) : getMSTMap();
    const changes = buildMstChanges(baselineRows, sanitized, createExpectedResolver());
    if (!changes.length) {
      return { ok: true, changed: 0, rows: getMSTMap() };
    }

    const data = await sendChanges(changes, { source, detail });

    if (typeof pushAuditLog === "function") {
      pushAuditLog({
        actor,
        action: "mst.save",
        detail: detail || `Cập nhật ${sanitized.length} dòng gán MST`,
      });
    }

    return { ok: true, changed: changes.length, rows: data.rows };
  }

  async function saveMSTRow(rowInput, { originalKey = null, actor = "system", detail = "" } = {}) {
    const sanitized = sanitizeMSTRow(rowInput);
    if (!sanitized) {
      return { ok: false, reason: "invalid" };
    }

    const previousRows = getMSTMap();
    const prevMap = new Map(previousRows.map((row) => [makeMSTRowKey(row), row]));
    const targetKey = originalKey ? String(originalKey) : makeMSTRowKey(rowInput);
    const previous = targetKey ? prevMap.get(targetKey) : null;
    if (originalKey && !previous) {
      return { ok: false, reason: "not-found" };
    }

    const nextKey = makeMSTRowKey(sanitized);
    if (targetKey && nextKey !== targetKey && prevMap.has(nextKey)) {
      return { ok: false, reason: "conflict" };
    }

    const nextRow = toWireRow(sanitized);
    if (previous && nextKey === targetKey && sameWireRow(toWireRow(previous), nextRow)) {
      return { ok: false, reason: "no-change", row: previous, key: targetKey };
    }

    const change = previous
      ? {
        op: "update",
        key: { mst: previous.mst, effective_from: previous.effective_from, effective_to: previous.effective_to },
        expected: createExpectedResolver()(toWireRow(previous)),
        row: nextRow,
      }
      : { op: "create", row: nextRow };

    try {
      await sendChanges([change], { source: "row", detail });
    } catch (error) {
      // Lỗi theo dòng của máy chủ: trả lý do để màn hình hiện câu phù hợp; lỗi khác (mạng, quyền, 5xx) ném lại.
      const reason = SERVER_ROW_ERROR_REASONS[error?.code];
      if (reason) {
        return { ok: false, reason, message: error.message };
      }
      throw error;
    }

    if (typeof pushAuditLog === "function") {
      pushAuditLog({
        actor,
        action: "mst.save-row",
        detail:
          detail ||
          (previous ? `Cập nhật gán MST cho ${sanitized.mst}` : `Thêm mới gán MST ${sanitized.mst}`),
      });
    }

    return {
      ok: true,
      row: sanitized,
      key: nextKey,
      previousKey: previous ? targetKey : null,
    };
  }

  function getMSTHistoryFor(mst, limit = 20) {
    const normalizedMST = normalizeMST(mst);
    if (!normalizedMST) return [];

    const entries = getMSTHistoryEntries();
    const filtered = entries.filter((entry) => entry.mst === normalizedMST);
    if (!Number.isFinite(limit) || limit <= 0) {
      return filtered;
    }
    return filtered.slice(0, limit);
  }

  function getMSTFor(mst, isoDate) {
    const normalizedTarget = normalizeMST(mst);
    const rows = getMSTMap().filter((row) => normalizeMST(row.mst) === normalizedTarget);
    if (rows.length === 0) return null;

    if (!isoDate) {
      return rows[rows.length - 1];
    }

    const target = new Date(isoDate);
    const targetTime = Number.isNaN(target.getTime()) ? null : target.getTime();
    if (targetTime == null) {
      return rows[rows.length - 1];
    }

    const resolveTime = (value, fallbackInfinity = false) => {
      if (!value) {
        return fallbackInfinity ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
      }
      const date = new Date(value);
      const time = date.getTime();
      if (Number.isNaN(time)) {
        return fallbackInfinity ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
      }
      return time;
    };

    const candidates = rows
      .map((row) => {
        const from = resolveTime(row.effective_from);
        const to = resolveTime(row.effective_to, true);
        const isWithin = targetTime >= from && targetTime <= to;
        const distance = targetTime - from;
        return { row, from, to, isWithin, distance };
      })
      .sort((a, b) => {
        if (a.from !== b.from) {
          return a.from - b.from;
        }
        return a.to - b.to;
      });

    const active = candidates.filter((entry) => entry.isWithin);
    if (active.length) {
      return active.sort((a, b) => b.from - a.from)[0]?.row ?? rows[0];
    }

    const before = candidates.filter((entry) => entry.from <= targetTime);
    if (before.length) {
      return before.sort((a, b) => b.from - a.from)[0]?.row ?? rows[0];
    }

    return candidates[0]?.row ?? rows[0];
  }

  return {
    sanitizeMSTRow,
    getMSTRowsRaw,
    getMSTMap,
    upsertMSTRows,
    saveMSTRow,
    getMSTHistoryEntries,
    getMSTHistoryFor,
    getMSTFor,
  };
}
