/**
 * Spielt die Inkursion (inkursionstoene.ts) vorwärts und rückwärts. Es gibt nur eine Funktion dafür:
 *
 *     klang.inkursion(u, richtung, ort);   // je Bild; `richtung` 1: es läuft, -1: die Zeit wird zurückgedreht, 0: sie steht
 *     klang.inkursion(null, 0);            // vorbei
 *
 * Vorwärts klingt jeder Ton, sobald `u` an seinem Einsatz vorbeikommt, in seinem eigenen Tempo. Rückwärts läuft derselbe Ton aus demselben Puffer, nur umgedreht, und zwar so schnell, wie
 * gedreht wird: Wer schneller dreht, hört es höher und schneller, wer anhält, hört nichts mehr. Er hört genau dort auf, wo er einmal angefangen hat. Kommt man rückwärts bei 0 an, ist die
 * Welt wieder heil, und das hört man auch.
 *
 * Gerechnet werden die Puffer beim ersten Ruf, nebenher und einmal für alle; mit `inkursion(0, 0)` geht das schon vorher. Kann ein Browser das nicht, bleibt es still.
 */
import type { Lauf, Pult, Spur } from '../../klang/pult';
import { baueSchicht, weissesRauschen } from '../../klang/pult';
import { dbFaktor, zufallAus } from '../../klang/schicht';
import { INKURSION_DB } from './aussteuerung';
import { ANSAUGEN, grollstaerke, INKURSIONSBAU, INKURSIONSPLAN, INKURSIONSTOENE, NAHT, weicherRand, type Inkursionston } from './inkursionstoene';
import { AUSGLEICH_DB, baueWeg, hatRichtung, lageZu, naeheFaktor, type Ohr, type Ort, type Richtungsweg } from './richtung';
import { verleih } from './spur';

/** 1: Sie läuft. -1: Die Zeit wird zurückgedreht. 0: Sie steht. */
export type Zeitrichtung = -1 | 0 | 1;
/** `u` von 0 bis 1, `null`: vorbei. Ohne `ort` klingt es ringsum und voll, so für den, der gerade daran dreht. */
export type Inkursionsmelder = (u: number | null, richtung: Zeitrichtung, ort?: Ort) => void;

export interface Inkursionsband { vor: Spur; zurueck: Spur | null }
export type Inkursionsbaender = Record<Inkursionston, Inkursionsband>;

const RATE = 32000;
/** So weit (`u`) darf es zwischen zwei Rufen gehen. Springt es weiter, kam jemand erst dazu, und dann soll nicht alles Vergangene auf einmal losgehen. */
const SPRUNG = 0.06;
/** Wer mitten in einen Ton kommt, hört ihn noch, wenn er höchstens so weit ist. */
const MITTENDRIN = 0.5;
/** Grenzen des Tempos rückwärts, und darunter wird es leiser, bis es mit dem Drehen ganz aufhört. */
const TEMPO = { von: 0.25, bis: 4, voll: 0.45 } as const;
/** Läuft der umgedrehte Ton so weit (s) neben dem, was man sieht, setzt er neu ein. Darunter holt er auf. */
const DANEBEN = 0.9, HOLT_AUF = 1.5;
/** So träge (s) folgt das Tempo: Die Sicht des Servers kommt in Stufen. */
const TRAEGE = 0.12;
/** Darunter ist die Welt wieder heil, aber nur, wenn sie es vorher nicht war. */
const HEIL = 0.004, KAPUTT = 0.03, FAST_HEIL = 0.06;
const VERLUST = 0.5;
/** So lange (s) ohne einen Ruf, dann ist niemand mehr da. */
const VERLASSEN = 1;

/** Wird es am Pult eng, weicht eine Rakete zuerst und der Zusammenstoß zuletzt. */
const rang = (ton: Inkursionston): number => (ton.startsWith('rakete') ? 2 : ton === 'zusammenstoss' ? 5 : 4);

// ---------------------------------------------------------------- Puffer

