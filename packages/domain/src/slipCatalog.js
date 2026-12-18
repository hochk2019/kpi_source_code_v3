// Danh mục loại phiếu điểm (spec slip-type-catalog). Nguồn duy nhất cho tên, nhóm, mức, đặc tính.

import { ADJUSTMENT_FAULT_BY_CATEGORY } from './kpiAdjustments.js';
import { SLIP_GROUPS, resolveSlipUnits } from './slipPoints.js';

const SYSTEM_GROUP_KEYS = Object.freeze(['cancel', 'correction', 'support', 'tax', 'attitude']);

const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);

export class SlipCatalogValidationError extends Error {
  constructor(code, message, field = '') {
    super(message);
    this.name = 'SlipCatalogValidationError';
    this.code = code;
    this.field = field;
  }
}

const fail = (code, message, field = '') => {
  throw new SlipCatalogValidationError(code, message, field);
};

export function formatSlipPoints(n, options = {}) {
  const { plusPositive = false } = options;
  if (typeof n !== 'number' || !Number.isFinite(n)) return '';
  const rounded = Math.round(n * 100) / 100;
  const absText = Math.abs(rounded).toLocaleString('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  if (rounded < 0) return `−${absText}`;
  if (plusPositive && rounded > 0) return `+${absText}`;
  return absText;
}

function normalizeSpaces(value) {
  return `${value ?? ''}`.replace(/\s+/g, ' ').trim();
}

function normalizeCompareName(value) {
  return normalizeSpaces(value).toLowerCase();
}

function isValidUnit(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  if (value < -1000 || value > 1000) return false;
  const rounded = Math.round(value * 100) / 100;
  return Math.abs(value - rounded) < 1e-9;
}

function groupMap(catalog) {
  const map = new Map();
  for (const group of catalog.groups ?? []) {
    map.set(group.key, group);
  }
  return map;
}

function typeMap(catalog) {
  const map = new Map();
  for (const type of catalog.types ?? []) {
    map.set(type.key, type);
  }
  return map;
}

export function slipTypeOf(catalog, key) {
  if (!catalog) return null;
  return (catalog.types ?? []).find((t) => t.key === key) ?? null;
}

export function slipTypeByCategory(catalog, category, licenseCode) {
  if (!catalog) return null;
  const cat = normalizeSpaces(category);
  const license = normalizeSpaces(licenseCode).toUpperCase();
  if (cat === 'license_support') {
    if (license === 'ZB02') return slipTypeOf(catalog, 'license_zb02');
    if (license === 'ZB03') return slipTypeOf(catalog, 'license_zb03');
    return slipTypeOf(catalog, 'license_zb99');
  }
  return (catalog.types ?? []).find((t) => t.category === cat && !t.licenseCode) ?? slipTypeOf(catalog, cat);
}

export function slipGroupOf(catalog, groupKey) {
  return (catalog.groups ?? []).find((g) => g.key === groupKey) ?? null;
}

export function slipFullLabel(catalog, type) {
  if (!type) return '';
  if (type.kind === 'grade') return type.name;
  const group = slipGroupOf(catalog, type.group);
  const groupName = group?.name ?? type.group;
  return `${groupName} (${lowerFirst(type.name)})`;
}

export function slipFaultOf(catalog, category) {
  const type = slipTypeByCategory(catalog, category);
  if (type?.fault) return type.fault;
  return ADJUSTMENT_FAULT_BY_CATEGORY[category] ?? null;
}

export function buildDefaultSlipCatalog(settings = {}) {
  const groups = [];
  const types = [];
  let groupOrder = 0;
  for (const [groupKey, groupLabel, raws] of [
    ['cancel', 'Huỷ tờ khai'],
    ['correction', 'Sửa tờ khai'],
    ['support', 'Hỗ trợ'],
    ['tax', 'Hoàn thuế'],
    ['attitude', 'Thái độ'],
  ]) {
    groups.push({ key: groupKey, name: groupLabel, order: groupOrder, system: true });
    groupOrder += 1;
  }
  for (const group of SLIP_GROUPS) {
    let order = 0;
    for (const option of group.options) {
      const units = resolveSlipUnits(option.optionKey, settings) ?? { unit: 0, extraUnit: null };
      const category = option.category ?? option.optionKey;
      const fault = ADJUSTMENT_FAULT_BY_CATEGORY[option.optionKey] ?? ADJUSTMENT_FAULT_BY_CATEGORY[category] ?? null;
      const type = {
        key: option.optionKey,
        category,
        group: option.group,
        name: option.label,
        kind: option.kind,
        unit: option.kind === 'grade' ? null : units.unit,
        extraUnit: option.hasExtra ? units.extraUnit : null,
        licenseCode: option.licenseCode ?? null,
        needsDeclaration: Boolean(option.needsDeclaration),
        fault,
        noteRequired: option.optionKey === 'support_misc',
        deductDeclarationPoints: option.optionKey === 'cancel_staff',
        system: true,
        status: 'active',
        order,
        aliases: [option.fullLabel],
      };
      types.push(type);
      order += 1;
    }
  }
  const catalog = { version: 0, savedAt: null, savedBy: null, groups, types };
  return normalizeSlipCatalog(catalog);
}

export function normalizeSlipCatalog(doc) {
  const source = doc && typeof doc === 'object' ? doc : {};
  const groups = Array.isArray(source.groups)
    ? source.groups.map((g, index) => ({
        key: normalizeSpaces(g.key),
        name: normalizeSpaces(g.name),
        order: Number.isFinite(g.order) ? g.order : index,
        system: Boolean(g.system),
      }))
    : [];
  const types = Array.isArray(source.types)
    ? source.types.map((t, index) => ({
        key: normalizeSpaces(t.key),
        category: normalizeSpaces(t.category || t.key),
        group: normalizeSpaces(t.group),
        name: normalizeSpaces(t.name),
        kind: t.kind === 'grade' ? 'grade' : 'quantity',
        unit: t.kind === 'grade' ? null : (typeof t.unit === 'number' ? t.unit : Number(t.unit) || 0),
        extraUnit:
          t.extraUnit === null || t.extraUnit === undefined
            ? null
            : typeof t.extraUnit === 'number'
              ? t.extraUnit
              : Number(t.extraUnit),
        licenseCode: t.licenseCode ? normalizeSpaces(t.licenseCode).toUpperCase() : null,
        needsDeclaration: Boolean(t.needsDeclaration),
        fault: t.fault === 'staff' || t.fault === 'customer' ? t.fault : null,
        noteRequired: Boolean(t.noteRequired),
        deductDeclarationPoints: Boolean(t.deductDeclarationPoints),
        system: Boolean(t.system),
        status: t.status === 'archived' ? 'archived' : 'active',
        order: Number.isFinite(t.order) ? t.order : index,
        aliases: Array.isArray(t.aliases) ? t.aliases.map((a) => normalizeSpaces(a)).filter(Boolean) : [],
      }))
    : [];
  return {
    version: Number.isFinite(source.version) ? source.version : 0,
    savedAt: source.savedAt ?? null,
    savedBy: source.savedBy ?? null,
    groups,
    types,
  };
}

const LOCKED_SYSTEM_FIELDS = [
  'kind',
  'group',
  'category',
  'licenseCode',
  'needsDeclaration',
  'fault',
  'noteRequired',
  'deductDeclarationPoints',
  'system',
];

function groupNameOf(catalog, key, fallback = key) {
  return slipGroupOf(catalog, key)?.name ?? fallback;
}

function typeLabelInDiff(catalog, type, useBeforeName) {
  const groupName = groupNameOf(catalog, type.group);
  const typeName = useBeforeName ? type._beforeName ?? type.name : type.name;
  return { groupName, typeName };
}

function pointsPhrase(unit) {
  const formatted = formatSlipPoints(unit, { plusPositive: true });
  return `(${formatted} mỗi lần)`;
}

export function diffSlipCatalog(before, after) {
  const bGroups = groupMap(before);
  const aGroups = groupMap(after);
  const bTypes = typeMap(before);
  const aTypes = typeMap(after);
  const changes = [];

  const groupOrder = [...aGroups.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'vi'));
  const addedGroups = [...aGroups.keys()].filter((k) => !bGroups.has(k));
  for (const key of addedGroups) {
    changes.push(`Thêm nhóm: ${aGroups.get(key).name}`);
  }
  for (const group of groupOrder) {
    const prev = bGroups.get(group.key);
    if (prev && prev.name !== group.name) {
      changes.push(`Đổi tên nhóm: ${prev.name} → ${group.name}`);
    }
  }
  const removedGroups = [...bGroups.keys()].filter((k) => !aGroups.has(k));
  for (const key of removedGroups) {
    changes.push(`Xoá nhóm: ${bGroups.get(key).name}`);
  }

  const sortedTypes = [...aTypes.values()].sort((a, b) => {
    const ga = aGroups.get(a.group)?.order ?? 999;
    const gb = aGroups.get(b.group)?.order ?? 999;
    if (ga !== gb) return ga - gb;
    return a.order - b.order;
  });

  for (const type of sortedTypes) {
    const prev = bTypes.get(type.key);
    if (!prev) {
      if (type.kind === 'quantity') {
        changes.push(`Thêm: ${groupNameOf(after, type.group)} · ${type.name} ${pointsPhrase(type.unit)}`);
      } else {
        changes.push(`Thêm: ${groupNameOf(after, type.group)} · ${type.name}`);
      }
      continue;
    }
    if (prev.name !== type.name) {
      changes.push(`Đổi tên: ${groupNameOf(after, type.group)} · ${prev.name} → ${type.name}`);
    }
    if (type.kind === 'quantity' && prev.unit !== type.unit) {
      const oldFmt = formatSlipPoints(prev.unit, { plusPositive: prev.unit > 0 });
      const newFmt = formatSlipPoints(type.unit, { plusPositive: type.unit > 0 });
      changes.push(`Mức: ${groupNameOf(after, type.group)} · ${type.name} ${oldFmt} → ${newFmt}`);
    }
    if (type.kind === 'quantity' && prev.extraUnit !== type.extraUnit && type.extraUnit !== null) {
      const oldFmt = formatSlipPoints(prev.extraUnit ?? 0, { plusPositive: (prev.extraUnit ?? 0) > 0 });
      const newFmt = formatSlipPoints(type.extraUnit ?? 0, { plusPositive: (type.extraUnit ?? 0) > 0 });
      changes.push(`Mức thêm mỗi tờ bổ sung: ${groupNameOf(after, type.group)} · ${type.name} ${oldFmt} → ${newFmt}`);
    }
    if (!type.system) {
      const attrKeys = ['needsDeclaration', 'fault', 'noteRequired'];
      const attrChanged = attrKeys.some((k) => prev[k] !== type[k]);
      if (attrChanged) {
        changes.push(`Đặc tính: ${groupNameOf(after, type.group)} · ${type.name}`);
      }
      if (prev.group !== type.group) {
        changes.push(
          `Chuyển nhóm: ${type.name} · ${groupNameOf(before, prev.group)} → ${groupNameOf(after, type.group)}`,
        );
      }
    }
    if (prev.status !== type.status) {
      if (type.status === 'archived') {
        changes.push(`Ngừng dùng: ${groupNameOf(after, type.group)} · ${type.name}`);
      } else {
        changes.push(`Dùng lại: ${groupNameOf(after, type.group)} · ${type.name}`);
      }
    }
  }

  const removedTypes = [...bTypes.keys()].filter((k) => !aTypes.has(k));
  for (const key of removedTypes) {
    const prev = bTypes.get(key);
    changes.push(`Xoá: ${groupNameOf(before, prev.group)} · ${prev.name}`);
  }

  for (const group of groupOrder) {
    const beforeTypes = [...bTypes.values()].filter((t) => t.group === group.key).sort((a, b) => a.order - b.order);
    const afterTypes = [...aTypes.values()].filter((t) => t.group === group.key).sort((a, b) => a.order - b.order);
    const sameKeys =
      beforeTypes.length === afterTypes.length &&
      beforeTypes.every((t, i) => t.key === afterTypes[i]?.key && t.order === afterTypes[i]?.order);
    if (!sameKeys && beforeTypes.length && afterTypes.length) {
      const orderChanged = beforeTypes.some((t, i) => afterTypes[i]?.key !== t.key || afterTypes[i]?.order !== t.order);
      if (orderChanged) {
        changes.push(`Đổi thứ tự trong nhóm ${group.name}`);
      }
    }
  }

  return changes;
}

