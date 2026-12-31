/**
 * Wo im Bild jede Waffe des Alien gerade ist: am Boden, in seiner Hand oder, während es einen Ausgang zumacht, vor seiner Brust. Reine Rechnung; gezeichnet wird in
 * modelle/waffen.ts, und die Szene fragt nur einmal je Bild.
 */
import { ausgangOrt, STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { LOCH } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import type { AlienSicht, DurchgangSicht, MenschSicht, Punkt3, WaffeStand } from '@brauweg/schuhkarton-kern/jagd/typen';

import { insBild } from './ebene';
import { ANSCHLAG, HAENGT, type Waffenlage } from './modelle/waffen';

/** Wie ein Körper dasteht (`Alien.ort`): `winkel` dreht ihn, 0 schaut nach Süden. */
export interface Stand { x: number; z: number; boden: number; winkel: number }
export interface Waffenblick {
  waffen: readonly WaffeStand[];
  durchgaenge: readonly Pick<DurchgangSicht, 'nr' | 'farbe'>[];
  aliens: readonly Pick<AlienSicht, 'nr' | 'waffe' | 'pflicht'>[];
  zeit: number;
  /** Was unter der Hand dieses Alien ist, wie man sie gerade sieht; `null`, solange sie fort ist. */
  hand(nr: number): Punkt3 | null;
  koerper(nr: number): Stand;
}
/** So hoch über der Schwelle sitzt der Ausgang, auf den es zielt: Oberlicht, Fenster und das Loch im Rolltor liegen höher. */
const MITTE: Partial<Record<WaffeStand['art'], number>> = { netz: 5.4, frost: 0.9, nagler: 0, schwerkraft: 0, harpune: 1, kaugummi: LOCH.y };
/** Erst wenn es vor dem Ausgang steht, schießt es; unterwegs trägt es sie noch vor sich her. */
const DA = 1.6;
/** So viel weiter vorn als die Handmitte hält es sie. Von oben verdeckte die Hand sie sonst fast ganz, und niemand sähe, welche es ist. */
const VORAUS = 1.1;
/** Von der Hand aus ein Stück zum Ausgang, dicht davor entsprechend weniger. */
function vorDerHand(h: Punkt3, ziel: Punkt3): Punkt3 {
  const dx = ziel.x - h.x, dz = ziel.z - h.z, weit = Math.hypot(dx, dz), f = weit > 0 ? Math.min(VORAUS, weit * 0.3) / weit : 0;
  return { x: h.x + dx * f, y: h.y + HAENGT, z: h.z + dz * f };
}

export const zielOrt = ({ art, durchgang }: Pick<WaffeStand, 'art' | 'durchgang'>): Punkt3 => { const p = insBild(ausgangOrt(durchgang)); return { ...p, y: p.y + (MITTE[art] ?? 0.55) }; };
/** Ein Punkt im Raum des Körpers (Blick nach −z), im Haus. */
export function amKoerper({ x, z, boden, winkel }: Stand, p: Punkt3): Punkt3 {
  const vorn = { x: Math.sin(winkel), z: Math.cos(winkel) };
  return { x: x - vorn.z * p.x - vorn.x * p.z, y: boden + p.y, z: z + vorn.x * p.x - vorn.z * p.z };
}

/** Wer noch darin steckt, während es ihn zumacht, kommt durch: So lange bleibt er auch im Bild offen. */
export function nochOffen({ durchgaenge, menschen }: { durchgaenge: readonly DurchgangSicht[]; menschen: readonly Pick<MenschSicht, 'gang'>[] }): readonly DurchgangSicht[] {
  const steckt = (d: DurchgangSicht): boolean => d.zustand === 'verriegelt' && menschen.some((m) => m.gang === d.nr);
  return durchgaenge.some(steckt) ? durchgaenge.map((d) => (steckt(d) ? { ...d, zustand: 'offen' } : d)) : durchgaenge;
}

export function waffenlagen({ waffen, durchgaenge, aliens, zeit, hand, koerper }: Waffenblick): Waffenlage[] {
  return waffen.flatMap((w): Waffenlage[] => {
    const grund = { art: w.art, farbe: durchgaenge.find((d) => d.nr === w.durchgang)?.farbe ?? 3, seit: Math.max(0, zeit - w.seit) };
    if (w.lage === 'liegt') return [{ ...grund, ort: insBild({ x: w.x, y: 0, z: w.z }), ziel: null, schiesst: false, von: null }];
    const a = aliens.find((e) => e.waffe?.art === w.art);
    if (!a) return [];
    const ziel = zielOrt(w);
    if (a.pflicht) {
      // Während der Kopf schon wieder herumfährt, ist sie entweder verbraucht oder noch in der Hand.
      const k = koerper(a.nr), s = STATIONEN[a.pflicht.spiel];
      return [{ ...grund, ort: amKoerper(k, ANSCHLAG), ziel, schiesst: a.pflicht.stufe === 'weg' && Math.hypot(k.x - s.x, k.z - s.z) < DA, von: null }];
    }
    const h = hand(a.nr);
    return h ? [{ ...grund, ort: vorDerHand(h, ziel), ziel, schiesst: false, von: insBild({ x: w.x, y: 0, z: w.z }) }] : [];
  });
}
