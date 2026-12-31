// Trợ lý AI dạng pop-up (spec ai-assistant, mockup.html). Nút nằm trên thanh đầu trang cạnh chuông
// thông báo — góc dưới phải của các trang bảng là chỗ phân trang nên không đặt nút nổi ở đó. Khung trò
// chuyện mở ở góc dưới phải (điện thoại: toàn màn hình). Chỉ hiện khi máy chủ báo tài khoản có quyền dùng.

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Plus, Send, Sparkles, X } from "lucide-react";

import { assistantApi } from "./assistantApi.js";
import OperationsBrief from "./OperationsBrief.jsx";
import LearningPanel from "./LearningPanel.jsx";
import { asksAboutOperations, describePage, parseAssistantText } from "./assistantModel.js";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring";
const LINK = `rounded text-[13px] text-ds-accent underline underline-offset-2 ${FOCUS}`;
const SMALL_BUTTON = `inline-flex min-h-8 items-center gap-1 rounded-md border border-ds-border-strong bg-ds-surface-card px-2.5 text-[13px] text-ds-text-primary transition-colors duration-150 hover:bg-ds-surface-muted disabled:opacity-50 ${FOCUS}`;
const PRIMARY_BUTTON = `inline-flex min-h-8 items-center gap-1 rounded-md bg-ds-accent px-2.5 text-[13px] font-semibold text-ds-on-accent transition-colors duration-150 hover:bg-ds-accent-strong disabled:opacity-50 ${FOCUS}`;
const STORAGE_KEY = "kpi_assistant_state_v1";
const SUGGESTIONS = ["Ai dẫn đầu KPI hôm nay?", "Còn tờ khai nào chưa gán nhân viên?", "Kỳ đang xem khách nào giảm mạnh nhất?"];
const SCOPED_SUGGESTIONS = ["Tổng quan KPI hôm nay", "Có bao nhiêu phiếu điểm?", "Xem điểm KPI ở đâu?"];
const LEARNING_STATUS = { pending: "Chờ quản trị viên duyệt", approved: "Đã áp dụng", rejected: "Không dùng" };
const dmy = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso || "") ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");

function learningQuestion(input) {
  const text = input.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replaceAll("đ", "d");
  if (text.includes("xu huong van hanh")) return "trends";
  if (text.includes("goi y da duyet")) return "suggestions";
  if (text.includes("kinh nghiem van hanh")) return "history";
  return "";
}

function readStored() {
  try {
    return JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) || "null") || {};
  } catch {
    return {};
  }
}
function writeStored(value) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Trình duyệt chặn lưu phiên: bỏ qua, chỉ mất việc mở lại sau khi chuyển trang.
  }
}

function readPreference(userKey) {
  try {
    const saved = window.localStorage.getItem(`kpi_assistant_external_v1:${userKey}`);
    return saved === "true" ? true : saved === "false" ? false : null;
  } catch {
    return null;
  }
}

function RichText({ text }) {
  const renderParts = (parts) =>
    parts.map((part, index) => {
      if (part.href) return <a key={index} className={LINK} href={part.href}>{part.text}</a>;
      if (part.bold) return <strong key={index} className="font-semibold text-ds-text-primary">{part.text}</strong>;
      return <span key={index}>{part.text}</span>;
    });
  return parseAssistantText(text).map((block, index) =>
    block.type === "ul" ? (
      <ul key={index} className="grid list-disc gap-1 pl-5">
        {block.items.map((item, itemIndex) => <li key={itemIndex}>{renderParts(item)}</li>)}
      </ul>
    ) : (
      <p key={index}>{renderParts(block.parts)}</p>
    ),
  );
}

function LearningCard({ card, canManage, onReview }) {
  return (
    <div className="grid gap-1.5 rounded-lg border border-ds-accent bg-ds-accent-soft px-3 py-2">
      <h4 className="text-xs font-semibold text-ds-text-secondary">{card.kind === "skill" ? `Lưu cách làm: ${card.title}` : "Ghi vào sổ tay"}</h4>
      <p className="whitespace-pre-line text-[13px] text-ds-text-primary">{card.body}</p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-ds-text-secondary">{LEARNING_STATUS[card.status] || card.status}</span>
        {card.status === "pending" && canManage ? (
          <>
            <button type="button" className={PRIMARY_BUTTON} onClick={() => onReview(card, "approved")}>Duyệt</button>
            <button type="button" className={SMALL_BUTTON} onClick={() => onReview(card, "rejected")}>Không dùng</button>
          </>
        ) : null}
      </div>
    </div>
  );
}

