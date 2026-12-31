// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/waffenklang.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Waffenklang (23.12., Niklas: „deutlich epischer“): Schüsse aus Schichten, Hall nach Ort, ferne Schüsse dumpf und verzögert,
// Quellenbudget, Begrenzer am Ausgang und ein seltener Kommando-Akzent. Keine Dateien – alles aus Rauschen und Tönen.
// Die Bausteine nehmen den Kontext als Argument, damit werkzeug/proben/waffenklang.cjs sie im OfflineAudioContext rechnen kann;
// die reinen Rechenteile (Rezepte, Ferne, Hallantwort, Budget, Akzent) prüft waffenklang.test.ts ohne WebAudio.

export type Raum = 'strasse' | 'raum' | 'platz';
export const RAEUME: readonly Raum[] = ['strasse', 'raum', 'platz'];
/** Schall in Luft, m/s – ferne Schüsse kommen um abstand/SCHALL später an */
export const SCHALL = 343;
type Zufall = () => number;

// ───────────────────────── Rezepte ─────────────────────────

/** Ein Zweig aus dem gemeinsamen Rauschpuffer: eigener Filter und eigene Hüllkurve, Beginn `ab` s nach dem Schuss */
export interface Zweig { art: BiquadFilterType; hz: number; hzEnde?: number; q: number; ab: number; dauer: number; laut: number; anstieg?: number }
export interface Rezept {
  /** Rauschschichten: [0] harter Anschlag, [1] Körper/Druckwelle, ab [2] Mechanik (Schlitten, Kammer, Pumpe) */
  rausch: Zweig[];
  /** tiefer Druck: Sinus fällt von `von` auf `bis` Hz */
  druck: { von: number; bis: number; dauer: number; laut: number };
  /** Anteil in den Ortshall (Straße/Raum/Platz) */
  hall: number;
  /** zusätzlich in den langen Nachhall (offener Platz), unabhängig vom Ort – Jagdgewehr rollt über die Dächer */
  weit: number;
  /** ab hier unhörbar (m) */
  reichweite: number;
  laut: number;
}
const an = (art: BiquadFilterType, hz: number, q: number, dauer: number, laut: number, ab = 0, hzEnde?: number, anstieg?: number): Zweig => ({ art, hz, q, ab, dauer, laut, hzEnde, anstieg });

/** Jede Waffe eigen, mit geschlossenen Augen zu erkennen:
 *  Pistole trocken und kurz · Revolver schwer, tiefer Druck · MP schnell und hell · Sturmgewehr hart, knallender Anschlag ·
 *  Schrot breit, tief, Pumpe danach · Jagdgewehr scharfer Knall mit langem Nachhall und Kammer · Werfer dumpfer Abschuss und Fauchen */
