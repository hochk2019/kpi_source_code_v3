// Dịch vụ trợ lý AI (spec ai-assistant): hỏi số liệu qua công cụ, tự học (sổ tay + cách làm),
// làm hộ việc có xác nhận, bản tin sáng, và phần quản trị (kết nối, giới hạn, duyệt điều đã học).
// Nguyên tắc: số liệu chỉ đến từ công cụ; việc ghi dữ liệu nghiệp vụ chỉ chạy khi người dùng bấm xác
// nhận và đi qua đúng dịch vụ sẵn có với quyền của chính người đó.

import { randomUUID } from 'node:crypto';
import type { PgTransactionPool } from '../../persistence/postgresTransaction.js';
import { vietnamDay } from '../ecus-operators/operatorEvidence.js';
import { readHistory } from './aiHistory.js';
import { readTrends } from './aiTrends.js';
import { patternsFor, decidePattern, savedRules } from './aiPatternRules.js';
import { aliases, personal, scopedReport, scopeName, visible } from './aiPrivacy.js';
import { allowTool, externalHistory, planQuestion, replyWithoutReport } from './aiConversation.js';
import { asksForGuide, createGuideLookup, GENERAL_PROMPT, internalAnswer, SYSTEM_GUIDE } from './aiGuidance.js';
import { filtersFor, localOnly, localReply } from './aiLocal.js';
import { reportAnswerCheck } from './aiReportVerification.js';

import { openSecret, sealSecret } from '../../config/secretBox.js';
import { AiGatewayError, completeChat, listModels, type AiFetch, type ChatMessage, type GatewayConnection } from './aiGateway.js';
import { normalizeAiSettings, type AiConnection, type AiLearning, type AiMessage, type AiSettings, type AiStore } from './aiStore.js';
import { buildAiTools, foldText, runAiTool, type AiActor, type AiCard, type AiToolContext, type ReportView } from './aiTools.js';

export class AiHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AiHttpError';
  }
}

export type AiEventWriter = { record(event: { area: string; action: string; actor?: string | null; subject?: string | null; summary: string; payload?: Record<string, unknown> }): Promise<void> };

export type AiServiceDeps = {
  learning?: { pool: PgTransactionPool; teamsReader: { readTeamRoster(): Promise<unknown> } };
  readOperations?: ReturnType<typeof import('./aiOperations.js').createOperationsReader>;
  readEvidence?: ReturnType<typeof import('./aiEvidence.js').createEvidenceReader>;
  store: AiStore;
  readReport(from: string, to: string, ruleId?:string): Promise<ReportView>;
  /** Ghi lô gán MST qua dịch vụ sẵn có (kiểm quyền mstEdit ở đó). Vắng thì trợ lý không đề nghị việc này. */
  assignMst?(actor: AiActor, body: unknown): Promise<unknown>;
  /** MST đã có dòng gán: trợ lý chỉ đề nghị gán cho doanh nghiệp chưa có dòng nào. */
  readAssignedTaxCodes?(): Promise<string[]>;
  listAccounts?(): Promise<AiActor[]>;
  fetchImpl?: AiFetch;
  now?: () => Date;
  newId?: () => string;
  events?: AiEventWriter;
};

export type AiChatContext = { page?: string; from?: string; to?: string; periodScope?: string; filters?:unknown; local?:boolean; external?:boolean };
type Step = { label: string };
const MAX_ROUNDS = 6;
const HISTORY_MESSAGES = 12;
const ROLE_TEXT: Record<string, string> = { admin: 'quản trị viên', manager: 'quản lý', lead: 'trưởng tổ', staff: 'nhân viên' };
const pad = (value: number) => String(value).padStart(2, '0');
const localDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const text = (value: unknown) => String(value ?? '').trim();

function monthPeriod(now: Date): { from: string; to: string } {
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return { from: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`, to: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(last)}` };
}

function maskConnection(connection: AiConnection) {
  const { apiKeySealed, ...rest } = connection;
  return { ...rest, hasKey: apiKeySealed !== '' };
}

export class AiService {
  private readonly findGuide = createGuideLookup();
  private readonly now: () => Date;
  private readonly newId: () => string;

  constructor(private readonly deps: AiServiceDeps) {
    this.now = deps.now ?? (() => new Date());
    this.newId = deps.newId ?? (() => randomUUID());
  }

  // ---- quyền ----
  private canUse(actor: AiActor | null): actor is AiActor {
    return Boolean(actor && actor.permissions.aiUse === true);
  }

  private requireUse(actor: AiActor | null): AiActor {
    if (!actor) throw new AiHttpError(401, 'auth_required', 'Bạn cần đăng nhập để dùng trợ lý.');
    if (!this.canUse(actor)) throw new AiHttpError(403, 'forbidden', 'Tài khoản này chưa được cấp quyền dùng trợ lý AI.');
    return actor;
  }

  private requireManage(actor: AiActor | null): AiActor {
    if (!actor) throw new AiHttpError(401, 'auth_required', 'Bạn cần đăng nhập.');
    if (actor.permissions.accountManage !== true) throw new AiHttpError(403, 'forbidden', 'Chỉ quản trị viên được cài đặt trợ lý AI.');
    return actor;
  }

  private async activeConnections(): Promise<GatewayConnection[]> {
    const connections = (await this.deps.store.listConnections()).filter((item) => item.enabled);
    const result: GatewayConnection[] = [];
    for (const item of connections) {
      const opened = openSecret(item.apiKeySealed);
      if (opened.ok) result.push({ name: item.name, baseUrl: item.baseUrl, model: item.model, apiKey: opened.value });
    }
    return result;
  }

  async status(actor: AiActor | null) {
    const canUse = this.canUse(actor);
    const configured = canUse ? (await this.deps.store.listConnections()).some((item) => item.enabled) : false;
    const briefing = canUse && actor ? await this.deps.store.readBriefing(actor.username, localDay(this.now())) : null;
    return {
      canUse,
      ...(this.canLearn(actor) && this.deps.learning ? { learningAvailable: true } : {}),
      ...(canUse && actor?.role === 'admin' && this.deps.readOperations ? { operationsAvailable: true } : {}),
      ...(canUse && actor ? {localAvailable:true,scope:scopeName(actor),externalDefault:(await this.deps.store.readSettings()).externalDefault}:{}),
      canManage: Boolean(actor && actor.permissions.accountManage === true),
      configured,
      briefingUnread: Boolean(briefing && !briefing.readAt),
    };
  }

