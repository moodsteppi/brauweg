/**
 * Spielt die Inkursion (inkursionstoene.ts) vorwärts und rückwärts. Es gibt nur eine Funktion dafür:
 *
 *     szene.inkursion(u, richtung);                     // je Bild, im Film und für den, der daran dreht: direkt und breit
 *     szene.inkursion(u, richtung, ort);                // für alle anderen: gedämpft durch das Glas, aus der Richtung des Kastens, und weniger davon
 *     szene.inkursion(null, 0);                         // vorbei
 *
 * `richtung` 1: es läuft, -1: die Zeit wird zurückgedreht, 0: sie steht. Läuft `u` vorwärts über einen Eintrag der Zeittafel, klingt er in diesem Bild. Rückwärts läuft derselbe Ton aus demselben
 * Puffer umgedreht, so schnell, wie gedreht wird, und hört genau auf seinem Eintrag auf; wer anhält, hört nichts mehr. Bei 0 ist die Welt wieder heil.
 *
 * Alles im Film steht in EINEM großen Raum. Vor dem Erstkontakt und dem weißen Kern wird es leer, und mit der Implosion ist einen Augenblick lang gar nichts mehr da: Groß klingt nur, was aus der
 * Stille kommt.
 *
 * Die Töne zählen nicht zu den Stimmen am Pult: Sie nehmen damit weder der Hand noch den Schritten einen Platz weg. Es sind fertige Puffer ohne Filter; höchstens `STIMMEN` laufen zugleich.
 * Gerechnet werden sie beim ersten Ruf, nebenher und einmal für alle; mit `inkursion(0, 0)` geht das schon vorher. Kann ein Browser das nicht, bleibt es still.
 */
import { baueSchicht, weissesRauschen } from '../../klang/pult';
import { dbFaktor, zufallAus, type Zufall } from '../../klang/schicht';
import { PHASE } from '../modelle/planet/verlauf';
import { ANSAUGEN, EINSAETZE, gezogen, glutstaerke, imNichts, INKURSIONSBAU, INKURSIONSTOENE, mahlstaerke, NAHT, teppichstaerke, TICKT, type Einsatz } from './inkursionstoene';
import { AUSGLEICH_DB, baueWeg, hatRichtung, lageZu, naeheFaktor, type Ohr, type Ort, type Richtungsweg } from './richtung';
import { verleih } from './spur';

/** 1: Sie läuft. -1: Die Zeit wird zurückgedreht. 0: Sie steht. */
export type Zeitrichtung = -1 | 0 | 1;
/** `u` von 0 bis 1, `null`: vorbei. */
export type Inkursionsmelder = (u: number | null, richtung: Zeitrichtung, ort?: Ort) => void;
/** Musik und Geräusche treten für `dauer` Sekunden auf diesen Teil zurück. */
export type Platzmacher = (dauer: number, musik: number, rest: number) => void;
export interface Inkursionsband { vor: AudioBuffer; zurueck: AudioBuffer | null }
export type Inkursionsbaender = Readonly<Record<string, Inkursionsband>>;

const RATE = 32000;
export const STIMMEN = 22;
/** So weit darf es zwischen zwei Rufen gehen. Springt es weiter, kam jemand erst dazu, und dann soll nicht alles Vergangene auf einmal losgehen. */
const SPRUNG = 0.06;
/** Wer mitten in einen Ton kommt, hört ihn noch, wenn er höchstens so weit ist. */
const MITTENDRIN = 0.5;
/** Grenzen des Tempos, das dem Drehen folgt, und darunter wird es leiser, bis es mit dem Drehen ganz aufhört. */
const TEMPO = { von: 0.25, bis: 4, voll: 0.45 } as const;
/** Läuft ein Ton, der folgen soll, so weit (s) neben dem, was man sieht, setzt er neu ein. Darunter holt er auf. */
const DANEBEN = 0.7, HOLT_AUF = 2.5;
/** So träge (s) folgt das Tempo: Die Sicht des Servers kommt in Stufen. */
const TRAEGE = 0.1;
/** Darunter ist die Welt wieder heil, aber nur, wenn sie es vorher nicht war. */
const HEIL = 0.004, KAPUTT = 0.03, FAST_HEIL = 0.06;
/** So lange (s) vor dem Erstkontakt zieht es alles hinein, und so lange ist es vor dem weißen Kern still. */
const SOG = 0.35, STILLE = 0.15, LEER = 0.05;
/** So laut sind die großen Schläge umgedreht. */
const ZURUECK_GROSS = 0.5;
/** So lange (s) ohne einen Ruf, dann ist niemand mehr da. */
const VERLASSEN = 1;
/** Der große Raum: Nachhall (s), und wie viel davon zu hören ist. */
const RAUM = { lang: 4.2, anteil: 0.5 } as const;
/** Durch das Glas des Kastens: so dumpf (Hz), so leise, und am anderen Ende des Hauses noch einmal halb so laut. */
const GLAS = { hz: 950, laut: 0.4, verlust: 0.55 } as const;
/** So laut ist das Ganze im Film. Damit bleibt auch der größte Schlag unter der Grenze. */
const GESAMT = 1.2;

