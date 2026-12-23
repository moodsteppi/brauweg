/**
 * Messgeräte für Probeseite und Test. Gehört nicht ins Spiel und wird von index.ts nicht geladen.
 *
 * Lautheit nach ITU-R BS.1770: K-Bewertung, dann die lautesten 400 ms („momentan, höchstens“) ohne Tor.
 * Für kurze Geräusche ist das ehrlicher als ein Mittelwert über die ganze Datei.
 */

/** Nur 48 kHz: Für diese Rate stehen die Filterwerte in der Norm. */
export const RATE = 48000;

type Zahlen = Float32Array | Float64Array;

function filtere(x: Zahlen, b: readonly number[], a: readonly number[]): Float64Array {
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i += 1) {
    const v = b[0]! * x[i]! + b[1]! * x1 + b[2]! * x2 - a[0]! * y1 - a[1]! * y2;
    x2 = x1; x1 = x[i]!; y2 = y1; y1 = v;
    y[i] = v;
  }
  return y;
}

const kBewertet = (x: Zahlen): Float64Array =>
  filtere(filtere(x, [1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, 0.73248077421585]),
    [1, -2, 1], [-1.99004745483398, 0.99007225036621]);

/** Was ein Handylautsprecher übrig lässt: unter 350 Hz fast nichts (Hochpass 12 dB je Oktave). */
export function handy(x: Zahlen): Float64Array {
  const w = (2 * Math.PI * 350) / RATE;
  const al = Math.sin(w) / (2 * Math.SQRT1_2);
  const c = Math.cos(w);
  const a0 = 1 + al;
  return filtere(x, [(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0], [(-2 * c) / a0, (1 - al) / a0]);
}

const db = (leistung: number): number => (leistung > 0 ? 10 * Math.log10(leistung) : -Infinity);

/** Lauteste `fenster` Sekunden in LUFS; mit `fenster = Infinity` der Mittelwert über alles. */
export function lautheit(kanaele: readonly Zahlen[], fenster = 0.4): number {
  const n = kanaele[0]!.length;
  const summe = new Float64Array(n + 1);
  const bewertet = kanaele.map(kBewertet);
  for (let i = 0; i < n; i += 1) {
    let q = 0;
    for (const k of bewertet) q += k[i]! * k[i]!;
    summe[i + 1] = summe[i]! + q;
  }
  const breite = Math.min(n, Math.round(fenster * RATE));
  let hoechst = 0;
  for (let i = 0; i + breite <= n; i += 480) hoechst = Math.max(hoechst, summe[i + breite]! - summe[i]!);
  // Ein kürzerer Klang füllt das Fenster nicht; die Norm teilt trotzdem durch das ganze Fenster.
  const teiler = Number.isFinite(fenster) ? fenster * RATE : n;
  return -0.691 + db(hoechst / teiler);
}

/** Wahre Spitze in dBFS: viermal feiner abgetastet, weil die Kurve zwischen zwei Werten höher liegen kann. */
export function wahreSpitze(kanaele: readonly Zahlen[]): number {
  let hoechst = 0;
  for (const k of kanaele) {
    let grob = 0;
    for (let i = 0; i < k.length; i += 1) grob = Math.max(grob, Math.abs(k[i]!));
    hoechst = Math.max(hoechst, grob);
    // Nur dort nachrechnen, wo ein Überschwinger das Höchste noch ändern könnte.
    for (let i = 12; i < k.length - 12; i += 1) {
      if (Math.abs(k[i]!) < grob * 0.6) continue;
      for (const f of [0.25, 0.5, 0.75]) hoechst = Math.max(hoechst, Math.abs(zwischen(k, i, f)));
    }
  }
  return 2 * db(hoechst);
}

function zwischen(k: Zahlen, i: number, f: number): number {
  let s = 0;
  for (let j = -11; j <= 12; j += 1) {
    const d = f - j;
    s += k[i + j]! * (Math.sin(Math.PI * d) / (Math.PI * d)) * (0.5 + 0.5 * Math.cos((Math.PI * d) / 12.5));
  }
  return s;
}

/** Sekunden bis zum letzten Wert über -60 dBFS. */
export function klanglaenge(kanaele: readonly Zahlen[]): number {
  for (let i = kanaele[0]!.length - 1; i >= 0; i -= 1) if (kanaele.some((k) => Math.abs(k[i]!) > 0.001)) return i / RATE;
  return 0;
}

/** Betrag des allerletzten Werts. Bei einem Einzelklang muss er 0 sein: Dann ist alles verklungen. */
export function endwert(kanaele: readonly Zahlen[]): number {
  return Math.max(...kanaele.map((k) => Math.abs(k[k.length - 1]!)));
}

export interface Messung {
  spitze: number;
  lautheit: number;
  /** Lautheit nach dem Handylautsprecher. */
  handy: number;
  laenge: number;
  /** Zu gleicher Zeit laufende Quellen, unabhängig vom Pult gezählt. */
  stimmen: number;
}

/**
 * Zählt Quellen am Kontext selbst statt im Pult: So prüft die Messung das Pult, nicht das Pult sich.
 * Vor dem Bau der Klangklasse aufrufen.
 */
export function zaehleQuellen(k: BaseAudioContext): () => { von: number; bis: number }[] {
  const alle: { von: number; bis: number }[] = [];
  const beobachte = <T extends AudioScheduledSourceNode>(q: T): T => {
    const s = { von: Infinity, bis: Infinity };
    alle.push(s);
    const start = q.start.bind(q) as (...a: number[]) => void;
    const stop = q.stop.bind(q);
    q.start = (...a: number[]) => { s.von = Math.max(a[0] ?? 0, k.currentTime); start(...a); };
    q.stop = (t?: number) => { s.bis = Math.max(t ?? 0, k.currentTime); stop(t); };
    return q;
  };
  const osz = k.createOscillator.bind(k);
  const puf = k.createBufferSource.bind(k);
  k.createOscillator = () => beobachte(osz());
  k.createBufferSource = () => beobachte(puf());
  return () => alle.filter((s) => s.bis > s.von);
}
