// Soạn lô thay đổi gửi POST /api/v4/mst-assignments/batch cho màn hình giai đoạn MST (design 3.3).
// Hàm thuần: không đọc cache, không gọi API. Dòng đụng tới giai đoạn đang lưu kèm `key` + `expected`
// đúng nguyên văn máy chủ trả về (đủ 8 trường) để máy chủ nhận ra dòng đã bị người khác sửa.

import { reapplyScopeOfPeriod } from "./periodDisplay.js";

const ROW_FIELDS = ["mst", "company", "person_import", "person_export", "team", "effective_from", "effective_to", "status"];

const DAY_MS = 86400000;

const text = (value) => String(value ?? "").trim();

/** Chỉ giữ đúng 8 trường dây của dòng MST (loại `origin`, `declarations`, `id`... máy chủ kèm thêm khi đọc). */
const pickWireRow = (row) => Object.fromEntries(ROW_FIELDS.map((field) => [field, text(row?.[field])]));

const keyOf = (row) => ({ mst: row.mst, effective_from: row.effective_from, effective_to: row.effective_to });

const ok = (changes) => ({ ok: true, changes });
const refuse = (reason, message) => ({ ok: false, reason, message });

const END_BEFORE_START = "Ngày kết thúc phải từ ngày bắt đầu trở đi.";

const displayDate = (isoDate) => (isoDate ? isoDate.split("-").reverse().join("/") : "");

/** Lùi một ngày theo UTC tuyệt đối (Date.UTC), không bao giờ theo giờ địa phương. */
export function dayBefore(isoDate) {
  const [year, month, day] = String(isoDate).split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day) - DAY_MS);
  const yyyy = `${shifted.getUTCFullYear()}`.padStart(4, "0");
  const mm = `${shifted.getUTCMonth() + 1}`.padStart(2, "0");
  const dd = `${shifted.getUTCDate()}`.padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

const createRow = (input, from) => ({
  mst: text(input.mst),
  company: text(input.company),
  person_import: text(input.person_import),
  person_export: text(input.person_export),
  team: text(input.team),
  effective_from: from,
  effective_to: text(input.to),
  status: "",
});

const updateChange = (stored, row) => ({
  op: "update",
  key: keyOf(pickWireRow(stored)),
  expected: pickWireRow(stored),
  row: { ...pickWireRow(row), status: "" },
});

const createChange = (input, from) => ({ op: "create", row: createRow(input, from) });

const hasPerson = (period) => Boolean(text(period?.person_import) || text(period?.person_export));
const isPending = (period) => !hasPerson(period);

const personsOf = (input) => ({
  person_import: text(input?.person_import),
  person_export: text(input?.person_export),
  team: text(input?.team),
});

const lowerBound = (period) => text(period?.effective_from) || "0000-00-00";
const upperBound = (period) => text(period?.effective_to) || "9999-12-31";
const periodsOverlap = (left, right) => lowerBound(left) <= upperBound(right) && lowerBound(right) <= upperBound(left);

const applyChangesToPeriods = (stored, changes) => {
  let next = stored.map((period) => ({ ...period }));
  for (const change of Array.isArray(changes) ? changes : []) {
    if (change?.op === "update") {
      next = next.map((period) =>
        text(period?.mst) === text(change.key?.mst) &&
        text(period?.effective_from) === text(change.key?.effective_from) &&
        text(period?.effective_to) === text(change.key?.effective_to)
          ? { ...period, ...change.row }
          : period,
      );
    } else if (change?.op === "create" && change.row) {
      next.push(change.row);
    }
  }
  return next;
};

const refuseIfOverlap = (stored, result) => {
  if (!result?.ok) return result;
  const next = applyChangesToPeriods(stored, result.changes);
  for (let i = 0; i < next.length; i += 1) {
    for (let j = i + 1; j < next.length; j += 1) {
      if (periodsOverlap(next[i], next[j])) {
        return refuse("period_overlap", "Giai đoạn chồng ngày với giai đoạn khác của cùng MST.");
      }
    }
  }
  return result;
};

const pendingPatch = (period, input) => ({
  ...period,
  ...personsOf(input),
  ...(Object.prototype.hasOwnProperty.call(input ?? {}, 'company') ? { company: text(input.company) } : {}),
  ...(text(input?.to) ? { effective_to: text(input.to) } : {}),
});

/**
 * Soạn thay đổi chuyển giao/gán cho một MST (bảng H1–H9 của design 3.3). `periods` là các giai đoạn
 * đang lưu của đúng một MST; `input`: { mst, company, from, person_import, person_export, team }.
 * Kiểm tra đầu vào (thiếu người, thiếu ngày) trước, xung đột cấu trúc sau. Chồng ngày do máy chủ kiểm.
 * Thứ tự xét khi nhiều điều kiện cùng đúng: cùng ngày bắt đầu (H3/H4) trước giai đoạn sau F (H5), vì
 * điền giai đoạn chờ tại chỗ không thay đổi mốc ngày nên không thể chồng lấn thêm, còn từ chối
 * same_start đã có lối đi "Sửa giai đoạn" bất kể giai đoạn sau; H5 luôn trước nhánh đóng/tạo mới
 * (H2/H6/H7) vì giai đoạn mới mở đầu cuối sẽ chồng lên giai đoạn sau.
 */
