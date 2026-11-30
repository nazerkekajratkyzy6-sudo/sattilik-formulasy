"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Backdrop from "./Backdrop";
import { burst } from "./confetti";
import { saveTicket } from "./ticketImage";
import type { PublicState, RegisterError } from "@/lib/types";

const MSG: Record<RegisterError | "empty_answer", string> = {
  wrong: "Жауабыңыз қате. Тапсырманы қайта тексеріңіз.",
  answer_format: "Жауабыңыз қате. Тапсырманы қайта тексеріңіз.",
  used: "Бұл жауап бұрын қолданылған.",
  not_started: "Тіркеу әлі басталған жоқ.",
  finished: "Тіркеу аяқталды.",
  name: "Аты-жөніңізді енгізіңіз.",
  network: "Байланыс үзілді. Қайта әрекет жасап көріңіз.",
  locked: "Әрекеттер саны шектелді. 10 минуттан кейін қайталап көріңіз.",
  full: "Барлық билеттер таратылып қойды.",
  empty_answer: "Тапсырманың жауабын енгізіңіз.",
};

type Stored = { ticket: number; name: string; resetId: string; issuedAt: number };
type Pending = { requestId: string; name: string; answer: string };

const K_TICKET = "sf_ticket";
const K_PENDING = "sf_pending";
const K_CLIENT = "sf_client";

function ls<T>(k: string): T | null {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
function lsSet(k: string, v: unknown) {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(v));
  } catch {}
}
function uid() {
  try {
    return crypto.randomUUID();
  } catch {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}
function clientId(): string {
  let id = ls<string>(K_CLIENT);
  if (!id) {
    id = uid();
    lsSet(K_CLIENT, id);
  }
  return id;
}

async function fetchJson(url: string, init?: RequestInit, timeout = 9000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, { ...init, signal: ctl.signal, cache: "no-store" });
    const data = await r.json().catch(() => null);
    return { status: r.status, data };
  } finally {
    clearTimeout(t);
  }
}

function pad(n: number) {
  return String(n).padStart(3, "0");
}