/** Rechnet einen Ton mit seinem Nachhall in Zahlen um. */
async function rechne(name: Inkursionston): Promise<Inkursionsband> {
  const { baue, hall: [sekunden, dumpf, anteil], lang, zurueck } = INKURSIONSBAU[name], schleife = name === 'grollen', r = zufallAus(INKURSIONSTOENE.indexOf(name) * 131 + 7);
  const k = new OfflineAudioContext(1, Math.ceil((lang + (schleife ? NAHT : 0)) * RATE), RATE), rauschen = weissesRauschen(k, r), ein = k.createGain();
  for (const s of baue(r)) baueSchicht(k, s, 0, ein, { rauschen, zufall: r });
  ein.connect(k.destination);
  const n = Math.ceil(RATE * sekunden), b = k.createBuffer(1, n, RATE), d = b.getChannelData(0), falte = k.createConvolver(), filter = k.createBiquadFilter(), g = k.createGain();
  for (let i = 0; i < n; i += 1) d[i] = (r() * 2 - 1) * Math.exp((-6 * i) / n);
  falte.buffer = b; filter.type = 'lowpass'; filter.frequency.value = dumpf; g.gain.value = anteil;
  ein.connect(filter).connect(falte).connect(g).connect(k.destination);
  const fertig = (await k.startRendering()).getChannelData(0);
  return schneide(fertig, { schleife: schleife ? lang : 0, zurueck });
}
/** Macht aus den Zahlen die Puffer: weich zu Ende, als Schleife ohne Naht oder dazu umgedreht. */
export function schneide(werte: Float32Array, { schleife, zurueck }: { schleife: number; zurueck: number }): Inkursionsband {
  const puffer = (d: Float32Array): Spur => { const p = new AudioBuffer({ length: d.length, numberOfChannels: 1, sampleRate: RATE }); p.getChannelData(0).set(d); return { puffer: p, versatz: 0 }; };
  if (schleife) return { vor: puffer(schliesse(werte, Math.round(schleife * RATE))), zurueck: null };
  const aus = Math.round(0.08 * RATE), d = werte.map((w, i) => w * Math.min(1, (werte.length - 1 - i) / aus));
  return { vor: puffer(d), zurueck: zurueck ? puffer(umgedreht(d, Math.round(zurueck * RATE))) : null };
}
/** Was über das Ende der Schleife hinaus gerechnet ist, geht in ihren Anfang über. */
export function schliesse(werte: Float32Array, n: number): Float32Array {
  const d = werte.slice(0, n), ueber = werte.length - n;
  for (let i = 0; i < ueber; i += 1) { const w = (i / ueber) * (Math.PI / 2); d[i] = d[i]! * Math.sin(w) + werte[n + i]! * Math.cos(w); }
  return d;
}
/** Die ersten `n` Werte von hinten nach vorn. Der Nachhall schwillt dabei an. */
export function umgedreht(werte: Float32Array, n: number): Float32Array {
  const d = werte.slice(0, n).reverse();
  for (let i = 0, an = d.length * ANSAUGEN; i < an; i += 1) d[i] = d[i]! * weicherRand(i / an);
  return d;
}
export async function baueBaender(): Promise<Inkursionsbaender | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const baender: Partial<Inkursionsbaender> = {};
  // Nacheinander: Alle auf einmal hielten am Handy das Bild an.
  for (const name of INKURSIONSTOENE) baender[name] = await rechne(name);
  return baender as Inkursionsbaender;
}
/** Erst, wenn jemand fragt: In den meisten Runden kommt es nie so weit. */
export const leiheInkursion = verleih(baueBaender, false);

// ---------------------------------------------------------------- Spielen

/** Ein umgedrehter Ton, der gerade läuft. `stelle`: So weit (s) ist er in seinem Puffer. */
interface Rueck { lauf: Lauf; regler: GainNode; stelle: number; tempo: number; laut: number }

export class Inkursionsklang {
  private readonly regler: GainNode;
  private weg: Richtungsweg | null = null;
  private stark = -1;
  private zuletzt: { u: number; t: number; rueckwaerts: boolean } | null = null;
  /** So schnell läuft `u` gerade, je Sekunde und ohne Vorzeichen. */
  private tempo = 0;
  /** So weit war es schon, seit die Welt zuletzt heil war. */
  private hoechst = 0;
  private vorwaerts = new Map<number, Lauf>();
  private rueck = new Map<number, Rueck>();
  private grollt: { lauf: Lauf; regler: GainNode; wert: number } | null = null;

  constructor(private readonly pult: Pult, private readonly ziel: AudioNode, private readonly baender: () => Inkursionsbaender | null) {
    this.regler = pult.ktx.createGain();
    this.regler.connect(ziel);
  }

