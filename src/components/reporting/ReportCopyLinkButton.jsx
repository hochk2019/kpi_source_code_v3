import React from "react";
import { Link2 } from "lucide-react";

import { toast } from "@/shared/toast.js";

// Nút "Sao chép liên kết" (spec report-page-upgrade design mục 11): chép địa chỉ đang xem,
// kèm kỳ báo cáo, để người khác mở ra đúng màn hình.
export function ReportCopyLinkButton({ getHref }) {
  const handleClick = async () => {
    try {
      await navigator.clipboard.writeText(getHref());
      toast.success("Đã sao chép liên kết", { prefix: false });
    } catch {
      toast.error("Không sao chép được. Hãy chép địa chỉ trên thanh trình duyệt.", { prefix: false });
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[6px] border border-[color:var(--ds-border-subtle)] px-2.5 text-sm font-medium text-[color:var(--ds-text-secondary)] hover:bg-[color:var(--ds-surface-muted)]"
    >
      <Link2 size={14} aria-hidden="true" />
      Sao chép liên kết
    </button>
  );
}

export default ReportCopyLinkButton;
