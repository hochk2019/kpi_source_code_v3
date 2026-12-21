// Tham số URL của view "Theo doanh nghiệp" (spec report-page-upgrade task D3). Phần gom/lọc/dải số
// đã chuyển sang companies/companyOverviewModel.js khi làm lại tab theo hướng B (spec company-view-redo).

// Khoá sắp xếp dùng chung tham số `sort` với view Theo nhân viên (ReportViewer chuẩn hoá khi đổi tab).
export const COMPANY_TABLE_SORT_KEYS = ["cong_ty", "mst", "staff", "decls", "kpi", "isNew"];

// Param new=1 trên URL: lọc "Mới, quay lại" của tab (design mục 5).
export function parseCompanyNewParam(raw) {
  return raw === "1";
}

export function serializeCompanyNew(value) {
  return value === true ? "1" : null;
}
