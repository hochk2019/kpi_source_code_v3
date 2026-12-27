import { useEffect, useState } from "react";
import { stripDiacritics } from "@/lib/storeCoreHelpers.js";
import { requestV4Json } from "@/lib/v4WriteRequest.js";

const URL = "/api/v4/kpi-adjustments/customers";
const roles = {
  service: "Khách dịch vụ",
  company: "Doanh nghiệp",
  agency: "Đại lý HQ",
  unlisted: "Chưa có trong danh mục",
};

export const getCustomers = () => requestV4Json("GET", URL);
export const saveCustomer = (name, taxCode) => requestV4Json("POST", URL, { name, taxCode });
export const customerRole = (item) => {
  const label = roles[item.kind] ?? "";
  return item.service && item.kind !== "service" ? label + ", khách dịch vụ" : label;
};
export const customerInput = "min-h-11 min-w-0 rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring sm:min-h-9";
export const customerButton = "min-h-11 sm:min-h-9";
export const customerStartMonth = "2026-12";
const fold = (s) => stripDiacritics(s).toLowerCase().replace(/đ/g, "d").replace(/(\d)-(?=\d)/g, "$1").trim();

export function findCustomers(items, query) {
  const normalized = fold(query);
  return normalized ? items.filter((item) =>
    fold([item.name, item.taxCode, item.id].join(" ")).includes(normalized)) : items;
}

// Chỉ tải danh mục khi mở tab hoặc bấm chọn, không tải tờ khai khi tìm khách.
export function useCustomers() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [key, setKey] = useState(0);
  useEffect(() => {
    let active = true;
    getCustomers().then((result) => {
      if (active) setData(result);
    }).catch((err) => {
      if (active) setError(err?.message || "Không tải được danh mục khách dịch vụ.");
    });
    return () => { active = false; };
  }, [key]);
  return {
    items: data?.items ?? [],
    canManage: Boolean(data?.canManage),
    loading: !data && !error,
    error,
    reload() { setError(""); setKey((n) => n + 1); },
    apply(item) {
      setData((current) => ({
        ...current,
        items: [item, ...current.items.filter((other) => other.id !== item.id)
          .map((other) => other.taxCode === item.taxCode ? { ...other, service: true } : other)],
      }));
    },
  };
}
