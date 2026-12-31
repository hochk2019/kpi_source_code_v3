import {

  normalizeStr,

  normalizeMST,

  normalizeDeclarationNumber,

  toISODate,

  getMSTFor,

  isExportDecl,

  normalizeName,

} from "./store.js";

import { loadRules, countLicenseTypesFromRowObj, extractLicenseCodesFromRowObj } from "./rules.js";

import { deriveCOStatus, parseCoLineCount } from "../../packages/domain/src/co.js";

import { excelSerialToIsoDate } from "../../packages/domain/src/excelSerialDate.js";

import { splitAgencyList } from "../../packages/domain/src/agencyLabel.js";
import { evaluateLicensePolicy } from "../../packages/domain/src/licensePolicy.js";



const normalizeCodeValue = (value) => String(value ?? "").trim().toUpperCase();

const normalizeLookupKey = (value) =>

  String(value ?? "")

    .normalize("NFD")

    .replace(/[\u0300-\u036f]/g, "")

    .toLowerCase()

    .replace(/đ/g, "d")

    .replace(/[\s]+/g, " ")

    .trim();



const NAME_MAP = {

  so_tk: [

    "Số TK",

    "Số tờ khai",

    "So TK",

    "So to khai",

    "Số tờ khai TM",

    "Số tờ khai TM ",

    "Số tờ khai xuất nhập khẩu",

  ],nhanh: ["Nhánh", "Nhanh", "branch"],

  date: ["date", "ngày", "Ngay", "Ngày", "Ngày đăng ký", "Ngay dang ky", "Ngay DK", "Ngày ĐK", "Ngay ĐK"],

  ma_hq: ["Mã HQ", "Ma HQ", "Mã hq", "ma_hq"],

  loai_hinh: [

    "Loại hình",

    "Loai hinh",

    "loai_hinh",

    "Mã loại hình",

    "Ma loai hinh",

    "MA_LH",

    "ma_lh",

  ],

  so_hoa_don: ["Số hóa đơn TM", "So hoa don TM", "Số hoá đơn TM"],

  van_don: ["Vận đơn", "Van don", "Vận đơn "],

  phuong_thuc_vc: ["Phương thức vận chuyển", "Phuong thuc van chuyen"],

  so_luong_kien: ["Số lượng kiện", "So luong kien"],

  gross: ["Tổng trọng lượng hàng (Gross)", "Tong trong luong hang (Gross)"],

  so_luong: ["Số lượng", "So luong"],

  phan_luong: ["Phân luồng", "Phan luong"],

  muc_hang: [

    "Mục hàng",

    "Muc hang",

    "num_items",

    "Số mục hàng",

    "So muc hang",

    "TotalItems",

    "totalitems",

  ],

  mst: ["MST", "mst", "Mã số thuế", "Ma so thue"],

  cong_ty: ["Công ty", "Cong ty", "customer", "Tên doanh nghiệp", "Ten doanh nghiep"],

  agency: ["Đại lý", "Đại lý HQ", "Dai ly", "Dai ly HQ", "Agency"],

  nhan_vien: ["nhan_vien", "Nhân viên", "Nhan vien", "staff"],

  team: ["team", "Tổ đội", "To doi"],

  co_line_count: [

    "Dòng hàng áp C/O",

    "Dong hang ap C/O",

    "Dòng hàng áp CO",

    "Dong hang ap CO",

    "Dòng C/O",

    "Dong CO",

    "CO Lines",

    "CO Line Count",

    "co_line_count",

    "coLineCount",

    "co_lines",

    "coLines",

    "co_line",

    "CO_Count",

    "COCount",

    "Số dòng C/O",

    "So dong C/O",

    "Số dòng áp C/O",

    "So dong ap C/O",

  ],

};



function pick(row, keys) {

  for (const k of keys) {

    if (Object.prototype.hasOwnProperty.call(row, k)) return row[k];

  }

  if (!row || typeof row !== "object") return "";

  const lookup = new Map();

  for (const actualKey of Object.keys(row)) {

    const normalized = normalizeLookupKey(actualKey);

    if (!normalized || lookup.has(normalized)) continue;

    lookup.set(normalized, actualKey);

  }

  for (const candidate of keys) {

    const normalizedCandidate = normalizeLookupKey(candidate);

    const actual = lookup.get(normalizedCandidate);

    if (actual !== undefined) {

      return row[actual];

    }

  }

  return "";

}



