import { AlertTriangle, XCircle, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { ClassifiedError, ErrorSeverity } from "@/lib/ecusTypes";

export interface ErrorPresenterProps {
  error: ClassifiedError;
  onRetry?: () => void;
}

const severityConfig: Record<
  ErrorSeverity,
  { container: string; iconWrapper: string; icon: React.ReactNode; label: string }
> = {
  warning: {
    container: "bg-ds-warning/8 border-ds-warning/30 text-ds-text-primary",
    iconWrapper: "text-ds-warning",
    icon: <AlertTriangle className="h-5 w-5" aria-hidden="true" />,
    label: "Cảnh báo",
  },
  error: {
    container: "bg-ds-destructive/8 border-ds-destructive/20 text-ds-text-primary",
    iconWrapper: "text-ds-destructive",
    icon: <XCircle className="h-5 w-5" aria-hidden="true" />,
    label: "Lỗi",
  },
  info: {
    container: "bg-ds-info/8 border-ds-info/20 text-ds-text-primary",
    iconWrapper: "text-ds-info",
    icon: <Info className="h-5 w-5" aria-hidden="true" />,
    label: "Thông tin",
  },
};

/**
 * Renders a classified error with severity icon, Vietnamese message,
 * optional raw error details (for unknown errors), and a retry button.
 *
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6
 */
export function ErrorPresenter({ error, onRetry }: ErrorPresenterProps) {
  const config = severityConfig[error.severity];

  return (
    <div
      role="alert"
      aria-label={config.label}
      className={cn(
        "flex items-start gap-3 rounded-md border px-4 py-3",
        config.container,
      )}
    >
      <div className={cn("shrink-0 mt-0.5", config.iconWrapper)}>
        {config.icon}
      </div>

      <div className="flex-1 min-w-0">
        {/* Main Vietnamese message */}
        <p className="text-sm font-medium leading-relaxed">
          {error.message}
        </p>

        {/* Raw code/message for unknown errors */}
        {error.category === "unknown" && (error.rawCode || error.rawMessage) && (
          <div className="mt-1.5 space-y-0.5">
            {error.rawCode && (
              <p className="text-xs text-ds-text-muted font-mono">
                Code: {error.rawCode}
              </p>
            )}
            {error.rawMessage && (
              <p className="text-xs text-ds-text-muted font-mono truncate">
                {error.rawMessage}
              </p>
            )}
          </div>
        )}

        {/* Retry button */}
        {onRetry && (
          <div className="mt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRetry}
            >
              Thử lại
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
