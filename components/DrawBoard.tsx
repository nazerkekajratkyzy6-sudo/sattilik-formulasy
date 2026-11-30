"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Backdrop from "./Backdrop";
import { Drum } from "./drum";
import { burst } from "./confetti";
import { isSoundEnabled, lockSound, setSoundEnabled, startSpinSound, unlockAudio, winSound } from "./sound";
import type { AdminParticipant, AdminState, AdminWinner, PublicState, RegStatus } from "@/lib/types";

const H = { "Content-Type": "application/json", "x-lottery-board": "1" };
const pad = (n: number) => String(n).padStart(3, "0");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const NET = "Байланыс үзілді. Қайта әрекет жасап көріңіз.";
const DRAW_ERR: Record<string, string> = {
  not_closed: "Ұтыс тіркеу жабылғаннан кейін ғана басталады.",
  empty: "Ұтысқа қатысатын қатысушылар қалмады.",
  busy: "Розыгрыш жаңа ғана өтті. Бірнеше секунд күтіңіз.",
  network: NET,
};

async function call(url: string, init?: RequestInit, timeout = 15000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, { ...init, headers: H, signal: ctl.signal, cache: "no-store" });
    const data = await r.json().catch(() => null);
    return { status: r.status, data };
  } finally {
    clearTimeout(t);
  }
}

function uid() {
  try { return crypto.randomUUID(); } catch { return Math.random().toString(36).slice(2) + Date.now().toString(36); }
}

type Phase = "idle" | "spinning" | "reveal";

