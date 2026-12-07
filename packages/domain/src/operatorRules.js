// Pure rules: who really made a declaration (design section 3 of ecus-operator-attribution).
// No clock, no network, no imports.

export function normalizePcName(value) {
  if (value == null) return '';
  return String(value).trim().toUpperCase();
}

export function fold(text) {
  return String(text == null ? '' : text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function samePerson(a, b) {
  const fa = fold(a);
  const fb = fold(b);
  return fa !== '' && fa === fb;
}

export function transmitOf(facts) {
  if (!facts) return { pc: '', at: '', kind: 'none', local: false };
  if (facts.officialPc) {
    return { pc: facts.officialPc, at: facts.officialAt || '', kind: 'official', local: !!facts.officialLocal };
  }
  if (facts.provisionalPc) {
    const at = facts.provisionalAt || '';
    return { pc: facts.provisionalPc, at, kind: 'provisional', local: at !== '' && at.slice(11) !== '00:00:00' };
  }
  return { pc: '', at: '', kind: 'none', local: false };
}

export function ownerOn(owners, pcName, isoDate) {
  if (!isoDate) return '';
  const day = String(isoDate).slice(0, 10);
  for (const row of owners || []) {
    if (row.pcName !== pcName) continue;
    const from = row.effective_from || '';
    const to = row.effective_to || '';
    if ((from === '' || from <= day) && (to === '' || to >= day)) return row.staffName;
  }
  return '';
}

const CANDIDATE_SOURCES = ['official', 'draft', 'provisional'];

function entryLocal(facts, source) {
  if (source === 'official') return !!facts.officialLocal;
  if (source === 'draft') return true;
  const at = facts.provisionalAt || '';
  return at !== '' && at.slice(11) !== '00:00:00';
}

export function resolveOperator({ facts, machines, owners, declaredAt }) {
  const none = { pc: '', source: 'none', outcome: 'none', staff: '' };
  if (!facts) return none;
  const pcs = { official: facts.officialPc || '', draft: facts.draftPc || '', provisional: facts.provisionalPc || '' };
  for (const source of CANDIDATE_SOURCES) {
    const pc = pcs[source];
    if (!pc) continue;
    const kind = (machines && machines.get(pc)) || 'pending';
    if (kind === 'shared') continue;
    if (kind === 'staff') {
      const owner = ownerOn(owners, pc, declaredAt);
      if (owner) return { pc, source, outcome: 'staff', staff: owner };
      return { pc, source, outcome: 'pending', staff: '' };
    }
    if (kind === 'external') return { pc, source, outcome: 'external', staff: '' };
    if (facts.isImportXml && !entryLocal(facts, source)) return { pc, source, outcome: 'external', staff: '' };
    return { pc, source, outcome: 'pending', staff: '' };
  }
  if (pcs.official || pcs.draft || pcs.provisional) return { pc: '', source: 'none', outcome: 'shared_only', staff: '' };
  return none;
}

export function operatorState({ facts, decision, machines, owners, assignee, declaredAt }) {
  const resolved = resolveOperator({ facts, machines, owners, declaredAt });
  const base = { transmitPc: resolved.pc, transmitSource: resolved.source };
  if (!facts || resolved.outcome === 'none') return { ...base, state: 'no_data', actualStaff: '' };
  if (decision === 'actual') return { ...base, state: 'settled_actual', actualStaff: resolved.staff || assignee || '' };
  if (decision === 'keep') return { ...base, state: 'settled_keep', actualStaff: resolved.staff || '' };
  if (decision === 'auto') return { ...base, state: 'auto_split', actualStaff: resolved.staff || assignee || '' };
  if (resolved.outcome === 'external') return { ...base, state: 'external', actualStaff: '' };
  if (resolved.outcome === 'pending') return { ...base, state: 'pending_machine', actualStaff: '' };
  if (resolved.outcome === 'shared_only') return { ...base, state: 'shared_only', actualStaff: '' };
  if (!assignee || !String(assignee).trim()) return { ...base, state: 'unassigned', actualStaff: resolved.staff };
  if (samePerson(resolved.staff, assignee)) return { ...base, state: 'match', actualStaff: resolved.staff };
  return { ...base, state: 'mismatch', actualStaff: resolved.staff };
}

const MACHINE_PREFIXES = ['MRS', 'MISS', 'MR', 'MS'];
const BAD_TOKEN_STARTS = ['DESKTOP', 'LAPTOP', 'PC', 'MAY', 'ADMIN', 'SERVER'];
const NEVER_GUESSED = new Set(['MRONE', 'SERVER']);

export function suggestOwner(pcName, roster) {
  const normalized = normalizePcName(pcName);
  if (!normalized || NEVER_GUESSED.has(normalized)) return '';
  let token = normalized;
  for (const prefix of MACHINE_PREFIXES) {
    if (token.startsWith(prefix)) {
      token = token.slice(prefix.length);
      break;
    }
  }
  token = token.replace(/[^A-Z0-9]/g, '');
  if (token.length < 3) return '';
  if (BAD_TOKEN_STARTS.some((bad) => token.startsWith(bad))) return '';

  const matchingMembers = new Set();
  for (const member of roster || []) {
    const candidates = [member.name, ...(member.aliases || [])];
    for (const candidate of candidates) {
      const folded = fold(candidate);
      if (!folded) continue;
      const words = folded.split(' ');
      const noSpaces = folded.replace(/ /g, '');
      const matches =
        words[words.length - 1] === token ||
        noSpaces === token ||
        (token.length >= 5 && noSpaces.endsWith(token));
      if (matches) {
        matchingMembers.add(member.name);
        break;
      }
    }
  }
  if (matchingMembers.size === 1) return [...matchingMembers][0];
  return '';
}

export function splitSuggestion(byStaff, { minTotal = 10, minShare = 0.2 } = {}) {
  const entries = (byStaff || []).filter((row) => row && row.staffName);
  const total = entries.reduce((sum, row) => sum + (row.declarations || 0), 0);
  if (total < minTotal) return null;
  const overShare = entries
    .filter((row) => row.declarations / total >= minShare)
    .sort((a, b) => b.declarations - a.declarations);
  if (overShare.length < 2) return null;
  return { suggest: true, people: overShare.map((row) => row.staffName) };
}
