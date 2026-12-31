import { normalizeCustomsChannel } from '../../../../packages/domain/src/customsChannel.js';
import { normalizeMst, normalizeStr } from '../../legacy/legacy-normalizers.js';
import type { EcusEvidence } from './ecusReadinessQuery.js';
import type { PendingDeclaration } from './declarationPending.js';
import type { DeclarationImportCommitInput, DeclarationsStore } from './declarationsStore.js';
import type { ImportPlan } from './declarationsImportPlan.js';

export type ReadinessSource = {
  source: 'ecus' | 'file';
  lookup?: (numbers: string[]) => Promise<EcusEvidence[]>;
};

type Input = {
  number: string;
  mst: string;
  date: string;
  branch: string;
  sourceId: string;
  rawChannel: string;
  rowNumber: number;
};

export type ReadinessResult = { pending: PendingDeclaration } | { channel: string } | { superseded: true };

function hasOfficialLog(fact: EcusEvidence): boolean {
  const exporting = fact.number.startsWith('3');
  return fact.official === (exporting ? 'EDC' : 'IDC') ||
    (/^\d{11}[1-9]$/.test(fact.number) && fact.official === (exporting ? 'EDE' : 'IDE'));
}

function inspect(input: Input, source: ReadinessSource['source'], facts: EcusEvidence[], failed: boolean): ReadinessResult {
  const { number, mst, date, branch, sourceId, rowNumber, rawChannel } = input;
  const wait = (reason: PendingDeclaration['reason'], message: string, id = ''): ReadinessResult => ({
    pending: { number, mst, date, branch, sourceId: id || sourceId, source, rowNumber, reason, message },
  });
  const given = normalizeCustomsChannel(rawChannel);
  if (rawChannel && !given) return wait('verify', 'Không nhận diện được phân luồng.');
  if (failed && source === 'ecus') return wait('verify', 'Chưa tra được nhật ký ECUS.');
  const matches = facts.filter(f => f.number.padEnd(12, '0') === number.padEnd(12, '0') &&
    (!sourceId || sourceId === f.id) && normalizeMst(f.mst) === mst && f.date === date);
  if (!matches.length) {
    if (facts.length) return wait('verify', 'Số tờ, phiên bản, MST hoặc ngày đăng ký khác ECUS.');
    if (source === 'file') return given ? { channel: given } : wait('channel', 'File chưa có phân luồng.');
    return wait('verify', 'Chưa tìm thấy bản khai tương ứng trên ECUS.');
  }
  // Never use the log of another amendment. An intermediate record may share the exact same 12 digits.
  const current = matches.filter(f => !f.nextId || !matches.some(other => other.id === f.nextId));
  if (current.length !== 1) return wait('verify', 'Có nhiều bản khai cần đối chiếu.');
  const fact = current[0];
  const channel = normalizeCustomsChannel(fact.channel);
  if (fact.official && !hasOfficialLog(fact)) {
    return wait('verify', 'Nghiệp vụ truyền khác hướng nhập hoặc xuất.', fact.id);
  }
  if (given && channel && given !== channel) return wait('verify', 'Phân luồng khác ECUS.', fact.id);
  if (fact.channel && !channel) return wait('verify', 'Cần kiểm tra mã luồng ECUS.', fact.id);
  if (!fact.official && !channel && fact.provisional) return wait('official', 'ECUS chỉ ghi nhận khai tạm.', fact.id);
  if (!fact.official && !fact.xml && !(source === 'file' && given)) {
    return channel ? wait('verify', 'Có luồng nhưng thiếu IDC/EDC.', fact.id)
      : wait('official', 'Chưa xác nhận khai chính thức.', fact.id);
  }
  const accepted = channel || (source === 'file' ? given : '');
  if (!accepted) return wait('channel', 'Chưa có kết quả phân luồng.', fact.id);
  return { channel: accepted };
}

