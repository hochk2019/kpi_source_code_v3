// Model thuần cho tab "Theo doanh nghiệp" kiểu B (spec company-view-redo L1/T2/T3).
// Số trong kỳ (nhân viên, loại hình, chi cục, nhập/xuất, điểm) gom từ dòng tờ khai của staff;
// số cần lịch sử (cùng kỳ, cả kỳ trước, 12 tháng, luồng, đại lý, kỳ này chưa có tờ) lấy từ companyInsights.

export const UNASSIGNED_STAFF_KEY = "__unassigned_staff__";
const MOVER_MIN_PREV = 5;
const LOST_BIG_MIN = 5;
const DETAIL_MIN_DECLS = 10;

const text = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const round1 = (value) => Math.round(value * 10) / 10;
const fold = (value) =>
  text(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
const vi = new Intl.NumberFormat("vi-VN");

function tally(map, key) {
  map.set(key, (map.get(key) || 0) + 1);
}
const ranked = (map, keyName) =>
  [...map.entries()]
    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "vi"))
    .map(([key, decls]) => ({ [keyName]: key, decls }));

export function buildCompanyOverview({ staff = [], companyInsights = null } = {}) {
  const insightRows = Array.isArray(companyInsights?.companies) ? companyInsights.companies : [];
  const insightByMst = new Map(insightRows.map((item) => [text(item?.mst), item]));
  const hasComparison = insightRows.some((item) => item && item.prevSame !== undefined);
  const groups = new Map();

  const groupFor = (source) => {
    const mst = text(source?.mst);
    const name = text(source?.cong_ty);
    if (!mst && !name) return null;
    const key = mst || `company:${fold(name)}`;
    if (!groups.has(key)) {
      groups.set(key, {
        mst, name: name || mst, decls: 0, kpi: 0, imports: 0, exports: 0, items: 0, licenses: 0, co: 0, unassigned: 0,
        staff: new Map(), types: new Map(), offices: new Map(), days: new Map(), fromRows: false,
      });
    }
    return groups.get(key);
  };

  for (const member of Array.isArray(staff) ? staff : []) {
    const unassigned = member?.key === UNASSIGNED_STAFF_KEY;
    const memberRows = Array.isArray(member?.rows) ? member.rows : [];
    // Trang Báo cáo tải không kèm dòng tờ khai (rows:false): dùng bản gộp staff.companies,
    // phần loại hình/chi cục/nhập-xuất/theo ngày lấy từ companyInsights bên dưới.
    if (memberRows.length === 0) {
      for (const source of Array.isArray(member?.companies) ? member.companies : []) {
        const group = groupFor(source);
        if (!group) continue;
        const decls = num(source?.decls);
        group.decls += decls;
        group.kpi += num(source?.kpi);
        group.items += num(source?.items);
        group.licenses += num(source?.licenses);
        group.co += num(source?.co);
        if (unassigned) group.unassigned += decls;
        else group.staff.set(text(member?.name), (group.staff.get(text(member?.name)) || 0) + decls);
      }
      continue;
    }
    for (const source of memberRows) {
      const group = groupFor(source);
      if (!group) continue;
      group.fromRows = true;
      group.decls += 1;
      group.kpi += num(source?.kpi);
      if (source?.isExport) group.exports += 1;
      else group.imports += 1;
      group.items += num(source?.num_items);
      group.licenses += num(source?.licenses);
      if (source?.hasCO) group.co += 1;
      if (unassigned) group.unassigned += 1;
      else tally(group.staff, text(source?.nhan_vien) || text(member?.name));
      tally(group.types, text(source?.loai_hinh).toUpperCase() || "?");
      tally(group.offices, text(source?.ma_hq).toUpperCase());
      tally(group.days, text(source?.date));
    }
  }

  const totalDecls = [...groups.values()].reduce((sum, group) => sum + group.decls, 0);
  const rows = [...groups.values()]
    .map((group) => {
      const insight = insightByMst.get(group.mst) || null;
      const detail = group.fromRows
        ? { imports: group.imports, exports: group.exports, types: ranked(group.types, "code"), offices: ranked(group.offices, "maHq"),
          days: [...group.days.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, decls]) => ({ date, decls })) }
        : { imports: num(insight?.imports), exports: num(insight?.exports), types: Array.isArray(insight?.types) ? insight.types : [],
          offices: Array.isArray(insight?.offices) ? insight.offices : [], days: Array.isArray(insight?.days) ? insight.days : [] };
      const prevSame = hasComparison && insight ? num(insight.prevSame) : null;
      const status = insight?.status === "new" || insight?.status === "back" ? insight.status : insight?.isNew === true ? "new" : "";
      return {
        mst: group.mst,
        name: group.name,
        decls: group.decls,
        kpi: round1(group.kpi),
        ppd: group.decls ? round1(group.kpi / group.decls) : 0,
        imports: detail.imports,
        exports: detail.exports,
        items: group.items,
        licenses: group.licenses,
        co: group.co,
        unassigned: group.unassigned,
        staff: ranked(group.staff, "name"),
        types: detail.types,
        offices: detail.offices,
        days: detail.days,
        share: totalDecls ? group.decls / totalDecls : 0,
        prevSame,
        prevFull: hasComparison && insight ? num(insight.prevFull) : null,
        change: prevSame ? (group.decls - prevSame) / prevSame : null,
        status,
        lastBefore: text(insight?.lastBefore),
        channels: insight?.channels ?? null,
        agency: text(insight?.agency),
        monthly: Array.isArray(insight?.monthly) ? insight.monthly : [],
      };
    })
    .sort((a, b) => b.decls - a.decls || a.name.localeCompare(b.name, "vi"));
  rows.forEach((row, index) => {
    row.rank = index + 1;
  });

  const lost = (Array.isArray(companyInsights?.previousOnly) ? companyInsights.previousOnly : [])
    .map((item) => ({ mst: text(item?.mst), name: text(item?.name) || text(item?.mst), prevFull: num(item?.prevFull), prevSame: num(item?.prevSame), lastDate: text(item?.lastDate), agency: text(item?.agency) }))
    .sort((a, b) => b.prevFull - a.prevFull || a.name.localeCompare(b.name, "vi"));

  let running = 0;
  let halfCount = 0;
  for (const row of rows) {
    if (running >= totalDecls / 2) break;
    running += row.decls;
    halfCount += 1;
  }
  const topFive = rows.slice(0, 5).reduce((sum, row) => sum + row.decls, 0);
  const totalKpi = rows.reduce((sum, row) => sum + row.kpi, 0);

  return {
    hasComparison,
    rows,
    lost,
    totals: {
      count: rows.length,
      prevCount: rows.filter((row) => row.prevSame > 0).length + lost.filter((item) => item.prevSame > 0).length,
      newCount: rows.filter((row) => row.status === "new").length,
      backCount: rows.filter((row) => row.status === "back").length,
      lostCount: lost.length,
      lostBig: lost.filter((item) => item.prevFull >= LOST_BIG_MIN).length,
      totalDecls,
      halfCount,
      topFiveShare: totalDecls ? round1((topFive / totalDecls) * 100) : 0,
      ppdAll: totalDecls ? round1(totalKpi / totalDecls) : 0,
      unassignedCompanies: rows.filter((row) => row.unassigned > 0).length,
    },
  };
}

