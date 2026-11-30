"use client";

// Мөлдір лотерея барабаны: canvas 2D-дағы псевдо-3D (мектеп компьютеріне жеңіл).
type Ball = {
  n: number; x: number; y: number; vx: number; vy: number; z: number; vz: number;
  sprite: HTMLCanvasElement; enter: number; leaving: number;
};

const SCHEMES = [
  { a: "#fffdf6", b: "#f3e4bf", c: "#c99a45", text: "#0e1e45", ring: "#ffffff" },
  { a: "#fff2c6", b: "#e2bd62", c: "#9a6f24", text: "#0e1e45", ring: "#fffaf0" },
  { a: "#6c82c2", b: "#1b2f63", c: "#0a1430", text: "#f6dd98", ring: "#fffaf0" },
];

export class Drum {
  private c: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private balls: Ball[] = [];
  private w = 0; private h = 0; private dpr = 1;
  private cx = 0; private cy = 0; private R = 100; private br = 12;
  private speed = 0.06; private target = 0.06;
  private phase = 0;
  private raf = 0;
  private last = 0;
  private revealN: number | null = null;
  private revealT = 0;
  private ro: ResizeObserver;
  private onVis = () => {
    cancelAnimationFrame(this.raf);
    if (!document.hidden) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
  };

  constructor(canvas: HTMLCanvasElement) {
    this.c = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
    document.addEventListener("visibilitychange", this.onVis);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    // Қаріп жүктелгеннен кейін шарлардағы нөмірлерді қайта салу
    document.fonts?.load('800 40px "Unbounded"').then(() => {
      for (const b of this.balls) b.sprite = this.makeSprite(b.n);
    }).catch(() => {});
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    document.removeEventListener("visibilitychange", this.onVis);
  }

  private resize() {
    const w = this.c.clientWidth, h = this.c.clientHeight;
    if (!w || !h) return;
    const oldR = this.R, ocx = this.cx, ocy = this.cy;
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.w = w; this.h = h;
    this.c.width = Math.round(w * this.dpr); this.c.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.R = Math.max(60, Math.min(w * 0.4, h * 0.4));
    this.cx = w / 2; this.cy = h * 0.43;
    this.br = this.R * 0.118;
    const k = this.R / oldR;
    for (const b of this.balls) {
      b.x = this.cx + (b.x - ocx) * k; b.y = this.cy + (b.y - ocy) * k;
      b.sprite = this.makeSprite(b.n);
    }
  }

