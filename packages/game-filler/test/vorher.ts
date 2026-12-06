/**
 * Die Vorgabe, wie sie bis zum 06.12.2026 galt — fuer die Tests, die einen
 * Tisch von VORHER festhalten.
 *
 * Am 06.12.2026 kamen in die Vorgabe: Build mit eigenem Aufbau (sechs Mauern,
 * neun freie Zuege, Startstern statt Mauerzuschlag), die gelockerte
 * Mauerregel fuer Build und Extreme, neun
 * Farben fuer Extreme zu viert und das Ende, sobald der Sieg feststeht. Jede
 * dieser Regeln haengt an einem Feld des Regelsatzes, und ein Tisch, der
 * vorher aufgemacht wurde, traegt keines davon. Dass die alten Tests mit
 * DIESER Vorgabe unveraendert gruen bleiben — Fingerabdruecke eingeschlossen
 * —, ist der Beleg, dass laufende und schon aufgemachte Tische nach dem
 * Deploy so weiterspielen, wie sie zugesagt wurden.
 *
 * Gebaut aus der heutigen Vorgabe durch Weglassen und nicht abgeschrieben:
 * Aendert sich spaeter etwas anderes an der Vorgabe, soll es hier mitwandern,
 * statt dass zwei Fassungen still auseinanderlaufen.
 */
import { AUFBAU_JE_SPIELART, DEFAULT_REGELN, type FillerRegeln } from '../src/regeln.js';

const { lockereMauerregel: _locker, ...extremeVorher } = AUFBAU_JE_SPIELART.extreme;
const {
  farbenZuViert: _zuViert,
  entschiedenesEnde: _entschieden,
  aufbauJeSpielart: _aufbau,
  ...ohneNeues
} = DEFAULT_REGELN;

export const VORGABE_ALT: FillerRegeln = {
  ...ohneNeues,
  aufbauJeSpielart: { extreme: extremeVorher },
  // Build bekam am 06.12.2026 fuenf Punkte Zuschlag dazu; vorher nur die Mauer.
  ausgleichJeSpielart: { ...ohneNeues.ausgleichJeSpielart, build: { barrierenZuschlagSitz1: 1 } },
};