  /** Darf jedes Bild gerufen werden. */
  stelle(u: number | null, richtung: Zeitrichtung, ort: Ort | undefined, ohr: Ohr): void {
    const t = this.pult.ktx.currentTime, vorher = this.zuletzt;
    if (u === null || !Number.isFinite(u)) { this.vorbei(t); return; }
    const b = this.baender();
    if (!b) return;
    const hier = Math.min(1, Math.max(0, u)), dt = vorher ? t - vorher.t : 0;
    // Zweimal im selben Augenblick gerufen: Daraus lässt sich kein Tempo messen.
    if (vorher && dt <= 0 && hier === vorher.u) return;
    this.ordne(ort, ohr, t);
    if (dt > 0) this.tempo += (Math.abs(hier - vorher!.u) / dt - this.tempo) * (1 - Math.exp(-dt / TRAEGE));
    const rueckwaerts = richtung < 0 || (richtung === 0 && (vorher?.rueckwaerts ?? false));
    if (rueckwaerts) this.zurueck(b, hier, dt, t);
    else this.vor(b, hier, richtung, vorher, t);
    this.hoechst = Math.max(this.hoechst, hier);
    if (rueckwaerts && hier <= HEIL) this.heile(b, t);
    this.grolle(b, this.hoechst > 0 ? grollstaerke(hier) : 0, rueckwaerts, t);
    this.zuletzt = { u: hier, t, rueckwaerts };
  }

  /** Ruft niemand mehr, weil das Bild weg ist oder die Runde vorbei, bleibt kein Grollen stehen. */
  wache(): void { if (this.zuletzt && this.pult.ktx.currentTime - this.zuletzt.t > VERLASSEN) this.still(0.5); }
  still(dauer: number): void {
    const eigene = new Set<Lauf>([...this.vorwaerts.values(), ...[...this.rueck.values()].map((x) => x.lauf), ...(this.grollt ? [this.grollt.lauf] : [])]);
    this.pult.beende((l) => eigene.has(l), this.pult.ktx.currentTime, dauer);
    this.vorwaerts.clear(); this.rueck.clear(); this.grollt = null; this.zuletzt = null; this.tempo = this.hoechst = 0;
  }
  entsorgen(): void {
    this.still(0.1);
    this.weg?.trenne();
    this.regler.disconnect();
  }

  private vorbei(t: number): void {
    const { zuletzt: z } = this, b = z && this.baender();
    // Das letzte Stück bis 0 sieht nicht jedes Gerät: Wer fast dort war, hat sie geheilt.
    if (b && z.rueckwaerts && z.u < FAST_HEIL) this.heile(b, t);
    if (z) this.still(0.5);
  }
  private vor(b: Inkursionsbaender, u: number, richtung: Zeitrichtung, vorher: Inkursionsklang['zuletzt'], t: number): void {
    this.endeRueck(0.08);
    for (const [i, l] of this.vorwaerts) if (l.bis <= t) this.vorwaerts.delete(i);
    if (richtung === 0 && vorher) return;
    const neu = !vorher || vorher.rueckwaerts || Math.abs(u - vorher.u) > SPRUNG;
    INKURSIONSPLAN.forEach((e, i) => {
      const p = (u - e.um) / e.spanne, { vor: spur } = b[e.ton], lang = spur.puffer.duration;
      if (neu ? p < 0 || p > MITTENDRIN : !(e.um > vorher.u && e.um <= u)) return;
      const ab = neu && p * e.spanne > 0.01 ? p * lang : 0, lauf = this.spiele(spur, ab, lang - ab, 1, e.laut * dbFaktor(INKURSION_DB[e.ton]), this.regler, t, rang(e.ton));
      if (lauf) this.vorwaerts.set(i, lauf);
    });
  }
  private zurueck(b: Inkursionsbaender, u: number, dt: number, t: number): void {
    if (this.vorwaerts.size) { const alte = new Set(this.vorwaerts.values()); this.pult.beende((l) => alte.has(l), t, 0.12); this.vorwaerts.clear(); }
    INKURSIONSPLAN.forEach((e, i) => {
      const p = (u - e.um) / e.spanne, spur = b[e.ton].zurueck!, lang = spur.puffer.duration, soll = (1 - p) * lang, roh = (this.tempo / e.spanne) * lang;
      let x = this.rueck.get(i);
      if (p <= 0 || p >= 1) { if (x) this.endeRueck(0.04, i); return; }
      if (x) { x.stelle += x.tempo * dt; if (Math.abs(x.stelle - soll) > DANEBEN || x.lauf.bis <= t || x.stelle >= lang) { this.endeRueck(0.05, i); x = undefined; } }
      // Solange niemand dreht, fängt auch nichts an.
      if (!x) {
        if (roh < 0.05) return;
        const regler = this.pult.ktx.createGain(); regler.gain.value = 0; regler.connect(this.regler);
        const lauf = this.spiele(spur, soll, Infinity, this.klemme(roh), e.laut * dbFaktor(INKURSION_DB[e.ton]), regler, t, rang(e.ton));
        if (!lauf) { regler.disconnect(); return; }
        x = { lauf, regler, stelle: soll, tempo: this.klemme(roh), laut: 0 };
        this.rueck.set(i, x);
      }
      const tempo = this.klemme(roh + (soll - x.stelle) * HOLT_AUF), laut = Math.min(1, roh / TEMPO.voll);
      if (Math.abs(tempo - x.tempo) > 0.01) { (x.lauf.stuecke[0]!.quelle as AudioBufferSourceNode).playbackRate.setTargetAtTime(tempo, t, 0.03); x.tempo = tempo; }
      if (Math.abs(laut - x.laut) > 0.01) { x.regler.gain.setTargetAtTime(laut, t, 0.04); x.laut = laut; }
    });
  }
  private heile(b: Inkursionsbaender, t: number): void {
    if (this.hoechst < KAPUTT) return;
    this.hoechst = 0;
    this.endeRueck(0.05);
    this.spiele(b.heil.vor, 0, b.heil.vor.puffer.duration, 1, dbFaktor(INKURSION_DB.heil), this.regler, t);
  }
  private grolle(b: Inkursionsbaender, wert: number, rueckwaerts: boolean, t: number): void {
    if (this.grollt && (wert <= 0 || this.grollt.lauf.bis <= t)) { const { lauf } = this.grollt; this.pult.beende((l) => l === lauf, t, 0.3); this.grollt = null; }
    if (wert <= 0) return;
    if (!this.grollt) {
      const regler = this.pult.ktx.createGain(), { vor: spur } = b.grollen; regler.gain.value = 0; regler.connect(this.regler);
      const lauf = this.pult.spiele([{ quelle: 'aufnahme', ab: 0, dauer: Infinity, laut: 1, huelle: [[0, 0], [0.05, 1]], stueck: [0, spur.puffer.duration], schleife: spur.puffer.duration }],
        { gruppe: 'ereignis', ziel: regler, um: t, laut: dbFaktor(INKURSION_DB.grollen), wichtig: 3, spur });
      if (!lauf) { regler.disconnect(); return; }
      this.grollt = { lauf, regler, wert: 0 };
    }
    // Auch das Grollen folgt der Hand, nur wenig: Es soll eine Stimmung bleiben und kein Motor werden.
    const g = this.grollt, ziel = wert * (rueckwaerts ? 0.8 : 1);
    if (Math.abs(ziel - g.wert) < 0.01) return;
    g.regler.gain.setTargetAtTime(ziel, t, 0.15);
    (g.lauf.stuecke[0]!.quelle as AudioBufferSourceNode).playbackRate.setTargetAtTime(rueckwaerts ? 0.8 + Math.min(0.5, this.tempo) : 1, t, 0.15);
    g.wert = ziel;
  }

