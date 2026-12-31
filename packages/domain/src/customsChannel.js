import { fold } from "./operatorRules.js";

/**
 * Chuẩn hóa phân luồng hải quan: 'xanh' | 'vang' | 'do' | '' (spec ecus-import-overhaul §10.1).
 * @param {unknown} value
 * @returns {'xanh' | 'vang' | 'do' | ''}
 */
export function normalizeCustomsChannel(value) {
  const folded = fold(String(value ?? "").trim()).toLowerCase().replace(/^luong\s+/, "");
  if (!folded) {
    return "";
  }
  if (folded === "xanh" || folded === "x" || folded === "green") {
    return "xanh";
  }
  if (folded === "vang" || folded === "v" || folded === "yellow") {
    return "vang";
  }
  if (folded === "do" || folded === "d" || folded === "red") {
    return "do";
  }
  return "";
}

const CHANNEL_TITLE = Object.freeze({
  xanh: "Xanh",
  vang: "Vàng",
  do: "Đỏ",
});

/**
 * Điểm cộng cố định theo phân luồng (spec §10.2).
 * @param {object} row
 * @param {object | undefined} channelBonus rules.bonuses.channel
 * @returns {number}
 */
export function customsChannelBonusPoints(row, channelBonus) {
  if (!channelBonus?.enabled) {
    return 0;
  }
  const channel = normalizeCustomsChannel(row?.customs_channel ?? row?.phan_luong);
  if (!channel) {
    return 0;
  }
  const points = Number(channelBonus[channel] ?? 0);
  return Number.isFinite(points) ? points : 0;
}

/**
 * @param {'xanh' | 'vang' | 'do'} channel
 * @returns {string}
 */
export function customsChannelExplainLabel(channel) {
  const title = CHANNEL_TITLE[channel] ?? "";
  return title ? `Phân luồng ${title}` : "Phân luồng";
}