// ---------------------------------------------------------------- Puffer

/** Der Raum als Antwort auf einen einzigen Knall: Rauschen, das verklingt und dabei immer dumpfer wird. Zwei Seiten, die nichts voneinander wissen: Das macht ihn breit. */
function raum(k: BaseAudioContext, seiten: number, lang: number, r: Zufall): AudioBuffer {
  const n = Math.ceil(k.sampleRate * lang), b = k.createBuffer(seiten, n, k.sampleRate);
  for (let s = 0; s < seiten; s += 1) {
    const d = b.getChannelData(s); let tief = 0;
    for (let i = 0; i < n; i += 1) {
      const t = i / n, hz = 380 + 5200 * (1 - t) ** 3.2; tief += (r() * 2 - 1 - tief) * (1 - Math.exp((-2 * Math.PI * hz) / k.sampleRate));
      // Erst ein Augenblick nichts: So weit sind die Wände weg.
      d[i] = tief * Math.exp(-6.2 * t) * Math.min(1, i / (0.028 * k.sampleRate));
    }
  }
  return b;
}
function treiber(staerke: number): Float32Array<ArrayBuffer> {
  const n = 2049, d = new Float32Array(n), voll = Math.tanh(staerke);
  for (let i = 0; i < n; i += 1) d[i] = Math.tanh(((i / (n - 1)) * 2 - 1) * staerke) / voll;
  return d;
}
/** Rechnet einen Ton mit allem, was fest dazugehört, in Zahlen um. */
async function rechne(name: string): Promise<Inkursionsband> {
  const { baue, lang, hall, treibt, schleife, spitze, zurueck } = INKURSIONSBAU[name]!, r = zufallAus(INKURSIONSTOENE.indexOf(name) * 131 + 7);
  const k = new OfflineAudioContext(1, Math.ceil((lang + (schleife ? NAHT : 0)) * RATE), RATE), rauschen = weissesRauschen(k, r), ein = k.createGain();
  let aus: AudioNode = ein;
  for (const s of baue(r)) baueSchicht(k, s, 0, ein, { rauschen, zufall: r });
  // Zwischen -1 und 1 arbeitet die Kennlinie; davor ist die Summe der Schichten lauter.
  if (treibt) { const w = k.createWaveShaper(); ein.gain.value = 0.3; w.curve = treiber(treibt); ein.connect(w); aus = w; }
  aus.connect(k.destination);
  if (hall) { const c = k.createConvolver(), g = k.createGain(); c.buffer = raum(k, 1, Math.min(6, lang * 0.8), r); g.gain.value = hall; aus.connect(c).connect(g).connect(k.destination); }
  const fertig = richte((await k.startRendering()).getChannelData(0), dbFaktor(spitze), schleife ? lang * RATE : 0);
  return { vor: puffer(fertig), zurueck: zurueck ? puffer(umgedreht(fertig, Math.round(zurueck * RATE))) : null };
}
const puffer = (d: Float32Array): AudioBuffer => { const p = new AudioBuffer({ length: d.length, numberOfChannels: 1, sampleRate: RATE }); p.getChannelData(0).set(d); return p; };
/** Auf die gewünschte Spitze gebracht und weich zu Ende, oder als Schleife ohne Naht. */
export function richte(werte: Float32Array, spitze: number, schleife: number): Float32Array {
  const aus = 0.06 * RATE, d = schleife ? schliesse(werte, Math.round(schleife)) : werte.map((w, i) => w * Math.min(1, (werte.length - 1 - i) / aus));
  const hoechst = d.reduce((m, w) => Math.max(m, Math.abs(w)), 1e-9);
  return d.map((w) => (w / hoechst) * spitze);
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
  for (let i = 0, an = d.length * ANSAUGEN; i < an; i += 1) { const w = i / an; d[i] = d[i]! * w * w * (3 - 2 * w); }
  return d;
}
export async function baueBaender(): Promise<Inkursionsbaender | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const baender: Record<string, Inkursionsband> = {};
  // Nacheinander: Alle auf einmal hielten am Handy das Bild an.
  for (const name of INKURSIONSTOENE) baender[name] = await rechne(name);
  return baender;
}
/** Erst, wenn jemand fragt: In den meisten Runden kommt es nie so weit. */
export const leiheInkursion = verleih(baueBaender, false);