  private canLearn(actor: AiActor | null) {
    return actor?.role === 'admin' &&
      ['aiUse','accountManage','importEdit','mstEdit','adjustApprove'].every(key => actor.permissions[key] === true);
  }

  private learningSource(input: AiActor | null) {
    const actor = this.requireUse(input);
    if (!this.canLearn(actor)) throw new AiHttpError(403, 'forbidden', 'Chỉ quản trị viên đủ quyền nghiệp vụ được xem kinh nghiệm.');
    if (!this.deps.learning) throw new AiHttpError(503, 'unavailable', 'Máy chủ chưa hỗ trợ học từ lịch sử.');
    return { ...this.deps.learning, actor, today: vietnamDay(this.now()) };
  }

  async learning(input: AiActor | null) {
    const { pool, teamsReader, today } = this.learningSource(input);
    const history = await readHistory(pool, teamsReader, today);
    const patterns = patternsFor(history, await savedRules(pool));
    const { trends, guidance } = await readTrends(pool, today);
    return { from: history.from, to: history.to, patterns, trends, guidance };
  }

  async decidePattern(input: AiActor | null, body: unknown) {
    const { pool, teamsReader, today, actor } = this.learningSource(input);
    const history = await readHistory(pool, teamsReader, today);
    const result = await decidePattern(pool, history, await savedRules(pool), actor.username, body);
    if (result === 'stale') throw new AiHttpError(409, 'stale', 'Bằng chứng hoặc quyết định đã thay đổi. Hãy tải lại.');
    if (result !== 'ok') throw new AiHttpError(400, 'invalid', 'Kiểm tra điều kiện duyệt và số lần tối thiểu.');
    return { ok: true };
  }

  private async dailyLimit(actor:AiActor, settings:AiSettings) {
    if (!settings.dailyQuestionLimit) return false;
    const start = new Date(vietnamDay(this.now())+'T00:00:00+07:00').toISOString();
    const messages = await this.deps.store.countQuestionsSince(actor.username,start);
    // Lượt diễn giải có ghi nhận sử dụng, không tạo tin nhắn trong cuộc trò chuyện.
    const usage = this.deps.learning ? (await this.deps.store.usageByUser(start)).find(r=>r.username===actor.username) : null;
    return Math.max(messages,usage?.questions??0)>=settings.dailyQuestionLimit;
  }

  async explainTrends(input: AiActor | null) {
    const { pool, today, actor } = this.learningSource(input);
    const { facts, guidance, options } = await readTrends(pool, today);
    const local = { external: false, text: guidance };
    if (!options.length) return local;
    const settings = await this.deps.store.readSettings();
    if (await this.monthlyBudgetExhausted(settings)) return local;
    const connections = await this.activeConnections();
    if (!connections.length) return local;
    if (await this.dailyLimit(actor,settings)) return local;
    try {
      const result = await completeChat({
        connections, fetchImpl: this.deps.fetchImpl, timeoutMs: 15000,
        messages: [
          {role:'system', content:'Chọn từ một đến ba việc cần kiểm tra trước khi chốt KPI. Dữ liệu before và after là hai tuần liên tiếp. volume là số tờ, missing chưa gán, mismatch lệch người, pending chờ bên thuê, pendingSlips là số phiếu hiện đang chờ trong tháng, shifts là số nhóm đổi người truyền giữa hai tuần. Chỉ trả một mảng JSON gồm các mã khác nhau, theo thứ tự ưu tiên. Dùng đúng mã có thể chọn: ' + options.map(option => option.id).join(', ') + '. Không thêm lời giải thích.'},
          {role:'user', content:JSON.stringify(facts)},
        ],
      });
      await this.deps.store.addUsage({username:actor.username, connectionName:result.connectionName,kind:'chat',...result.usage});
      let selected: unknown;
      try {
        selected = JSON.parse(result.message.content ?? '');
      } catch {
        return local;
      }
      const available = new Map(options.map(option => [option.id, option.action]));
      if (!Array.isArray(selected) || selected.length === 0 || selected.length > 3 ||
        new Set(selected).size !== selected.length || selected.some(id => typeof id !== 'string' || !available.has(id))) {
        return local;
      }
      return { external: true, text: selected.map(id => '- ' + available.get(id)).join('\n') };
    } catch (error) {
      if (error instanceof AiGatewayError) return local;
      throw error;
    }
  }

  async operations(actorInput: AiActor | null) {
    const actor = this.requireUse(actorInput);
    if (actor.role !== 'admin') throw new AiHttpError(403, 'forbidden', 'Bản tin vận hành dành cho quản trị viên.');
    if (!this.deps.readOperations) throw new AiHttpError(503, 'unavailable', 'Máy chủ chưa hỗ trợ bản tin vận hành.');
    const snapshot = await this.deps.readOperations(actor);
    if (this.deps.learning && this.canLearn(actor)) {
      const link = {
        id:'learned-suggestions', title:'Gợi ý đã duyệt', action:'Xem gợi ý',
        href:'/?section=operations&tab=import&importTab=list&aiSuggestions=1',
      };
      try {
        const {pool,teamsReader}=this.deps.learning;
        const saved=await savedRules(pool);
        if(saved.some(s=>s.decision.status==='approved')){
          const history=await readHistory(pool,teamsReader,vietnamDay(this.now()));
          const n=patternsFor(history,saved).reduce((sum,p)=>sum+p.matchCount,0);
          if(n) snapshot.items.push({...link,level:'warning',detail:n+' gợi ý cho tờ mới cần xác nhận.'});
        }
      } catch {
        snapshot.items.push({...link,level:'unknown',detail:'Chưa đọc được gợi ý. Hãy tải lại.'});
      }
    }
    return snapshot;
  }

