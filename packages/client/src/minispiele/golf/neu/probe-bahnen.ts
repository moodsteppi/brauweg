/**
 * Die Bahnen der Probe `/probe/golf-neu` — zum ANSEHEN gebaut, nicht zum
 * Spielen: Jede zeigt eine Sorte Dinge, die die 3D-Bühne können muss.
 *
 *  - **burgtor:** die Bahn der abgenommenen Stilprobe, flach. An ihr sieht
 *    man, ob etwas schlechter geworden ist.
 *  - **hoehe:** jedes Höhenteil einmal (Rampe, Plateau, Stufe, Schanze, Hügel,
 *    Mulde), dazu Kisten — die Testbahn der Physik (`TESTBAHN_HOEHE`), ergänzt
 *    um das, was die Bühne AUF der Höhe zeigen muss: eine Mauer mit Turm auf
 *    dem Plateau, Pfeile die Rampe hinauf, Wasser in der Mulde.
 *  - **zonen:** alle neun Zonenarten auf einer flachen Bahn, dazu eine Mauer
 *    und zwei Kisten.
 *
 * Keine davon steht im Katalog oder im Modul; am Tisch gibt es sie nicht.
 * Ob eine die Bahnprüfung besteht, ist für die Probe nicht entscheidend
 * (probe-bahnen.test.ts sagt, welche es tut).
 */

import { NEUE_KARTEN } from '../karten/neu';
import type { Karte } from '../karte';
import { TESTBAHN_HOEHE } from '../testbahnen';
import { BURGTOR } from './probe-bahn';
import { WEIHNACHTSMARKT_1, WEIHNACHTSMARKT_2 } from './probe-weihnachtsmarkt';

/** Die Testbahn der Physik mit dem, was die Bühne auf der Höhe zeigen muss. */
export const PROBE_HOEHE: Karte = {
  ...TESTBAHN_HOEHE,
  id: 'probe-hoehe',
  name: 'Probe: Höhe',
  waende: [
    // Eine Mauer AUF dem Plateau, mit freiem Ende: Dort steht ein Turm in der Höhe.
    { x: 0, y: 12.6, w: 4, h: 0.8 },
  ],
  zonen: [
    // Pfeile die Rampe hinauf: Sie müssen dem Hang folgen.
    { art: 'beschleuniger', x: 6, y: 16.6, w: 2, h: 3, rx: 0, ry: -1, staerke: 18 },
    // Ein Tümpel am Grund der Mulde.
    { art: 'wasser', x: 11, y: 6, r: 1.1 },
    { art: 'sand', x: 11.3, y: 22.6, r: 1.4 },
  ],
};

/** Alle neun Zonenarten auf einer Bahn. */
export const PROBE_ZONEN: Karte = {
  id: 'probe-zonen',
  name: 'Probe: Zonen',
  schwierigkeit: 3,
  breite: 16,
  hoehe: 30,
  par: 4,
  schlagLimit: 9,
  zeitLimitS: 120,
  abschlaege: [
    [8, 27],
    [6.5, 27],
    [9.5, 27],
    [8, 28.2],
  ],
  loch: [8, 3],
  waende: [
    // Eine Mauer mit freiem Ende (dort steht ein Turm).
    { x: 10.5, y: 5.6, w: 5.5, h: 0.8 },
  ],
  zonen: [
    { art: 'beschleuniger', x: 6.5, y: 21, w: 3, h: 3, rx: 0, ry: -1, staerke: 30 },
    { art: 'sprungfeld', x: 1.5, y: 24.5, w: 2, h: 2, rx: 0, ry: -1, weite: 6 },
    { art: 'sand', x: 3.5, y: 21, r: 1.6 },
    { art: 'eis', x: 10.5, y: 19.5, w: 4, h: 4 },
    { art: 'wasser', x: 12.5, y: 14.5, r: 1.8 },
    { art: 'bumper', x: 6, y: 16.5, r: 0.7 },
    { art: 'bumper', x: 9.6, y: 17.6, r: 0.7 },
    { art: 'drehkreuz', x: 8, y: 12.2, laenge: 4, gradJeTakt: 3, phase: 0 },
    { art: 'portal', x: 2.5, y: 16.5, r: 0.8, ziel: { x: 13.5, y: 9 }, paar: 0 },
    { art: 'portal', x: 13.5, y: 9, r: 0.8, ziel: { x: 2.5, y: 16.5 }, paar: 0 },
    { art: 'strudel', x: 3.6, y: 9, r: 1.8, staerke: 14, ziel: { x: 5.2, y: 5.2 } },
  ],
  kisten: [
    [8, 19.2],
    [4.6, 13.2],
  ],
  dekor: 'wiese',
  kurs: 'burghof',
  beschreibung: 'Alle neun Zonenarten zum Ansehen.',
};

export interface Probebahn {
  karte: Karte;
  /** Wohin der erste Blick am Abschlag geht (Bahnkoordinaten); ohne Angabe zum Loch. */
  blick?: [number, number];
}

/** Die Bahnen der Probe nach Kennung (`?bahn=`). */
export const PROBEBAHNEN: Readonly<Record<string, Probebahn>> = {
  // Am Burgtor schaut man zuerst durchs Tor, nicht auf die Mauer vor dem Loch.
  burgtor: { karte: BURGTOR, blick: [6, 11.5] },
  hoehe: { karte: PROBE_HOEHE },
  zonen: { karte: PROBE_ZONEN },
  // Rohbau des Weihnachtsmarkts (15.12.2026): erst hier, bis der Kurs sechs Bahnen hat.
  weihnachtsmarkt: { karte: WEIHNACHTSMARKT_1 },
  // Bahn 2, Wunsch aus Tag 1 der Serie (15.12.2026): Lichterketten und Adventskränze.
  weihnachtsmarkt2: { karte: WEIHNACHTSMARKT_2 },
};

/**
 * Die Bahn zu einer Kennung; unbekannt oder leer ist das Burgtor. Neben den
 * drei Probebahnen geht jede echte neue Bahn über ihre Kennung
 * (`?bahn=neu-vulkangipfel-1-basaltsaeulen`) — so lassen sich neue Kurse
 * ohne Server und Tisch ansehen (seit dem 06.12.2026, für die Expertenkurse).
 */
export function probebahn(kennung: string | null | undefined): Probebahn {
  if (kennung === null || kennung === undefined) return PROBEBAHNEN.burgtor;
  const echt = NEUE_KARTEN.find((k) => k.id === kennung);
  // Nur eigene Einträge: `?bahn=constructor` darf nicht den geerbten Objekteintrag liefern.
  if (Object.hasOwn(PROBEBAHNEN, kennung)) return PROBEBAHNEN[kennung];
  return echt ? { karte: echt } : PROBEBAHNEN.burgtor;
}
