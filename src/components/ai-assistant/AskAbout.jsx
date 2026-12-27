import { createContext, useContext, useState } from "react";
import { Sparkles } from "lucide-react";
import { assistantApi } from "./assistantApi.js";

const Access = createContext(null);
export function AssistantAccess({ account, children }) {
  return (
    <Access.Provider value={account?.permissions?.aiUse && !account.viewAs ? account : null}>
      {children}
    </Access.Provider>
  );
}
const button =
  "inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-ds-accent-strong hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring disabled:opacity-50 max-lg:min-h-11";
const questions = {
  mst: "Ai phụ trách và ai truyền trong 90 ngày qua?",
  declaration: "Điểm và người được ghi nhận dựa vào đâu?",
  slip: "Phiếu này đã được tính điểm chưa?",
  rule: "Bộ quy tắc đã lưu áp dụng thế nào?",
};

export function AskAbout({ kind, id, api = assistantApi }) {
  const actor = useContext(Access);
  if (!actor || !id) return null;
  return (
    <Evidence
      key={JSON.stringify([actor.username, actor.role, actor.memberName, actor.teamName, kind, id])}
      admin={actor.role === "admin"}
      api={api}
      kind={kind}
      id={String(id)}
    />
  );
}
function Evidence({ kind, id, api, admin }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [day, setDay] = useState("");
  const [question, setQuestion] = useState("");
  const ask = async (kindToRead, label, agency) => {
    setQuestion(label);
    setBusy(true);
    setData(null);
    setError("");
    try {
      setData(await api.evidence({ kind: kindToRead, id, ...(day ? { day } : {}), ...(agency ? { agency } : {}) }));
    } catch (e) {
      setError(e?.message || "Không đọc được hồ sơ. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  };
  const current = () => ask(kind, questions[kind]);
  return (
    <div className="my-1 min-w-0 text-sm">
      <button
        type="button"
        className={button}
        aria-expanded={open}
        onClick={() => {
          if (!open && !busy) current();
          setOpen(!open);
        }}
      >
        <Sparkles size={16} aria-hidden="true" />
        Hỏi trợ lý
      </button>
      {open ? (
        <div className="grid min-w-0 gap-2 border-l-2 border-ds-accent bg-ds-surface-muted px-3 py-2 text-ds-text-secondary">
          <div aria-live="polite" className="grid min-w-0 gap-1.5 [overflow-wrap:anywhere]">
            <strong className="text-ds-text-primary">{question}</strong>
            {busy ? <p>Đang đối chiếu hồ sơ…</p> : null}
            {error ? (
              <p role="alert" className="text-ds-destructive-text">
                {error}
              </p>
            ) : null}
            {data?.lines?.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
            {data ? <p className="text-xs text-ds-text-muted">Nguồn nội bộ — {data.source}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {kind === "mst" || kind === "rule" ? (
              <label className="flex flex-wrap items-center gap-2">
                Ngày xem
                <input
                  type="date"
                  lang="vi"
                  className="min-h-9 rounded border border-ds-border-strong bg-ds-surface-card px-1"
                  value={day}
                  disabled={busy}
                  onChange={(e) => {
                    setDay(e.target.value);
                    setData(null);
                    setQuestion(questions[kind]);
                  }}
                />
              </label>
            ) : null}
            <button type="button" className={button} disabled={busy} onClick={current}>
              Đối chiếu lại
            </button>
            {data?.agencies?.map((a) => (
              <button
                key={a.taxCode}
                className={button}
                type="button"
                onClick={() => ask("mst", "Nếu chọn " + a.name + ", tờ nào cần đối chiếu?", a.taxCode)}
              >
                Nếu chọn {a.name}
              </button>
            ))}
            {admin && kind === "mst" ? (
              <button
                type="button"
                className={button}
                disabled={busy}
                onClick={() => ask("review", "MST nào có nhiều người truyền?")}
              >
                Xem các MST cần rà soát
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
