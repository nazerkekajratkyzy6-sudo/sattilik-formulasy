import { mutate } from "@/lib/store";
import { toAdmin } from "@/lib/logic";
import { body, fail, json } from "@/lib/http";
import { guard } from "@/lib/admin";
import type { RegStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  const b = await body(req);
  const status = b.status as RegStatus;
  if (!["waiting", "open", "closed"].includes(status)) return json({ ok: false, error: "bad" }, 400);
  try {
    const state = await mutate((s) => {
      const changed = s.status !== status;
      s.status = status;
      return { result: toAdmin(s, Date.now()), write: changed };
    });
    return json({ ok: true, state });
  } catch (e) {
    return fail(e);
  }
}