  private klemme(tempo: number): number { return Math.min(TEMPO.bis, Math.max(TEMPO.von, tempo)); }
  private spiele(spur: Spur, ab: number, dauer: number, tempo: number, laut: number, ziel: AudioNode, um: number, wichtig = 4): Lauf | null {
    const an = ab > 0 ? 0.03 : 0.001;
    return this.pult.spiele([{ quelle: 'aufnahme', ab: 0, dauer, laut: 1, huelle: [[0, 0], [an, 1], ...(Number.isFinite(dauer) ? [[dauer, 1] as const] : [])], stueck: [ab, spur.puffer.duration - ab], tempo }], { gruppe: 'ereignis', ziel, um, laut, wichtig, spur });
  }
  private endeRueck(dauer: number, nur?: number): void {
    for (const [i, x] of this.rueck) if (nur === undefined || nur === i) { this.pult.beende((l) => l === x.lauf, this.pult.ktx.currentTime, dauer); this.rueck.delete(i); }
  }
  /** Von wo es kommt. Zu hören ist es im ganzen Haus: Da geht gerade eine Welt unter. */
  private ordne(ort: Ort | undefined, ohr: Ohr, t: number): void {
    const wo = ort && lageZu(ort, ohr), gerichtet = wo !== undefined && hatRichtung(wo);
    if (gerichtet !== (this.weg !== null)) {
      this.regler.disconnect();
      if (gerichtet) { this.weg = baueWeg(this.pult.ktx, wo, this.ziel); this.regler.connect(this.weg.eingang); } else { this.weg!.trenne(); this.weg = null; this.regler.connect(this.ziel); }
    } else if (gerichtet) this.weg!.stelle(wo);
    const stark = gerichtet ? naeheFaktor(wo, VERLUST) * dbFaktor(AUSGLEICH_DB) : 1;
    if (Math.abs(stark - this.stark) < 0.01) return;
    if (this.stark < 0) this.regler.gain.value = stark; else this.regler.gain.setTargetAtTime(stark, t, 0.06);
    this.stark = stark;
  }
}