export default function ParticipantApp() {
  const [state, setState] = useState<PublicState | null>(null);
  const [offline, setOffline] = useState(false);
  const [ticket, setTicket] = useState<Stored | null>(null);
  const [fresh, setFresh] = useState(false);
  const [name, setName] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "err" | "info"; text: string } | null>(null);
  const [winOpen, setWinOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  const autoResent = useRef(false);

  // Құрылғыдағы билетті қалпына келтіру
  useEffect(() => {
    setTicket(ls<Stored>(K_TICKET));
    const p = ls<Pending>(K_PENDING);
    if (p) {
      setName(p.name);
      setAnswer(p.answer);
    }
    setReady(true);
  }, []);

  // Жалпы күйді мерзімді сұрау
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const { status, data } = await fetchJson("/api/state");
        if (stop) return;
        if (status === 200 && data && typeof data.status === "string") {
          setState(data as PublicState);
          setOffline(false);
        } else setOffline(true);
      } catch {
        if (!stop) setOffline(true);
      }
      if (stop) return;
      const base = document.hidden ? 15000 : 4000;
      timer = setTimeout(poll, base + Math.random() * 1200);
    };
    poll();
    const vis = () => {
      if (!document.hidden) {
        clearTimeout(timer);
        poll();
      }
    };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("online", vis);
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("online", vis);
    };
  }, []);

  // Билет әлі жарамды ма (жойылмаған ба, ұтыс қайта басталмаған ба)
  useEffect(() => {
    if (!state || !ticket) return;
    const settled = state.serverTime > ticket.issuedAt + 6000;
    if (!settled) return;
    if (state.resetId !== ticket.resetId) {
      lsSet(K_TICKET, null);
      setTicket(null);
      setMsg({ type: "info", text: "Ұтыс ойыны қайта басталды. Қайта тіркеліңіз." });
    } else if (!state.tickets.includes(ticket.ticket)) {
      lsSet(K_TICKET, null);
      setTicket(null);
      setMsg({ type: "info", text: "Тіркеуіңізді ұйымдастырушы жойды. Қайта тіркеліңіз." });
    }
  }, [state, ticket]);

  const isWinner = !!(state && ticket && state.resetId === ticket.resetId && state.winners.includes(ticket.ticket));

  // Жеңімпаз хабарламасы (бір рет)
  useEffect(() => {
    if (!isWinner || !ticket) return;
    const key = `sf_won_${ticket.resetId}_${ticket.ticket}`;
    if (ls<boolean>(key)) return;
    lsSet(key, true);
    setWinOpen(true);
    burst({ duration: 5000, power: 0.8 });
    try {
      navigator.vibrate?.([200, 100, 200, 100, 400]);
    } catch {}
  }, [isWinner, ticket]);

  const send = useCallback(async (p: Pending) => {
    setBusy(true);
    setMsg(null);
    try {
      const { status, data } = await fetchJson(
        "/api/register",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: p.name, answer: p.answer, requestId: p.requestId, clientId: clientId() }),
        },
        20000
      );
      if (data?.ok) {
        const t: Stored = { ticket: data.ticket, name: data.name, resetId: data.resetId, issuedAt: data.serverTime ?? Date.now() };
        lsSet(K_TICKET, t);
        lsSet(K_PENDING, null);
        setFresh(!data.restored);
        setTicket(t);
        setAnswer("");
        if (!data.restored) setTimeout(() => burst({ duration: 2600, power: 0.45 }), 700);
        return;
      }
      if (status >= 500 || !data) {
        setMsg({ type: "err", text: MSG.network });
        return; // pending сақталады — қайта жіберу қауіпсіз
      }
      lsSet(K_PENDING, null);
      const e = (data.error as RegisterError) ?? "network";
      setMsg({ type: "err", text: MSG[e] ?? MSG.network });
    } catch {
      setMsg({ type: "err", text: MSG.network });
    } finally {
      setBusy(false);
    }
  }, []);

  // Бет жабылып қалса — аяқталмаған сұранысты қайта жіберу (сол requestId)
  useEffect(() => {
    if (!ready || autoResent.current || ticket || !state || state.status !== "open") return;
    const p = ls<Pending>(K_PENDING);
    if (p) {
      autoResent.current = true;
      void send(p);
    }
  }, [ready, ticket, state, send]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const n = name.replace(/\s+/g, " ").trim();
    const a = answer.replace(/\s+/g, "");
    if (n.length < 2) return setMsg({ type: "err", text: MSG.name });
    if (!a) return setMsg({ type: "err", text: MSG.empty_answer });
    if (!/^\d{3}$/.test(a)) return setMsg({ type: "err", text: MSG.wrong });
    if (state?.status === "waiting") return setMsg({ type: "err", text: MSG.not_started });
    if (state?.status === "closed") return setMsg({ type: "err", text: MSG.finished });
    // Алдыңғы сұраныс жауапсыз қалса — сол requestId қайта қолданылады
    const prev = ls<Pending>(K_PENDING);
    const p: Pending = { requestId: prev?.requestId ?? uid(), name: n, answer: a };
    lsSet(K_PENDING, p);
    void send(p);
  };

  const onSave = async () => {
    if (!ticket || saving) return;
    setSaving(true);
    try {
      await saveTicket(ticket.ticket, ticket.name);
    } catch {
      setMsg({ type: "err", text: "Суретті сақтау мүмкін болмады. Экранның скриншотын жасаңыз." });
    } finally {
      setSaving(false);
    }
  };

  const status = state?.status;

  return (
    <>
      <Backdrop variant="phone" />
      {offline && state && <div className="netbar">{MSG.network}</div>}
      <main className="p-page">
        <header className="p-head">
          <div className="p-emblem" aria-hidden>∑</div>
          <h1 className="p-title">
            СӘТТІЛІК <span className="gold-text">ФОРМУЛАСЫ</span>
          </h1>
          <p className="p-sub">Математикалық семинар</p>
          <p className="p-org">«Ш. Уәлиханов атындағы орта мектебі» КММ</p>
        </header>

        {!ready || (!state && !offline && !ticket) ? (
          <div className="card"><div className="spinner" /></div>
        ) : ticket ? (
          <TicketView
            t={ticket}
            fresh={fresh}
            winner={isWinner}
            onSave={onSave}
            saving={saving}
            msg={msg}
          />
        ) : !state ? (
          <div className="card">
            <p className="msg err" style={{ marginTop: 0 }}>{MSG.network}</p>
            <div style={{ height: 14 }} />
            <button className="btn-ghost" onClick={() => location.reload()}>Қайта әрекет жасау</button>
          </div>
        ) : status === "closed" ? (
          <div className="card">
            <div className="wait" style={{ marginBottom: 0 }}>
              <div className="lock"><LockIcon /></div>
              <p>{MSG.finished}</p>
            </div>
          </div>
        ) : (
          <form className="card" onSubmit={submit} noValidate>
            <p className="p-intro">
              Брошюраңыздағы құпия тапсырманы орындап, жауабын енгізіңіз. Сәттілік сізге серік болсын!
            </p>
            {status === "waiting" && (
              <div className="wait">
                <div className="lock"><LockIcon /></div>
                <p>Құпияның ашылуына аз қалды. Ұйымдастырушының хабарламасын күтіңіз!</p>
              </div>
            )}
            <label className="field">
              <span>Аты-жөніңіз</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={status !== "open" || busy}
                autoComplete="name"
                maxLength={60}
                enterKeyHint="next"
              />
            </label>
            <label className="field">
              <span>Тапсырманың жауабы</span>
              <input
                className="code"
                value={answer}
                onChange={(e) => setAnswer(e.target.value.replace(/\D/g, "").slice(0, 3))}
                disabled={status !== "open" || busy}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                maxLength={3}
                placeholder="• • •"
                enterKeyHint="send"
              />
            </label>
            <button className="btn-gold" type="submit" disabled={status !== "open" || busy}>
              {busy ? "Тексерілуде…" : "Ұтыс билетін алу"}
            </button>
            {msg && <p className={`msg ${msg.type}`} role="alert">{msg.text}</p>}
          </form>
        )}
      </main>

      {winOpen && ticket && (
        <div className="win-ov" onClick={() => setWinOpen(false)}>
          <div className="rays" />
          <div className="win-box">
            <h2 className="gold-text">Құттықтаймыз!</h2>
            <p>Сіз ұтыс жеңімпазы атандыңыз!</p>
            <div className="num gold-text">№ {pad(ticket.ticket)}</div>
            <p style={{ marginTop: 4 }}>{ticket.name}</p>
            <div style={{ height: 26 }} />
            <button className="btn-gold" style={{ maxWidth: 260 }} onClick={() => setWinOpen(false)}>Жабу</button>
          </div>
        </div>
      )}
    </>
  );
}

