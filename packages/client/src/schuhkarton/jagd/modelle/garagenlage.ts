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
import { AUSSENWAND, GARAGE, GARAGENTIEFE, GARAGENTOR, inGarage, TREPPE } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Saeule } from '../../modelle/stil-haus';

/** Vom Plan ins Haus, in den Höhen der Regeln: nur gedreht, nicht hinuntergerückt. */
export const AUS_DEM_PLAN = new Matrix4().makeRotationY(GARAGENLAGE.winkel).setPosition(GARAGENLAGE.x, 0, GARAGENLAGE.z);
/** Und zurück. */
export const IN_DEN_PLAN = AUS_DEM_PLAN.clone().invert();
/** So steht die Gruppe der Garage im Bild. */
export const GARAGENSTAND = new Matrix4().makeTranslation(0, -GARAGENTIEFE, 0).multiply(AUS_DEM_PLAN);

/** Was in der Garage steht, kommt in ihren Plan, samt Breite und Tiefe; alles andere bleibt, wie es ist. */
export const imPlan = <P extends Punkt & { b?: number; t?: number }>(p: P): P => (!inGarage(p) ? p : p.b === undefined ? ortImPlan(p) : { ...ortImPlan(p), b: p.t, t: p.b });
export const saeuleImHaus = (s: Saeule): Saeule => ortIn(s);

/** Die Mauer zwischen Küche und Garage, im Plan: an der Küche beginnt sie, hier endet die Wand des Hauses und fängt die der Garage an, und das ist ihre Mitte. */
export const KUECHENWAND = GARAGE_MASS.z0 - (GARAGE.x0 - INNEN.x1), HAUSKANTE = KUECHENWAND + AUSSENWAND, MAUERMITTE = (KUECHENWAND + GARAGE_MASS.z0) / 2;
/** Die Tür des Alien darin, von links nach rechts, und dahinter Podest und Stufen. */
export const TOR_MASS = { von: GARAGENLAGE.z - GARAGENTOR.bis, bis: GARAGENLAGE.z - GARAGENTOR.von } as const;
export const TREPPE_MASS = TREPPE.map(imPlan);
/** Wer gerade in der Garage ist, in ihren Maßen: Danach drehen sich dort die Augen um. */
export const gaesteImPlan = (fuesse: readonly Punkt3[]): Punkt3[] => fuesse.filter(inGarage).map(ortImPlan);
