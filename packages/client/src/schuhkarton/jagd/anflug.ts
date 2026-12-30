/**
 * Der Flug der Kamera zu dem, was kaputt ist, und zurück: Repariert das Alien etwas, fliegt sie von genau dort, wo sie gerade steht, vor den
 * Gegenstand und schaut am Ende frontal und nah darauf. Erst dann geht dort die Karte mit dem Minispiel auf (minispiele/). Danach geht es
 * denselben Weg zurück in die Spielkamera. Nur Rechnen: kein three.js, kein Browser, damit jede Regel hier geprüft werden kann.
 *
 * Geschnitten wird nie: Der Flug beginnt immer bei der Lage aus dem letzten Bild, und zurück endet er bei der Lage, die die Spielkamera in
 * diesem Augenblick hat. Wann es losgeht, sagt allein der Server (`PflichtStufe`); hier wird nur die Zeit dazwischen gefüllt (WEG.dauer).
 */
import type { PflichtStufe, Punkt, Punkt3, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { klemme } from '@brauweg/schuhkarton-kern/jagd/arena';

import { kurz, richtungAus, type Kameralage } from './kamera';

export const FLUG = {
  /** Sekunden hin, gezählt ab dem Beginn von `geht`. Danach bleibt bis `weg` genau die Zeit, in der die Karte aufgeht (minispiele.css). */
  hin: 1.05,
  /** Kommt die Meldung spät, etwa weil am Anfang der Runde noch geladen wird, fliegt sie schneller, aber nie schneller als so. */
  eilig: 0.6,
  /** So lange nach dem Beginn von `kommt` ist das Ergebnis gelesen und die Karte wieder zu; dann geht es zurück, und das kürzer. */
  zurueckAb: 1.0,
  zurueck: 0.85,
  /** Wer weniger Bewegung will, sieht statt des Flugs die alte Ansicht in die neue übergehen (Sekunden). */
  blende: 0.3,
} as const;

/** Was am Ende im Bild ist. `gier` und `neigung` wie bei der Kamera, `breit` und `hoch` der Gegenstand mit etwas Luft, `platz`: So weit kann sie davor zurück. `spaet` siehe SPAET. */
interface Blick { ziel: Punkt3; gier: number; neigung: number; breit: number; hoch: number; platz: number; spaet?: number }
const NORD = Math.PI, OST = Math.PI / 2;
/** Die Dinge selbst stehen in modelle/zimmer.ts, riesenmoebel.ts und streichzeug.ts. */
const BLICKE: Readonly<Record<SpielArt, Blick>> = {
  kabel: { ziel: { x: 45.65, y: 2.7, z: 0.3 }, gier: NORD, neigung: 0.12, breit: 3.2, hoch: 4.8, platz: 9 },
  kessel: { ziel: { x: 65.8, y: 6.4, z: 30.6 }, gier: OST, neigung: 0.2, breit: 3.4, hoch: 3, platz: 8 },
  suppe: { ziel: { x: 65.7, y: 6.3, z: 39.4 }, gier: OST, neigung: 0.26, breit: 3.8, hoch: 3, platz: 8 },
  // Der offene Schrank unter der Spüle und oben der Hahn. Gegenüber steht der Esstisch: Weiter weg wäre sie unter der Platte.
  rohr: { ziel: { x: 63.6, y: 3.6, z: 36 }, gier: OST, neigung: 0.29, breit: 3, hoch: 5, platz: 3.4, spaet: 5 },
  // Liegen flach auf dem Teppich.
  socken: { ziel: { x: 16.1, y: 0.1, z: 7.1 }, gier: NORD, neigung: 0.92, breit: 5.6, hoch: 4, platz: 9 },
  // Sie schwirrt um den Schirm der Stehlampe.
  fliege: { ziel: { x: 31, y: 9, z: 26 }, gier: 2.27, neigung: 0.08, breit: 5.4, hoch: 5.8, platz: 9 },
  muell: { ziel: { x: 43.7, y: 1.8, z: 24.2 }, gier: NORD, neigung: 0.16, breit: 4.6, hoch: 4.2, platz: 9, spaet: 2.8 },
  // Sie steht dicht an der Mauer, vor der der Napf liegt; deshalb von schräg vorn.
  katze: { ziel: { x: 32.9, y: 1.7, z: 19.8 }, gier: OST - 0.5, neigung: 0.16, breit: 4.4, hoch: 4, platz: 9, spaet: 3 },
  teller: { ziel: { x: 19.45, y: 5.6, z: 23.8 }, gier: NORD, neigung: 0.06, breit: 4.2, hoch: 4.2, platz: 9 },
  buecher: { ziel: { x: 39.9, y: 9.9, z: 2.2 }, gier: NORD, neigung: 0.1, breit: 4.6, hoch: 3, platz: 10 },
  lampe: { ziel: { x: 66.6, y: 7, z: 9 }, gier: OST, neigung: 0.16, breit: 3.2, hoch: 3.6, platz: 8 },
  schalter: { ziel: { x: 31.3, y: 2, z: 0.6 }, gier: NORD, neigung: 0.2, breit: 2.8, hoch: 3.2, platz: 8 },
};
/** Dorthin schaut sie am Ende, und dort geht die Karte auf. */
export const flugziel = (spiel: SpielArt): Punkt3 => BLICKE[spiel].ziel;

const GRAD = Math.PI / 180;
/** So weit offen ist sie vor dem Gegenstand, wenn der Platz reicht, und wo er hochkant nicht reicht, höchstens. */
const OEFFNUNG = 46, WEIT_OFFEN = 72;
/** Wo die Kamera steht, wenn sie da ist. `seiten` ist Breite durch Höhe des Bildes. */
export function endlage(spiel: SpielArt, seiten: number): Kameralage {
  const { ziel, gier, neigung, breit, hoch, platz } = BLICKE[spiel], halb = Math.max(hoch, breit / seiten) / 2, weit = Math.min(platz, halb / Math.tan((OEFFNUNG / 2) * GRAD)), r = richtungAus(gier, neigung);
  return { ort: { x: ziel.x - r.x * weit, y: ziel.y - r.y * weit, z: ziel.z - r.z * weit }, gier, neigung, oeffnung: Math.min(WEIT_OFFEN, (2 * Math.atan(halb / weit)) / GRAD) };
}

/** Beginnt und endet ohne Ruck: Auch die Beschleunigung ist an beiden Enden null. */
export const weich = (t: number): number => { const u = klemme(t, 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); };
const mische = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Gleich viel näher je Schritt, statt gleich viele Meter: Sonst schösse sie am Ende auf den Gegenstand zu. */
const mischeMal = (a: number, b: number, t: number): number => a * (b / a) ** t;
/**
 * Sie schaut früh hin (HIN), dreht sich und kommt heran (HERAN), solange sie noch hoch über Mauern und Schränken ist, erst noch etwas steiler von oben
 * (BUCKEL, höchstens STEIL), und senkt sich zuletzt (SPAET) im Bogen davor hinunter. Bei 1 ginge alles gleichzeitig, und sie flöge schräg durch die Mauer.
 */
const HIN = 2.4, HERAN = 1.9, SPAET = 2, STEIL = 1.28, BUCKEL = 0.8;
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
  const ende = endlage(spiel, seiten), { ziel, spaet = SPAET } = BLICKE[spiel], s = weich(t), nah = frueh(s, HERAN), a = spielkamera, r = richtungAus(a.gier, a.neigung), weitA = Math.max(1, (a.ort.y - ziel.y) / Math.max(0.2, -r.y)), weitB = Math.hypot(ende.ort.x - ziel.x, ende.ort.y - ziel.y, ende.ort.z - ziel.z);
  const gier = a.gier + kurz(ende.gier - a.gier) * nah, neigung = mische(a.neigung, ende.neigung, s ** spaet) + BUCKEL * Math.max(0, STEIL - a.neigung) * Math.sin(Math.PI * s), weit = mischeMal(weitA, weitB, nah), b = richtungAus(gier, neigung);
  const ort = (k: 'x' | 'y' | 'z'): number => mische(a.ort[k] + r[k] * weitA, ziel[k], frueh(s, HIN)) - b[k] * weit;
  const o = { x: ort('x'), y: ort('y'), z: ort('z') }, enge = Math.tan((a.oeffnung / 2) * GRAD), offen = mischeMal(enge, Math.tan((ende.oeffnung / 2) * GRAD), s), da = imBlick(a, ziel), noch = ((1 - s) ** 2 * offen) / enge;
  return { ort: o, ...blickAuf(o, ziel, da.quer * noch, da.hoch * noch), oeffnung: (2 * Math.atan(offen)) / GRAD };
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
  /** Angekommen: Jetzt darf die Karte aufgehen. */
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
  licht(spiel: Lichtkreis): Lichtkreis {
    const { vor } = this, von = this.lichtVon ?? spiel, s = this.ruhig ? Number(this.hin) : weich(this.t);
    if (vor === null) return (this.lichtZuletzt = spiel);
    const ziel = BLICKE[vor].ziel;
    return (this.lichtZuletzt = { x: mische(von.x, ziel.x, s), z: mische(von.z, ziel.z, s), weit: mische(von.weit, HELL, s) });
  }
}
