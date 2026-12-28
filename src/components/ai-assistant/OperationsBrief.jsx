import { useEffect, useState } from "react";
import { CircleAlert, CircleCheck, CircleHelp, Info, RefreshCw } from "lucide-react";

const levels = {
  warning: [CircleAlert, "Cần xem", "text-ds-warning-text"],
  error: [CircleAlert, "Có lỗi", "text-ds-destructive-text"],
  info: [Info, "Thông tin", "text-ds-text-secondary"],
  ok: [CircleCheck, "Bình thường", "text-ds-success-text"],
  unknown: [CircleHelp, "Chưa xác định", "text-ds-text-secondary"],
};
const time = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export default function OperationsBrief({ api, onNavigate }) {
  const [state, setState] = useState({ loading: true });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setState({ loading: true });
    api.operations().then(
      (data) => {
        if (active) setState({ data });
      },
      () => {
        if (active) setState({ error: true });
      },
    );
    return () => {
      active = false;
    };
  }, [api, version]);
  const { loading, data, error } = state;
  return (
    <section aria-label="Tình trạng vận hành" aria-busy={loading}>
      <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-ds-text-secondary">
        {data && <span>Kiểm tra lúc {time.format(new Date(data.checkedAt))}</span>}
        {loading && <span>Đang đọc dữ liệu vận hành…</span>}
        {error && <span role="alert">Chưa tải được bản tin vận hành.</span>}
        <button
          type="button"
          className="inline-flex min-h-9 items-center gap-1 font-medium text-ds-accent-strong hover:underline"
          disabled={loading}
          onClick={() => setVersion((v) => v + 1)}
        >
          <RefreshCw size={14} aria-hidden="true" /> Tải lại
        </button>
      </div>
      {data?.items.length === 0 && <p>Chưa có nguồn vận hành thuộc quyền xem của bạn.</p>}
      <ul className="divide-y divide-ds-border-subtle">
        {data?.items.map((item) => {
          const [Icon, label, color] = levels[item.level] || levels.unknown;
          return (
            <li key={item.id} className="grid gap-1 py-2">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <strong className="font-semibold">{item.title}</strong>
                <span className={"inline-flex items-center gap-1 text-xs " + color}>
                  <Icon size={14} aria-hidden="true" />
                  {label}
                </span>
              </div>
              <p className="text-ds-text-secondary">{item.detail}</p>
              <a
                className="inline-flex min-h-8 items-center justify-self-start font-medium text-ds-accent-strong hover:underline"
                href={item.href}
                onClick={onNavigate}
              >
                {item.action}
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