// ---------------------------------------------------------------- Spielen

interface Stimme { quelle: AudioBufferSourceNode; regler: GainNode; seite: StereoPannerNode | null; von: number; bis: number; laut: number; gross: boolean; /** Nur bei denen, die folgen: So weit (s) ist sie in ihrem Puffer, so schnell läuft sie. */ stelle: number; tempo: number; offen: number }
/** Die Zeittafel und was davon gerade klingt. */
interface Reihe { folgt: Map<number, Stimme>; frei: Set<Stimme>; zuletzt: { x: number; t: number; rueckwaerts: boolean } | null; /** So schnell läuft sie gerade, je Sekunde und ohne Vorzeichen. */ tempo: number }
const reihe = (): Reihe => ({ folgt: new Map(), frei: new Set(), zuletzt: null, tempo: 0 });
interface Dauerton { quelle: AudioBufferSourceNode; regler: GainNode; wert: number; zug: number }

export class Inkursionsklang {
  /** Alles außer dem Schlag, der gerade zählt. Davor wird es hier leer. */
  private readonly bett: GainNode;
  /** Die beiden größten Schläge und der letzte Akkord. */
  private readonly gross: GainNode;
  private readonly halle: ConvolverNode;
  /** Der Hall kommt hinter den Reglern zurück, wird vor einem großen Schlag aber mit leer. */
  private readonly raumaus: GainNode;
  private readonly regler: GainNode;
  private readonly glas: BiquadFilterNode;
  private weg: Richtungsweg | null = null;
  private stark = -1;
  private readonly kasten = reihe();
  /** So weit war es schon, seit die Welt zuletzt heil war. */
  private hoechst = 0;
  private zuletzt: { u: number; t: number; rueckwaerts: boolean } | null = null;
  private dauer = new Map<string, Dauerton>();
  /** Ist es gerade leer, und wofür schon einmal? */
  private leer: number | null = null;
  /** Gerade ist gar nichts mehr da. */
  private nichts = false;
  /** Er darf ausklingen, auch wenn schon alles vorbei ist. */
  private akkord: Stimme | null = null;
  private getickt = 0;
  private hatRaum = false;

  constructor(private readonly ktx: BaseAudioContext, private readonly ziel: AudioNode, private readonly baender: () => Inkursionsbaender | null, private readonly platz: Platzmacher = () => undefined) {
    const k = ktx;
    this.bett = k.createGain(); this.gross = k.createGain(); this.regler = k.createGain(); this.raumaus = k.createGain(); this.halle = k.createConvolver(); this.glas = k.createBiquadFilter();
    this.glas.type = 'lowpass'; this.glas.Q.value = 0.6; this.glas.frequency.value = 20000;
    const ein = k.createGain(), zurueck = k.createGain(); zurueck.gain.value = RAUM.anteil;
    this.bett.connect(this.glas); this.gross.connect(this.glas);
    this.bett.connect(ein); this.gross.connect(ein); ein.connect(this.halle); this.halle.connect(zurueck); zurueck.connect(this.raumaus); this.raumaus.connect(this.glas); this.glas.connect(this.regler); this.regler.connect(ziel);
  }

