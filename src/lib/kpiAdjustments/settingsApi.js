import { fetchWithAuth } from "../../auth/localAuth.js";

// Cấu hình điểm KPI bổ sung lưu qua API v4 chuyên biệt. Máy chủ v4 không nhận
// PUT shared-sync `kpi_adjustment_settings_v1` (404), nên ghi theo khóa đó làm mất cấu hình khi tải lại.
export const KPI_ADJUSTMENT_SETTINGS_ROUTE = "/api/v4/kpi-adjustments/settings";

const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

// Merge patch theo cách máy chủ áp dụng (`applyObjectPatch`): `null` = xóa trường, object = gộp lồng.
function diffObject(before, after) {
  const prev = isPlainObject(before) ? before : {};
  const next = isPlainObject(after) ? after : {};
  const patch = {};
  for (const key of new Set([...Object.keys(prev), ...Object.keys(next)])) {
    const previous = prev[key];
    const current = next[key];
    if (isPlainObject(current) || (current === undefined && isPlainObject(previous))) {
      const nested = diffObject(previous, current ?? {});
      if (Object.keys(nested).length) patch[key] = nested;
    } else if (current === undefined) {
      if (previous !== undefined) patch[key] = null;
    } else if (JSON.stringify(previous) !== JSON.stringify(current)) {
      patch[key] = current;
    }
  }
  return patch;
}

/** Patch gửi PUT settings: chỉ hạng mục/trường đổi; `autoApprove` chỉ khi bật/tắt hoặc ghi chú đổi. */
export function buildSettingsMergePatch(before, after) {
  const patch = { categories: diffObject(before?.categories, after?.categories) };
  const prevAuto = before?.autoApprove ?? {};
  const nextAuto = after?.autoApprove ?? {};
  const enabled = nextAuto.enabled === true;
  const note = nextAuto.note ?? null;
  if (enabled !== (prevAuto.enabled === true) || note !== (prevAuto.note ?? null)) {
    patch.autoApprove = { enabled, note };
  }
  return patch;
}

/** PUT cấu hình; trả tài liệu cấu hình máy chủ đã lưu (hoặc null nếu phản hồi không kèm dữ liệu). */
export async function putKpiAdjustmentSettings(patch, { fetchFn = fetchWithAuth } = {}) {
  const response = await fetchFn(KPI_ADJUSTMENT_SETTINGS_ROUTE, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch ?? {}),
  });
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response?.ok || body?.ok === false) {
    const message = body?.error?.message || `Không lưu được cấu hình điểm KPI bổ sung (HTTP ${response?.status ?? 0}).`;
    throw new Error(message);
  }
  return isPlainObject(body?.data) ? body.data : null;
}
