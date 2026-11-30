import "server-only";
import { randomUUID } from "node:crypto";
import {
  get,
  put,
  BlobPreconditionFailedError,
  BlobServiceRateLimited,
  BlobServiceNotAvailable,
} from "@vercel/blob";
import { ANSWERS } from "./answers";
import type { RegStatus } from "./types";

/* ------------------------------------------------------------------ */
/*  Хранилищедегі толық күй (бір JSON файл: lottery/state.json)         */
/* ------------------------------------------------------------------ */

export interface Participant {
  ticket: number;
  name: string;
  nameKey: string;
  code: string;
  requestId: string;
  createdAt: number;
}

export interface Winner {
  order: number;
  ticket: number;
  name: string;
  at: number;
  drawId: string;
}

export interface Attempt {
  n: number;
  since: number;
}

export interface FullState {
  version: 1;
  resetId: string;
  status: RegStatus;
  /** 40 құпия код → тапсырма нөмірі және берілген билет (қолданылмаса null). */
  codes: Record<string, { task: number; ticket: number | null }>;
  participants: Participant[];
  winners: Winner[];
  attempts: Record<string, Attempt>;
  lastDraw: { drawId: string; at: number } | null;
  updatedAt: number;
}

export const TOTAL = 40;
const PATH = "lottery/state.json";

export class StorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageError";
  }
}

export function freshState(): FullState {
  const codes: FullState["codes"] = {};
  for (const a of ANSWERS) codes[a.code] = { task: a.task, ticket: null };
  if (Object.keys(codes).length !== TOTAL) {
    throw new StorageError("ANSWERS тізімінде 40 бірегей код болуы керек");
  }
  return {
    version: 1,
    resetId: randomUUID().slice(0, 8),
    status: "waiting",
    codes,
    participants: [],
    winners: [],
    attempts: {},
    lastDraw: null,
    updatedAt: Date.now(),
  };
}

/* ------------------------------------------------------------------ */
/*  Адаптерлер: Vercel Blob (негізгі) және жергілікті тест хранилищесі   */
/* ------------------------------------------------------------------ */

interface Adapter {
  kind: "blob" | "local";
  read(): Promise<{ state: FullState; etag: string } | null>;
  /** etag === null — файл жоқ кезде ғана жасау. Сәйкес келмесе — Conflict. */
  write(state: FullState, etag: string | null): Promise<void>;
}

class Conflict extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const blobAdapter: Adapter = {
  kind: "blob",
  async read() {
    const res = await get(PATH, { access: "private", useCache: false });
    if (!res || res.statusCode !== 200) return null;
    const text = await new Response(res.stream).text();
    return { state: JSON.parse(text) as FullState, etag: res.blob.etag };
  },
  async write(state, etag) {
    try {
      await put(PATH, JSON.stringify(state), {
        access: "private",
        contentType: "application/json",
        cacheControlMaxAge: 60,
        addRandomSuffix: false,
        ...(etag ? { allowOverwrite: true, ifMatch: etag } : { allowOverwrite: false }),
      });
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError) throw new Conflict();
      // Файл бар болса (бір мезгілде екі инициализация) — қайта оқимыз.
      if (!etag && e instanceof Error && /exist/i.test(e.message)) throw new Conflict();
      throw e;
    }
  },
};

// Жергілікті тест хранилищесі: тек әзірлеу/тестілеу үшін (Vercel-де қолданылмайды).
// Параллель сұраныстарды тексеру үшін кездейсоқ кідіріс қосылған.
type LocalBox = { state: FullState | null; etag: number };
const g = globalThis as unknown as { __lotteryLocal?: LocalBox };
const localAdapter: Adapter = {
  kind: "local",
  async read() {
    const box = (g.__lotteryLocal ??= { state: null, etag: 0 });
    await sleep(5 + Math.random() * 40);
    if (!box.state) return null;
    return { state: structuredClone(box.state), etag: String(box.etag) };
  },
  async write(state, etag) {
    const box = (g.__lotteryLocal ??= { state: null, etag: 0 });
    await sleep(5 + Math.random() * 60);
    const current = box.state ? String(box.etag) : null;
    if (current !== etag) throw new Conflict();
    box.state = structuredClone(state);
    box.etag += 1;
  },
};

function adapter(): Adapter {
  if (process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN) return blobAdapter;
  if (process.env.NODE_ENV !== "production" || process.env.LOTTERY_LOCAL_STORE === "1") {
    return localAdapter;
  }
  throw new StorageError(
    "Хранилище қосылмаған: Vercel жобасына Private Blob store жалғаңыз (BLOB_STORE_ID табылмады)."
  );
}

export function storageKind(): string {
  try {
    return adapter().kind;
  } catch {
    return "none";
  }
}

async function withTransientRetry<T>(fn: () => Promise<T>): Promise<T> {
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof Conflict) throw e;
      last = e;
      const transient =
        e instanceof BlobServiceRateLimited ||
        e instanceof BlobServiceNotAvailable ||
        (e instanceof Error && /fetch failed|ECONNRESET|ETIMEDOUT|network/i.test(e.message));
      if (!transient) break;
      await sleep(150 * (i + 1) + Math.random() * 150);
    }
  }
  const msg = last instanceof Error ? last.message : String(last);
  throw new StorageError(`Хранилище қолжетімсіз: ${msg}`);
}

/** Күйді оқу (жоқ болса — жасау). */
export async function readState(): Promise<{ state: FullState; etag: string }> {
  const a = adapter();
  for (let i = 0; i < 3; i++) {
    const cur = await withTransientRetry(() => a.read());
    if (cur) return cur;
    // Алғашқы іске қосу: 40 жауапты хранилищеге жазамыз
    try {
      await withTransientRetry(() => a.write(freshState(), null));
    } catch (e) {
      if (!(e instanceof Conflict)) throw e;
    }
  }
  throw new StorageError("Хранилищені инициализациялау мүмкін болмады.");
}

/**
 * Атомарлық өзгеріс: оқу → өзгерту → тек ETag сәйкес болса жазу.
 * Қақтығыс болса (басқа сұраныс бұрын жазып үлгерсе) — қайта оқып, қайталау.
 */
export async function mutate<T>(
  fn: (s: FullState) => { result: T; write: boolean }
): Promise<T> {
  const a = adapter();
  for (let attempt = 0; attempt < 25; attempt++) {
    const cur = await withTransientRetry(() => a.read());
    const state = cur ? cur.state : freshState();
    const etag = cur ? cur.etag : null;
    const { result, write } = fn(state);
    if (!write) return result;
    state.updatedAt = Date.now();
    try {
      await withTransientRetry(() => a.write(state, etag));
      return result;
    } catch (e) {
      if (!(e instanceof Conflict)) throw e;
      // Экспоненциалды кідіріс + кездейсоқтық (jitter)
      await sleep(Math.min(1200, 40 * 2 ** Math.min(attempt, 5)) * (0.5 + Math.random()));
    }
  }
  throw new StorageError("Сервер бос емес. Қайта әрекет жасап көріңіз.");
}
