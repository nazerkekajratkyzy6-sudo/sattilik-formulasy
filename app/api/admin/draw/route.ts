import { mutate } from "@/lib/store";
import { applyDraw } from "@/lib/logic";
import { body, fail, json, str } from "@/lib/http";
import { guard } from "@/lib/admin";

export const dynamic = "force-dynamic";

// Жеңімпаз ТЕК серверде анықталады; анимация дайын нәтижені көрсетеді.
export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  const b = await body(req);
  const drawId = str(b.drawId, 64);
  if (drawId.length < 8) return json({ ok: false, error: "bad" }, 400);
  try {
    const result = await mutate((s) => applyDraw(s, drawId, Date.now()));
    return json(result, result.ok ? 200 : 409);
  } catch (e) {
    return fail(e);
  }
}