  // ---- hỏi đáp ----
  private async systemPrompt(actor: AiActor, context: AiChatContext, period: { from: string; to: string }): Promise<string> {
    const learnings = (await this.deps.store.listLearnings()).filter((item) => visible(item,actor) && !personal(item));
    const page = /^(Báo cáo KPI( · (Tổng quan|Theo doanh nghiệp|Theo nhân viên|Theo tổ đội|Theo hải quan|Điểm cộng trừ))?|Gán MST và Đại lý|Tờ khai|Quy tắc KPI|Tổ đội|Điểm cộng trừ|Quản trị)$/.test(text(context.page)) ? text(context.page) : 'KPI';
    return [
      'Bạn là Trợ lý KPI. Giữ nguyên các bí danh dạng [Mã 1] để máy chủ đối chiếu. Trả lời bằng tiếng Việt.',
      `Hôm nay: ${dmy(vietnamDay(this.now()))}. Người hỏi: ${ROLE_TEXT[actor.role] ?? 'nhân viên'}.`,
      `Đang xem: ${page}. Kỳ mặc định khi không nêu ngày: ${period.from} đến ${period.to}.`,
      'Quy tắc bắt buộc:',
      '1. Đối với báo cáo và dữ liệu nội bộ: Mọi con số phải lấy từ công cụ ngay trong lượt này. Không lấy số từ lịch sử. Thiếu dữ liệu thì nói rõ, đề xuất cách kiểm tra.',
      'Với câu hỏi tổng quan số tờ hoặc tổng điểm KPI của kỳ, dùng tong_quan_kpi. Chỉ dùng kpi_hai_quan khi người dùng hỏi theo hải quan hoặc chi cục. Khi nêu chi cục, dùng nguyên bí danh của trường ten để máy chủ hiển thị cả tên và mã hải quan.',
      '2. Khi đọc báo cáo, dùng kỳ đã xác định ở trên và nêu kỳ của số liệu. Phân biệt số tờ và điểm KPI. Không tự đổi kỳ.',
      '3. Khi kết quả công cụ có "duong_dan", chèn liên kết dạng [chữ hiển thị](duong_dan). Không tự đặt ra đường dẫn.',
      '4. Trình bày: câu trả lời chính trước, sau đó tối đa 6 gạch đầu dòng bắt đầu bằng "- ". In đậm bằng **chữ**. Không dùng bảng, không dùng tiêu đề, không dùng biểu tượng cảm xúc.',
      '5. Việc có ghi dữ liệu: chỉ được dùng công cụ de_nghi_*. Không bao giờ nói đã làm xong khi người dùng chưa bấm Xác nhận trên thẻ.',
      '6. Khi người dùng sửa bạn, dặn điều cần nhớ hoặc giải thích cách gọi tên trong công ty: gọi de_nghi_ghi_nho. Khi vừa làm xong một việc nhiều bước mà người dùng muốn lặp lại: gọi de_nghi_luu_cach_lam.',
      '7. Câu hỏi khớp một cách làm đã học: gọi xem_cach_lam trước rồi làm đúng theo đó.',
      '8. Hãy trả lời cả câu hỏi đời thường, tính toán, Excel, soạn thảo và giải thích khái niệm. Trả lời tự nhiên, không gắn nguồn KPI cho các câu này. Không tự nhận đã truy cập internet hoặc có thông tin thời gian thực.',
      '9. Với câu hỏi tiếp nối, dùng chủ đề trước. Nếu thiếu đối tượng hoặc có nhiều cách hiểu, hãy hỏi lại một câu ngắn với hai lựa chọn cụ thể. Khi chưa rõ kết quả, gợi ý bước tiếp theo.',
      '10. Chỉ dùng công cụ ghi nhớ hoặc đề nghị thay đổi khi người dùng thực sự yêu cầu. Không bịa nút, liên kết hoặc thông tin của hệ thống.',
      SYSTEM_GUIDE,
      learnings.some(item => item.kind === 'note') ? 'Có ghi nhớ đã duyệt, xem nội bộ.' : 'Sổ tay: chưa có gì.',
      learnings.some(item => item.kind === 'skill') ? 'Có cách làm đã duyệt, xem nội bộ.' : 'Cách làm đã học: chưa có.',
    ].join('\n');
  }

  private monthStartIso() {
    const now = this.now();
    return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  }

  private async monthlyBudgetExhausted(settings?: AiSettings) {
    const current = settings ?? await this.deps.store.readSettings();
    if (current.monthlyTokenBudget <= 0) return false;
    return (await this.deps.store.tokensSince(this.monthStartIso())) >= current.monthlyTokenBudget;
  }

  private toolContext(actor: AiActor, settings: AiSettings, period: { from: string; to: string }, conversationId: string): AiToolContext {
    return {
      actor,
      scope:scopeName(actor),
      store: this.deps.store,
      settings,
      readReport: async (from,to)=>scopedReport(await this.deps.readReport(from,to),actor),
      period,
      conversationId,
      canAssignMst: Boolean(this.deps.assignMst) && actor.permissions.mstEdit === true,
      ...(this.deps.readAssignedTaxCodes ? { readAssignedTaxCodes: this.deps.readAssignedTaxCodes } : {}),
      newId: this.newId,
      now: () => this.now().toISOString(),
    };
  }

