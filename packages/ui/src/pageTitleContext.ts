import { createContext, useContext } from "react";

/**
 * Quy ước một h1 mỗi trang (cng-6u2): thanh trên của app shell (`AppShellFrame`) render h1 = nhãn menu
 * của tab đang mở, eyebrow = nhóm menu. Shell bọc nội dung trang bằng context này với giá trị `true`;
 * bên trong, `PageLayout` và `PageHeader variant="page"` không render tiêu đề trang thứ hai.
 * Ngoài shell (test, trang đứng riêng) giá trị mặc định `false` giữ h1 như cũ.
 */
export const ShellPageTitleContext = createContext(false);

export function useShellOwnsPageTitle(): boolean {
  return useContext(ShellPageTitleContext);
}
