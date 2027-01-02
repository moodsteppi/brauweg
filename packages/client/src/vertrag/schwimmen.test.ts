// @vitest-environment node
import {
  type Aktion as ModulZug,
  type SchwimmenSicht as ModulSicht,
  schwimmen,
  STANDARD_REGELN,
} from '@brauweg/game-schwimmen';
import { describe, expect, it } from 'vitest';

import type { SchwimmenSicht, SchwimmenZug } from '../minispiele/schwimmen/sicht';
import {
  type Beweglich,
  type Leer,
  type PasstAuf,
  type Spielmodul,
  fehlendeFelder,
  felderEinerPartie,
} from './vertrag';

/*
 * Vertrag zwischen der Client-Sicht von Schwimmen am Tisch und dem Modul
 * (seit dem 05.12.2026). Der Tisch liest Hand, Mitte, Leben und Abrechnung
 * Feld für Feld und schickt Tausch, Schieben, Klopfen als Eintrag aus
 * `legalActions` zurück.
 */

type EchteSicht = Beweglich<ModulSicht>;
type _sichtPasst = PasstAuf<SchwimmenSicht, EchteSicht>;
type _keinFeldNurImClient = Leer<Exclude<keyof SchwimmenSicht, keyof EchteSicht>>;
type _zugPasst = PasstAuf<SchwimmenZug, Beweglich<ModulZug>>;

const FELDER = [
  'ich', 'sitze', 'phase', 'runde', 'geber', 'amZug', 'hand', 'handPunkte', 'mitte', 'mitteVerdeckt', 'leben', 'klopfer',
  'letzterZug', 'zuege', 'dran', 'kannKlopfen', 'wertung', 'weiterOffen', 'regeln', 'botSitze', 'verlassen',
  'fertig', 'zuschauer',
] as const;
type _listeVollstaendig = Leer<Exclude<keyof SchwimmenSicht, (typeof FELDER)[number]>>;
type _listeOhneKarteileichen = Leer<Exclude<(typeof FELDER)[number], keyof SchwimmenSicht>>;

describe('Vertrag Schwimmen', () => {
  const gesehen = felderEinerPartie(schwimmen as unknown as Spielmodul, { sitze: 3, runden: 1 });

  it('liefert jedes Feld, das der Tisch liest', () => {
    expect(fehlendeFelder(FELDER, gesehen.oben)).toEqual([]);
  });

  it('spielt eine Partie tatsächlich', () => {
    expect(gesehen.schritte).toBeGreaterThan(0);
  });

  it('Tausch trägt die Felder, die der Tisch zurückschickt', () => {
    const partie = schwimmen.createParty({ config: STANDARD_REGELN, seats: 3, rounds: 1, seed: 7 });
    const sitz = schwimmen.currentActor(partie)!;
    const zuege = schwimmen.legalActions(partie, sitz) as unknown as SchwimmenZug[];
    expect(zuege).toContainEqual({ type: 'tausch', eigen: 0, mitte: 2 });
    expect(zuege).toContainEqual({ type: 'klopfen' });
  });
});
