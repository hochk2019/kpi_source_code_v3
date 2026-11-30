// Quy tắc ghi danh mục đại lý, dùng chung cho browser và server.

import {
  agencyLabelProblem,
  computeAgencyLabel,
  normalizeAgencyLabel,
} from './agencyLabel.js';

export function planAgencyWrite(plan) {
  if (plan.action === 'delete') {
    if (!plan.current) return notFound();
    if (plan.current.usageCount > 0) {
      return {
        ok: false,
        statusCode: 409,
        code: 'hq_agency_in_use',
        message: `Đại lý đang gán cho ${plan.current.usageCount} MST. Gỡ đại lý khỏi các MST đó rồi mới xóa được.`,
        details: { usageCount: plan.current.usageCount },
      };
    }
    return { ok: true, action: 'delete' };
  }

  if (plan.action === 'update' && !plan.current) {
    return notFound();
  }

  const input = plan.input ?? {};
  const taxCode = normalizeTaxCode(input.taxCode);
  const fullName = normalizeText(input.fullName);
  const shortName = normalizeText(input.shortName);
  const current = plan.current ?? null;
  const existing = plan.existing ?? [];

  if (!isValidAgencyTaxCode(taxCode) && (plan.action === 'create' || taxCode || current?.taxCode)) {
    return invalidTaxCode();
  }

  if (!fullName && (plan.action === 'create' || current?.fullName)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'invalid_request',
      message: 'Nhập tên đại lý.',
    };
  }

  if (
    plan.action === 'update' &&
    current &&
    current.usageCount > 0 &&
    shortName !== current.shortName.trim()
  ) {
    return {
      ok: false,
      statusCode: 409,
      code: 'hq_agency_label_locked',
      message: `Đại lý đang gán cho ${current.usageCount} MST nên không đổi được tên trên tờ khai.`,
    };
  }

  const label =
    plan.action === 'update' && current && current.usageCount > 0
      ? current.label
      : computeAgencyLabel({ shortName, fullName });
  const labelProblem = agencyLabelProblem(label);
  if (labelProblem === 'empty') {
    return {
      ok: false,
      statusCode: 400,
      code: 'invalid_request',
      message: 'Nhập tên đại lý.',
    };
  }
  if (labelProblem === 'separator') {
    return {
      ok: false,
      statusCode: 400,
      code: 'invalid_request',
      message: 'Tên trên tờ khai không được chứa dấu phẩy, chấm phẩy hoặc gạch đứng.',
    };
  }

  const labelNormalized = normalizeAgencyLabel(label);
  const duplicateLabel = existing.find(
    (entry) => entry.id !== current?.id && entry.labelNormalized === labelNormalized,
  );
  if (duplicateLabel) {
    return {
      ok: false,
      statusCode: 409,
      code: 'hq_agency_duplicate_label',
      message: `Đã có đại lý dùng tên "${label}" trên tờ khai.`,
    };
  }

  if (taxCode) {
    const duplicateTaxCode = existing.find((entry) => entry.id !== current?.id && entry.taxCode === taxCode);
    if (duplicateTaxCode) {
      return {
        ok: false,
        statusCode: 409,
        code: 'hq_agency_duplicate_tax_code',
        message: `MST ${taxCode} đã thuộc đại lý ${duplicateTaxCode.label}.`,
      };
    }
  }

  return {
    ok: true,
    action: plan.action,
    value: { taxCode, fullName, shortName, label, labelNormalized },
  };
}

function normalizeTaxCode(value) {
  return `${value ?? ''}`.replace(/[\s-]+/g, '').trim();
}

function normalizeText(value) {
  return `${value ?? ''}`.trim();
}

function isValidAgencyTaxCode(taxCode) {
  return /^\d{10}(\d{3})?$/.test(taxCode);
}

function invalidTaxCode() {
  return {
    ok: false,
    statusCode: 400,
    code: 'invalid_request',
    message: 'MST đại lý phải có 10 hoặc 13 chữ số.',
  };
}

function notFound() {
  return {
    ok: false,
    statusCode: 404,
    code: 'not_found',
    message: 'Không tìm thấy đại lý.',
  };
}
