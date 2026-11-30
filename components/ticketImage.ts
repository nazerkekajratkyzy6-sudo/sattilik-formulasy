"use client";

// Билетті PNG сурет ретінде салу (canvas) — сыртқы кітапханасыз.
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function goldGrad(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, "#f3d98a");
  g.addColorStop(0.35, "#d4a845");
  g.addColorStop(0.65, "#a97a26");
  g.addColorStop(1, "#e7c46e");
  return g;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

export async function renderTicketPng(ticket: number, name: string): Promise<Blob> {
  try {
    await Promise.all([
      document.fonts.load('800 200px "Montserrat"'),
      document.fonts.load('700 40px "Montserrat"'),
      document.fonts.load('italic 600 48px "Cormorant Garamond"'),
    ]);
  } catch {}
  const W = 1080, H = 1500;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;

  // Фон
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#fffdf7"); bg.addColorStop(1, "#f4ead3");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, 900);
  glow.addColorStop(0, "rgba(251,239,197,0.95)"); glow.addColorStop(1, "rgba(251,239,197,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

  // Сәулелер
  ctx.save();
  ctx.translate(W / 2, 640);
  for (let i = 0; i < 36; i++) {
    ctx.rotate((Math.PI * 2) / 36);
    ctx.fillStyle = i % 2 ? "rgba(226,189,98,0.07)" : "rgba(226,189,98,0.0)";
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-40, -900); ctx.lineTo(40, -900); ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // Жақтаулар
  ctx.lineWidth = 6; ctx.strokeStyle = goldGrad(ctx, 0, 0, W, H);
  rr(ctx, 40, 40, W - 80, H - 80, 56); ctx.stroke();
  ctx.lineWidth = 2;
  rr(ctx, 62, 62, W - 124, H - 124, 42); ctx.stroke();

  // Математикалық өрнек-ою
  ctx.fillStyle = "rgba(184,137,47,0.16)";
  ctx.font = 'italic 600 150px "Cormorant Garamond", serif';
  ctx.fillText("π", 110, 300); ctx.fillText("∑", 860, 330);
  ctx.fillText("√", 110, 1330); ctx.fillText("∞", 820, 1330);
  ctx.font = 'italic 600 40px "Cormorant Garamond", serif';
  ctx.fillStyle = "rgba(184,137,47,0.28)";
  ctx.textAlign = "center";
  ctx.fillText("a² + b² = c²   ·   π ≈ 3,14159   ·   φ = (1 + √5) / 2", W / 2, 1390);

  // Эмблема
  ctx.fillStyle = goldGrad(ctx, W / 2 - 60, 120, W / 2 + 60, 240);
  ctx.beginPath(); ctx.arc(W / 2, 190, 62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#0e1e45";
  ctx.font = '600 84px "Cormorant Garamond", serif';
  ctx.textBaseline = "middle";
  ctx.fillText("∑", W / 2, 196);
  ctx.textBaseline = "alphabetic";

  // Атауы
  ctx.fillStyle = "#0e1e45";
  ctx.font = '800 64px "Montserrat", sans-serif';
  ctx.fillText("СӘТТІЛІК", W / 2, 350);
  ctx.fillStyle = goldGrad(ctx, 0, 370, 0, 440);
  ctx.fillText("ФОРМУЛАСЫ", W / 2, 430);

  ctx.fillStyle = "#8a6420";
  ctx.font = 'italic 600 54px "Cormorant Garamond", serif';
  ctx.fillText("Сіздің ұтыс билетіңіз", W / 2, 560);

  // Нөмір
  const num = String(ticket).padStart(3, "0");
  ctx.save();
  ctx.shadowColor = "rgba(150,110,40,0.35)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
  ctx.font = '800 300px "Montserrat", sans-serif';
  ctx.fillStyle = goldGrad(ctx, 0, 600, 0, 900);
  ctx.fillText(num, W / 2 + 40, 880);
  ctx.restore();
  ctx.fillStyle = "#0e1e45";
  ctx.font = '700 100px "Montserrat", sans-serif';
  const numW = (() => { ctx.font = '800 300px "Montserrat", sans-serif'; return ctx.measureText(num).width; })();
  ctx.font = '700 100px "Montserrat", sans-serif';
  ctx.fillText("№", W / 2 + 40 - numW / 2 - 90, 760);

  // Бөлгіш
  ctx.strokeStyle = goldGrad(ctx, 160, 0, W - 160, 0); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(160, 980); ctx.lineTo(W / 2 - 30, 980); ctx.moveTo(W / 2 + 30, 980); ctx.lineTo(W - 160, 980); ctx.stroke();
  ctx.fillStyle = "#b8892f";
  ctx.save(); ctx.translate(W / 2, 980); ctx.rotate(Math.PI / 4); ctx.fillRect(-10, -10, 20, 20); ctx.restore();

  // Аты-жөні
  ctx.fillStyle = "#0e1e45";
  ctx.font = '700 64px "Montserrat", sans-serif';
  const lines = wrap(ctx, name, W - 240);
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 1090 + i * 78));

  ctx.fillStyle = "#4a5a80";
  ctx.font = '600 34px "Montserrat", sans-serif';
  ctx.fillText("Математикалық семинар", W / 2, 1250);
  ctx.font = '500 26px "Montserrat", sans-serif';
  ctx.fillText("«Ш. Уәлиханов атындағы орта мектебі» КММ", W / 2, 1296);

  return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("png"))), "image/png"));
}

export async function saveTicket(ticket: number, name: string) {
  const blob = await renderTicketPng(ticket, name);
  const fileName = `sattilik-bilet-${String(ticket).padStart(3, "0")}.png`;
  const file = new File([blob], fileName, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobile && nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: "Сәттілік формуласы" });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
