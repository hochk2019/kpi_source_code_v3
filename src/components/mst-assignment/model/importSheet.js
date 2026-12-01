const normalize = (value = "") =>
  value
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);

function excelSerialToISO(value) {
  if (!Number.isFinite(value)) {
    return "";
  }

  const date = new Date(EXCEL_EPOCH_UTC + Math.round(value * 24 * 60 * 60 * 1000));

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const year = date.getUTCFullYear();
  const month = `${date.getUTCMonth() + 1}`.padStart(2, "0");
  const day = `${date.getUTCDate()}`.padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function joinISO(year, month, day) {
  const m = Number(month);
  const d = Number(day);
  if (m < 1 || m > 12 || d < 1 || d > 31) return "";

  // Kiểm cả ngày không có thật trên lịch (29/02 năm không nhuận, 31/04...): Date tự cuộn
  // sang tháng sau, nên so khớp từng phần — lệch nghĩa là ngày không tồn tại.
  const date = new Date(Date.UTC(Number(year), m - 1, d));
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return "";

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export const headerAliases = {
  mst: ["mst", "mã số thuế", "ma so thue", "mã số thuế (mst)"],
  company: ["company", "công ty", "ten cong ty", "doanh nghiep"],
  person_import: ["person_import", "người phụ trách nhập", "nguoi phu trach nhap", "nhap"],
  person_export: ["person_export", "người phụ trách xuất", "nguoi phu trach xuat", "xuat"],
  team: ["team", "tổ đội", "to doi", "nhom", "group"],
  effective_from: [
    "effective_from",
    "áp dụng từ ngày",
    "ap dung tu ngay",
    "apply_from",
    "effective from",
  ],
  effective_to: ["effective_to", "đến hết ngày", "den het ngay", "apply_to", "effective to"],
  status: ["status", "trạng thái", "trang thai", "ghi chu trang thai", "tinh trang"],
  agency: ["đại lý", "dai ly", "agency", "đại lý hq", "dai ly hq", "đại lý hải quan", "dai ly hai quan"],
};

export const toISO = (value) => {
  if (!value) return "";

  if (value instanceof Date && !Number.isNaN(value)) {
    const year = value.getFullYear();
    const month = `${value.getMonth() + 1}`.padStart(2, "0");
    const day = `${value.getDate()}`.padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  if (typeof value === "number") {
    return excelSerialToISO(value);
  }

  const raw = value.toString().trim();
  const ddMmYyyy = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/);
  if (ddMmYyyy) {
    const shortYear = ddMmYyyy[3].length === 2 ? Number(ddMmYyyy[3]) : null;
    const year = shortYear === null ? ddMmYyyy[3] : `${shortYear < 70 ? 20 : 19}${ddMmYyyy[3]}`;

    return joinISO(year, ddMmYyyy[2], ddMmYyyy[1]);
  }

  const yyyyMmDd = raw.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (yyyyMmDd) {
    return joinISO(yyyyMmDd[1], yyyyMmDd[2], yyyyMmDd[3]);
  }

  return "";
};

/**
 * Gợi ý sửa cho chuỗi ngày KHÔNG đọc được theo kiểu Việt dd/mm/yyyy nhưng đọc được khi
 * hoán đổi ngày-tháng (kiểu Mỹ mm/dd/yyyy), ví dụ "02/13/2026" → "13/02/2026".
 * Trả null khi chuỗi không đúng hình dạng đó — trường hợp mơ hồ (cả hai số ≤ 12) đã đọc
 * được theo kiểu Việt nên không bao giờ chạm nhánh này.
 */
export const suggestUsDateSwap = (value) => {
  if (!value) return null;

  const raw = value.toString().trim();
  const match = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/);
  if (!match) return null;
  if (toISO(raw)) return null;

  const swapped = `${match[2]}/${match[1]}/${match[3]}`;
  return toISO(swapped) ? swapped : null;
};

export const findCell = (row, key) => {
  const wanted = headerAliases[key] || [key];
  const keys = Object.keys(row || {});

  for (const alias of wanted) {
    const hit = keys.find((candidate) => normalize(candidate) === normalize(alias));
    if (hit) {
      return row[hit];
    }
  }

  return "";
};
