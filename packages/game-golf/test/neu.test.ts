import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  BAHNEN_KATALOG,
  KURSE,
  LOECHER_MAX,
  LOECHER_MIN,
  NEUE_BAHNEN,
  NEUE_KURSE,
  type GolfAktion,
  RegelverstossError,
  bahnsatzVon,
  golf,
  neuerKursMitKennung,
  varianteFuer,
  waehleBahnen,
} from '../src/index.js';

/*
 * Golf neu (seit dem 28.11.2026): drei neue Kurse als Spielarten hinter dem
 * Schalter `?golf=neu`. Was das Modul dafuer allein verantwortet:
 *
 *   - Die neuen Bahnen stehen in einer EIGENEN Liste. Kein Tisch des alten
 *     Golfs zieht je eine — auf einem Geraet ohne Schalter gaebe es dafuer
 *     weder Geometrie noch Physik.
 *   - Die Spielarten der neuen Kurse stehen hinter den alten, tragen ihr
 *     Kennzeichen, und die erste Spielart (die Vorgabe fuer Quick-Play)
 *     bleibt, was sie war.
 *   - Ein neuer Tisch spielt genau die sechs Bahnen seines Kurses.
 */

const SAATEN = [1, 7, 99, 4711, 20261128];

function zug(takt: number, extra: Record<string, unknown> = {}): GolfAktion {
  return { art: 'zug', zug: { takt, nr: takt, rx: 0, ry: -1, kraft: 0.5, ...extra } } as GolfAktion;
}

// ---------------------------------------------------------------------------
// Daten
// ---------------------------------------------------------------------------

test('neue Kurse: burghof, piratenbucht, eisberg, wolkeninseln, vulkangipfel — je sechs Bahnen mit der Kennung neu-<kurs>-<nr>-<name>', () => {
  assert.deepEqual(
    NEUE_KURSE.map((k) => k.kennung),
    ['burghof', 'piratenbucht', 'eisberg', 'wolkeninseln', 'vulkangipfel'],
  );
  for (const kurs of NEUE_KURSE) {
    assert.equal(kurs.bahnen.length, 6, kurs.kennung);
    assert.ok(kurs.name.length > 0 && kurs.name.length <= 24, kurs.name);
    assert.ok(kurs.beschreibung.length > 0, kurs.kennung);
    kurs.bahnen.forEach((id, i) => {
      assert.match(id, new RegExp(`^neu-${kurs.kennung}-${i + 1}-[a-z]+$`), id);
    });
    assert.ok(kurs.bahnen.length >= LOECHER_MIN && kurs.bahnen.length <= LOECHER_MAX);
  }
});

test('neue Bahnen: jede Kurs-Bahn steht mit ihrer Stufe in NEUE_BAHNEN, und umgekehrt', () => {
  const stufe = new Map(NEUE_BAHNEN.map((b) => [b.id, b.schwierigkeit]));
  assert.equal(stufe.size, NEUE_BAHNEN.length, 'Kennung doppelt');
  assert.equal(NEUE_BAHNEN.length, 30);
  const inKursen = NEUE_KURSE.flatMap((k) => k.bahnen);
  assert.deepEqual([...inKursen].sort(), [...stufe.keys()].sort());
  // Nach Kennung geordnet, wie der alte Katalog.
  assert.deepEqual(
    NEUE_BAHNEN.map((b) => b.id),
    [...NEUE_BAHNEN.map((b) => b.id)].sort(),
  );
  // Je Kurs von leicht nach knifflig — ein Kurs endet nicht auf seiner Einstiegsbahn.
  for (const kurs of NEUE_KURSE) {
    const stufen = kurs.bahnen.map((id) => stufe.get(id)!);
    assert.deepEqual(stufen, [...stufen].sort((a, b) => a - b), kurs.kennung);
  }
});

test('der alte Katalog und die alten Kurse kennen keine neue Bahn', () => {
  assert.equal(BAHNEN_KATALOG.filter((b) => b.id.startsWith('neu-')).length, 0);
  assert.equal(BAHNEN_KATALOG.length, 60);
  for (const kurs of KURSE) {
    assert.equal(neuerKursMitKennung(kurs.kennung), undefined, kurs.kennung);
    assert.equal(kurs.bahnen.filter((id) => id.startsWith('neu-')).length, 0, kurs.kennung);
  }
  // Auch die Lobby des alten Golfs sieht sie nicht — sie zeigt jeden Eintrag aus `kurse`.
  const daten = golf.lobbyDaten!() as { kurse: { kennung: string }[]; neueKurse: { kennung: string }[] };
  assert.deepEqual(
    daten.kurse.map((k) => k.kennung),
    KURSE.map((k) => k.kennung),
  );
  assert.deepEqual(
    daten.neueKurse.map((k) => k.kennung),
    NEUE_KURSE.map((k) => k.kennung),
  );
});