  private async runAgent(
    connections: GatewayConnection[], messages: ChatMessage[], ctx: AiToolContext,
    readLocally: () => ReturnType<typeof localReply>,
    plan: ReturnType<typeof planQuestion>,
  ) {
    const mask=aliases();
    const sources=new Set<string>();
    const reports: unknown[] = [];
    const tools = plan.general ? [] : buildAiTools(ctx).filter(tool => allowTool(tool.function.name, plan.query));
    const steps: Step[] = [];
    const cards: AiCard[] = [];
    const skillIds: string[] = [];
    const usage = { promptTokens: 0, completionTokens: 0 };
    let connectionName = '';
    for (let round = 0; round <= MAX_ROUNDS; round += 1) {
      const result = await completeChat({
        connections,
        messages,
        // Vòng cuối không đưa công cụ để buộc AI trả lời bằng chữ.
        ...(round < MAX_ROUNDS ? { tools } : {}),
        ...(this.deps.fetchImpl ? { fetchImpl: this.deps.fetchImpl } : {}),
      });
      usage.promptTokens += result.usage.promptTokens;
      usage.completionTokens += result.usage.completionTokens;
      connectionName = result.connectionName;
      const calls = plan.general ? [] : result.message.tool_calls ?? [];
      if (calls.length === 0 || round === MAX_ROUNDS) {
        const draft = text(result.message.content);
        const answer = mask.resolve(draft);
        const dataClaim = plan.report || /\b(?:diem kpi|phieu diem|tong diem|xep hang|\d+ to khai)\b/.test(foldText(answer));
        const unsupported = dataClaim && /\d/.test(answer) && !sources.size && !cards.length;
        const checked = reports.length ? reportAnswerCheck(draft, reports, sources, ctx.period) : null;
        if (unsupported || checked?.ok === false || /\[Mã[^\S\r\n]*\d+\]/i.test(answer)) {
          const verified = plan.general ? internalAnswer('Bạn muốn kiểm tra số liệu nào và trong kỳ nào?', 'Cần xác nhận số liệu') : await readLocally();
          const label = verified.text.includes('[Nguồn báo cáo KPI](')
            ? 'Đã tra lại số liệu trong báo cáo nội bộ'
            : 'Chưa đủ nguồn để xác nhận câu trả lời của AI';
          return {
            ...verified,
            steps: [...verified.steps, { label }],
            cards, skillIds, usage, chargedConnectionName: connectionName,
          };
        }
        if (checked) {
          steps.push({ label: checked.hasNumbers ? 'Đã kiểm tra số và kỳ với báo cáo trong lượt này' : 'Đã kiểm tra kỳ nguồn báo cáo' });
        }
        const sourceText=Array.from(sources).map(link=>'[Nguồn báo cáo KPI]('+link+')').join(' ');
        return { text: [(answer || 'Em chưa có câu trả lời cho việc này.'),sourceText].filter(Boolean).join('\n'), steps, cards, skillIds, usage, connectionName };
      }
      messages.push(result.message);
      for (const call of calls) {
        let args: Record<string, unknown> = {};
        try {
          const parsed: unknown = JSON.parse(call.function.arguments || '{}',(_k,v)=>typeof v==='string'?mask.resolve(v):v);
          if (parsed && typeof parsed === 'object') args = parsed as Record<string, unknown>;
        } catch {
          args = {};
        }
        let outcome;
        try {
          if (!tools.some(tool => tool.function.name === call.function.name)) throw new Error('Công cụ chưa được yêu cầu.');
          if (plan.explicitPeriod && !call.function.name.startsWith('de_nghi_')) Object.assign(args, { tu_ngay: ctx.period.from, den_ngay: ctx.period.to });
          outcome = await runAiTool(call.function.name, args, ctx);
        } catch (error) {
          outcome = { label: `Công cụ ${call.function.name} gặp lỗi`, result: { loi: (error as Error)?.message || 'Lỗi không rõ.' } };
        }
        steps.push({ label: outcome.label });
        if (outcome.card) cards.push(outcome.card);
        const skillId = (outcome.result as { ma_cach_lam?: unknown } | null)?.ma_cach_lam;
        if (typeof skillId === 'string') skillIds.push(skillId);
        const link=(outcome.result as {duong_dan?:string})?.duong_dan;
        if (link) {
          sources.add(link);
          reports.push(outcome.result);
        }
        messages.push({ role: 'tool', tool_call_id: call.id, content: mask.encode(outcome.result).slice(0, 14_000) });
      }
    }
    throw new AiHttpError(500, 'agent_loop', 'Trợ lý không hoàn tất được câu trả lời.');
  }

  async chat(actorInput: AiActor | null, body: unknown) {
    const actor = this.requireUse(actorInput);
    const input = (body && typeof body === 'object' ? body : {}) as { conversationId?: unknown; message?: unknown; context?: AiChatContext };
    const question = text(input.message);
    if (!question) throw new AiHttpError(400, 'empty_message', 'Bạn chưa nhập câu hỏi.');
    if (question.length > 2000) throw new AiHttpError(400, 'message_too_long', 'Câu hỏi dài quá 2.000 ký tự.');

    const now = this.now();
    const settings = await this.deps.store.readSettings();
    if (await this.dailyLimit(actor,settings)) {
      throw new AiHttpError(429, 'daily_limit', `Hôm nay bạn đã hỏi đủ ${settings.dailyQuestionLimit} câu. Mai hỏi tiếp, hoặc nhờ quản trị viên nâng giới hạn.`);
    }
    const context = input.context && typeof input.context === 'object' ? input.context : {};
    if (!scopeName(actor)) throw new AiHttpError(403,'missing_scope','Hãy liên kết tài khoản với nhân viên hoặc tổ trước khi tra cứu.');
    const id = text(input.conversationId);
    const existing = id ? await this.deps.store.readConversation(id) : null;
    if (id && existing?.username !== actor.username) throw new AiHttpError(404, 'conversation_not_found', 'Không tìm thấy cuộc trò chuyện.');
    const history = id ? await this.deps.store.listMessages(id, HISTORY_MESSAGES) : [];
    if (history.some(m => m.role === 'assistant' && m.payload.scope !== scopeName(actor)))
      throw new AiHttpError(403,'changed_scope','Phạm vi dữ liệu đã thay đổi. Hãy mở cuộc mới.');
    const plan = planQuestion(question, context, now, history);
    const filters = filtersFor(context.filters);
    if (context.page === 'Điểm cộng trừ' && context.local) filters.view = 'adjustments';
    const external = context.external === true || (context.external === undefined && !context.local && settings.externalDefault);
    let immediate = await replyWithoutReport(question, plan, actor, this.deps.store, external);
    if (!immediate && external && !context.local && !plan.writing && !plan.explicitPeriod &&
        !Object.keys(filters).length && asksForGuide(foldText(question)) && !(await this.monthlyBudgetExhausted(settings))) {
      immediate = await this.findGuide(question, await this.activeConnections(), this.deps.fetchImpl);
    }
    const local = Boolean(immediate || !external || (!plan.general && (localOnly(plan.query) || Object.keys(filters).length ||
      (plan.explicitPeriod && /^(?:kpi|tong diem(?: kpi)?)(?: the nao| ra sao)?[?.! ]*$/.test(plan.query)))));
    if (!immediate && plan.needsPeriod) throw new AiHttpError(400, 'need_period', 'Bạn đang xem tất cả kỳ. Chọn một kỳ hoặc ghi ngày cần xem trong câu hỏi.');
    if (!local && await this.monthlyBudgetExhausted(settings)) {
      throw new AiHttpError(429, 'monthly_budget', 'Trợ lý đã dùng hết ngân sách của tháng này. Quản trị viên có thể nâng ngân sách trong Quản trị → Trợ lý AI.');
    }
    const connections = local ? [] : await this.activeConnections();
    if (!local && !connections.length) {
      throw new AiHttpError(409, 'not_configured', 'Trợ lý chưa có kết nối AI. Quản trị viên vào Quản trị → Trợ lý AI để thêm kết nối.');
    }

    const conversationId = id || this.newId();
    await this.deps.store.saveConversation({ id: conversationId, username: actor.username, title: existing?.title ?? question.slice(0, 80), updatedAt: now.toISOString() });
    await this.deps.store.addMessage({ id: this.newId(), conversationId, username: actor.username, role: 'user', content: question, payload: { external: !local }, helpful: null, createdAt: now.toISOString() });
    let outcome;
    try {
      const ctx = this.toolContext(actor, settings, plan.period, conversationId);
      if (local) ctx.readReport = async (from, to) => scopedReport(await this.deps.readReport(from, to, filters.ruleId), actor, filters, /\bcua toi\b/.test(plan.query));
      const readLocally = () => localReply(plan.query, ctx, filters, context.page, this.deps.readEvidence);
      outcome = immediate ?? (local ? await readLocally() : await this.runAgent(connections, [
        { role: 'system', content: plan.general ? GENERAL_PROMPT : await this.systemPrompt(actor, context, plan.period) },
        ...externalHistory(history),
        { role: 'user', content: question },
      ], ctx, readLocally, plan));
    } catch (error) {
      if (error instanceof AiGatewayError) throw new AiHttpError(502, 'ai_unreachable', error.message);
      throw error;
    }
    const period = outcome.text.includes('[Nguồn báo cáo KPI](') ? plan.period : undefined;
    const chargedConnectionName = 'chargedConnectionName' in outcome && typeof outcome.chargedConnectionName === 'string'
      ? outcome.chargedConnectionName
      : undefined;
    await this.deps.store.addUsage({ username: actor.username, connectionName: chargedConnectionName ?? outcome.connectionName, kind: 'chat', ...outcome.usage });
    const reply: AiMessage = {
      id: this.newId(), conversationId, username: actor.username, role: 'assistant', content: outcome.text,
      payload: { steps: outcome.steps, cards: outcome.cards, connectionName: outcome.connectionName, skillIds: outcome.skillIds,
        period, scope: scopeName(actor), focus: immediate && !plan.clarification ? undefined : plan.focus,
        external: !local && outcome.connectionName !== 'Nội bộ', general: plan.general && !outcome.steps.length && !outcome.cards.length },
      helpful: null, createdAt: this.now().toISOString(),
    };
    await this.deps.store.addMessage(reply);
    return { conversationId, period, message: this.publicMessage(reply) };
  }

