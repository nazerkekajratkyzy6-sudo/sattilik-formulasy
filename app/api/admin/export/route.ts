import { readState } from "@/lib/store";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

function cell(v: string | number) {
  const s = String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function fmt(ts: number) {
  return new Date(ts).toLocaleString("ru-RU", { timeZone: "Asia/Almaty" });
}

// Жеңімпаздар тізімі CSV (Excel үшін UTF-8 BOM, бөлгіш — нүктелі үтір)
export async function GET() {
  try {
    const { state } = await readState();
    const rows = [["Реті", "Билет №", "Аты-жөні", "Уақыты"]];
    for (const w of state.winners) {
      rows.push([String(w.order), String(w.ticket).padStart(3, "0"), w.name, fmt(w.at)]);
    }
    const csv = "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="sattilik-zhenimpazdar.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return fail(e);
  }
}