function ActionCard({ card, onDecide }) {
  const count = card.rows.length;
  return (
    <div className="grid gap-1.5 rounded-lg border border-ds-warning bg-ds-warning-soft px-3 py-2">
      <h4 className="text-xs font-semibold text-ds-text-secondary">Gán nhân viên phụ trách{card.status === "pending" ? " — cần bạn xác nhận" : ""}</h4>
      <ul className="grid gap-0.5 text-[13px] text-ds-text-primary">
        {card.rows.slice(0, 8).map((row) => (
          <li key={row.mst} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <span className="truncate" title={row.company}>{row.company}</span>
            <span className="text-ds-text-secondary">{row.person}</span>
          </li>
        ))}
        {count > 8 ? <li className="text-ds-text-muted">{`… và ${count - 8} doanh nghiệp nữa`}</li> : null}
      </ul>
      <p className="text-xs text-ds-text-secondary">{`Hiệu lực từ ${dmy(card.from)}. Ghi nhật ký dưới tên bạn.`}</p>
      {card.status === "pending" ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={PRIMARY_BUTTON} onClick={() => onDecide(card, true)}>{`Xác nhận gán ${count} doanh nghiệp`}</button>
          <button type="button" className={SMALL_BUTTON} onClick={() => onDecide(card, false)}>Bỏ qua</button>
        </div>
      ) : null}
      {card.status === "done" ? (
        <p className="text-[13px] text-ds-success-text">
          {`Đã gán ${count} doanh nghiệp. Tờ khai có từ trước cần bấm "Áp lại" ở trang Gán MST để được tính cho người mới. `}
          <a className={LINK} href="/?tab=mst-hq">Mở Gán MST</a>
        </p>
      ) : null}
      {card.status === "working" ? <p className="text-[13px] text-ds-text-muted">Đang ghi…</p> : null}
      {card.status === "cancelled" ? <p className="text-[13px] text-ds-text-muted">Đã bỏ qua, không thay đổi gì.</p> : null}
      {card.status === "failed" ? (
        <div className="grid gap-1.5">
          <p className="text-[13px] text-ds-destructive-text">{card.error || "Không gán được."}</p>
          <button type="button" className={SMALL_BUTTON} onClick={() => onDecide(card, true)}>Thử lại xác nhận</button>
        </div>
      ) : null}
    </div>
  );
}

function Notebook({api}) {
  const [notes,setNotes]=useState([]);
  const [draft,setDraft]=useState("");
  const [shared,setShared]=useState(false);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const update=useCallback(async(request, saved=false)=>{
    setBusy(true);
    setError("");
    try {
      setNotes((await request()).notes);
      if(saved){ setDraft(""); setShared(false); }

    } catch { setError("Không cập nhật được sổ tay. Hãy thử lại."); }
    finally {setBusy(false);}
  },[]);
  useEffect(()=>{void update(()=>api.notes());},[api,update]);
  return <div className="grid gap-2 border-b border-ds-border-subtle pb-3">
    <textarea disabled={busy} className={`min-w-0 rounded-md border border-ds-border-strong bg-ds-surface-card p-2 ${FOCUS}`} aria-label="Ghi nhớ mới" placeholder="Nhập ghi nhớ…" maxLength={400} value={draft} onChange={e=>setDraft(e.target.value)}/>
    <label><input disabled={busy} type="checkbox" checked={shared} onChange={e=>setShared(e.target.checked)}/> Đề nghị dùng chung sau khi quản trị duyệt</label>
    <button type="button" className={SMALL_BUTTON} disabled={busy||!draft.trim()} onClick={()=>update(()=>api.saveNote({scope:shared?"shared":"private",body:draft}),true)}>{shared?"Gửi duyệt":"Lưu riêng cho tôi"}</button>
    {error?<p role="alert">{error}</p>:null}
    {notes.map(n=><div key={n.id} className="break-words"><p>{n.body}</p><span className="text-xs text-ds-text-muted">{n.scope==="private"?"Riêng tôi":"Dùng chung · "+LEARNING_STATUS[n.status]}</span>
      {n.own&&n.scope==="private"?<button type="button" className={LINK+" ml-2"} disabled={busy} onClick={()=>update(()=>api.removeNote(n.id))}>Xóa ghi nhớ</button>:null}</div>)}
  </div>;
}

