"use client";

// Жеңіл конфетти: алтын таспалар, жұлдыз-ұшқындар, қаймақ және көк қағаздар.
const COLORS = ["#f6dd98", "#e2bd62", "#c89a42", "#b8892f", "#fff6dc", "#1b2f63", "#fbefc5"];

type P = {
  x: number; y: number; vx: number; vy: number; rot: number; vr: number;
  w: number; h: number; color: string; shape: 0 | 1 | 2; life: number; max: number; wob: number;
};

export function burst(opts: { duration?: number; power?: number } = {}) {
  if (typeof window === "undefined") return;
  const duration = opts.duration ?? 4200;
  const power = opts.power ?? 1;
  const c = document.createElement("canvas");
  c.className = "confetti";
  document.body.appendChild(c);
  const ctx = c.getContext("2d")!;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const W = window.innerWidth, H = window.innerHeight;
  c.width = W * dpr; c.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const scale = Math.max(0.7, Math.min(1.6, W / 1200));
  const ps: P[] = [];
  const spawn = (x: number, y: number, angle: number, spread: number, n: number, speed: number) => {
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const v = speed * (0.55 + Math.random() * 0.7) * scale;
      const shape = (Math.random() < 0.18 ? 2 : Math.random() < 0.5 ? 1 : 0) as 0 | 1 | 2;
      ps.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 0.3,
        w: (6 + Math.random() * 8) * scale, h: (10 + Math.random() * 12) * scale,
        color: COLORS[(Math.random() * COLORS.length) | 0], shape,
        life: 0, max: 220 + Math.random() * 140, wob: Math.random() * 10,
      });
    }
  };
  const n = Math.round(110 * power);
  spawn(0, H * 0.85, -Math.PI / 3.2, 0.9, n, 17);
  spawn(W, H * 0.85, -Math.PI + Math.PI / 3.2, 0.9, n, 17);
  spawn(W / 2, H * 0.35, -Math.PI / 2, Math.PI * 2, Math.round(80 * power), 11);
  let extra = 0;
  const start = performance.now();
  let last = start;
  const loop = (t: number) => {
    const dt = Math.min(40, t - last) / 16.7; last = t;
    const el = t - start;
    if (el < duration * 0.55 && extra++ % 3 === 0) {
      for (let i = 0; i < 3 * power; i++) {
        ps.push({
          x: Math.random() * W, y: -20, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 2,
          rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.25, w: 6 * scale, h: 12 * scale,
          color: COLORS[(Math.random() * COLORS.length) | 0], shape: Math.random() < 0.2 ? 2 : 0,
          life: 0, max: 300, wob: Math.random() * 10,
        });
      }
    }
    ctx.clearRect(0, 0, W, H);
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life += dt;
      p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.32 * dt;
      p.x += (p.vx + Math.sin(p.life * 0.08 + p.wob) * 0.6) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const alpha = Math.max(0, Math.min(1, (p.max - p.life) / 40));
      if (p.y > H + 40 || alpha <= 0) { ps.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.shape === 2) {
        // ұшқын-жұлдыз
        ctx.fillStyle = "#fff3c4";
        ctx.shadowColor = "#e2bd62"; ctx.shadowBlur = 12;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const r = k % 2 ? p.w * 0.25 : p.w * 0.8;
          ctx.lineTo(Math.cos((k * Math.PI) / 4) * r, Math.sin((k * Math.PI) / 4) * r);
        }
        ctx.closePath(); ctx.fill();
      } else {
        const sy = Math.cos(p.life * 0.15 + p.wob); // 3D айналу әсері
        ctx.scale(1, sy);
        ctx.fillStyle = p.color;
        if (p.shape === 1) { ctx.beginPath(); ctx.arc(0, 0, p.w * 0.5, 0, Math.PI * 2); ctx.fill(); }
        else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      ctx.restore();
    }
    if (el < duration || ps.length) {
      if (el < duration + 4000) requestAnimationFrame(loop);
      else c.remove();
    } else c.remove();
  };
  requestAnimationFrame(loop);
}