  private makeSprite(n: number, k = 1): HTMLCanvasElement {
    const s = Math.ceil(this.br * 2 * this.dpr * 1.25 * k);
    const cv = document.createElement("canvas");
    cv.width = s; cv.height = s;
    const g = cv.getContext("2d")!;
    const r = s / 2 / 1.25;
    const m = s / 2;
    const sc = SCHEMES[n % 3];
    const grad = g.createRadialGradient(m - r * 0.35, m - r * 0.4, r * 0.1, m, m, r);
    grad.addColorStop(0, sc.a); grad.addColorStop(0.55, sc.b); grad.addColorStop(1, sc.c);
    g.fillStyle = grad;
    g.beginPath(); g.arc(m, m, r, 0, Math.PI * 2); g.fill();
    // нөмір дискісі
    g.fillStyle = sc.ring;
    g.globalAlpha = n % 3 === 2 ? 0.0 : 0.85;
    g.beginPath(); g.arc(m, m, r * 0.58, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
    if (n % 3 === 2) {
      g.strokeStyle = "rgba(246,221,152,0.85)"; g.lineWidth = r * 0.06;
      g.beginPath(); g.arc(m, m, r * 0.6, 0, Math.PI * 2); g.stroke();
    }
    g.fillStyle = sc.text;
    g.font = `800 ${Math.round(r * 0.44)}px "Unbounded", "Montserrat", sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(String(n).padStart(3, "0"), m, m + r * 0.04);
    // жылтыр
    const hl = g.createRadialGradient(m - r * 0.38, m - r * 0.45, 0, m - r * 0.38, m - r * 0.45, r * 0.5);
    hl.addColorStop(0, "rgba(255,255,255,0.95)"); hl.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = hl;
    g.beginPath(); g.arc(m, m, r, 0, Math.PI * 2); g.fill();
    return cv;
  }

  setBalls(nums: number[]) {
    const want = new Set(nums);
    for (const b of this.balls) if (!want.has(b.n) && b.n !== this.revealN) b.leaving = b.leaving || 1;
    const have = new Set(this.balls.map((b) => b.n));
    for (const n of nums) {
      if (have.has(n)) {
        const b = this.balls.find((x) => x.n === n)!;
        b.leaving = 0;
        continue;
      }
      this.balls.push({
        n, x: this.cx + (Math.random() - 0.5) * this.R * 0.6, y: this.cy - this.R * 0.75,
        vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 2, z: Math.random() * 2 - 1, vz: 0,
        sprite: this.makeSprite(n), enter: 0, leaving: 0,
      });
    }
  }

  setSpeed(v: number) { this.target = Math.max(0, Math.min(1, v)); }
  private revealSprite: HTMLCanvasElement | null = null;
  reveal(n: number | null) {
    this.revealN = n; this.revealT = 0;
    this.revealSprite = n === null ? null : this.makeSprite(n, 2.7);
  }

  private step(dt: number) {
    this.speed += (this.target - this.speed) * Math.min(1, 0.05 * dt);
    this.phase += (0.004 + this.speed * 0.11) * dt;
    const { cx, cy, R, br } = this;
    const lim = R - br * 1.05;
    const g = 0.22 * (R / 200) * dt;
    for (const b of this.balls) {
      if (b.enter < 1) b.enter = Math.min(1, b.enter + 0.04 * dt);
      if (b.leaving) b.leaving = Math.min(30, b.leaving + dt);
      if (b.n === this.revealN) continue;
      b.vy += g;
      if (this.speed > 0.12) {
        // ауа ағыны + айналма күш
        const dx = b.x - cx, dy = b.y - cy;
        const d = Math.hypot(dx, dy) || 1;
        const sw = this.speed * 0.55 * (R / 200) * dt;
        b.vx += (-dy / d) * sw + (Math.random() - 0.5) * this.speed * 1.6 * dt;
        b.vy += (dx / d) * sw * 0.6 - (b.y > cy ? this.speed * 0.7 * (R / 200) * dt * (0.6 + Math.random()) : 0);
        b.vz += (Math.random() - 0.5) * 0.04 * this.speed * dt;
      } else {
        b.vx += (Math.random() - 0.5) * 0.04 * dt;
      }
      b.vz *= 0.97; b.z += b.vz * dt;
      if (b.z > 1) { b.z = 1; b.vz *= -0.6; } if (b.z < -1) { b.z = -1; b.vz *= -0.6; }
      const damp = Math.pow(this.speed > 0.12 ? 0.992 : 0.975, dt);
      b.vx *= damp; b.vy *= damp;
      const maxV = 9 * (R / 200) * (0.5 + this.speed);
      const v = Math.hypot(b.vx, b.vy);
      if (v > maxV) { b.vx = (b.vx / v) * maxV; b.vy = (b.vy / v) * maxV; }
      b.x += b.vx * dt; b.y += b.vy * dt;
      const dx = b.x - cx, dy = b.y - cy;
      const d = Math.hypot(dx, dy);
      if (d > lim) {
        const nx = dx / d, ny = dy / d;
        b.x = cx + nx * lim; b.y = cy + ny * lim;
        const vn = b.vx * nx + b.vy * ny;
        if (vn > 0) { b.vx -= 1.75 * vn * nx; b.vy -= 1.75 * vn * ny; }
        // қабырға айналып, шарларды ілестіреді
        const tang = this.speed * 1.4 * (R / 200);
        b.vx += -ny * tang; b.vy += nx * tang;
      }
    }
    // шар-шар соқтығысы
    const bs = this.balls;
    const min = br * 1.9;
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i];
      if (a.n === this.revealN) continue;
      for (let j = i + 1; j < bs.length; j++) {
        const b = bs[j];
        if (b.n === this.revealN) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        const ov = (min - d) / 2;
        a.x -= nx * ov; a.y -= ny * ov; b.x += nx * ov; b.y += ny * ov;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const imp = rel * 0.9;
          a.vx += imp * nx; a.vy += imp * ny; b.vx -= imp * nx; b.vy -= imp * ny;
        }
      }
    }
    this.balls = bs.filter((b) => b.leaving < 30);
    if (this.revealN !== null) this.revealT = Math.min(1, this.revealT + 0.022 * dt);
  }

  private loop = (t: number) => {
    const dt = Math.min(3, (t - this.last) / 16.7);
    this.last = t;
    if (this.w) {
      this.step(dt);
      this.draw();
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private draw() {
    const { ctx, w, h, cx, cy, R } = this;
    ctx.clearRect(0, 0, w, h);

    // Тұғыр (stand)
    const baseY = cy + R * 1.02;
    const sh = ctx.createRadialGradient(cx, baseY + R * 0.32, 0, cx, baseY + R * 0.32, R * 0.95);
    sh.addColorStop(0, "rgba(120,85,30,0.28)"); sh.addColorStop(1, "rgba(120,85,30,0)");
    ctx.fillStyle = sh;
    ctx.beginPath(); ctx.ellipse(cx, baseY + R * 0.32, R * 0.95, R * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    const gold = ctx.createLinearGradient(cx - R * 0.6, 0, cx + R * 0.6, 0);
    gold.addColorStop(0, "#8a6420"); gold.addColorStop(0.3, "#f3d98a"); gold.addColorStop(0.55, "#c89a42");
    gold.addColorStop(0.8, "#fbefc5"); gold.addColorStop(1, "#8a6420");
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(cx - R * 0.16, cy + R * 0.9);
    ctx.lineTo(cx + R * 0.16, cy + R * 0.9);
    ctx.lineTo(cx + R * 0.55, baseY + R * 0.26);
    ctx.lineTo(cx - R * 0.55, baseY + R * 0.26);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx, baseY + R * 0.26, R * 0.62, R * 0.09, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#0e1e45";
    ctx.beginPath(); ctx.ellipse(cx, baseY + R * 0.18, R * 0.42, R * 0.045, 0, 0, Math.PI * 2); ctx.fill();

    // Шыны сфера — артқы жағы
    const glass = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
    glass.addColorStop(0, "rgba(255,255,255,0.55)");
    glass.addColorStop(0.7, "rgba(240,228,200,0.22)");
    glass.addColorStop(1, "rgba(200,160,80,0.32)");
    ctx.fillStyle = glass;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

    // меридиандар (айналу әсері)
    const M = 7;
    const drawMeridians = (front: boolean) => {
      for (let i = 0; i < M; i++) {
        const a = this.phase + (i * Math.PI) / M;
        const s = Math.sin(a), co = Math.cos(a);
        const isFront = co > 0;
        if (isFront !== front) continue;
        ctx.strokeStyle = front ? `rgba(184,137,47,${0.2 + 0.25 * Math.abs(co)})` : `rgba(184,137,47,${0.1 + 0.1 * Math.abs(co)})`;
        ctx.lineWidth = front ? 1.6 : 1;
        ctx.beginPath(); ctx.ellipse(cx, cy, Math.abs(s) * R, R, 0, 0, Math.PI * 2); ctx.stroke();
      }
    };
    drawMeridians(false);
    // параллель сақиналар
    ctx.strokeStyle = "rgba(184,137,47,0.16)"; ctx.lineWidth = 1;
    for (const lat of [-0.5, 0, 0.5]) {
      const r = Math.cos(lat) * R;
      ctx.beginPath(); ctx.ellipse(cx, cy + Math.sin(lat) * R, r, r * 0.16, 0, 0, Math.PI * 2); ctx.stroke();
    }

    // Шарлар (тереңдігі бойынша)
    const sorted = [...this.balls].sort((a, b) => a.z - b.z);
    for (const b of sorted) {
      if (b.n === this.revealN) continue;
      const sc = (0.82 + 0.18 * (b.z + 1) / 2) * (0.4 + 0.6 * b.enter) * (b.leaving ? Math.max(0, 1 - b.leaving / 30) : 1);
      const size = this.br * 2 * 1.25 * sc;
      ctx.globalAlpha = 0.72 + 0.28 * (b.z + 1) / 2;
      ctx.drawImage(b.sprite, b.x - size / 2, b.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;

    drawMeridians(true);
    // Шыны жылтыры
    const hl = ctx.createRadialGradient(cx - R * 0.45, cy - R * 0.5, 0, cx - R * 0.45, cy - R * 0.5, R * 0.55);
    hl.addColorStop(0, "rgba(255,255,255,0.7)"); hl.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = hl;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = R * 0.025;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.93, Math.PI * 1.08, Math.PI * 1.42); ctx.stroke();

    // Алтын жиек және экватор шеңбері
    const rim = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    rim.addColorStop(0, "#fbefc5"); rim.addColorStop(0.35, "#c89a42"); rim.addColorStop(0.6, "#f3d98a"); rim.addColorStop(1, "#8a6420");
    ctx.strokeStyle = rim; ctx.lineWidth = Math.max(3, R * 0.035);
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = Math.max(4, R * 0.05);
    ctx.beginPath(); ctx.ellipse(cx, cy, R * 1.04, R * 0.2, 0, 0, Math.PI); ctx.stroke();
    // ось бекіткіштері
    ctx.fillStyle = rim;
    for (const sx of [-1, 1]) {
      ctx.beginPath(); ctx.arc(cx + sx * R * 1.04, cy, R * 0.06, 0, Math.PI * 2); ctx.fill();
    }

    // Жеңімпаз шары
    if (this.revealN !== null) {
      const b = this.balls.find((x) => x.n === this.revealN);
      if (b) {
        const e = 1 - Math.pow(1 - this.revealT, 3);
        const x = b.x + (cx - b.x) * e, y = b.y + (cy - b.y) * e;
        const size = this.br * 2 * 1.25 * (1 + 1.6 * e);
        const halo = ctx.createRadialGradient(x, y, 0, x, y, size * 1.1);
        halo.addColorStop(0, `rgba(255,236,170,${0.85 * e})`); halo.addColorStop(1, "rgba(255,236,170,0)");
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(x, y, size * 1.1, 0, Math.PI * 2); ctx.fill();
        ctx.drawImage(this.revealSprite ?? b.sprite, x - size / 2, y - size / 2, size, size);
      }
    }
  }
}
