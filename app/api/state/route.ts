import { readState } from "@/lib/store";
import { toPublic } from "@/lib/logic";
import { fail, json } from "@/lib/http";

export const dynamic = "force-dynamic";

// Барлық телефондар осы жалпы күйді сұрайды. Жеке деректер жоқ.
// Vercel CDN жауапты 2 секунд сақтайды: 40 телефон сұраса да, хранилищеге
// шамамен 2 секундта бір ғана сұраныс барады (Hobby лимиттерін үнемдеу).
export async function GET() {
  try {
    const { state } = await readState();
    return json(toPublic(state, Date.now()), 200, {
      "Cache-Control": "no-store, max-age=0",
      "Vercel-CDN-Cache-Control": "max-age=2",
    });
  } catch (e) {
    return fail(e);
  }
}
