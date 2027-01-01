/**
 * Lenken und Drücken an der Hakenkanone, am Seil und im Papierflugzeug: Was der Daumen meint, für den Kern übersetzt. Zielen und fliegen steuert man vom Bild aus (rechts ist
 * rechts), nicht vom Haus aus wie beim Laufen; am Seil zeigt der Knopf denselben Ring wie beim Zappeln.
 */
import { DECKENRING, DECKENRING_MASS } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { ortIn } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { taktdruck } from '@brauweg/schuhkarton-kern/jagd/takt';
import type { Lauffigur, Luftweg, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, SEIL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { stickZuWelt } from '../kamera';
import type { Zug } from '../vorhersage';

/**
 * Von hier zielt man: fast senkrecht hinauf zum Ring. Unter dem Brett stünde es im Weg. Man schaut genau zur Mauer der Küche hin, dann liegen die Balken im Bild gerade, und rechts und oben
 * sind leichter zu treffen. Höhe wie im Kern.
 */
export const ZIELORT: Punkt3 = { ...ortIn({ x: 42.9, z: DECKENRING_MASS.z }), y: 1.0 };
/** Dorthin schaut man dabei, von oben gesehen. */
export const ZIELGIER = Math.atan2(DECKENRING.x - ZIELORT.x, DECKENRING.z - ZIELORT.z);

/** Und von hier auf den Kaugummi im Rolltor: hoch genug, dass das Raumschiff nicht im Weg steht, und vor dem Seil. */
export const TORBLICK: Punkt3 = { ...ortIn({ x: 42.6, z: 58.4 }), y: 9.4 };

type Hangelnd = Extract<Luftweg, { art: 'seil' }>;
/** Der Takt am Seil, wie ihn der Ring um den Knopf braucht. `rest`: So lange ist der letzte gerechnete Takt schon her. */
export const seilzug = (s: Hangelnd, rest: number): Zug => ({
  seit: s.im + rest, lang: s.lang, folge: s.folge, patzer: s.patzer, spaet: false,
  sitzt: s.druck === null && taktdruck(s.im + DT, s.lang, SEIL) === 'sitzt',
  schon: s.druck === null ? null : s.druck === 'sitzt' ? 'gut' : 'daneben',
});

/** Lenkt er gerade etwas, das man vom Bild aus steuert? */
export const lenktImBild = (f: Pick<Lauffigur, 'luftweg'> | null): boolean => f?.luftweg?.art === 'zielt' || f?.luftweg?.art === 'flug';

/** Der Stick beim Zielen und Fliegen. Nach oben heißt an der Decke auf einen zu, denn man schaut hinauf, am Rolltor hinauf und im Flugzeug: Nase hoch. */
export function stickAmGeraet(f: Pick<Lauffigur, 'luftweg'>, rechts: number, vor: number): Punkt {
  if (f.luftweg?.art === 'zielt' && !f.luftweg.gummi) return stickZuWelt(rechts, -vor, ZIELGIER);
  const l = Math.max(1, Math.hypot(rechts, vor));
  return { x: rechts / l + 0, z: -vor / l + 0 };
}
/** Dasselbe für den, der mit Finger oder Maus zeigt: wie weit neben der Mitte des Bilds. So nah an der Mitte lenkt er geradeaus, und so weit (Anteil der kürzeren Seite) voll. */
const FINGER = { ruht: 0.05, voll: 0.32 } as const;
export function fingerAlsStick(finger: { x: number; y: number }, breite: number, hoehe: number): { rechts: number; vor: number } {
  const s = Math.min(breite, hoehe), x = (finger.x - breite / 2) / s, y = (hoehe / 2 - finger.y) / s, weit = Math.hypot(x, y);
  if (weit <= FINGER.ruht) return { rechts: 0, vor: 0 };
  const k = Math.min(1, (weit - FINGER.ruht) / (FINGER.voll - FINGER.ruht)) / weit;
  return { rechts: x * k, vor: y * k };
}