function TicketView({
  t, fresh, winner, onSave, saving, msg,
}: {
  t: Stored; fresh: boolean; winner: boolean; onSave: () => void; saving: boolean;
  msg: { type: "err" | "info"; text: string } | null;
}) {
  return (
    <section className="t-stage">
      {fresh && (
        <div className="t-done">
          <h2>Тіркелу сәтті аяқталды!</h2>
        </div>
      )}
      <div className={`ticket ${fresh ? "" : "restored"}`}>
        <span className="t-orn" style={{ fontSize: 80, top: 6, left: 18 }}>π</span>
        <span className="t-orn" style={{ fontSize: 76, top: 14, right: 20 }}>∑</span>
        <span className="t-orn" style={{ fontSize: 70, bottom: 6, left: 22 }}>√</span>
        <span className="t-orn" style={{ fontSize: 80, bottom: 0, right: 18 }}>∞</span>
        <div className="t-brand">
          СӘТТІЛІК <span className="gold-text">ФОРМУЛАСЫ</span>
        </div>
        <div className="t-label">Сіздің ұтыс билетіңіз</div>
        <div className="t-num gold-text">
          <small>№</small>{pad(t.ticket)}
        </div>
        <div className="t-sep">◆</div>
        <div className="t-name">{t.name}</div>
        {winner ? (
          <div className="t-badge">★ Сіз ұтыс жеңімпазы атандыңыз!</div>
        ) : (
          <p className="t-wait">Ұтыс ойынының басталуын күтіңіз!</p>
        )}
      </div>
      <div className="t-actions">
        <button className="btn-ghost" onClick={onSave} disabled={saving}>
          {saving ? "Дайындалуда…" : "Билетті сурет ретінде сақтау"}
        </button>
      </div>
      {msg && <p className={`msg ${msg.type}`}>{msg.text}</p>}
    </section>
  );
}

function LockIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="15.5" r="1.4" fill="currentColor" />
    </svg>
  );
}
