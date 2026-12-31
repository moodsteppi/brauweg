/**
 * Das Aufkurbeln am Damm wird in der Welt gespielt, nicht auf der Karte: Die Kamera tritt schräg hinter den, der kurbelt, sodass Welle, Manometer und Schieber groß im Bild stehen.
 * Und hier steht, was der Damm dabei zeigt: Wer selbst kurbelt, sieht den Druck aus seiner Aufgabe, alle anderen nur den Schieber. Nur Rechnen.
 */
import { gibtNach, wasserdruck } from '@brauweg/schuhkarton-kern/jagd/knack/kurbeln';
import type { KurbelAufgabe, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';
import { DAMM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import type { Kameralage } from '../../kamera';
import { zwischen } from '../../sabotagefilm';
import type { Dammbild } from './fluchtorte';

export const kurbelaufgabe = (s: Sicht): KurbelAufgabe | null => (s.ich.knack?.aufgabe.art === 'kurbeln' ? s.ich.knack.aufgabe : null);
/** Einen Takt zurück wie die Karte (Knackspiel.tsx): Der Zeiger steht dort, wo der Server ihn wertet. */
export function dammbild(s: Sicht, zeit: number): Dammbild {
  const a = kurbelaufgabe(s), um = zeit - DT;
  return { weit: s.damm.weit, druck: a ? wasserdruck(a, um) : s.damm.lage === 'kurbelt' ? 0.55 + 0.4 * Math.sin(zeit * 4.6) : 0.4 + 0.1 * Math.sin(zeit * 0.8), gruen: { von: 0, bis: KNACK.kurbeln.leicht }, leicht: a !== null && gibtNach(a, um) };
}

/** Sekunden hin und zurück. */
const DAUER = { hin: 0.5, zurueck: 0.35 } as const;
/** Quer liegt die Karte rechts, hochkant unten: Danach richtet sich, wohin sie schaut. */
const BLICK = {
  hoch: { von: { x: DAMM.kurbel.x + 1.5, y: 2.35, z: DAMM.kurbel.z - 3.7 }, auf: { x: DAMM.kurbel.x - 0.75, y: 0.55, z: DAMM.kurbel.z }, oeffnung: 52 },
  quer: { von: { x: DAMM.kurbel.x + 0.9, y: 2.2, z: DAMM.kurbel.z - 3.2 }, auf: { x: DAMM.kurbel.x - 1.7, y: 1.15, z: DAMM.kurbel.z }, oeffnung: 46 },
} as const;
export function kurbellage(seiten: number): Kameralage {
  const { von, auf, oeffnung } = BLICK[seiten <= 1 ? 'hoch' : 'quer'], x = auf.x - von.x, y = auf.y - von.y, z = auf.z - von.z;
  return { ort: { ...von }, gier: Math.atan2(x, z), neigung: -Math.atan2(y, Math.hypot(x, z)), oeffnung };
}
const weich = (t: number): number => t * t * (3 - 2 * t);
/** Merkt sich, wie weit die Kamera schon dort ist. Einmal je Bild gefragt; `null`: Die Spielkamera ist dran. */
export class Kurbelblick {
  private t = 0;
  constructor(/** Weniger Bewegung eingestellt: Sie steht sofort dort. */ private readonly ruhig = false) {}
  bild(dt: number, an: boolean, spielkamera: Kameralage, seiten: number): Kameralage | null {
    this.t = this.ruhig ? Number(an) : an ? Math.min(1, this.t + dt / DAUER.hin) : Math.max(0, this.t - dt / DAUER.zurueck);
    return this.t === 0 ? null : zwischen(spielkamera, kurbellage(seiten), weich(this.t));
  }
}