export const REZEPTE: Record<string, Rezept> = {
  pistole: {
    rausch: [an('bandpass', 3400, 0.8, 0.035, 1.0), an('lowpass', 2300, 0.7, 0.15, 0.75, 0, 380), an('bandpass', 5200, 5, 0.02, 0.28, 0.03), an('bandpass', 3100, 6, 0.024, 0.22, 0.056)],
    druck: { von: 155, bis: 58, dauer: 0.09, laut: 0.7 }, hall: 0.32, weit: 0, reichweite: 250, laut: 1,
  },
  revolver: {
    rausch: [an('bandpass', 2500, 0.7, 0.05, 1.15), an('lowpass', 1700, 0.8, 0.36, 1.1, 0, 220), an('bandpass', 6400, 8, 0.012, 0.3, 0)],
    druck: { von: 92, bis: 34, dauer: 0.25, laut: 1.15 }, hall: 0.55, weit: 0.12, reichweite: 250, laut: 1.05,
  },
  mp: {
    rausch: [an('bandpass', 4000, 0.8, 0.018, 1.0), an('lowpass', 3800, 0.7, 0.075, 0.65, 0, 800), an('bandpass', 6600, 6, 0.012, 0.35, 0.02)],
    druck: { von: 230, bis: 95, dauer: 0.045, laut: 0.4 }, hall: 0.22, weit: 0, reichweite: 250, laut: 0.95,
  },
  sturm: {
    rausch: [an('bandpass', 3700, 1.1, 0.024, 1.1), an('lowpass', 2900, 0.8, 0.15, 0.85, 0, 450), an('bandpass', 4300, 5, 0.016, 0.32, 0.026)],
    druck: { von: 135, bis: 48, dauer: 0.1, laut: 0.8 }, hall: 0.38, weit: 0.05, reichweite: 400, laut: 0.98,
  },
  schrot: {
    rausch: [an('bandpass', 1900, 0.5, 0.045, 1.15), an('lowpass', 1400, 0.6, 0.5, 1.35, 0, 170), an('lowpass', 5200, 0.5, 0.09, 0.4, 0, 1500),
      an('bandpass', 1800, 4, 0.07, 0.26, 0.38, 2600, 0.01), an('bandpass', 2500, 4, 0.06, 0.3, 0.52, 1700, 0.005)], // Pumpe zurück, vor
    druck: { von: 78, bis: 30, dauer: 0.3, laut: 1.25 }, hall: 0.5, weit: 0.1, reichweite: 250, laut: 1.1,
  },
  gewehr: {
    rausch: [an('bandpass', 3000, 0.7, 0.05, 1.3), an('lowpass', 2500, 0.7, 0.5, 1.1, 0, 300),
      an('bandpass', 2600, 5, 0.06, 0.22, 0.5, 3400, 0.006), an('bandpass', 3400, 5, 0.05, 0.26, 0.66, 2400, 0.004)], // Kammer auf, zu
    druck: { von: 110, bis: 30, dauer: 0.32, laut: 1.05 }, hall: 0.55, weit: 0.6, reichweite: 400, laut: 1.15,
  },
  werfer: {
    rausch: [an('lowpass', 900, 0.8, 0.45, 1.2, 0, 150), an('bandpass', 2000, 0.6, 0.06, 0.8), an('bandpass', 2800, 0.9, 1.0, 0.5, 0.02, 900, 0.05)], // Abschuss, Knall, Fauchen
    druck: { von: 85, bis: 35, dauer: 0.35, laut: 1.0 }, hall: 0.5, weit: 0.3, reichweite: 300, laut: 1.0,
  },
};
export const rezept = (art: string): Rezept => REZEPTE[art] ?? REZEPTE.pistole;
/** Länge eines Schusses ohne Hall (s) */
export const rezeptLaenge = (r: Rezept) => Math.max(r.druck.dauer, ...r.rausch.map((z) => z.ab + z.dauer));

// ───────────────────────── Ferne ─────────────────────────

/** wie nachAbstand in klang.ts: lauter in der Nähe */
export const nahLaut = (d: number, weit: number) => Math.max(0, 1 - d / weit) ** 1.6;
export interface Ferne { trocken: number; nass: number; tiefpass: number; verzug: number; schichten: number[] | null }
/** Ferner Schuss: direkter Anteil fällt schneller als der Hall, Höhen gehen zuerst verloren, Ankunft nach Schalllaufzeit.
 *  Detailstufen sparen Knoten: ab 40 m nur Anschlag und Körper (die Mechanik hört dort niemand), ab 110 m nur noch der Körper. */
export function ferne(d: number, reichweite: number): Ferne {
  const a = Math.max(0, d);
  return {
    trocken: nahLaut(a, reichweite),
    nass: Math.max(0, 1 - a / (reichweite * 1.3)) ** 0.9,
    tiefpass: Math.max(600, Math.min(16000, 16000 * Math.exp(-a / 80))),
    verzug: a / SCHALL,
    schichten: a > 110 ? [1] : a > 40 ? [0, 1] : null,
  };
}

