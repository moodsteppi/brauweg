// @vitest-environment node
import {
  type Aktion as ModulZug,
  type MauMauSicht as ModulSicht,
  maumau,
  STANDARD_REGELN,
} from '@brauweg/game-maumau';
import { describe, expect, it } from 'vitest';

import type { MauMauSicht, MauMauZug } from '../minispiele/maumau/sicht';
import {
  type Beweglich,
  type Leer,
  type PasstAuf,
  type Spielmodul,
  fehlendeFelder,
  felderEinerPartie,
} from './vertrag';

/*
 * Vertrag zwischen der Client-Sicht von Mau-Mau und dem Modul.
 *
 * Der Tisch liest Hand, Ablage, Wunsch und die erlaubten Karten Feld für
 * Feld und schickt Karte, Ziehen und Passen als Eintrag aus `legalActions`
 * zurück. Ein umbenanntes Feld machte die Hand leer oder jeden Tipp
 * wirkungslos — beides still.
 */

type EchteSicht = Beweglich<ModulSicht>;
type _sichtPasst = PasstAuf<MauMauSicht, EchteSicht>;
type _keinFeldNurImClient = Leer<Exclude<keyof MauMauSicht, keyof EchteSicht>>;
type _zugPasst = PasstAuf<MauMauZug, Beweglich<ModulZug>>;

const FELDER = [
  'ich',
  'sitze',
  'hand',
  'anzahl',
  'oben',
  'wunsch',
  'ziehen',
  'aussetzen',
  'richtung',
  'stapel',
  'geber',
  'amZug',
  'legal',
  'kannZiehen',
  'kannPassen',
  'kannAussetzen',
  'mauFaellig',
  'gezogen',
  'letzterZug',
  'runde',
  'runden',
  'punkte',
  'verlauf',
  'ergebnis',
  'pause',
  'weiterOffen',
  'regeln',
  'botSitze',
  'verlassen',
  'fertig',
  'zuschauer',
] as const;
type _listeVollstaendig = Leer<Exclude<keyof MauMauSicht, (typeof FELDER)[number]>>;
type _listeOhneKarteileichen = Leer<Exclude<(typeof FELDER)[number], keyof MauMauSicht>>;

describe('Vertrag Mau-Mau', () => {
  const gesehen = felderEinerPartie(maumau as unknown as Spielmodul, { sitze: 3, runden: 2 });

  it('liefert jedes Feld, das der Tisch liest', () => {
    // `wunsch`, `gezogen`, `letzterZug` und `ergebnis` sind oft null; der
    // Vertrag prüft nur, dass sie als Feld überhaupt kommen.
    expect(fehlendeFelder(FELDER, gesehen.oben)).toEqual([]);
  });

  it('spielt eine Partie tatsächlich, statt nur den Anfang zu zeigen', () => {
    expect(gesehen.schritte).toBeGreaterThan(0);
  });

  it('Karte und Ziehen tragen die Felder, die der Tisch zurückschickt', () => {
    const partie = maumau.createParty({ config: STANDARD_REGELN, seats: 3, rounds: 1, seed: 7 });
    const sitz = maumau.currentActor(partie)!;
    const zuege = maumau.legalActions(partie, sitz) as unknown as MauMauZug[];
    expect(zuege.some((z) => z.type === 'ziehen')).toBe(true);
    for (const z of zuege) if (z.type === 'karte') expect(typeof z.karte).toBe('number');
  });
});
