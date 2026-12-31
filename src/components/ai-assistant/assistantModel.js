// Phần thuần của trợ lý AI phía giao diện (spec ai-assistant): mô tả trang đang xem để gửi kèm câu hỏi,
// tách câu trả lời thành khối hiển thị an toàn, và danh sách mẫu kết nối cho trang Quản trị.

import { computeQuickRange } from "../../../packages/domain/src/reportingDateRanges.js";

export function asksAboutOperations(input) {
  const text = input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d");
  // Câu hỏi cách dùng cần câu trả lời trong hội thoại, kể cả khi có tên một tác vụ.
  if (/\b(?:soan|viet (?:email|thu|giup|mot|lai|bai|tin|cho)|dich (?:sang|giup|cau|doan|tu|van ban))\b/.test(text)) return false;
  if (/\b(?:huong dan|lam (?:the )?nao|lam sao|lam gi|cach (?!day\b)|o dau|vao dau|nut nao|bam dau|giai thich|la gi)\b/.test(text)) return false;
  if (/\bnhu (?:the )?nao\b/.test(text) && !/\b(?:tinh trang|trang thai|hien tai|hien nay|ket qua)\b/.test(text)) return false;
  return /ban tin van hanh|tinh trang he thong|dong bo (?:tu dong|ecus)|ecus.*(?:dong bo|chay|loi)|sao luu|gui (?:thu |email )?bao cao|bao cao.*(?:da (?:duoc )?gui|gui chua)|to (?:khai )?(?:bi )?lech|cho xac nhan ben thue/.test(
    text,
  );
}

const TAB_LABELS = {
  reports: "Báo cáo KPI",
  import: "Tờ khai",
  "mst-hq": "Gán MST và Đại lý",
  teams: "Tổ đội",
  rules: "Quy tắc KPI",
  adjustments: "Điểm cộng trừ",
  admin: "Quản trị",
};
const REPORT_VIEW_LABELS = {
  overview: "Tổng quan",
  teams: "Theo tổ đội",
  staff: "Theo nhân viên",
  companies: "Theo doanh nghiệp",
  hq: "Theo hải quan",
  adjustments: "Điểm cộng trừ",
};
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const pad = (value) => String(value).padStart(2, "0");

function monthBounds(ym) {
  if (!MONTH.test(ym)) return null;
  const year = Number(ym.slice(0, 4));
  const month = Number(ym.slice(5, 7));
  if (month < 1 || month > 12) return null;
  const last = new Date(year, month, 0).getDate();
  return { from: `${ym}-01`, to: `${ym}-${pad(last)}` };
}

function currentMonthBounds(now) {
  return monthBounds(`${now.getFullYear()}-${pad(now.getMonth() + 1)}`);
}

/** Trang và kỳ người dùng đang xem, lấy từ chuỗi truy vấn của URL. */
export function describePage(search, now = new Date()) {
  const base = pagePeriod(search, now);
  const params = new URLSearchParams(search || "");
  const filters = {};
  for (const key of ["mst","q","staff","team","ruleId","so_tk","status","type","flags","kind","hq","deleted","decl","slip","group","mine","state"]) {
    if (params.get(key)) filters[key] = params.get(key);
  }
  return Object.keys(filters).length ? { ...base, filters } : base;
}

function pagePeriod(search, now) {
  const params = new URLSearchParams(search || "");
  const tab = TAB_LABELS[params.get("tab")] ? params.get("tab") : "reports";
  const page = tab === "reports"
    ? `${TAB_LABELS.reports} · ${REPORT_VIEW_LABELS[params.get("view")] || REPORT_VIEW_LABELS.overview}`
    : TAB_LABELS[tab];
  const from = params.get("from") || "";
  const to = params.get("to") || "";
  if (ISO_DAY.test(from) && ISO_DAY.test(to) && from <= to) return { page, from, to };

  const range = params.get("range") || "";
  if (range === "all" || range === "all_time") return { page, periodScope: "all" };

  const month = monthBounds(params.get("month") || "");
  if (month) return { page, ...month };

  if (tab === "reports") {
    const quick = range && range !== "custom" ? range : "this_month";
    const computed = computeQuickRange(quick, now);
    if (computed?.from && computed?.to) return { page, from: computed.from, to: computed.to };
    return { page, periodScope: "all" };
  }

  return { page, ...currentMonthBounds(now) };
}