export function buildHandoverChanges(periods, input) {
  const stored = Array.isArray(periods) ? periods : [];
  const from = text(input?.from);
  const to = text(input?.to);

  if (!text(input?.person_import) && !text(input?.person_export)) {
    return refuse("no_person", "Chọn ít nhất một người phụ trách.");
  }

  if (to && from && to < from) {
    return refuse("end_before_start", END_BEFORE_START);
  }

  if (!from) {
    if (stored.length === 0) return refuseIfOverlap(stored, ok([createChange(input, "")]));
    const pendingExact = stored.find((period) => text(period?.effective_from) === "" && isPending(period));
    if (pendingExact) {
      return refuseIfOverlap(stored, ok([updateChange(pendingExact, pendingPatch(pendingExact, input))]));
    }
    return refuse("from_required", "Chọn ngày bắt đầu áp dụng.");
  }

  const exactStarts = stored.filter((period) => text(period?.effective_from) === from);
  const pendingExact = exactStarts.find(isPending);
  if (pendingExact) {
    return refuseIfOverlap(stored, ok([updateChange(pendingExact, pendingPatch(pendingExact, input))]));
  }
  if (exactStarts.length > 0) {
    const current = exactStarts[0];
    const samePeople =
      text(current?.person_import) === text(input?.person_import) &&
      text(current?.person_export) === text(input?.person_export) &&
      text(current?.team) === text(input?.team);
    if (to && samePeople && text(current?.effective_to) !== to) {
      return refuseIfOverlap(stored, ok([updateChange(current, { ...current, effective_to: to })]));
    }
    return refuse(
      "same_start",
      `Giai đoạn hiện tại cũng bắt đầu ngày ${displayDate(from)}. Muốn đổi người của cả giai đoạn, dùng Sửa giai đoạn.`,
    );
  }

  const laterFroms = stored.map((period) => text(period?.effective_from)).filter((value) => value && value > from);
  if (laterFroms.length > 0 && !to) {
    const nearest = laterFroms.sort()[0];
    return refuse(
      "later_period_exists",
      `Đã có giai đoạn bắt đầu ngày ${displayDate(nearest)}, sau ngày chuyển giao. Sửa hoặc xóa giai đoạn đó trước.`,
    );
  }

  const containers = stored.filter(
    (period) =>
      text(period?.effective_from) < from &&
      (text(period?.effective_to) === "" || from <= text(period?.effective_to)),
  );
  if (containers.length > 0) {
    const container = containers.reduce((latest, period) =>
      text(latest?.effective_from) >= text(period?.effective_from) ? latest : period,
    );
    return refuseIfOverlap(
      stored,
      ok([
        updateChange(container, { ...container, effective_to: dayBefore(from) }),
        createChange(input, from),
      ]),
    );
  }

  return refuseIfOverlap(stored, ok([createChange(input, from)]));
}

/** Sửa một giai đoạn: `next` là đủ 8 trường sau khi sửa; khóa vẫn theo dòng đang lưu. */
export function buildEditChange(period, next) {
  const row = pickWireRow(next);
  if (row.effective_to && row.effective_from && row.effective_to < row.effective_from) {
    return refuse("end_before_start", END_BEFORE_START);
  }
  return ok([updateChange(period, row)]);
}

/** Kết thúc một giai đoạn vào `endDate` (yyyy-mm-dd). */
export function buildEndChange(period, endDate) {
  const end = text(endDate);
  const stored = pickWireRow(period);
  if (!end) {
    return refuse("end_required", "Chọn ngày kết thúc.");
  }
  if (end < stored.effective_from) {
    return refuse("end_before_start", END_BEFORE_START);
  }
  return ok([updateChange(period, { ...stored, effective_to: end })]);
}

/** Xóa một giai đoạn: delete kèm key/expected đúng dòng đang lưu. */
export function buildDeleteChange(period) {
  const stored = pickWireRow(period);
  return ok([{ op: "delete", key: keyOf(stored), expected: stored }]);
}

/**
 * Suy ra phạm vi re-apply sau một lô lưu giai đoạn. Với chuyển giao có update giai đoạn cũ + create
 * giai đoạn mới, create thắng vì re-apply nhắm vào giai đoạn mới. Nếu một lô nhiều MST tạo ra các
 * khoảng khác nhau, trả `mixed` để nơi gọi bỏ auto-preview thay vì áp một khoảng sai cho mọi MST.
 */
export function affectedReapplyScopeFromChanges(changes) {
  const affectedByMst = new Map();
  for (const change of Array.isArray(changes) ? changes : []) {
    const row = change?.row;
    const mst = text(row?.mst);
    if (!mst || (change.op !== "create" && change.op !== "update")) continue;
    const current = affectedByMst.get(mst);
    if (change.op === "create" || current?.op !== "create") {
      affectedByMst.set(mst, { op: change.op, row });
    }
  }

  const rows = [...affectedByMst.values()].map((entry) => entry.row);
  if (rows.length === 0) return { status: "none", scope: null };
  const firstScope = reapplyScopeOfPeriod(rows[0]);
  const sameScope = rows.every((row) => {
    const scope = reapplyScopeOfPeriod(row);
    return scope.from === firstScope.from && scope.to === firstScope.to;
  });
  return sameScope ? { status: "ok", scope: firstScope } : { status: "mixed", scope: null };
}
