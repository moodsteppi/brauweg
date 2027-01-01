/**
 * Der Algenwerfer am Filter im Aquarium: Unter den drei Schlitzen steigen Blasen auf, eine Säule je Schlitz. An den Schlitz selbst kommt keine Spore heran, der bläst sie weg. Trifft sie aber eine Blase, fährt
 * sie darin mit hinauf und wächst oben fest, und aus diesem Schlitz kommt nichts mehr. Unterwegs schiebt die Strömung jede Spore zur Seite, einmal nach links, dann nach rechts: Man zielt dagegen.
 */
import type { AlgenAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { entfernt, kreislauf, zwischen, type Feldort, type Schuss } from './gemeinsam.js';

const { algen: Z } = SPIEL, EPS = 1e-6;

/** Wie weit die Blase dieser Säule schon oben ist, 0 bis 1. Oben angekommen, fängt unten die nächste an. */
export function blasenhoehe({ ab, saeulen }: Pick<AlgenAufgabe, 'ab' | 'saeulen'>, nr: number, zeit: number): number {
  const s = saeulen[nr]!, p = s.start + (zeit - ab) / s.takt;
  return p - Math.floor(p);
}
/** Dort ist eine Blase, die so weit oben ist; sie eiert. */
export const blasenweg = (nr: number, p: number): Feldort => ({ x: Z.schlitze[nr]! + Z.eiert * Math.sin(p * 7 + nr * 2.1), y: Z.unten + (Z.oben - Z.unten) * p });
export const blasenort = (a: Pick<AlgenAufgabe, 'ab' | 'saeulen'>, nr: number, zeit: number): Feldort => blasenweg(nr, blasenhoehe(a, nr, zeit));
/** So weit treibt es eine Spore zur Seite, die um diese Zeit ankommt. */
export const drift = ({ ab, strom }: Pick<AlgenAufgabe, 'ab' | 'strom'>, zeit: number): number => Z.drift * Math.sin(kreislauf({ ab, start: strom }, Z.stromtakt, zeit));
/** Hier kommt an, was jetzt dorthin geschossen wird. */
export const sporenort = (a: Pick<AlgenAufgabe, 'ab' | 'strom'>, ziel: Feldort, zeit: number): Feldort => ({ x: ziel.x + drift(a, zeit + Z.flug), y: ziel.y });
/** Die Säule, deren Blase sie träfe; ganz unten und dicht am Schlitz zählt es nicht, sonst wäre sie nicht zu sehen. */
export function getroffen(a: AlgenAufgabe, ziel: Feldort, zeit: number): number | null {
  const ort = sporenort(a, ziel, zeit), da = zeit + Z.flug;
  let beste: number | null = null, nah = Z.trifft as number;
  a.saeulen.forEach((_, nr) => {
    const p = blasenhoehe(a, nr, da), weit = entfernt(ort, blasenweg(nr, p));
    if (!a.zu[nr] && p >= Z.gilt.von && p <= Z.gilt.bis && weit <= nah) { beste = nr; nah = weit; }
  });
  return beste;
}
/** Hierhin muss, wer jetzt trifft: zur Blase, die am längsten noch zu haben ist, und gegen die Strömung. `null`: Gerade ist keine weit genug oben. */
export function sporenziel(a: AlgenAufgabe, zeit: number): Feldort | null {
  const da = zeit + Z.flug, hoehen = a.saeulen.map((_, nr) => ({ nr, p: blasenhoehe(a, nr, da) })).filter(({ nr, p }) => !a.zu[nr] && p > Z.gilt.von + 0.04 && p < Z.gilt.bis - 0.04), frueh = hoehen.sort((x, y) => x.p - y.p)[0];
  if (!frueh) return null;
  const { x, y } = blasenweg(frueh.nr, frueh.p);
  return { x: x - drift(a, da), y };
}

export const algen: Spiel<AlgenAufgabe, Schuss<'algen'>> = {
  neu: (zufall, zeit) => ({ art: 'algen', ab: zeit, saeulen: Z.schlitze.map(() => ({ takt: zwischen(zufall, Z.takt), start: zufall() })), strom: zufall(), zu: Z.schlitze.map(() => false), landet: null }),
  zug(a, schuss, zeit) {
    if (a.zu.every(Boolean)) return 'nichts';
    const nr = getroffen(a, schuss, zeit);
    if (nr === null) return 'falsch';
    a.zu[nr] = true;
    a.landet = zeit + Z.flug + Z.steigt;
    return 'gut';
  },
  // Zu ist er erst, wenn auch die letzte Spore oben ist.
  schritt(a, zeit) { if (a.landet !== null && zeit >= a.landet - EPS) a.landet = null; return 'nichts'; },
  fertig: (a) => a.zu.every(Boolean) && a.landet === null,
};
