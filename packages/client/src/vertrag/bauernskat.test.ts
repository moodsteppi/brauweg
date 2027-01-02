// @vitest-environment node
import {
  type Aktion as ModulZug,
  type BauernskatSicht as ModulSicht,
  bauernskat,
  STANDARD_REGELN,
} from '@brauweg/game-bauernskat';
import { describe, expect, it } from 'vitest';

import type { BauernskatSicht, BauernskatZug } from '../minispiele/bauernskat/sicht';
import {
  type Beweglich,
  type Leer,
  type PasstAuf,
  type Spielmodul,
  fehlendeFelder,
  felderEinerPartie,
} from './vertrag';

/*
 * Vertrag zwischen der Client-Sicht von Bauernskat und dem Modul.
 *
 * Der Tisch liest die Stapel Feld für Feld (oben, unten, verdeckt,
 * ungeteilt) und schickt Ansage und Karte als Eintrag aus `legalActions`
 * zurück. Ein umbenanntes Feld machte die Auslage leer oder jeden Tipp
 * wirkungslos — beides still.
 */

type EchteSicht = Beweglich<ModulSicht>;
type _sichtPasst = PasstAuf<BauernskatSicht, EchteSicht>;
type _keinFeldNurImClient = Leer<Exclude<keyof BauernskatSicht, keyof EchteSicht>>;
type _zugPasst = PasstAuf<BauernskatZug, Beweglich<ModulZug>>;

const FELDER = [
  'ich',
  'phase',
  'spielart',
  'geber',
  'vorhand',
  'amZug',
  'stapel',
  'stich',
  'letzterStich',
  'gespielt',
  'augen',
  'stiche',
  'legal',
  'ansagen',
  'runde',
  'runden',
  'punkte',
  'verlauf',
  'ergebnis',
  'pause',
  'weiterOffen',
  'schneiderSchwarz',
  'botSitze',
  'verlassen',
  'fertig',
  'zuschauer',
] as const;
type _listeVollstaendig = Leer<Exclude<keyof BauernskatSicht, (typeof FELDER)[number]>>;
type _listeOhneKarteileichen = Leer<Exclude<(typeof FELDER)[number], keyof BauernskatSicht>>;

describe('Vertrag Bauernskat', () => {
  const gesehen = felderEinerPartie(bauernskat as unknown as Spielmodul, { sitze: 2, runden: 2 });

  it('liefert jedes Feld, das der Tisch liest', () => {
    expect(fehlendeFelder(FELDER, gesehen.oben)).toEqual([]);
  });

  it('spielt eine Partie tatsächlich, statt nur den Anfang zu zeigen', () => {
    expect(gesehen.schritte).toBeGreaterThan(0);
  });

  it('Ansage und Karte tragen die Felder, die der Tisch zurückschickt', () => {
    let partie = bauernskat.createParty({ config: STANDARD_REGELN, seats: 2, rounds: 2, seed: 7 });
    const vorhand = bauernskat.currentActor(partie)!;
    const ansagen = bauernskat.legalActions(partie, vorhand) as unknown as BauernskatZug[];
    expect(ansagen.map((z) => (z.type === 'ansage' ? z.spiel : null))).toEqual(['C', 'S', 'H', 'D', 'grand']);
    partie = bauernskat.act(partie, vorhand, ansagen[0] as never);
    const karten = bauernskat.legalActions(partie, vorhand) as unknown as BauernskatZug[];
    expect(karten.length).toBe(8);
    for (const z of karten) expect(z.type === 'karte' && typeof z.karte === 'number').toBe(true);
  });
});
