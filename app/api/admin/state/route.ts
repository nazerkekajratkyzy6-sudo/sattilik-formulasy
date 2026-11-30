import { readState } from "@/lib/store";
import { toAdmin } from "@/lib/logic";
import { fail, json } from "@/lib/http";
import { guard } from "@/lib/admin";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = guard(req);
  if (g) return g;
  try {
    const { state } = await readState();
    return json({ ok: true, state: toAdmin(state, Date.now()) });
  } catch (e) {
    return fail(e);
  }
}
