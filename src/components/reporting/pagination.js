// Phân trang thuần cho các bảng của trang báo cáo (spec report-page-upgrade D3,
// design mục 10). Không import React — input truyền vào, output trả ra.

export const PAGE_SIZES = [25, 50, 100, 200];
export const DEFAULT_PAGE_SIZE = 50;

// total: tổng số dòng sau lọc; page: trang mong muốn (1-based); size: số dòng mỗi trang.
// Trả {size, page, pages, start, end}: size lạ -> 50; pages = max(1, ceil(total/size));
// page kẹp trong 1..pages; start/end là khoảng cắt mảng [start, end).
export function paginate(total, page, size) {
  const safeSize = PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE;
  const safeTotal = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
  const pages = Math.max(1, Math.ceil(safeTotal / safeSize));
  const wanted = Number.isFinite(page) ? Math.floor(page) : 1;
  const safePage = Math.min(pages, Math.max(1, wanted));
  const start = safeTotal === 0 ? 0 : (safePage - 1) * safeSize;
  const end = Math.min(safeTotal, start + safeSize);
  return { size: safeSize, page: safePage, pages, start, end };
}

export function parsePageSizeParam(raw) {
  const size = Number(raw);
  return PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE;
}

export function serializePageSize(size) {
  return size === DEFAULT_PAGE_SIZE ? null : String(size);
}

export function parsePageParam(raw) {
  const page = Number(raw);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

export function serializePage(page) {
  return page === 1 ? null : String(page);
}
