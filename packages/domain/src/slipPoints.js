// Danh mục loại phiếu điểm và công thức tính điểm (spec kpi-adjustments-upgrade, design mục 2).
// Thuần: không đọc đồng hồ, chỉ nhập KPI_ADJUSTMENT_CATEGORY_CONFIG. Máy chủ là nơi quyết định;
// form chỉ dùng để xem trước.

import { KPI_ADJUSTMENT_CATEGORY_CONFIG } from "./kpiAdjustments.js";

const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);

// [optionKey, optionLabel, category?, licenseCode?] — category mặc định là optionKey.
const RAW_GROUPS = [
  ["cancel", "Huỷ tờ khai", [
    ["cancel_staff", "Do lỗi nhân viên"],
    ["cancel_customer", "Do lỗi khách hàng"],
  ]],
  ["correction", "Sửa tờ khai", [
    ["correction_staff", "Do lỗi nhân viên"],
    ["correction_customer", "Do lỗi khách hàng"],
    ["co_correction", "Bổ sung C/O"],
  ]],
  ["support", "Hỗ trợ", [
    ["support_fixed", "Thông quan luồng xanh"],
    ["support_dynamic", "Thông quan luồng vàng, đỏ"],
    ["license_zb02", "Xin giấy phép ZB02", "license_support", "ZB02"],
    ["license_zb03", "Xin giấy phép ZB03", "license_support", "ZB03"],
    ["license_zb99", "Xin giấy phép khác", "license_support", "ZB99"],
    ["support_misc", "Hỗ trợ khác"],
  ]],
  ["tax", "Hoàn thuế", [
    ["tax_refund_staff", "Do lỗi nhân viên"],
    ["tax_refund_customer", "Theo yêu cầu khách hàng"],
  ]],
  ["attitude", "Thái độ", [
    ["teamwork", "Tinh thần hoạt động nhóm"],
    ["coworker_attitude", "Thái độ với đồng nghiệp"],
    ["customer_attitude", "Thái độ với khách hàng"],
  ]],
];

const buildOption = (groupKey, groupLabel, raw) => {
  const [optionKey, label, category, licenseCode] = raw;
  const kind = groupKey === "attitude" ? "grade" : "quantity";
  const fullLabel = kind === "grade" ? label : `${groupLabel} (${lowerFirst(label)})`;
  const option = {
    optionKey,
    label,
    group: groupKey,
    groupLabel,
    category: category ?? optionKey,
    kind,
    fullLabel,
    needsDeclaration: groupKey === "cancel" || groupKey === "correction",
    noteAlways: optionKey === "support_misc",
    hasExtra: optionKey === "tax_refund_customer",
  };
  if (licenseCode) option.licenseCode = licenseCode;
  return Object.freeze(option);
};

const GROUPS = RAW_GROUPS.map(([key, label, raws]) => Object.freeze({
  key,
  label,
  options: Object.freeze(raws.map((raw) => buildOption(key, label, raw))),
}));

export const SLIP_GROUPS = Object.freeze(GROUPS);

export const GRADE_CATEGORIES = Object.freeze(["teamwork", "coworker_attitude", "customer_attitude"]);

const ALL_OPTIONS = Object.freeze(GROUPS.flatMap((group) => group.options));

export function listSlipOptions() {
  return [...ALL_OPTIONS];
}

export function findSlipOption(optionKey) {
  return ALL_OPTIONS.find((option) => option.optionKey === optionKey) ?? null;
}

export function slipOptionKeyOf(category, licenseCode) {
  if (category === "license_support") {
    const code = (licenseCode ?? "").toString().trim().toUpperCase();
    if (code === "ZB02") return "license_zb02";
    if (code === "ZB03") return "license_zb03";
    return "license_zb99";
  }
  return findSlipOption(category) ? category : "";
}

const num = (value) => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

// Bảng resolveSlipUnits của design 2.2. Trả null khi loại không tồn tại.
export function resolveSlipUnits(optionKey, settings) {
  const option = findSlipOption(optionKey);
  if (!option) return null;
  const c = KPI_ADJUSTMENT_CATEGORY_CONFIG[option.category];
  const o = settings?.categories?.[option.category] ?? {};
  if (option.kind === "grade") {
    return { unit: 0, extraUnit: null, grades: c.grades };
  }
  if (option.optionKey === "license_zb02" || option.optionKey === "license_zb03") {
    const code = option.licenseCode;
    const unit = num(o.licensePoints?.[code]) ?? num(c.licensePoints[code]) ?? num(o.defaultUnit) ?? c.defaultUnit;
    return { unit, extraUnit: null, grades: null };
  }
  if (option.optionKey === "license_zb99") {
    const unit = num(o.licensePoints?.ZB99) ?? num(o.defaultUnit) ?? c.defaultUnit;
    return { unit, extraUnit: null, grades: null };
  }
  if (option.optionKey === "support_misc") {
    return { unit: num(o.modeUnits?.dynamic) ?? 0.1, extraUnit: null, grades: null };
  }
  if (option.optionKey === "tax_refund_customer") {
    const unit = num(o.defaultUnit) ?? c.defaultUnit;
    const extraUnit = num(o.extraUnitPoints) ?? c.extraPointConfig.defaultUnit;
    return { unit, extraUnit, grades: null };
  }
  return { unit: num(o.defaultUnit) ?? c.defaultUnit, extraUnit: null, grades: null };
}

export function roundSlipPoint(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

const fail = (error) => ({ ok: false, error });

// Công thức điểm của design 2.2. Trả { ok: true, ... } hoặc { ok: false, error }.
export function computeSlipPoints({ optionKey, quantity, grade, extraQuantity, settings } = {}) {
  const option = findSlipOption(optionKey);
  if (!option) return fail("invalid_type");
  const units = resolveSlipUnits(optionKey, settings);
  if (option.kind === "grade") {
    const valid = (units.grades ?? []).some((g) => g.value === grade);
    if (!valid) return fail("invalid_grade");
    return {
      ok: true,
      quantity: 1,
      unitPoints: grade,
      extraQuantity: null,
      extraUnitPoints: null,
      totalPoints: grade,
    };
  }
  if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
    return fail("invalid_quantity");
  }
  let extra = null;
  let extraUnitPoints = null;
  if (option.hasExtra) {
    const given = extraQuantity === undefined || extraQuantity === null ? 0 : extraQuantity;
    if (!Number.isFinite(given) || !Number.isInteger(given) || given < 0 || given > 1000) {
      return fail("invalid_extra");
    }
    extra = given;
    extraUnitPoints = units.extraUnit;
  }
  const totalPoints = roundSlipPoint(quantity * units.unit + (extra ?? 0) * (units.extraUnit ?? 0));
  return {
    ok: true,
    quantity,
    unitPoints: units.unit,
    extraQuantity: extra,
    extraUnitPoints,
    totalPoints,
  };
}
