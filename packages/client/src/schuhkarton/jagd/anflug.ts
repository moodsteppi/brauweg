/**
 * Der Flug der Kamera zu dem, was kaputt ist, und zurück: Repariert das Alien etwas, fliegt sie von genau dort, wo sie gerade steht, vor den
 * Gegenstand und schaut am Ende frontal und nah darauf. Dort steht das Kaputte als echtes Modell (werkfeld/) und wird an Ort und Stelle repariert. Danach geht es
 * denselben Weg zurück in die Spielkamera. Nur Rechnen: kein three.js, kein Browser, damit jede Regel hier geprüft werden kann.
 *
 * Geschnitten wird nie: Der Flug beginnt immer bei der Lage aus dem letzten Bild, und zurück endet er bei der Lage, die die Spielkamera in
 * diesem Augenblick hat. Wann es losgeht, sagt allein der Server (`PflichtStufe`); hier wird nur die Zeit dazwischen gefüllt (WEG.dauer).
 */
import type { PflichtStufe, Punkt, Punkt3, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { klemme } from '@brauweg/schuhkarton-kern/jagd/arena';

import { kurz, richtungAus, type Kameralage } from './kamera';
import { bogenZu, endlage, istHoch, werklage, type Bogen } from './werkfeld/lage';

export const FLUG = {
  /** Sekunden hin, gezählt ab dem Beginn von `geht`. Danach bleibt bis `weg` ein Augenblick, in dem man sieht, was kaputt ist. */
  hin: 1.05,
  /** Kommt die Meldung spät, etwa weil am Anfang der Runde noch geladen wird, fliegt sie schneller, aber nie schneller als so. */
  eilig: 0.6,
  /** So lange nach dem Beginn von `kommt` ist das Ergebnis gelesen; dann geht es zurück, und das kürzer. */
  zurueckAb: 0.42,
  zurueck: 0.83,
  /** Wer weniger Bewegung will, sieht statt des Flugs die alte Ansicht in die neue übergehen (Sekunden). */
  blende: 0.3,
} as const;

/** Dorthin schaut sie am Ende: auf die Mitte des Werkfelds. Wo sie dafür steht, rechnet werkfeld/lage.ts aus. */
export const flugziel = (spiel: SpielArt, seiten: number): Punkt3 => werklage(spiel, istHoch(seiten)).mitte;
export { endlage };

const GRAD = Math.PI / 180;
/** So viel weiter vorn als unter ihr (Meter je Meter Höhe) muss etwas liegen, damit sie es beim Fliegen im Auge behält. */
const UNTER_IHR = 0.1;

/** Beginnt und endet ohne Ruck: Auch die Beschleunigung ist an beiden Enden null. */
export const weich = (t: number): number => { const u = klemme(t, 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); };
const mische = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Gleich viel näher je Schritt, statt gleich viele Meter: Sonst schösse sie am Ende auf den Gegenstand zu. */
const mischeMal = (a: number, b: number, t: number): number => a * (b / a) ** t;
/**
 * Sie schaut früh hin (hin), dreht sich (dreht) und kommt heran (heran), solange sie noch hoch über Mauern und Schränken ist, erst noch etwas steiler von oben
 * (buckel, höchstens steil), und senkt sich zuletzt (spaet) im Bogen davor hinunter. Bei 1 ginge alles gleichzeitig, und sie flöge schräg durch die Mauer.
 */
const SONST: Bogen = { hin: 2.4, heran: 1.9, dreht: 1.9, spaet: 2, steil: 1.28, buckel: 0.8 };
const frueh = (s: number, wie: number): number => 1 - (1 - s) ** wie;

/** Wo ein Punkt im Bild ist: `quer` nach rechts und `hoch` nach oben, von der Mitte an gerechnet und in Längen je Meter Tiefe. */
export function imBlick({ ort, gier, neigung }: Kameralage, p: Punkt3): { quer: number; hoch: number; tief: number } {
  const x = p.x - ort.x, y = p.y - ort.y, z = p.z - ort.z, vor = x * Math.sin(gier) + z * Math.cos(gier), s = Math.sin(neigung), c = Math.cos(neigung), tief = vor * c - y * s;
  return { quer: (z * Math.sin(gier) - x * Math.cos(gier)) / tief, hoch: (vor * s + y * c) / tief, tief };
}
/** Das Gegenstück: Wie muss sie von `ort` aus schauen, damit der Punkt genau dort im Bild ist? */
function blickAuf(ort: Punkt3, p: Punkt3, quer: number, hoch: number): { gier: number; neigung: number } {
  const x = p.x - ort.x, y = p.y - ort.y, z = p.z - ort.z, auf = Math.hypot(hoch, 1), neigung = Math.atan(hoch) - Math.asin(klemme((y * Math.hypot(quer, auf)) / (Math.hypot(x, y, z) * auf), -1, 1));
  return { neigung, gier: Math.atan2(x, z) + Math.atan2(quer, Math.cos(neigung) + hoch * Math.sin(neigung)) };
}

/**
 * Die Lage auf halbem Weg, `t` von 0 (Spielkamera) bis 1 (vor dem Gegenstand). Gemischt werden nicht die beiden Orte, sondern wohin sie schaut, aus
 * welcher Entfernung und wie steil: So wird aus der Geraden ein Bogen. Den Kopf dreht sie dabei so, dass der Gegenstand im Bild stetig zur Mitte
 * wandert. Folgte der Blick nur dem Bogen, rutschte er beim Näherkommen erst einmal zum Rand hinaus.
 */
export function flug(spielkamera: Kameralage, spiel: SpielArt, seiten: number, t: number): Kameralage {
  const ende = endlage(spiel, seiten), ziel = flugziel(spiel, seiten), { hin, heran, dreht, spaet, steil, buckel } = { ...SONST, ...bogenZu(spiel) }, s = weich(t), nah = frueh(s, heran), a = spielkamera, r = richtungAus(a.gier, a.neigung), weitA = Math.max(1, (a.ort.y - ziel.y) / Math.max(0.2, -r.y)), weitB = Math.hypot(ende.ort.x - ziel.x, ende.ort.y - ziel.y, ende.ort.z - ziel.z);
  const gier = a.gier + kurz(ende.gier - a.gier) * frueh(s, dreht), neigung = mische(a.neigung, ende.neigung, s ** spaet) + buckel * Math.max(0, steil - a.neigung) * Math.sin(Math.PI * s), weit = mischeMal(weitA, weitB, nah), b = richtungAus(gier, neigung);
  const ort = (k: 'x' | 'y' | 'z'): number => mische(a.ort[k] + r[k] * weitA, ziel[k], frueh(s, hin)) - b[k] * weit;
  const o = { x: ort('x'), y: ort('y'), z: ort('z') }, enge = Math.tan((a.oeffnung / 2) * GRAD), offen = mischeMal(enge, Math.tan((ende.oeffnung / 2) * GRAD), s), da = imBlick(a, ziel), noch = ((1 - s) ** 2 * offen) / enge;
  const oeffnung = (2 * Math.atan(offen)) / GRAD;
  // Aus der Übersicht liegt der Wildgarten fast genau unter ihr oder schon dahinter: Von dort ließe sich der Kopf nur mit einem Ruck auf den Gegenstand drehen. Dann schaut sie den Bogen entlang, und der endet auf ihm.
  if ((ziel.x - a.ort.x) * Math.sin(a.gier) + (ziel.z - a.ort.z) * Math.cos(a.gier) < UNTER_IHR * (a.ort.y - ziel.y)) return { ort: o, gier, neigung, oeffnung };
  return { ort: o, ...blickAuf(o, ziel, da.quer * noch, da.hoch * noch), oeffnung };
}

/** Wie weit die Wände oben sind, 0 bis 1. Für das Alien sind sie sonst abgeschnitten, und an ihnen hängt manches, was kaputtgeht. Erst wenn sie über ihnen ist, wachsen sie. */
export const waendeOben = (t: number): number => { const u = klemme((t - 0.38) / 0.5, 0, 1); return u * u * (3 - 2 * u); };

/** Der helle Kreis im dunklen Haus (freiblick.ts). */
export interface Lichtkreis extends Punkt { weit: number }
/** So weit ist es um das Kaputte herum hell. */
const HELL = 9;

export interface Flugauftrag { stufe: PflichtStufe; spiel: SpielArt; /** So lange lief die Stufe in der neuesten Sicht schon (Sekunden). */ seit: number }

/** Merkt sich, wo sie gerade ist. Einmal je Bild gefragt. */
export class Anflug {
  /** 0 bei der Spielkamera, 1 vor dem Gegenstand. */
  private t = 0;
  private hin = false;
  private spiel: SpielArt | null = null;
  private von: Kameralage | null = null;
  private dauer: number = FLUG.hin;
  private lichtVon: Lichtkreis | null = null;
  private lichtZuletzt: Lichtkreis | null = null;

  constructor(/** Am Gerät ist weniger Bewegung eingestellt: Sie steht sofort am Ende, die Szene blendet über. */ private readonly ruhig = false) {}

  /** Wovor sie steht oder wohin sie gerade fliegt; `null` in der Spielkamera. */
  get vor(): SpielArt | null { return this.t > 0 || this.hin ? this.spiel : null; }
  get unterwegs(): boolean { return this.hin ? this.t < 1 : this.t > 0; }
  /** Angekommen: Jetzt wird repariert. */
  get da(): boolean { return this.hin && this.t >= 1; }
  /** Wie weit die Wände dafür oben sein müssen. */
  get waende(): number { return this.vor === null ? 0 : this.ruhig ? (this.hin ? 1 : 0) : waendeOben(this.t); }
  /** Wechselt gleich die Ansicht, ohne zu fliegen? Dann braucht es vorher ein Bild von der alten. */
  blendet(p: Flugauftrag | null): boolean { return this.ruhig && (this.gehtLos(p) || this.gehtZurueck(p)); }

  private gehtLos(p: Flugauftrag | null): p is Flugauftrag { return p !== null && p.stufe !== 'kommt' && (!this.hin || p.spiel !== this.spiel); }
  private gehtZurueck(p: Flugauftrag | null): boolean { return this.da && (p === null || (p.stufe === 'kommt' && p.seit >= FLUG.zurueckAb)); }

  /** `spielkamera`: wo sie jetzt ohne den Flug stünde; `zuletzt`: wo sie im letzten Bild stand, falls es eines gab. */
  bild(dt: number, p: Flugauftrag | null, spielkamera: Kameralage, zuletzt: Kameralage | null, seiten: number): Kameralage {
    if (this.gehtLos(p)) {
      this.hin = true;
      this.t = 0;
      this.spiel = p.spiel;
      this.von = zuletzt ?? spielkamera;
      this.lichtVon = this.lichtZuletzt;
      this.dauer = this.ruhig ? FLUG.blende : p.stufe === 'geht' ? klemme(FLUG.hin - p.seit, FLUG.eilig, FLUG.hin) : FLUG.eilig;
    } else if (this.gehtZurueck(p)) {
      this.hin = false;
      // Nicht dorthin, wo sie herkam: Die Hand ist jetzt hier, und die Spielkamera steht über ihr.
      this.von = this.lichtVon = null;
      this.dauer = this.ruhig ? FLUG.blende : FLUG.zurueck;
    }
    this.t = this.hin ? Math.min(1, this.t + dt / this.dauer) : Math.max(0, this.t - dt / this.dauer);
    const { vor } = this;
    if (vor === null) return spielkamera;
    if (this.ruhig) return this.hin ? endlage(vor, seiten) : spielkamera;
    return flug(this.von ?? spielkamera, vor, seiten, this.t);
  }
  /** Das Licht wandert mit hin und zurück, statt zu springen. `spiel`: der Kreis ohne den Flug. Nach `bild` fragen. */
  licht(spiel: Lichtkreis, seiten: number): Lichtkreis {
    const { vor } = this, von = this.lichtVon ?? spiel, s = this.ruhig ? Number(this.hin) : weich(this.t);
    if (vor === null) return (this.lichtZuletzt = spiel);
    const ziel = flugziel(vor, seiten);
    return (this.lichtZuletzt = { x: mische(von.x, ziel.x, s), z: mische(von.z, ziel.z, s), weit: mische(von.weit, HELL, s) });
  }
}
