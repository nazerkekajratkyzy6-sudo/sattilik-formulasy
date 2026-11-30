import "server-only";
import { json } from "./http";

// Басқару сұраныстары тек осы сайттың /draw бетінен келуі тиіс.
// Бұл — басқа сайттардан жіберілетін сұраныстардан қарапайым қорғаныс,
// толыққанды авторизация ЕМЕС (техникалық тапсырма бойынша авторизация жоқ).
export function guard(req: Request) {
  if (req.headers.get("x-lottery-board") !== "1") {
    return json({ ok: false, error: "forbidden" }, 403);
  }
  return null;
}
