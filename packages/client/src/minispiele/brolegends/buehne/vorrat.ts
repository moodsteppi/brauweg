/**
 * BroLegends, Bühne: der Vorrat an Teilchen, Bodenzeichen und Blitzen.
 *
 * Wer etwas zeigen will (buehne/Zauber.tsx), ruft `teilchen`, `zeichen` oder `blitzschlag`; gezeichnet wird in
 * buehne/Funken.tsx. Der Vorrat liegt im Modul: Es läuft immer nur ein Spiel, und so muss ihn niemand
 * durchreichen. `leereFunken` räumt beim Start einer Bühne auf.
 *
 * Kein React, kein three — nur Zahlen.
 */

import type { Zauberbild } from './zauberbilder';

/** Die Teilchenarten: je Art ein Bild und ein Zeichendurchgang. */
export const TEILCHENARTEN = ['weich', 'flocke', 'stern', 'rauch', 'flamme', 'splitter', 'tropfen', 'note', 'gemalt'] as const satisfies readonly Zauberbild[];
export type Teilchenart = (typeof TEILCHENARTEN)[number];
export const TEILCHEN_MAX: Record<Teilchenart, number> = { weich: 420, flocke: 260, stern: 160, rauch: 200, flamme: 160, splitter: 160, tropfen: 120, note: 40, gemalt: 160 };

export interface Teilchen {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Fallbeschleunigung nach unten (m/s²); negativ steigt es. */
  fall: number;
  /** Bremse: Anteil der Geschwindigkeit, der je Sekunde verloren geht. */
  bremse: number;
  alter: number;
  leben: number;
  /** Größe am Anfang und am Ende (Meter). */
  g0: number;
  g1: number;
  dreh: number;
  drehV: number;
  /** Farbe am Anfang und am Ende, als Zahl 0xRRGGBB. */
  f0: number;
  f1: number;
  /** Deckkraft in der Mitte des Lebens (blendet kurz ein und lange aus). */
  deck: number;
  /** Kreist um diese Achse (Wirbel); `kreis` in rad/s, 0 = nicht. */
  cx: number;
  cz: number;
  kreis: number;
  /** Bleibt am Boden liegen, statt hindurchzufallen. */
  boden: boolean;
  /**
   * Nur für die Art `gemalt`: welches Feld des Bogens `funken` das Teilchen zeigt (`funke('flamme')` in
   * buehne/effektbilder.ts). Diese Teilchen leuchten (additiv gemischt) und bringen ihre Farbe mit — `f0` weiß
   * lassen oder nur leicht tönen.
   */
  feld: number;
}

const STANDARD: Teilchen = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, fall: 0, bremse: 0, alter: 0, leben: 0.6, g0: 0.4, g1: 0.1, dreh: 0, drehV: 0, f0: 0xffffff, f1: -1, deck: 1, cx: 0, cz: 0, kreis: 0, feld: 0, boden: false };

export const vorrat: Record<Teilchenart, Teilchen[]> = { weich: [], flocke: [], stern: [], rauch: [], flamme: [], splitter: [], tropfen: [], note: [], gemalt: [] };

/** Ein Teilchen in die Welt setzen. Ist der Vorrat voll, fällt das älteste weg. */
export function teilchen(art: Teilchenart, t: Partial<Teilchen>): void {
  const liste = vorrat[art];
  if (liste.length >= TEILCHEN_MAX[art]) liste.shift();
  const neu = { ...STANDARD, ...t };
  if (neu.f1 < 0) neu.f1 = neu.f0;
  liste.push(neu);
}

// ---------------------------------------------------------------------------
// Bodenzeichen
// ---------------------------------------------------------------------------

export interface Bodenzeichen {
  bild: Zauberbild;
  x: number;
  z: number;
  /** Höhe über dem Boden; meist flach am Boden. */
  y: number;
  /** Radius am Anfang und am Ende. */
  r0: number;
  r1: number;
  alter: number;
  dauer: number;
  farbe: number;
  deck: number;
  dreh: number;
  drehV: number;
  /** Anteil der Dauer, in dem das Zeichen einblendet. */
  ein: number;
  /** Wächst schnell und bremst dann (Stoßwelle), statt gleichmäßig. */
  stoss: boolean;
  /** Folgt dieser Einheit (Kennung), solange sie lebt; −1 = steht. */
  folgt: number;
}

export const ZEICHEN_MAX = 36;
export const bodenzeichen: Bodenzeichen[] = [];

