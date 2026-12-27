import { foldText, runAiTool, type AiToolContext } from './aiTools.js';
import { isAdmin, scopeName, visible } from './aiPrivacy.js';

export type LocalFilters = Record<string, string>;
export function filtersFor(input: unknown): LocalFilters {
  const filters: LocalFilters = {};
  if (input && typeof input === 'object') {
    for (const [k, v] of Object.entries(input))
      if (
        [
          'mst',
          'staff',
          'team',
          'q',
          'ruleId',
          'view',
          'status',
          'so_tk',
          'type',
          'flags',
          'kind',
          'hq',
          'deleted',
          'decl',
          'slip',
          'group',
          'mine',
          'state',
        ].includes(k) &&
        typeof v === 'string' &&
        v.trim()
      )
        filters[k] = v.trim().slice(0, 120);
  }
  return filters;
}
export function localOnly(question: string) {
  return /\d{6}|(?:thang|ngay|nam|tuan)\s+\d|cua toi|(?:kpi|diem|phieu) cua |nhan vien (?!nao\b|dan dau\b)|cong ty (?!nao\b)|\bmst\b|mo ho so|so tay/.test(
    foldText(question),
  );
}
const fmt = (v: unknown) => Number(v ?? 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
type Row = Record<string, unknown>;
const list = (v: unknown) => (Array.isArray(v) ? (v as Row[]) : []);
export async function localReply(
  question: string,
  ctx: AiToolContext,
  filters: LocalFilters,
  page?: string,
  read?: ReturnType<typeof import('./aiEvidence.js').createEvidenceReader>,
) {
  const q = foldText(question);
  const scoped = !isAdmin(ctx.actor) || filters.team || filters.staff;
  const typedMst = q.match(/\b\d{10}(?:-?\d{3})?\b/)?.[0];
  const mst = typedMst || filters.mst;
  const personal = /\bcua toi\b/.test(q);
  const named = q
    .match(/(?:kpi cua|diem cua|phieu cua|nhan vien|cong ty) ([^?!.,]+)/)?.[1]
    ?.split(/\s+(?:co|duoc|ky|thang|bao nhieu|la|trong)\b/)[0]
    .trim();
  const target =
    named && !/^(?:toi|nao|dan dau|to|tat ca|nay|cong ty|nhan vien|giam|tang|chua gan)\b/.test(named) ? named : '';
  const lookup = mst || filters.q || (q.includes('cong ty') ? target : '');
  const select = q.includes('giam')
    ? 'giam'
    : q.includes('tang')
      ? 'tang'
      : q.includes('chua gan')
        ? 'chua_gan'
        : 'tat_ca';
  const report = filters.view;
  const explicit = /phieu|cong tru/.test(q)
    ? 'diem_cong_tru'
    : /khach|doanh nghiep|chua gan|cong ty/.test(q) || typedMst
      ? 'kpi_doanh_nghiep'
      : /nhan vien|dan dau|xep hang|cua toi|kpi cua|diem cua/.test(q)
        ? 'kpi_nhan_vien'
        : /chi cuc|hai quan/.test(q)
          ? 'kpi_hai_quan'
          : /tong quan|tong hop/.test(q)
            ? 'tong_quan_kpi'
            : '';
  const name =
    explicit ||
    (report === 'adjustments' || page === 'Điểm cộng trừ'
      ? 'diem_cong_tru'
      : mst || report === 'companies'
        ? 'kpi_doanh_nghiep'
        : report === 'staff'
          ? 'kpi_nhan_vien'
          : report === 'hq'
            ? 'kpi_hai_quan'
            : 'tong_quan_kpi');
  const answer = (text: string, label: string) => ({
    text,
    steps: [{ label }],
    cards: [],
    skillIds: [],
    usage: { promptTokens: 0, completionTokens: 0 },
    connectionName: 'Nội bộ',
  });
  if (/so tay|ghi nho|cach lam/.test(q)) {
    const notes = (await ctx.store.listLearnings()).filter((i) => visible(i, ctx.actor));
    const items = notes.filter((x) => !filters.q || foldText(x.body).includes(foldText(filters.q))).slice(0, 10);
    return answer(
      items.map((i) => '- ' + i.body).join('\n') || 'Chưa có ghi nhớ phù hợp.',
      'Nguồn từ sổ tay của bạn và mục đã duyệt',
    );
  }
  if (personal && !ctx.actor.memberName?.trim())
    return answer('Cần liên kết tài khoản với nhân viên để xem KPI cá nhân.', 'Chưa liên kết nhân viên');
  if (/(?:thang|ngay|nam|tuan)\s+\d/.test(q))
    return answer(
      'Hãy chọn đúng kỳ trên trang báo cáo rồi hỏi lại mà không nhập ngày trong câu hỏi.',
      'Cần xác nhận kỳ',
    );
  if (!typedMst && /\d{6}/.test(q))
    return answer('Hãy tìm theo số tờ và mở chi tiết tờ khai để tra cứu.', 'Cần mở hồ sơ');
  if (
    (typedMst && filters.mst && typedMst !== filters.mst) ||
    (target && filters.q) ||
    (/mo ho so/.test(q) && !mst && !filters.decl && !filters.slip)
  )
    return answer('Hãy mở đúng hồ sơ hoặc bỏ bộ lọc trước khi hỏi.', 'Cần xác nhận hồ sơ');
  if (
    read &&
    (!explicit ||
      (explicit === 'kpi_doanh_nghiep' && mst) ||
      (explicit === 'diem_cong_tru' && filters.slip && !personal && !target))
  ) {
    const record =
      filters.decl && !typedMst
        ? { kind: 'declaration', id: filters.decl }
        : filters.slip && !typedMst
          ? { kind: 'slip', id: filters.slip }
          : /gan sai|nhieu nguoi/.test(q) && !mst
            ? { kind: 'review', id: 'mst' }
            : mst && (page === 'Gán MST và Đại lý' || /phu trach|dai ly|90 ngay|nguoi truyen/.test(q))
              ? { kind: 'mst', id: mst }
              : page === 'Tờ khai' && !mst && !filters.so_tk && !filters.state
                ? { kind: 'list', id: 'filtered', filters, from: ctx.period.from, to: ctx.period.to }
                : null;
    if (record) {
      const evidence = await read(ctx.actor, record);
      return answer(
        evidence.lines.map((line) => '- ' + line).join('\n') + '\nNguồn nội bộ — ' + evidence.source,
        evidence.source,
      );
    }
  }
  if (!explicit && !/kpi|to khai|bao nhieu to|bao cao|tong diem|so to|so lieu/.test(q) && !mst) {
    return answer(
      'Hãy hỏi về KPI, nhân viên, doanh nghiệp hoặc phiếu điểm. Để xem căn cứ, mở hồ sơ và chọn Hỏi trợ lý.',
      'Hướng dẫn tra cứu nội bộ',
    );
  }
  if (personal && (filters.q || filters.staff || filters.team || mst || name === 'kpi_hai_quan' || select !== 'tat_ca'))
    return answer('Hãy bỏ bộ lọc hiện tại trước khi xem KPI cá nhân.', 'Cần xác nhận phạm vi');
  if (
    filters.so_tk ||
    filters.type ||
    filters.kind ||
    filters.flags ||
    filters.hq ||
    filters.deleted ||
    filters.state ||
    filters.decl ||
    filters.slip ||
    (scoped && (name === 'kpi_hai_quan' || (name === 'kpi_doanh_nghiep' && select !== 'tat_ca'))) ||
    (name !== 'diem_cong_tru' &&
      (filters.status ||
        filters.group ||
        filters.mine ||
        (filters.q && name !== 'kpi_nhan_vien' && name !== 'kpi_doanh_nghiep'))) ||
    (mst && name !== 'kpi_doanh_nghiep')
  ) {
    return answer(
      'Chưa đủ dữ liệu cho bộ lọc này. Hãy mở hồ sơ cụ thể hoặc bỏ bộ lọc rồi hỏi lại.',
      'Không dùng tổng toàn công ty thay cho kết quả lọc',
    );
  }
  const people = target && name === 'diem_cong_tru' ? target.split(/\s+va\s+/) : [];
  if (people.length > 1) {
    const details = [];
    for (const person of people.slice(0, 5)) {
      const { result } = await runAiTool(name, { ten: person }, ctx);
      details.push(
        person +
          ' — ' +
          fmt((result as Row).so_phieu) +
          ' phiếu, ' +
          fmt((result as Row).tong_diem_da_tinh) +
          ' điểm đã tính.',
      );
    }
    return answer(
      details.join('\n') +
        '\n[Nguồn báo cáo KPI](/?tab=reports&view=adjustments&from=' +
        ctx.period.from +
        '&to=' +
        ctx.period.to +
        ')',
      'Phiếu theo người',
    );
  }
  const out = await runAiTool(
    name,
    { loc: select, tim: lookup, ten: name === 'kpi_nhan_vien' ? target || filters.q : people[0] },
    ctx,
  );
  const data = out.result as Row;
  const lines: string[] = [];
  if (name === 'kpi_nhan_vien') {
    for (const p of list(data.nhan_vien)
      .filter((p) => p.hang != null || !/dan dau|xep hang/.test(q))
      .slice(0, 10))
      lines.push(
        String(p.ten) +
          ' — ' +
          fmt(p.to_khai) +
          ' tờ, ' +
          fmt(p.tong_diem) +
          ' điểm' +
          (p.hang == null ? ' (chỉ đếm tờ)' : ''),
      );
  } else if (name === 'kpi_doanh_nghiep') {
    for (const c of list(data.doanh_nghiep).slice(0, 10))
      lines.push(
        String(c.ten || c.mst) +
          ' — ' +
          fmt(c.to_khai) +
          ' tờ' +
          (c.to_chua_gan
            ? ', ' + fmt(c.to_chua_gan) + ' chưa gán' + (c.da_co_dong_gan_mst ? ' (MST đã có phân công)' : '')
            : '') +
          (select === 'giam' || select === 'tang' ? ', thay đổi ' + fmt(c.chenh_lech) + ' tờ' : ''),
      );
  } else if (name === 'diem_cong_tru') {
    lines.push(
      fmt(data.so_phieu) +
        ' phiếu, ' +
        fmt(data.cho_duyet) +
        ' chờ duyệt, ' +
        fmt(data.da_duyet) +
        ' đã duyệt, ' +
        fmt(data.tu_choi) +
        ' từ chối. Tổng đã tính ' +
        fmt(data.tong_diem_da_tinh) +
        ' điểm.',
    );
  } else if (name === 'kpi_hai_quan') {
    for (const c of list(data.chi_cuc).slice(0, 10)) lines.push(String(c.ten) + ' — ' + fmt(c.to_khai) + ' tờ');
  } else {
    lines.push(
      fmt(data.to_khai) +
        ' tờ khai, ' +
        fmt(data.diem_kpi) +
        ' điểm KPI. Nhập ' +
        fmt(data.nhap) +
        ', xuất ' +
        fmt(data.xuat) +
        '.',
    );
  }
  const params = new URLSearchParams(String(data.duong_dan).slice(2));
  if (typedMst || target) params.set('q', typedMst || target);
  if (personal && ctx.actor.memberName) params.set('staff', ctx.actor.memberName);
  for (const [k, v] of Object.entries(filters)) if (k !== 'view') params.set(k, v);
  const source = '[Nguồn báo cáo KPI](/?' + params.toString() + ')';
  return answer(
    '**' +
      (personal ? 'Cá nhân — ' + ctx.actor.memberName : scopeName(ctx.actor)) +
      '**\n' +
      (lines.length ? lines.map((line) => '- ' + line).join('\n') : 'Không có dữ liệu phù hợp.') +
      '\n' +
      source,
    out.label,
  );
}
