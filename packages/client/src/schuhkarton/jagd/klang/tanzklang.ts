/**
 * Spielt das Tanzlied (tanzlied.ts) dort, wo getanzt wird: `leiheLied` hält es bereit, `Tanzklang` lässt es klingen: eine einzige Quelle, deren Ende
 * nahtlos in ihren Anfang läuft.
 */
import { TANZWEITE } from '@brauweg/schuhkarton-kern/jagd/tanz';

import type { Lauf, Pult, Spur } from '../../klang/pult';
import { dbFaktor } from '../../klang/schicht';
import { TANZLIED_DB } from './aussteuerung';
import { AUSGLEICH_DB, baueWeg, hatRichtung, lageZu, naeheFaktor, reichFaktor, type Ohr, type Ort, type Richtungsweg } from './richtung';
import { entpacke, verleih } from './spur';
import { LIED_S, LIEDDATEI } from './tanzlied';

/** Lädt erst, wenn zum ersten Mal jemand fragt, also wenn ein Churro am Tisch sitzt. Fehlt die Datei, tanzt er still. */
export const leiheLied = verleih(ladeLied, false);

/** Rückt die Schleife an den Anfang des Puffers. Wie viel Vorlauf ein Browser stehen lässt, ist gleich: Vor und hinter ihr läuft die Musik in der Datei weiter. */
export async function ladeLied(): Promise<Spur | null> {
  const { pfad, rate, werte, rand } = LIEDDATEI, puffer = await entpacke(pfad, rate);
  if (!puffer || puffer.length < rand + werte) return null;
  puffer.getChannelData(0).copyWithin(0, rand, rand + werte);
  return { puffer, versatz: 0 };
}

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
