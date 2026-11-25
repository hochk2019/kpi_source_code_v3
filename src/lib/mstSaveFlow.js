// Luồng lưu Gán MST kèm Đại lý HQ (sửa lỗi "lưu gán MST xóa Đại lý HQ của MST khác"):
// 1) lưu gán MST qua API miền, lỗi thì ném luôn; 2) chỉ MST có Đại lý HQ KHÁC với danh mục hiện có mới được lưu,
// từng MST một; 3) không bao giờ xóa Đại lý HQ và không ghi lại cả danh mục; 4) cache và Đại lý HQ trên tờ khai chỉ
// cập nhật cho MST lưu được. Kết quả cho biết MST nào lưu được, MST nào lỗi và vì sao.
const HQ_COLUMN_KEYS = ['agents', 'agency', 'agent', 'Đại lý HQ'];

export function createMstSaveFlow({
  mstStore,
  hqStore,
  declarationsWriteApi,
  getHQAgencies = () => [],
  parseAgencyList = () => [],
  formatAgencyList = () => '',
  updateCachedItem = () => { },
  hqKey = 'hq_agencies_v1',
} = {}) {
  const digits = (value) => String(value ?? '').replace(/\D/g, '');

  /** MST → Đại lý HQ mới, chỉ gồm MST có cột Đại lý HQ và giá trị khác danh mục hiện có (dòng cuối của mỗi MST thắng). */
  function collectAgencyChanges(rows) {
    const current = new Map(getHQAgencies().map((row) => [row.mst, row]));
    const changes = new Map();
    for (const row of Array.isArray(rows) ? rows : []) {
      const mst = digits(row?.mst ?? row?.MST);
      const column = HQ_COLUMN_KEYS.find((key) => row?.[key] !== undefined && row?.[key] !== null);
      if (!mst || !column) continue;
      const agents = parseAgencyList(row[column]);
      const existing = current.get(mst);
      const existingAgents = existing ? formatAgencyList(existing.agents ?? parseAgencyList(existing.agent)) : '';
      if (formatAgencyList(agents) === existingAgents) {
        changes.delete(mst);
        continue;
      }
      changes.set(mst, { mst, company: existing?.company || String(row?.company ?? row?.cong_ty ?? '').trim(), agents });
    }
    return changes;
  }

  async function saveAgencyChanges(changes, { actor }) {
    const result = { saved: [], failed: [], declarationsError: null };
    if (changes.size === 0) return result;

    const savedByMst = new Map();
    for (const change of changes.values()) {
      try {
        await declarationsWriteApi.upsertHqAgency({ mst: change.mst, company: change.company, agents: change.agents });
        savedByMst.set(change.mst, { ...change, agent: formatAgencyList(change.agents) });
        result.saved.push(change.mst);
      } catch (error) {
        result.failed.push({ mst: change.mst, message: error?.message || 'lỗi không rõ' });
      }
    }
    if (savedByMst.size === 0) return result;

    const merged = new Map(getHQAgencies().map((row) => [row.mst, row]));
    for (const [mst, row] of savedByMst) merged.set(mst, row);
    updateCachedItem(hqKey, JSON.stringify([...merged.values()]));

    try {
      await hqStore.syncDeclarationsWithAgencies(savedByMst, { actor });
    } catch (error) {
      result.declarationsError = error?.message || 'lỗi không rõ';
    }
    return result;
  }

  /** Lưu bảng Gán MST (kể cả sau import). Trả `{ mst: { changed }, hq: { saved, failed, declarationsError } }`. */
  async function saveMstTable(rows, { actor = 'system', detail = '', baseline = null, source } = {}) {
    const saved = await mstStore.upsertMSTRows(rows, { actor, detail, baseline, ...(source ? { source } : {}) });
    const hq = await saveAgencyChanges(collectAgencyChanges(rows), { actor });
    return { mst: { changed: saved?.changed ?? 0 }, hq };
  }

  /** Lưu một dòng Gán MST. Trả kết quả của `saveMSTRow` kèm `hq`; chỉ Đại lý HQ đổi thì vẫn tính là đã lưu. */
  async function saveMstRowWithAgency(rowInput, options = {}) {
    const result = await mstStore.saveMSTRow(rowInput, options);
    const accepted = result?.ok || result?.reason === 'no-change';
    const hq = accepted
      ? await saveAgencyChanges(collectAgencyChanges([rowInput]), { actor: options.actor ?? 'system' })
      : { saved: [], failed: [], declarationsError: null };
    if (!result?.ok && result?.reason === 'no-change' && hq.saved.length > 0) {
      return { ok: true, row: result.row, key: result.key, previousKey: result.key, agencyOnly: true, hq };
    }
    return { ...result, hq };
  }

  return { saveMstTable, saveMstRowWithAgency };
}