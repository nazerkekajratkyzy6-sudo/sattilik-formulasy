"use client";

import { useEffect, useRef } from "react";

/** Алтын шаң — жеңіл canvas бөлшектері (әлсіз компьютерге де ауыр емес). */
function GoldDust({ count = 46 }: { count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, raf = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const resize = () => {
      w = c.clientWidth; h = c.clientHeight;
      c.width = w * dpr; c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);
    const ps = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: 0.6 + Math.random() * 2.2, vy: 0.08 + Math.random() * 0.28,
      vx: (Math.random() - 0.5) * 0.12, ph: Math.random() * Math.PI * 2, sp: 0.01 + Math.random() * 0.03,
    }));
    let last = performance.now();
    const loop = (t: number) => {
      const dt = Math.min(50, t - last) / 16.7; last = t;
      ctx.clearRect(0, 0, w, h);
      for (const p of ps) {
        p.y -= p.vy * dt; p.x += p.vx * dt; p.ph += p.sp * dt;
        if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
        const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(p.ph));
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        g.addColorStop(0, `rgba(255,236,170,${a})`);
        g.addColorStop(0.35, `rgba(214,168,69,${a * 0.6})`);
        g.addColorStop(1, "rgba(214,168,69,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 4, 0, Math.PI * 2); ctx.fill();
      }
      if (!reduce) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const vis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); }
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [count]);
  return <canvas ref={ref} aria-hidden />;
}

function Icosa() {
  // Икосаэдрдің проекциясы (алтын сымды фигура)
  const pts = [
    [50, 2], [93, 27], [93, 73], [50, 98], [7, 73], [7, 27],
    [50, 30], [72, 62], [28, 62],
  ];
  const edges = [
    [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
    [0, 6], [1, 6], [5, 6], [1, 7], [2, 7], [3, 7], [3, 8], [4, 8], [5, 8], [6, 7], [7, 8], [8, 6],
  ];
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <defs>
        <linearGradient id="gl" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6dd98" />
          <stop offset="0.5" stopColor="#b8892f" />
          <stop offset="1" stopColor="#e2bd62" />
        </linearGradient>
        <linearGradient id="gf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="rgba(255,246,220,0.55)" />
          <stop offset="1" stopColor="rgba(226,189,98,0.12)" />
        </linearGradient>
      </defs>
      <polygon points={pts.slice(0, 6).map((p) => p.join(",")).join(" ")} fill="url(#gf)" />
      {edges.map(([a, b], i) => (
        <line key={i} x1={pts[a][0]} y1={pts[a][1]} x2={pts[b][0]} y2={pts[b][1]} stroke="url(#gl)" strokeWidth="1.1" />
      ))}
      {pts.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r="1.8" fill="#d6a94c" />
      ))}
    </svg>
  );
}

function Torus() {
  return (
    <svg viewBox="0 0 120 120" aria-hidden>
      <defs>
        <linearGradient id="tg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbefc5" />
          <stop offset="0.45" stopColor="#c89a42" />
          <stop offset="1" stopColor="#8a6420" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="60" rx="52" ry="20" fill="none" stroke="url(#tg)" strokeWidth="9" opacity="0.9" />
      <ellipse cx="60" cy="56" rx="50" ry="17" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="1.5" />
    </svg>
  );
}

export default function Backdrop({ variant = "phone" }: { variant?: "phone" | "board" }) {
  const board = variant === "board";
  return (
    <div className="bg" aria-hidden>
      <div className="bg-ray" />
      <GoldDust count={board ? 60 : 34} />
      {board ? (
        <>
          <div className="orb" style={{ width: 56, height: 56, top: "44%", right: "25.6%", animationDelay: "-3s" }} />
          <div className="orb navy" style={{ width: 58, height: 58, top: "66%", left: "16%", animationDelay: "-7s" }} />
          <div className="orb" style={{ width: 30, height: 30, top: "18%", left: "27%", animationDelay: "-1s" }} />
          <div className="cube-wrap" style={{ top: "70%", left: "4%", ["--s" as string]: "70px" }}>
            <div className="cube"><i /><i /><i /><i /><i /><i /></div>
          </div>
          <div className="poly" style={{ width: 110, height: 110, top: "56%", left: "27%", opacity: 0.85, animationDelay: "-5s" }}><Icosa /></div>
          <div className="poly" style={{ width: 100, height: 100, top: "62%", right: "26.5%", opacity: 0.7, animationDelay: "-9s" }}><Torus /></div>
          <span className="sym" style={{ fontSize: 110, top: "30%", left: "26.5%", opacity: 0.5 }}>π</span>
          <span className="sym" style={{ fontSize: 100, top: "16%", right: "26%", opacity: 0.45, animationDelay: "-4s" }}>∑</span>
          <span className="sym" style={{ fontSize: 90, top: "64%", left: "14%", opacity: 0.4, animationDelay: "-8s" }}>√</span>
          <span className="sym" style={{ fontSize: 110, bottom: "20%", left: "30%", opacity: 0.35, animationDelay: "-11s" }}>∞</span>
        </>
      ) : (
        <>
          <div className="orb" style={{ width: 70, height: 70, top: "4%", right: "-14px", animationDelay: "-3s" }} />
          <div className="orb navy" style={{ width: 38, height: 38, bottom: "12%", left: "-8px", animationDelay: "-7s" }} />
          <div className="orb" style={{ width: 24, height: 24, bottom: "30%", right: "6%", animationDelay: "-1s" }} />
          <div className="cube-wrap" style={{ top: "80%", right: "8%", ["--s" as string]: "44px" }}>
            <div className="cube"><i /><i /><i /><i /><i /><i /></div>
          </div>
          <div className="poly" style={{ width: 74, height: 74, top: "40%", left: "-26px", opacity: 0.8, animationDelay: "-5s" }}><Icosa /></div>
          <div className="poly" style={{ width: 80, height: 80, bottom: "2%", left: "58%", opacity: 0.6, animationDelay: "-9s" }}><Torus /></div>
          <span className="sym" style={{ fontSize: 54, top: "2%", left: "4%", opacity: 0.5 }}>π</span>
          <span className="sym" style={{ fontSize: 52, top: "56%", right: "1%", opacity: 0.4, animationDelay: "-4s" }}>∑</span>
          <span className="sym" style={{ fontSize: 50, bottom: "5%", left: "9%", opacity: 0.4, animationDelay: "-8s" }}>√</span>
          <span className="sym" style={{ fontSize: 56, bottom: "22%", left: "4%", opacity: 0.35, animationDelay: "-11s" }}>∞</span>
        </>
      )}
    </div>
  );
}
