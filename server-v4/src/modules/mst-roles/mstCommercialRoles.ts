import { z } from 'zod';
import { vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import { isRegistrableTaxCode } from '../mst-assignments/mstPeriodRules.js';

export class MstRoleError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

const roleInput = z.object({
  role: z.enum(['direct', 'via_agency', 'agency']),
  agencyTaxCode: z.string().refine(isRegistrableTaxCode).nullable(),
  additionalAgencyTaxCodes: z.array(z.string().refine(isRegistrableTaxCode)).optional(),
  allowDirect: z.boolean().optional(),
  opensDeclarations: z.boolean(),
  handlesServices: z.boolean(),
  effectiveFrom: z.string(),
  expectedRevision: z.string().regex(/^[1-9]\d{0,18}$/).nullable(),
}).strict();

const partnerInput = z.object({
  taxCode: z.string().transform(raw => raw.replace(/[\s.-]/g, '')).refine(isRegistrableTaxCode),
  name: z.string().trim().min(1).max(250).transform(raw => raw.replace(/\s+/g, ' ')),
  shortName: z.string().trim().max(80).transform(s => s.replace(/\s+/g, ' ')).optional(),
  role: z.enum(['agency', 'direct']),
  opensDeclarations: z.boolean(),
  handlesServices: z.boolean(),
}).strict();

type Change = Omit<z.infer<typeof roleInput>, 'expectedRevision' | 'additionalAgencyTaxCodes'> & {
  agencyName: string | null;
  additionalAgencies?: Array<{ taxCode: string; name: string }>;
};
export type MstRoleVersion = Change & {
  revision: string;
  taxCode: string;
  changedBy: string;
  changedAt: string;
};
export type MstRoleProfile = {
  taxCode: string;
  name: string;
  originalName?: string;
  fullName?: string;
  shortName?: string;
  nameRevision?: string | null;
  nameHistory?: Array<{ fullName: string; shortName: string; changedBy: string; changedAt: string }>;
  customerName: string | null;
  agencyId: string | null;
  agencyName: string | null;
  opensDeclarations: boolean;
  handlesServices: boolean;
  serviceRegistered: boolean;
};
export type MstRoleStore = {
  insertPartner(taxCode: string, name: string, username: string, shortName?: string): Promise<boolean>;
  profile(taxCode: string): Promise<MstRoleProfile | null>;
  history(taxCode: string): Promise<MstRoleVersion[]>;
  agencies(on: string): Promise<Array<{ taxCode: string; name: string }>>;
  clientsOn(taxCode: string, day: string): Promise<Array<{ taxCode: string; name: string; effectiveFrom: string }>>;
  hqAgencies(taxCode: string): Promise<string[]>;
  agencyInUse(taxCode: string, from: string, until: string | null): Promise<boolean>;
  append(taxCode: string, input: Change, username: string): Promise<void>;
  transaction<T>(run: (store: MstRoleStore) => Promise<T>): Promise<T>;
};
type Actor = { username: string; permissions?: { mstEdit?: boolean; accountManage?: boolean } };

const canManage = (actor: Actor) => Boolean(actor.permissions?.mstEdit || actor.permissions?.accountManage);
const invalidAgency = () => new MstRoleError(400, 'invalid_agency', 'Chọn đại lý khác MST này và còn hiệu lực trong thời gian áp dụng.');
const validDate = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso)
  && !iso.startsWith('0000') && Number.isFinite(Date.parse(iso)) && new Date(iso).toISOString().slice(0, 10) === iso;

// Lịch sử đọc từ mới lưu đến cũ. Nếu sửa cùng ngày, bản mới lưu thắng.
function effective(history: MstRoleVersion[], day: string): MstRoleVersion | null {
  return history.reduce<MstRoleVersion | null>((best, row) =>
    row.effectiveFrom <= day && (!best || row.effectiveFrom > best.effectiveFrom) ? row : best, null);
}

async function profileOf(store: MstRoleStore, taxCode: string) {
  if (!isRegistrableTaxCode(taxCode)) throw new MstRoleError(400, 'invalid_mst', 'Mã số thuế chưa hợp lệ.');
  const profile = await store.profile(taxCode);
  if (!profile) throw new MstRoleError(404, 'mst_not_found', 'Chưa có hồ sơ cho mã số thuế này.');
  return profile;
}

