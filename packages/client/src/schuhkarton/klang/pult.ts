/**
 * Das Mischpult: macht aus Rezepten WebAudio-Knoten, führt Buch über die Stimmen und hält die Summe
 * unter der Übersteuerung.
 *
 *   Ereignisse ─┬──────────────┐
 *               └ Karton-Hall ─┤ Töne-Regler ─┐
 *   Stimme ── (Wand + Hall) ───┘              ├─ Hauptregler ─ Begrenzer ─ Ausgang
 *   Musik ── Musik-Regler ─────────────────────┘
 *
 * Höchstens 16 Quellen laufen zugleich, streng gezählt: jeder Schwinger und jedes Rauschen ist eine.
 * Sechs Plätze gehören der Musik, zehn allem anderen. Ohne die Teilung hätte eine hektische Szene die
 * Musik mitten im Takt zerrissen.
 */
import { gleichzeitig, laenge, type Bahn, type Rezept, type Schicht, type Zufall } from './schicht';

export type Gruppe = 'ereignis' | 'stimme' | 'musik';
export type Sicht = 'mensch' | 'alien';

export const STIMMEN_HOECHSTENS = 16;
export const STIMMEN_MUSIK = 6;
export const STIMMEN_REST = STIMMEN_HOECHSTENS - STIMMEN_MUSIK;

/** So lange blendet eine verdrängte Stimme aus; kürzer knackt. */
const KAPPEN = 0.006;
/** Kleinster Hüllenwert (-60 dB): Exponentielle Rampen dürfen nie auf 0 laufen. */
const FAST_NULL = 0.001;
/** Beginn und Pegel des Begrenzers. Darunter bleibt jeder Klang unberührt. */
const GRENZE_DB = -3;
const VERHAELTNIS = 20;

interface Stueck { quelle: AudioScheduledSourceNode; von: number; bis: number }
export interface Lauf {
  gruppe: Gruppe;
  wichtig: number;
  von: number;
  bis: number;
  stuecke: Stueck[];
  ausgang: GainNode;
}

/** Die geladene Tonspur. `versatz` (s): Um so viel liegt alles darin später als geplant, denn je nach Browser stellt der Decoder etwas Stille voran. */
export interface Spur { puffer: AudioBuffer; versatz: number }

export interface Spielweise {
  gruppe: Gruppe;
  ziel: AudioNode;
  /** Beginn auf der Uhr des Kontexts. */
  um: number;
  laut: number;
  wichtig: number;
  /** -1 links bis 1 rechts. */
  seite?: number;
  /** Woraus Aufnahmen kommen. Ohne sie bleibt ein Rezept mit Aufnahme stumm. */
  spur?: Spur | null;
}

export class Pult {
  readonly toene: GainNode;
  readonly stimme: GainNode;
  /** Hier hängen die Gleise der Musik (jagd/klang/musik.ts). */
  readonly musik: GainNode;
  /** Zählt Klänge, die keinen Platz bekamen, und solche, die Platz machen mussten. */
  verworfen = 0;
  verworfeneNoten = 0;
  verdraengt = 0;

  private readonly toeneRegler: GainNode;
  private readonly musikRegler: GainNode;
  private readonly haupt: GainNode;
  private readonly rauschen: AudioBuffer;
  private laeufe: Lauf[] = [];

  constructor(readonly ktx: BaseAudioContext, sicht: Sicht, private readonly zufall: Zufall) {
    this.rauschen = weissesRauschen(ktx, zufall);
    this.haupt = ktx.createGain();
    this.toeneRegler = ktx.createGain();
    this.musikRegler = ktx.createGain();
    this.toene = ktx.createGain();
    this.stimme = ktx.createGain();
    this.musik = ktx.createGain();

    this.toene.connect(this.toeneRegler);
    // Alles spielt in einem Pappkarton: ein kurzer, dumpfer Nachklang hält die Geräusche zusammen.
    this.hall(this.toene, 0.16, 1500, 0.2);
    this.stimmweg(sicht);
    this.musik.connect(this.musikRegler);
    this.toeneRegler.connect(this.haupt);
    this.musikRegler.connect(this.haupt);
    this.begrenzer();
  }