/** Kleine Abweichung je Schuss, damit Dauerfeuer nicht maschinell klingt: Tonhöhe ±5 %, Lautstärke ±12 %, Filter ±8 %, Mechanik-Zeit ±12 % */
export function abweichung(z: Zufall) {
  return { ton: 0.95 + z() * 0.1, laut: 0.88 + z() * 0.24, filter: 0.92 + z() * 0.16, zeit: 0.88 + z() * 0.24 };
}

// ───────────────────────── Hallantwort ─────────────────────────

/** Nachhall-Antwort je Ort, einmal erzeugt und dann im ConvolverNode wiederverwendet.
 *  Straße: kurz und dicht, Flatterecho zwischen den Fassaden (~12 m → 35 ms). Raum: trocken, 0,3 s. Platz: weit, Vorverzögerung,
 *  späte Echos der fernen Häuser. Rückgabe [links, rechts], Energie je Kanal auf 1 gebracht. */
export const HALL: Record<Raum, { dauer: number; t60: number; vor: number; echos: [number, number][]; dunkel: number }> = {
  strasse: { dauer: 1.1, t60: 0.85, vor: 0.006, echos: [[0.018, 0.5], [0.035, 0.42], [0.053, 0.33], [0.07, 0.26], [0.088, 0.2], [0.105, 0.15], [0.123, 0.11]], dunkel: 0.55 },
  raum: { dauer: 0.42, t60: 0.3, vor: 0.002, echos: [[0.004, 0.45], [0.007, 0.35], [0.011, 0.3], [0.016, 0.2]], dunkel: 0.75 },
  platz: { dauer: 2.6, t60: 2.1, vor: 0.05, echos: [[0.28, 0.35], [0.55, 0.22], [0.83, 0.12]], dunkel: 0.4 },
};
export function hallAntwort(raum: Raum, sr: number, z: Zufall): [Float32Array, Float32Array] {
  const h = HALL[raum], n = Math.max(1, Math.round(h.dauer * sr)), aus: Float32Array[] = [];
  for (let k = 0; k < 2; k++) {
    const d = new Float32Array(n);
    let y = 0;
    for (let i = Math.round(h.vor * sr); i < n; i++) {
      const t = i / sr, huelle = Math.exp((-6.9 * t) / h.t60);
      const a = 0.9 - (0.9 - 0.12) * Math.min(1, (t / h.t60) * h.dunkel * 1.6); // später dunkler
      y += a * ((z() * 2 - 1) - y);
      d[i] = y * huelle;
    }
    for (const [t, v] of h.echos) { // Echos links/rechts leicht versetzt – Breite zwischen den Häusern
      const i = Math.round((t + (k ? 0.0013 : 0)) * sr); if (i < n) d[i] += (k ? 0.85 : 1) * v * 6;
    }
    let e = 0; for (let i = 0; i < n; i++) e += d[i] * d[i];
    const s = e > 0 ? 1 / Math.sqrt(e) : 0; for (let i = 0; i < n; i++) d[i] *= s;
    aus.push(d);
  }
  return [aus[0], aus[1]];
}

// ───────────────────────── Begrenzer ─────────────────────────

/** Kurve des Sicherheitsbegrenzers hinter dem Kompressor. Eingang vorher halbiert (Bereich ±2 → ±1), bis 0,7 linear,
 *  darüber weich gegen 0,98 – der Ausgang bleibt immer unter 0 dBFS. */
export function weichKurve(n = 4097): Float32Array<ArrayBuffer> {
  const k = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const s = ((i / (n - 1)) * 2 - 1) * 2, a = Math.abs(s);
    k[i] = Math.sign(s) * (a <= 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28));
  }
  return k;
}

// ───────────────────────── Quellenbudget ─────────────────────────

