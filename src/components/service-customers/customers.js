import { useEffect, useState } from "react";
import { stripDiacritics } from "@/lib/storeCoreHelpers.js";
import { requestV4Json } from "@/lib/v4WriteRequest.js";

const URL = "/api/v4/kpi-adjustments/customers";
const roles = {
  service: "Khách dịch vụ lẻ",
  company: "Doanh nghiệp",
  agency: "Đại lý thuê Golden",
  unlisted: "Chưa phân loại",
};

export const getCustomers = (date) => requestV4Json("GET", date ? URL + "?date=" + encodeURIComponent(date) : URL);
export const saveCustomer = (name, taxCode) => requestV4Json("POST", "/api/v4/mst-roles/partners", {
  name, taxCode, role: "direct", opensDeclarations: false, handlesServices: true,
});
export const customerRole = (item) => item.role === "via_agency" ? "Khách qua đại lý" : roles[item.kind] ?? "";
export const customerInput = "min-h-11 min-w-0 rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring sm:min-h-9";
export const customerButton = "min-h-11 sm:min-h-9";
export const customerStartMonth = "2026-12";
const fold = (s) => stripDiacritics(s).toLowerCase().replace(/đ/g, "d").replace(/(\d)-(?=\d)/g, "$1").trim();

export function findCustomers(items, query) {
  const normalized = fold(query);
  return normalized ? items.filter((item) =>
    fold([item.name, item.companyName, item.fullName, item.shortName, item.hqLabel, item.taxCode, item.id].join(" ")).includes(normalized)) : items;
}

// Chỉ tải danh mục khi mở tab hoặc bấm chọn, không tải tờ khai khi tìm khách.
export function useCustomers(date) {
  const [response, setResponse] = useState(null);
  const [key, setKey] = useState(0);
  const activeResponse = response?.date === date && response?.key === key ? response : null;
  const data = activeResponse?.data;
  const error = activeResponse?.error ?? "";
  useEffect(() => {
    // Ngày đang nhập dở thì chưa tra cứu. Bỏ qua tham số nếu cần danh mục hiện tại.
    if (date === null) return;
    let active = true;
    getCustomers(date).then((result) => {
      if (active) setResponse({ date, key, data: result });
    }).catch((err) => {
      if (active) setResponse({ date, key, error: err?.message || "Không tải được danh mục đối tác dịch vụ." });
    });
    return () => { active = false; };
  }, [date, key]);
  return {
    items: data?.items ?? [],
    canManage: Boolean(data?.canManage),
    loading: date !== null && !data && !error,
    error,
    reload() { setKey((n) => n + 1); },
  };
}
