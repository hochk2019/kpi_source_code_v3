import { KpiAdjustmentsHttpError } from './kpiAdjustmentsHttpError.js';
import type { KpiAdjustmentActor, KpiAdjustmentsStore } from './kpiAdjustmentsStore.js';

export type ServiceCustomer = {
  id: string;
  name: string;
  taxCode: string;
  kind: 'company' | 'agency' | 'service' | 'unlisted';
  service: boolean;
};

export type CustomerSnapshot = {
  customerId?: string;
  customerName?: string;
  customerTaxCode?: string;
  customerKind?: string;
  serviceDate?: string;
  beneficiaryTaxCode?: string;
  beneficiaryName?: string;
};

function allowed(actor: KpiAdjustmentActor): boolean {
  return !!(actor.permissions.mstEdit || actor.permissions.accountManage);
}

const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ');

function normalizeCustomerTaxCode(raw: string): string {
  if (!/^[\d\s.-]+$/.test(raw)) return '';
  const digits = raw.replace(/\D/g, '');
  return /^(?:\d{10}|\d{12}|\d{13})$/.test(digits) && digits !== '9999999999998' ? digits : '';
}

export async function loadCustomers(store: KpiAdjustmentsStore): Promise<ServiceCustomer[]> {
  if (!store.readCustomers) {
    throw new KpiAdjustmentsHttpError(501, 'not_supported', 'Danh mục khách dịch vụ cần máy chủ PostgreSQL.');
  }
  return store.readCustomers();
}

export async function customerDirectory(store: KpiAdjustmentsStore, actor: KpiAdjustmentActor) {
  return { items: await loadCustomers(store), canManage: allowed(actor) };
}

export async function addServiceCustomer(
  store: KpiAdjustmentsStore, actor: KpiAdjustmentActor, input: { taxCode: string; name: string },
) {
  if (!allowed(actor)) {
    throw new KpiAdjustmentsHttpError(403, 'forbidden', 'Bạn cần quyền gán MST để thêm khách dịch vụ.');
  }
  const taxCode = normalizeCustomerTaxCode(input.taxCode);
  const name = cleanName(input.name);
  if (!taxCode || !name || name.length > 250) {
    throw new KpiAdjustmentsHttpError(400, 'invalid_customer', 'Nhập tên doanh nghiệp tối đa 250 ký tự và MST gồm 10, 12 hoặc 13 chữ số.');
  }
  if (!store.insertServiceCustomer) {
    throw new KpiAdjustmentsHttpError(501, 'not_supported', 'Thêm khách dịch vụ cần máy chủ PostgreSQL.');
  }
  const items = await loadCustomers(store);
  const existing = items.find(item => item.id === 'mst:' + taxCode)
    ?? items.find(item => item.taxCode === taxCode);
  if (existing && existing.name && cleanName(existing.name).toUpperCase() !== name.toUpperCase()) {
    throw new KpiAdjustmentsHttpError(409, 'customer_name_conflict', 'MST này đã có tên ' + existing.name + '. Hãy chọn đúng hồ sơ đã có.');
  }
  const displayName = existing?.name || name;
  if (existing?.service || !await store.insertServiceCustomer(taxCode, displayName, actor.username)) {
    throw new KpiAdjustmentsHttpError(409, 'duplicate_customer', 'MST này đã là khách dịch vụ. Hãy tải lại danh sách.');
  }
  const item: ServiceCustomer = {
    id: 'mst:' + taxCode, taxCode, name: displayName, kind: existing?.kind === 'company' ? 'company' : 'service', service: true,
  };
  return { item };
}