  private publicMessage(message: AiMessage) {
    const payload = message.payload as { steps?: Step[]; cards?: AiCard[]; connectionName?: string; period?: { from: string; to: string } };
    return {
      id: message.id, role: message.role, text: message.content, helpful: message.helpful, createdAt: message.createdAt,
      steps: payload.steps ?? [], cards: payload.cards ?? [], connectionName: payload.connectionName ?? '',
      ...(payload.period?.from && payload.period?.to ? { period: payload.period } : {}),
    };
  }

  async notes(actorInput:AiActor|null) {
    const actor=this.requireUse(actorInput);
    return {notes:(await this.deps.store.listLearnings()).filter(n=>n.createdBy===actor.username||(!personal(n)&&n.status==='approved')).map(n=>({
      id:n.id,body:n.body,scope:personal(n)?'private':'shared',status:n.status,own:n.createdBy===actor.username,
    }))};
  }

  async evidence(actorInput:AiActor|null,body:unknown){
    const actor=this.requireUse(actorInput);
    if(!this.deps.readEvidence) throw new AiHttpError(503,'no_reader','Chưa có nguồn hồ sơ trên máy chủ này.');
    return this.deps.readEvidence(actor,body);
  }

  async saveNote(actorInput:AiActor|null,body:unknown) {
    const actor=this.requireUse(actorInput);
    const input=body as {scope?:unknown;body?:unknown}|null;
    const content=text(input?.body);
    if(!content||content.length>400)throw new AiHttpError(400,'invalid_note','Nhập ghi nhớ từ 1 đến 400 ký tự.');
    const shared=input?.scope==='shared';
    const now=this.now().toISOString();
    await this.deps.store.saveLearning({id:(shared?'':'private-')+this.newId(),kind:'note',body:content,title:'',
      createdBy:actor.username,status:shared?'pending':'approved',reviewedBy:'',createdAt:now,updatedAt:now,uses:0,helpful:0});
    return this.notes(actor);
  }

  async removeNote(actorInput:AiActor|null,id:string){
    const actor=this.requireUse(actorInput);
    const note=(await this.deps.store.listLearnings()).find(n=>n.id===id&&n.createdBy===actor.username&&personal(n));
    if(!note)throw new AiHttpError(404,'missing_note','Không tìm thấy ghi nhớ cá nhân.');
    await this.deps.store.deleteLearning(id);
    return this.notes(actor);
  }

  async listConversations(actorInput: AiActor | null) {
    const actor = this.requireUse(actorInput);
    return { conversations: await this.deps.store.listConversations(actor.username, 20) };
  }

  async readConversation(actorInput: AiActor | null, id: string) {
    const actor = this.requireUse(actorInput);
    const conversation = await this.deps.store.readConversation(id);
    if (!conversation || conversation.username !== actor.username) throw new AiHttpError(404, 'conversation_not_found', 'Không tìm thấy cuộc trò chuyện.');
    const learnings = new Map((await this.deps.store.listLearnings()).map((item) => [item.id, item]));
    const messages = [];
    for (const message of await this.deps.store.listMessages(id, 60)) {
      if(message.role==='assistant' && message.payload.scope!==scopeName(actor))throw new AiHttpError(403,'changed_scope','Phạm vi dữ liệu đã thay đổi. Hãy mở cuộc mới.');
      const view = this.publicMessage(message);
      // Thẻ lưu lúc trả lời có thể đã cũ: lấy lại trạng thái hiện tại.
      for (const card of view.cards) {
        if (card.type === 'action') {
          const current = await this.deps.store.readAction(card.id);
          card.status = current ? (this.isClaimed(current) ? 'working' : current.status) : card.status;
        }
        else card.status = learnings.get(card.id)?.status ?? 'rejected';
      }
      messages.push(view);
    }
    return { conversation, messages };
  }

