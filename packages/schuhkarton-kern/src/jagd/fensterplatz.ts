/**
 * Der Fensterplatz im Wohnzimmer: Maße und Zahlen für Fenster, Fensterbank, Töpfe, Gießkanne und die Pflanze, die nach dem Gießen bis zum Boden wächst.
 *
 *   Westwand, von innen gesehen (z läuft nach links zum Schuhregal hin kleiner):
 *
 *      z 31,4 ┌──────────── Fenster ────────────┐ 37,4
 *             │                                 │
 *             │ kleiner  GROSSER  Gieß-  mittl. │
 *             │  Topf     TOPF    kanne   Topf  │
 *   z 30,9  ══╧═════════ Fensterbank ═══════════╧══ 37,9   y 3,6
 *                          ┆┆┆                        ┌──┐ umgedrehter Topf, 2,4
 *                          ┆┆┆  Ranke, erst nach      │  │ o  Garnrolle, 1,2
 *   Boden ─────────────────┆┆┆─ dem Gießen ───────────┴──┴─┴─
 *
 * Hinauf geht es immer: über die Garnrolle, den umgedrehten Topf und dann auf die Bank, drei Sprünge ohne Deckung. An der Ranke geht es schneller, und oben verstecken
 * die Blätter. Wer das Fenster verschiebt, prüft jagd-fenster.test.ts: Darin steht, was hier alles freibleiben muss (Gitter, Rohrloch, Kästchen, Bücher).
 *
 * Nur Zahlen und Fragen dazu, ohne arena.ts: Die baut daraus Möbel und Flächen. Was in der Runde geschieht, steht in pflanze.ts, das Spiel beim Gießen in knack/giessen.ts.
 */
import type { Flaeche, Punkt, Punkt3, Riegelstand } from './typen.js';
import { KLETTERN } from './werte.js';

export const FENSTERBANK = { x0: 0, x1: 2.6, z0: 30.9, z1: 37.9, y: 3.6, dicke: 0.35 } as const;
/** Die Öffnung in der Wand. Hinaus kommt hier niemand: Es ist verglast, und davor steht alles voll. */
export const BLUMENFENSTER = { z: 34.4, breite: 6, unten: 3.75, oben: 9.6 } as const;

/** `unten`: So hoch steht es. Zwischen je zweien passt ein Mensch hindurch, und vorn bleibt ein Weg. */
export interface Fenstersache extends Punkt { art: 'blumentopf' | 'giesskanne'; b: number; t: number; h: number; unten: number; rund: boolean }
const topf = (x: number, z: number, breit: number, h: number, unten: number = FENSTERBANK.y): Fenstersache => ({ art: 'blumentopf', x, z, b: breit, t: breit, h, unten, rund: true });
export const GROSSER_TOPF: Fenstersache = topf(0.95, 33.1, 1.7, 1.3);
export const GIESSKANNE: Fenstersache = { art: 'giesskanne', x: 0.8, z: 35.08, b: 0.9, t: 1.15, h: 0.95, unten: FENSTERBANK.y, rund: false };
/** In dieser Reihenfolge hängen sie hinten an MOEBEL. Der letzte steht umgedreht auf dem Boden und ist die Stufe hinauf. */
export const FENSTERSACHEN: readonly Fenstersache[] = [topf(0.55, 31.4, 0.7, 0.6), GROSSER_TOPF, GIESSKANNE, topf(0.7, 36.68, 1, 0.85), topf(0.8, 38.75, 1.5, 2.4, 0)];

/** Hängt vorn über die Kante bis auf den Boden. Dünn wie das Tischtuch: Man stößt daran und klettert hinauf. */
export const RANKE = { x: FENSTERBANK.x1 + 0.07, z: 33.2, b: 0.14, t: 1.6 } as const;
/** Zwischen diesen Blättern sieht einen niemand: rings um den großen Topf, von der Wand bis zur Kante. */
export const BLATTWERK = { x0: 0, x1: FENSTERBANK.x1 + 0.1, z0: 31.5, z1: 34.7, hoch: 1.4 } as const;

export const PFLANZE = {
  /** So lange wächst sie. Danach hält die Ranke, sobald ihr niemand mehr im Weg steht. */
  waechst: 2.6,
  /** So nah am Rand der Kanne oder des großen Topfs muss man stehen. */
  reichweite: 0.95,
  /** Hat das Alien hineingegriffen, schwanken die Blätter so lange auseinander und verstecken niemanden. */
  schwankt: 2.6,
  /** So lange greift die Hand danach nicht: Wer aufpasst, ist bis dahin von der Bank gesprungen. */
  griffPause: 0.8,
} as const;

