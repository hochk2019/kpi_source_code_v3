import { vietnamDay } from '../ecus-operators/operatorEvidence.js';
import { foldText } from './aiTools.js';
import type { AiMessage, AiStore } from './aiStore.js';
import type { AiActor } from './aiTools.js';
import { guidanceFor, findNote, internalAnswer } from './aiGuidance.js';
import type { AiChatContext } from './aiService.js';
import { privateQuestion } from './aiPrivacy.js';

type Period = { from: string; to: string };
type Focus = { period: Period; query: string; metric?: string; awaitingMetric?: boolean };
const day = (date: Date) => date.toISOString().slice(0, 10);
const offset = (iso: string, days: number) => day(new Date(Date.parse(iso) + days * 86400000));
const pad = (n: number) => String(n).padStart(2, '0');
function month(year: number, n: number) {
  return { from: day(new Date(Date.UTC(year, n - 1, 1))), to: day(new Date(Date.UTC(year, n, 0))) };
}
function valid(iso: string) {
  return /^\d{4}-\d\d-\d\d$/.test(iso) && Number.isFinite(Date.parse(iso)) && day(new Date(iso)) === iso;
}

function parsePeriod(q: string, today: string) {
  const year = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));
  const parts: Period[] = [];
  const single = (date: string) => ({ from: date, to: date });
  const rest = q.replace(/\b(?:ngay\s+)?(\d{4})-(\d{2})-(\d{2})\b|\b(?:ngay\s+)?(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}))?\b|\bthang\s+(\d{1,2})(?:\s*(?:\/|nam\s+)(\d{4}))?\b|\b(?:ngay )?(hom nay|hom qua|hom kia|tuan nay|tuan truoc|thang nay|thang truoc|nam nay|nam truoc)\b/g,
    (_, y, m, d, date, mm, yyyy, monthNo, monthYear, relative) => {
      if (y) parts.push(single([y, m, d].join('-')));
      else if (date) parts.push(single([yyyy || year, pad(+mm), pad(+date)].join('-')));
      else if (monthNo) parts.push(+monthNo > 0 && +monthNo <= 12 ? month(Number(monthYear || year), +monthNo) : single(''));
      else if (relative.startsWith('hom')) parts.push(single(offset(today, relative === 'hom nay' ? 0 : relative === 'hom qua' ? -1 : -2)));
      else if (relative.startsWith('tuan')) {
        const monday = offset(today, -((new Date(today).getUTCDay() + 6) % 7) - (relative === 'tuan truoc' ? 7 : 0));
        parts.push({ from: monday, to: offset(monday, 6) });
      } else if (relative.startsWith('thang')) parts.push(month(year, currentMonth - Number(relative === 'thang truoc')));
      else {
        const selected = year - Number(relative === 'nam truoc');
        parts.push({ from: selected + '-01-01', to: selected + '-12-31' });
      }
      return ' ';
    }).replace(/\s+/g, ' ').trim();
  const unique = [...new Map(parts.map(p => [p.from + p.to, p])).values()];
  if (unique.some(p => !valid(p.from) || !valid(p.to)))
    return { rest, clarification: 'Ngày hoặc tháng chưa hợp lệ. Bạn muốn xem ngày nào? Có thể nhập ngày/tháng/năm.' };
  if (unique.length === 2 && /\bden\b/.test(q) && unique[0].from <= unique[1].to)
    return { period: { from: unique[0].from, to: unique[1].to }, rest: rest.replace(/\btu den\b/, '').trim() };
  if (unique.length > 1)
    return { rest, clarification: 'Bạn muốn xem kỳ nào trước? Hãy nêu một ngày hoặc một khoảng từ ngày bắt đầu đến ngày kết thúc.' };
  return { period: unique[0] as Period | undefined, rest };
}

const reportWords = /\b(?:kpi|to khai|bao cao|so to|bao nhieu to|luong to|san luong|diem cua|tong diem|diem cong tru|phieu|nhan vien|doanh nghiep|khach|dai ly|chi cuc|hai quan|ecus|mst|to doi|cong ty|giam hang|chua gan|phan cong|xep hang|ben thue|giay phep)\b/;
const rankWords = /\b(?:hang(?: thu)?|top|(?:cao|dung|xep|nhieu|ai|nguoi) thu)\s*#?\s*(?:\d+|nhat|mot|nhi|hai|ba|tu|bon|nam|sau|bay|tam|chin|muoi)\b|\b(?:ai|nhan vien nao)\b.*\b(?:dan dau|dung dau|cao nhat|nhieu (?:to khai |to )?nhat)\b/;
const metricOnly = /^(?:theo |tinh theo |ve )?(?:diem kpi|kpi|diem|so to(?: khai)?|san luong)[.!? ]*$/;
const periodOnly = /^(?:con |the )?(?:tu den )?(?:thi sao|the nao|sao)?[.!? ]*$/;