// ---------------------------------------------------------------------------
// Bahnwahl
// ---------------------------------------------------------------------------

test('ohne Wahl, mit Filter und mit altem Kurs zieht kein Tisch je eine neue Bahn', () => {
  const regelsaetze = [
    undefined,
    {},
    { modus: 'fun' as const },
    { filter: { schwierigkeit: [1, 2] } },
    { filter: { thema: 'wasser' } },
    ...KURSE.map((k) => ({ kurs: k.kennung })),
  ];
  for (const saat of SAATEN) {
    for (const loecher of [2, 6, 9, 15]) {
      for (const regeln of regelsaetze) {
        const folge = waehleBahnen(saat, loecher, BAHNEN_KATALOG, regeln);
        assert.equal(folge.filter((id) => id.startsWith('neu-')).length, 0, JSON.stringify(regeln));
      }
    }
  }
});

test('ein neuer Kurs spielt genau seine sechs Bahnen, in seiner Reihenfolge, bei jeder Saat', () => {
  for (const kurs of NEUE_KURSE) {
    for (const saat of SAATEN) {
      const partie = golf.createParty({
        config: { kurs: kurs.kennung, bahnsatz: 'neu', modus: 'fun' },
        seats: 4,
        rounds: 6,
        seed: saat,
      });
      assert.deepEqual(golf.viewFor(partie, 0).bahnen, kurs.bahnen);
    }
    // Weniger Loecher: ausgeduennt, Einstieg und Finale bleiben.
    const kurz = waehleBahnen(1, 3, BAHNEN_KATALOG, { kurs: kurs.kennung });
    assert.equal(kurz.length, 3);
    assert.equal(kurz[0], kurs.bahnen[0]);
    assert.equal(kurz[2], kurs.bahnen[5]);
  }
});

// ---------------------------------------------------------------------------
// Regelsatz und Sicht
// ---------------------------------------------------------------------------

test('validateConfig: neuer Kurs mit und ohne Kennzeichen, aber kein Kennzeichen ohne neuen Kurs', () => {
  const fehler = (config: unknown) => golf.validateConfig(config, 4, 6).filter((p) => p.severity === 'error');
  assert.deepEqual(fehler({ kurs: 'burghof', bahnsatz: 'neu', modus: 'fun', variante: 'burghof' }), []);
  assert.deepEqual(fehler({ kurs: 'eisberg' }), []);
  assert.equal(fehler({ kurs: 'anfaengerrunde', bahnsatz: 'neu' }).length, 1);
  assert.equal(fehler({ bahnsatz: 'neu' }).length, 1);
  assert.equal(fehler({ kurs: 'burghof', bahnsatz: 'alt' }).length, 1);
  assert.equal(fehler({ kurs: 'burghof', bahnsatz: 7 }).length, 1);
  assert.equal(fehler({ kurs: 'gibtsnicht' }).length, 1);
  // Wirft nie, auch nicht bei Unsinn.
  for (const unsinn of [null, 7, 'x', [], { bahnsatz: null }, { kurs: {}, bahnsatz: [] }]) {
    assert.doesNotThrow(() => golf.validateConfig(unsinn, 4, 6));
  }
});

test('die Sicht sagt, ob der Tisch einen neuen Kurs spielt', () => {
  const sicht = (config: unknown) =>
    golf.viewFor(golf.createParty({ config: config as never, seats: 2, rounds: 6, seed: 3 }), 0);
  assert.equal(sicht({}).bahnsatz, 'alt');
  assert.equal(sicht({ kurs: 'profi' }).bahnsatz, 'alt');
  assert.equal(sicht({ kurs: 'burghof', bahnsatz: 'neu' }).bahnsatz, 'neu');
  // Entscheidend ist der Kurs, nicht das Kennzeichen.
  assert.equal(sicht({ kurs: 'piratenbucht' }).bahnsatz, 'neu');
  assert.equal(bahnsatzVon(null), 'alt');
  assert.equal(bahnsatzVon({ kurs: 7 }), 'alt');
  assert.equal(varianteFuer({ kurs: 'eisberg' }), 'Eisberg');
});