export interface Ereignis { ende: number; laut: number; n: number; waffe: boolean; quellen: { stop(t?: number): void }[]; g?: { gain: AudioParam } }
/** Höchstens `grenze` gleichzeitige Tonquellen (PC 60, Handy 30). Ist kein Platz, fällt zuerst das Leiseste weg: ein neuer Klang,
 *  der leiser ist als alles Laufende, wird gar nicht erst gebaut, sonst werden die leisesten laufenden kurz ausgeblendet.
 *  `waffenDichte` drückt Schüsse im Dauerfeuer etwas, damit Zombies und Schreie (gehen nicht über den Faktor) hörbar bleiben. */
export class Stimmen {
  laufend: Ereignis[] = [];
  fest = 0;
  weggelassen = 0;
  abgeschnitten = 0;
  constructor(public grenze = 60) {}
  aufraeumen(jetzt: number) { if (this.laufend.some((e) => e.ende <= jetzt)) this.laufend = this.laufend.filter((e) => e.ende > jetzt); }
  zahl(jetzt: number) { this.aufraeumen(jetzt); let n = this.fest; for (const e of this.laufend) n += e.n; return n; }
  /** Platz für `n` Quellen eines Klangs der Lautheit `laut` schaffen; false = nicht bauen */
  platz(jetzt: number, n: number, laut: number): boolean {
    let frei = this.grenze - this.zahl(jetzt);
    if (frei >= n) return true;
    const leise = this.laufend.filter((e) => e.laut < laut && e.n > 0).sort((a, b) => a.laut - b.laut);
    let bedarf = n - frei; for (const e of leise) { if (bedarf <= 0) break; bedarf -= e.n; }
    if (bedarf > 0) { this.weggelassen++; return false; }
    for (const e of leise) { if (frei >= n) break; const m = e.n; this.abschneiden(e, jetzt); frei += m; }
    return true;
  }
  abschneiden(e: Ereignis, jetzt: number) {
    if (e.g) { try { e.g.gain.cancelScheduledValues(jetzt); e.g.gain.setValueAtTime(e.g.gain.value, jetzt); e.g.gain.linearRampToValueAtTime(0, jetzt + 0.015); } catch { /* schon gestoppt */ } }
    for (const q of e.quellen) { try { q.stop(jetzt + 0.02); } catch { /* schon gestoppt */ } }
    e.n = 0; e.ende = jetzt; this.abgeschnitten++;
    this.laufend = this.laufend.filter((x) => x !== e);
  }
  anmelden(e: Ereignis) { this.laufend.push(e); return e; }
  /** Faktor für neue Schüsse: 1 bei Stille, ~0,5 bei dichtem Gefecht in der Nähe */
  waffenDichte(jetzt: number) { this.aufraeumen(jetzt); let s = 0; for (const e of this.laufend) if (e.waffe) s += e.laut; return 1 / Math.sqrt(1 + s / 1.5); }
}

// ───────────────────────── Akzent (≈5 % Kommandotruppe) ─────────────────────────

/** Übertrieben ernster Kommando-Tonfall in Spurenelementen: knapper Trommelwirbel und ein tiefer Bass-Stoß, nur beim Ziehen einer
 *  seltenen Waffe (Werfer oder Stufe ≥ Episch) oder nach drei Kills in 12 s, höchstens alle 20 s. Keine Melodie, keine Stimme. */
export class Akzent {
  letzte = -Infinity;
  kills: number[] = [];
  constructor(public pause = 20, public killFenster = 12, public killZahl = 3) {}
  darf(jetzt: number) { return jetzt - this.letzte >= this.pause; }
  private nimm(jetzt: number) { if (!this.darf(jetzt)) return false; this.letzte = jetzt; return true; }
  kill(jetzt: number): boolean {
    this.kills = this.kills.filter((t) => jetzt - t < this.killFenster); this.kills.push(jetzt);
    if (this.kills.length < this.killZahl) return false;
    const ok = this.nimm(jetzt); if (ok) this.kills = []; return ok;
  }
  gezogen(jetzt: number, art: string, stufe = 0): boolean { return (art === 'werfer' || stufe >= 3) && this.nimm(jetzt); }
}