export const COMPANY_FILTERS = ["all", "up", "down", "fresh", "lost", "unassigned"];
const FILTER_FN = {
  all: () => true,
  up: (row) => row.prevSame > 0 && row.decls > row.prevSame,
  down: (row) => row.prevSame > 0 && row.decls < row.prevSame,
  fresh: (row) => row.status === "new" || row.status === "back",
  unassigned: (row) => row.unassigned > 0,
};

export function countCompanyFilters(overview) {
  const out = {};
  for (const key of COMPANY_FILTERS) out[key] = key === "lost" ? overview.lost.length : overview.rows.filter(FILTER_FN[key]).length;
  return out;
}

/** filter: một trong COMPANY_FILTERS ("lost" trả danh sách kỳ này chưa có tờ); q: tên, MST, nhân viên (không dấu). */
export function filterCompanyOverview(overview, { filter = "all", q = "" } = {}) {
  const needle = fold(q);
  const base = filter === "lost" ? overview.lost : overview.rows.filter(FILTER_FN[filter] || FILTER_FN.all);
  if (!needle) return base;
  return base.filter((row) => fold([row.name, row.mst, ...(row.staff || []).map((item) => item.name)].join(" ")).includes(needle));
}

/** Nhận định trong kỳ; action: { type: "pick", mst } hoặc { type: "filter", filter }. */
export function buildCompanyInsightItems(overview) {
  const { rows, lost, totals, hasComparison } = overview;
  const items = [];
  if (hasComparison) {
    const movers = rows.filter((row) => row.prevSame >= MOVER_MIN_PREV);
    const up = movers.filter((row) => row.decls > row.prevSame).sort((a, b) => (b.decls - b.prevSame) - (a.decls - a.prevSame))[0];
    const down = movers.filter((row) => row.decls < row.prevSame).sort((a, b) => (a.decls - a.prevSame) - (b.decls - b.prevSame))[0];
    if (up) items.push({ kind: "up", text: `${up.name} tăng mạnh nhất: ${vi.format(up.prevSame)} → ${vi.format(up.decls)} tờ so với cùng kỳ.`, action: { type: "pick", mst: up.mst } });
    if (down) items.push({ kind: "down", text: `${down.name} giảm mạnh nhất: ${vi.format(down.prevSame)} → ${vi.format(down.decls)} tờ so với cùng kỳ.`, action: { type: "pick", mst: down.mst } });
    const big = lost.filter((item) => item.prevFull >= LOST_BIG_MIN);
    if (big.length) {
      const names = big.slice(0, 3).map((item) => `${item.name} (${vi.format(item.prevFull)} tờ)`).join(", ");
      items.push({ kind: "lost", text: `${vi.format(big.length)} doanh nghiệp kỳ trước có từ ${LOST_BIG_MIN} tờ nhưng kỳ này chưa có tờ nào: ${names}${big.length > 3 ? "…" : "."}`, action: { type: "filter", filter: "lost" } });
    }
  }
  if (totals.newCount || totals.backCount) {
    items.push({
      kind: "fresh",
      text: hasComparison
        ? `${vi.format(totals.newCount)} doanh nghiệp lần đầu có tờ khai, ${vi.format(totals.backCount)} doanh nghiệp quay lại sau ít nhất một kỳ không có tờ.`
        : `${vi.format(totals.newCount)} doanh nghiệp lần đầu có tờ khai.`,
      action: { type: "filter", filter: "fresh" },
    });
  }
  if (rows.length) items.push({ kind: "concentration", text: `${vi.format(totals.halfCount)}/${vi.format(rows.length)} doanh nghiệp làm ra một nửa số tờ khai của kỳ.`, action: null });
  const sizable = rows.filter((row) => row.decls >= DETAIL_MIN_DECLS);
  const ppdTop = sizable.slice().sort((a, b) => b.ppd - a.ppd)[0];
  if (ppdTop && ppdTop.ppd > totals.ppdAll) {
    items.push({ kind: "ppd", text: `Điểm trên mỗi tờ trung bình ${String(totals.ppdAll).replace(".", ",")}; cao nhất ${ppdTop.name} ${String(ppdTop.ppd).replace(".", ",")} điểm/tờ.`, action: { type: "pick", mst: ppdTop.mst } });
  }
  const red = sizable.filter((row) => row.channels && row.channels.do > 0).map((row) => ({ row, rate: row.channels.do / row.decls })).sort((a, b) => b.rate - a.rate)[0];
  if (red) items.push({ kind: "red", text: `${red.row.name} có tỉ lệ luồng đỏ cao nhất: ${Math.round(red.rate * 100)}% (${vi.format(red.row.channels.do)} tờ).`, action: { type: "pick", mst: red.row.mst } });
  if (totals.unassignedCompanies) items.push({ kind: "unassigned", text: `${vi.format(totals.unassignedCompanies)} doanh nghiệp có tờ khai chưa gán nhân viên.`, action: { type: "filter", filter: "unassigned" } });
  return items;
}