  /** Darf jedes Bild gerufen werden. */
  stelle(u: number | null, richtung: Zeitrichtung, ort: Ort | undefined, ohr: Ohr): void {
    const t = this.ktx.currentTime, vorher = this.zuletzt;
    if (u === null || !Number.isFinite(u)) { this.vorbei(t); return; }
    const b = this.baender();
    if (!b) return;
    // Den Raum baut erst, wer ihn braucht: Die meisten Runden kommen ohne aus.
    if (!this.hatRaum) { this.halle.buffer = raum(this.ktx, 2, RAUM.lang, zufallAus(4711)); this.hatRaum = true; }
    const hier = Math.min(1, Math.max(0, u)), film = ort === undefined, rueckwaerts = richtung < 0 || (richtung === 0 && (vorher?.rueckwaerts ?? false));
    this.ordne(ort, ohr, t);
    this.hoechst = Math.max(this.hoechst, hier);
    const war = this.kasten.zuletzt?.x ?? hier, leer = imNichts(hier);
    if (leer && !this.nichts) this.verschwinde(film, t);
    if (!leer && this.nichts) { this.nichts = false; this.leer = null; this.fuelle(t, rueckwaerts ? 0.02 : 0.5); }
    this.laufe(this.kasten, b, hier, richtung, rueckwaerts, film, t);
    if (rueckwaerts) { if (this.leer !== null) { this.leer = null; if (!leer) this.fuelle(t, 0.05); } this.ticke(b, war, hier, t); } else if (richtung > 0 && !leer) this.spanne(b, war, hier, film, t);
    if (rueckwaerts && hier <= HEIL) this.heile(b, t);
    const an = this.hoechst > 0 && !(hier <= HEIL && rueckwaerts), zug = gezogen(hier), dreht = rueckwaerts ? Math.min(1, this.kasten.tempo * 8) : 1;
    this.dauere(b, 'glut', an ? glutstaerke(hier) : 0, zug, t);
    this.dauere(b, 'mahlen', an ? mahlstaerke(hier) * dreht : 0, zug, t);
    this.dauere(b, 'teppich', an ? teppichstaerke(hier) * dreht : 0, 1, t);
    this.zuletzt = { u: hier, t, rueckwaerts };
  }

  /** Ruft niemand mehr, weil das Bild weg ist oder die Runde vorbei, bleibt kein Grollen stehen. */
  wache(): void { if (this.zuletzt && this.ktx.currentTime - this.zuletzt.t > VERLASSEN) this.still(0.5); }
  still(dauer: number): void {
    const t = this.ktx.currentTime;
    this.schweige(this.kasten, dauer); this.kasten.zuletzt = null; this.kasten.tempo = 0;
    for (const d of this.dauer.values()) ende(d, t, dauer);
    this.dauer.clear(); this.zuletzt = null; this.leer = null; this.nichts = false; this.hoechst = 0; this.fuelle(t, 0.1);
  }
  entsorgen(): void {
    this.still(0.1);
    this.weg?.trenne();
    for (const n of [this.bett, this.gross, this.halle, this.glas, this.regler, this.raumaus]) n.disconnect();
  }
  /** Wie viele gerade laufen. Wer schon Platz macht, ist in 30 ms weg und zählt nicht mehr. */
  stimmen(): number { const t = this.ktx.currentTime; let n = this.dauer.size; for (const s of [...this.kasten.folgt.values(), ...this.kasten.frei]) if (s.bis > t + 0.031) n += 1; return n; }

  private vorbei(t: number): void {
    const { zuletzt: z } = this, b = z && this.baender();
    // Das letzte Stück bis 0 sieht nicht jedes Gerät: Wer fast dort war, hat sie geheilt.
    if (b && z.rueckwaerts && z.u < FAST_HEIL) this.heile(b, t);
    if (z) { const { akkord } = this; if (akkord) this.kasten.frei.delete(akkord); this.still(0.6); if (akkord) this.kasten.frei.add(akkord); }
  }