export function detectDateOrder(rows) {

  let monthFirst = 0;

  let dayFirst = 0;

  for (const row of Array.isArray(rows) ? rows : []) {

    if (!row || typeof row !== "object") continue;

    const raw = normalizeStr(pick(row, NAME_MAP.date));

    if (!raw) continue;



    // Chuỗi ISO (năm 4 chữ số đứng đầu, vd. ô ngày Excel đã chuẩn hóa) không bỏ phiếu thứ tự ngày/tháng.

    if (/^\d{4}-\d{1,2}-\d{1,2}(?:[ T].*)?$/.test(raw)) continue;



    const slashLike = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?:[ T].*)?$/);

    if (!slashLike) continue;

    const first = Number.parseInt(slashLike[1], 10);

    const second = Number.parseInt(slashLike[2], 10);

    if (first > 12 && second <= 12) {

      dayFirst += 1;

    } else if (second > 12 && first <= 12) {

      monthFirst += 1;

    }

  }



  if (monthFirst > dayFirst) return "mdy";

  if (dayFirst > monthFirst) return "dmy";

  return "dmy";

}



/** Số tờ khai gốc của dòng (chưa chuẩn hóa); dùng khi `mapRow` trả null để server vẫn báo đúng loại lỗi. */

export function pickRawDeclarationNumber(row) {

  return normalizeStr(pick(row, NAME_MAP.so_tk));

}



/** Ngày gốc của dòng theo cùng cách `mapRow` tìm cột ngày; dùng khi `mapRow` trả null (cng-q2t). */

export function pickRawDate(row) {

  return normalizeStr(pick(row, NAME_MAP.date));

}



