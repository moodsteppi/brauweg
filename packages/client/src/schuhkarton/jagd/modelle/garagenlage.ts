/**
 * Wie die Garage im Bild steht. Gebaut wird sie, samt allem, was in ihr steckt, in ihrem Bauplan (garagenplan.ts im Kern) mit dem Boden bei 0; `haus.ts` dreht die fertige Gruppe an
 * ihren Platz rechts neben der Küche und rückt sie um die Tiefe der Garage hinunter. Wer dort baut, nimmt also die Maße auf „_MASS“.
 *
 * Zwei Stellen brauchen den Weg dazwischen: Was außen oder auf der Seite der Küche dazugehört, liegt in den Maßen des Hauses (`k.bei(AUS_DEM_PLAN, …)`), und was aus den Regeln
 * kommt, zählt dort auch (`imPlan`, `ortImPlan`).
 */
import { Matrix4 } from 'three';

import { INNEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARAGE_MASS, GARAGENLAGE, ortIn, ortImPlan } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { AUSSENWAND, GARAGE, GARAGENTIEFE, inGarage } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Rechteck } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Saeule } from '../../modelle/stil-haus';

/** Vom Plan ins Haus, in den Höhen der Regeln: nur gedreht, nicht hinuntergerückt. */
export const AUS_DEM_PLAN = new Matrix4().makeRotationY(GARAGENLAGE.winkel).setPosition(GARAGENLAGE.x, 0, GARAGENLAGE.z);
/** Und zurück. */
export const IN_DEN_PLAN = AUS_DEM_PLAN.clone().invert();
/** So steht die Gruppe der Garage im Bild. */
export const GARAGENSTAND = new Matrix4().makeTranslation(0, -GARAGENTIEFE, 0).multiply(AUS_DEM_PLAN);

/** Was in der Garage steht, kommt in ihren Plan; alles andere bleibt, wie es ist. */
export const imPlan = <R extends Rechteck>(r: R): R => (inGarage(r) ? { ...ortImPlan(r), b: r.t, t: r.b } : r);
export const saeuleImHaus = (s: Saeule): Saeule => ortIn(s);

/** Die Mauer zwischen Küche und Garage, im Plan: an der Küche beginnt sie, hier endet die Wand des Hauses und fängt die der Garage an, und das ist ihre Mitte. */
export const KUECHENWAND = GARAGE_MASS.z0 - (GARAGE.x0 - INNEN.x1), HAUSKANTE = KUECHENWAND + AUSSENWAND, MAUERMITTE = (KUECHENWAND + GARAGE_MASS.z0) / 2;
