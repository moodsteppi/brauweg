import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { filler } from '../src/adapter.js';
import { DEFAULT_REGELN, FARBEN_HOECHSTENS, FARBEN_JE_SPIELART } from '../src/regeln.js';

function partie() {
  return filler.createParty({
    config: DEFAULT_REGELN,
    seats: 2,
    rounds: 1,
    seed: 42,
    // Gerade letzte Ziffer: Sitz 0 faengt an (siehe den Losentest unten).
    seedHex: 'deadbeefcafebabe0123456789abcdee',
  });
}

describe('Adapter', () => {
  it('meldet sich als spielbares Zweierspiel', () => {
    assert.equal(filler.meta.id, 'filler');
    assert.equal(filler.meta.availability, 'playable');
    assert.deepEqual(filler.meta.seatCounts, [2]);
    assert.equal(filler.meta.xpBasisZaehltKarten, false);
  });

  it('nimmt den Vorgabe-Regelsatz an', () => {
    assert.deepEqual(filler.validateConfig(DEFAULT_REGELN, 2, 1), []);
  });

  it('weist Unsinn im Regelsatz ab', () => {
    assert.ok(filler.validateConfig(null, 2, 1).length > 0);
    assert.ok(filler.validateConfig({ spalten: 8 }, 2, 1).length > 0);
    assert.ok(filler.validateConfig({ ...DEFAULT_REGELN, farben: 99 }, 2, 1).length > 0);
    // Drei Sitze: nicht vorgesehen, und mit sechs Farben blieben nur drei.
    assert.ok(filler.validateConfig(DEFAULT_REGELN, 3, 1).length > 0);
  });

  describe('Farbzahl', () => {
    const tisch = (config: object) =>
      filler.createParty({ config: config as typeof DEFAULT_REGELN, seats: 2, rounds: 1, seed: 7 });

    it('kommt aus der Spielart, wenn der Regelsatz keine nennt', () => {
      // Genau so macht der Bildschirm einen Tisch auf: Vorgabe plus Spielart.
      assert.equal(DEFAULT_REGELN.farben, undefined);
      for (const variante of ['nebel', 'klar', 'build', 'extreme'] as const) {
        const config = { ...DEFAULT_REGELN, variante };
        assert.deepEqual(filler.validateConfig(config, 2, 1), []);
        assert.equal(tisch(config).regeln.farben, FARBEN_JE_SPIELART[variante]);
      }
      assert.equal(FARBEN_JE_SPIELART.extreme, 7);
    });

    it('nimmt eine ausdrueckliche Zahl ernst — ein alter Tisch behaelt seine', () => {
      const config = { ...DEFAULT_REGELN, variante: 'extreme', farben: 6 };
      assert.deepEqual(filler.validateConfig(config, 2, 1), []);
      assert.equal(tisch(config).regeln.farben, 6);
    });

    it('schreibt die Tabelle je Spielart nicht in die Partie', () => {
      assert.equal('farbenJeSpielart' in tisch(DEFAULT_REGELN).regeln, false);
    });

    it('laesst nicht mehr Farben zu, als der Bildschirm zeichnen kann', () => {
      const zuViele = FARBEN_HOECHSTENS + 1;
      assert.ok(filler.validateConfig({ ...DEFAULT_REGELN, farben: zuViele }, 2, 1).length > 0);
      assert.ok(
        filler.validateConfig(
          { ...DEFAULT_REGELN, farbenJeSpielart: { ...FARBEN_JE_SPIELART, klar: zuViele } },
          2,
          1,
        ).length > 0,
      );
      assert.ok(
        filler.validateConfig({ ...DEFAULT_REGELN, farbenJeSpielart: 'viele' }, 2, 1).length > 0,
      );
    });
  });

  it('kennt den Sitz am Zug und seine Zuege', () => {
    const p = partie();
    assert.equal(filler.currentActor(p), 0);
    assert.equal(filler.legalActions(p, 0).length, FARBEN_JE_SPIELART.nebel - 2);
    assert.equal(filler.legalActions(p, 1).length, 0);
    assert.equal(filler.isFinished(p), false);
  });

  it('lost zu zweit, wer anfaengt — der andere bekommt den Ausgleich (07.12.2026)', () => {
    const mit = (hex: string) =>
      filler.createParty({ config: { ...DEFAULT_REGELN, variante: 'build' }, seats: 2, rounds: 1, seed: 1, seedHex: hex });
    const null_ = mit('deadbeefcafebabe0123456789abcdee');
    const eins = mit('deadbeefcafebabe0123456789abcdef');
    assert.equal(filler.currentActor(null_), 0);
    assert.equal(filler.currentActor(eins), 1);
    // Ausgleich (Build: eine Mauer mehr ueber den Startstern) beim Nachziehenden.
    assert.ok(null_.barrierenUebrig[1]! > null_.barrierenUebrig[0]!);
    assert.ok(eins.barrierenUebrig[0]! > eins.barrierenUebrig[1]!);
    assert.equal(eins.nachziehender, 0);
    assert.equal('nachziehender' in null_, false);
    // Ueber viele Saaten faengt jeder Sitz mal an.
    const anfaenger = new Set(
      Array.from({ length: 16 }, (_, i) => filler.currentActor(mit(`deadbeefcafebabe0123456789abcde${i.toString(16)}`))),
    );
    assert.deepEqual([...anfaenger].sort(), [0, 1]);
  });

  it('ueberlebt Speichern und Laden', () => {
    const p = filler.act(partie(), 0, filler.legalActions(partie(), 0)[0]!);
    const roh = JSON.parse(JSON.stringify(filler.serialize(p)));
    assert.deepEqual(filler.deserialize(roh), p);
  });

  it('weist einen Snapshot aus einer anderen Fassung ab', () => {
    assert.throws(() => filler.deserialize({ v: 99 }));
  });

  it('ruestet einen Snapshot der Fassung 1 auf die Nebel-Spielart nach', () => {
    // Ein Deploy darf keine laufende Partie brechen. Fassung 1 kannte nur den
    // Nebel, die Nachruestung ist deshalb kein Raten.
    const p = partie();
    const alt = { v: 1, ...p, regeln: { spalten: 8, zeilen: 7, farben: 6 } };
    const zurueck = filler.deserialize(JSON.parse(JSON.stringify(alt)));
    assert.equal((zurueck as { regeln: { variante: string } }).regeln.variante, 'nebel');
  });

  it('nimmt beide Spielarten im Regelsatz an und weist Unsinn ab', () => {
    assert.deepEqual(filler.validateConfig({ ...DEFAULT_REGELN, variante: 'klar' }, 2, 1), []);
    assert.ok(filler.validateConfig({ ...DEFAULT_REGELN, variante: 'halbnebel' }, 2, 1).length > 0);
    // Ohne Feld: ein Tisch von vor dem 31. August. Der bleibt gueltig.
    const { variante, ...ohne } = DEFAULT_REGELN;
    assert.deepEqual(filler.validateConfig(ohne, 2, 1), []);
  });

  it('liefert Platzierungen und markiert Aussteiger', () => {
    const p = filler.markLeft(partie(), 1);
    const stand = filler.standings(p);
    assert.equal(stand.length, 2);
    assert.equal(stand.find((s) => s.seat === 1)?.left, true);
  });

  it('laesst den Bot nicht auf die Zuschauersicht', () => {
    assert.throws(() => filler.botAction(filler.spectatorView(partie())));
  });

  it('spielt gegen sich selbst bis zum Schluss', () => {
    let p = partie();
    let schritte = 0;
    while (!filler.isFinished(p) && schritte < 500) {
      const sitz = filler.currentActor(p)!;
      p = filler.act(p, sitz, filler.botAction(filler.viewFor(p, sitz)));
      schritte++;
    }
    assert.equal(filler.isFinished(p), true);
    /*
     * Gleich der Brettgroesse nur zusammen mit den neutralen Restfeldern:
     * Seit dem 06.12.2026 endet die Partie, sobald der Sieg feststeht, und
     * umkaempfte Felder bleiben liegen (`autoEndeNeutral`).
     */
    const xp = filler.xpBasis!(p);
    assert.equal(
      (xp[0] ?? 0) + (xp[1] ?? 0) + (p.autoEndeNeutral?.length ?? 0),
      DEFAULT_REGELN.spalten * DEFAULT_REGELN.zeilen,
    );
  });
});