export function validateSlipCatalog(before, after, { usageByKey = {} } = {}) {
  const usage = usageByKey && typeof usageByKey === 'object' ? usageByKey : {};
  const aGroups = groupMap(after);
  const bGroups = groupMap(before);
  const bTypes = typeMap(before);
  const aTypes = typeMap(after);

  if (after.groups.length > 20 || after.types.length > 100) {
    fail('catalog_too_large', 'Danh mục tối đa 20 nhóm và 100 loại phiếu.');
  }

  const namesByGroup = new Map();
  for (const type of aTypes.values()) {
    const name = normalizeSpaces(type.name);
    if (name.length < 1 || name.length > 80) {
      fail('invalid_type_name', 'Nhập tên loại phiếu (tối đa 80 ký tự).', type.key);
    }
    if (!aGroups.has(type.group)) {
      if (bGroups.has(type.group)) {
        fail('group_not_empty', 'Chỉ xoá được nhóm trống.', type.group);
      }
      fail('invalid_group', 'Nhóm không tồn tại.', type.key);
    }
    const compare = normalizeCompareName(name);
    const bucket = namesByGroup.get(type.group) ?? new Map();
    if (bucket.has(compare)) {
      fail('duplicate_type_name', 'Tên loại phiếu đã có trong nhóm này.', type.key);
    }
    bucket.set(compare, type.key);
    namesByGroup.set(type.group, bucket);

    if (type.kind === 'quantity') {
      if (!isValidUnit(type.unit)) {
        fail('invalid_unit', 'Điểm phải là số từ −1000 đến 1000, tối đa 2 chữ số thập phân.', type.key);
      }
      if (type.extraUnit !== null && !isValidUnit(type.extraUnit)) {
        fail('invalid_unit', 'Điểm phải là số từ −1000 đến 1000, tối đa 2 chữ số thập phân.', type.key);
      }
    }

    if (type.system) {
      const prev = bTypes.get(type.key);
      if (!prev) {
        fail('system_type_locked', 'Không đổi được đặc tính hoặc xoá loại phiếu hệ thống.', type.key);
      }
      for (const field of LOCKED_SYSTEM_FIELDS) {
        if (JSON.stringify(prev[field]) !== JSON.stringify(type[field])) {
          fail('system_type_locked', 'Không đổi được đặc tính hoặc xoá loại phiếu hệ thống.', type.key);
        }
      }
    } else {
      if (type.kind !== 'quantity' || type.licenseCode || type.extraUnit !== null || type.deductDeclarationPoints) {
        fail('invalid_custom_type', 'Loại phiếu tự tạo chỉ tính theo số lần.', type.key);
      }
    }
  }

  for (const group of aGroups.values()) {
    const gname = normalizeSpaces(group.name);
    if (gname.length < 1 || gname.length > 60) {
      fail('invalid_group_name', 'Nhập tên nhóm (tối đa 60 ký tự).', group.key);
    }
  }
  const groupNames = new Set();
  for (const group of aGroups.values()) {
    const key = normalizeCompareName(group.name);
    if (groupNames.has(key)) {
      fail('duplicate_group_name', 'Tên nhóm đã tồn tại.', group.key);
    }
    groupNames.add(key);
  }

  for (const [key, prev] of bTypes.entries()) {
    if (!aTypes.has(key)) {
      const count = Number(usage[key] ?? 0);
      if (count > 0) {
        fail('type_in_use', 'Loại phiếu đã có phiếu, chỉ ngừng dùng được.', key);
      }
      if (prev.system) {
        fail('system_type_locked', 'Không đổi được đặc tính hoặc xoá loại phiếu hệ thống.', key);
      }
    }
  }

  for (const group of aGroups.values()) {
    if (!group.system && !before?.groups?.some((g) => g.key === group.key)) {
      continue;
    }
  }

  for (const [key, prevGroup] of bGroups.entries()) {
    if (!aGroups.has(key)) {
      if (prevGroup.system) {
        fail('group_not_empty', 'Chỉ xoá được nhóm trống.', key);
      }
      const stillTypes = [...aTypes.values()].some((t) => t.group === key);
      if (stillTypes) {
        fail('group_not_empty', 'Chỉ xoá được nhóm trống.', key);
      }
    }
  }
  for (const [key, prevGroup] of bGroups.entries()) {
    if (!aGroups.has(key)) {
      const hadTypes = [...bTypes.values()].some((t) => t.group === key);
      if (hadTypes || prevGroup.system) {
        fail('group_not_empty', 'Chỉ xoá được nhóm trống.', key);
      }
    }
  }

  for (const key of SYSTEM_GROUP_KEYS) {
    if (!aGroups.has(key)) {
      fail('group_not_empty', 'Chỉ xoá được nhóm trống.', key);
    }
  }

  const defaultCatalog = buildDefaultSlipCatalog({});
  for (const sys of defaultCatalog.types.filter((t) => t.system)) {
    if (!aTypes.has(sys.key)) {
      fail('system_type_locked', 'Không đổi được đặc tính hoặc xoá loại phiếu hệ thống.', sys.key);
    }
  }
}

