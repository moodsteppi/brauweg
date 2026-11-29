import { BAHNEN_KATALOG, NEUE_BAHNEN, NEUE_KURSE, golf } from '@brauweg/game-golf';
import { describe, expect, it } from 'vitest';

import type { Karte } from '../minispiele/golf/karte';
import { KARTEN } from '../minispiele/golf/karten';

/*
 * Vertrag zwischen den NEUEN Bahnen des Moduls (`NEUE_BAHNEN`, `NEUE_KURSE`
 * in packages/game-golf) und ihren Geometrien im Client
 * (`minispiele/golf/karten/neu/`, eine Datei je Bahn mit `export const bahn`
 * — wie die alten Bahnen eine Ebene höher).
 *
 * Golf neu entsteht in Paketen: Das Modul nennt die 18 Kennungen schon,
 * die Geometrien baut Paket D. Solange eine fehlt, zeigt ein Tisch dieses
 * Kurses „Neue Bahnen — bitte neu laden" (so ist es gewollt, die Kurse
 * liegen hinter dem Schalter `?golf=neu`). Damit das nicht vergessen wird,
 * führt dieser Vertrag die Liste der fehlenden mit:
 *
 *   **Paket D: Wer eine Bahn baut, streicht ihre Kennung aus
 *   `NOCH_OHNE_GEOMETRIE`.** Der Test wird rot, sobald eine Geometrie da ist,
 *   die noch in der Liste steht — und umgekehrt, wenn eine fehlt, die nicht
 *   mehr drinsteht. Ist die Liste leer, sind die drei Kurse vollständig.
 */

/** Kennungen aus `NEUE_BAHNEN`, zu denen es im Client noch keine Geometrie gibt. */
const NOCH_OHNE_GEOMETRIE: readonly string[] = [
  'neu-burghof-1-burgtor',
  'neu-burghof-2-zugbruecke',
  'neu-burghof-3-wehrgang',
  'neu-burghof-4-burggraben',
  'neu-burghof-5-turmtreppe',
  'neu-burghof-6-thronsaal',
  'neu-eisberg-1-eisscholle',
  'neu-eisberg-2-iglu',
  'neu-eisberg-3-gletscherspalte',
  'neu-eisberg-4-schanze',
  'neu-eisberg-5-kolonie',
  'neu-eisberg-6-gipfel',
  'neu-piratenbucht-1-strand',
  'neu-piratenbucht-2-steg',
  'neu-piratenbucht-3-fasslager',
  'neu-piratenbucht-4-wrack',
  'neu-piratenbucht-5-kanonendeck',
  'neu-piratenbucht-6-schatzinsel',
];

// Leer, solange es den Ordner nicht gibt — `import.meta.glob` stört das nicht.
const dateien = import.meta.glob<{ bahn?: Karte }>(
  ['../minispiele/golf/karten/neu/*.ts', '!../minispiele/golf/karten/neu/*.test.ts', '!../minispiele/golf/karten/neu/index.ts'],
  { eager: true },
);
const geometrien: Karte[] = Object.keys(dateien)
  .sort()
  .map((datei) => dateien[datei].bahn)
  .filter((bahn): bahn is Karte => bahn !== undefined);

describe('Vertrag Golf neu', () => {
  const imModul = new Map(NEUE_BAHNEN.map((b) => [b.id, b.schwierigkeit]));

  it('jede Geometrie unter karten/neu steht im Modul — mit derselben Schwierigkeit und ihrem Kurs', () => {
    for (const karte of geometrien) {
      expect(imModul.has(karte.id), `${karte.id} steht nicht in NEUE_BAHNEN`).toBe(true);
      expect(karte.schwierigkeit, karte.id).toBe(imModul.get(karte.id));
      const kurs = NEUE_KURSE.find((k) => k.bahnen.includes(karte.id));
      expect(karte.kurs, karte.id).toBe(kurs?.kennung);
    }
    expect(new Set(geometrien.map((k) => k.id)).size).toBe(geometrien.length);
  });

  it('was noch fehlt, steht in NOCH_OHNE_GEOMETRIE — genau das, nicht mehr und nicht weniger', () => {
    const vorhanden = new Set(geometrien.map((k) => k.id));
    const fehlend = NEUE_BAHNEN.map((b) => b.id).filter((id) => !vorhanden.has(id));
    expect([...NOCH_OHNE_GEOMETRIE].sort()).toEqual(fehlend.sort());
  });

  it('alt und neu bleiben getrennt: keine neue Kennung im alten Katalog, auf keiner Seite', () => {
    expect(KARTEN.filter((k) => k.id.startsWith('neu-')).map((k) => k.id)).toEqual([]);
    expect(BAHNEN_KATALOG.filter((b) => b.id.startsWith('neu-')).map((b) => b.id)).toEqual([]);
    expect(NEUE_BAHNEN.every((b) => b.id.startsWith('neu-'))).toBe(true);
    // Keine alte Bahn führt Höhenteile oder Kisten: An ihnen rechnet die Physik den alten Weg.
    expect(KARTEN.filter((k) => k.hoehen !== undefined || k.kisten !== undefined).map((k) => k.id)).toEqual([]);
  });

  it('ein Tisch eines neuen Kurses nennt genau dessen Bahnen und sagt, dass er neu ist', () => {
    for (const kurs of NEUE_KURSE) {
      const art = golf.meta.spielarten!.find((a) => a.id === kurs.kennung);
      expect(art, kurs.kennung).toBeDefined();
      // Das Kennzeichen, an dem der Client die Spielart erkennt: `bahnsatz` in der config.
      expect((art!.config as { bahnsatz?: string }).bahnsatz).toBe('neu');
      const sicht = golf.viewFor(golf.createParty({ config: art!.config as never, seats: 4, rounds: art!.runden ?? 6, seed: 4711 }), 0);
      expect(sicht.bahnsatz).toBe('neu');
      expect(sicht.modus).toBe('fun');
      expect(sicht.bahnen).toEqual(kurs.bahnen);
    }
  });

  it('die alten Spielarten tragen das Kennzeichen nicht, und ihre Tische sind alt', () => {
    const alte = golf.meta.spielarten!.filter((a) => !NEUE_KURSE.some((k) => k.kennung === a.id));
    expect(alte.length).toBe(7);
    for (const art of alte) {
      expect((art.config as { bahnsatz?: string }).bahnsatz).toBeUndefined();
      const sicht = golf.viewFor(golf.createParty({ config: art.config as never, seats: 2, rounds: art.runden ?? 6, seed: 1 }), 0);
      expect(sicht.bahnsatz).toBe('alt');
      for (const id of sicht.bahnen) expect(KARTEN.some((k) => k.id === id), id).toBe(true);
    }
  });
});
