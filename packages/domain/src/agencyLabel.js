// Quy tắc tên đại lý trên tờ khai, dùng chung cho browser và server.

const LEGAL_FORMS = [
  'công ty trách nhiệm hữu hạn một thành viên',
  'công ty trách nhiệm hữu hạn',
  'công ty tnhh một thành viên',
  'công ty tnhh mtv',
  'công ty tnhh',
  'công ty cổ phần',
  'công ty cp',
  'cty tnhh',
  'cty cp',
  'công ty',
  'cty',
  'chi nhánh',
].sort((left, right) => right.split(' ').length - left.split(' ').length);

const COUNTRY_SUFFIXES = ['việt nam', 'viet nam', 'vietnam', 'vn']
  .sort((left, right) => right.split(' ').length - left.split(' ').length);

function stripDiacritics(value) {
  return `${value ?? ''}`
    .replace(/[đĐ]/g, (char) => (char === 'Đ' ? 'D' : 'd'))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizeForCompare(value) {
  return stripDiacritics(value).toLowerCase().replace(/\s+/g, ' ').trim();
}

function normalizeTokenForCompare(value) {
  return normalizeForCompare(value).replace(/[^\p{L}\p{N}]+/gu, '');
}

function wordCount(text) {
  return text.split(' ').length;
}

function removeLegalForm(tokens) {
  for (const form of LEGAL_FORMS) {
    const count = wordCount(form);
    if (tokens.length < count) continue;
    const candidate = tokens.slice(0, count).map(normalizeTokenForCompare).join(' ');
    if (candidate === normalizeForCompare(form)) {
      return tokens.slice(count);
    }
  }
  return tokens;
}

function removeCountrySuffix(tokens) {
  for (const suffix of COUNTRY_SUFFIXES) {
    const count = wordCount(suffix);
    if (tokens.length < count) continue;
    const candidate = tokens.slice(-count).map(normalizeTokenForCompare).join(' ');
    if (candidate === normalizeForCompare(suffix)) {
      return tokens.slice(0, -count);
    }
  }
  return tokens;
}

export function normalizeAgencyLabel(text) {
  return stripDiacritics(`${text ?? ''}`.trim()).toLowerCase();
}

export function shortenAgencyName(fullName) {
  const trimmed = `${fullName ?? ''}`.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  let tokens = trimmed.split(' ');
  tokens = removeLegalForm(tokens);
  tokens = removeCountrySuffix(tokens);
  const shortened = tokens.join(' ').replace(/\s+/g, ' ').trim();
  return shortened || trimmed;
}

export function computeAgencyLabel({ shortName = '', fullName = '' } = {}) {
  const short = `${shortName ?? ''}`.trim();
  return short || shortenAgencyName(fullName);
}

export function agencyLabelProblem(label) {
  const text = `${label ?? ''}`.trim();
  if (!text) return 'empty';
  return /[,;|]/.test(text) ? 'separator' : null;
}

export function splitAgencyList(text) {
  const seen = new Set();
  const result = [];
  for (const part of `${text ?? ''}`.split(/[,;|\r\n]+/)) {
    const value = part.trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}