  async feedback(actorInput: AiActor | null, messageId: string, helpful: unknown) {
    const actor = this.requireUse(actorInput);
    const next = helpful === true;
    const applied = await this.deps.store.setMessageHelpful(messageId, actor.username, next);
    if (!applied) throw new AiHttpError(404, 'message_not_found', 'Không tìm thấy câu trả lời này.');
    const skillIds = ((applied.message.payload as { skillIds?: string[] }).skillIds ?? []);
    if (applied.previousHelpful !== true && next) {
      for (const id of skillIds) await this.deps.store.bumpLearning(id, 'helpful', 1);
    } else if (applied.previousHelpful === true && !next) {
      for (const id of skillIds) await this.deps.store.bumpLearning(id, 'helpful', -1);
    }
    return { helpful: next };
  }

  // ---- làm hộ việc ----
  private actionOutcome(action: { status: string; result: Record<string, unknown> | null; payload: Record<string, unknown> }) {
    if (action.status === 'done') {
      const created = Number(action.result?.created);
      const rows = Array.isArray((action.payload as { rows?: unknown }).rows) ? ((action.payload as { rows: unknown[] }).rows.length) : 0;
      return { status: 'done' as const, created: Number.isFinite(created) ? created : rows };
    }
    if (action.status === 'cancelled') return { status: 'cancelled' as const };
    if (action.status === 'failed') {
      const reason = typeof action.result?.error === 'string' && action.result.error ? action.result.error : 'lỗi không rõ';
      throw new AiHttpError(409, 'action_failed', `Không gán được: ${reason} Mở trang Gán MST và Đại lý để xử lý từng dòng.`);
    }
    return null;
  }

  private isClaimed(action: { status: string; result: Record<string, unknown> | null }) {
    return action.status === 'pending' && action.result?.claimed === true;
  }