export class MstCommercialRoles {
  constructor(private readonly store: MstRoleStore, private readonly now = () => new Date()) {}

  async createPartner(actor: Actor, payload: unknown) {
    if (!canManage(actor)) throw new MstRoleError(403, 'forbidden', 'Bạn cần quyền Sửa MST để thêm đối tác.');
    const parsed = partnerInput.safeParse(payload);
    if (!parsed.success) throw new MstRoleError(400, 'invalid_partner', 'Kiểm tra vai trò, tên đối tác (tối đa 250 ký tự) và MST (10, 12 hoặc 13 chữ số).');
    const { taxCode, name, role, opensDeclarations, handlesServices } = parsed.data;
    if (role === 'direct' && opensDeclarations) {
      throw new MstRoleError(400, 'invalid_partner_scope', 'Khách trực tiếp mở tờ khai cần được thêm trong Gán MST.');
    }
    if (!opensDeclarations && !handlesServices) {
      throw new MstRoleError(400, 'missing_work_scope', 'Chọn ít nhất một phạm vi công việc.');
    }
    await this.store.transaction(async store => {
      if (await store.profile(taxCode) || (await store.history(taxCode)).length ||
          !await store.insertPartner(taxCode, name, actor.username, parsed.data.shortName)) {
        throw new MstRoleError(409, 'duplicate_partner', 'MST này đã có hồ sơ. Hãy mở hồ sơ để sửa vai trò.');
      }
      await store.append(taxCode, {
        role, agencyTaxCode: null, agencyName: null, opensDeclarations, handlesServices, effectiveFrom: vietnamYmd(this.now()),
      }, actor.username);
    });
    return this.read(taxCode, actor);
  }

  async read(taxCode: string, actor: Actor) {
    const today = vietnamYmd(this.now());
    const [profile, history, agencies, hqAgencies] = await Promise.all([
      profileOf(this.store, taxCode), this.store.history(taxCode), this.store.agencies(today), this.store.hqAgencies(taxCode),
    ]);
    const active = effective(history, today);
    const display = new Map(agencies.map(a => [a.taxCode, a.name]));
    const current = active?.agencyTaxCode ? { ...active,
      agencyName: display.get(active.agencyTaxCode) || active.agencyName,
      additionalAgencies: active.additionalAgencies?.map(a => ({ ...a, name: display.get(a.taxCode) || a.name })),
    } : active;
    return {
      taxCode, name: profile.name, today, canManage: canManage(actor), current, history, agencies, hqAgencies,
      fullName: profile.fullName || profile.name, shortName: profile.shortName || '',
      nameRevision: profile.nameRevision ?? null, nameHistory: profile.nameHistory ?? [], hqLabel: profile.agencyName,
      isAgency: current ? current.role === 'agency' : Boolean(profile.agencyId),
      defaults: { opensDeclarations: profile.opensDeclarations, handlesServices: profile.handlesServices },
    };
  }