export function restoreSlipCatalog(current, snapshot, { usageByKey = {} } = {}) {
  const usage = usageByKey && typeof usageByKey === 'object' ? usageByKey : {};
  const snap = normalizeSlipCatalog(snapshot);
  const cur = normalizeSlipCatalog(current);
  const snapTypes = typeMap(snap);
  const curTypes = typeMap(cur);
  const mergedTypes = [...snapTypes.values()].map((t) => ({ ...t }));

  for (const [key, type] of curTypes.entries()) {
    if (snapTypes.has(key)) continue;
    const count = Number(usage[key] ?? 0);
    if (count > 0) {
      mergedTypes.push({ ...type, status: 'archived' });
    }
  }

  const defaultTypes = buildDefaultSlipCatalog({}).types;
  for (const sys of defaultTypes) {
    if (!mergedTypes.some((t) => t.key === sys.key)) {
      const fromCurrent = curTypes.get(sys.key);
      mergedTypes.push(fromCurrent ? { ...fromCurrent } : { ...sys });
    }
  }

  for (const type of mergedTypes) {
    const other = curTypes.get(type.key);
    const snapType = snapTypes.get(type.key);
    const aliasSet = new Set([...(type.aliases ?? []), ...(other?.aliases ?? []), ...(snapType?.aliases ?? [])]);
    type.aliases = [...aliasSet].filter(Boolean);
  }

  return normalizeSlipCatalog({
    ...snap,
    groups: snap.groups,
    types: mergedTypes,
  });
}