export function AssistantWidget({ userKey = "", api = assistantApi }) {
  const [operations, setOperations] = useState(0);
  const [learning, setLearning] = useState(null);
  const [notebook,setNotebook]=useState(false);
  const [preference, setPreference] = useState(null);
  const [storageError, setStorageError] = useState(false);
  const [status, setStatus] = useState(null);
  const external = Boolean(status?.configured && (preference ?? (status.externalDefault !== false)));
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [briefing, setBriefing] = useState(null);
  const [briefingBusy, setBriefingBusy] = useState(false);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const sessionRef = useRef(0);
  const userRef = useRef(userKey);
  userRef.current = userKey;

  useEffect(() => {
    let cancelled = false;
    sessionRef.current += 1;
    const session = sessionRef.current;
    setStatus(null);
    setLearning(null);
    setOperations(0);
    setBriefingBusy(false);
    setNotebook(false);
    setInput("");
    setPreference(userKey ? readPreference(userKey) : null);
    setStorageError(false);
    setBriefing(null);
    setMessages([]);
    setConversationId("");
    setBusy(false);
    setOpen(false);
    if (!userKey) return undefined;
    api.status().then(
      (next) => {
        if (cancelled || session !== sessionRef.current || userRef.current !== userKey) return;
        setStatus({...next,userKey});
        const target = new URL(window.location.href);
        if (next?.learningAvailable && target.searchParams.get("aiSuggestions") === "1") {
          target.searchParams.delete("aiSuggestions");
          window.history.replaceState(window.history.state, "", target);
          setOpen(true);
          setLearning({tab:"suggestions",key:Date.now()});
          return;
        }
        // Chuyển trang bằng liên kết trong câu trả lời làm tải lại ứng dụng: mở lại đúng cuộc đang nói.
        const stored = readStored();
        if (next?.canUse && stored.user === userKey && stored.open) {
          setOpen(true);
          if (stored.conversationId) {
            api.conversation(stored.conversationId).then(
              (data) => {
                if (cancelled || session !== sessionRef.current || userRef.current !== userKey) return;
                setConversationId(stored.conversationId);
                setMessages(data?.messages ?? []);
              },
              () => undefined,
            );
          }
        }
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [api, userKey]);

  useEffect(() => {
    if (status?.canUse && status.userKey === userKey) writeStored({ user: userKey, open, conversationId });
  }, [status, userKey, open, conversationId]);

  useEffect(() => {
    const updateDefault = (event) => {
      const externalDefault = event.detail?.externalDefault;
      if (typeof externalDefault !== "boolean") return;
      setStatus((current) => current ? { ...current, externalDefault } : current);
    };
    window.addEventListener("kpi:assistant-default", updateDefault);
    return () => window.removeEventListener("kpi:assistant-default", updateDefault);
  }, []);

  useEffect(() => {
    if (!open || !status?.canUse) return undefined;
    let cancelled = false;
    inputRef.current?.focus();
    api.briefing().then(
      (data) => {
        if (cancelled || !data?.briefing) return;
        setBriefing(data.briefing);
        if (!data.briefing.readAt) {
          api.readBriefing().catch(() => undefined);
          setStatus((current) => (current ? { ...current, briefingUnread: false } : current));
        }
      },
      () => undefined,
    );
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", onKey);
    };
  }, [api, open, status?.canUse]);

  useEffect(() => {
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, busy]);

  const patchCard = useCallback((cardId, patch) => {
    setMessages((current) => current.map((message) => ({ ...message, cards: (message.cards ?? []).map((card) => (card.id === cardId ? { ...card, ...patch } : card)) })));
  }, []);

  const send = async (raw) => {
    const question = String(raw ?? input).trim();
    if (!question || busy) return;
    setLearning(null);
    const tab = learningQuestion(question);
    if (tab) {
      setInput("");
      if (!status.learningAvailable) {
        setMessages(current => [...current, { id: "local-" + Date.now(), role: "assistant", text: "Tài khoản này chưa thể xem kinh nghiệm vận hành." }]);
        return;
      }
      setOperations(0);
      setNotebook(false);
      setLearning({tab, key: Date.now()});
      if (listRef.current) listRef.current.scrollTop = 0;
      return;
    }
    if (status.localAvailable && asksAboutOperations(question)) {
      setInput("");
      if (!status.operationsAvailable) {
        setMessages(current => [...current, {
          id: "local-" + Date.now(), role: "assistant",
          text: "Bản tin vận hành chưa khả dụng cho tài khoản này. Bạn có thể mở hồ sơ và chọn Hỏi trợ lý."
        }]);
        return;
      }
      setNotebook(false);
      setOperations(v => v + 1);
      if (listRef.current) listRef.current.scrollTop = 0;
      return;
    }
    setOperations(0);
    const session = sessionRef.current;
    const user = userRef.current;
    setInput("");
    setBusy(true);
    setMessages((current) => [...current, { id: `local-${Date.now()}`, role: "user", text: question }]);
    try {
      const context=describePage(window.location.search);
      if (external) context.external = true;
      if (!external || context.filters) {
        context.local=true;
        const view=new URLSearchParams(window.location.search).get("view");
        if(view && context.page.startsWith("Báo cáo")) context.filters={...context.filters,view};
      }
      const data = await api.chat({ conversationId: conversationId || undefined, message: question, context });
      if (session !== sessionRef.current || user !== userRef.current) return;
      setConversationId(data.conversationId);
      setMessages((current) => [...current, { ...data.message, period: data.period || data.message?.period }]);
    } catch (error) {
      if (session !== sessionRef.current || user !== userRef.current) return;
      setMessages((current) => [...current, { id: `error-${Date.now()}`, role: "assistant", text: error?.message || "Trợ lý chưa trả lời được. Thử lại sau ít phút.", error: true }]);
    } finally {
      if (session === sessionRef.current && user === userRef.current) {
        setBusy(false);
        inputRef.current?.focus();
      }
    }
  };

  const rate = async (message, helpful) => {
    const session = sessionRef.current;
    const user = userRef.current;
    setMessages((current) => current.map((item) => (item.id === message.id ? { ...item, ratingBusy: true, ratingError: "" } : item)));
    try {
      await api.feedback(message.id, helpful);
      if (session !== sessionRef.current || user !== userRef.current) return;
      setMessages((current) => current.map((item) => (item.id === message.id ? { ...item, helpful, ratingBusy: false, ratingError: "", pendingHelpful: helpful } : item)));
    } catch (error) {
      if (session !== sessionRef.current || user !== userRef.current) return;
      setMessages((current) => current.map((item) => (item.id === message.id ? { ...item, ratingBusy: false, ratingError: error?.message || "Không gửi được đánh giá. Kiểm tra mạng rồi thử lại.", pendingHelpful: helpful } : item)));
    }
    if (!helpful) inputRef.current?.focus();
  };

  const reviewLearning = async (card, nextStatus) => {
    try {
      await api.reviewLearning(card.id, { status: nextStatus });
      patchCard(card.id, { status: nextStatus });
    } catch (error) {
      patchCard(card.id, { status: card.status, error: error?.message });
    }
  };

  const decideAction = async (card, confirm) => {
    const session = sessionRef.current;
    const user = userRef.current;
    patchCard(card.id, { status: "working" });
    try {
      const data = confirm ? await api.confirmAction(card.id) : await api.cancelAction(card.id);
      if (session !== sessionRef.current || user !== userRef.current) return;
      patchCard(card.id, { status: data.status });
    } catch (error) {
      if (session !== sessionRef.current || user !== userRef.current) return;
      patchCard(card.id, { status: "failed", error: error?.message });
    }
  };

  const makeBriefing = async () => {
    const session=sessionRef.current;
    const active=()=>session===sessionRef.current && userKey===userRef.current;
    setBriefingBusy(true);
    try {
      const data = await api.refreshBriefing();
      if (!active()) return;
      setBriefing(data?.briefing ?? null);
      api.readBriefing().catch(() => undefined);
    } catch (error) {
      if (!active()) return;
      setBriefing({ content: error?.message || "Chưa tạo được bản tin.", failed: true });
    } finally {
      if (active()) setBriefingBusy(false);
    }
  };

  const startNew = () => {
    setLearning(null);
    setOperations(0);
    setBriefingBusy(false);
    sessionRef.current += 1;
    setMessages([]);
    setConversationId("");
    setBusy(false);
    inputRef.current?.focus();
  };

  const chooseConnection = (value) => {
    setPreference(value);
    const key = `kpi_assistant_external_v1:${userKey}`;
    try {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, String(value));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  };

  if (!status?.canUse || status.userKey !== userKey) return null;
  const page = describePage(typeof window === "undefined" ? "" : window.location.search);

  return (
    <>
      <button
        type="button"
        aria-label={status.briefingUnread ? "Trợ lý AI, có bản tin sáng chưa đọc" : "Trợ lý AI"}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`relative inline-flex h-9 items-center gap-1.5 rounded-full border border-ds-border-strong px-2.5 text-sm text-ds-text-secondary transition-colors duration-150 hover:bg-ds-surface-muted ${FOCUS}`}
      >
        <Sparkles size={16} aria-hidden="true" />
        <span className="hidden lg:inline">Trợ lý</span>
        {status.briefingUnread ? <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-ds-brand-gold" aria-hidden="true" /> : null}
      </button>
      {open
        ? createPortal(
            <section
              role="dialog"
              aria-label="Trợ lý KPI"
              className="fixed inset-0 z-50 grid grid-cols-1 grid-rows-[auto_auto_minmax(0,1fr)_auto] bg-ds-surface-card text-ds-text-primary shadow-ds-strong sm:inset-auto sm:bottom-4 sm:right-4 sm:h-[min(40rem,calc(100vh-5.5rem))] sm:w-[26rem] sm:rounded-xl sm:border sm:border-ds-border-strong"
            >
              <header className="flex items-center gap-2 border-b border-ds-border-subtle px-3 py-2">
                <Sparkles size={16} aria-hidden="true" className="text-ds-accent" />
                <h2 className="text-sm font-semibold">Trợ lý KPI</h2>
                <span className="flex-1" />
                {status.localAvailable?<button type="button" aria-expanded={notebook} className={SMALL_BUTTON} onClick={()=>{setLearning(null);setNotebook(v=>!v);}}>Sổ tay</button>:null}
                <button type="button" className={SMALL_BUTTON} onClick={startNew}><Plus size={14} aria-hidden="true" />Cuộc mới</button>
                <button type="button" className={`${SMALL_BUTTON} px-2`} aria-label="Đóng trợ lý" onClick={() => setOpen(false)}><X size={16} aria-hidden="true" /></button>
              </header>
              <p className="truncate border-b border-ds-border-subtle bg-ds-surface-muted px-3 py-1.5 text-xs text-ds-text-muted">{`Đang xem: ${page.page}`}</p>

              <div ref={listRef} className="grid min-w-0 grid-cols-1 content-start gap-3 overflow-y-auto overscroll-contain px-3 py-3 text-[13.5px] leading-relaxed [overflow-wrap:anywhere]" aria-live="polite">
                {notebook?<Notebook key={userKey} api={api}/>:null}
                {(status.operationsAvailable || status.learningAvailable) && (
                  <div className="min-w-0 border-b border-ds-border-subtle pb-2">
                    <div className="flex flex-wrap gap-2">
                      {status.operationsAvailable && <button type="button" className={SMALL_BUTTON} aria-expanded={operations > 0}
                        onClick={() => {setLearning(null);setOperations(v => v ? 0 : 1);}}>Bản tin vận hành</button>}
                      {status.learningAvailable && <button type="button" className={SMALL_BUTTON + " max-lg:min-h-11 lg:min-h-9"} aria-expanded={!!learning}
                        onClick={() => {setNotebook(false);setOperations(0);setLearning(learning ? null : {tab:"history",key:Date.now()});}}>Kinh nghiệm</button>}
                    </div>
                    {learning && status.learningAvailable && <LearningPanel
                      key={learning.key} api={api} initialTab={learning.tab} configured={status.configured}
                      onNavigate={() => {
                        writeStored({user:userKey,open:false,conversationId});
                        setOpen(false);
                        setLearning(null);
                      }}
                    />}
                    {operations > 0 && (
                      <OperationsBrief key={operations} api={api} onNavigate={() => {
                        writeStored({user: userKey, open: false, conversationId});
                        setOpen(false);
                        setOperations(0);
                      }} />
                    )}
                  </div>
                )}
                {status.localAvailable ? <div className="grid gap-1 text-ds-text-secondary">
                  <p>{status.scope || "Chưa liên kết nhân viên hoặc tổ"}</p>
                  {page.filters ? <p>Tra cứu nội bộ theo bộ lọc {Object.values(page.filters).join(", ")}.</p> : null}
                  {!status.configured && <p>Đang tra cứu nội bộ. Chưa có kết nối AI.</p>}
                </div> : !status.configured ? (
                  <div className="grid gap-1.5 rounded-lg border border-ds-warning bg-ds-warning-soft px-3 py-2 text-[13px]">
                    <p>Trợ lý chưa có kết nối AI nên chưa trả lời được.</p>
                    {status.canManage ? <a className={LINK} href="/?tab=admin&view=assistant">Mở cài đặt trợ lý</a> : <p className="text-ds-text-secondary">Nhờ quản trị viên thêm kết nối trong Quản trị → Trợ lý AI.</p>}
                  </div>
                ) : null}

                {briefing ? (
                  <div className="grid gap-1.5 rounded-lg border border-ds-border-subtle bg-ds-surface-base px-3 py-2 text-ds-text-secondary">
                    <RichText text={briefing.content} />
                    {!briefing.failed ? (
                      <button type="button" className={`${LINK} justify-self-start`} disabled={briefingBusy} onClick={makeBriefing}>{briefingBusy ? "Đang tạo lại…" : "Tạo lại bản tin"}</button>
                    ) : null}
                  </div>
                ) : null}

                {messages.length === 0 ? (
                  <div className="grid gap-2">
                    <p className="text-ds-text-secondary">Bạn có thể hỏi về KPI, cách dùng hệ thống hoặc hỏi tiếp theo câu vừa trả lời.</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(status.localAvailable && status.scope!=="Toàn công ty" ? SCOPED_SUGGESTIONS : SUGGESTIONS).map((item) => (
                        <button key={item} type="button" disabled={busy || !(status.configured||status.localAvailable)} className={`${SMALL_BUTTON} rounded-full`} onClick={() => send(item)}>{item}</button>
                      ))}
                      {!briefing && status.configured ? (
                        <button type="button" disabled={briefingBusy} className={`${SMALL_BUTTON} rounded-full`} onClick={makeBriefing}>{briefingBusy ? "Đang tạo bản tin…" : "Tạo bản tin hôm nay"}</button>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {messages.map((message) =>
                  message.role === "user" ? (
                    <p key={message.id} className="max-w-[88%] justify-self-end whitespace-pre-line rounded-2xl rounded-br-sm bg-ds-accent px-3 py-1.5 text-ds-on-accent">{message.text}</p>
                  ) : (
                    <div key={message.id} className="grid min-w-0 max-w-[94%] grid-cols-1 gap-2 justify-self-start">
                      {(message.steps ?? []).length ? (
                        <ul className="grid gap-0.5 text-xs text-ds-text-muted">
                          {message.steps.map((step, index) => (
                            <li key={index} className="flex items-start gap-1.5"><Check size={12} aria-hidden="true" className="mt-0.5 shrink-0 text-ds-success-text" />{step.label}</li>
                          ))}
                        </ul>
                      ) : null}
                      <div className={`grid gap-1.5 ${message.error ? "text-ds-destructive-text" : "text-ds-text-secondary"}`}><RichText text={message.text} /></div>
                      {message.period?.from && message.period?.to ? <p className="text-xs text-ds-text-muted">{`Kỳ nguồn: ${dmy(message.period.from)}–${dmy(message.period.to)}`}</p> : null}
                      {(message.cards ?? []).map((card) =>
                        card.type === "action"
                          ? <ActionCard key={card.id} card={card} onDecide={decideAction} />
                          : <LearningCard key={card.id} card={card} canManage={status.canManage} onReview={reviewLearning} />,
                      )}
                      {!message.error && !String(message.id).startsWith("local-") ? (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ds-text-muted">
                          {message.ratingBusy ? <span>Đang ghi nhận…</span> : message.ratingError ? (
                            <>
                              <span className="text-ds-destructive-text">{message.ratingError}</span>
                              <button type="button" className={LINK} onClick={() => rate(message, message.pendingHelpful === true)}>Thử lại đánh giá</button>
                            </>
                          ) : message.helpful === true ? <span>Đã ghi nhận: hữu ích</span> : message.helpful === false ? <span>Đã ghi nhận. Cho em biết chỗ chưa đúng nhé.</span> : (
                            <>
                              <button type="button" className={LINK} onClick={() => rate(message, true)}>Hữu ích</button>
                              <button type="button" className={LINK} onClick={() => rate(message, false)}>Chưa đúng</button>
                            </>
                          )}
                          {message.connectionName ? <span className="ml-auto">{`qua ${message.connectionName}`}</span> : null}
                        </div>
                      ) : null}
                    </div>
                  ),
                )}
                {busy ? <p className="text-xs text-ds-text-muted">Đang trả lời…</p> : null}
              </div>

              <form
                className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 border-t border-ds-border-subtle px-3 py-2.5"
                onSubmit={(event) => {
                  event.preventDefault();
                  send();
                }}
              >
                {status.configured && (
                  <div className="col-span-2 text-xs text-ds-text-secondary">
                    <div className="flex flex-wrap items-center justify-between gap-x-2">
                      <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-[13px] font-medium text-ds-text-primary max-lg:min-h-11">
                        <input type="checkbox" checked={external} onChange={(event) => chooseConnection(event.target.checked)} className={FOCUS} />
                        Dùng kết nối AI
                      </label>
                      {preference !== null && (
                        <button type="button" className={`${LINK} min-h-9 max-lg:min-h-11`} onClick={() => chooseConnection(null)}>
                          Dùng mặc định ({status.externalDefault === false ? "tắt" : "bật"})
                        </button>
                      )}
                    </div>
                    {external
                      ? <p>Nhà cung cấp AI có thể nhận nguyên văn câu hỏi. Dữ liệu báo cáo được ẩn tên.</p>
                      : <p>Chỉ tra cứu nội bộ.</p>}
                    {storageError && <p role="status">Trình duyệt chặn lưu. Lựa chọn chỉ áp dụng trong lần mở này.</p>}
                  </div>
                )}
                <textarea
                  ref={inputRef}
                  rows={2}
                  value={input}
                  maxLength={2000}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      send();
                    }
                  }}
                  placeholder={external ? "Hỏi về KPI, cách dùng hoặc chủ đề khác…" : "Hỏi về KPI, tờ khai hoặc cách dùng…"}
                  aria-label="Câu hỏi cho trợ lý"
                  className={`min-h-11 min-w-0 resize-none rounded-md border border-ds-border-strong bg-ds-surface-card px-2.5 py-1.5 text-sm text-ds-text-primary placeholder:text-ds-text-muted ${FOCUS}`}
                />
                <button type="submit" disabled={busy || !input.trim() || !(status.configured||status.localAvailable)} aria-label="Gửi câu hỏi" className={`${PRIMARY_BUTTON} h-11 px-3`}>
                  <Send size={16} aria-hidden="true" />
                </button>
              </form>
            </section>,
            document.body,
          )
        : null}
    </>
  );
}

export default AssistantWidget;
