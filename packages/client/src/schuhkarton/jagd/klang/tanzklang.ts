/**
 * Spielt das Tanzlied (tanzlied.ts) dort, wo getanzt wird: `Leihe` hält es bereit, `Tanzklang` lässt es klingen.
 *
 * Das Lied hat gut hundert Noten, am Pult ist aber nur Platz für zehn Klänge. Deshalb rechnet es der Browser einmal im Hintergrund aus und spielt danach
 * nur noch die fertige Schleife: eine einzige Quelle, deren Ende nahtlos in ihren Anfang läuft.
 */
import { TANZWEITE } from '@brauweg/schuhkarton-kern/jagd/tanz';

import { holeEinstellungen } from '../../../klang';
import { baueSchicht, weissesRauschen, type Lauf, type Pult, type Spur } from '../../klang/pult';
import { dbFaktor, laenge, zufallAus } from '../../klang/schicht';
import { TANZLIED_DB } from './aussteuerung';
import { AUSGLEICH_DB, baueWeg, hatRichtung, lageZu, naeheFaktor, reichFaktor, type Ohr, type Ort, type Richtungsweg } from './richtung';
import { legeAufRing, LIED_S, SCHLAG_S, tanzlied, type Stelle } from './tanzlied';

// ---------------------------------------------------------------- Auf Vorrat rechnen

/** Damit ist eine Runde genau 560.400 Werte lang; bei 44.100 bliebe ein halber übrig. */
const RATE = 48000;
const RAUM = { dauer: 1.1, dumpf: 2600, anteil: 0.22 } as const;

let lied: Spur | null = null, rechnet = false, geht = true, halter = 0;

/** `da()` beginnt zu rechnen, sobald zum ersten Mal jemand fragt, und gibt so lange `null`. Der letzte, der es zurückgibt, gibt den Speicher frei: gut 2 MB. */
export function leiheLied(): { da(): Spur | null; zurueck(): void } {
  let meine = true;
  halter += 1;
  return {
    da: () => { if (!lied) beginne(); return lied; },
    zurueck: () => {
      if (!meine) return;
      meine = false;
      halter -= 1;
      if (halter === 0) lied = null;
    },
  };
}

function beginne(): void {
  if (rechnet || !geht || holeEinstellungen().sounds === 0) return;
  rechnet = true;
  // Ohne Lied tanzt er eben still. Ein zweiter Versuch ginge genauso aus.
  void rechneLied().catch(() => null).then((l) => { rechnet = false; if (!l) geht = false; else if (halter > 0) lied = l; });
}

/**
 * Schlag für Schlag und nicht alles auf einmal: Ein Browser rechnet jeden Knoten die ganze Zeit mit, auch den, dessen Note längst verklungen ist. So
 * geht es fünfmal so schnell, und dazwischen kommt das Spiel zum Zug.
 */
export async function rechneLied(): Promise<Spur | null> {
  const Bau = globalThis.OfflineAudioContext ?? (globalThis as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!Bau) return null;
  const n = Math.round(LIED_S * RATE), trocken = new Float32Array(n), zufall = zufallAus(13), schlaege = new Map<number, Stelle[]>();
  for (const s of tanzlied()) { const nr = Math.floor(s.um / SCHLAG_S); schlaege.set(nr, [...(schlaege.get(nr) ?? []), s]); }
  for (const [nr, stellen] of schlaege) {
    const ab = Math.floor(nr * SCHLAG_S * RATE), von = ab / RATE;
    const k = new Bau(1, Math.ceil(Math.max(...stellen.map((s) => s.um - von + laenge(s.rezept))) * RATE), RATE), rauschen = weissesRauschen(k, zufall);
    for (const s of stellen) for (const schicht of s.rezept) baueSchicht(k, schicht, s.um - von, k.destination, { rauschen, zufall });
    legeAufRing(trocken, (await rechne(k)).getChannelData(0), ab);
  }
  const k = new Bau(1, n + Math.ceil(RAUM.dauer * RATE), RATE), puffer = k.createBuffer(1, n, RATE), quelle = k.createBufferSource();
  const dumpf = k.createBiquadFilter(), raum = k.createConvolver(), anteil = k.createGain();
  puffer.getChannelData(0).set(trocken);
  dumpf.type = 'lowpass';
  dumpf.frequency.value = RAUM.dumpf;
  raum.buffer = nachhall(k, zufall);
  anteil.gain.value = RAUM.anteil;
  quelle.buffer = puffer;
  quelle.connect(dumpf).connect(raum).connect(anteil).connect(k.destination);
  quelle.start(0);
  const hall = (await rechne(k)).getChannelData(0), fertig = k.createBuffer(1, n, RATE), ring = fertig.getChannelData(0);
  ring.set(trocken);
  legeAufRing(ring, hall, 0);
  return { puffer: fertig, versatz: 0 };
}

/** Alte Safaris melden sich nur über das Ereignis, neue auch über ein Versprechen. */
const rechne = (k: OfflineAudioContext): Promise<AudioBuffer> =>
  new Promise((gut, schlecht) => { k.oncomplete = (e) => gut(e.renderedBuffer); (k.startRendering() as Promise<AudioBuffer> | undefined)?.then(gut, schlecht); });

function nachhall(k: BaseAudioContext, zufall: () => number): AudioBuffer {
  const n = Math.round(RATE * RAUM.dauer), b = k.createBuffer(1, n, RATE), d = b.getChannelData(0);
  for (let i = 0; i < n; i += 1) d[i] = (zufall() * 2 - 1) * Math.exp((-6.5 * i) / n);
  return b;
}

// ---------------------------------------------------------------- Spielen

