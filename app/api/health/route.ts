import { readState, storageKind } from "@/lib/store";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

// Жариялағаннан кейін хранилище дұрыс қосылғанын тексеру: /api/health
export async function GET() {
  const kind = storageKind();
  try {
    const { state } = await readState();
    return json({ ok: true, storage: kind, answers: Object.keys(state.codes).length, status: state.status });
  } catch (e) {
    return json({ ok: false, storage: kind, message: e instanceof Error ? e.message : String(e) }, 503);
  }
}
