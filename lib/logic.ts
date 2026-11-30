import "server-only";
import { createHash, randomInt } from "node:crypto";
import { TOTAL, type FullState, type Participant, type Winner } from "./store";
import type { AdminState, PublicState, RegisterError } from "./types";

/** Жеңімпаз телефондарда анимация біткеннен кейін ғана көрінеді. */
export const REVEAL_MS = 9000;
/** Екі розыгрыш арасындағы ең аз уақыт (екі рет басуды болдырмау). */
const DRAW_GAP_MS = Number(process.env.LOTTERY_DRAW_GAP_MS ?? 4000);

const WINDOW_MS = 10 * 60 * 1000;
const LIMIT_CLIENT = 6; // бір құрылғыдан 10 минутта қате әрекеттер
const LIMIT_IP = 60; // бір IP-ден (мектеп Wi-Fi ортақ болуы мүмкін)

export function cleanName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

export function nameKey(name: string): string {
  return name.toLocaleLowerCase("kk-KZ").replace(/[^\p{L}\p{N}]/gu, "");
}

export function cleanCode(raw: unknown): string {
  return String(raw ?? "").replace(/\s+/g, "").trim();
}

function hashKey(prefix: string, v: string) {
  return prefix + createHash("sha256").update(v).digest("hex").slice(0, 16);
}

function pruneAttempts(s: FullState, now: number) {
  for (const [k, a] of Object.entries(s.attempts)) {
    if (now - a.since > WINDOW_MS) delete s.attempts[k];
  }
}

function isLocked(s: FullState, keys: string[], now: number) {
  return keys.some((k) => {
    const a = s.attempts[k];
    if (!a || now - a.since > WINDOW_MS) return false;
    return a.n >= (k.startsWith("i") ? LIMIT_IP : LIMIT_CLIENT);
  });
}

function addAttempt(s: FullState, keys: string[], now: number) {
  pruneAttempts(s, now);
  for (const k of keys) {
    const a = s.attempts[k];
    if (!a || now - a.since > WINDOW_MS) s.attempts[k] = { n: 1, since: now };
    else a.n += 1;
  }
}

export type RegisterResult =
  | { ok: true; ticket: number; name: string; resetId: string; restored: boolean }
  | { ok: false; error: RegisterError };

export function applyRegister(
  s: FullState,
  input: { name: string; code: string; requestId: string; clientId: string; ip: string },
  now: number
): { result: RegisterResult; write: boolean } {
  // 1) Интернет үзілген кездегі қайталанған сұраныс — сол билетті қайтарамыз.
  const same = s.participants.find((p) => p.requestId === input.requestId);
  if (same) {
    return {
      result: { ok: true, ticket: same.ticket, name: same.name, resetId: s.resetId, restored: true },
      write: false,
    };
  }

  if (s.status === "waiting") return { result: { ok: false, error: "not_started" }, write: false };
  if (s.status === "closed") return { result: { ok: false, error: "finished" }, write: false };

  const keys = [hashKey("c", input.clientId || "none"), hashKey("i", input.ip || "none")];
  if (isLocked(s, keys, now)) return { result: { ok: false, error: "locked" }, write: false };

  const entry = s.codes[input.code];
  if (!entry) {
    addAttempt(s, keys, now);
    return { result: { ok: false, error: "wrong" }, write: true };
  }

  if (entry.ticket !== null) {
    const owner = s.participants.find((p) => p.code === input.code);
    // Сол адам (аты-жөні мен коды сәйкес) — билетін қалпына келтіреміз.
    if (owner && owner.nameKey === nameKey(input.name)) {
      return {
        result: { ok: true, ticket: owner.ticket, name: owner.name, resetId: s.resetId, restored: true },
        write: false,
      };
    }
    addAttempt(s, keys, now);
    return { result: { ok: false, error: "used" }, write: true };
  }

  const taken = new Set(s.participants.map((p) => p.ticket));
  const free: number[] = [];
  for (let i = 1; i <= TOTAL; i++) if (!taken.has(i)) free.push(i);
  if (free.length === 0) return { result: { ok: false, error: "full" }, write: false };

  // Билет нөмірі кездейсоқ: жауапқа да, тіркелу ретіне де байланысты емес.
  const ticket = free[randomInt(free.length)];
  const p: Participant = {
    ticket,
    name: input.name,
    nameKey: nameKey(input.name),
    code: input.code,
    requestId: input.requestId,
    createdAt: now,
  };
  s.participants.push(p);
  entry.ticket = ticket;
  return {
    result: { ok: true, ticket, name: p.name, resetId: s.resetId, restored: false },
    write: true,
  };
}

export type DrawResult =
  | { ok: true; winner: Winner; remaining: number; repeated: boolean }
  | { ok: false; error: "not_closed" | "empty" | "busy" };

export function applyDraw(
  s: FullState,
  drawId: string,
  now: number
): { result: DrawResult; write: boolean } {
  const remainingOf = () => eligible(s).length;
  if (s.lastDraw && s.lastDraw.drawId === drawId) {
    const w = s.winners.find((x) => x.drawId === drawId);
    if (w) return { result: { ok: true, winner: w, remaining: remainingOf(), repeated: true }, write: false };
  }
  if (s.status !== "closed") return { result: { ok: false, error: "not_closed" }, write: false };
  const pool = eligible(s);
  if (pool.length === 0) return { result: { ok: false, error: "empty" }, write: false };
  if (s.lastDraw && now - s.lastDraw.at < DRAW_GAP_MS) {
    return { result: { ok: false, error: "busy" }, write: false };
  }
  // Әр қатысушының ықтималдығы бірдей: криптографиялық кездейсоқ сан.
  const p = pool[randomInt(pool.length)];
  const w: Winner = { order: s.winners.length + 1, ticket: p.ticket, name: p.name, at: now, drawId };
  s.winners.push(w);
  s.lastDraw = { drawId, at: now };
  return { result: { ok: true, winner: w, remaining: pool.length - 1, repeated: false }, write: true };
}

export function eligible(s: FullState): Participant[] {
  const won = new Set(s.winners.map((w) => w.ticket));
  return s.participants.filter((p) => !won.has(p.ticket));
}

export function toPublic(s: FullState, now: number): PublicState {
  return {
    status: s.status,
    registered: s.participants.length,
    total: TOTAL,
    remaining: eligible(s).length,
    tickets: s.participants.map((p) => p.ticket).sort((a, b) => a - b),
    winners: s.winners.filter((w) => now - w.at >= REVEAL_MS).map((w) => w.ticket),
    resetId: s.resetId,
    serverTime: now,
  };
}

export function toAdmin(s: FullState, now: number): AdminState {
  const won = new Set(s.winners.map((w) => w.ticket));
  return {
    status: s.status,
    registered: s.participants.length,
    total: TOTAL,
    remaining: eligible(s).length,
    participants: s.participants
      .map((p) => ({ ticket: p.ticket, name: p.name, createdAt: p.createdAt, isWinner: won.has(p.ticket) }))
      .sort((a, b) => a.ticket - b.ticket),
    winners: s.winners.map((w) => ({ order: w.order, ticket: w.ticket, name: w.name, at: w.at })),
    resetId: s.resetId,
    serverTime: now,
  };
}