  async save(taxCode: string, actor: Actor, payload: unknown) {
    if (!canManage(actor)) throw new MstRoleError(403, 'forbidden', 'Bạn cần quyền Sửa MST để lưu vai trò.');
    const parsed = roleInput.safeParse(payload);
    if (!parsed.success) throw new MstRoleError(400, 'invalid_role', 'Thông tin vai trò MST chưa hợp lệ.');
    const { expectedRevision, additionalAgencyTaxCodes = [], ...change } = parsed.data;
    const { role, agencyTaxCode, effectiveFrom, opensDeclarations, handlesServices } = change;
    if (!validDate(effectiveFrom) || effectiveFrom < vietnamYmd(this.now())) {
      throw new MstRoleError(400, 'invalid_role_date', 'Chọn ngày hiệu lực từ hôm nay trở đi.');
    }
    if (!opensDeclarations && !handlesServices) {
      throw new MstRoleError(400, 'missing_work_scope', 'Chọn ít nhất một phạm vi công việc.');
    }
    if (role === 'via_agency' ? !agencyTaxCode || agencyTaxCode === taxCode : agencyTaxCode !== null) {
      throw invalidAgency();
    }

    const codes = agencyTaxCode ? [agencyTaxCode, ...additionalAgencyTaxCodes] : [];
    if ((!agencyTaxCode && (additionalAgencyTaxCodes.length || change.allowDirect)) ||
        codes.includes(taxCode) || new Set(codes).size !== codes.length) throw invalidAgency();
    await this.store.transaction(async store => {
      await profileOf(store, taxCode);
      const history = await store.history(taxCode);
      const latest = history[0];
      if (latest && latest.effectiveFrom === effectiveFrom && latest.role === role &&
          Boolean(latest.allowDirect) === Boolean(change.allowDirect) &&
          (latest.additionalAgencies ?? []).map(a => a.taxCode).join(',') === additionalAgencyTaxCodes.join(',') &&
          latest.agencyTaxCode === agencyTaxCode && latest.opensDeclarations === opensDeclarations &&
          latest.handlesServices === handlesServices) return;
      if ((latest?.revision ?? null) !== expectedRevision) {
        throw new MstRoleError(409, 'stale_role', 'Vai trò vừa được cập nhật. Tải lại hồ sơ rồi lưu lại.');
      }
      const until = history.map(row => row.effectiveFrom).filter(date => date > effectiveFrom).sort()[0] ?? null;
      const parties = [];
      for (const code of codes) {
        const agency = await store.profile(code);
        const roles = await store.history(code);
        const active = effective(roles, effectiveFrom);
        const futureDates = new Set(roles.map(row => row.effectiveFrom)
          .filter(date => date > effectiveFrom && (!until || date < until)));
        if (!agency || (active ? active.role !== 'agency' : !agency.agencyId) ||
            [...futureDates].some(date => effective(roles, date)?.role !== 'agency')) throw invalidAgency();
        parties.push({ taxCode: code, name: agency.originalName || agency.agencyName || agency.name });
      }
      if (role !== 'agency' && await store.agencyInUse(taxCode, effectiveFrom, until)) {
        throw new MstRoleError(409, 'agency_in_use', 'Đại lý còn khách liên kết trong giai đoạn này. Hãy sửa quan hệ của khách trước.');
      }
      await store.append(taxCode, { ...change, agencyName: parties[0]?.name ?? null,
        additionalAgencies: parties.slice(1) }, actor.username);
    });
    return this.read(taxCode, actor);
  }

  async suggestion(taxCode: string, date: string) {
    if (!validDate(date)) throw new MstRoleError(400, 'invalid_service_date', 'Chọn ngày làm dịch vụ hợp lệ.');
    const [profile, history] = await Promise.all([profileOf(this.store, taxCode), this.store.history(taxCode)]);
    const beneficiary = { taxCode, name: profile.name };
    const role = effective(history, date);
    if (!role) return { beneficiary, payer: null };
    const directKind = role.opensDeclarations ? 'company' : 'service';
    const payer = this.payerOption(role.agencyTaxCode ? await this.store.profile(role.agencyTaxCode) : profile,
      role.role === 'direct' ? directKind : 'agency');
    const alternatives = await Promise.all((role.additionalAgencies ?? []).map(a => this.store.profile(a.taxCode)));
    const options = alternatives.map(item => this.payerOption(item, 'agency'));
    if (role.allowDirect) options.push(this.payerOption(profile, directKind));
    return { beneficiary, payer, ...(options.length ? { alternativePayers: options.filter(Boolean) } : {}) };
  }

  private payerOption(payer: MstRoleProfile | null, kind: 'company' | 'service' | 'agency') {
    if (!payer) return null;
    const catalog = kind === 'agency' && payer.agencyId;
    return {
      id: catalog ? 'agency:' + payer.agencyId : 'mst:' + payer.taxCode,
      name: payer.nameRevision ? payer.name : (catalog ? payer.agencyName : payer.customerName) || payer.name,
      taxCode: payer.taxCode, kind, service: payer.serviceRegistered || kind === 'service',
    };
  }

  async agenciesOn(date: string) {
    if (!validDate(date)) throw new MstRoleError(400, 'invalid_role_date', 'Chọn ngày hiệu lực hợp lệ.');
    return { agencies: await this.store.agencies(date) };
  }

  async clientsOn(taxCode: string, date: string) {
    if (!validDate(date)) throw new MstRoleError(400, 'invalid_role_date', 'Chọn ngày xem quan hệ đại lý hợp lệ.');
    await profileOf(this.store, taxCode);
    return { items: await this.store.clientsOn(taxCode, date) };
  }
}