export function planQuestion(question: string, context: AiChatContext, now: Date, history: AiMessage[]) {
  const today = vietnamDay(now);
  const q = foldText(question);
  const writing = /\b(?:soan|viet (?:email|thu|giup|mot|lai|bai|tin|cho)|dich sang|dich giup|dich cau|dich doan|dich tu|dich van ban|sua loi chinh ta|cong thuc excel)\b/.test(q)
    && !/\b(?:lay so lieu|dua (?:tren|vao) bao cao|theo bao cao|tu bao cao)\b/.test(q);
  const previous = [...history].reverse().find(m => m.role === 'assistant')?.payload.focus as Focus | undefined;
  const requested = parsePeriod(q, today);
  const base = valid(String(context.from)) && valid(String(context.to)) && context.from! <= context.to!
    ? { from: context.from!, to: context.to! }
    : month(Number(today.slice(0, 4)), Number(today.slice(5, 7)));
  let query = requested.rest ?? q;
  const continuation = Boolean(previous && requested.period && periodOnly.test(query + ' '));
  const clarifyMetric = previous?.awaitingMetric && metricOnly.test(query);
  if (continuation && previous) query = previous.query;
  if (clarifyMetric && previous) query = previous.query + ' ' + query;
  const ordinal = query.match(/^(?:con )?thu (\d+|hai|ba|tu|nam|sau|bay|tam|chin|muoi)(?: thi sao)?[?!. ]*$/);
  if (previous?.metric && ordinal) query = 'hang ' + ordinal[1];
  const ranking = rankWords.test(query) && !/\b(?:khach|cong ty|doanh nghiep|chi cuc|hai quan|to doi|phieu)\b/.test(query);
  const kpi = /\b(?:kpi|diem)\b/.test(query);
  const volume = /\b(?:to khai|so to|luong to|nhieu to|san luong)\b/.test(query);
  const follow = (clarifyMetric || continuation || ranking) && !/\bky (?:nay|dang xem|tren man hinh|dang chon)\b/.test(q);
  const inherited = follow ? previous?.period : undefined;
  const period = requested.period ?? inherited ?? base;
  const report = !writing && (ranking || reportWords.test(query) ||
    /\b(?:\d{10,13}|tong hop|tinh hinh|to nay|ho so|so lieu|nguoi truyen|phu trach|to lech)\b/.test(query));
  const general = !report && (writing || !/\b(?:ghi nho|luu lai|so tay|cach lam|gan giup|tam dung|hoi lai|lich su|hoi thoai|tim lai|nhac lai|da hoi)\b/.test(q));
  const metric = kpi && volume ? undefined : kpi ? 'KPI' : volume ? 'số tờ' : ranking ? previous?.metric : undefined;
  const awaitingMetric = ranking && !metric && !kpi && !volume;
  if (ranking && metric && !kpi && !volume) query += ' ' + foldText(metric);
  const uncertain = /\b(?:\d+ (?:ngay|tuan|thang) (?:qua|gan (?:day|nhat))|quy (?:nay|truoc|\d+)|nam \d{4}|dau thang|cuoi thang|tuan sau)\b/.test(requested.rest ?? q)
    || (!ranking && /\b(?:thu (?:[2-7]|hai|ba|tu|nam|sau|bay)|chu nhat)\b/.test(q));
  const clarification = report && requested.clarification ? requested.clarification
    : report && uncertain ? 'Bạn muốn xem ngày nào? Hãy ghi ngày/tháng/năm hoặc từ ngày bắt đầu đến ngày kết thúc.'
    : report && awaitingMetric ? 'Bạn muốn xếp hạng theo điểm KPI hay theo số tờ khai?'
    : undefined;
  const focus: Focus | undefined = report ? { query, period, metric, awaitingMetric } : undefined;
  return {
    query, period, focus, clarification, report, general, writing,
    needsPeriod: context.periodScope === 'all' && report && !requested.period && !inherited && !clarification,
    explicitPeriod: Boolean(requested.period || inherited),
  };
}

export function allowTool(name: string, query: string) {
  if (name === 'de_nghi_ghi_nho') return /\b(?:ghi nho|nho giup|hay nho|luu lai|tam dung|ghi vao so tay)\b/.test(query);
  if (name === 'de_nghi_luu_cach_lam') return /\b(?:luu|ghi nho)\b.*\b(?:cach lam|quy trinh)\b/.test(query);
  if (name === 'de_nghi_gan_mst') return /\bgan\b/.test(query) && !/\bchua gan\b(?!.*\bgan\b)/.test(query);
  return true;
}

export async function replyWithoutReport(
  question: string, plan: ReturnType<typeof planQuestion>, actor: AiActor, store: AiStore,
  external: boolean,
) {
  const guide = !plan.writing && guidanceFor(question);
  if (guide) return internalAnswer(guide, 'Hướng dẫn sử dụng');
  if (plan.clarification) return internalAnswer(plan.clarification, 'Cần làm rõ');
  if (!plan.writing && (!plan.report || /\b(?:quy uoc|so tay|ghi chu|luu y)\b/.test(plan.query))) {
    const note = await findNote(question, actor, store);
    if (note) return internalAnswer(note, 'Ghi nhớ cá nhân và sổ tay đã duyệt');
  }
  if (!external && plan.general)
    return internalAnswer('Mình có thể tra KPI, tờ khai và hướng dẫn thao tác. Bạn muốn xem KPI hôm nay hay tìm cách dùng một chức năng? Bật kết nối AI để hỏi thêm chủ đề khác.', 'Tra cứu nội bộ');
}

// Chỉ gửi lại lượt đã dùng kết nối. Câu trả lời có dữ liệu nội bộ chỉ gửi chủ đề.
export function externalHistory(history: AiMessage[]) {
  return history.filter(item => item.payload.external === true).map(item => ({
    role: item.role,
    content: item.role === 'user' || item.payload.general === true ? item.content.slice(0, 2500) : privateQuestion(item.content),
  }));
}
