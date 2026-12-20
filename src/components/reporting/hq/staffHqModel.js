// staffHqModel — helper thuần của tab "Hải quan" trong dialog chi tiết nhân viên
// (spec staff-hq-tab design mục 3). Đầu vào: dòng chi tiết đã tải của nhân viên (có `ma_hq`)
// và `offices` toàn kỳ của read model (tên chi cục + số tờ cả công ty).

import { loaiHinhName } from "@/components/reporting/hq/loaiHinhNames.js";
import { HQ_UNKNOWN_NAME } from "@/components/reporting/hq/hqViewModel.js";

const COLORED_LOAI_HINH = 4;
const LEAD_MIN_COMPANY_DECLS = 5;
const LEAD_MIN_SHARE = 0.5;
const SPECIALTY_MIN_DECLS = 10;
const SPECIALTY_MIN_SHARE = 0.85;
const SPECIALTY_MAX_NOTES = 2;

const normalizeCode = (value) => String(value ?? "").trim().toUpperCase();

function byDeclsThenCode(a, b) {
  if (b.decls !== a.decls) return b.decls - a.decls;
  return a.code.localeCompare(b.code);
}

function lowerFirst(text) {
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

export function buildStaffHqModel({ rows, offices } = {}) {
  const companyByCode = new Map();
  for (const office of Array.isArray(offices) ? offices : []) {
    if (!office || typeof office !== "object") continue;
    companyByCode.set(normalizeCode(office.maHq), {
      displayName: typeof office.displayName === "string" ? office.displayName : "",
      decls: Number(office.decls) || 0,
    });
  }

  const acc = new Map();
  const loaiHinhTotals = new Map();
  let total = 0;
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || row.isAdjustment === true) continue;
    const maHq = normalizeCode(row.ma_hq);
    const code = normalizeCode(row.loai_hinh) || "Khác";
    if (!acc.has(maHq)) acc.set(maHq, { decls: 0, imports: 0, exports: 0, kpi: 0, loaiHinh: new Map() });
    const entry = acc.get(maHq);
    entry.decls += 1;
    if (row.isExport === true) entry.exports += 1;
    else entry.imports += 1;
    entry.kpi += Number(row.kpi) || 0;
    entry.loaiHinh.set(code, (entry.loaiHinh.get(code) || 0) + 1);
    loaiHinhTotals.set(code, (loaiHinhTotals.get(code) || 0) + 1);
    total += 1;
  }

  const list = [...acc.entries()].map(([maHq, entry]) => {
    const company = companyByCode.get(maHq);
    const companyDecls = company ? company.decls : 0;
    return {
      maHq,
      name: maHq ? (company && company.displayName) || maHq : HQ_UNKNOWN_NAME,
      decls: entry.decls,
      imports: entry.imports,
      exports: entry.exports,
      kpi: entry.kpi,
      share: total > 0 ? entry.decls / total : 0,
      companyDecls,
      companyShare: companyDecls > 0 ? entry.decls / companyDecls : null,
      isLead: companyDecls >= LEAD_MIN_COMPANY_DECLS && entry.decls / companyDecls >= LEAD_MIN_SHARE,
      loaiHinh: [...entry.loaiHinh.entries()].map(([code, decls]) => ({ code, decls })).sort(byDeclsThenCode),
    };
  });
  list.sort((a, b) => {
    if (b.decls !== a.decls) return b.decls - a.decls;
    if (a.maHq === "") return 1;
    if (b.maHq === "") return -1;
    return a.maHq.localeCompare(b.maHq);
  });

  const rankedLoaiHinh = [...loaiHinhTotals.entries()].map(([code, decls]) => ({ code, decls })).sort(byDeclsThenCode);
  const colorIndex = new Map(rankedLoaiHinh.slice(0, COLORED_LOAI_HINH).map((item, index) => [item.code, index + 1]));
  const colorOf = (code) => colorIndex.get(normalizeCode(code)) || COLORED_LOAI_HINH + 1;

  const leads = list.filter((office) => office.isLead);
  const notes = [];
  if (leads.length > 0) {
    const parts = leads.map((office) => `${office.name} (${office.decls}/${office.companyDecls} tờ)`);
    notes.push(`Đầu mối của công ty tại ${parts.join(", ")}.`);
  }
  const specialties = list
    .filter((office) => office.decls >= SPECIALTY_MIN_DECLS && office.loaiHinh[0].decls / office.decls >= SPECIALTY_MIN_SHARE)
    .slice(0, SPECIALTY_MAX_NOTES);
  for (const office of specialties) {
    const top = office.loaiHinh[0];
    notes.push(
      `Tại ${office.name} gần như chỉ khai ${top.code} — ${lowerFirst(loaiHinhName(top.code))} (${top.decls}/${office.decls} tờ).`,
    );
  }

  return {
    total,
    offices: list,
    loaiHinhCount: rankedLoaiHinh.length,
    topLoaiHinh: rankedLoaiHinh[0] || null,
    leadCount: leads.length,
    notes,
    colorOf,
  };
}
