// @vitest-environment node
import { type TabroAktion, type TabroSicht as ModulSicht, tabro } from '@brauweg/game-tabro';
import { describe, expect, it } from 'vitest';

import type { TabroSicht, TabroZug } from '../minispiele/tabro/sicht';
import { type Beweglich, type Leer, type PasstAuf, type Spielmodul, fehlendeFelder, felderEinerPartie } from './vertrag';

/* Vertrag zwischen dem Tisch von Tabro und dem Modul (27.12.2026). */

type EchteSicht = Beweglich<ModulSicht>;
type _sichtPasst = PasstAuf<TabroSicht, EchteSicht>;
type _keinFeldNurImClient = Leer<Exclude<keyof TabroSicht, keyof EchteSicht>>;
type _zugPasst = PasstAuf<TabroZug, Beweglich<TabroAktion>>;

const FELDER = [
  'ich', 'sitze', 'phase', 'runde', 'runden', 'zug', 'teams', 'punkte', 'amTeam', 'erklaerer', 'rolle', 'leiter',
  'karteNr', 'karte', 'weiterFrei', 'zugPunkte', 'letzte', 'letzterZug', 'zuWenige', 'botSitze', 'ausgestiegen',
  'sieger', 'fertig',
] as const;
type _listeVollstaendig = Leer<Exclude<keyof TabroSicht, (typeof FELDER)[number]>>;

describe('Vertrag Tabro', () => {
  it('liefert jedes Feld, das der Tisch liest', () => {
    const gesehen = felderEinerPartie(tabro as unknown as Spielmodul, { sitze: 4, runden: 2 });
    expect(fehlendeFelder(FELDER, gesehen.oben)).toEqual([]);
    expect(gesehen.schritte).toBeGreaterThan(0);
  });

  it('nennt Erraten, Weiter und Summer mit der Kartennummer aus der Sicht', () => {
    let p = tabro.createParty({ config: {}, seats: 4, rounds: 1, seed: 7 });
    for (let i = 0; i < 2; i++) p = tabro.act(p, tabro.currentActor(p)!, { art: 'los' });
    const erklaerer = p.erklaerer!;
    const karte = tabro.viewFor(p, erklaerer).karteNr;
    expect(tabro.legalActions(p, erklaerer)).toEqual([{ art: 'erraten', karte }, { art: 'weiter', karte }]);
    const waechter = p.teams.findIndex((team) => team !== p.amTeam);
    expect(tabro.legalActions(p, waechter)).toEqual([{ art: 'verboten', karte }]);
  });
});