export function zeichen(bild: Zauberbild, z: Partial<Bodenzeichen> & { x: number; z: number }): void {
  if (bodenzeichen.length >= ZEICHEN_MAX) bodenzeichen.shift();
  bodenzeichen.push({ bild, y: 0.1, r0: 1, r1: 1, alter: 0, dauer: 0.5, farbe: 0xffffff, deck: 1, dreh: Math.random() * 6.28, drehV: 0, ein: 0.1, stoss: false, folgt: -1, ...z });
}

// ---------------------------------------------------------------------------
// Blitze
// ---------------------------------------------------------------------------

export interface Blitzschlag {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  alter: number;
  dauer: number;
  /** Farbe des Scheins um den weißen Kern. */
  farbe: number;
  dick: number;
  /** Wie weit die Zacken ausschlagen (Meter). */
  zittern: number;
  glieder: number;
}

export const BLITZE_MAX = 28;
export const blitze: Blitzschlag[] = [];

export function blitzschlag(b: Partial<Blitzschlag> & { x0: number; z0: number; x1: number; z1: number }): void {
  if (blitze.length >= BLITZE_MAX) blitze.shift();
  blitze.push({ y0: 1.2, y1: 1.2, alter: 0, dauer: 0.25, farbe: 0xffd21f, dick: 0.14, zittern: 0.5, glieder: 6, ...b });
}

// ---------------------------------------------------------------------------
// Beben
// ---------------------------------------------------------------------------

let beben = 0;

/** Die Kamera wackeln lassen (Riesenbrocken, Lawine). `stark` in Metern Ausschlag. */
export function erschuettere(stark: number): void {
  beben = Math.max(beben, stark);
}

/** Der Ausschlag dieses Bilds; klingt von selbst ab. */
export function bebenJetzt(dt: number): number {
  const b = beben;
  beben = Math.max(0, beben - dt * Math.max(1.2, beben * 5));
  return b;
}

export function leereFunken(): void {
  for (const art of TEILCHENARTEN) vorrat[art].length = 0;
  bodenzeichen.length = 0;
  blitze.length = 0;
  beben = 0;
}

/** Wie viele Teilchen in diesem Bild bei `jeSekunde` fällig sind — der Rest wird ausgewürfelt. */
export function faellig(jeSekunde: number, dt: number): number {
  const n = jeSekunde * dt;
  const ganz = Math.floor(n);
  return ganz + (Math.random() < n - ganz ? 1 : 0);
}

/** Zufall zwischen a und b. */
export const zw = (a: number, b: number): number => a + Math.random() * (b - a);

/** Die Teilchen einen Schritt weiterrechnen. */
export function funkenSchritt(dt: number): void {
  for (const art of TEILCHENARTEN) {
    const liste = vorrat[art];
    let n = 0;
    for (let i = 0; i < liste.length; i += 1) {
      const t = liste[i]!;
      t.alter += dt;
      if (t.alter >= t.leben) continue;
      if (t.kreis !== 0) {
        const c = Math.cos(t.kreis * dt);
        const s = Math.sin(t.kreis * dt);
        const dx = t.x - t.cx;
        const dz = t.z - t.cz;
        t.x = t.cx + dx * c - dz * s;
        t.z = t.cz + dx * s + dz * c;
      }
      t.vy -= t.fall * dt;
      if (t.bremse > 0) {
        const b = Math.max(0, 1 - t.bremse * dt);
        t.vx *= b;
        t.vy *= b;
        t.vz *= b;
      }
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.z += t.vz * dt;
      if (t.boden && t.y < 0.12) {
        t.y = 0.12;
        t.vy = 0;
        t.vx *= 0.6;
        t.vz *= 0.6;
        t.drehV = 0;
      }
      t.dreh += t.drehV * dt;
      liste[n] = t;
      n += 1;
    }
    liste.length = n;
  }
  let n = 0;
  for (let i = 0; i < bodenzeichen.length; i += 1) {
    const z = bodenzeichen[i]!;
    z.alter += dt;
    if (z.alter >= z.dauer) continue;
    z.dreh += z.drehV * dt;
    bodenzeichen[n] = z;
    n += 1;
  }
  bodenzeichen.length = n;
  n = 0;
  for (let i = 0; i < blitze.length; i += 1) {
    const b = blitze[i]!;
    b.alter += dt;
    if (b.alter >= b.dauer) continue;
    blitze[n] = b;
    n += 1;
  }
  blitze.length = n;
}