export function mapRow(row, opts = {}) {



  const so_tk_full = normalizeStr(pick(row, NAME_MAP.so_tk));

  const so_tk = normalizeDeclarationNumber(so_tk_full);

  const nhanh = normalizeStr(pick(row, NAME_MAP.nhanh));

  const rawDate = pick(row, NAME_MAP.date);

  // Ô số ở cột ngày (vd 46208) là ngày Excel (cng-q2t); số ngoài 2000–2099 vẫn là ngày sai. `raw_date` giữ chữ gốc.

  const dateISO = excelSerialToIsoDate(rawDate) || toISODate(rawDate, { preferMonthFirst: opts.preferMonthFirst });

  const ma_hq = normalizeStr(pick(row, NAME_MAP.ma_hq));

  const loai_hinh = normalizeStr(pick(row, NAME_MAP.loai_hinh));

  const so_hoa_don = normalizeStr(pick(row, NAME_MAP.so_hoa_don));

  const van_don = normalizeStr(pick(row, NAME_MAP.van_don));

  const phuong_thuc_vc = normalizeStr(pick(row, NAME_MAP.phuong_thuc_vc));

  const so_luong_kien = Number(pick(row, NAME_MAP.so_luong_kien)) || 0;

  const gross = Number(String(pick(row, NAME_MAP.gross)).replaceAll(",", "")) || 0;

  const so_luong = Number(pick(row, NAME_MAP.so_luong)) || 0;

  const phan_luong = normalizeStr(pick(row, NAME_MAP.phan_luong));

  const muc_hang = Number(pick(row, NAME_MAP.muc_hang)) || 0;

  const mst = normalizeMST(pick(row, NAME_MAP.mst));

  let cong_ty = normalizeStr(pick(row, NAME_MAP.cong_ty));

  let agency = normalizeStr(pick(row, NAME_MAP.agency));



  let nhan_vien = normalizeStr(pick(row, NAME_MAP.nhan_vien));

  let team = normalizeStr(pick(row, NAME_MAP.team));

  const autoAssignStaff = opts.autoAssignStaff !== false;

  const agencyMap = opts.agencyMap instanceof Map ? opts.agencyMap : null;

  const ruleLicenseConfig = opts.rules?.license || null;

  const licenseExcludeRaw = Array.isArray(opts.licenseExcludes)

    ? opts.licenseExcludes

    : (ruleLicenseConfig?.exclude?.codes

        || loadRules()?.license?.exclude?.codes

        || []);

  const excludeSet = new Set(

    licenseExcludeRaw

      .map(normalizeCodeValue)

      .filter(Boolean)

  );

  const agencyExcludeMap = new Map();

  const ruleAgencyExclude = Array.isArray(ruleLicenseConfig?.exclude?.agencies)

    ? ruleLicenseConfig.exclude.agencies

    : [];

  for (const entry of ruleAgencyExclude) {

    if (!entry) continue;

    const agencyKey = normalizeCodeValue(entry.agency);

    if (!agencyKey) continue;

    const codes = (Array.isArray(entry.codes) ? entry.codes : [])

      .map(normalizeCodeValue)

      .filter(Boolean);

    if (!codes.length) continue;

    agencyExcludeMap.set(agencyKey, new Set(codes));

  }

  const rawLicenseCodes = extractLicenseCodesFromRowObj(row)

    .map((code) => String(code || '').trim().toUpperCase())

    .filter(Boolean);

  const uniqueCodes = Array.from(new Set(rawLicenseCodes));

  const coLineCandidates = [

    NAME_MAP.co_line_count ? pick(row, NAME_MAP.co_line_count) : "",

    row.co_line_count,

    row.coLineCount,

    row.co_lines,

    row.coLines,

  ];

  let co_line_count = 0;

  for (const candidate of coLineCandidates) {

    const parsed = parseCoLineCount(candidate);

    if (parsed > 0) {

      co_line_count = parsed;

      break;

    }

  }



  if (autoAssignStaff) {

    const isExport = isExportDecl(so_tk, loai_hinh);

    const m = getMSTFor(mst, dateISO) || {};

    if (!nhan_vien) nhan_vien = isExport ? m.person_export || "" : m.person_import || "";

    if (!team) team = m.team || "";

  }



  if (nhan_vien && opts.memberMap instanceof Map) {

    const info = opts.memberMap.get(normalizeName(nhan_vien));

    if (info?.team) {

      if (!team || normalizeName(team) !== normalizeName(info.team)) {

        team = info.team;

      }

    }

  }



  if (agencyMap && mst) {

    const info = agencyMap.get(mst);

    if (info) {

      if (!agency && opts.fillAgencyFromMst !== false) {

        agency = info.agent || "";

      }

      if (info.company && normalizeStr(cong_ty) !== info.company) {

        cong_ty = info.company;

      }

    }

  }



  if (!so_tk || !dateISO) {

    return null;

  }



  const combinedExcludeSet = new Set(excludeSet);

  for (const agencyKey of [agency, ...splitAgencyList(agency)]) {

    for (const code of agencyExcludeMap.get(normalizeCodeValue(agencyKey)) || []) combinedExcludeSet.add(code);

  }



  const policy = evaluateLicensePolicy({
    ...row, mst, date: dateISO, so_tk, so_tk_full, agency, sourceCodes: uniqueCodes,
  }, { license: { ...ruleLicenseConfig, exclude: { codes: [...excludeSet], agencies: ruleAgencyExclude } } });
  const excludedCodes = [...policy.excludedCodes, ...policy.pendingCodes];
  const effectiveCodes = policy.includedCodes;



  const licenses = uniqueCodes.length

    ? effectiveCodes.length

    : countLicenseTypesFromRowObj(row, Array.from(combinedExcludeSet));



  const base = {

    date: dateISO,

    raw_date: normalizeStr(rawDate),

    so_tk,

    so_tk_full,

    so_tk_suffix: so_tk_full.slice(so_tk.length),

    soToKhai: so_tk_full || so_tk,

    nhanh,

    ma_hq,

    loai_hinh,

    loaiHinh: loai_hinh,

    so_hoa_don,

    van_don,

    phuong_thuc_vc,

    so_luong_kien,

    gross,

    so_luong,

    phan_luong,

    muc_hang,

    num_items: muc_hang,

    mst,

    cong_ty,

    customer: cong_ty,

    nhan_vien,

    team,

    agency,

    dai_ly: agency,

    licenses,

    so_luong_gp: licenses,

    licenseCodes: effectiveCodes,

    licenseSourceCodes: uniqueCodes,

    licenseExcludedCodes: excludedCodes,
    ...(policy.pendingCodes.length ? { licensePendingCodes: policy.pendingCodes } : {}),

    co_line_count,

  };

  return deriveCOStatus(row, base);

}

