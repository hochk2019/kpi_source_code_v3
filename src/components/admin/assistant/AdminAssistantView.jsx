// Quản trị → Trợ lý AI (spec ai-assistant, mockup tình huống 5): kết nối AI xếp thứ tự và tự chuyển,
// giới hạn chi phí, cách duyệt điều trợ lý học, danh sách điều đã học và lượt dùng theo người.
// Khoá API chỉ đi một chiều lên máy chủ (được mã hoá ở đó) — màn hình không bao giờ nhận lại khoá.

import { useCallback, useEffect, useState } from "react";

import { assistantApi } from "@/components/ai-assistant/assistantApi.js";
import { AI_PRESETS } from "@/components/ai-assistant/assistantModel.js";
import { useAppDialog } from "@/hooks/useAppDialog";
import { toast } from "@/shared/toast.js";

const intFormat = new Intl.NumberFormat("vi-VN");
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring";
const CARD = "min-w-0 rounded-[var(--ds-radius-lg,10px)] border border-ds-border-subtle bg-ds-surface-card px-4 py-3";
const BUTTON = `inline-flex min-h-9 items-center rounded-md border border-ds-border-strong bg-ds-surface-card px-3 text-sm text-ds-text-primary transition-colors duration-150 hover:bg-ds-surface-muted disabled:opacity-50 ${FOCUS}`;
const PRIMARY = `inline-flex min-h-9 items-center rounded-md bg-ds-accent px-3 text-sm font-semibold text-ds-on-accent transition-colors duration-150 hover:bg-ds-accent-strong disabled:opacity-50 ${FOCUS}`;
const INPUT = `min-h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-2.5 text-sm text-ds-text-primary placeholder:text-ds-text-muted ${FOCUS}`;
const LABEL = "grid gap-1 text-[13px] text-ds-text-secondary";
const STATUS_LABEL = { pending: "Chờ duyệt", approved: "Đang dùng", rejected: "Không dùng" };
const STATUS_TONE = { pending: "bg-ds-warning-soft text-ds-warning-text", approved: "bg-ds-success-soft text-ds-success-text", rejected: "bg-ds-surface-muted text-ds-text-muted" };
const EMPTY_FORM = { id: "", preset: "gemini", name: "", baseUrl: "", model: "", apiKey: "", enabled: true, sortOrder: "" };