/** `trocken`: Sie lässt die Blätter hängen. `waechst`: eben gegossen, noch hält nichts. `gewachsen`: Man klettert daran und versteckt sich darin, bis zum Ende der Runde. */
export type PflanzeStufe = 'trocken' | 'waechst' | 'gewachsen';
/** `seit`: wann sie genug hatte; so weit sie gewachsen ist, folgt allein daraus. `schwanktSeit`: Da griff das Alien zuletzt hinein. */
export interface PflanzeStand extends Riegelstand { stufe: PflanzeStufe; seit: number; schwanktSeit: number }
export const neuePflanze = (): PflanzeStand => ({ nr: 0, riegel: 1, auf: 0, fortschritt: 0, knackt: [], stufe: 'trocken', seit: 0, schwanktSeit: -99 });

export const rankeFlaeche = (): Flaeche => ({ id: 'ranke', x: RANKE.x, z: RANKE.z, b: RANKE.b, t: RANKE.t, y: FENSTERBANK.y, dicke: FENSTERBANK.y, griffig: KLETTERN.imHaus });

/** Schwanken die Blätter noch? */
export const schwankt = ({ schwanktSeit }: Pick<PflanzeStand, 'schwanktSeit'>, zeit: number): boolean => zeit - schwanktSeit < PFLANZE.schwankt - 1e-6;
/** Liegt die Stelle von oben gesehen in den Blättern? */
export const ueberBlattwerk = ({ x, z }: Punkt): boolean => x >= BLATTWERK.x0 && x <= BLATTWERK.x1 && z >= BLATTWERK.z0 && z <= BLATTWERK.z1;
/** Steckt hier jemand zwischen den Blättern, und verbergen sie ihn gerade? */
export const imBlattwerk = (p: Punkt3, pflanze: Pick<PflanzeStand, 'stufe' | 'schwanktSeit'>, zeit: number): boolean =>
  pflanze.stufe === 'gewachsen' && p.y >= FENSTERBANK.y - 0.1 && p.y <= FENSTERBANK.y + BLATTWERK.hoch && ueberBlattwerk(p) && !schwankt(pflanze, zeit);

/** Gießen kann man an der Kanne und am großen Topf, aber nur von der Bank aus. */
export function anDerKanne(f: Punkt3): boolean {
  if (Math.abs(f.y - FENSTERBANK.y) > 0.3) return false;
  const { x, z, b } = GROSSER_TOPF, k = GIESSKANNE;
  return Math.hypot(f.x - x, f.z - z) - b / 2 <= PFLANZE.reichweite || Math.hypot(Math.max(0, Math.abs(f.x - k.x) - k.b / 2), Math.max(0, Math.abs(f.z - k.z) - k.t / 2)) <= PFLANZE.reichweite;
}

// ---------------------------------------------------------------- Gießen

/**
 * Halten kippt die Kanne, loslassen stellt sie hin. Die Pflanze trinkt, mal in kleinen und mal in großen Schlucken; das Wasser im Topf soll im grünen Streifen bleiben, bis sie
 * genug hat. Gerechnet wird wie an der Wippe in festen Schritten seit `seit`, damit Gerät und Server dasselbe herausbekommen.
 */
export interface GiessAufgabe {
  art: 'giessen'; seit: number; schritt: number;
  /** Wasser im Topf, 0 bis 1; bei 1 läuft er über. */
  pegel: number;
  /** So weit ist die Kanne gekippt, 0 bis 1. Sie folgt dem Finger ein wenig später. */
  strahl: number;
  giesst: boolean;
  /** So lange stand das Wasser schon richtig. */
  gehalten: number;
  /** Wie schnell sie trinkt, Pegel je Sekunde: ein Eintrag je Schluck, danach von vorn. */
  durst: number[];
}
/** Geübt dauert es rund vier Sekunden. `verliert`: So viele gute Sekunden kostet es, wenn der Topf überläuft; danach steht das Wasser bei `rest`. */
export const GIESSEN = {
  jeSekunde: 40, anfang: 0.1, fliesst: 0.78, folgt: 9, streifen: { von: 0.5, bis: 0.74 }, halten: 2.4, verliert: 1, rest: 0.34,
  schlucke: 8, schluck: 0.6, klein: { von: 0.1, bis: 0.2 }, gross: { von: 0.34, bis: 0.48 },
} as const;
