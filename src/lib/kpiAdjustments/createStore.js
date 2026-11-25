import {
  KPI_ADJUSTMENTS_KEY,
  KPI_ADJUSTMENT_STATUS_SET,
} from "./constants.js";
import {
  safeParse,
  createKpiAdjustmentSettingsStore,
} from "./settings.js";
import { normalizeAdjustmentInput } from "./entries.js";
import { KPI_ADJUSTMENT_CATEGORY_CONFIG } from "../../../shared/kpiAdjustments.js";
import { canDeleteAdjustment } from "../../components/kpi-adjustments/model/adjustmentPermissions.js";

// Trường nghiệp vụ gửi lên máy chủ khi tạo hoặc sửa phiếu. Trạng thái, lịch sử, người tạo, phiên bản do máy chủ quản lý.
const WRITE_FIELDS = [
  "category", "month", "staffName", "teamName", "quantity", "unitPoints", "extraQuantity", "extraUnitPoints",
  "note", "mode", "licenseCode", "companyName", "taxCode", "references",
];

// Phiếu điểm KPI +/-: mọi lệnh ghi đi qua `adjustmentsApi` (API v4). Cache chỉ đổi bằng dữ liệu
// máy chủ trả về, sau khi máy chủ xác nhận; lỗi thì cache giữ nguyên và lỗi được ném lại cho nơi gọi.
export function createKpiAdjustmentStore({
  getItem = () => null,
  pushAuditLog = null,
  normalizeStr = (value) => String(value ?? "").trim(),
  normalizeMST = (value) => String(value ?? "").replace(/\D/g, ""),
  roundAdjustmentPoint = (value) => value,
  saveSettingsRemote = null,
  updateCachedItem = null,
  adjustmentsApi = null,
} = {}) {
  const settingsStore = createKpiAdjustmentSettingsStore({
    getItem,
    pushAuditLog,
    normalizeStr,
    roundAdjustmentPoint,
    saveSettingsRemote,
    updateCachedItem,
  });

  const {
    readAdjustmentSettings,
    getKpiAdjustmentSettings,
    saveKpiAdjustmentSettings,
  } = settingsStore;

  function normalizeEntry(input, { actor, current, permissions }) {
    return normalizeAdjustmentInput(input, {
      now: new Date(),
      actor,
      current,
      permissions,
      normalizeStr,
      normalizeMST,
      roundAdjustmentPoint,
      readAdjustmentSettings,
    });
  }

  const normalizeStored = (item) =>
    normalizeEntry(item, { actor: "system", current: item, permissions: { adjustOverridePoints: true } });

  function readCachedList() {
    const raw = safeParse(getItem(KPI_ADJUSTMENTS_KEY), []);
    return Array.isArray(raw) ? raw : [];
  }

  function getAllAdjustments() {
    return readCachedList()
      .map(normalizeStored)
      .filter(Boolean)
      .sort((a, b) => {
        if (a.month !== b.month) {
          return b.month.localeCompare(a.month);
        }
        if (a.staffName !== b.staffName) {
          return a.staffName.localeCompare(b.staffName, "vi", { sensitivity: "base" });
        }
        return a.id.localeCompare(b.id);
      });
  }

  function requireApi() {
    if (!adjustmentsApi) {
      throw new Error("adjustmentsApi chưa được cấu hình.");
    }
    return adjustmentsApi;
  }

  function writeCachedList(list) {
    if (typeof updateCachedItem === "function") {
      updateCachedItem(KPI_ADJUSTMENTS_KEY, JSON.stringify(list));
    }
  }

  /** Thay (hoặc chèn đầu) bản ghi máy chủ trả về vào cache; trả bản ghi đã chuẩn hóa cho giao diện. */
  function replaceInCache(record) {
    const normalized = record && typeof record === "object" && record.id ? normalizeStored(record) : null;
    if (!normalized) {
      throw new Error("Máy chủ không trả về phiếu đã lưu. Vui lòng tải lại trang.");
    }
    const list = readCachedList();
    const index = list.findIndex((item) => item?.id === record.id);
    if (index >= 0) {
      list[index] = record;
    } else {
      list.unshift(record);
    }
    writeCachedList(list);
    return normalized;
  }

  function removeFromCache(id) {
    writeCachedList(readCachedList().filter((item) => item?.id !== id));
  }

  function getKpiAdjustments() {
    return getAllAdjustments();
  }

  async function saveKpiAdjustment(entry, { actor = "system", permissions = {} } = {}) {
    const permissionSet = permissions || {};
    const canSubmit = permissionSet.adjustSubmit === true;
    const canApprove = permissionSet.adjustApprove === true;
    if (!canSubmit && !canApprove) {
      throw new Error("Ban khong co quyen tao diem KPI bo sung");
    }

    const current = entry?.id ? getAllAdjustments().find((item) => item.id === entry.id) ?? null : null;
    const normalized = normalizeEntry(entry, { actor, current, permissions: permissionSet });
    if (!normalized) {
      throw new Error("Dữ liệu điểm KPI bổ sung không hợp lệ");
    }

    const currentStatus = current?.status || "pending";
    const requestedStatus = normalized.status || "pending";
    if (requestedStatus !== currentStatus && (requestedStatus === "approved" || requestedStatus === "rejected") && !canApprove) {
      throw new Error("Bạn không có quyền duyệt điểm KPI bổ sung");
    }

    const fields = {};
    for (const field of WRITE_FIELDS) {
      if (normalized[field] !== undefined) {
        fields[field] = normalized[field];
      }
    }
    if (permissionSet.adjustOverridePoints === true) {
      fields.totalPoints = normalized.totalPoints;
    }

    // Tạo mới không gửi trạng thái: máy chủ đặt "chờ duyệt" hoặc tự duyệt theo cài đặt.
    const api = requireApi();
    const record = current
      ? await api.update(current.id, { ...fields, status: requestedStatus, expectedVersion: current.version })
      : await api.create(fields);
    const saved = replaceInCache(record);

    if (typeof pushAuditLog === "function") {
      pushAuditLog({
        actor,
        action: current ? "kpi.adjustment.update" : "kpi.adjustment.create",
        detail: `${saved.staffName || "Chưa rõ"} - ${saved.month} (${KPI_ADJUSTMENT_CATEGORY_CONFIG[saved.category]?.label || saved.category})`,
        meta: {
          id: saved.id,
          status: saved.status,
          totalPoints: saved.totalPoints,
          autoApproved: !current && saved.status === "approved" && !canApprove,
        },
      });
    }

    return saved;
  }

  async function updateKpiAdjustmentStatus(id, status, { actor = "system", note = "", permissions = {} } = {}) {
    const normalizedStatus = normalizeStr(status).toLowerCase();
    if (!KPI_ADJUSTMENT_STATUS_SET.has(normalizedStatus)) {
      throw new Error("Trạng thái điểm KPI bổ sung không hợp lệ");
    }

    if (!permissions.adjustApprove) {
      throw new Error("Bạn không có quyền duyệt điểm KPI bổ sung");
    }

    const current = getAllAdjustments().find((item) => item.id === id);
    if (!current) {
      throw new Error("Không tìm thấy điểm KPI bổ sung");
    }

    const record = await requireApi().changeStatus(id, {
      status: normalizedStatus,
      reason: note ?? "",
      expectedVersion: current.version,
    });
    const saved = replaceInCache(record);

    if (typeof pushAuditLog === "function") {
      pushAuditLog({
        actor,
        action: "kpi.adjustment.status",
        detail: `${saved.staffName || "Chưa rõ"} - ${saved.month} (${saved.status})`,
        meta: { id: saved.id, status: saved.status },
      });
    }

    return saved;
  }

  async function removeKpiAdjustment(id, { actor = "system", permissions = {} } = {}) {
    if (!permissions.adjustApprove && !permissions.adjustSubmit) {
      throw new Error("Bạn không có quyền xoá điểm KPI bổ sung");
    }

    const current = getAllAdjustments().find((item) => item.id === id);
    if (!current) {
      return false;
    }
    if (!canDeleteAdjustment(current, { username: actor, permissions })) {
      throw new Error("Bạn chỉ được xóa phiếu do mình tạo khi phiếu còn chờ duyệt.");
    }

    await requireApi().remove(id, { expectedVersion: current.version });
    removeFromCache(id);

    if (typeof pushAuditLog === "function") {
      pushAuditLog({
        actor,
        action: "kpi.adjustment.delete",
        detail: `${current.staffName || "Chưa rõ"} - ${current.month}`,
        meta: { id },
      });
    }

    return true;
  }

  function mapAdjustmentsByMonth(adjustments = []) {
    const list = Array.isArray(adjustments) ? adjustments : [];
    const map = new Map();

    for (const entry of list) {
      if (!entry || entry.status !== "approved") continue;

      const month = entry.month || "";
      if (!month) continue;

      if (!map.has(month)) {
        map.set(month, []);
      }

      map.get(month).push(entry);
    }

    return map;
  }

  return {
    getKpiAdjustmentSettings,
    saveKpiAdjustmentSettings,
    getKpiAdjustments,
    saveKpiAdjustment,
    updateKpiAdjustmentStatus,
    removeKpiAdjustment,
    mapAdjustmentsByMonth,
  };
}