/** @param {{ api?: any, [key: string]: any }} props — `api` chỉ để test tiêm; trang Quản trị truyền các prop chung của nó. */
export default function AdminAssistantView(props) {
  const api = props?.api ?? assistantApi;
  const { confirm } = useAppDialog();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState(null);
  const [models, setModels] = useState([]);
  const [busy, setBusy] = useState("");
  const [settings, setSettings] = useState(null);
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    try {
      const next = await api.admin();
      setData(next);
      setSettings(next.settings);
      setError("");
    } catch (apiError) {
      setError(apiError?.message || "Không tải được cài đặt trợ lý.");
    }
  }, [api]);
  useEffect(() => {
    load();
  }, [load]);

  const run = async (key, action, successMessage) => {
    setBusy(key);
    try {
      const result = await action();
      if (successMessage) toast.success(typeof successMessage === "function" ? successMessage(result) : successMessage, { prefix: false });
      return result;
    } catch (apiError) {
      toast.error(apiError?.message || "Không làm được việc này.", { prefix: false });
      return null;
    } finally {
      setBusy("");
    }
  };

  const openForm = (connection) => {
    setModels([]);
    if (connection) setForm({ ...EMPTY_FORM, ...connection, preset: "custom", apiKey: "", sortOrder: String(connection.sortOrder) });
    else {
      const preset = AI_PRESETS[0];
      setForm({ ...EMPTY_FORM, name: preset.label, baseUrl: preset.baseUrl });
    }
  };
  const pickPreset = (id) => {
    const preset = AI_PRESETS.find((item) => item.id === id) ?? AI_PRESETS[0];
    setModels([]);
    setForm((current) => ({ ...current, preset: id, name: id === "custom" ? current.name : preset.label, baseUrl: preset.baseUrl || current.baseUrl }));
  };
  const connectionBody = () => ({
    ...(form.id ? { id: form.id } : {}),
    name: form.name, baseUrl: form.baseUrl, model: form.model, enabled: form.enabled,
    ...(form.apiKey ? { apiKey: form.apiKey } : {}),
    ...(form.sortOrder !== "" ? { sortOrder: Number(form.sortOrder) } : {}),
  });
  const saveConnection = async (event) => {
    event.preventDefault();
    const saved = await run("save-connection", () => api.saveConnection(connectionBody()), "Đã lưu kết nối.");
    if (saved) {
      setForm(null);
      load();
    }
  };
  const loadModels = async () => {
    const result = await run("models", () => api.models(connectionBody()));
    if (result) {
      setModels(result.models ?? []);
      if (!(result.models ?? []).length) toast.error("Bên cung cấp không trả danh sách mô hình. Hãy gõ tên mô hình bằng tay.", { prefix: false });
    }
  };
  const testConnection = (connection) =>
    run(`test-${connection.id}`, () => api.testConnection({ id: connection.id }), (result) => `Kết nối tốt: trả lời sau ${intFormat.format(Math.round(result.ms / 100) / 10)} giây.`);
  const removeConnection = async (connection) => {
    if (!(await confirm(`Xoá kết nối "${connection.name}"? Khoá đã lưu của kết nối này cũng bị xoá.`, { confirmLabel: "Xoá kết nối" }))) return;
    if (await run(`delete-${connection.id}`, () => api.deleteConnection(connection.id), "Đã xoá kết nối.")) load();
  };
  const saveSettings = async (event) => {
    event.preventDefault();
    const saved = await run("settings", () => api.saveSettings(settings), "Đã lưu cài đặt.");
    if (saved) {
      window.dispatchEvent(new CustomEvent("kpi:assistant-default", {
        detail: { externalDefault: saved.settings.externalDefault !== false },
      }));
      load();
    }
  };
  const review = async (learning, patch, message) => {
    if (await run(`learning-${learning.id}`, () => api.reviewLearning(learning.id, patch), message)) {
      setEditing(null);
      load();
    }
  };
  const removeLearning = async (learning) => {
    if (!(await confirm("Xoá mục này? Trợ lý sẽ quên hẳn điều này.", { confirmLabel: "Xoá" }))) return;
    if (await run(`learning-${learning.id}`, () => api.deleteLearning(learning.id), "Đã xoá.")) load();
  };

  if (error) return <p className="text-sm text-ds-destructive-text">{error}</p>;
  if (!data || !settings) return <p className="text-sm text-ds-text-muted">Đang tải…</p>;

  const budget = Number(settings.monthlyTokenBudget) || 0;
  const used = data.usage?.monthTokens ?? 0;
  const pendingCount = data.learnings.filter((item) => item.status === "pending").length;
  const preset = form ? AI_PRESETS.find((item) => item.id === form.preset) : null;

  const renderLearnings = (kind, title, empty) => {
    const items = data.learnings.filter((item) => item.kind === kind);
    return (
      <section className={CARD} aria-label={title}>
        <h3 className="text-sm font-semibold text-ds-text-primary">{title}</h3>
        {items.length === 0 ? <p className="mt-1 text-[13px] text-ds-text-muted">{empty}</p> : (
          <ul className="mt-2 grid gap-2">
            {items.map((item) => (
              <li key={item.id} className="grid gap-1.5 border-t border-ds-border-subtle pt-2 first:border-t-0 first:pt-0">
                <div className="flex flex-wrap items-center gap-2">
                  {item.title ? <strong className="text-sm text-ds-text-primary">{item.title}</strong> : null}
                  <span className={`rounded px-1.5 text-xs leading-5 ${STATUS_TONE[item.status]}`}>{STATUS_LABEL[item.status]}</span>
                  <span className="text-xs text-ds-text-muted">
                    {`do ${item.createdBy} dạy`}{kind === "skill" ? ` · dùng ${intFormat.format(item.uses)} lần, ${intFormat.format(item.helpful)} lần hữu ích` : ""}
                  </span>
                </div>
                {editing?.id === item.id ? (
                  <textarea
                    aria-label="Nội dung"
                    rows={kind === "skill" ? 5 : 2}
                    value={editing.body}
                    onChange={(event) => setEditing({ ...editing, body: event.target.value })}
                    className={`${INPUT} py-1.5`}
                  />
                ) : <p className="whitespace-pre-line text-[13px] text-ds-text-secondary">{item.body}</p>}
                <div className="flex flex-wrap gap-2">
                  {editing?.id === item.id ? (
                    <>
                      <button type="button" className={PRIMARY} onClick={() => review(item, { body: editing.body }, "Đã lưu nội dung.")}>Lưu nội dung</button>
                      <button type="button" className={BUTTON} onClick={() => setEditing(null)}>Thôi</button>
                    </>
                  ) : (
                    <>
                      {item.status !== "approved" ? <button type="button" className={PRIMARY} onClick={() => review(item, { status: "approved" }, "Đã duyệt: trợ lý áp dụng từ câu hỏi tiếp theo.")}>Duyệt</button> : null}
                      {item.status !== "rejected" ? <button type="button" className={BUTTON} onClick={() => review(item, { status: "rejected" }, "Đã tắt mục này.")}>Không dùng</button> : null}
                      <button type="button" className={BUTTON} onClick={() => setEditing({ id: item.id, body: item.body })}>Sửa</button>
                      <button type="button" className={BUTTON} onClick={() => removeLearning(item)}>Xoá</button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  };

  return (
    <div className="grid min-w-0 gap-3" data-testid="admin-assistant-view">
      <div className="grid gap-3 xl:grid-cols-2">
        <section className={CARD} aria-label="Kết nối AI">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ds-text-primary">Kết nối AI</h3>
            <button type="button" className={BUTTON} onClick={() => openForm(null)}>Thêm kết nối</button>
          </div>
          <p className="mt-1 text-[13px] text-ds-text-muted">Trợ lý thử lần lượt từ trên xuống; kết nối nào lỗi hoặc hết lượt thì tự chuyển sang kết nối kế tiếp.</p>
          {data.connections.length === 0 ? (
            <p className="mt-2 text-[13px] text-ds-warning-text">Chưa có kết nối nào nên trợ lý chưa trả lời được. Bấm "Thêm kết nối", chọn nhà cung cấp và dán khoá API.</p>
          ) : (
            <ul className="mt-2 grid gap-2">
              {data.connections.map((connection, index) => (
                <li key={connection.id} className="grid gap-1.5 border-t border-ds-border-subtle pt-2 first:border-t-0 first:pt-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="text-sm text-ds-text-primary">
                      <span className="tabular-nums text-ds-text-muted">{`${index + 1}. `}</span><strong>{connection.name}</strong>
                      {!connection.enabled ? <span className="ml-2 rounded bg-ds-surface-muted px-1.5 text-xs leading-5 text-ds-text-muted">Đang tắt</span> : null}
                    </p>
                    <p className="truncate text-xs text-ds-text-muted" title={connection.baseUrl}>{`${connection.baseUrl} · ${connection.model} · ${connection.hasKey ? "khoá đã lưu (ẩn)" : "không dùng khoá"}`}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={BUTTON} disabled={busy === `test-${connection.id}`} onClick={() => testConnection(connection)}>{busy === `test-${connection.id}` ? "Đang thử…" : "Thử"}</button>
                    <button type="button" className={BUTTON} onClick={() => openForm(connection)}>Sửa</button>
                    <button type="button" className={BUTTON} onClick={() => removeConnection(connection)}>Xoá</button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {form ? (
            <form className="mt-3 grid gap-2.5 border-t border-ds-border-subtle pt-3" onSubmit={saveConnection} aria-label={form.id ? "Sửa kết nối" : "Thêm kết nối"}>
              {!form.id ? (
                <label className={LABEL}>Nhà cung cấp
                  <select className={INPUT} value={form.preset} onChange={(event) => pickPreset(event.target.value)}>
                    {AI_PRESETS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select>
                </label>
              ) : null}
              <label className={LABEL}>Tên kết nối
                <input className={INPUT} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
              </label>
              <label className={LABEL}>Địa chỉ API
                <input className={INPUT} value={form.baseUrl} onChange={(event) => setForm({ ...form, baseUrl: event.target.value })} placeholder="https://…/v1" required />
              </label>
              <label className={LABEL}>Khoá API
                <input className={INPUT} type="password" autoComplete="off" value={form.apiKey} onChange={(event) => setForm({ ...form, apiKey: event.target.value })} placeholder={form.id && form.hasKey ? "Để trống để giữ khoá đã lưu" : "Dán khoá vào đây"} />
                {preset?.keyHint ? <span className="text-xs text-ds-text-muted">{preset.keyHint}</span> : null}
              </label>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <label className={LABEL}>Tên mô hình
                  <input className={INPUT} list="ai-model-options" value={form.model} onChange={(event) => setForm({ ...form, model: event.target.value })} placeholder="Bấm Tải danh sách mô hình rồi chọn" required />
                  <datalist id="ai-model-options">{models.map((model) => <option key={model} value={model} />)}</datalist>
                </label>
                <button type="button" className={BUTTON} disabled={busy === "models" || !form.baseUrl} onClick={loadModels}>{busy === "models" ? "Đang tải…" : "Tải danh sách mô hình"}</button>
              </div>
              {models.length ? <p className="text-xs text-ds-text-muted">{`Có ${intFormat.format(models.length)} mô hình. Gõ vài chữ vào ô tên mô hình để chọn. Nên chọn mô hình có hỗ trợ "gọi công cụ" (tool calling).`}</p> : null}
              <div className="grid gap-2 sm:grid-cols-2">
                <label className={LABEL}>Thứ tự thử (số nhỏ thử trước)
                  <input className={INPUT} type="number" min="0" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: event.target.value })} />
                </label>
                <label className="flex items-center gap-2 self-end pb-2 text-[13px] text-ds-text-secondary">
                  <input type="checkbox" checked={form.enabled} onChange={(event) => setForm({ ...form, enabled: event.target.checked })} />Đang bật
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={PRIMARY} disabled={busy === "save-connection"}>{busy === "save-connection" ? "Đang lưu…" : "Lưu kết nối"}</button>
                <button type="button" className={BUTTON} onClick={() => setForm(null)}>Thôi</button>
              </div>
            </form>
          ) : null}
        </section>

        <form className={`${CARD} grid content-start gap-2.5`} onSubmit={saveSettings} aria-label="Giới hạn và cách học">
          <h3 className="text-sm font-semibold text-ds-text-primary">Giới hạn và cách học</h3>
          <p className="text-[13px] text-ds-text-muted">
            {`Tháng này đã dùng ${intFormat.format(used)} lượt chữ${budget > 0 ? ` trên ${intFormat.format(budget)} (${intFormat.format(Math.round((used / budget) * 100))}%)` : ""}. Ai được dùng trợ lý: bật quyền "Dùng trợ lý AI" trong Quản trị → Tài khoản.`}
          </p>
          <label className="flex items-start gap-2 text-sm text-ds-text-primary">
            <input type="checkbox" className="mt-1" checked={settings.externalDefault !== false}
              onChange={(event) => setSettings({ ...settings, externalDefault: event.target.checked })} />
            <span>Bật kết nối AI mặc định
              <span className="block text-[13px] text-ds-text-muted">
                Áp dụng cho người có quyền dùng trợ lý và chưa chọn bật hoặc tắt riêng.
              </span>
            </span>
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className={LABEL}>Ngân sách mỗi tháng (lượt chữ, 0 = không giới hạn)
              <input className={INPUT} type="number" min="0" value={settings.monthlyTokenBudget} onChange={(event) => setSettings({ ...settings, monthlyTokenBudget: Number(event.target.value) })} />
            </label>
            <label className={LABEL}>Số câu hỏi mỗi người mỗi ngày (0 = không giới hạn)
              <input className={INPUT} type="number" min="0" value={settings.dailyQuestionLimit} onChange={(event) => setSettings({ ...settings, dailyQuestionLimit: Number(event.target.value) })} />
            </label>
          </div>
          <fieldset className="grid gap-1.5">
            <legend className="text-[13px] text-ds-text-secondary">Điều trợ lý học được</legend>
            <label className="flex items-start gap-2 text-sm text-ds-text-primary">
              <input type="radio" name="learningApproval" className="mt-1" checked={settings.learningApproval === "admin"} onChange={() => setSettings({ ...settings, learningApproval: "admin" })} />
              <span>Chờ quản trị viên duyệt<span className="block text-xs text-ds-text-muted">An toàn hơn: không ai dạy sai được cho trợ lý.</span></span>
            </label>
            <label className="flex items-start gap-2 text-sm text-ds-text-primary">
              <input type="radio" name="learningApproval" className="mt-1" checked={settings.learningApproval === "auto"} onChange={() => setSettings({ ...settings, learningApproval: "auto" })} />
              <span>Tự duyệt, dùng ngay<span className="block text-xs text-ds-text-muted">Nhanh hơn: trợ lý áp dụng liền; quản trị viên vẫn sửa hoặc tắt được ở bên dưới.</span></span>
            </label>
          </fieldset>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-sm text-ds-text-primary">
              <input type="checkbox" checked={settings.briefingEnabled} onChange={(event) => setSettings({ ...settings, briefingEnabled: event.target.checked })} />Tự tạo bản tin sáng
            </label>
            <label className={LABEL}>Tạo từ mấy giờ (0–23)
              <input className={INPUT} type="number" min="0" max="23" value={settings.briefingHour} onChange={(event) => setSettings({ ...settings, briefingHour: Number(event.target.value) })} />
            </label>
          </div>
          <div><button type="submit" className={PRIMARY} disabled={busy === "settings"}>{busy === "settings" ? "Đang lưu…" : "Lưu cài đặt"}</button></div>
        </form>
      </div>

      {pendingCount > 0 ? <p className="text-[13px] text-ds-warning-text">{`Có ${intFormat.format(pendingCount)} điều trợ lý vừa học đang chờ duyệt.`}</p> : null}
      <div className="grid gap-3 xl:grid-cols-2">
        {renderLearnings("note", "Sổ tay của trợ lý", "Chưa có gì. Khi ai đó sửa hoặc dặn trợ lý một điều, nó sẽ hiện ở đây.")}
        {renderLearnings("skill", "Cách làm đã học", "Chưa có. Khi trợ lý làm tốt một việc nhiều bước và được nhờ lưu lại, cách làm sẽ hiện ở đây.")}
      </div>

      <section className={CARD} aria-label="Lượt dùng tháng này">
        <h3 className="text-sm font-semibold text-ds-text-primary">Lượt dùng tháng này</h3>
        {(data.usage?.byUser ?? []).length === 0 ? <p className="mt-1 text-[13px] text-ds-text-muted">Chưa ai dùng trợ lý trong tháng này.</p> : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[20rem] text-sm">
              <thead><tr className="text-left text-xs text-ds-text-muted"><th className="py-1 font-medium">Tài khoản</th><th className="py-1 text-right font-medium">Câu hỏi</th><th className="py-1 text-right font-medium">Lượt chữ</th></tr></thead>
              <tbody>
                {data.usage.byUser.map((row) => (
                  <tr key={row.username} className="border-t border-ds-border-subtle"><td className="py-1.5">{row.username}</td><td className="py-1.5 text-right tabular-nums">{intFormat.format(row.questions)}</td><td className="py-1.5 text-right tabular-nums">{intFormat.format(row.tokens)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