export async function checkReadiness(inputs: (Input | null)[], context: ReadinessSource) {
  const numbers = [...new Set(inputs.flatMap(row => row ? [row.number.slice(0, 11)] : []))];
  const byNumber = new Map<string, EcusEvidence[]>();
  let failed = false;
  if (numbers.length && context.lookup) {
    try {
      for (const fact of await context.lookup(numbers)) {
        const key = fact.number.slice(0, 11);
        const list = byNumber.get(key) ?? [];
        list.push(fact);
        byNumber.set(key, list);
      }
    } catch {
      failed = true;
      byNumber.clear();
    }
  }
  const results = inputs.map(row => row && inspect(row, context.source, byNumber.get(row.number.slice(0, 11)) ?? [], failed));
  if (context.source !== 'ecus') return results;
  // Một số tờ có bản sao cùng luồng nhưng không có nhật ký. Chỉ bỏ bản sao nếu
  // chính dòng đủ căn cứ cũng sẽ được xử lý, không dùng dữ liệu của bản sao.
  const identity = (row: Input, channel: string) => JSON.stringify([row.number, row.mst, row.branch, row.date, channel]);
  const ready = new Set<string>();
  const acceptedIds = new Set<string>();
  inputs.forEach((row, i) => {
    const result = results[i];
    if (row && result && 'channel' in result) {
      ready.add(identity(row, result.channel));
      if (row.sourceId) acceptedIds.add(identity(row, row.sourceId));
    }
  });
  inputs.forEach((row, i) => {
    const result = results[i];
    if (!row?.sourceId || !result || !('pending' in result)) return;
    const channel = normalizeCustomsChannel(row.rawChannel);
    const facts = byNumber.get(row.number.slice(0, 11)) ?? [];
    const sameVersion = (f: EcusEvidence) => f.number === row.number && f.date === row.date && normalizeMst(f.mst) === row.mst;
    const copy = facts.find(f => f.id === row.sourceId && sameVersion(f));
    if (!copy || copy.official) return;
    if (channel && ready.has(identity(row, channel)) && normalizeCustomsChannel(copy.channel) === channel) {
      results[i] = { superseded: true };
      return;
    }
    if (row.rawChannel || copy.channel) return;
    // ECUS có thể lưu nhiều lần IDA01/EDA01 trước IDE/EDE cùng số. Dừng nếu
    // đứt liên kết, vòng lặp hoặc đổi phiên bản, không bỏ tờ khi bản cuối vắng mặt.
    const seen = new Set([copy.id]);
    let next = copy.nextId;
    while (next && !seen.has(next)) {
      seen.add(next);
      const linked = facts.find(f => f.id === next && sameVersion(f));
      if (!linked) break;
      if (acceptedIds.has(identity(row, next))) {
        results[i] = { superseded: true };
        break;
      }
      next = linked.nextId;
    }
  });
  return results;
}

export async function recordReadiness(
  store: DeclarationsStore,
  plan: ImportPlan,
  restoreDeleted: boolean | undefined,
  input: DeclarationImportCommitInput,
) {
  if (!store.pendingDeclarations) return store.commitImportedDeclarations(input);
  const deleted = new Set(restoreDeleted === false ? plan.restoredKeys : []);
  const accepted = plan.previewRows.filter(row => !deleted.has(String(row.key))).map(row => ({
    number: normalizeStr(row.so_tk_full || row.so_tk), mst: normalizeMst(row.mst), branch: normalizeStr(row.nhanh),
  }));
  for (const { key, number, mst, branch } of plan.reboundSources ?? []) {
    if (!deleted.has(key)) accepted.push({ number, mst, branch });
  }
  const pending = (plan.pendingRows ?? []).map(row =>
    row.source === 'file' ? { ...row, ownerUsername: input.actor } : row);
  if (!pending.length && !accepted.length) return store.commitImportedDeclarations(input);
  let recorded = false;
  await store.commitImportedDeclarations({
    ...input,
    recordPending: async queue => {
      await queue.record(pending, accepted);
      recorded = true;
    },
  });
  // Kho không hỗ trợ giao dịch có thể cung cấp hàng chờ độc lập.
  if (!recorded) await store.pendingDeclarations.record(pending, accepted);
}