// Gửi cả hai chuỗi rỗng để bỏ liên kết. Khi sửa phiếu không đổi khách, dùng đúng tên lúc lập.
export function resolveCustomerSnapshot(
  intent: Pick<CustomerSnapshot, 'customerId' | 'serviceDate' | 'beneficiaryTaxCode'>,
  context: { month: string; today: string; grade: boolean; customers?: ServiceCustomer[]; current?: CustomerSnapshot },
): CustomerSnapshot {
  const key = intent.customerId?.trim() ?? '';
  const serviceDate = intent.serviceDate?.trim() ?? '';
  const beneficiaryInput = intent.beneficiaryTaxCode?.trim() ?? '';
  if (!key && !serviceDate && !beneficiaryInput) return {};
  if (context.grade) {
    throw new KpiAdjustmentsHttpError(400, 'customer_forbidden', 'Không gắn khách dịch vụ vào phiếu chấm điểm thái độ.');
  }
  if (!key || !serviceDate) {
    throw new KpiAdjustmentsHttpError(400, 'customer_incomplete', 'Chọn cả bên thuê dịch vụ và ngày thực hiện.');
  }
  const day = new Date(serviceDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(serviceDate) || !Number.isFinite(day.getTime()) ||
    day.toISOString().slice(0, 10) !== serviceDate || serviceDate.slice(0, 7) !== context.month ||
    serviceDate < '2026-12-01' || serviceDate > context.today) {
    throw new KpiAdjustmentsHttpError(400, 'invalid_service_date',
      'Ngày thực hiện phải thuộc tháng tính điểm, từ 01/12/2026 đến hôm nay.');
  }

  const current = context.current;
  const items = context.customers ?? [];
  const beneficiaryTaxCode = normalizeCustomerTaxCode(beneficiaryInput);
  let beneficiaryName: string | undefined;
  if (beneficiaryInput) {
    if (beneficiaryTaxCode && current?.beneficiaryTaxCode === beneficiaryTaxCode) {
      beneficiaryName = current.beneficiaryName;
    } else if (beneficiaryTaxCode) {
      const company = items.find(item => item.id === 'mst:' + beneficiaryTaxCode)
        ?? items.find(item => item.kind === 'agency' && item.taxCode === beneficiaryTaxCode);
      beneficiaryName = company?.name;
    }
    if (!beneficiaryName) {
      throw new KpiAdjustmentsHttpError(400, 'unknown_beneficiary', 'Không tìm thấy doanh nghiệp được phục vụ trong danh mục.');
    }
  }
  const beneficiary = { beneficiaryTaxCode: beneficiaryTaxCode || undefined, beneficiaryName };
  if (current?.customerId === key) return { ...snapshotFields(current), ...beneficiary, serviceDate };
  // Excel cho phép gõ MST thay mã nội bộ khi xác định được duy nhất một bên thuê.
  const taxCode = normalizeCustomerTaxCode(key);
  const matches = items.filter(item => item.kind !== 'unlisted' &&
    (taxCode ? item.taxCode === taxCode : item.id === key));
  if (matches.length > 1) {
    throw new KpiAdjustmentsHttpError(400, 'ambiguous_customer', 'MST có nhiều vai trò. Chọn đúng mã bên thuê dịch vụ.');
  }
  const item = matches[0];
  if (!item) {
    throw new KpiAdjustmentsHttpError(400, 'unknown_customer', 'Không tìm thấy bên thuê. Kiểm tra MST hoặc bổ sung đại lý vào danh mục.');
  }
  return { customerId: item.id, customerName: item.name, customerTaxCode: item.taxCode, customerKind: item.kind, ...beneficiary, serviceDate };
}

export function snapshotFields(row: CustomerSnapshot): CustomerSnapshot {
  return {
    customerId: row.customerId, customerName: row.customerName, customerTaxCode: row.customerTaxCode,
    customerKind: row.customerKind, serviceDate: row.serviceDate,
    beneficiaryTaxCode: row.beneficiaryTaxCode, beneficiaryName: row.beneficiaryName,
  };
}

export function customerHistory(snapshot: CustomerSnapshot, detail: string): string {
  if (!snapshot.customerId) return detail;
  return [detail, 'Bên thuê ' + snapshot.customerName + (snapshot.customerTaxCode ? ' (' + snapshot.customerTaxCode + ')' : ''),
    snapshot.beneficiaryTaxCode ? 'Doanh nghiệp được phục vụ ' + snapshot.beneficiaryName + ' (' + snapshot.beneficiaryTaxCode + ')' : '',
    'Ngày thực hiện ' + snapshot.serviceDate?.split('-').reverse().join('/')].filter(Boolean).join('. ');
}

// Duyệt lại file không tạo thêm phiếu cho cùng dịch vụ ngày đó. Mã công việc khác ghi trong ghi chú.
export function sameServiceSlip(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  return !!a.customerId && a.customerId === b.customerId && a.serviceDate === b.serviceDate &&
    (!a.beneficiaryTaxCode || !b.beneficiaryTaxCode || a.beneficiaryTaxCode === b.beneficiaryTaxCode) &&
    a.category === b.category && a.staffName === b.staffName && a.quantity === b.quantity &&
    (a.licenseCode || '') === (b.licenseCode || '') && (a.extraQuantity || 0) === (b.extraQuantity || 0) &&
    String(a.note ?? '').trim() === String(b.note ?? '').trim() &&
    !(Array.isArray(a.references) && a.references.length) && !(Array.isArray(b.references) && b.references.length);
}
