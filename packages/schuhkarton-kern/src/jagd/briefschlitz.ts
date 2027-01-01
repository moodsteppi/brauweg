/**
 * Der Briefschlitz in der Haustür, die Fußmatte davor und die Briefe: Maße und Zahlen. Was in der Runde geschieht, steht in post.ts.
 *
 * Der Schlitz sitzt im rechten Flügel, hoch über der Katzenklappe. Was hindurchkommt, sind Briefe für das Alien, jeder so groß wie eine Matratze: Sie segeln herunter und bleiben
 * gegeneinandergelehnt auf der Matte liegen. Darunter passt ein Mensch.
 */
import type { Punkt } from './typen.js';

export const BRIEFSCHLITZ = { x: 52.7, y: 5.2, b: 2.5, h: 0.5 } as const;
export const FUSSMATTE = { x0: 45.8, x1: 54.4, z0: 0.35, z1: 4.6 } as const;
/** Die beiden Stapel, der eine gleich an der Tür, der andere davor. Je Lieferung einer; ihre Nummern in DINGE beginnen bei POSTDING. */
export const POSTPLAETZE: readonly Punkt[] = [{ x: 53.05, z: 1.5 }, { x: 52.95, z: 3.55 }];
/** Hier landet der dicke Umschlag, in dem ein Werkzeug steckt: neben den Briefen, nicht vor der Katzenklappe und nicht auf der Glocke. */
export const FUNDPLATZ: Punkt = { x: 50.3, z: 4.1 };

export const POST = {
  /** Wann die erste kommt: spät genug, dass alle aus dem Schuhkarton sind, und früh genug, dass es noch etwas nützt. */
  erste: { von: 55, bis: 125 },
  /** In so vielen Runden kommt noch einmal welche, und so lange nach der ersten. */
  zweimal: 0.5, danach: { von: 65, bis: 115 },
  /** Mit dieser Wahrscheinlichkeit steckt in einer der beiden ein Werkzeug. */
  werkzeug: 0.6,
  /** Die Klappe klappert, dann rutscht alle `abstand` Sekunden ein Brief hindurch und braucht `faellt` bis auf die Matte. */
  klappert: 0.9, briefe: 6, abstand: 0.42, faellt: 0.75,
} as const;
/** So lange nach dem ersten Klappern liegt der letzte Brief. */
export const POSTDAUER = POST.klappert + (POST.briefe - 1) * POST.abstand + POST.faellt;

/**
 * `wann`: Zu diesen Zeiten kommt noch welche, die nächste zuerst; leer heißt keine mehr. `fund`: In der wievielten Lieferung ein Werkzeug steckt, 0 = in keiner.
 * `lieferung`: Die wievielte zuletzt kam, 0 = noch keine; `seit`: Da begann es zu klappern. `faellt`: Der Stapel liegt noch nicht.
 */
export interface PostStand { wann: number[]; fund: number; lieferung: number; seit: number; faellt: boolean }
export const keinePost = (): PostStand => ({ wann: [], fund: 0, lieferung: 0, seit: 0, faellt: false });
