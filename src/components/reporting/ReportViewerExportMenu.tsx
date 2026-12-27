import { useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { FileSpreadsheet, FileText, History, Printer } from "lucide-react";

import { ExportDropdown } from "@/components/designSystem/primitives";
import { buildInsights } from "@/components/reporting/overview/insights.js";
import { previousPeriodSuffix } from "@/components/reporting/overview/overviewMath.js";
import {
  buildReportExportDataset,
  buildReportExportFileName,
  buildReportExportRows,
  formatExportTimestamp,
  resolveReportExportBlockReason,
} from "@/components/reporting/reportViewerExportModel.js";
import { REPORT_VIEW_LABELS } from "@/components/reporting/reportViews.js";
import {
  downloadReportCsv,
  downloadReportXlsx,
  printReport,
} from "@/lib/reportExport/clientFileExport.js";
import { formatDisplayDate } from "../../../packages/domain/src/format.js";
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
    description: "Cả báo cáo của kỳ, mỗi tab một trang tính",
    icon: <FileSpreadsheet className="size-4" />,
  },
  {
    id: "csv",
    format: "csv",
    label: "CSV (.csv, UTF-8)",
    description: "Bảng của tab đang xem, mở đúng tiếng Việt trong Excel",
    icon: <FileText className="size-4" />,
  },
  {
    id: "pdf",
    format: "pdf",
    label: "PDF / In",
    description: "In tab đang xem, chọn “Lưu dưới dạng PDF”",
    icon: <Printer className="size-4" />,
  },
];

interface ReportLike {
  range?: { from?: string; to?: string };
  summary?: { decls?: number; serviceCount?: number };
  rules?: { name?: string };
  previous?: unknown;
  teams?: { list?: unknown[] };
  staff?: { list?: unknown[] };
  companyInsights?: unknown;
}

export interface ReportViewerExportMenuProps {
  canExport?: boolean;
  /** Đang có lượt xuất khác trên trang (nút xuất theo nhân viên/tổ đội). */
  busy?: boolean;
  report?: ReportLike | null;
  reportLoading?: boolean;
  reportError?: string;
  /** View đang xem — quyết định bảng CSV và slug tên file (design 18.1). */
  view?: string;
  columnVisibility?: Record<string, boolean>;
  /** Tải read model rows:1 đúng một lần khi bấm xuất (ReportViewer nối query hiện tại). */
  fetchExportReport?: () => Promise<unknown>;
  canViewExportHistory?: boolean;
  onOpenExportHistory?: () => void;
  deps?: Partial<ReportViewerExportDeps>;
}

/**
 * Nút "Xuất báo cáo" ở đầu trang Báo cáo KPI (design 18.1): bấm vào mới tải read model
 * rows:1 đúng một lần, build dataset nhiều trang tính bám theo các view của trang rồi xuất
 * Excel/CSV hoặc in PDF. Tải model lỗi → toast "Không xuất được vì không tải được dữ liệu".
 */
export function ReportViewerExportMenu({
  canExport = true,
  busy = false,
  report = null,
  reportLoading = false,
  reportError = "",
  view = "overview",
  columnVisibility = {},
  fetchExportReport,
  canViewExportHistory = false,
  onOpenExportHistory,
  deps,
}: ReportViewerExportMenuProps) {
  const [preparing, setPreparing] = useState(false);
  const [printHeadLine, setPrintHeadLine] = useState("");

  // Nhận định trong kỳ giống hệt panel trên trang Tổng quan — không cần rows tờ khai.
  // buildInsights là module JS nên type suy ra hẹp — cast input về never, hành vi giữ nguyên.
  const reportInsights = useMemo(
    () =>
      buildInsights({
        summary: report?.summary,
        previous: report?.previous || null,
        teams: report?.teams?.list,
        staff: report?.staff?.list,
        companyInsights: report?.companyInsights ?? null,
        suffix: previousPeriodSuffix(report?.range?.from || "", report?.range?.to || ""),
      } as never),
    [report],
  );

  if (!canExport && !canViewExportHistory) return null;

  const blockReason = resolveReportExportBlockReason({
    reportLoading,
    reportError,
    summary: report?.summary,
  });
  const formatItems = !canExport
    ? []
    : blockReason
      ? BASE_ITEMS.map((item) => ({ ...item, disabled: true, disabledReason: blockReason, description: blockReason }))
      : BASE_ITEMS;
  const items = canViewExportHistory
    ? [
        ...formatItems,
        {
          id: "history",
          format: "history",
          label: "Lịch sử xuất",
          description: "Xem các lần xuất báo cáo trước đây",
          icon: <History className="size-4" />,
        },
      ]
    : formatItems;

  const handleExport = async (item: ExportItem) => {
    if (item.id === "history") {
      onOpenExportHistory?.();
      return;
    }
    if (!canExport || blockReason || preparing || typeof fetchExportReport !== "function") return;
    const { downloadXlsx, downloadCsv, print, toast: notify } = { ...DEFAULT_DEPS, ...deps };
    const format = item.format as ExportFormat;

    setPreparing(true);
    let model: unknown = null;
    try {
      model = await fetchExportReport();
    } catch {
      setPreparing(false);
      notify.error("Không xuất được vì không tải được dữ liệu. Thử lại sau.", { prefix: false });
      return;
    }

    try {
      const rows = buildReportExportRows(model as never);
      const exportedAt = formatExportTimestamp(new Date());
      const dataset = buildReportExportDataset({
        report: model as never,
        view,
        ...rows,
        insights: reportInsights,
        columnVisibility,
        exportedAt,
      });
      const slug = dataset.csv.slug;
      const fileName = buildReportExportFileName(dataset.range, format, format === "xlsx" ? "" : slug);

      if (format === "pdf") {
        // Dòng head line trên bản in cần giờ in thật — flushSync đảm bảo DOM cập nhật
        // trước khi hộp thoại in chụp trang (design 18.1).
        const tabLabel = REPORT_VIEW_LABELS[view as keyof typeof REPORT_VIEW_LABELS] || REPORT_VIEW_LABELS.overview;
        const from = formatDisplayDate(report?.range?.from) || "…";
        const to = formatDisplayDate(report?.range?.to) || "…";
        const ruleName = String(report?.rules?.name || "");
        flushSync(() => {
          setPrintHeadLine(
            `Báo cáo KPI · ${tabLabel} · Kỳ báo cáo: ${from} – ${to} · Bộ quy tắc: ${ruleName} · In lúc ${exportedAt}`,
          );
        });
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
    } finally {
      setPreparing(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <p className="hidden text-sm text-ds-text-secondary print:block">{printHeadLine}</p>
      <div className="print:hidden">
        <ExportDropdown
          items={items}
          onExport={handleExport}
          disabled={busy || preparing}
          triggerLabel={preparing ? "Đang chuẩn bị…" : "Xuất báo cáo"}
        />
      </div>
    </div>
  );
}

export default ReportViewerExportMenu;