/** Chuyển loại danh mục sang hình dạng option slipPoints (cho máy chủ / tương thích). */
export function catalogOptionOf(catalog, type) {
  if (!type) return null;
  const group = slipGroupOf(catalog, type.group);
  const fullLabel = slipFullLabel(catalog, type);
  const option = {
    optionKey: type.key,
    label: type.name,
    group: type.group,
    groupLabel: group?.name ?? type.group,
    category: type.category,
    kind: type.kind,
    fullLabel,
    needsDeclaration: type.needsDeclaration,
    noteAlways: type.noteRequired,
    hasExtra: type.extraUnit !== null && type.extraUnit !== undefined,
    status: type.status,
  };
  if (type.licenseCode) option.licenseCode = type.licenseCode;
  return option;
}

export function listCatalogOptions(catalog) {
  if (!catalog) return [];
  return (catalog.types ?? []).map((t) => catalogOptionOf(catalog, t)).filter(Boolean);
}

export function findCatalogOption(catalog, optionKey) {
  const type = slipTypeOf(catalog, optionKey);
  return catalogOptionOf(catalog, type);
}

export function resolveCatalogUnits(optionKey, catalog, settings) {
  const type = slipTypeOf(catalog, optionKey);
  if (!type) return null;
  if (type.kind === 'grade') {
    const config = resolveSlipUnits(optionKey, settings);
    return { unit: 0, extraUnit: null, grades: config?.grades ?? null };
  }
  if (type.key === 'support_misc') {
    const legacy = resolveSlipUnits(optionKey, settings);
    return { unit: type.unit, extraUnit: null, grades: null, modeUnits: legacy ? { dynamic: type.unit } : undefined };
  }
  return {
    unit: type.unit,
    extraUnit: type.extraUnit,
    grades: null,
  };
}

