/**
 * BroLegends: Töne. Alles aus dem Oszillator — für den ersten Wurf gibt es
 * keine Dateien, die geladen, lizenziert oder im Paket gewogen werden müssten.
 * Echte Klänge kommen später über das Klangwerkzeug (CLAUDE.md, Regel 4).
 */

let ctx: AudioContext | null = null;
let laut = 0.5;

/** Aus einer Geste heraus aufrufen: iOS lässt Ton nur nach einem Tippen zu. */
export function klangWecken(): void {
  try {
    const K = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!ctx && K) ctx = new K();
    void ctx?.resume();
  } catch {
    ctx = null;
  }
}

export function setzeLautstaerke(v: number): void {
  laut = v;
}

function ton(freq: number, dauer: number, o: { art?: OscillatorType; bis?: number; stark?: number; ab?: number } = {}): void {
  if (!ctx || ctx.state !== 'running' || laut <= 0) return;
  const t = ctx.currentTime + (o.ab ?? 0);
  const os = ctx.createOscillator();
  const g = ctx.createGain();
  os.type = o.art ?? 'sine';
  os.frequency.setValueAtTime(freq, t);
  if (o.bis) os.frequency.exponentialRampToValueAtTime(o.bis, t + dauer);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime((o.stark ?? 0.2) * laut, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  os.connect(g).connect(ctx.destination);
  os.start(t);
  os.stop(t + dauer + 0.02);
}

function rauschen(dauer: number, stark: number, filter: number): void {
  if (!ctx || ctx.state !== 'running' || laut <= 0) return;
  const n = Math.floor(ctx.sampleRate * dauer);
  const puffer = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = puffer.getChannelData(0);
  for (let i = 0; i < n; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const q = ctx.createBufferSource();
  q.buffer = puffer;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = filter;
  const g = ctx.createGain();
  g.gain.value = stark * laut;
  q.connect(f).connect(g).connect(ctx.destination);
  q.start();
}

export const klang = {
  schuss: (): void => ton(520, 0.08, { art: 'triangle', bis: 300, stark: 0.08 }),
  /**
   * Der Auto-Angriff, je Element ein eigener Ton (Nummer in `ELEMENT_REIHE`): Eis klirrt hell, Feuer faucht, Blitz
   * knistert kurz, Tier klatscht, Erde poltert, Dunkel haucht tief. Fremde Angriffe klingen leiser.
   */
  auto: (element: number, eigen = true): void => {
    const s = eigen ? 1 : 0.45;
    if (element === 0) {
      ton(1500, 0.07, { art: 'triangle', bis: 900, stark: 0.07 * s });
      ton(2300, 0.05, { art: 'sine', bis: 1700, stark: 0.04 * s, ab: 0.02 });
    } else if (element === 1) {
      rauschen(0.12, 0.1 * s, 1400);
      ton(260, 0.12, { art: 'sawtooth', bis: 140, stark: 0.06 * s });
    } else if (element === 2) {
      ton(1900, 0.045, { art: 'square', bis: 600, stark: 0.05 * s });
      rauschen(0.04, 0.09 * s, 5200);
    } else if (element === 3) {
      rauschen(0.09, 0.2 * s, 900);
      ton(190, 0.09, { art: 'sine', bis: 90, stark: 0.14 * s });
    } else if (element === 4) {
      ton(120, 0.14, { art: 'sine', bis: 60, stark: 0.2 * s });
      rauschen(0.1, 0.12 * s, 500);
    } else {
      ton(240, 0.16, { art: 'sawtooth', bis: 110, stark: 0.055 * s });
      ton(480, 0.12, { art: 'sine', bis: 180, stark: 0.04 * s, ab: 0.02 });
    }
  },
  treffer: (): void => rauschen(0.07, 0.12, 1800),
  wurf: (platz: number): void => {
    if (platz === 2) {
      ton(180, 0.5, { art: 'sawtooth', bis: 60, stark: 0.22 });
      rauschen(0.5, 0.25, 900);
    } else if (platz === 1) ton(700, 0.25, { art: 'square', bis: 240, stark: 0.1 });
    else ton(900, 0.16, { art: 'triangle', bis: 420, stark: 0.12 });
  },
  brocken: (): void => {
    ton(90, 0.6, { art: 'sine', bis: 35, stark: 0.5 });
    rauschen(0.5, 0.4, 600);
  },
  stufe: (): void => [523, 659, 784, 1047].forEach((f, i) => ton(f, 0.18, { art: 'triangle', stark: 0.14, ab: i * 0.07 })),
  kill: (): void => [392, 523, 784].forEach((f, i) => ton(f, 0.3, { art: 'square', stark: 0.12, ab: i * 0.1 })),
  tod: (): void => ton(330, 0.7, { art: 'sawtooth', bis: 70, stark: 0.18 }),
  turm: (): void => {
    ton(140, 0.8, { art: 'sawtooth', bis: 40, stark: 0.3 });
    rauschen(0.8, 0.35, 500);
  },
  drache: (): void => {
    ton(110, 1.1, { art: 'sawtooth', bis: 220, stark: 0.22 });
    ton(165, 1.1, { art: 'sawtooth', bis: 330, stark: 0.14, ab: 0.05 });
  },
  sieg: (): void => [523, 659, 784, 1047, 1319].forEach((f, i) => ton(f, 0.4, { art: 'triangle', stark: 0.18, ab: i * 0.12 })),
  niederlage: (): void => [392, 330, 262, 196].forEach((f, i) => ton(f, 0.45, { art: 'triangle', stark: 0.16, ab: i * 0.16 })),
  blitz: (): void => {
    rauschen(0.18, 0.35, 4200);
    ton(1400, 0.16, { art: 'sawtooth', bis: 180, stark: 0.16 });
  },
  tipp: (): void => ton(660, 0.05, { art: 'sine', stark: 0.08 }),
  /** Wirkzeit: ein Ton, der über die Dauer des Ausholens ansteigt — die Ult tiefer und kräftiger. */
  aufbau: (dauer: number, ult: boolean): void => ton(ult ? 110 : 260, dauer, { art: ult ? 'sawtooth' : 'triangle', bis: ult ? 330 : 780, stark: ult ? 0.09 : 0.06 }),
  /** Der Wurf ist abgebrochen: ein kurzer Ton, der abfällt. */
  abbruch: (): void => ton(420, 0.16, { art: 'square', bis: 140, stark: 0.07 }),
};
