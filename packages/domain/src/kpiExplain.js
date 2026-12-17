import {
  buildLicenseConfigMaps,
  computeGroupItemPoints,
  computeKPI,
  detectGroup,
  hasCOFlag,
  resolveLicenseSource,
} from "./reportingKpiComputation.js";
import { DEFAULT_RULES } from "./defaultRules.js";
import { coLineCount } from "./co.js";
import {
  customsChannelBonusPoints,
  customsChannelExplainLabel,
  normalizeCustomsChannel,
} from "./customsChannel.js";
import { splitAgencyList } from "./agencyLabel.js";

// Giong het norm() cua reportingKpiComputation.js (trim + hoa). Khong export tu file kia
// vi ten qua chung se dam nhau trong index.js star-export; day la bien doi chu thuan tuy,
// khong phai logic nghiep vu, nhan ban 3 dong nay khong co rui ro troi lech.
function norm(value) {
  return String(value ?? '')
    .trim()
    .toUpperCase();
}

/**
 * Boc tach diem KPI cua mot to khai thanh tung phan (design 7.5).
 * Lap lai dung cac buoc cua computeKPI bang cac helper cua no; `total` la chinh
 * computeKPI(row, rules), khong bao gio cong lai. `parts` giu do chinh xac day du
 * (khong lam tron) de tong parts lam tron 1 chu so luon bang total.
 *
 * @param {object} row to khai (cung shape computeKPI nhan)
 * @param {object} [rulesInput] bo quy tac; thieu groups thi dung DEFAULT_RULES
 * @returns {{ total: number, parts: Array<{ key: string, label: string, points: number, detail: object }> }}
 */
export function explainKPI(row, rulesInput) {
  const rules = rulesInput && rulesInput.groups ? rulesInput : DEFAULT_RULES;
  const total = computeKPI(row, rules);

  const items = Number(row?.num_items ?? row?.muc_hang ?? 0) || 0;
  const { key: groupKey, group } = detectGroup(row?.loaiHinh || row?.loai_hinh, rules);

  let basePoints = 0;
  let itemsPoints = 0;
  if (group) {
    basePoints = Number(group.base || 0);
    itemsPoints = computeGroupItemPoints(items, group);
  }

  // Phan giay phep: lap nguyen buoc cua computeKPI.
  const licenseConfig = rules?.license || {};
  const { excludeCodes, codePointMap, agencyMap } = buildLicenseConfigMaps(licenseConfig);
  const source = resolveLicenseSource(row);
  const agencyText = row?.agency || row?.dai_ly || row?.hqAgency || row?.agent;
  const agencyExcluded = new Set();
  for (const agencyKey of [agencyText, ...splitAgencyList(agencyText)]) {
    for (const codeValue of agencyMap.get(norm(agencyKey)) || []) agencyExcluded.add(codeValue);
  }

  let licensePoints = 0;
  let licenseCounted = 0;
  let licenseKind = null;
  const stampedRow = row?.licenseReconciled === true;
  if (source.codes.length) {
    licenseKind = 'codes';
    for (const codeValue of source.codes) {
      if (!stampedRow && (excludeCodes.has(codeValue) || agencyExcluded.has(codeValue))) continue;
      const points = codePointMap.get(codeValue) ?? Number(licenseConfig.defaultPoints || 0);
      licensePoints += Number(points || 0);
      licenseCounted += 1;
    }
  } else if (Number.isFinite(source.directCount) && source.directCount > 0) {
    licenseKind = 'directCount';
    licensePoints += source.directCount * Number(licenseConfig.defaultPoints || 0);
    licenseCounted = source.directCount;
  }

  // Phan C/O: diem phang khi co co cong diem theo dong, gop chung mot phan (design 7.5).
  let coPoints = 0;
  const coLines = coLineCount(row);
  const coBonus = rules?.bonuses?.co;
  if (coBonus?.enabled) {
    if (hasCOFlag(row)) {
      coPoints += Number(coBonus.points || 0);
    }
    const perLine = Number(coBonus?.perLine || 0);
    if (perLine && coLines > 0) {
      coPoints += coLines * perLine;
    }
  }

  const parts = [];
  if (group && basePoints !== 0) {
    parts.push({ key: 'base', label: `Điểm gốc nhóm ${group.title || groupKey}`, points: basePoints, detail: { groupKey } });
  }
  if (itemsPoints !== 0) {
    parts.push({ key: 'items', label: 'Mục hàng', points: itemsPoints, detail: { items } });
  }
  if (licensePoints !== 0) {
    parts.push({ key: 'licenses', label: 'Giấy phép', points: licensePoints, detail: { counted: licenseCounted, kind: licenseKind } });
  }
  if (coPoints !== 0) {
    parts.push({ key: 'co', label: 'C/O', points: coPoints, detail: { lines: coLines } });
  }

  const channelKey = normalizeCustomsChannel(row?.customs_channel ?? row?.phan_luong);
  const channelPoints = customsChannelBonusPoints(row, rules?.bonuses?.channel);
  if (channelPoints !== 0 && channelKey) {
    parts.push({
      key: 'channel',
      label: customsChannelExplainLabel(channelKey),
      points: channelPoints,
    });
  }

  return { total, parts };
}
