import { mutate } from "@/lib/store";
import { applyRegister, cleanCode, cleanName } from "@/lib/logic";
import { body, clientIp, fail, json, str } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body(req);
  const name = cleanName(b.name);
  const code = cleanCode(b.answer);
  const requestId = str(b.requestId, 64);
  const clientId = str(b.clientId, 64);

  if (name.length < 2) return json({ ok: false, error: "name" }, 400);
  if (!/^\d{3}$/.test(code)) return json({ ok: false, error: "answer_format" }, 400);
  if (requestId.length < 8) return json({ ok: false, error: "network" }, 400);

  try {
    const result = await mutate((s) =>
      applyRegister(s, { name, code, requestId, clientId, ip: clientIp(req) }, Date.now())
    );
    if (!result.ok && (result.error === "wrong" || result.error === "used")) {
      // Іріктеп табуды баяулату
      await new Promise((r) => setTimeout(r, 700));
    }
    return json({ ...result, serverTime: Date.now() }, result.ok ? 200 : result.error === "locked" ? 429 : 409);
  } catch (e) {
    return fail(e);
  }
}
