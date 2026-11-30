"use client";

// Дыбыс эффектілері Web Audio арқылы синтезделеді — сыртқы файлдар қажет емес.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;

export function setSoundEnabled(v: boolean) {
  enabled = v;
  if (master && ctx) master.gain.setTargetAtTime(v ? 0.7 : 0, ctx.currentTime, 0.05);
}
export function isSoundEnabled() {
  return enabled;
}

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = enabled ? 0.7 : 0;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Пайдаланушы әрекетінен кейін шақыру (браузер саясаты). */
export function unlockAudio() {
  ac();
}

function tone(freq: number, start: number, dur: number, vol: number, type: OscillatorType = "sine", dest?: AudioNode) {
  const c = ac();
  if (!c || !master) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g);
  g.connect(dest ?? master);
  o.start(start);
  o.stop(start + dur + 0.05);
}

export function tick(vol = 0.12) {
  const c = ac();
  if (!c || !enabled) return;
  const t = c.currentTime;
  tone(2400 + Math.random() * 600, t, 0.035, vol, "square");
  tone(900, t, 0.05, vol * 0.6, "triangle");
}

export function lockSound() {
  const c = ac();
  if (!c || !enabled || !master) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(320, t);
  o.frequency.exponentialRampToValueAtTime(90, t + 0.18);
  g.gain.setValueAtTime(0.5, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + 0.32);
  tone(1760, t, 0.25, 0.08, "triangle");
}

/** Барабан айналу дыбысы: шу + сылдыр. speed 0..1 */
export function startSpinSound() {
  const c = ac();
  if (!c || !master) return { setSpeed: (_: number) => {}, stop: () => {} };
  const len = c.sampleRate * 2;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.6;
  const src = c.createBufferSource();
  src.buffer = buf; src.loop = true;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.8;
  const g = c.createGain();
  g.gain.value = 0;
  src.connect(bp); bp.connect(g); g.connect(master);
  const rumble = c.createOscillator();
  rumble.type = "triangle"; rumble.frequency.value = 58;
  const rg = c.createGain(); rg.gain.value = 0;
  rumble.connect(rg); rg.connect(master);
  src.start(); rumble.start();
  let speed = 0;
  let alive = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const schedule = () => {
    if (!alive) return;
    if (speed > 0.03 && enabled) tick(0.05 + speed * 0.07);
    const interval = 260 - speed * 215;
    timer = setTimeout(schedule, interval * (0.8 + Math.random() * 0.4));
  };
  schedule();
  return {
    setSpeed(v: number) {
      speed = Math.max(0, Math.min(1, v));
      const t = c.currentTime;
      g.gain.setTargetAtTime(speed * 0.22, t, 0.08);
      rg.gain.setTargetAtTime(speed * 0.12, t, 0.08);
      bp.frequency.setTargetAtTime(400 + speed * 900, t, 0.1);
    },
    stop() {
      alive = false;
      if (timer) clearTimeout(timer);
      const t = c.currentTime;
      g.gain.setTargetAtTime(0, t, 0.08);
      rg.gain.setTargetAtTime(0, t, 0.08);
      src.stop(t + 0.5); rumble.stop(t + 0.5);
    },
  };
}

/** Жеңіс фанфарасы */
export function winSound() {
  const c = ac();
  if (!c || !enabled) return;
  const t = c.currentTime + 0.02;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, i) => {
    tone(f, t + i * 0.11, 0.5, 0.22, "triangle");
    tone(f * 2, t + i * 0.11, 0.35, 0.05, "sine");
  });
  const chordT = t + 0.5;
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f) => {
    tone(f, chordT, 2.2, 0.12, "triangle");
    tone(f * 2.01, chordT, 1.6, 0.025, "sine");
  });
  tone(130.81, chordT, 1.8, 0.25, "sine");
  for (let i = 0; i < 14; i++) {
    tone(1800 + Math.random() * 2600, chordT + 0.1 + i * 0.09, 0.4, 0.04, "sine");
  }
}

/** Қысқа нәзік дыбыс (билет шыққанда) */
export function chime() {
  const c = ac();
  if (!c || !enabled) return;
  const t = c.currentTime + 0.01;
  [880, 1318.5, 1760].forEach((f, i) => tone(f, t + i * 0.08, 0.6, 0.12, "sine"));
}