// ───────────────────────── Bauen (WebAudio) ─────────────────────────

export interface Werk {
  c: BaseAudioContext;
  rausch: AudioBuffer;
  /** trockenes Ziel (Hauptsumme vor dem Begrenzer) */
  ziel: AudioNode;
  /** Eingang des Ortshalls und des langen Nachhalls (mono) */
  hall: AudioNode | null;
  weit: AudioNode | null;
  stimmen: Stimmen;
  z: Zufall;
}

/** Rauschzweige aus EINER Quelle: je Zweig Filter + Hüllkurve. Gibt die Quelle und ihr Ende zurück. */
export function rauschZweige(w: Werk, ziel: AudioNode, t: number, zweige: Zweig[], ton = 1, zeit = 1): { q: AudioBufferSourceNode; ende: number } {
  const c = w.c, s = c.createBufferSource(); s.buffer = w.rausch; s.loop = true;
  let ende = t;
  for (const zw of zweige) {
    const t0 = t + zw.ab * zeit, t1 = t0 + zw.dauer, a = Math.max(0.0005, zw.anstieg ?? 0.0012);
    const f = c.createBiquadFilter(); f.type = zw.art; f.Q.value = zw.q;
    f.frequency.setValueAtTime(zw.hz * ton, t0); if (zw.hzEnde) f.frequency.exponentialRampToValueAtTime(zw.hzEnde * ton, t1);
    const g = c.createGain(); g.gain.value = 0; g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(zw.laut, t0 + a); g.gain.exponentialRampToValueAtTime(0.0003, t1);
    s.connect(f).connect(g).connect(ziel);
    ende = Math.max(ende, t1);
  }
  s.start(t, w.z() * (w.rausch.duration - 0.05)); s.stop(ende + 0.02);
  return { q: s, ende: ende + 0.02 };
}
/** tiefer Stoß oder klarer Ton: Oszillator mit Tonhöhenverlauf und Hüllkurve */
export function stoss(w: Werk, ziel: AudioNode, t: number, von: number, bis: number, dauer: number, laut: number, form: OscillatorType = 'sine', anstieg = 0.003): { q: OscillatorNode; ende: number } {
  const c = w.c, o = c.createOscillator(); o.type = form;
  o.frequency.setValueAtTime(von, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, bis), t + dauer);
  const g = c.createGain(); g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(laut, t + anstieg); g.gain.exponentialRampToValueAtTime(0.0003, t + dauer);
  o.connect(g).connect(ziel); o.start(t); o.stop(t + dauer + 0.02);
  return { q: o, ende: t + dauer + 0.02 };
}

/** Schuss einer Waffe in `abstand` m, pan −1 … 1. Baut nichts, wenn er zu leise ist oder das Budget von Lauterem belegt ist. */
export function schuss(w: Werk, art: string, abstand: number, pan: number, jetzt: number): Ereignis | null {
  const r = rezept(art), f = ferne(abstand, r.reichweite), v = abweichung(w.z);
  const dichte = w.stimmen.waffenDichte(jetzt), laut = r.laut * v.laut * dichte, trocken = f.trocken * laut, nass = f.nass * laut;
  if (trocken < 0.006 && nass * r.hall < 0.006) return null;
  if (!w.stimmen.platz(jetzt, 2, Math.max(trocken, nass * r.hall * 0.5))) return null;
  const c = w.c, t = jetzt + f.verzug;
  // Quellen → Tiefpass (Ferne) → trocken über Panner, nass in den Hall; der Tiefpass ist die Summe, gtr der Abschneide-Regler
  const tp = c.createBiquadFilter(); tp.type = 'lowpass'; tp.frequency.value = f.tiefpass * v.filter; tp.Q.value = 0.5;
  const tr = c.createGain(); tr.gain.value = trocken;
  const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
  tp.connect(tr).connect(p).connect(w.ziel);
  if (w.hall && nass * r.hall > 0.004) { const h = c.createGain(); h.gain.value = nass * r.hall; tp.connect(h).connect(w.hall); }
  if (w.weit && nass * r.weit > 0.004) { const h = c.createGain(); h.gain.value = nass * r.weit; tp.connect(h).connect(w.weit); }
  const zweige = (f.schichten ? f.schichten.map((i) => r.rausch[i]) : r.rausch).map((z) => ({ ...z, hz: z.hz * v.filter, laut: z.laut * (0.9 + w.z() * 0.2) }));
  const a = rauschZweige(w, tp, t, zweige, 1, v.zeit);
  const b = stoss(w, tp, t, r.druck.von * v.ton, r.druck.bis * v.ton, r.druck.dauer, r.druck.laut);
  return w.stimmen.anmelden({ ende: Math.max(a.ende, b.ende), laut: Math.max(trocken, nass * r.hall * 0.5), n: 2, waffe: true, quellen: [a.q, b.q], g: tr });
}