export function onlyMagnitudeChanges(changes) {
  return changes.length > 0 && changes.every((line) => line.startsWith('Mức:') || line.startsWith('Mức thêm mỗi tờ bổ sung:'));
}

export function mergeTypeAliasesOnRename(type, oldFullLabel) {
  const aliases = new Set(type.aliases ?? []);
  if (oldFullLabel) aliases.add(oldFullLabel);
  return { ...type, aliases: [...aliases].filter(Boolean) };
}

const computeFail = (error) => ({ ok: false, error });

/** Tính điểm phiếu theo danh mục (spec slip-type-catalog). */
export function computeCatalogSlipPoints({
  optionKey,
  quantity,
  grade,
  extraQuantity,
  settings,
  catalog,
  mode,
} = {}) {
  const cat = catalog ?? buildDefaultSlipCatalog(settings ?? {});
  const type = slipTypeOf(cat, optionKey);
  if (!type) return computeFail('invalid_type');

  const units = resolveCatalogUnits(optionKey, cat, settings) ?? { unit: 0, extraUnit: null, grades: null };

  if (type.kind === 'grade') {
    const grades = units.grades ?? resolveSlipUnits(optionKey, settings)?.grades ?? [];
    const valid = grades.some((g) => g.value === grade);
    if (!valid) return computeFail('invalid_grade');
    return {
      ok: true,
      quantity: 1,
      unitPoints: grade,
      extraQuantity: null,
      extraUnitPoints: null,
      totalPoints: grade,
    };
  }

  const miscSettings = settings?.categories?.support_misc ?? {};
  const slipMode = mode ?? (optionKey === 'support_misc' ? miscSettings.defaultMode : null);
  const useFixed =
    optionKey === 'support_misc' &&
    (slipMode === 'fixed' || miscSettings.defaultMode === 'fixed' || slipMode === 'fixed');

  if (useFixed) {
    const fixedUnit = Number(miscSettings.modeUnits?.fixed ?? miscSettings.defaultUnit ?? 10);
    const unit = Number.isFinite(fixedUnit) ? fixedUnit : 10;
    return {
      ok: true,
      quantity: 1,
      unitPoints: unit,
      extraQuantity: null,
      extraUnitPoints: null,
      totalPoints: unit,
      mode: 'fixed',
    };
  }

  if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
    return computeFail('invalid_quantity');
  }

  let extra = null;
  let extraUnitPoints = null;
  if (type.extraUnit !== null && type.extraUnit !== undefined) {
    const given = extraQuantity === undefined || extraQuantity === null ? 0 : extraQuantity;
    if (!Number.isFinite(given) || !Number.isInteger(given) || given < 0 || given > 1000) {
      return computeFail('invalid_extra');
    }
    extra = given;
    extraUnitPoints = units.extraUnit ?? type.extraUnit;
  }

  const unit = typeof units.unit === 'number' ? units.unit : type.unit ?? 0;
  const totalPoints = Math.round((quantity * unit + (extra ?? 0) * (extraUnitPoints ?? 0)) * 100) / 100;
  const result = {
    ok: true,
    quantity,
    unitPoints: unit,
    extraQuantity: extra,
    extraUnitPoints,
    totalPoints,
  };
  if (optionKey === 'support_misc') result.mode = 'dynamic';
  return result;
}