export interface Tanzlage {
  /** Wo er tanzt. Fehlt der Ort, klingt es ringsum und voll: für die eigene Figur und auf dem Treppchen. */
  ort?: Ort;
  /** So lange (s) tanzt er schon in dem Bild, das gerade zu sehen ist. Daraus folgt die Stelle im Lied, auch für den, der erst jetzt dazukommt. */
  seit: number;
  /** 0 bis 1. */
  laut?: number;
}

/** Laufen Bild und Lied weiter auseinander (s), setzt es an der richtigen Stelle neu ein. Darunter sieht man es nicht. */
const DANEBEN = 0.07;
/** Alles Neue ist so weit (s) im Voraus geplant: Was sofort beginnen soll, beginnt sonst erst mit dem nächsten Block und damit zu spät. */
const GLEICH = 0.03;
/** Über das ganze Haus verlöre es so viel, wie jeder andere Klang; vorher endet aber `TANZWEITE`. */
const VERLUST = 0.5;

const imKreis = (t: number): number => ((t % LIED_S) + LIED_S) % LIED_S;

export class Tanzklang {
  private lauf: Lauf | null = null;
  /** Der Regler und dahinter zwei Wege: einer ohne Richtung, einer mit. */
  private regler: GainNode | null = null;
  private gerade: GainNode | null = null;
  private weg: (Richtungsweg & { ein: GainNode }) | null = null;
  private wert = -1;
  /** Um diese Zeit des Kontexts stand die Schleife auf ihrem Anfang. */
  private anfang = 0;
  private alte: { trenne: () => void; ab: number }[] = [];

  constructor(private readonly pult: Pult, private readonly ziel: AudioNode, private readonly lied: () => Spur | null) {}

  get laeuft(): boolean { return this.lauf !== null; }

  /** Darf jeden Augenblick gerufen werden: Es beginnt, zieht mit und rückt zurecht. Gibt zurück, wie laut es hier ist, 0 bis 1. */
  spiele(l: Tanzlage, ohr: Ohr): number {
    const spur = this.lied(), t = this.pult.ktx.currentTime;
    this.raeume(t);
    const wo = l.ort && lageZu(l.ort, ohr), gerichtet = wo !== undefined && hatRichtung(wo);
    const anteil = (l.laut ?? 1) * (gerichtet ? reichFaktor(wo, TANZWEITE) * naeheFaktor(wo, VERLUST) : 1);
    if (!spur || !(anteil > 0) || !(l.seit >= 0)) { this.still(0.4); return 0; }
    // Der Anlauf der Hand verdrängt auch die Musik, wenn das Pult voll ist. Danach geht es weiter, als wäre nichts gewesen.
    if (this.lauf && this.lauf.bis <= t + GLEICH) this.legeAb();
    if (this.lauf) { const neben = Math.abs(imKreis(l.seit - (t - this.anfang) + LIED_S / 2) - LIED_S / 2); if (neben > DANEBEN) this.still(0.05); }
    if (!this.lauf && !this.beginne(spur, imKreis(l.seit + GLEICH), t + GLEICH)) return 0;
    this.stelle(anteil * (gerichtet ? dbFaktor(AUSGLEICH_DB) : 1), t);
    this.gerade!.gain.setTargetAtTime(gerichtet ? 0 : 1, t, 0.04);
    this.weg!.ein.gain.setTargetAtTime(gerichtet ? 1 : 0, t, 0.04);
    if (gerichtet) this.weg!.stelle(wo);
    return anteil;
  }

  /** Klingt über `dauer` Sekunden aus. */
  still(dauer: number): void {
    const l = this.lauf;
    if (!l) return;
    this.pult.beende((x) => x === l, this.pult.ktx.currentTime, dauer);
    this.legeAb();
  }

  entsorgen(): void {
    this.still(0.1);
    for (const a of this.alte) a.trenne();
    this.alte = [];
  }

  private beginne(spur: Spur, stelle: number, um: number): boolean {
    const k = this.pult.ktx, regler = k.createGain(), gerade = k.createGain(), ein = k.createGain(), weg = baueWeg(k, { rechts: 0, hoch: 0, vorn: 1, weit: 1 }, this.ziel);
    for (const g of [regler, gerade, ein]) g.gain.value = 0;
    regler.connect(gerade).connect(this.ziel);
    regler.connect(ein).connect(weg.eingang);
    const lauf = this.pult.spiele([{ quelle: 'aufnahme', ab: 0, dauer: Infinity, laut: 1, huelle: [[0, 0], [0.04, 1]], stueck: [stelle, LIED_S], schleife: LIED_S }],
      { gruppe: 'ereignis', ziel: regler, um, laut: dbFaktor(TANZLIED_DB), wichtig: 5, spur });
    if (!lauf) { weg.trenne(); return false; }
    Object.assign(this, { lauf, regler, gerade, weg: { ...weg, ein }, anfang: lauf.von - stelle, wert: -1 });
    return true;
  }

  /** Nur, wenn es sich hörbar ändert: Sonst sammelte sich je Augenblick eine Anweisung mehr an. */
  private stelle(wert: number, t: number): void {
    if (Math.abs(wert - this.wert) < 0.01) return;
    this.regler!.gain.setTargetAtTime(wert, t, this.wert < 0 ? 0.01 : 0.06);
    this.wert = wert;
  }

  private legeAb(): void {
    const { lauf, regler, gerade, weg } = this;
    this.lauf = null;
    // Die Ohrmuschel klingt ein paar Millisekunden nach.
    if (lauf) this.alte.push({ ab: lauf.bis + 0.15, trenne: () => { regler!.disconnect(); gerade!.disconnect(); weg!.ein.disconnect(); weg!.trenne(); } });
  }

  private raeume(t: number): void {
    this.alte = this.alte.filter((a) => { if (a.ab > t) return true; a.trenne(); return false; });
  }
}