/** Metallklang für Mechanik: harter Klick (Rauschen, hoch), kurzer Körper (Rauschen, tief) und zwei unharmonische Teiltöne, die
 *  nachklingen – „kräftig, knackig“. hz = Grundton des Teils (Schlitten hell, Magazin tiefer). */
export function metall(w: Werk, ziel: AudioNode, t: number, hz: number, laut: number, nachklang = 0.06, koerper = 0.5): AudioScheduledSourceNode[] {
  const zweige = [an('bandpass', Math.min(9000, hz * 1.9), 2.5, 0.012, laut), an('lowpass', Math.max(300, hz * 0.45), 1.2, 0.035, laut * koerper)];
  const a = rauschZweige(w, ziel, t, zweige);
  const v = 0.98 + w.z() * 0.04;
  const b = stoss(w, ziel, t, hz * v, hz * v * 0.985, nachklang, laut * 0.28, 'triangle', 0.001);
  const c = stoss(w, ziel, t, hz * 2.76 * v, hz * 2.74 * v, nachklang * 0.6, laut * 0.14, 'sine', 0.001);
  return [a.q, b.q, c.q];
}

/** Trommelwirbel + tiefer Bass-Stoß (Akzent). Eine Rauschquelle, die Schläge sind Spitzen der Hüllkurve; ein Bass-Oszillator. */
export function kommando(w: Werk, ziel: AudioNode, t: number, laut = 0.3): AudioScheduledSourceNode[] {
  const c = w.c, s = c.createBufferSource(); s.buffer = w.rausch; s.loop = true;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.9;
  const g = c.createGain(); g.gain.value = 0;
  let u = t; const schlaege = 9;
  for (let i = 0; i < schlaege; i++) { // Abstände 46 → 24 ms, Crescendo
    const v = laut * (0.3 + 0.7 * (i / (schlaege - 1)) ** 1.5) * (i === schlaege - 1 ? 1.5 : 1);
    g.gain.setValueAtTime(0.0001, u); g.gain.linearRampToValueAtTime(v, u + 0.002); g.gain.exponentialRampToValueAtTime(0.0005, u + (i === schlaege - 1 ? 0.18 : 0.03));
    u += i === schlaege - 1 ? 0 : 0.046 - (0.022 * i) / (schlaege - 2);
  }
  s.connect(bp).connect(g).connect(ziel); s.start(t, w.z()); s.stop(u + 0.2);
  const tp = c.createBiquadFilter(); tp.type = 'lowpass'; tp.frequency.value = 320;
  const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(52, u); o.frequency.exponentialRampToValueAtTime(46, u + 0.7);
  const og = c.createGain(); og.gain.value = 0; og.gain.setValueAtTime(0.0001, u); og.gain.linearRampToValueAtTime(laut * 2.4, u + 0.012); og.gain.exponentialRampToValueAtTime(0.0005, u + 0.75);
  o.connect(tp).connect(og).connect(ziel); o.start(u); o.stop(u + 0.78);
  return [s, o];
}
