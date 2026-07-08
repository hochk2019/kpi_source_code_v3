import { useEffect, useState } from "react";
import { ChevronRight, Server } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import type { ConnectionStatus } from "@/lib/ecusTypes";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface EcusSyncConnectionConfig {
  server?: string;
  database?: string;
  user?: string;
  hasPassword?: boolean;
  requestTimeout?: number;
}

export interface ConfigPanelProps {
  config: EcusSyncConnectionConfig;
  connectionStatus: ConnectionStatus;
  onConfigChange: (patch: Partial<EcusSyncConnectionConfig>) => void;
}

// ─── Status Badge ────────────────────────────────────────────────────────────

type BadgeVariant = "connected" | "disconnected" | "unknown";

function getStatusBadgeVariant(state: ConnectionStatus["state"]): BadgeVariant {
  switch (state) {
    case "connected":
    case "healthy":
      return "connected";
    case "error":
    case "disconnected":
      return "disconnected";
    default:
      return "unknown";
  }
}

const badgeStyles: Record<BadgeVariant, { dot: string; text: string; label: string }> = {
  connected: {
    dot: "bg-green-500",
    text: "text-green-700 dark:text-green-400",
    label: "Đã kết nối",
  },
  disconnected: {
    dot: "bg-red-500",
    text: "text-red-700 dark:text-red-400",
    label: "Mất kết nối",
  },
  unknown: {
    dot: "bg-gray-400",
    text: "text-gray-600 dark:text-gray-400",
    label: "Chưa xác định",
  },
};

function ConnectionBadge({
  connectionStatus,
  serverName,
  databaseName,
}: {
  connectionStatus: ConnectionStatus;
  serverName?: string;
  databaseName?: string;
}) {
  const variant = getStatusBadgeVariant(connectionStatus.state);
  const style = badgeStyles[variant];
  const server = connectionStatus.serverName ?? serverName;
  const database = connectionStatus.databaseName ?? databaseName;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        style.text,
        variant === "connected" && "border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-950/30",
        variant === "disconnected" && "border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950/30",
        variant === "unknown" && "border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-900/30",
      )}
    >
      <span
        className={cn("h-1.5 w-1.5 rounded-full", style.dot)}
        aria-hidden="true"
      />
      <span>{style.label}</span>
      {variant === "connected" && server && (
        <span className="text-gray-500 dark:text-gray-400">
          · {server}{database ? `/${database}` : ""}
        </span>
      )}
    </span>
  );
}

// ─── Config Panel ────────────────────────────────────────────────────────────

/**
 * Collapsible panel displaying SQL Server connection settings.
 * Auto-collapses when connected/healthy, auto-expands on error/disconnected.
 *
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5
 */
export function ConfigPanel({
  config,
  connectionStatus,
  onConfigChange: _onConfigChange,
}: ConfigPanelProps) {
  const shouldAutoCollapse =
    connectionStatus.state === "connected" || connectionStatus.state === "healthy";
  const shouldAutoExpand =
    connectionStatus.state === "error" || connectionStatus.state === "disconnected";

  const [open, setOpen] = useState(!shouldAutoCollapse);

  // Auto-collapse on connected/healthy, auto-expand on error/disconnected
  useEffect(() => {
    if (shouldAutoCollapse) {
      setOpen(false);
    } else if (shouldAutoExpand) {
      setOpen(true);
    }
  }, [shouldAutoCollapse, shouldAutoExpand]);

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div className="rounded-lg border bg-white dark:bg-gray-950 shadow-sm">
        {/* Header — always visible */}
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className={cn(
              "flex w-full items-center gap-3 px-4 py-3 text-left",
              "hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-500",
              "rounded-lg",
            )}
            aria-label="Cấu hình kết nối"
          >
            {/* Chevron */}
            <ChevronRight
              className={cn(
                "h-4 w-4 shrink-0 text-gray-500 transition-transform duration-200",
                open && "rotate-90",
              )}
              aria-hidden="true"
            />

            {/* Title */}
            <Server className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" />
            <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
              Cấu hình kết nối
            </span>

            {/* Connection badge */}
            <div className="ml-auto">
              <ConnectionBadge
                connectionStatus={connectionStatus}
                serverName={config.server}
                databaseName={config.database}
              />
            </div>
          </button>
        </CollapsibleTrigger>

        {/* Content — connection fields (read-only display) */}
        <CollapsibleContent>
          <div className="border-t px-4 py-3 space-y-2">
            <ConfigField
              label="Máy chủ"
              value={config.server ?? "—"}
              highlight={connectionStatus.errorField === "server"}
            />
            <ConfigField
              label="Cơ sở dữ liệu"
              value={config.database ?? "—"}
              highlight={connectionStatus.errorField === "database"}
            />
            <ConfigField
              label="Tài khoản"
              value={config.user ?? "—"}
              highlight={connectionStatus.errorField === "user"}
            />
            <ConfigField
              label="Mật khẩu"
              value={config.hasPassword ? "••••••••" : "(chưa thiết lập)"}
              highlight={connectionStatus.errorField === "password"}
            />
            <ConfigField
              label="Timeout"
              value={`${config.requestTimeout ?? 120}s`}
            />
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
}

// ─── Config Field (read-only display row) ────────────────────────────────────

function ConfigField({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded px-2 py-1 text-sm",
        highlight && "bg-red-50 ring-1 ring-red-200 dark:bg-red-950/20 dark:ring-red-800",
      )}
    >
      <span className="w-32 shrink-0 text-gray-500 dark:text-gray-400 text-xs font-medium">
        {label}
      </span>
      <span
        className={cn(
          "text-gray-900 dark:text-gray-100",
          highlight && "text-red-700 dark:text-red-400 font-medium",
        )}
      >
        {value}
      </span>
    </div>
  );
}
