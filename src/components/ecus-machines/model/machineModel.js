// Hàm thuần của tab "Máy tính" (design 6.1): ghép danh sách người phụ trách, sắp xếp, đếm, lọc.
// Ngày dạng yyyy-mm-dd; chuỗi rỗng là khoảng mở (từ đầu / đến nay).

import { ECUS_MACHINES_COPY, fillMachinesCopy } from "../ecusMachinesCopy.js";

const text = (value) => String(value ?? "").trim();

/** Ngày liền trước của yyyy-mm-dd (theo lịch UTC để không lệch múi giờ). */
export function dayBefore(isoDate) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

const plainOwners = (owners) =>
  (Array.isArray(owners) ? owners : []).map((owner) => ({
    staffName: text(owner?.staffName),
    effectiveFrom: text(owner?.effectiveFrom),
    effectiveTo: text(owner?.effectiveTo),
  }));

/** Gán người phụ trách mới (máy chưa có người đang phụ trách): thêm một khoảng từ `from` (rỗng = từ đầu). */
export function assignOwner(owners, staffName, from) {
  return [...plainOwners(owners), { staffName: text(staffName), effectiveFrom: text(from), effectiveTo: "" }];
}

/**
 * Đổi người phụ trách từ ngày `from`: khoảng đang chạy kết thúc ngày hôm trước, người mới bắt đầu
 * từ `from`, mở. Ngày đổi phải sau ngày bắt đầu của người đang phụ trách.
 */
export function changeOwner(owners, staffName, from) {
  const list = plainOwners(owners);
  const runningIndex = list.findIndex((owner) => owner.effectiveTo === "");
  if (runningIndex < 0) return assignOwner(list, staffName, from);
  const running = list[runningIndex];
  if (!text(from) || (running.effectiveFrom !== "" && text(from) <= running.effectiveFrom)) {
    throw new Error(ECUS_MACHINES_COPY.changeOwnerTooEarly);
  }
  const next = list.slice();
  next[runningIndex] = { ...running, effectiveTo: dayBefore(text(from)) };
  next.push({ staffName: text(staffName), effectiveFrom: text(from), effectiveTo: "" });
  return next;
}

/** Người đang phụ trách (khoảng mở cuối) hoặc null. */
export function runningOwner(owners) {
  return plainOwners(owners).find((owner) => owner.effectiveTo === "") ?? null;
}

/** Máy chờ quy đổi trước, rồi nhiều tờ khai 90 ngày trước, rồi theo tên máy. */
export function sortMachines(machines) {
  return (Array.isArray(machines) ? machines : []).slice().sort((a, b) => {
    const pa = a?.kind === "pending" ? 0 : 1;
    const pb = b?.kind === "pending" ? 0 : 1;
    if (pa !== pb) return pa - pb;
    const da = Number(a?.declarations90) || 0;
    const db = Number(b?.declarations90) || 0;
    if (da !== db) return db - da;
    return text(a?.pcName).localeCompare(text(b?.pcName), "vi");
  });
}

/** Số máy theo loại cho dòng đếm. */
export function countMachines(machines) {
  const counts = { staff: 0, shared: 0, external: 0, pending: 0, total: 0 };
  for (const machine of Array.isArray(machines) ? machines : []) {
    counts.total += 1;
    if (machine?.kind in counts) counts[machine.kind] += 1;
  }
  return counts;
}

const fold = (value) =>
  text(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();

/** Lọc theo loại (rỗng = tất cả) và chuỗi tìm (tên máy hoặc tên người phụ trách/gợi ý, không dấu). */
export function filterMachines(machines, { kind = "", q = "" } = {}) {
  const needle = fold(q);
  return (Array.isArray(machines) ? machines : []).filter((machine) => {
    if (kind && machine?.kind !== kind) return false;
    if (!needle) return true;
    const haystack = [
      machine?.pcName,
      machine?.currentOwner,
      machine?.suggestion?.staffName,
      ...(machine?.owners ?? []).map((owner) => owner?.staffName),
    ]
      .map(fold)
      .join(" ");
    return haystack.includes(needle);
  });
}

/** Tên các máy chờ quy đổi mà máy chủ gợi ý là máy ngoài. */
export function suggestedExternalNames(machines) {
  return (Array.isArray(machines) ? machines : [])
    .filter((machine) => machine?.kind === "pending" && machine?.suggestion?.kind === "external")
    .map((machine) => machine.pcName);
}

/** yyyy-mm-dd hh:mm:ss -> dd/mm/yyyy hh:mm (bỏ giờ khi 00:00:00). */
export function displayTransmitTime(value) {
  const raw = text(value);
  if (!raw) return "";
  const date = raw.slice(0, 10).split("-").reverse().join("/");
  const time = raw.slice(11, 16);
  return time && raw.slice(11, 19) !== "00:00:00" ? `${date} ${time}` : date;
}

export const displayDate = (isoDate) => (isoDate ? String(isoDate).slice(0, 10).split("-").reverse().join("/") : "");

/** Chia [from, to] thành các bước liên tiếp tối đa 7 ngày, cũ trước (giống máy chủ). */
export function refetchSteps(from, to) {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) return [];
  const steps = [];
  for (let cursor = start; cursor <= end; cursor += 7 * 86400000) {
    steps.push({ from: new Date(cursor).toISOString().slice(0, 10), to: new Date(Math.min(cursor + 6 * 86400000, end)).toISOString().slice(0, 10) });
  }
  return steps;
}

/** Dòng "90 ngày qua: 12/15 tờ do Học (máy MRHOC) truyền" — máy truyền nhiều nhất (design 6.4). */
export function summaryLine(summary) {
  const total = Number(summary?.total) || 0;
  const top = Array.isArray(summary?.byMachine) ? summary.byMachine[0] : null;
  if (!total || !top?.pc) return "";
  const n = Number(top.declarations) || 0;
  return top.staffName
    ? fillMachinesCopy(ECUS_MACHINES_COPY.mstPanel.lineWithStaff, { n, total, name: top.staffName, pc: top.pc })
    : fillMachinesCopy(ECUS_MACHINES_COPY.mstPanel.lineMachineOnly, { n, total, pc: top.pc });
}
