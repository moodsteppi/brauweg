/**
 * Was die dreizehn Waffen im Werkfeld gemeinsam haben: das Fenster, auf das gezielt wird, die Waffe selbst unten rechts in der Hand des Alien, das Fadenkreuz und der Strahl.
 * Gezielt wird auf 0 bis 1 wie in den Regeln (spiele/waffen/); erst hier wird daraus eine Stelle auf dem Feld.
 *
 * Was am Ausgang steht und was dabei geschieht, baut und bewegt jede in einer eigenen Datei als `Waffenbau`. Die Bedienung ist für alle dieselbe (minispiele/Waffe.tsx).
 */
import type { Feldort } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/gemeinsam';
import type { WaffenArt, Waffenaufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../../farben';
import { GLUTORT, MUENDUNG, STRAHLFARBE, waffenform } from '../../modelle/waffenform';
import { baueHand } from '../hand';
import type { Feld, Ort } from '../lage';
import type { Modell, Teil } from '../modell';
import { oval } from '../pfad';

export type { Feldort };
export interface Raumort extends Ort { z: number }
export const aufFeld = (f: Feld, { x, y }: Feldort): Ort => ({ x: f.x + x * f.b, y: f.y + y * f.h });
export const ausFeld = (f: Feld, { x, y }: Ort): Feldort => ({ x: (x - f.x) / f.b, y: (y - f.y) / f.h });

/** Ein abgegebener Schuss. `k`: Anteil seines Flugs, über 1 ist er angekommen. `nr`: so viele saßen vorher schon. */
export interface Schussbild { ziel: Feldort; trifft: boolean; k: number; seit: number; um: number; nr: number }
/** Was ein `Waffenbau` in jedem Bild erfährt. */
export interface Waffenbild<A extends Waffenaufgabe> {
  /** null, solange die Aufgabe nicht gestellt ist. */
  a: A | null;
  /** Serverzeit und Uhr des Bilds. */
  zeit: number;
  t: number;
  /** Dorthin wird gezielt, und so sitzt das Fadenkreuz. */
  ziel: Feldort;
  /** Der Finger liegt auf oder die Taste ist unten: Ein Strahl brennt dann. */
  haelt: boolean;
  /** Ein Schuss jetzt träfe. */
  passt: boolean;
  /** Der letzte Schuss, bis er vergessen ist. */
  schuss: Schussbild | null;
  /** Hier kommt es heraus. */
  muendung: Raumort;
  fertig: boolean;
  gesperrt: boolean;
  sanft: boolean;
}
export interface Waffenbau<A extends Waffenaufgabe, T> {
  /** `schuss`: loslassen schießt. `strahl`: brennt, solange man hält. `griff`: drücken fängt oder bläst auf, loslassen lässt los. */
  weise: 'schuss' | 'strahl' | 'griff';
  /** Sekunden, bis ein Schuss da ist. */
  flug: number;
  fenster: { quer: Feld; hoch: Feld };
  baue(m: Modell, f: Feld, hoch: boolean): T;
  male(teile: T, b: Waffenbild<A>, f: Feld): void;
  /** Hierhin müsste man jetzt zielen. So macht es die Hand vor. */
  richtig(a: A, zeit: number): Feldort | null;
  /** Wo das Fadenkreuz wirklich sitzt, wenn die Waffe eine Richtung nicht kennt. */
  kreuz?(a: A, ziel: Feldort): Feldort;
}
/** Quadratisch: Was in den Regeln rund ist, soll hier rund sein. Oben ist Platz für die Leiste, unten für die Waffe. */
export const QUADRAT: Waffenbau<Waffenaufgabe, unknown>['fenster'] = { quer: { x: 225, y: 44, b: 262, h: 262 }, hoch: { x: 174, y: -92, b: 372, h: 372 } };

// ---------------------------------------------------------------- Die Waffe in der Hand

const GRAD = 180 / Math.PI;
/** Der Griff, davor dem Betrachter nah: so sieht man über die Waffe hinweg auf den Ausgang. */
const HAELT = { quer: { x: 440, y: 322, z: 170, s: 0.86 }, hoch: { x: 440, y: 392, z: 230, s: 1.12 } } as const;
/** Drehung und Neigung eines Teils, das nach oben gebaut ist und dorthin zeigen soll. */
export function zeige(von: Raumort, auf: Raumort): { dreh: number; kipp: number; weit: number } {
  const dx = auf.x - von.x, dy = von.y - auf.y, dz = auf.z - von.z, weit = Math.hypot(dx, dy, dz) || 1;
  return { dreh: Math.atan2(dx, dy) * GRAD, kipp: Math.asin(dz / weit) * GRAD, weit };
}
export interface Waffenteile { waffe: Teil; glut: Teil; hand: Teil; strahl: Teil; auftreffen: Teil; blitz: Teil; kreuz: Teil; passt: Teil }
/** Der Strahl ist zehn Einheiten lang gebaut und wird gestreckt. */
const STRAHL = 10;
export function baueWaffe(m: Modell, art: WaffenArt, alien: number): Waffenteile {
  const farbe = STRAHLFARBE[art], hell = { farbe, licht: [0.9, 1] as const, linie: 0 }, kreuz = `${oval(0, 0, 33)}M0 -47V-24M0 47V24M-47 0H-24M47 0H24`;
  return {
    // Der Lauf nach oben, der Rücken zum Betrachter.
    waffe: m.teil('waffe', () => m.fremd({ kipp: 90, wende: 90 }, (k) => waffenform(k, art))),
    glut: m.teil('glut', () => m.kugel(0, 0, 0, GLUTORT.r * 100, { ...hell, linie: 1.4 })),
    // Sie kommt von unten und schließt sich um den Griff; der liegt unter der Waffe, also sieht man vor allem den Ärmel.
    hand: baueHand(m, 'greift', 0, 1.15, alien),
    strahl: m.teil('strahl', () => { m.schlauch(`M0 0V${-STRAHL}`, 6, hell, { ecken: 8 }); m.schlauch(`M0 0V${-STRAHL}`, 3, { farbe: '#ffffff', licht: [1, 1], linie: 0 }, { ecken: 6 }); }),
    auftreffen: m.teil('auftreffen', () => { m.schein(0, 0, 4, 64, 64, farbe, 0.8); m.schein(0, 0, 6, 30, 30, '#ffffff', 0.7); }),
    blitz: m.teil('blitz', () => { m.schein(0, 0, 0, 50, 50, farbe, 0.9); m.blatt('M0 -30L7 -9L28 -12L11 2L18 24L0 10L-18 24L-11 2L-28 -12L-7 -9Z', { farbe: '#ffffff', licht: [0.9, 0.9] }, 2); }),
    kreuz: m.teil('kreuz', () => { m.strich(kreuz, FARBE.tinte, 11, 0); m.strich(kreuz, { farbe: '#fff6cf', licht: [0.4, 0.4] }, 5.5, 1); m.blatt(oval(0, 0, 5), { farbe: '#fff6cf', licht: [0.4, 0.4] }, 1); }),
    passt: m.teil('passt', () => { m.strich(kreuz, FARBE.tinte, 14, 0); m.strich(kreuz, { farbe: '#8fe05f', licht: [0.5, 0.5] }, 8, 1); m.blatt(oval(0, 0, 7), { farbe: '#8fe05f', licht: [0.5, 0.5] }, 1); }),
  };
}
export interface Haltung { muendung: Raumort; /** Muss in jedem Bild gerufen werden. */ setze(teile: Waffenteile, rueckstoss: number): void }
/** Wie sie steht, wenn sie dorthin zielt. */
export function haltung(hoch: boolean, auf: Raumort): Haltung {
  const g = HAELT[hoch ? 'hoch' : 'quer'], { dreh, kipp } = zeige(g, auf), d = dreh / GRAD, n = kipp / GRAD, vor = (weit: number): Raumort => ({ x: g.x + Math.sin(d) * Math.cos(n) * weit, y: g.y - Math.cos(d) * Math.cos(n) * weit, z: g.z + Math.sin(n) * weit });
  return {
    muendung: vor(MUENDUNG * 100 * g.s),
    setze(t, rueckstoss) {
      const p = vor(-rueckstoss * 26);
      t.waffe.setze(p.x, p.y, { z: p.z, dreh, kipp, s: g.s });
      // Der Rücken zeigt bei dieser Neigung nach oben und zum Betrachter.
      const r = GLUTORT.y * 100 * g.s, v = vor(GLUTORT.x * 100 * g.s - rueckstoss * 26);
      t.glut.setze(v.x + Math.sin(d) * -Math.sin(n) * r, v.y + Math.cos(d) * Math.sin(n) * r, { z: v.z + Math.cos(n) * r, s: g.s });
      t.hand.setze(p.x + 8, p.y + 30, { z: p.z - 46, dreh: dreh * 0.35, s: g.s });
    },
  };
}
/** Der Strahl von der Mündung bis dort; `dick` 1 ist normal. */
export function strahle(teil: Teil, von: Raumort, auf: Raumort, dick = 1): void {
  const { dreh, kipp, weit } = zeige(von, auf);
  teil.setze(von.x, von.y, { z: von.z, dreh, kipp, sy: weit / STRAHL, sx: dick, sz: dick });
}
/** Auf dem Weg von der Mündung zum Ziel. */
export const unterwegs = (von: Raumort, auf: Raumort, k: number): Raumort => ({ x: von.x + (auf.x - von.x) * k, y: von.y + (auf.y - von.y) * k, z: von.z + (auf.z - von.z) * k });
/** Was danebengeht, prallt ab und fällt hinunter. `seit`: Sekunden seit dem Aufprall; nach `FAELLT` ist es weg. */
export const FAELLT = 0.55;
export function prallt(teil: Teil, ort: Ort, seit: number, sanft: boolean, z = 20): void {
  if (seit < 0 || seit > FAELLT) { teil.weg(); return; }
  teil.setze(ort.x + 46 * seit, ort.y - 60 * seit + 560 * seit * seit, { z: z + 40 * seit, dreh: sanft ? 0 : 520 * seit, s: 1 - 0.5 * (seit / FAELLT) });
}
