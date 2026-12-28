import { useEffect, useState } from "react";

const control =
  "min-h-11 lg:min-h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-[13px] text-ds-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring";
const button =
  control +
  " hover:bg-ds-surface-muted disabled:opacity-50 aria-pressed:bg-ds-accent aria-pressed:text-ds-on-accent";
const link =
  "inline-flex items-center min-h-11 lg:min-h-9 text-ds-accent-strong hover:underline cursor-pointer";
const secondary = "text-xs text-ds-text-secondary";
const groups = {
  operator: "Xử lý lệch",
  payer: "Bên thuê",
  assignment: "Phân công",
  adjustment: "Điểm cộng trừ",
};
const date = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Asia/Ho_Chi_Minh",
});
const day = (value) =>
  Number.isFinite(Date.parse(value)) ? date.format(new Date(value)) : "Chưa rõ ngày";
const num = (value) => value.toLocaleString("vi-VN");
const fold = (s) =>
  s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d");

const decisionLabels = { approved: "Đã duyệt", ignored: "Đã bỏ qua", paused: "Đã tạm dừng" };
function Rule({ item, save, saving }) {
  const { decision, eligible, matches = [] } = item;
  const minimum = decision?.minCount ?? 5;
  const [input, setInput] = useState(String(minimum));
  const [remove, setRemove] = useState(false);
  const [offset, setOffset] = useState(0);
  const approved = decision?.status === "approved";
  const minCount = Number(input);
  const valid = Number.isInteger(minCount) && minCount >= 5 && minCount <= 100;
  const submit = (action) =>
    save({
      id: item.id,
      version: item.version,
      action,
      minCount: action === "approve" ? minCount : minimum,
    });
  if (!eligible && !decision) return null;
  return (
    <>
      {decision && (
        <p className={secondary}>
          {decisionLabels[decision.status]} · {decision.by} · {day(decision.at)}
        </p>
      )}
      {approved && (!eligible || item.count < minimum) && (
        <p className="text-ds-warning-text">
          Chưa đủ bằng chứng. Quy tắc chỉ gợi ý khi có ít nhất {minimum} lần nhất trí và không có
          trường hợp trái chiều.
        </p>
      )}
      {approved && matches.length > 0 && (
        <div>
          <p className="font-semibold">{num(item.matchCount)} tờ mới phù hợp</p>
          <p className={secondary}>
            Mở tờ ở thẻ mới và kiểm tra trước khi xác nhận lựa chọn {item.choice}.
          </p>
          <ul>
            {matches.slice(offset, offset + 10).map((match) => (
              <li key={match.href}>
                <a href={match.href} target="_blank" rel="noopener noreferrer" className={link}>
                  Mở tờ {match.no} · {day(match.day)}
                </a>
              </li>
            ))}
          </ul>
          {matches.length > 10 && (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                className={button}
                disabled={offset === 0}
                onClick={() => setOffset(offset - 10)}
              >
                Nhóm tờ trước
              </button>
              <span>
                {offset / 10 + 1}/{Math.ceil(matches.length / 10)}
              </span>
              <button
                type="button"
                className={button}
                disabled={offset + 10 >= matches.length}
                onClick={() => setOffset(offset + 10)}
              >
                Nhóm tờ sau
              </button>
            </div>
          )}
        </div>
      )}
      {remove ? (
        <div role="group" aria-label="Xác nhận xóa quyết định">
          <p>Xóa quyết định này? Lịch sử nghiệp vụ vẫn được giữ.</p>
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              className={button}
              disabled={saving}
              onClick={() => setRemove(false)}
            >
              Hủy
            </button>
            <button
              type="button"
              className={button}
              disabled={saving}
              onClick={() => submit("delete")}
            >
              Xác nhận xóa
            </button>
          </div>
        </div>
      ) : (
        <>
          {eligible && (
            <>
              <label className="flex items-center gap-2">
                Số lần tối thiểu
                <input
                  name="minCount"
                  type="number"
                  inputMode="numeric"
                  min={5}
                  max={100}
                  value={input}
                  aria-invalid={!valid}
                  onChange={(e) => setInput(e.target.value)}
                  className={control + " w-20"}
                />
              </label>
              {!valid && <p className="text-ds-destructive-text">Nhập số nguyên từ 5 đến 100.</p>}
            </>
          )}
          <div className="flex flex-wrap gap-1">
            {eligible && (!approved || minCount !== minimum) && (
              <button
                type="button"
                className={button}
                disabled={saving || !valid}
                onClick={() => submit("approve")}
              >
                {approved ? "Lưu ngưỡng" : "Duyệt gợi ý"}
              </button>
            )}
            {!decision && (
              <button
                type="button"
                className={button}
                disabled={saving}
                onClick={() => submit("ignore")}
              >
                Bỏ qua
              </button>
            )}
            {approved && (
              <button
                type="button"
                className={button}
                disabled={saving}
                onClick={() => submit("pause")}
              >
                Tạm dừng
              </button>
            )}
            {decision && (
              <button
                type="button"
                className={button}
                disabled={saving}
                onClick={() => setRemove(true)}
              >
                Xóa quyết định
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}

function RecordRow({ item, ...ruleProps }) {
  return (
    <li className="grid min-w-0 gap-1 py-2">
      <strong className="font-semibold">{item.title}</strong>
      <span className={secondary}>
        {groups[item.kind]}
        {item.mst && " · MST " + item.mst}
      </span>
      <p>{item.context}</p>
      {item.total > 0 ? (
        <p>
          {item.choice} · {num(item.count)}/{num(item.total)} lần (
          {(item.count / item.total).toLocaleString("vi-VN", {
            style: "percent",
            maximumFractionDigits: 1,
          })}
          )
        </p>
      ) : (
        <p>{item.choice} · Không có mẫu trong kỳ này.</p>
      )}
      {!!item.examples?.length && (
        <details>
          <summary className="min-h-11 cursor-pointer py-2 text-ds-accent-strong hover:underline lg:min-h-9">
            Xem bằng chứng
          </summary>
          <ul className={secondary}>
            {item.examples.map((example, index) => (
              <li key={index}>
                {day(example.day)} · {example.label}
              </li>
            ))}
          </ul>
        </details>
      )}
      <Rule item={item} {...ruleProps} />
    </li>
  );
}

function History({ patterns, suggestions, ...ruleProps }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [page, setPage] = useState(0);
  const search = fold(query);
  const rows = patterns.filter(
    (p) =>
      (!suggestions || p.decision) &&
      (!kind || p.kind === kind) &&
      (!search || fold([p.mst, p.title, p.choice, p.context].join(" ")).includes(search)),
  );
  if (suggestions) rows.sort((a, b) => b.matchCount - a.matchCount);
  const pages = Math.ceil(rows.length / 8);
  if (suggestions && !patterns.some((item) => item.decision))
    return <p>Chưa có quyết định. Mở Lịch sử để xem bằng chứng và duyệt gợi ý.</p>;
  return (
    <>
      <div className="flex gap-1">
        <input
          type="search"
          name="historySearch"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
          aria-label="Tìm kinh nghiệm"
          placeholder="Tìm MST, tên, cách xử lý…"
          className={control + " min-w-0 flex-1"}
        />
        <select
          name="kind"
          aria-label="Loại nghiệp vụ"
          value={kind}
          className={control + " max-w-[45%]"}
          onChange={(e) => {
            setKind(e.target.value);
            setPage(0);
          }}
        >
          <option value="">Mọi nghiệp vụ</option>
          {Object.entries(groups).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <p className={secondary}>
        Chỉ duyệt khi có ít nhất 5 lần nhất trí về bên thuê hoặc xử lý lệch ECUS có đủ dấu vết ba
        công đoạn. Tờ mới vẫn cần bạn xác nhận trên trang Tờ khai.
      </p>
      {!rows.length && (
        <p>
          {patterns.length
            ? "Không có kết quả. Thử đổi từ khóa hoặc loại nghiệp vụ."
            : "Chưa có lịch sử phù hợp trong kỳ này."}
        </p>
      )}
      {pages > 1 && (
        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            className={button}
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            Trang trước
          </button>
          <span>
            {page + 1}/{pages}
          </span>
          <button
            type="button"
            className={button}
            disabled={page + 1 >= pages}
            onClick={() => setPage(page + 1)}
          >
            Trang sau
          </button>
        </div>
      )}
      <ul className="divide-y divide-ds-border-subtle">
        {rows.slice(page * 8, (page + 1) * 8).map((item) => (
          <RecordRow key={item.id} item={item} {...ruleProps} />
        ))}
      </ul>
    </>
  );
}

function Trends({ trends, guidance, api, configured, onNavigate }) {
  const [analysis, setAnalysis] = useState(null);
  const explain = async () => {
    setAnalysis({ loading: true });
    try {
      setAnalysis(await api.explainTrends());
    } catch (error) {
      setAnalysis({
        error: error?.message || "Chưa lấy được phân tích. Hãy xem xu hướng nội bộ hoặc thử lại.",
      });
    }
  };
  if (!trends.length) return <p>Chưa đủ dữ liệu để so sánh.</p>;
  return (
    <>
      <ul className="divide-y divide-ds-border-subtle">
        {trends.map((trend, index) => (
          <li key={index} className="py-2">
            <strong className="font-semibold">{trend.title}</strong>
            {trend.level === "warning" && (
              <span className="ml-2 text-xs text-ds-warning-text">Cần kiểm tra</span>
            )}
            <p>{trend.detail}</p>
            {trend.href && (
              <a href={trend.href} onClick={onNavigate} className={link}>
                {trend.href.includes("payers=1") ? "Xem tờ chờ của tất cả các kỳ" : "Xem dữ liệu"}
              </a>
            )}
          </li>
        ))}
      </ul>
      {guidance && !analysis?.text && <p className={secondary}>{guidance}</p>}
      {configured && (
        <>
          <p className={secondary}>
            Khi bạn nhờ AI phân tích, nhà cung cấp chỉ nhận số liệu tổng hợp đã ẩn danh.
          </p>
          <button type="button" disabled={analysis?.loading} onClick={explain} className={button}>
            {analysis?.loading ? "Đang phân tích…" : "Nhờ AI phân tích"}
          </button>
          {analysis?.error && <p role="alert">{analysis.error}</p>}
          {analysis?.text && (
            <div>
              <strong>{analysis.external ? "Nhận xét tham khảo của AI" : "Nhận xét nội bộ"}</strong>
              <p className="whitespace-pre-wrap">{analysis.text}</p>
            </div>
          )}
        </>
      )}
    </>
  );
}

export default function LearningPanel({ api, configured, initialTab = "history", onNavigate }) {
  const [tab, setTab] = useState(initialTab);
  const [version, setVersion] = useState(0);
  const [state, setState] = useState({ loading: true });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [saveError, setSaveError] = useState("");
  const save = async (payload) => {
    setSaving(true);
    setNotice("");
    setSaveError("");
    try {
      await api.decidePattern(payload);
      setNotice(payload.action === "delete" ? "Đã xóa quyết định." : "Đã lưu quyết định.");
      setVersion((v) => v + 1);
    } catch (error) {
      setSaveError(error?.message || "Không lưu được quyết định. Hãy tải lại.");
    } finally {
      setSaving(false);
    }
  };
  useEffect(() => {
    let active = true;
    setState({ loading: true });
    api.learning().then(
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
  const { data, error, loading } = state;
  const matches = data?.patterns.reduce((n, item) => n + (item.matchCount || 0), 0);
  return (
    <section
      aria-label="Kinh nghiệm vận hành"
      aria-busy={loading}
      className="grid min-w-0 gap-2 pt-2 tabular-nums [overflow-wrap:anywhere]"
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        {loading && <p>Đang đọc lịch sử…</p>}
        {data && tab !== "trends" && (
          <span className={secondary}>
            {day(data.from)} – {day(data.to)}
          </span>
        )}
        {error && <p role="alert">Chưa tải được lịch sử. Hãy thử tải lại.</p>}
        <button
          type="button"
          disabled={loading || saving}
          className={link}
          onClick={() => {
            setSaveError("");
            setNotice("");
            setVersion((v) => v + 1);
          }}
        >
          Tải lại
        </button>
      </div>
      {(saving || notice) && <p role="status">{saving ? "Đang lưu…" : notice}</p>}
      {saveError && <p role="alert">{saveError}</p>}
      {data && (
        <>
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              className={button}
              aria-pressed={tab === "history"}
              onClick={() => setTab("history")}
            >
              Lịch sử
            </button>
            <button
              type="button"
              className={button}
              aria-pressed={tab === "trends"}
              onClick={() => setTab("trends")}
            >
              Xu hướng
            </button>
            <button
              type="button"
              className={button}
              aria-pressed={tab === "suggestions"}
              onClick={() => setTab("suggestions")}
            >
              Gợi ý{matches ? " (" + num(matches) + ")" : ""}
            </button>
          </div>
          {tab !== "trends" && (
            <History
              key={tab}
              patterns={data.patterns}
              suggestions={tab === "suggestions"}
              save={save}
              saving={saving}
            />
          )}
          {tab === "trends" && (
            <Trends
              trends={data.trends}
              guidance={data.guidance}
              configured={configured}
              api={api}
              onNavigate={onNavigate}
            />
          )}
        </>
      )}
    </section>
  );
}