  private async waitForAction(id: string) {
    for (let i = 0; i < 50; i += 1) {
      const latest = await this.deps.store.readAction(id);
      if (!latest || latest.status !== 'pending' || latest.result?.claimed !== true) return latest;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return this.deps.store.readAction(id);
  }

  async decideAction(actorInput: AiActor | null, id: string, confirm: boolean) {
    const actor = this.requireUse(actorInput);
    const action = await this.deps.store.readAction(id);
    if (!action || action.username !== actor.username) throw new AiHttpError(404, 'action_not_found', 'Không tìm thấy việc cần xác nhận.');
    const settled = this.actionOutcome(action);
    if (settled) return settled;
    if (this.isClaimed(action)) {
      const latest = await this.waitForAction(id);
      const waited = latest ? this.actionOutcome(latest) : null;
      if (waited) return waited;
      throw new AiHttpError(409, 'action_in_progress', 'Việc này đang được xử lý hoặc kết quả chưa rõ. Mở trang Gán MST và Đại lý để kiểm tra, không xác nhận lại.');
    }
    if (confirm) {
      if (action.kind !== 'assign_mst' || !this.deps.assignMst) throw new AiHttpError(400, 'action_unsupported', 'Trợ lý chưa làm được việc này.');
      if (actor.permissions.mstEdit !== true) throw new AiHttpError(403, 'forbidden', 'Bạn không có quyền sửa gán MST.');
      if(!scopeName(actor)||action.payload.scope!==scopeName(actor))throw new AiHttpError(403,'changed_scope','Phạm vi đã thay đổi, hãy lập lại đề nghị.');
    }
    const claimed = await this.deps.store.claimAction(id, actor.username, confirm ? 'confirm' : 'cancel');
    if (!claimed) {
      const latest = await this.waitForAction(id);
      if (!latest || latest.username !== actor.username) throw new AiHttpError(404, 'action_not_found', 'Không tìm thấy việc cần xác nhận.');
      const waited = this.actionOutcome(latest);
      if (waited) return waited;
      throw new AiHttpError(409, 'action_in_progress', 'Việc này đang được xử lý hoặc kết quả chưa rõ. Mở trang Gán MST và Đại lý để kiểm tra, không xác nhận lại.');
    }
    if (!confirm) return { status: 'cancelled' as const };
    const payload = claimed.payload as { from: string; rows: Array<{ mst: string; company: string; person: string; team: string }> };
    try {
      await this.deps.assignMst!(actor, {
        source: 'table',
        detail: 'Qua trợ lý AI',
        changes: payload.rows.map((row) => ({
          op: 'create',
          row: { mst: row.mst, company: row.company, person_import: row.person, person_export: row.person, team: row.team, effective_from: payload.from, effective_to: '', status: '' },
        })),
      });
    } catch (error) {
      const reason = (error as Error)?.message || 'lỗi không rõ';
      await this.deps.store.saveAction({ ...claimed, status: 'failed', result: { error: reason } });
      throw new AiHttpError(409, 'action_failed', `Không gán được: ${reason} Mở trang Gán MST và Đại lý để xử lý từng dòng.`);
    }
    await this.deps.store.saveAction({ ...claimed, status: 'done', result: { created: payload.rows.length } });
    await this.deps.events?.record({
      area: 'ai', action: 'assign_mst', actor: actor.username, subject: `${payload.rows.length} MST`,
      summary: `Gán nhân viên phụ trách cho ${payload.rows.length} doanh nghiệp qua trợ lý AI`, payload: { from: payload.from, rows: payload.rows },
    });
    return { status: 'done' as const, created: payload.rows.length };
  }

  // ---- bản tin sáng ----
  private async composeBriefing(actor: AiActor, connections: GatewayConnection[]): Promise<string> {
    if(!scopeName(actor))throw new AiHttpError(403,'missing_scope','Chưa liên kết nhân viên hoặc tổ.');
    const mask=aliases();
    const now = this.now();
    const period = monthPeriod(now);
    const ctx = this.toolContext(actor, await this.deps.store.readSettings(), period, '');
    const facts: Record<string, unknown> = {
      tong_quan: (await runAiTool('tong_quan_kpi', {}, ctx)).result,
      khach_giam: (await runAiTool('kpi_doanh_nghiep', { loc: 'giam', gioi_han: 5 }, ctx)).result,
      khach_ky_nay_chua_co_to: (await runAiTool('kpi_doanh_nghiep', { loc: 'ky_nay_chua_co', gioi_han: 5 }, ctx)).result,
      co_to_chua_gan: (await runAiTool('kpi_doanh_nghiep', { loc: 'chua_gan', gioi_han: 5 }, ctx)).result,
      diem_cong_tru: (await runAiTool('diem_cong_tru', {}, ctx)).result,
    };
    if (actor.memberName) facts.kpi_cua_nguoi_nhan = (await runAiTool('kpi_nhan_vien', { ten: actor.memberName }, ctx)).result;
    const overview = facts.tong_quan as { to_khai: number; diem_kpi: number; to_khai_chua_gan_nhan_vien: number; duong_dan: string };
    const fallback = [
      `**Bản tin sáng ${dmy(localDay(now))}**`,
      `- Tháng này đến nay: ${overview.to_khai} tờ khai, ${String(overview.diem_kpi).replace('.', ',')} điểm KPI. [Mở báo cáo](${overview.duong_dan})`,
      `- ${overview.to_khai_chua_gan_nhan_vien} tờ khai chưa gán nhân viên.`,
      `- ${(facts.diem_cong_tru as { cho_duyet: number }).cho_duyet} phiếu điểm đang chờ duyệt.`,
    ].join('\n');
    if (await this.monthlyBudgetExhausted()) return fallback;
    try {
      const result = await completeChat({
        connections,
        messages: [
          {
            role: 'system',
            content: [
              `Viết bản tin sáng ${dmy(localDay(now))} cho ${ROLE_TEXT[actor.role] ?? 'nhân viên'}, giữ bí danh dạng [Mã 1].`,
              'Chỉ dùng số có trong dữ liệu JSON người dùng gửi. Không thêm số khác.',
              'Dạng: dòng đầu "**Bản tin sáng dd/mm**"; sau đó 3 nhóm "**Cần xử lý hôm nay**", "**Đáng chú ý**", "**Sắp đến hạn**", mỗi nhóm 1–3 gạch đầu dòng bắt đầu bằng "- ". Nhóm nào không có gì thì bỏ.',
              'Chèn liên kết dạng [chữ](duong_dan) khi dữ liệu có duong_dan. Tối đa 150 chữ. Không biểu tượng cảm xúc, không bảng.',
            ].join('\n'),
          },
          { role: 'user', content: mask.encode(facts).slice(0, 16_000) },
        ],
        ...(this.deps.fetchImpl ? { fetchImpl: this.deps.fetchImpl } : {}),
      });
      await this.deps.store.addUsage({ username: actor.username, connectionName: result.connectionName, kind: 'briefing', ...result.usage });
      return mask.resolve(text(result.message.content)) || fallback;
    } catch {
      return fallback;
    }
  }

  async briefing(actorInput: AiActor | null, options: { refresh?: boolean } = {}) {
    const actor = this.requireUse(actorInput);
    const day = localDay(this.now());
    let briefing = await this.deps.store.readBriefing(actor.username, day);
    const marker='Phạm vi — '+scopeName(actor)+'\n';
    if(!briefing?.content.startsWith(marker))briefing=null;
    if (!briefing || options.refresh) {
      if (!options.refresh) return { briefing: null };
      const connections = await this.activeConnections();
      if (connections.length === 0) throw new AiHttpError(409, 'not_configured', 'Trợ lý chưa có kết nối AI.');
      briefing = { username: actor.username, day, content: marker+await this.composeBriefing(actor, connections), readAt: '', createdAt: this.now().toISOString() };
      await this.deps.store.saveBriefing(briefing);
    }
    return { briefing: {...briefing, content:briefing.content.slice(marker.length)} };
  }

  async markBriefingRead(actorInput: AiActor | null) {
    const actor = this.requireUse(actorInput);
    await this.deps.store.markBriefingRead(actor.username, localDay(this.now()), this.now().toISOString());
    return { read: true };
  }

  /** Bộ hẹn giờ gọi: tạo bản tin hôm nay cho mọi tài khoản có quyền dùng mà chưa có bản tin. Trả số bản đã tạo. */
  async runBriefings(): Promise<number> {
    const settings = await this.deps.store.readSettings();
    const now = this.now();
    if (!settings.briefingEnabled || now.getHours() < settings.briefingHour || !this.deps.listAccounts) return 0;
    const connections = await this.activeConnections();
    if (connections.length === 0) return 0;
    let created = 0;
    for (const account of await this.deps.listAccounts()) {
      if (!this.canUse(account)) continue;
      try {
        const marker='Phạm vi — '+scopeName(account)+'\n';
        if ((await this.deps.store.readBriefing(account.username, localDay(now)))?.content.startsWith(marker)) continue;
        const content = marker+await this.composeBriefing(account, connections);
        await this.deps.store.saveBriefing({ username: account.username, day: localDay(now), content, readAt: '', createdAt: this.now().toISOString() });
        created += 1;
      } catch {
        // Một tài khoản lỗi không được chặn các tài khoản còn lại.
      }
    }
    return created;
  }

  // ---- quản trị ----
  async adminOverview(actorInput: AiActor | null) {
    this.requireManage(actorInput);
    const monthStart = this.monthStartIso();
    return {
      settings: await this.deps.store.readSettings(),
      connections: (await this.deps.store.listConnections()).map(maskConnection),
      learnings: (await this.deps.store.listLearnings()).filter(item=>!personal(item)),
      usage: { monthTokens: await this.deps.store.tokensSince(monthStart), byUser: await this.deps.store.usageByUser(monthStart) },
    };
  }

  async saveSettings(actorInput: AiActor | null, body: unknown) {
    const actor = this.requireManage(actorInput);
    const settings = normalizeAiSettings({ ...(await this.deps.store.readSettings()), ...(body && typeof body === 'object' ? body : {}) });
    await this.deps.store.writeSettings(settings, actor.username);
    await this.deps.events?.record({ area: 'ai', action: 'settings', actor: actor.username, summary: 'Đổi cài đặt trợ lý AI', payload: settings });
    return { settings };
  }

  async saveConnection(actorInput: AiActor | null, body: unknown) {
    const actor = this.requireManage(actorInput);
    const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const name = text(input.name).slice(0, 80);
    const baseUrl = text(input.baseUrl);
    const model = text(input.model).slice(0, 160);
    if (!name) throw new AiHttpError(400, 'invalid_connection', 'Thiếu tên kết nối.');
    if (!/^https?:\/\/[^\s]+$/i.test(baseUrl)) throw new AiHttpError(400, 'invalid_connection', 'Địa chỉ phải bắt đầu bằng http:// hoặc https://.');
    if (!model) throw new AiHttpError(400, 'invalid_connection', 'Thiếu tên mô hình.');
    const all = await this.deps.store.listConnections();
    const existing = all.find((item) => item.id === text(input.id));
    const key = typeof input.apiKey === 'string' ? input.apiKey.trim() : '';
    const connection: AiConnection = {
      id: existing?.id ?? this.newId(),
      name, baseUrl, model,
      // Ô khoá để trống khi sửa = giữ khoá cũ; clearKey = xoá khoá.
      apiKeySealed: input.clearKey === true ? '' : key ? sealSecret(key) : existing?.apiKeySealed ?? '',
      sortOrder: Number.isFinite(Number(input.sortOrder)) ? Math.trunc(Number(input.sortOrder)) : existing?.sortOrder ?? all.length + 1,
      enabled: input.enabled === undefined ? existing?.enabled ?? true : input.enabled === true,
    };
    await this.deps.store.saveConnection(connection, actor.username);
    await this.deps.events?.record({ area: 'ai', action: existing ? 'connection_update' : 'connection_create', actor: actor.username, subject: name, summary: `${existing ? 'Sửa' : 'Thêm'} kết nối AI "${name}"`, payload: { baseUrl, model } });
    return { connection: maskConnection(connection) };
  }

  async deleteConnection(actorInput: AiActor | null, id: string) {
    const actor = this.requireManage(actorInput);
    await this.deps.store.deleteConnection(id);
    await this.deps.events?.record({ area: 'ai', action: 'connection_delete', actor: actor.username, subject: id, summary: 'Xoá một kết nối AI' });
    return { deleted: true };
  }

  private async gatewayConnection(input: Record<string, unknown>): Promise<GatewayConnection> {
    const stored = (await this.deps.store.listConnections()).find((item) => item.id === text(input.id));
    const typedKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : '';
    const opened = stored ? openSecret(stored.apiKeySealed) : null;
    const baseUrl = text(input.baseUrl) || stored?.baseUrl || '';
    if (!/^https?:\/\//i.test(baseUrl)) throw new AiHttpError(400, 'invalid_connection', 'Thiếu địa chỉ kết nối.');
    return { name: text(input.name) || stored?.name || 'Kết nối', baseUrl, model: text(input.model) || stored?.model || '', apiKey: typedKey || (opened?.ok ? opened.value : '') };
  }

  async testConnection(actorInput: AiActor | null, body: unknown) {
    const actor = this.requireManage(actorInput);
    const connection = await this.gatewayConnection((body && typeof body === 'object' ? body : {}) as Record<string, unknown>);
    if (!connection.model) throw new AiHttpError(400, 'invalid_connection', 'Thiếu tên mô hình.');
    if (await this.monthlyBudgetExhausted()) {
      throw new AiHttpError(429, 'monthly_budget', 'Trợ lý đã dùng hết ngân sách của tháng này. Quản trị viên có thể nâng ngân sách trong Quản trị → Trợ lý AI.');
    }
    const startedAt = Date.now();
    try {
      const result = await completeChat({
        connections: [connection],
        messages: [{ role: 'user', content: 'Trả lời đúng một từ: xong' }],
        timeoutMs: 30_000,
        ...(this.deps.fetchImpl ? { fetchImpl: this.deps.fetchImpl } : {}),
      });
      await this.deps.store.addUsage({ username: actor.username, connectionName: connection.name, kind: 'test', ...result.usage });
      return { ok: true, ms: Date.now() - startedAt, reply: text(result.message.content).slice(0, 80) };
    } catch (error) {
      const reason = error instanceof AiGatewayError ? error.attempts[0]?.reason ?? error.message : 'lỗi không rõ';
      throw new AiHttpError(502, 'ai_unreachable', `Kết nối chưa dùng được: ${reason}.`);
    }
  }

  async connectionModels(actorInput: AiActor | null, body: unknown) {
    this.requireManage(actorInput);
    const connection = await this.gatewayConnection((body && typeof body === 'object' ? body : {}) as Record<string, unknown>);
    try {
      return { models: await listModels(connection, this.deps.fetchImpl) };
    } catch (error) {
      throw new AiHttpError(502, 'ai_unreachable', (error as Error).message);
    }
  }

  async reviewLearning(actorInput: AiActor | null, id: string, body: unknown) {
    const actor = this.requireManage(actorInput);
    const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const existing = (await this.deps.store.listLearnings()).find((item) => item.id === id && !personal(item));
    if (!existing) throw new AiHttpError(404, 'learning_not_found', 'Không tìm thấy mục này.');
    const status = input.status === 'approved' || input.status === 'rejected' || input.status === 'pending' ? input.status : existing.status;
    const next: AiLearning = {
      ...existing,
      title: typeof input.title === 'string' ? input.title.trim().slice(0, 120) : existing.title,
      body: typeof input.body === 'string' && input.body.trim() ? input.body.trim().slice(0, 2000) : existing.body,
      status,
      reviewedBy: actor.username,
      updatedAt: this.now().toISOString(),
    };
    await this.deps.store.saveLearning(next);
    await this.deps.events?.record({ area: 'ai', action: `learning_${status}`, actor: actor.username, subject: next.title || next.body.slice(0, 60), summary: `Trợ lý AI: ${status === 'approved' ? 'duyệt' : status === 'rejected' ? 'từ chối' : 'sửa'} một điều đã học` });
    return { learning: next };
  }

  async deleteLearning(actorInput: AiActor | null, id: string) {
    this.requireManage(actorInput);
    if(id.startsWith('private-'))throw new AiHttpError(404,'learning_not_found','Không tìm thấy mục này.');
    await this.deps.store.deleteLearning(id);
    return { deleted: true };
  }
}