  /** Regler setzen, alle 0 bis 1 und schon quadriert. Weich, damit nichts knackt. */
  regeln(toene: number, musik: number): void {
    const t = this.ktx.currentTime;
    this.toeneRegler.gain.setTargetAtTime(toene, t, 0.02);
    this.musikRegler.gain.setTargetAtTime(musik, t, 0.02);
  }

  /** Beim Aufbau: sofort, ohne Anlauf. */
  regelnSofort(toene: number, musik: number): void {
    this.toeneRegler.gain.value = toene;
    this.musikRegler.gain.value = musik;
  }

  /** Spielt ein Rezept. `null`, wenn kein Platz war. */
  spiele(rezept: Rezept, wie: Spielweise): Lauf | null {
    if (rezept.length === 0 || wie.laut <= 0 || (!wie.spur && rezept.some((s) => s.stueck))) return null;
    const jetzt = this.ktx.currentTime;
    this.aufraeumen(jetzt);
    const um = this.platz(rezept, Math.max(wie.um, jetzt), jetzt, wie);
    if (um === null) {
      if (wie.gruppe === 'musik') this.verworfeneNoten += 1;
      else this.verworfen += 1;
      return null;
    }

    const ausgang = this.ktx.createGain();
    ausgang.gain.value = wie.laut;
    let ende: AudioNode = ausgang;
    // Safari kennt den Panorama-Knoten erst seit 14.1; ohne ihn bleibt der Klang in der Mitte.
    if (wie.seite && typeof this.ktx.createStereoPanner === 'function') {
      const p = this.ktx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, wie.seite));
      ausgang.connect(p);
      ende = p;
    }
    ende.connect(wie.ziel);

    const stuecke = rezept.map((s) => baueSchicht(this.ktx, s, um, ausgang, { rauschen: this.rauschen, zufall: this.zufall, spur: wie.spur }));
    const lauf: Lauf = { gruppe: wie.gruppe, wichtig: wie.wichtig, von: um, bis: um + laenge(rezept), stuecke, ausgang };
    this.laeufe.push(lauf);
    const letztes = stuecke.reduce((a, b) => (b.bis > a.bis ? b : a));
    letztes.quelle.onended = () => ende.disconnect();
    return lauf;
  }

  /** Lässt alles, was `welche` trifft, ab `um` über `dauer` Sekunden verklingen und gibt die Stimmen frei. */
  beende(welche: (l: Lauf) => boolean, um: number, dauer: number): void {
    for (const l of this.laeufe) if (welche(l) && l.bis > um) this.kappe(l, um, dauer);
  }

  /** Wie viele Stimmen laufen gerade. */
  belegt(gruppe?: Gruppe): number {
    const t = this.ktx.currentTime;
    let n = 0;
    for (const l of this.laeufe) {
      if (gruppe && l.gruppe !== gruppe) continue;
      for (const s of l.stuecke) if (s.von <= t && s.bis > t) n += 1;
    }
    return n;
  }

  // -------------------------------------------------------------- Stimmen verteilen

  /**
   * Sucht Platz und gibt den Beginn zurück. Reicht er nicht, weicht zuerst das Unwichtigste, bei
   * gleichem Rang das Älteste. Wichtigeres wird nie verdrängt, dann entfällt der neue Klang.
   */
  private platz(rezept: Rezept, wunsch: number, jetzt: number, wie: Spielweise): number | null {
    const musik = wie.gruppe === 'musik';
    const grenze = musik ? STIMMEN_MUSIK : STIMMEN_REST;
    let um = wunsch;
    for (;;) {
      const neu = rezept.map((s) => ({ von: um + s.ab, bis: um + s.ab + s.dauer }));
      const bis = um + laenge(rezept);
      const nachbarn = this.laeufe.filter((l) => (l.gruppe === 'musik') === musik && l.bis > um && l.von < bis);
      if (gleichzeitig([...neu, ...nachbarn.flatMap((l) => l.stuecke)]) <= grenze) return um;
      // Musik ist im Voraus geplant und verdrängt nichts; test hält fest, dass das nie nötig ist.
      if (musik) return null;
      const opfer = nachbarn
        .filter((l) => l.wichtig <= wie.wichtig && l.bis > jetzt + KAPPEN)
        .sort((a, b) => a.wichtig - b.wichtig || a.von - b.von)[0];
      if (!opfer) return null;
      this.kappe(opfer, jetzt, KAPPEN);
      this.verdraengt += 1;
      um = Math.max(um, jetzt + KAPPEN);
    }
  }

  private kappe(l: Lauf, um: number, dauer: number): void {
    const ende = um + dauer;
    const g = l.ausgang.gain;
    g.cancelScheduledValues(um);
    g.setValueAtTime(g.value, um);
    g.linearRampToValueAtTime(0, ende);
    for (const s of l.stuecke) {
      if (s.bis <= ende) continue;
      // Was erst später begänne, beginnt gar nicht: Ende auf den Beginn legen.
      s.bis = Math.max(s.von, ende);
      s.quelle.stop(s.bis);
    }
    l.bis = ende;
  }

  private aufraeumen(jetzt: number): void {
    this.laeufe = this.laeufe.filter((l) => l.bis > jetzt);
  }

  // -------------------------------------------------------------- Knoten bauen

  /** Kurzer Nachklang aus abklingendem Rauschen, parallel zum direkten Weg. */
  private hall(von: AudioNode, sekunden: number, dumpf: number, anteil: number): void {
    const k = this.ktx;
    const n = Math.ceil(k.sampleRate * sekunden);
    const b = k.createBuffer(1, n, k.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i += 1) d[i] = (this.zufall() * 2 - 1) * Math.exp((-6 * i) / n);
    const c = k.createConvolver();
    c.buffer = b;
    const f = k.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = dumpf;
    const g = k.createGain();
    g.gain.value = anteil;
    von.connect(f);
    f.connect(c);
    c.connect(g);
    g.connect(this.toeneRegler);
  }

  /**
   * Der Weg der Alienstimme. Für die Menschen steht das Alien riesig hinter der Hauswand: Höhen weg,
   * langer Nachklang. Für das Alien selbst ist es die eigene Stimme: nah, trocken, mit Brustton.
   */
  private stimmweg(sicht: Sicht): void {
    const k = this.ktx;
    const f = k.createBiquadFilter();
    if (sicht === 'mensch') {
      f.type = 'lowpass';
      f.frequency.value = 850;
      f.Q.value = 0.6;
      this.stimme.connect(f);
      this.hall(f, 0.9, 900, 0.5);
    } else {
      f.type = 'lowshelf';
      f.frequency.value = 160;
      f.gain.value = 3;
      this.stimme.connect(f);
    }
    f.connect(this.toeneRegler);
  }

  /**
   * Zwei Stufen: ein Kompressor als Begrenzer und dahinter eine Kennlinie, die nie über 0,95 kommt.
   * Der Kompressor allein lässt die ersten Millisekunden eines Schlags durch, die Kennlinie allein
   * verzerrte bei Dauerlast.
   */
  private begrenzer(): void {
    const k = this.ktx;
    const b = k.createDynamicsCompressor();
    b.threshold.value = GRENZE_DB;
    b.knee.value = 0;
    b.ratio.value = VERHAELTNIS;
    b.attack.value = 0.001;
    b.release.value = 0.12;
    // WebAudio hebt nach dem Kompressor von selbst an (Norm: Kehrwert der Dämpfung bei 0 dB, hoch 0,6).
    const zurueck = k.createGain();
    zurueck.gain.value = 10 ** ((0.6 * (GRENZE_DB - GRENZE_DB / VERHAELTNIS)) / 20);
    const kennlinie = k.createWaveShaper();
    kennlinie.curve = weicheKante();
    this.haupt.connect(b);
    b.connect(zurueck);
    zurueck.connect(kennlinie);
    kennlinie.connect(k.destination);
  }
}