test('ein Schnappschuss eines neuen Tisches laedt mit denselben Bahnen', () => {
  const partie = golf.createParty({ config: { kurs: 'eisberg', bahnsatz: 'neu', modus: 'fun' }, seats: 3, rounds: 6, seed: 11 });
  const geladen = golf.deserialize(JSON.parse(JSON.stringify(golf.serialize(partie))));
  assert.deepEqual(golf.viewFor(geladen, 0), golf.viewFor(partie, 0));
});

// ---------------------------------------------------------------------------
// Spielarten
// ---------------------------------------------------------------------------

test('Spielarten: die neuen zuerst mit Kennzeichen, die alten dahinter und unveraendert', () => {
  const arten = golf.meta.spielarten!;
  assert.equal(arten.length, KURSE.length + NEUE_KURSE.length);
  // Seit dem 29.11.2026 ist Golf neu das normale Golf: Die Vorgabe fuer
  // Quick-Play ohne Wahl ist der erste neue Kurs, nicht mehr die Anfaengerrunde.
  assert.equal(arten[0]!.id, NEUE_KURSE[0]!.kennung);
  KURSE.forEach((kurs, i) => {
    const art = arten[NEUE_KURSE.length + i]!;
    assert.equal(art.id, kurs.kennung);
    assert.deepEqual(art.config, { kurs: kurs.kennung, variante: kurs.kennung });
    assert.equal(art.runden, kurs.bahnen.length);
    assert.equal(art.neu, undefined, `${art.id} ist keine neue Spielart`);
  });
  NEUE_KURSE.forEach((kurs, i) => {
    const art = arten[i]!;
    assert.equal(art.id, kurs.kennung);
    assert.equal(art.neu, true);
    assert.deepEqual(art.config, { kurs: kurs.kennung, bahnsatz: 'neu', modus: 'fun', variante: kurs.kennung });
    assert.equal(art.runden, 6);
    assert.deepEqual(
      golf.validateConfig(art.config, 4, 6).filter((p) => p.severity === 'error'),
      [],
    );
  });
  // Eigene Kennung, also eigener Topf in der Suche — keine doppelt.
  assert.equal(new Set(arten.map((a) => a.id)).size, arten.length);
});

// ---------------------------------------------------------------------------
// Einsetzen
// ---------------------------------------------------------------------------

test('an einem neuen Tisch im Fun-Modus nimmt das Modul den Zug zum Einsetzen an', () => {
  let p = golf.createParty({ config: { kurs: 'burghof', bahnsatz: 'neu', modus: 'fun' }, seats: 2, rounds: 6, seed: 5 });
  p = golf.act(p, 0, zug(10));
  // Einsetzen ist der vorhandene Zug `ausloesen` — auch zwischen zwei Schlaegen, ohne dass der Ball liegt.
  p = golf.act(p, 0, zug(12, { art: 'ausloesen' }));
  p = golf.act(p, 1, zug(12, { art: 'ausloesen', rx: 1, ry: 0, kraft: 1 }));
  assert.deepEqual(
    golf.viewFor(p, 0).zuege.map((z) => `${z.sitz}:${z.art ?? 'schlag'}`),
    ['0:schlag', '0:ausloesen', '1:ausloesen'],
  );
  // Form und Reihenfolge prueft es wie bei jedem Zug.
  assert.throws(() => golf.act(p, 0, zug(12, { art: 'ausloesen' })), RegelverstossError);
  assert.throws(() => golf.act(p, 0, zug(30, { art: 'einsetzen' })), RegelverstossError);
});

test('klassisch gibt es an einem neuen Tisch nichts einzusetzen', () => {
  const p = golf.createParty({ config: { kurs: 'burghof', bahnsatz: 'neu' }, seats: 2, rounds: 6, seed: 5 });
  assert.throws(() => golf.act(p, 0, zug(5, { art: 'ausloesen' })), RegelverstossError);
});

test('die Protokollversion bleibt 10: das alte Golf rechnet unveraendert', () => {
  assert.equal(golf.protocolVersion, 10);
});