  private laufe(r: Reihe, b: Inkursionsbaender, x: number, richtung: Zeitrichtung, rueckwaerts: boolean, film: boolean, t: number): void {
    const vorher = r.zuletzt, dt = vorher ? t - vorher.t : 0;
    // Zweimal im selben Augenblick gerufen: Daraus lässt sich kein Tempo messen.
    if (vorher && dt <= 0 && x === vorher.x) return;
    for (const s of r.frei) if (s.bis <= t) r.frei.delete(s);
    const neu = !vorher || vorher.rueckwaerts !== rueckwaerts || Math.abs(x - vorher.x) > SPRUNG;
    if (dt > 0 && Math.abs(x - vorher!.x) <= SPRUNG) { const roh = Math.abs(x - vorher!.x) / dt; r.tempo = r.tempo === 0 ? roh : r.tempo + (roh - r.tempo) * (1 - Math.exp(-dt / TRAEGE)); }
    if (neu && vorher) this.schweige(r, 0.1);
    EINSAETZE.forEach((e, i) => {
      if (e.nur === -1 || !gilt(e, film)) return;
      const p = e.spanne > 0 ? (x - e.um) / e.spanne : -1;
      if (rueckwaerts) { this.folge(r, i, e, b[e.ton]!.zurueck!, 1 - p, p > 0 && p < 1, e.nach === undefined ? e.seite : e.seite + (e.nach - e.seite) * p, dt, t); return; }
      if (e.folgt) { this.folge(r, i, e, b[e.ton]!.vor, p, p >= 0 && p < 1, e.seite + ((e.nach ?? e.seite) - e.seite) * p, dt, t); return; }
      if (richtung === 0 && vorher) return;
      const { vor } = b[e.ton]!;
      if (neu ? p < 0 || p > MITTENDRIN : !(e.um > vorher!.x && e.um <= x)) return;
      const ab = neu && p * e.spanne > 0.01 ? p * vor.duration : 0;
      this.spiele(r, e, vor, ab, e.seite, t);
    });
    r.zuletzt = { x, t, rueckwaerts };
  }
  /** Die Implosion: Mitten im Ton ist alles weg, auch der Hall. */
  private verschwinde(film: boolean, t: number): void {
    this.nichts = true;
    this.schweige(this.kasten, 0.016);
    for (const g of [this.bett, this.raumaus, this.gross]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.004); }
    for (const d of this.dauer.values()) ende(d, t, 0.016);
    this.dauer.clear();
    this.platz(1.4, film ? 0.05 : 0.45, film ? 0.3 : 0.85);
  }
  /** Vor dem Erstkontakt und dem weißen Kern. Wann sie fallen, sagt das Tempo; der Schlag selbst wartet trotzdem auf seinen Eintrag. */
  private spanne(b: Inkursionsbaender, war: number, hier: number, film: boolean, t: number): void {
    for (const [um, vor] of [[PHASE.stoss, SOG], [PHASE.kern, STILLE]] as const) {
      if (war < um && hier >= um) {
        this.leer = null;
        // Der Kern übertönt alles, was vorher war; danach kommt nur wieder, was neu anfängt.
        if (um === PHASE.kern) for (const s of [...this.kasten.frei, ...this.kasten.folgt.values()]) if (s.von < t) klinge(s, t, 0.05);
        this.fuelle(t, um === PHASE.kern ? 0.9 : 0.3);
        this.platz(film ? (um === PHASE.kern ? 2 : 1.7) : 1.6, film ? 0.1 : 0.45, film ? 0.35 : 0.85);
      } else if (hier < um && this.leer !== um && this.kasten.tempo > 0 && (um - hier) / this.kasten.tempo <= vor && um - hier < SPRUNG) {
        this.leer = um;
        for (const g of [this.bett, this.raumaus]) g.gain.setTargetAtTime(LEER, t, um === PHASE.kern ? 0.02 : 0.09);
        if (um === PHASE.kern) this.gross.gain.setTargetAtTime(LEER, t, 0.02);
        else this.spiele(this.kasten, { ton: 'anlauf', um, spanne: 0, laut: 1, seite: 0, gross: true, takt: -1 }, b.anlauf!.vor, 0, 0, t);
      }
    }
  }
  /** Nach dem Schlag füllt es sich wieder. Der Schlag selbst ist sofort ganz da. */
  private fuelle(t: number, traege: number): void {
    this.gross.gain.cancelScheduledValues(t); this.gross.gain.setValueAtTime(1, t);
    for (const g of [this.bett, this.raumaus]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(1, t, traege); }
  }
  /** Ein Uhrwerk, das nur rückwärts zu hören ist: Es tickt so schnell, wie gedreht wird. */
  private ticke(b: Inkursionsbaender, war: number, hier: number, t: number): void {
    if (Math.floor(war / TICKT) === Math.floor(hier / TICKT) || this.hoechst < KAPUTT) return;
    this.getickt += 1;
    this.spiele(this.kasten, { ton: '', um: 0, spanne: 0, laut: 1, seite: this.getickt % 2 ? -0.15 : 0.15, takt: -1 }, b[`tick${this.getickt % 2}`]!.vor, 0, this.getickt % 2 ? -0.15 : 0.15, t);
  }
  private heile(b: Inkursionsbaender, t: number): void {
    if (this.hoechst < KAPUTT) return;
    this.hoechst = 0;
    this.schweige(this.kasten, 0.06);
    this.fuelle(t, 0.1);
    this.akkord = this.spiele(this.kasten, EINSAETZE.find((e) => e.ton === 'heil')!, b.heil!.vor, 0, 0, t);
  }

  /** Ein Ton, der dem Drehen folgt: Er ist immer dort, wo `x` gerade ist, egal wie schnell. `p`: so weit ist er, 0 bis 1. */
  private folge(r: Reihe, i: number, e: Einsatz, puffer: AudioBuffer, p: number, da: boolean, seite: number, dt: number, t: number): void {
    let s = r.folgt.get(i);
    if (!da) { if (s) { klinge(s, t, 0.02); r.folgt.delete(i); } return; }
    // Umgedreht ist es ein Sog und kein Schlag: Der größte Schlag bleibt der vorwärts.
    const lang = puffer.duration, soll = p * lang, roh = (r.tempo / e.spanne) * lang;
    if (s) { s.stelle += s.tempo * dt; if (Math.abs(s.stelle - soll) > DANEBEN * Math.min(1, lang) || s.stelle >= lang || s.bis <= t) { klinge(s, t, 0.03); r.folgt.delete(i); s = undefined; } }
    if (!s) {
      // Solange niemand dreht, fängt auch nichts an.
      if (roh < 0.05) return;
      s = this.spiele(r, e.gross ? { ...e, laut: e.laut * ZURUECK_GROSS } : e, puffer, soll, seite, t, klemme(roh)) ?? undefined;
      if (!s) return;
      r.frei.delete(s); r.folgt.set(i, s);
    }
    const tempo = klemme(roh + (soll - s.stelle) * HOLT_AUF), offen = Math.min(1, roh / TEMPO.voll);
    if (Math.abs(tempo - s.tempo) > 0.01) { s.quelle.playbackRate.setTargetAtTime(tempo, t, 0.015); s.tempo = tempo; }
    if (Math.abs(offen - s.offen) > 0.01) { s.regler.gain.setTargetAtTime(offen * s.laut, t, 0.03); s.offen = offen; }
    if (e.nach !== undefined) s.seite?.pan.setTargetAtTime(seite, t, 0.03);
  }
  private spiele(r: Reihe, e: Einsatz, puffer: AudioBuffer, ab: number, seite: number, t: number, tempo = 0): Stimme | null {
    if (this.stimmen() >= STIMMEN) {
      // Das Leiseste weicht, nie einer der großen Schläge.
      const alle = [...this.kasten.frei].filter((s) => !s.gross && s.bis > t + 0.02).sort((a, b) => a.laut * (a.bis - t) - b.laut * (b.bis - t));
      if (!alle[0]) return null;
      klinge(alle[0], t, 0.03);
    }
    const k = this.ktx, quelle = k.createBufferSource(), regler = k.createGain(), pan = typeof k.createStereoPanner === 'function' ? k.createStereoPanner() : null;
    quelle.buffer = puffer; quelle.playbackRate.value = tempo || 1;
    const offen = tempo ? Math.min(1, tempo / TEMPO.voll) : 1, laut = e.laut;
    if (ab > 0) { regler.gain.value = 0; regler.gain.setTargetAtTime(laut * offen, t, 0.008); } else regler.gain.value = laut * offen;
    quelle.connect(regler); const aus = e.gross ? this.gross : this.bett;
    if (pan) { pan.pan.value = seite; regler.connect(pan); pan.connect(aus); } else regler.connect(aus);
    quelle.start(t, ab);
    quelle.onended = () => { regler.disconnect(); pan?.disconnect(); };
    const s: Stimme = { quelle, regler, seite: pan, von: t, bis: tempo ? Infinity : t + puffer.duration - ab, laut, gross: e.gross ?? false, stelle: ab, tempo: tempo || 1, offen };
    r.frei.add(s);
    return s;
  }
  private schweige(r: Reihe, dauer: number): void {
    const t = this.ktx.currentTime;
    for (const s of [...r.folgt.values(), ...r.frei]) klinge(s, t, dauer);
    r.folgt.clear(); r.frei.clear();
  }
  private dauere(b: Inkursionsbaender, name: string, wert: number, zug: number, t: number): void {
    let d = this.dauer.get(name);
    if (wert <= 0) { if (d) { ende(d, t, 0.35); this.dauer.delete(name); } return; }
    if (!d) {
      const quelle = this.ktx.createBufferSource(), regler = this.ktx.createGain();
      quelle.buffer = b[name]!.vor; quelle.loop = true; regler.gain.value = 0; quelle.connect(regler); regler.connect(this.bett); quelle.start(t);
      d = { quelle, regler, wert: 0, zug: 1 }; this.dauer.set(name, d);
    }
    if (Math.abs(zug - d.zug) > 0.01) { d.quelle.playbackRate.setTargetAtTime(zug, t, 0.03); d.zug = zug; }
    if (Math.abs(wert - d.wert) < 0.01) return;
    d.regler.gain.setTargetAtTime(wert, t, 0.08); d.wert = wert;
  }
  /** Von wo es kommt. Ohne Ort steht man davor oder sitzt im Film. */
  private ordne(ort: Ort | undefined, ohr: Ohr, t: number): void {
    const wo = ort && lageZu(ort, ohr), gerichtet = wo !== undefined && hatRichtung(wo);
    if (gerichtet !== (this.weg !== null)) {
      this.regler.disconnect();
      if (gerichtet) { this.weg = baueWeg(this.ktx, wo, this.ziel); this.regler.connect(this.weg.eingang); } else { this.weg!.trenne(); this.weg = null; this.regler.connect(this.ziel); }
    } else if (gerichtet) this.weg!.stelle(wo);
    const stark = GESAMT * (gerichtet ? GLAS.laut * naeheFaktor(wo, GLAS.verlust) * dbFaktor(AUSGLEICH_DB) : ort ? GLAS.laut : 1);
    if (Math.abs(stark - this.stark) < 0.005) return;
    const hz = ort ? GLAS.hz : 20000;
    if (this.stark < 0) { this.regler.gain.value = stark; this.glas.frequency.value = hz; } else { this.regler.gain.setTargetAtTime(stark, t, 0.06); this.glas.frequency.setTargetAtTime(hz, t, 0.06); }
    this.stark = stark;
  }
}
/** Im Haus hören die anderen weniger davon: nichts, was abgefangen wird, und nur die Raketen der einen Erde. */
function gilt(e: Einsatz, film: boolean): boolean { return film || !(e.ton.startsWith('abgefangen') || ((e.ton.startsWith('salve') || e.ton.startsWith('flug')) && e.seite > 0)); }
const klemme = (tempo: number): number => Math.min(TEMPO.bis, Math.max(TEMPO.von, tempo));
function klinge(s: Stimme, t: number, dauer: number): void {
  if (s.bis <= t) return;
  s.regler.gain.cancelScheduledValues(t); s.regler.gain.setTargetAtTime(0, t, dauer / 4); s.quelle.stop(t + dauer * 1.4); s.bis = t + dauer;
}
function ende(d: Dauerton, t: number, dauer: number): void { d.regler.gain.cancelScheduledValues(t); d.regler.gain.setTargetAtTime(0, t, dauer / 4); d.quelle.stop(t + dauer * 1.4); }
