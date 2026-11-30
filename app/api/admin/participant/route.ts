import { mutate } from "@/lib/store";
import { cleanName, nameKey, toAdmin } from "@/lib/logic";
import { body, fail, json } from "@/lib/http";
import { guard } from "@/lib/admin";
import type { AdminState } from "@/lib/types";

type Out = { ok: true; state: AdminState } | { ok: false; error: string };

export const dynamic = "force-dynamic";

// Аты-жөнін түзету немесе қате тіркеуді жою (жауап коды қайта босайды).
export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  const b = await body(req);
  const ticket = Number(b.ticket);
  const action = b.action;
  try {
    const out = await mutate<Out>((s) => {
      const p = s.participants.find((x) => x.ticket === ticket);
      if (!p) return { result: { ok: false, error: "not_found" }, write: false };
      if (action === "rename") {
        const name = cleanName(b.name);
        if (name.length < 2) return { result: { ok: false, error: "name" }, write: false };
        p.name = name;
        p.nameKey = nameKey(name);
        for (const w of s.winners) if (w.ticket === ticket) w.name = name;
        return { result: { ok: true, state: toAdmin(s, Date.now()) }, write: true };
      }
      if (action === "annul") {
        if (s.winners.some((w) => w.ticket === ticket)) {
          return { result: { ok: false, error: "is_winner" }, write: false };
        }
        s.participants = s.participants.filter((x) => x.ticket !== ticket);
        const c = s.codes[p.code];
        if (c) c.ticket = null;
        return { result: { ok: true, state: toAdmin(s, Date.now()) }, write: true };
      }
      return { result: { ok: false, error: "bad" }, write: false };
    });
    return json(out, out.ok ? 200 : 409);
  } catch (e) {
    return fail(e);
  }
}
