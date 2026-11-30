import { freshState, mutate } from "@/lib/store";
import { toAdmin } from "@/lib/logic";
import { body, fail, json } from "@/lib/http";
import { guard } from "@/lib/admin";

export const dynamic = "force-dynamic";

// mode = "results": тек жеңімпаздар тізімін тазалау
// mode = "all": барлығын тазалау (тіркеулер, билеттер, нәтижелер)
export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  const b = await body(req);
  const mode = b.mode;
  if (mode !== "results" && mode !== "all") return json({ ok: false, error: "bad" }, 400);
  try {
    const state = await mutate((s) => {
      if (mode === "results") {
        s.winners = [];
        s.lastDraw = null;
      } else {
        Object.assign(s, freshState());
      }
      return { result: toAdmin(s, Date.now()), write: true };
    });
    return json({ ok: true, state });
  } catch (e) {
    return fail(e);
  }
}