export default function DrawBoard() {
  const [pub, setPub] = useState<PublicState | null>(null);
  const [adm, setAdm] = useState<AdminState | null>(null);
  const [offline, setOffline] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [digits, setDigits] = useState<string[]>(["–", "–", "–"]);
  const [locked, setLocked] = useState<boolean[]>([false, false, false]);
  const [current, setCurrent] = useState<AdminWinner | null>(null);
  const [toast, setToast] = useState<{ text: string; err?: boolean } | null>(null);
  const [sound, setSound] = useState(true);
  const [fs, setFs] = useState(false);
  const [modal, setModal] = useState<null | "people" | "reset">(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drumRef = useRef<Drum | null>(null);
  const phaseRef = useRef<Phase>("idle");
  phaseRef.current = phase;

  const flash = useCallback((text: string, err = false) => {
    setToast({ text, err });
    setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 4200);
  }, []);

  // Дыбыс параметрін есте сақтау
  useEffect(() => {
    try {
      const v = localStorage.getItem("sf_sound");
      const on = v !== "0";
      setSound(on);
      setSoundEnabled(on);
    } catch {}
    const onFs = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Барабан
  useEffect(() => {
    if (!canvasRef.current) return;
    const d = new Drum(canvasRef.current);
    drumRef.current = d;
    return () => d.destroy();
  }, []);

  const loadAdmin = useCallback(async () => {
    try {
      const { status, data } = await call("/api/admin/state");
      if (status === 200 && data?.ok) {
        setAdm(data.state as AdminState);
        return data.state as AdminState;
      }
    } catch {}
    return null;
  }, []);

  // Мерзімді жаңарту: жалпы күй (2,5 с) және толық күй (15 с)
  useEffect(() => {
    let stop = false;
    let t1: ReturnType<typeof setTimeout>, t2: ReturnType<typeof setTimeout>;
    const p1 = async () => {
      try {
        const r = await fetch("/api/state", { cache: "no-store" });
        const d = await r.json();
        if (!stop && r.ok && typeof d.status === "string") {
          setPub(d as PublicState);
          setOffline(false);
        } else if (!stop) setOffline(true);
      } catch {
        if (!stop) setOffline(true);
      }
      if (!stop) t1 = setTimeout(p1, 2500);
    };
    const p2 = async () => {
      if (phaseRef.current === "idle") await loadAdmin();
      if (!stop) t2 = setTimeout(p2, 15000);
    };
    p1();
    p2();
    return () => { stop = true; clearTimeout(t1); clearTimeout(t2); };
  }, [loadAdmin]);

  // Ең жаңа деректерді біріктіру
  const view = useMemo(() => {
    const base = adm && (!pub || adm.serverTime >= pub.serverTime) ? adm : pub;
    if (!base) return null;
    const winners = adm?.winners ?? [];
    const won = new Set(winners.map((w) => w.ticket));
    const tickets = pub && (!adm || pub.serverTime > adm.serverTime) ? pub.tickets : adm ? adm.participants.map((p) => p.ticket) : [];
    return {
      status: base.status as RegStatus,
      registered: base.registered,
      total: base.total,
      remaining: tickets.filter((t) => !won.has(t)).length,
      tickets,
      winners,
      won,
    };
  }, [pub, adm]);

  // Барабандағы шарлар = ұтысқа қатысатын билеттер
  useEffect(() => {
    if (!view || !drumRef.current) return;
    if (phase !== "idle") return;
    drumRef.current.setBalls(view.tickets.filter((t) => !view.won.has(t)));
  }, [view, phase]);

  const setStatus = async (s: RegStatus) => {
    if (statusBusy) return;
    setStatusBusy(true);
    try {
      const { status, data } = await call("/api/admin/status", { method: "POST", body: JSON.stringify({ status: s }) });
      if (status === 200 && data?.ok) {
        setAdm(data.state);
        flash(s === "open" ? "Тіркеу ашылды" : "Тіркеу жабылды");
      } else flash(NET, true);
    } catch {
      flash(NET, true);
    } finally {
      setStatusBusy(false);
    }
  };

  const draw = async () => {
    if (phaseRef.current !== "idle" || !view) return;
    unlockAudio();
    setPhase("spinning");
    phaseRef.current = "spinning";
    setCurrent(null);
    setLocked([false, false, false]);
    const drum = drumRef.current!;
    drum.reveal(null);
    drum.setSpeed(1);
    const snd = startSpinSound();
    let sp = 0;
    const ramp = setInterval(() => { sp = Math.min(1, sp + 0.08); snd.setSpeed(sp); }, 60);
    const roll = [true, true, true];
    const rollTimer = setInterval(() => {
      setDigits((d) => d.map((x, i) => (roll[i] ? String((Math.random() * 10) | 0) : x)));
    }, 70);
    const started = performance.now();
    const drawId = uid();

    let res: { status: number; data: { ok: boolean; error?: string; winner?: AdminWinner } | null } | null = null;
    for (let i = 0; i < 3 && !res; i++) {
      try {
        res = await call("/api/admin/draw", { method: "POST", body: JSON.stringify({ drawId }) }, 20000);
        if (res.status >= 500) { res = null; await sleep(600); }
      } catch {
        await sleep(600);
      }
    }

    const fail = (msg: string) => {
      clearInterval(ramp); clearInterval(rollTimer);
      snd.stop();
      drum.setSpeed(0.06);
      setDigits(["–", "–", "–"]);
      setPhase("idle");
      flash(msg, true);
    };
    if (!res || !res.data) return fail(NET);
    if (!res.data.ok || !res.data.winner) return fail(DRAW_ERR[res.data.error ?? "network"] ?? NET);
    const w = res.data.winner;
    const num = pad(w.ticket).split("");

    // Анимация кем дегенде 3,4 секунд толық жылдамдықта жүреді
    const wait = 3400 - (performance.now() - started);
    if (wait > 0) await sleep(wait);
    clearInterval(ramp);
    // Баяулау
    const decStart = performance.now();
    const dec = setInterval(() => {
      const k = Math.min(1, (performance.now() - decStart) / 2800);
      const v = 1 - 0.85 * k;
      drum.setSpeed(v);
      snd.setSpeed(v);
    }, 60);
    const stopDigit = (i: number) => {
      roll[i] = false;
      setDigits((d) => d.map((x, j) => (j === i ? num[i] : x)));
      setLocked((l) => l.map((x, j) => (j === i ? true : x)));
      lockSound();
    };
    await sleep(700); stopDigit(0);
    await sleep(800); stopDigit(1);
    drum.reveal(w.ticket);
    await sleep(800); stopDigit(2);
    clearInterval(rollTimer);
    await sleep(600);
    clearInterval(dec);
    snd.stop();
    drum.setSpeed(0.06);
    setCurrent(w);
    setPhase("reveal");
    winSound();
    burst({ duration: 5200, power: 0.9 });
    setTimeout(() => burst({ duration: 3000, power: 0.6 }), 1800);
    setAdm((a) =>
      a ? { ...a, winners: a.winners.some((x) => x.ticket === w.ticket) ? a.winners : [...a.winners, w], remaining: Math.max(0, a.remaining - 1) } : a
    );
    void loadAdmin();
  };

  const closeReveal = () => {
    drumRef.current?.reveal(null);
    setPhase("idle");
    setDigits(["–", "–", "–"]);
    setLocked([false, false, false]);
  };

  const nextFromReveal = () => {
    closeReveal();
    setTimeout(() => void draw(), 350);
  };

  const toggleSound = () => {
    const v = !sound;
    setSound(v);
    setSoundEnabled(v);
    if (v) unlockAudio();
    try { localStorage.setItem("sf_sound", v ? "1" : "0"); } catch {}
  };

  const toggleFs = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      flash("Толық экран режимі бұл браузерде қолжетімсіз", true);
    }
  };

  const status = view?.status ?? "waiting";
  const winnersCount = view?.winners.length ?? 0;
  const remaining = view?.remaining ?? 0;
  const canDraw = !!view && status === "closed" && remaining > 0 && phase === "idle" && !offline;
  const hint = !view
    ? "Деректер жүктелуде…"
    : phase === "spinning"
    ? "Барабан айналуда…"
    : status !== "closed"
    ? "Ұтыс тіркеу жабылғаннан кейін басталады"
    : remaining === 0
    ? view.registered === 0 ? "Тіркелген қатысушылар жоқ" : "Барлық қатысушылар ұтысқа қатысып болды"
    : `Ұтысқа ${remaining} қатысушы қатысады`;

  const statusLabel = status === "open" ? "Тіркеу ашық" : status === "closed" ? "Тіркеу жабық" : "Тіркеу басталған жоқ";

  return (
    <>
      <Backdrop variant="board" />
      <main className="b-page">
        <header className="b-head">
          <div className="emb" aria-hidden>∑</div>
          <div>
            <h1 className="b-title">СӘТТІЛІК <span className="gold-text">ФОРМУЛАСЫ</span></h1>
            <p className="b-sub">Математикалық семинар · «Ш. Уәлиханов атындағы орта мектебі» КММ</p>
          </div>
          <div className="emb" aria-hidden>π</div>
        </header>

        <section className="b-main">
          <div className="b-col">
            <div className="panel">
              <div className="stat-l">Тіркелгендер</div>
              <div className="stat-v">{view?.registered ?? "–"}<small> / {view?.total ?? 40}</small></div>
              <div className="bar"><i style={{ width: `${((view?.registered ?? 0) / (view?.total ?? 40)) * 100}%` }} /></div>
            </div>
            <div className="panel">
              <div className="stat-l">Ұтысқа қатысатындар</div>
              <div className="stat-v">{view ? remaining : "–"}</div>
            </div>
            <div className="panel">
              <div className="stat-l">Тіркеу статусы</div>
              <div className={`status-pill ${status}`}><i />{statusLabel}</div>
              {offline && <div className="hint" style={{ color: "var(--danger)", textAlign: "left" }}>{NET}</div>}
            </div>
          </div>

          <div className="b-center">
            <div className="drum-box"><canvas ref={canvasRef} /></div>
            <div className="digits" aria-live="polite">
              {digits.map((d, i) => (
                <div key={i} className={`digit ${phase === "spinning" && !locked[i] ? "rolling" : ""} ${locked[i] ? "locked" : ""}`}>
                  <span key={locked[i] ? "l" + d : "r"}>{d}</span>
                </div>
              ))}
            </div>
            <div className="hint">{hint}</div>
          </div>

          <div className="b-col">
            <div className="panel winners">
              <h3>Жеңімпаздар <small>{winnersCount}</small></h3>
              {winnersCount === 0 ? (
                <div className="empty">Жеңімпаздар осында<br />пайда болады</div>
              ) : (
                <ol className="w-list">
                  {[...(view?.winners ?? [])].reverse().map((w) => (
                    <li key={w.ticket} className="w-item">
                      <div className="w-num">№{pad(w.ticket)}</div>
                      <div>
                        <div className="w-ord">{w.order}-жеңімпаз</div>
                        <div className="w-name">{w.name}</div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </section>

        <nav className="b-bar">
          <button className="tb" onClick={() => setStatus("open")} disabled={statusBusy || status === "open" || phase !== "idle"}>
            <Icon d="M7 11V7a5 5 0 0 1 9.9-1M5 11h14v10H5z" />Тіркеуді ашу
          </button>
          <button className="tb" onClick={() => setStatus("closed")} disabled={statusBusy || status !== "open" || phase !== "idle"}>
            <Icon d="M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z" />Тіркеуді жабу
          </button>
          <button className="tb" onClick={() => setModal("people")} disabled={phase !== "idle"}>
            <Icon d="M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M22 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8" />Қатысушылар
          </button>
          <button className="tb primary" onClick={draw} disabled={!canDraw || winnersCount > 0}>
            <Icon d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />Ұтысты бастау
          </button>
          <button className="tb primary" onClick={draw} disabled={!canDraw || winnersCount === 0}>
            <Icon d="M5 12h14M13 6l6 6-6 6" />Келесі жеңімпаз
          </button>
          <button className={`tb ${fs ? "on" : ""}`} onClick={toggleFs}>
            <Icon d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />Толық экран
          </button>
          <button className={`tb ${sound ? "on" : ""}`} onClick={toggleSound} aria-pressed={sound}>
            <Icon d={sound ? "M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" : "M11 5 6 9H3v6h3l5 4zM22 9l-6 6M16 9l6 6"} />Дыбыс
          </button>
          <a className="tb" href="/api/admin/export" download>
            <Icon d="M12 3v12M7 10l5 5 5-5M4 21h16" />Нәтижелерді жүктеу
          </a>
          <button className="tb" onClick={() => setModal("reset")} disabled={phase !== "idle"}>
            <Icon d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" />Қайта бастау
          </button>
        </nav>
      </main>

      {phase === "reveal" && current && (
        <div className="reveal">
          <div className="rays" />
          <div className="glow" />
          <div className="rv-box">
            <h2 className="rv-congr gold-text">ҚҰТТЫҚТАЙМЫЗ!</h2>
            <p className="rv-owner">Сәттілік иесі</p>
            <div className="rv-num">№ {pad(current.ticket)}</div>
            <div className="rv-name">{current.name}</div>
            <div className="rv-actions">
              <button className="tb" onClick={closeReveal}>Жабу</button>
              <button className="tb primary" onClick={nextFromReveal} disabled={remaining <= 0}>
                <Icon d="M5 12h14M13 6l6 6-6 6" />Келесі жеңімпаз
              </button>
            </div>
          </div>
        </div>
      )}

      {modal === "people" && (
        <PeopleModal onClose={() => setModal(null)} onChanged={(s) => setAdm(s)} flash={flash} />
      )}
      {modal === "reset" && (
        <ResetModal onClose={() => setModal(null)} onDone={(s) => { setAdm(s); setModal(null); }} flash={flash} />
      )}
      {toast && <div className={`toast ${toast.err ? "err" : ""}`}>{toast.text}</div>}
    </>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

function Confirm({ text, yes, danger, onYes, onNo }: { text: string; yes: string; danger?: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div className="modal-bg" style={{ zIndex: 100 }} onClick={onNo}>
      <div className="modal sm" onClick={(e) => e.stopPropagation()}>
        <div className="m-head"><h3>Растау</h3></div>
        <div className="m-body"><p className="confirm-text">{text}</p></div>
        <div className="m-foot">
          <button className="mbtn" onClick={onNo}>Бас тарту</button>
          <button className={`mbtn ${danger ? "danger" : "gold"}`} onClick={onYes}>{yes}</button>
        </div>
      </div>
    </div>
  );
}

function PeopleModal({ onClose, onChanged, flash }: { onClose: () => void; onChanged: (s: AdminState) => void; flash: (t: string, e?: boolean) => void }) {
  const [list, setList] = useState<AdminParticipant[] | null>(null);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<{ ticket: number; name: string } | null>(null);
  const [ask, setAsk] = useState<AdminParticipant | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { status, data } = await call("/api/admin/state");
      if (status === 200 && data?.ok) { setList(data.state.participants); onChanged(data.state); }
      else flash(NET, true);
    } catch { flash(NET, true); }
  }, [onChanged, flash]);

  useEffect(() => { void load(); }, [load]);

  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const { data } = await call("/api/admin/participant", { method: "POST", body: JSON.stringify(body) });
      if (data?.ok) {
        setList(data.state.participants);
        onChanged(data.state);
        return true;
      }
      flash(data?.error === "is_winner" ? "Жеңімпаздың тіркеуін жою мүмкін емес" : data?.error === "name" ? "Аты-жөнін енгізіңіз" : NET, true);
    } catch { flash(NET, true); }
    finally { setBusy(false); }
    return false;
  };

  const shown = (list ?? []).filter((p) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()) || pad(p.ticket).includes(q.trim()));

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="m-head">
          <h3>Қатысушылар {list ? `(${list.length})` : ""}</h3>
          <button className="x" onClick={onClose} aria-label="Жабу">×</button>
        </div>
        <div className="m-body">
          <input className="search" placeholder="Аты-жөні немесе билет нөмірі бойынша іздеу" value={q} onChange={(e) => setQ(e.target.value)} />
          {!list ? <div className="spinner" /> : list.length === 0 ? (
            <div className="empty">Әзірге ешкім тіркелген жоқ</div>
          ) : (
            <table className="p-table">
              <thead><tr><th>Билет</th><th>Аты-жөні</th><th>Уақыты</th><th /></tr></thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.ticket}>
                    <td className="n">№{pad(p.ticket)}</td>
                    <td>
                      {edit?.ticket === p.ticket ? (
                        <input autoFocus value={edit.name} maxLength={60} onChange={(e) => setEdit({ ticket: p.ticket, name: e.target.value })}
                          onKeyDown={async (e) => { if (e.key === "Enter" && (await act({ action: "rename", ticket: p.ticket, name: edit.name }))) setEdit(null); }} />
                      ) : (
                        <>{p.name}{p.isWinner && <span className="chip">Жеңімпаз</span>}</>
                      )}
                    </td>
                    <td className="t">{new Date(p.createdAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}</td>
                    <td className="a">
                      {edit?.ticket === p.ticket ? (
                        <>
                          <button className="sbtn" onClick={() => setEdit(null)} disabled={busy}>Бас тарту</button>
                          <button className="sbtn dark" disabled={busy} onClick={async () => { if (await act({ action: "rename", ticket: p.ticket, name: edit.name })) setEdit(null); }}>Сақтау</button>
                        </>
                      ) : (
                        <>
                          <button className="sbtn" onClick={() => setEdit({ ticket: p.ticket, name: p.name })} disabled={busy}>Түзету</button>
                          {!p.isWinner && <button className="sbtn danger" onClick={() => setAsk(p)} disabled={busy}>Жою</button>}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      {ask && (
        <Confirm
          text={`№${pad(ask.ticket)} — ${ask.name}. Бұл тіркеуді жою керек пе? Билет пен тапсырма жауабы босатылады, қатысушы қайта тіркеле алады.`}
          yes="Жою"
          danger
          onNo={() => setAsk(null)}
          onYes={async () => { const t = ask; setAsk(null); if (await act({ action: "annul", ticket: t.ticket })) flash("Тіркеу жойылды"); }}
        />
      )}
    </div>
  );
}

function ResetModal({ onClose, onDone, flash }: { onClose: () => void; onDone: (s: AdminState) => void; flash: (t: string, e?: boolean) => void }) {
  const [ask, setAsk] = useState<null | "results" | "all">(null);
  const run = async (mode: "results" | "all") => {
    try {
      const { data } = await call("/api/admin/reset", { method: "POST", body: JSON.stringify({ mode }) });
      if (data?.ok) {
        onDone(data.state);
        flash(mode === "all" ? "Барлық деректер тазартылды" : "Нәтижелер тазартылды");
      } else flash(NET, true);
    } catch { flash(NET, true); }
  };
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal sm" onClick={(e) => e.stopPropagation()}>
        <div className="m-head">
          <h3>Қайта бастау</h3>
          <button className="x" onClick={onClose} aria-label="Жабу">×</button>
        </div>
        <div className="m-body reset-opt">
          <button onClick={() => setAsk("results")}>
            <b>Тек нәтижелерді тазалау</b>
            <span>Жеңімпаздар тізімі өшіріледі. Тіркелген қатысушылар мен билеттер сақталады.</span>
          </button>
          <button className="danger" onClick={() => setAsk("all")}>
            <b>Барлығын тазалау</b>
            <span>Барлық тіркеулер, билеттер және нәтижелер өшіріледі. Тіркеу «басталмаған» күйге оралады.</span>
          </button>
        </div>
      </div>
      {ask && (
        <Confirm
          text={ask === "all" ? "Барлық тіркеулер, билеттер және нәтижелер біржола өшіріледі. Жалғастырасыз ба?" : "Жеңімпаздар тізімі біржола өшіріледі. Жалғастырасыз ба?"}
          yes="Иә, тазалау"
          danger
          onNo={() => setAsk(null)}
          onYes={() => { const m = ask; setAsk(null); void run(m); }}
        />
      )}
    </div>
  );
}