/** Woraus eine Schicht ihr Rauschen, ihren Zufall und ihre Aufnahme nimmt. */
export interface Vorrat { rauschen: AudioBuffer; zufall: Zufall; spur?: Spur | null }

/** Zwei Sekunden weißes Rauschen; jede Schicht liest es von einer anderen Stelle an. */
export function weissesRauschen(k: BaseAudioContext, zufall: Zufall): AudioBuffer {
  const b = k.createBuffer(1, k.sampleRate * 2, k.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = zufall() * 2 - 1;
  return b;
}

/** Baut eine Schicht ab `um` und hängt sie an `ziel`. Auch das Tanzlied (jagd/klang/tanzklang.ts) entsteht damit, bloß auf Vorrat statt am Pult. */
export function baueSchicht(k: BaseAudioContext, s: Schicht, um: number, ziel: AudioNode, { rauschen, zufall, spur }: Vorrat): Stueck {
  const von = um + s.ab;
  const bis = von + s.dauer;
  let quelle: AudioScheduledSourceNode;
  if (s.quelle === 'aufnahme') {
    const q = k.createBufferSource();
    q.buffer = spur!.puffer;
    q.playbackRate.value = s.tempo ?? 1;
    if (s.schleife) { q.loop = true; q.loopStart = 0; q.loopEnd = s.schleife; }
    q.start(von, Math.max(0, s.stueck![0] + spur!.versatz));
    quelle = q;
  } else if (s.quelle === 'rauschen') {
    const q = k.createBufferSource();
    q.buffer = rauschen;
    q.loop = true;
    q.start(von, zufall() * 1.5);
    quelle = q;
  } else {
    const o = k.createOscillator();
    o.type = s.quelle;
    if (s.hoehe) fahre(o.frequency, s.hoehe, von);
    o.start(von);
    quelle = o;
  }
  // Eine Schleife endet erst, wenn jemand sie beendet.
  if (Number.isFinite(bis)) quelle.stop(bis);
  let kette: AudioNode = quelle;
  if (s.filter) {
    const f = k.createBiquadFilter();
    f.type = s.filter.art;
    f.Q.value = s.filter.q;
    fahre(f.frequency, s.filter.bahn, von);
    kette.connect(f);
    kette = f;
  }
  const g = k.createGain();
  huelle(g.gain, s, von);
  kette.connect(g);
  g.connect(ziel);
  return { quelle, von, bis };
}

/** Bis 0,75 unverändert, darüber immer flacher bis 0,95. Eingaben über 1 bleiben bei 0,95 stehen. */
export function weicheKante(): Float32Array<ArrayBuffer> {
  const n = 4097;
  const kurve = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const x = (i / (n - 1)) * 2 - 1;
    const b = Math.abs(x);
    const y = b <= 0.75 ? b : 0.75 + 0.2 * Math.sin((((b - 0.75) / 0.25) * Math.PI) / 2);
    kurve[i] = Math.sign(x) * y;
  }
  return kurve;
}

function fahre(p: AudioParam, bahn: Bahn, von: number): void {
  p.setValueAtTime(bahn[0]![1], von + bahn[0]![0]);
  for (const [t, w] of bahn.slice(1)) p.exponentialRampToValueAtTime(Math.max(1, w), von + t);
}

/** Aufwärts gerade, abwärts exponentiell (so verklingen echte Dinge), die letzten 3 ms bis auf null. */
function huelle(p: AudioParam, s: Schicht, von: number): void {
  let vorher = s.huelle[0]![1];
  p.setValueAtTime(vorher * s.laut, von);
  const letzte = s.huelle.length - 1;
  s.huelle.forEach(([t, w], i) => {
    if (i === 0) return;
    if (w >= vorher || vorher <= 0) p.linearRampToValueAtTime(w * s.laut, von + t);
    else if (i === letzte) {
      p.exponentialRampToValueAtTime(FAST_NULL * s.laut, von + Math.max(t - 0.003, s.huelle[i - 1]![0] + 0.001));
      p.linearRampToValueAtTime(0, von + t);
    } else p.exponentialRampToValueAtTime(Math.max(FAST_NULL, w) * s.laut, von + t);
    vorher = w;
  });
}
