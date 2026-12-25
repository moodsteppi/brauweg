/**
 * Woraus ein Bauwerk besteht: Stücke mit eigenem Knochen, jedes gehört zu einem eingelegten Teil. Damit kann
 * `bauwerke.ts` dieselbe Geometrie als Geistbild, Baustelle, halb gebaut, fertig und zerbrochen zeigen.
 */
import { MathUtils } from 'three';

import type { TeilArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE as F } from '../../../modelle/werkbank/farben';
import { quader, type Punkt } from '../../../modelle/werkbank/netz';
import { Werkbank } from '../../../modelle/werkbank/werkbank';
import type { Lege } from './formen';

/** Abweichung eines Stücks von seinem fertigen Platz, je Bild neu gefüllt. */
export interface Pose { x: number; y: number; z: number; rx: number; ry: number; rz: number; b: number; h: number }
export const nullPose = (): Pose => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, b: 1, h: 1 });

export interface Stueck {
  name: string;
  /** Nummer in der Teileliste; −1 gehört zu keinem Teil. */
  teil: number;
  /** Drehpunkt in den Maßen des Bauwerks. */
  ort: Punkt;
  /** Hauptstücke liegen da, sobald das Teil eingelegt ist. Alles andere kommt erst beim Bauen dazu. */
  haupt: boolean;
  /** Ab diesem Baufortschritt sitzt es fest. */
  ab: number;
  /** So schief liegt es, solange nicht gebaut ist: Schub und Drehung. */
  lose: readonly [schub: Punkt, dreh: Punkt];
  /** Nur in dieser Lage zu sehen, nie im Geistbild. */
  nur: 'baustelle' | 'wirkung' | null;
  /** Beim Zerbrechen legt es sich so hin, statt sich zu überschlagen. Für alles, was lang ist. */
  legtSich: Punkt | null;
  /** Ballons fallen nicht, sie platzen. */
  platzt: boolean;
}

export interface Leben {
  zeit: number;
  /** Sekunden seit der letzten Benutzung, sonst Infinity. */
  seit: number;
}
export interface Plan {
  teile: readonly TeilArt[];
  masse: { b: number; t: number; h: number };
  /** Was das fertige Stück von selbst tut: federn, schwanken, knicken. */
  regung?: (s: Stueck, p: Pose, l: Leben) => void;
}
export interface Mass { hoehe: number; lauf: number }
export type Bauplan = (b: Bauplatz, m: Mass) => Plan;

type Wunsch = Partial<Pick<Stueck, 'haupt' | 'lose' | 'nur' | 'legtSich' | 'platzt'>>;

export class Bauplatz {
  readonly stuecke: Stueck[] = [];
  readonly w: Werkbank;
  constructor(fein: boolean) { this.w = new Werkbank(fein); }
  /** Eckenzahl runder Teile. */
  readonly n = (hoch: number): number => (this.w.fein ? hoch : Math.max(5, Math.round(hoch * 0.6)));

  /** Neues Stück; alles, was man über den Rückgabewert legt, bewegt sich mit ihm. */
  stueck(name: string, teil: number, ort: Punkt, wunsch: Wunsch = {}): Lege {
    const knochen = this.stuecke.push({ name, teil, ort, haupt: false, ab: 0, lose: [[0, 0, 0], [0, 0, 0]], nur: null, legtSich: null, platzt: false, ...wunsch }) - 1;
    return (form, ton, o, rest) => { this.w.lege(form, ton, o, { ...rest, knochen }); };
  }

  /** Vier geklebte Ecken am Boden: Hier wird gebaut, auch wenn noch kein einziges Teil da ist. */
  grundriss(b: number, t: number, z = 0): void {
    const lege = this.stueck('grundriss', -1, [0, 0, z], { nur: 'baustelle', haupt: true });
    // An der flachen Leiter stießen die Streifen einer Seite sonst ineinander.
    const lang = Math.min(0.3, t / 2);
    for (const x of [-1, 1]) for (const v of [-1, 1]) {
      lege(quader(0.3, 0.014, 0.07, 0.004), F.creme, [x * (b / 2 - 0.15), 0.012, z + v * (t / 2)], { linie: 0.6 });
      lege(quader(0.07, 0.014, lang, 0.004), F.creme, [x * (b / 2), 0.012, z + v * (t / 2 - lang / 2)], { linie: 0.6 });
    }
  }

  /** Verteilt den Baufortschritt auf die Nebenstücke, in der Reihenfolge des Plans. */
  verteile(): void {
    const neben = this.stuecke.filter((s) => !s.haupt && !s.nur);
    neben.forEach((s, k) => { s.ab = ((k + 0.7) / neben.length) * 0.96; });
  }
}

export const weich = (von: number, bis: number, x: number): number => MathUtils.smoothstep(x, von, bis);
/** Von 0 nach 1 mit einem Überschwinger. */
export const federnd = (s: number): number => (s >= 1 ? 1 : s <= 0 ? 0 : 1 - Math.exp(-5 * s) * Math.cos(9 * s) * (1 - s));