// **đậm** hoặc [chữ](đường dẫn); đường dẫn được phép chứa một cặp ngoặc lồng.
const INLINE = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g;

function mergeText(parts) {
  const merged = [];
  for (const part of parts) {
    const last = merged[merged.length - 1];
    if (last && !last.bold && !last.href && !part.bold && !part.href) last.text += part.text;
    else merged.push(part);
  }
  return merged.filter((part) => part.text !== "");
}

function inline(line) {
  const parts = [];
  let cursor = 0;
  for (const match of line.matchAll(INLINE)) {
    if (match.index > cursor) parts.push({ text: line.slice(cursor, match.index) });
    if (match[1] !== undefined) parts.push({ text: match[1], bold: true });
    // Chỉ nhận đường dẫn trong chính ứng dụng ("/?..."); đường dẫn khác chỉ còn là chữ.
    else if (match[3].startsWith("/?")) parts.push({ text: match[2], href: match[3] });
    else parts.push({ text: match[2] });
    cursor = match.index + match[0].length;
  }
  if (cursor < line.length) parts.push({ text: line.slice(cursor) });
  return mergeText(parts);
}

/** Câu trả lời của AI → khối { type: "p", parts } hoặc { type: "ul", items }; không bao giờ chèn HTML. */
export function parseAssistantText(text) {
  const blocks = [];
  let list = null;
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      list = null;
      continue;
    }
    const bullet = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (bullet) {
      if (!list) {
        list = { type: "ul", items: [] };
        blocks.push(list);
      }
      list.items.push(inline(bullet[1]));
      continue;
    }
    list = null;
    blocks.push({ type: "p", parts: inline(line.replace(/^#{1,6}\s+/, "")) });
  }
  return blocks;
}

// Mẫu kết nối kiểu OpenAI. Tên mô hình không điền sẵn vì các hãng đổi tên thường xuyên: bấm
// "Tải danh sách mô hình" sau khi dán khoá để chọn. 9router chạy trên chính máy chủ này.
export const AI_PRESETS = Object.freeze([
  { id: "gemini", label: "Gemini (Google)", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", keyHint: "Lấy khoá tại aistudio.google.com" },
  { id: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", keyHint: "Lấy khoá tại platform.openai.com" },
  { id: "openrouter", label: "OpenRouter (nhiều hãng trong một khoá)", baseUrl: "https://openrouter.ai/api/v1", keyHint: "Lấy khoá tại openrouter.ai" },
  { id: "deepseek", label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", keyHint: "Lấy khoá tại platform.deepseek.com" },
  { id: "glm", label: "GLM (Zhipu)", baseUrl: "https://open.bigmodel.cn/api/paas/v4", keyHint: "Lấy khoá tại open.bigmodel.cn" },
  { id: "kimi", label: "Kimi (Moonshot)", baseUrl: "https://api.moonshot.cn/v1", keyHint: "Lấy khoá tại platform.moonshot.cn; tài khoản quốc tế dùng api.moonshot.ai" },
  { id: "qwen", label: "Qwen (Alibaba)", baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", keyHint: "Lấy khoá tại Alibaba Cloud Model Studio" },
  { id: "minimax", label: "MiniMax", baseUrl: "https://api.minimax.io/v1", keyHint: "Lấy khoá tại platform.minimax.io" },
  { id: "9router", label: "9router trên máy này", baseUrl: "http://host.docker.internal:20128/v1", keyHint: "Khoá lấy trong bảng điều khiển 9router (localhost:20128)" },
  { id: "custom", label: "Tự nhập địa chỉ", baseUrl: "", keyHint: "Bất kỳ dịch vụ nào có API kiểu OpenAI" },
]);
