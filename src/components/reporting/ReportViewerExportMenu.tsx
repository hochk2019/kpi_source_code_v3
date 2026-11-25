import { useMemo } from "react";
import { FileSpreadsheet, FileText, Printer } from "lucide-react";

import { ExportDropdown } from "@/components/designSystem/primitives";
import {
  buildReportExportDataset,
  buildReportExportFileName,
  describeReportExportScope,
  resolveReportExportBlockReason,
} from "@/components/reporting/reportViewerExportModel.js";
import {
  downloadReportCsv,
  downloadReportXlsx,
  printReport,
} from "@/lib/reportExport/clientFileExport.js";
import { toast } from "@/shared/toast.js";

import type { ExportItem } from "../../../packages/ui/src/ExportDropdown";

type ExportFormat = "xlsx" | "csv" | "pdf";

export interface ReportViewerExportDeps {
  downloadXlsx: typeof downloadReportXlsx;
  downloadCsv: typeof downloadReportCsv;
  print: typeof printReport;
  toast: typeof toast;
}

const DEFAULT_DEPS: ReportViewerExportDeps = {
  downloadXlsx: downloadReportXlsx,
  downloadCsv: downloadReportCsv,
  print: printReport,
  toast,
};

const FORMAT_ERROR_LABELS: Record<ExportFormat, string> = {
  xlsx: "file Excel",
  csv: "file CSV",
  pdf: "bản in PDF",
};

const FORMAT_SUCCESS_LABELS: Record<ExportFormat, string> = {
  xlsx: "báo cáo Excel",
  csv: "báo cáo CSV",
  pdf: "bản in PDF",
};

const BASE_ITEMS: ExportItem[] = [
  {
    id: "xlsx",
    format: "xlsx",
    label: "Excel (.xlsx)",
    description: "Sheet Tổng hợp và Chi tiết tờ khai",
    icon: <FileSpreadsheet className="size-4" />,
  },
  {
    id: "csv",
    format: "csv",
    label: "CSV (.csv, UTF-8)",
    description: "Bảng tổng hợp, mở đúng tiếng Việt trong Excel",
    icon: <FileText className="size-4" />,
  },
  {
    id: "pdf",
    format: "pdf",
    label: "PDF / In",
    description: "Mở hộp thoại in, chọn “Lưu dưới dạng PDF”",
    icon: <Printer className="size-4" />,
  },
];

interface ReportLike {
  range?: { from?: string; to?: string };
  summary?: { decls?: number };
}

export interface ReportViewerExportMenuProps {
  canExport?: boolean;
  /** Đang có lượt xuất khác trên trang (nút xuất theo nhân viên/tổ đội). */
  busy?: boolean;
  report?: ReportLike | null;
  reportLoading?: boolean;
  reportError?: string;
  scope?: string;
  staffList?: unknown[];
  teamList?: unknown[];
  activeStaff?: unknown;
  activeTeam?: unknown;
  columnVisibility?: Record<string, boolean>;
  deps?: Partial<ReportViewerExportDeps>;
}

/** Nút "Xuất báo cáo" ở đầu trang Báo cáo KPI: Excel, CSV hoặc PDF/In theo bộ lọc đang xem. */
export function ReportViewerExportMenu({
  canExport = true,
  busy = false,
  report = null,
  reportLoading = false,
  reportError = "",
  scope = "staff",
  staffList = [],
  teamList = [],
  activeStaff = null,
  activeTeam = null,
  columnVisibility = {},
  deps,
}: ReportViewerExportMenuProps) {
  const dataset = useMemo(
    () =>
      buildReportExportDataset({ report, scope, staffList, teamList, activeStaff, activeTeam, columnVisibility }),
    [report, scope, staffList, teamList, activeStaff, activeTeam, columnVisibility],
  );

  if (!canExport) return null;

  const blockReason = resolveReportExportBlockReason({
    reportLoading,
    reportError,
    summary: report?.summary,
    dataset,
  });
  const items = blockReason
    ? BASE_ITEMS.map((item) => ({ ...item, disabled: true, disabledReason: blockReason, description: blockReason }))
    : BASE_ITEMS;

  const handleExport = async (item: ExportItem) => {
    if (blockReason) return;
    const { downloadXlsx, downloadCsv, print, toast: notify } = { ...DEFAULT_DEPS, ...deps };
    const format = item.format as ExportFormat;
    const fileName = buildReportExportFileName(dataset.range, format);

    try {
      if (format === "pdf") {
        print(fileName.replace(/\.pdf$/, ""));
        return;
      }
      if (format === "xlsx") {
        await downloadXlsx(dataset, fileName);
      } else {
        await downloadCsv(dataset, fileName);
      }
      // Tên file đi qua description dạng node: toast.js chuẩn hóa chuỗi sẽ chèn khoảng trắng sau dấu ".".
      notify.success(`Đã xuất ${FORMAT_SUCCESS_LABELS[format]}.`, {
        prefix: false,
        description: <span className="break-all">{fileName}</span>,
      });
    } catch (error) {
      notify.error(`Không thể xuất ${FORMAT_ERROR_LABELS[format] || "báo cáo"}. Vui lòng thử lại.`, {
        prefix: false,
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  return (
    <div className="flex items-center gap-2">
      <p className="hidden text-sm text-ds-text-secondary print:block">
        {describeReportExportScope({ range: dataset.range, scope, activeStaff, activeTeam })}
      </p>
      <div className="print:hidden">
        <ExportDropdown items={items} onExport={handleExport} disabled={busy} triggerLabel="Xuất báo cáo" />
      </div>
    </div>
  );
}

export default ReportViewerExportMenu;
