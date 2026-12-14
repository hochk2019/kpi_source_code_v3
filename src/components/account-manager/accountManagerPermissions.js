// admin-area-upgrade A2: file này chỉ còn re-export từ src/components/admin/adminPermissions.js
// để trang quản lý tài khoản cũ tiếp tục hoạt động cho tới khi bị xóa ở task D6.
import { PERMISSION_DETAILS, PERMISSION_GROUPS } from "@/components/admin/adminPermissions.js";

export { PERMISSION_DETAILS };

export const PERMISSION_CATEGORY_ORDER = Object.freeze([
  ...PERMISSION_GROUPS,
  "Khác",
]);

export const CONTROL_CLASS =
  "w-full rounded-xl border border-slate-200/60 bg-white/40 px-3 py-2 text-sm text-slate-800 shadow-sm placeholder-slate-400 focus:border-primary/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-slate-700/60 dark:bg-slate-800/40 dark:text-slate-200 dark:focus:bg-slate-800 transition-colors";

export const GROUP_TOGGLE_BUTTON_CLASS =
  "inline-flex items-center gap-1 rounded-xl border border-slate-200/60 bg-white/40 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700/60 dark:bg-slate-800/40 dark:text-slate-400 dark:hover:bg-slate-700";

function getPermissionCategoryOrder(category) {
  const index = PERMISSION_CATEGORY_ORDER.indexOf(category);
  return index === -1 ? PERMISSION_CATEGORY_ORDER.length : index;
}

export function buildPermissionDefinitions(permissionKeys) {
  return permissionKeys
    .map((key) => {
      const details = PERMISSION_DETAILS[key] || {};
      return {
        key,
        label: details.label || key,
        description: details.description || "",
        category: details.category || "Khác",
      };
    })
    .sort((a, b) => {
      const categoryDiff = getPermissionCategoryOrder(a.category) - getPermissionCategoryOrder(b.category);
      if (categoryDiff !== 0) {
        return categoryDiff;
      }
      return a.label.localeCompare(b.label, "vi", { sensitivity: "base" });
    });
}

export function buildGroupedPermissions(permissionDefinitions) {
  const groups = new Map();
  for (const definition of permissionDefinitions) {
    const category = definition.category || "Khác";
    if (!groups.has(category)) {
      groups.set(category, []);
    }
    groups.get(category).push(definition);
  }
  return Array.from(groups.entries())
    .sort((a, b) => getPermissionCategoryOrder(a[0]) - getPermissionCategoryOrder(b[0]))
    .map(([category, items]) => ({
      category,
      items: items
        .slice()
        .sort((a, b) => a.label.localeCompare(b.label, "vi", { sensitivity: "base" })),
    }));
}
