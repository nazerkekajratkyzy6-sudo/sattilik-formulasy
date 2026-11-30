import "server-only";
import { NextResponse } from "next/server";
import { StorageError } from "./store";

export const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

export function json(data: unknown, status = 200, headers: Record<string, string> = NO_STORE) {
  return NextResponse.json(data, { status, headers });
}

export function fail(e: unknown) {
  console.error("[lottery]", e);
  const message =
    e instanceof StorageError ? e.message : "Сервер қатесі. Қайта әрекет жасап көріңіз.";
  return json({ ok: false, error: "network", message }, 503);
}

export async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function clientIp(req: Request): string {
  const h = req.headers;
  return (
    h.get("x-real-ip") ||
    h.get("x-vercel-forwarded-for")?.split(",")[0].trim() ||
    h.get("x-forwarded-for")?.split(",")[0].trim() ||
    "local"
  );
}

export function str(v: unknown, max = 80): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}
