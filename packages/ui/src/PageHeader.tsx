import { type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "../../../src/lib/utils";
import { InfoTooltip } from "./InfoTooltip";
import { useShellOwnsPageTitle } from "./pageTitleContext";

export interface PageHeaderProps {
  /** Tên page (bắt buộc) */
  title: string;
  /** Eyebrow text uppercase nhỏ trên title */
  eyebrow?: string;
  /** Phụ đề ngắn dưới title (≤ 80 ký tự) */
  subtitle?: string;
  /** Info tooltip giải thích page */
  info?: string;
  /** Back link */
  back?: { label: string; href?: string; onClick?: () => void };
  /** Meta items (period, count, status badges) */
  meta?: ReactNode[];
  /** Actions chính (max 2: 1 primary + 1 secondary/dropdown) */
  actions?: ReactNode;
  /** Sticky on scroll */
  sticky?: boolean;
  /** Custom className */
  className?: string;
  /**
   * `page` (mặc định): header của trang. Ngoài app shell: h1. Trong app shell (thanh trên đã có
   * h1 = nhãn menu, xem `pageTitleContext`): chỉ còn hàng back/meta/actions, tên trang chỉ hiện khi in.
   * `section`: tiêu đề một khối trong trang, luôn là h2 (ví dụ Lịch sử export nhúng ở trang Nhật ký).
   */
  variant?: "page" | "section";
}

function BackLink({ back }: { back: NonNullable<PageHeaderProps["back"]> }) {
  return (
    <a
      href={back.href}
      onClick={(e) => {
        if (back.onClick) {
          e.preventDefault();
          back.onClick();
        }
      }}
      className="inline-flex items-center gap-1 text-xs text-ds-text-muted hover:text-ds-text-primary transition-colors"
    >
      <ArrowLeft size={14} aria-hidden />
      <span>{back.label}</span>
    </a>
  );
}

function MetaList({ meta }: { meta?: ReactNode[] }) {
  if (!meta || meta.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs text-ds-text-muted">
      {meta.map((item, idx) => (
        <span key={idx} className="inline-flex items-center">
          {idx > 0 ? <span className="mx-1.5 text-ds-text-muted-soft">·</span> : null}
          {item}
        </span>
      ))}
    </div>
  );
}

export function PageHeader({
  title,
  eyebrow,
  subtitle,
  info,
  back,
  meta,
  actions,
  sticky = false,
  className,
  variant = "page",
}: PageHeaderProps) {
  const shellOwnsTitle = useShellOwnsPageTitle();
  const stickyClassName = sticky && "sticky top-0 z-20 bg-ds-surface-base/85 backdrop-blur";

  if (variant === "page" && shellOwnsTitle) {
    const hasMeta = Boolean(meta && meta.length > 0);
    if (!back && !hasMeta && !actions) return null;
    // Hàng công cụ gọn: không padding ngang/trên để thẳng hàng với nội dung trang ngay bên dưới.
    return (
      <header
        className={cn("flex flex-col gap-1.5 pb-3 border-b border-ds-border-subtle", stickyClassName, className)}
        data-page-header="toolbar"
      >
        {back ? <BackLink back={back} /> : null}
        {/* Tên trang đã là h1 ở thanh trên của shell; chỉ in ra giấy (PDF báo cáo không có thanh trên). */}
        <p className="hidden print:block text-lg font-semibold text-ds-text-primary">{title}</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <MetaList meta={meta} />
          {actions ? (
            <div className="flex flex-wrap items-center gap-2 shrink-0 sm:ml-auto">
              {actions}
            </div>
          ) : null}
        </div>
      </header>
    );
  }

  const Heading = variant === "section" ? "h2" : "h1";

  return (
    <header
      className={cn(
        "flex flex-col gap-1.5",
        "px-4 py-3 sm:px-6 sm:py-4",
        "border-b border-ds-border-subtle",
        stickyClassName,
        className
      )}
    >
      {back ? <BackLink back={back} /> : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-0.5 min-w-0">
          {eyebrow ? (
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ds-text-muted">
              {eyebrow}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Heading
              className="text-lg font-semibold text-ds-text-primary sm:text-xl truncate"
              title={title}
            >
              {title}
            </Heading>
            {info ? <InfoTooltip content={info} /> : null}
            <MetaList meta={meta} />
          </div>
          {subtitle ? (
            <p className="text-sm text-ds-text-muted line-clamp-1">{subtitle}</p>
          ) : null}
        </div>

        {actions ? (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}
