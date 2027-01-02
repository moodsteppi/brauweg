/**
 * Der Zeitring um die beiden Erden: eine große Uhr ohne Zifferblatt, durch die man auf den Glaskasten sieht. Gezogen wird am Knauf, gegen den Uhrzeigersinn; die beiden Zeiger laufen
 * mit zurück. Außen füllt sich ein Kranz aus Lichtern, darunter je Umdrehung ein Punkt. Die Erden selbst zeichnet das Haus (modelle/planet/), hier liegt nur, was man anfasst.
 */
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import type { Ort } from './lage';
import type { Modell, Teil } from './modell';
import { oval } from './pfad';

const { umdrehungen: RUNDEN } = SPIEL.planet;
/** Mitte und Halbmesser des Rings, quer und hochkant. */
export interface Zeitring { mitte: Ort; r: number }
export const QUER: Zeitring = { mitte: { x: 360, y: 180 }, r: 146 };
export const HOCH: Zeitring = { mitte: { x: 360, y: 160 }, r: 164 };
export const LICHTER = 36;

const HELL = '#ffe9ad', BLAU = '#8fe3ff', MESSING = '#d9a441', DUNKEL = '#a8742a';
const glueht = (farbe: string): { farbe: string; licht: readonly [number, number]; linie: number } => ({ farbe, licht: [0.4, 0.4], linie: 0 });

export interface Zeitteile { knauf: Teil; pfeil: Teil; gross: Teil; klein: Teil; lichter: Teil[]; punkte: Teil[]; schimmer: Teil; blitz: Teil }
/** Der Ort am Ring bei diesem Winkel in Grad, 0 oben, im Uhrzeigersinn. */
export const amRing = ({ mitte, r }: Zeitring, grad: number): Ort => ({ x: mitte.x + Math.sin((grad * Math.PI) / 180) * r, y: mitte.y - Math.cos((grad * Math.PI) / 180) * r });

export function baueZeitring(m: Modell, hoch: boolean): Zeitteile {
  const l = hoch ? HOCH : QUER, { mitte: { x, y }, r } = l;
  m.stueck(() => {
    // Nur ein Reif: In der Mitte sieht man die beiden Erden.
    m.pappe(`${oval(x, y, r + 11)}${oval(x, y, r - 11)}`, { farbe: MESSING, muster: 'stift' }, { z: 0, dick: 8, rand: DUNKEL });
    for (let i = 0; i < 12; i++) {
      const w = (i * Math.PI) / 6, s = i % 3 === 0 ? 15 : 8;
      m.strich(`M${x + Math.sin(w) * (r - 13)} ${y - Math.cos(w) * (r - 13)}L${x + Math.sin(w) * (r - 13 - s)} ${y - Math.cos(w) * (r - 13 - s)}`, glueht(HELL), i % 3 === 0 ? 5 : 3, 6);
    }
  });
  const schimmer = m.teil('schimmer', () => m.schein(0, 0, -4, 2 * r + 90, 2 * r + 90, BLAU, 0.28));
  const gross = m.teil('zeigergross', () => m.pappe(`M-4 10L0 ${-r + 20}L4 10Z`, glueht(BLAU), { z: 12, dick: 3 }));
  const klein = m.teil('zeigerklein', () => m.pappe(`M-6 8L0 ${-r * 0.55}L6 8Z`, glueht(HELL), { z: 14, dick: 3 }));
  const lichter = m.teile('licht', Array.from({ length: LICHTER }), () => m.kugel(0, 0, 0, 5, glueht(BLAU), { ecken: 8 }));
  const punkte = m.teile('punkt', Array.from({ length: RUNDEN }), () => { m.schein(0, 0, 1, 40, 40, HELL, 0.5); m.kugel(0, 0, 0, 8, glueht(HELL), { ecken: 10 }); });
  const knauf = m.teil('knauf', () => {
    m.schein(0, 0, 20, 78, 78, HELL, 0.45);
    m.kugel(0, 0, 16, 18, { farbe: FARBE.terrakotta, licht: [0.4, 0.4] }, { ecken: 16 });
    m.kugel(0, 0, 32, 7, FARBE.creme, { ecken: 10 });
  });
  // Ein gebogener Pfeil gegen den Uhrzeigersinn, knapp außerhalb vom Reif.
  const pfeil = m.teil('pfeil', () => {
    const a = (grad: number, d: number): string => { const o = amRing({ mitte: { x: 0, y: 0 }, r: d }, grad); return `${o.x.toFixed(1)} ${o.y.toFixed(1)}`; };
    m.strich(`M${a(25, r + 30)}A${r + 30} ${r + 30} 0 0 0 ${a(-25, r + 30)}`, FARBE.creme, 9, 10);
    m.pappe(`M${a(-40, r + 30)}L${a(-24, r + 47)}L${a(-24, r + 13)}Z`, FARBE.creme, { z: 10, dick: 4 });
  });
  const blitz = m.teil('blitz', () => m.pappe(`${oval(0, 0, r)}${oval(0, 0, r - 9)}`, glueht('#ffffff'), { z: 30, dick: 2 }));
  return { knauf, pfeil, gross, klein, lichter, punkte, schimmer, blitz };
}
