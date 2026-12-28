import { z } from 'zod';
import { explainKPI } from '../../../../packages/domain/src/kpiExplain.js';
import { normalizeRuleTimeline, resolveRuleForDate, vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import { buildTeamTimeline, resolveTeamMember } from '../../../../packages/domain/src/teamTimeline.js';
import { reconcileLicenseCodes } from '../../../../packages/domain/src/licenseReconcile.js';
import type { RuntimePersistence } from '../../persistence/runtimePersistence.js';
import type { PgTransactionPool } from '../../persistence/postgresTransaction.js';
import { createPostgresDeclarationPageStore } from '../declarations/postgresDeclarationPageStore.js';
import { createDeclarationPageService } from '../declarations/declarationPageService.js';
import { createImportLicenseRules } from '../declarations/importLicenseRules.js';
import { fullLabelForRow } from '../kpi-adjustments/slipCatalogBridge.js';
import { KpiRulesRepository } from '../kpi-rules/KpiRulesRepository.js';
import type { KpiRuleCollection } from '../kpi-rules/kpiRuleDefaults.js';
import { KpiAdjustmentsRepository } from '../kpi-adjustments/KpiAdjustmentsRepository.js';
import { TeamsRepository } from '../teams/TeamsRepository.js';
import { resolveAssignee, containsDate } from '../mst-assignments/mstPeriodRules.js';
import { readPayerRoles } from '../mst-roles/declarationPayers.js';
import { readPartnerLinks } from '../mst-roles/partnerLinks.js';
import { AiHttpError } from './aiService.js';
import { isAdmin, scopeName, canSeePerson, same } from './aiPrivacy.js';
import type { AiActor } from './aiTools.js';

const input = z
  .object({
    kind: z.enum(['declaration', 'slip', 'mst', 'rule', 'review', 'list']),
    filters: z.record(z.string(), z.string().max(120)).optional(),
    from: z.string().date().optional(),
    to: z.string().date().optional(),
    id: z.string().trim().min(1).max(160),
    day: z.string().date().optional(),
    agency: z.string().trim().min(1).max(80).optional(),
  })
  .strict();
type Row = Record<string, unknown>;
const str = (s: unknown) => String(s ?? '').trim();
const fmt = (s: unknown) => Number(s || 0).toLocaleString('vi-VN', { maximumFractionDigits: 3 });
const dmy = (d: string) => d.slice(0, 10).split('-').reverse().join('/');
const deny = (): never => {
  throw new AiHttpError(403, 'no_evidence', 'Hồ sơ không còn hiệu lực hoặc ngoài phạm vi được xem.');
};
const ruleAt = (rules: KpiRuleCollection, day: string) =>
  resolveRuleForDate(
    normalizeRuleTimeline(rules.timeline),
    day,
    rules.sets.find((r) => r.id === rules.activeId) ?? rules.sets[0],
  );

export function declarationFacts(
  row: Row,
  rules: KpiRuleCollection,
  countOnly: boolean,
  assigned: string,
  showOperators: boolean,
) {
  const day = str(row.date).slice(0, 10);
  const rule = ruleAt(rules, day);
  const op = row.operator as Row | null;
  const person = str(row.staff_name_snapshot);
  const pending = row.payerState === 'pending';
  const lines = [
    'Tờ ' +
      str(row.so_tk) +
      ' ngày ' +
      dmy(day) +
      ' · ' +
      str(row.customs_type_code) +
      ' · ' +
      fmt(row.item_count) +
      ' mục hàng',
    (showOperators
      ? 'Phụ trách ' + (row.is_export ? 'xuất' : 'nhập') + ' theo giai đoạn — ' + (assigned || 'chưa xác định') + '. '
      : '') +
      'Người được ghi nhận — ' +
      (person || 'chưa gán') +
      '.',
    'Bên thuê trên tờ — ' +
      (pending
        ? 'Chờ xác nhận. Điểm giấy phép tạm tính.'
        : row.payerState === 'direct'
          ? 'Trực tiếp'
          : str(row.agency) || 'chưa có thông tin'),
  ];
  if (!day || !rule) lines.push('Thiếu ngày hoặc quy tắc để giải thích điểm.');
  else if (countOnly) lines.push('0 điểm. Theo tổ đội tại ngày đăng ký, người này chỉ thống kê số tờ.');
  else {
    const result = explainKPI({ ...row, loaiHinh: row.customs_type_code, num_items: row.item_count }, rule as never);
    const rounded = Math.abs(result.parts.reduce((s, p) => s + p.points, 0) - result.total) > 0.0001;
    lines.push(
      fmt(result.total) +
        ' điểm' +
        (rounded ? ' sau làm tròn' : '') +
        ' theo ' +
        str(rule.name) +
        '. ' +
        result.parts.map((p) => p.label + ' ' + fmt(p.points)).join(', ') +
        '.',
    );
    const excluded = Array.isArray(row.licenseExcludedCodes) ? row.licenseExcludedCodes : [];
    if (excluded.length) {
      const global = new Set(reconcileLicenseCodes({ sourceCodes: excluded, agencyText: '' }, rule).excludedCodes);
      const byAgency = new Set(
        reconcileLicenseCodes({ sourceCodes: excluded, agencyText: row.agency }, rule).excludedCodes,
      );
      lines.push(
        'Mã loại trừ — ' +
          excluded
            .map(
              (code) =>
                code +
                (global.has(code)
                  ? ' (quy tắc chung)'
                  : byAgency.has(code)
                    ? ' (theo đại lý)'
                    : ' (đã lưu, cần đối chiếu)'),
            )
            .join(', '),
      );
    }
    if (row.licenseRuleStamp === 'manual') lines.push('Số giấy phép đã sửa tay.');
  }
  if (!showOperators) return lines;
  if (op) {
    lines.push(
      'Máy làm nháp / truyền nháp / truyền chính thức — ' +
        [op.draftPc, op.provisionalPc, op.officialPc].map((v) => str(v) || 'chưa rõ').join(' / '),
    );
    const actual = str(op.actualStaff);
    if (op.isImportXml) lines.push('Nguồn XML. Máy nhập tệp không đủ chứng minh ai làm nháp.');
    if (actual)
      lines.push(
        'ECUS ghi nhận ' +
          actual +
          (person && !same(actual, person) ? ', khác người được tính điểm. Xem lịch sử xử lý lệch.' : '.'),
      );
    if (assigned && person && !same(person, assigned))
      lines.push('Người ghi nhận khác phân công ngày đăng ký. Kiểm tra quyết định làm hộ trước khi điều chỉnh.');
    const review = op.review as Row | undefined;
    if (review?.source)
      lines.push(
        'Xử lý lệch — ' +
          (review.source === 'auto'
            ? 'hệ thống phân loại'
            : review.source === 'edited'
              ? 'đã chỉnh sau phân loại'
              : 'đã có quyết định') +
          '.',
      );
  } else lines.push('Chưa có dấu vết ECUS để kết luận người truyền.');
  return lines;
}

export function createEvidenceReader(pool: PgTransactionPool, p: RuntimePersistence) {
  return async (actor: AiActor, body: unknown) => {
    if (!actor.permissions.aiUse || !scopeName(actor)) return deny();
    const parsed = input.safeParse(body);
    if (!parsed.success) throw new AiHttpError(400, 'bad_evidence', 'Hãy mở lại hồ sơ rồi thử lại.');
    const { kind, id, agency } = parsed.data;
    const showOperators = actor.permissions.importEdit === true || actor.permissions.accountManage === true;
    const today = vietnamYmd(new Date());
    const day = parsed.data.day ?? today;
    const readRules = () => new KpiRulesRepository(p.kpiRulesReader).getRuleCollection();
    const periods = async (mst: string) => (await p.mstPeriodsReader?.readPeriodsForTaxCode(mst)) ?? [];
    if (kind === 'list') {
      const { filters = {}, from, to } = parsed.data;
      if (!from || !to || from > to || filters.deleted === '1') return deny();
      const query: Record<string, string> = { range: 'custom', from, to, pageSize: '25' };
      for (const key of ['staff', 'team', 'flags', 'kind', 'type', 'hq', 'q'])
        if (filters[key]) query[key] = filters[key];
      if (!isAdmin(actor)) {
        const key = actor.role === 'lead' ? 'team' : 'staff';
        const value = str(actor.role === 'lead' ? actor.teamName : actor.memberName);
        if (!value || value === '__none__' || (query[key] && !same(query[key], value))) return deny();
        query[key] = value;
      }
      const reader = createDeclarationPageService({
        store: createPostgresDeclarationPageStore(pool),
        licenseRules: createImportLicenseRules(p.kpiRulesReader),
        readAllRows: async () => [],
      });
      const result = await reader.readPage(query);
      const all = (result.period as Row)?.ignored;
      return {
        source: 'Tờ khai · bộ lọc hiện tại · ' + (all ? 'tìm số trên mọi kỳ' : dmy(from) + ' – ' + dmy(to)),
        lines: [
          fmt(result.total) + ' tờ khớp bộ lọc trong phạm vi ' + scopeName(actor) + '.',
          'Mở chi tiết một tờ rồi chọn Hỏi trợ lý để xem căn cứ tính điểm.',
        ],
      };
    }
    if (kind === 'slip') {
      const slip = (await new KpiAdjustmentsRepository(p.adjustmentsReader).listAdjustments()).find((s) => s.id === id);
      if (!slip || !canSeePerson(actor, slip.staffName, slip.teamName)) return deny();
      return {
        source: 'Phiếu điểm đã lưu kỳ ' + slip.month,
        lines: [
          slip.staffName +
            ' — ' +
            fullLabelForRow(slip.category, str(slip.licenseCode), null, undefined, slip.categoryLabel) +
            ', ' +
            fmt(slip.totalPoints) +
            ' điểm.',
          slip.status === 'approved'
            ? 'Đã duyệt cho kỳ ' + slip.month + '. Không cộng lại nếu báo cáo đã tính phiếu.'
            : (slip.status === 'pending' ? 'Chờ duyệt' : 'Đã từ chối') + ', chưa cộng vào KPI.',
          'Số lượng ' +
            fmt(slip.quantity) +
            ', đơn điểm ' +
            fmt(slip.unitPoints) +
            (slip.extraQuantity ? ', bổ sung ' + fmt(slip.extraQuantity) + ' × ' + fmt(slip.extraUnitPoints) : '') +
            '.',
          'Bên thuê — ' +
            (str(slip.customerName) || str(slip.companyName) || str(slip.customerTaxCode) || 'chưa có thông tin'),
          'Doanh nghiệp được phục vụ — ' +
            (str(slip.beneficiaryName) || str(slip.beneficiaryTaxCode) || 'chưa ghi riêng trên phiếu'),
        ],
      };
    }
    if (kind === 'rule') {
      const rules = await readRules();
      const rule = rules.sets.find((r) => r.id === id);
      if (!rule) return deny();
      const entry = ruleAt(rules, day);
      const exclusions = rule.license.exclude;
      return {
        source: 'Quy tắc KPI đã lưu · ' + dmy(day),
        lines: [
          rule.name + ' — phiên bản đã lưu. Chỉnh sửa chưa lưu không được tính.',
          'Bộ áp dụng theo ngày — ' + (str(entry?.name) || 'chưa xác định'),
          ...Object.values(rule.groups).map(
            (g) =>
              g.title +
              ' — cơ bản ' +
              fmt(g.base) +
              ', ' +
              (g.tiers.length
                ? 'mốc ' + g.tiers.map((t) => fmt(t.minItems) + ' mục → ' + fmt(t.points)).join(', ')
                : fmt(g.perItem) + ' điểm/mục'),
          ),
          'Giấy phép mặc định ' +
            fmt(rule.license.defaultPoints) +
            ' điểm. Loại trừ chung — ' +
            (exclusions.codes.join(', ') || 'không có') +
            '.',
          ...exclusions.agencies.map((a) => a.agency + ' loại trừ ' + a.codes.join(', ')),
          'Loại trừ theo đại lý căn cứ vào tên đại lý trên tờ khai. Vai trò MST không tự thay đổi điểm.',
        ],
      };
    }
    if (kind === 'declaration') {
      const store = createPostgresDeclarationPageStore(pool);
      const key = await store.readIdByKey(id);
      const row = key ? (await store.readRowsByIds([key]))[0] : null;
      if (!row || row.deleted_at || !canSeePerson(actor, row.staff_name_snapshot, row.team_name_snapshot))
        return deny();
      const date = str(row.date).slice(0, 10);
      const [rules, roster, history] = await Promise.all([
        readRules(),
        new TeamsRepository(p.teamsReader).listRoster(),
        periods(str(row.mst)),
      ]);
      const countOnly = resolveTeamMember(buildTeamTimeline(roster), str(row.staff_name_snapshot), date).countOnly;
      const assigned = resolveAssignee(history, [], { declaredAt: date, isExport: row.is_export === true });
      return {
        source: (showOperators ? 'Tờ khai, ECUS, phân công và quy tắc ngày ' : 'Tờ khai và quy tắc ngày ') + dmy(date),
        lines: declarationFacts(row, rules, countOnly === true, assigned.staff, showOperators),
      };
    }
    if (kind === 'review') {
      if (!isAdmin(actor) || !showOperators) return deny();
      const rows = await pool.query(
        `SELECT d.tax_code AS mst, count(*)::int AS n, count(distinct v.actual_staff)::int AS people
       FROM declarations d JOIN declaration_operator_view v ON v.declaration_id=d.id
       WHERE d.deleted_at IS NULL AND d.declared_at BETWEEN $1::date-89 AND $1::date AND v.actual_staff<>'' AND d.tax_code<>''
       GROUP BY d.tax_code HAVING count(distinct v.actual_staff)>1 ORDER BY n DESC,d.tax_code LIMIT 10`,
        [day],
      );
      return {
        source: 'ECUS · 90 ngày đến ' + dmy(day),
        lines: [
          'Nhiều người truyền là dấu hiệu cần xem lại, chưa đủ kết luận gán sai. Tối đa 10 MST nhiều tờ nhất.',
          ...rows.rows.map((r) => r.mst + ' — ' + r.people + ' người truyền ' + r.n + ' tờ.'),
        ],
      };
    }
    if (!/^(?:\d{10}(-?\d{3})?|\d{12})$/.test(id)) return deny();
    const history = await periods(id);
    const period = history
      .filter((r) => containsDate(r, day))
      .sort((a, b) => b.effective_from.localeCompare(a.effective_from))[0];
    if (
      !isAdmin(actor) &&
      (!period ||
        !(
          canSeePerson(actor, period.person_import, period.team) ||
          canSeePerson(actor, period.person_export, period.team)
        ))
    )
      return deny();
    const role = (await readPayerRoles(pool, [id])).find((r) => r.day <= day);
    const candidates = role?.candidates ?? [];
    const lines = [
      'Phụ trách nhập — ' +
        (period?.person_import || 'chưa gán') +
        '. Phụ trách xuất — ' +
        (period?.person_export || 'chưa gán') +
        '.',
      'Bên thuê có hiệu lực — ' +
        ([...candidates.map((c) => c.name), ...(role?.direct ? ['Trực tiếp'] : [])].join(', ') || 'chưa khai báo') +
        '.',
      'Quan hệ thương mại không thay thế đại lý KPI đã lưu trên từng tờ.',
    ];
    if (day === today && isAdmin(actor) && (actor.permissions.mstEdit || actor.permissions.accountManage)) {
      const { clients } = await readPartnerLinks(pool);
      const own = clients.find(c => c.taxCode === id);
      const linked = clients.filter(c => c.agencyTaxCodes.includes(id));
      if (own) {
        lines.push('Hồ sơ ' + own.name + '. Liên kết HQ cũ — ' + (own.legacyNames.join(', ') || 'không có') +
          '. Vai trò hiện tại — ' + (own.currentNames.join(', ') || 'chưa xác nhận') + '.');
        if (own.source === 'conflict') lines.push('Cần đối chiếu quan hệ đại lý trước khi kết luận bên thuê.');
        if (own.source === 'reviewed') lines.push('Đã đối chiếu và giữ vai trò hiện tại.');
      }
      if (linked.length) lines.push(linked.length + ' khách qua đại lý, trong đó ' +
        linked.filter(c => c.source === 'legacy').length + ' khách chỉ có liên kết HQ cũ.');
    }
    if (showOperators) {
      const counts = await pool.query(
        `SELECT v.actual_staff AS staff,count(*)::int AS n FROM declarations d
     JOIN declaration_operator_view v ON v.declaration_id=d.id
     WHERE d.deleted_at IS NULL AND d.tax_code=$1 AND d.declared_at BETWEEN $2::date-89 AND $2::date AND v.actual_staff<>''
     AND ($3::boolean OR ($4::boolean AND d.team_name_snapshot=$5) OR (NOT $4::boolean AND d.staff_name_snapshot=$6))
     GROUP BY v.actual_staff ORDER BY n DESC,staff`,
        [id, day, isAdmin(actor), actor.role === 'lead', actor.teamName ?? '', actor.memberName ?? ''],
      );
      lines.push(
        'Người truyền trong 90 ngày — ' +
          (counts.rows.map((r) => r.staff + ' (' + r.n + ' tờ)').join(', ') || 'chưa có dữ liệu') +
          '.',
      );
      if (counts.rows.length > 1)
        lines.push('Nhiều người cùng truyền. Kiểm tra làm hộ và điều chuyển trước khi thay đổi phân công.');
    }
    if (agency) {
      const selected = candidates.find((c) => c.taxCode === agency);
      if (!selected || !isAdmin(actor)) return deny();
      const pending = await pool.query(
        `SELECT d.declaration_no AS no, d.branch_code AS branch, to_char(d.declared_at,'YYYY-MM-DD') AS day,
       d.license_rule_stamp AS stamp, ARRAY(SELECT code FROM declaration_license_codes WHERE declaration_id=d.id) AS codes
       FROM declarations d WHERE d.tax_code=$1 AND d.deleted_at IS NULL AND NOT d.reviewed AND coalesce(d.agency_text,'')=''
       AND d.declared_at BETWEEN DATE '2026-12-01' AND $2::date AND d.payer_decision->>'state'='pending'
       AND EXISTS (SELECT 1 FROM jsonb_array_elements(d.payer_decision->'candidates') c WHERE c->>'taxCode'=$3)
       ORDER BY d.declared_at DESC,d.id`,
        [id, day, agency],
      );
      const rules = await readRules();
      lines.push(
        'Nếu xác nhận ' +
          selected.name +
          ' — ' +
          pending.rows.length +
          ' tờ chờ đủ điều kiện từ 01/12/2026 đến ngày xem. Tối đa 20 số tờ mới nhất. Không thay đổi tờ đã chốt.',
      );
      for (const r of pending.rows.slice(0, 20)) {
        const excluded = reconcileLicenseCodes(
          { sourceCodes: r.codes, agencyText: selected.name },
          ruleAt(rules, r.day),
        ).excludedCodes;
        lines.push(
          r.no +
            (r.branch ? ' / ' + r.branch : '') +
            ' — ' +
            (r.stamp === 'manual'
              ? 'giữ giấy phép sửa tay'
              : excluded.length
                ? 'dự kiến loại ' + excluded.join(', ')
                : 'không có mã bị loại theo quy tắc'),
        );
      }
    }
    return {
      source: 'MST ' + id + ' · phân công, bên thuê' + (showOperators ? ' và ECUS' : '') + ' đến ' + dmy(day),
      lines,
      agencies: isAdmin(actor) ? candidates : [],
    };
  };
}
