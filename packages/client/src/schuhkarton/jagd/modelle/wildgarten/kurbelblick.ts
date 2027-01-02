/**
 * Das Aufkurbeln am Damm wird in der Welt gespielt: Die Kamera tritt halb neben, halb hinter den, der kurbelt. So stehen seine Hände am Griff groß im Bild und dahinter der Schieber, der mit hochgeht.
 * Hier steht, wohin sie schaut, wo auf dem Bildschirm die Kurbel dann ist (dort dreht der Finger) und was der Damm zeigt. Nur Rechnen.
 */
import type { KurbelAufgabe, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';
import { DAMM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import type { Kameralage } from '../../kamera';
import { zwischen } from '../../sabotagefilm';
import type { Dammbild } from './fluchtorte';
import { BOCK, KURBELKREIS } from './kurbelmass';

export const kurbelaufgabe = (s: Sicht): KurbelAufgabe | null => (s.ich.knack?.aufgabe.art === 'kurbeln' ? s.ich.knack.aufgabe : null);
/**
 * Was die eigene Hand gerade tut; die Karte (knackspiel/Kurbeln.tsx) schreibt es hinein, das Bild liest es. Nur so folgt die Kurbel dem Finger im selben Bild und nicht erst, wenn
 * der Server geantwortet hat. `kurbel`: wohin der Griff zeigt, in Umdrehungen im Uhrzeigersinn ab oben. `gedreht` und `quietschUm` wie in der vorausgerechneten Aufgabe.
 */
export const EIGENE_HAND: Omit<Dammbild, 'weit'> = { kurbel: 0, gedreht: 0, quietschUm: null };
/** Wer nur zusieht, dem dreht sich die Kurbel so weit, wie der Schieber oben ist. */
export function dammbild(s: Sicht): Dammbild {
  const { weit, quietschUm } = s.damm, gedreht = weit * KNACK.kurbeln.umdrehungen;
  return kurbelaufgabe(s) ? { weit, ...EIGENE_HAND } : { weit, kurbel: gedreht, gedreht, quietschUm, fern: true };
}

/** Sekunden hin und zurück. */
const DAUER = { hin: 0.5, zurueck: 0.35 } as const;
/** Quer liegt die Karte rechts, hochkant unten: Danach richtet sich, wohin sie schaut. */
const BLICK = {
  hoch: { von: { x: DAMM.kurbel.x + 2.37, y: 1.6, z: DAMM.kurbel.z - 2.4 }, auf: { x: DAMM.kurbel.x - 0.04, y: 0.36, z: DAMM.kurbel.z - 0.62 }, oeffnung: 52 },
  quer: { von: { x: DAMM.kurbel.x + 2.15, y: 1.45, z: DAMM.kurbel.z - 2.21 }, auf: { x: DAMM.kurbel.x - 0.3, y: 0.53, z: DAMM.kurbel.z - 0.85 }, oeffnung: 30 },
} as const;
export function kurbellage(seiten: number): Kameralage {
  const { von, auf, oeffnung } = BLICK[seiten <= 1 ? 'hoch' : 'quer'], x = auf.x - von.x, y = auf.y - von.y, z = auf.z - von.z;
  return { ort: { ...von }, gier: Math.atan2(x, z), neigung: -Math.atan2(y, Math.hypot(x, z)), oeffnung };
}
/** Wo die Mitte vom Kreis des Griffs auf dem Bildschirm liegt, als Anteil von links und oben, und wie weit außen ihr Griff läuft, als Anteil der Höhe. */
export function kurbelmitte(seiten: number): { x: number; y: number; r: number } {
  const l = kurbellage(seiten), halb = Math.tan((l.oeffnung * Math.PI) / 360), dx = DAMM.x + BOCK.x - l.ort.x, dy = BOCK.welle - l.ort.y, dz = DAMM.z + BOCK.z - KURBELKREIS.vor - KURBELKREIS.griff - l.ort.z;
  const vor = dx * Math.sin(l.gier) + dz * Math.cos(l.gier), tief = vor * Math.cos(l.neigung) - dy * Math.sin(l.neigung), hoch = vor * Math.sin(l.neigung) + dy * Math.cos(l.neigung), quer = -dx * Math.cos(l.gier) + dz * Math.sin(l.gier);
  return { x: (1 + quer / (tief * halb * seiten)) / 2, y: (1 - hoch / (tief * halb)) / 2, r: KURBELKREIS.r / (tief * halb) / 2 };
}
const weich = (t: number): number => t * t * (3 - 2 * t);
/** Merkt sich, wie weit die Kamera schon dort ist. Einmal je Bild gefragt; `null`: Die Spielkamera ist dran. */
export class Kurbelblick {
  private t = 0;
  constructor(/** Weniger Bewegung eingestellt: Sie steht sofort dort. */ private readonly ruhig = false, /** Wohin sie tritt. Dasselbe macht sie am Sternring (planet/ringblick.ts). */ private readonly lage: (seiten: number) => Kameralage = kurbellage) {}
  bild(dt: number, an: boolean, spielkamera: Kameralage, seiten: number): Kameralage | null {
    this.t = this.ruhig ? Number(an) : an ? Math.min(1, this.t + dt / DAUER.hin) : Math.max(0, this.t - dt / DAUER.zurueck);
    return this.t === 0 ? null : zwischen(spielkamera, this.lage(seiten), weich(this.t));
  }
}
