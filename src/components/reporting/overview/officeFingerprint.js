// officeFingerprint — helper thuan cho hang "dau van tay" chi cuc trong DeclCompositionPanel
// (spec hq-office-stats D5, design muc 4):
// - assignLoaiHinhColors: gan mau --ds-chart-1..5 tuan hoan theo tong loai hinh tren moi chi cuc,
//   cung mot phep gan cho moi hang va tooltip (on dinh trong ky).
// - buildOfficeSegments: doan thanh mau cua mot hang; doan nho hon ~1.5% gom vao doan "khac" cuoi.
// (2026-12-12: bo groupOfficesForDisplay — danh sach khong con gop "Chi cuc khac", moi chi cuc
// mot hang rieng theo quyet dinh cua Lan; hang nao khong vua chieu cao bi cat boi co che CSS.)

const CHART_COLOR_COUNT = 5;
const TINY_SEGMENT_PCT = 1.5;

function sortedLoaiHinhTotals(offices) {
  const totals = new Map();
  for (const office of offices) {
    for (const item of office?.loaiHinh || []) {
      const code = typeof item?.code === "string" ? item.code : "";
      if (!code) continue;
      totals.set(code, (totals.get(code) || 0) + (Number(item.decls) || 0));
    }
  }
  return [...totals.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return a[0].localeCompare(b[0]);
  });
}

export function assignLoaiHinhColors(offices) {
  const rows = Array.isArray(offices) ? offices : [];
  const ordered = sortedLoaiHinhTotals(rows);
  const colors = {};
  ordered.forEach(([code], index) => {
    colors[code] = (index % CHART_COLOR_COUNT) + 1;
  });
  return colors;
}

export function buildOfficeSegments(loaiHinh, totalDecls, colors) {
  const items = Array.isArray(loaiHinh) ? loaiHinh : [];
  const total = Number(totalDecls) || 0;
  if (total <= 0 || items.length === 0) return [];

  const big = [];
  let tinyDecls = 0;
  for (const item of items) {
    const count = Number(item?.decls) || 0;
    if (count <= 0) continue;
    const widthPct = (count / total) * 100;
    if (widthPct < TINY_SEGMENT_PCT) {
      tinyDecls += count;
    } else {
      big.push({
        code: item.code,
        colorIndex: colors?.[item.code] || CHART_COLOR_COUNT,
        widthPct,
        decls: count,
      });
    }
  }
  if (tinyDecls > 0) {
    big.push({
      code: null,
      colorIndex: CHART_COLOR_COUNT,
      widthPct: (tinyDecls / total) * 100,
      decls: tinyDecls,
    });
  }
  return big;
}
