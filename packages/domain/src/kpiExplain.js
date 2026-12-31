import {
  scoreLicenses,
  computeGroupItemPoints,
  computeKPI,
  detectGroup,
  hasCOFlag,

} from "./reportingKpiComputation.js";
import { DEFAULT_RULES } from "./defaultRules.js";
import { coLineCount } from "./co.js";
import {
  customsChannelBonusPoints,
  customsChannelExplainLabel,
  normalizeCustomsChannel,
} from "./customsChannel.js";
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

  const { points:licensePoints, counted:licenseCounted, kind:licenseKind } = scoreLicenses(row, rules);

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
