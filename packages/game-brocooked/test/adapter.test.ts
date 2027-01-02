/**
 * Proben fuer die Naht zur Plattform.
 *
 * Wichtig sind die drei Abweichungen vom Kartenspiel-Normalfall (kein
 * Zugrecht, keine Aktionsliste, gemeinsames Ergebnis) und der Ausschnitt der
 * Sicht: Ein falsch gerechneter `abIndex` laesst zwei Geraete still
 * auseinanderlaufen — am Bildschirm sieht man das erst Runden spaeter.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { brocooked } from '../src/adapter.js';
import { BERICHTIGUNG_MS, DEFAULT_REGELN, STILLSTAND_MS, TAKT_MS } from '../src/regeln.js';
import type { BroCookedPartie } from '../src/partie.js';

function neu(sitze = 2, runden = 2): BroCookedPartie {
  return brocooked.createParty({
    config: DEFAULT_REGELN,
    seats: sitze,
    rounds: runden,
    seed: 11,
    botSeats: [],
  });
}

describe('meta und Regelpruefung', () => {
  it('nennt sich brocooked und ist spielbar', () => {
    assert.equal(brocooked.meta.id, 'brocooked');
    assert.equal(brocooked.meta.availability, 'playable');
    assert.deepEqual([...brocooked.meta.seatCounts], [1, 2, 3, 4]);
  });

  it('meldet unbrauchbare Sitzzahlen, Rundenzahlen und Regelsaetze', () => {
    assert.equal(brocooked.validateConfig(DEFAULT_REGELN, 2, 2).length, 0);
    assert.ok(brocooked.validateConfig(DEFAULT_REGELN, 9, 2).some((p) => p.path === 'seats'));
    assert.ok(brocooked.validateConfig(DEFAULT_REGELN, 2, 0).some((p) => p.path === 'rounds'));
    assert.ok(brocooked.validateConfig('kaese', 2, 2).some((p) => p.path === 'config'));
    assert.ok(
      brocooked
        .validateConfig({ kuechen: [], rundeTakte: 2400 }, 2, 2)
        .some((p) => p.messageKey === 'brocooked.kuechenLeer'),
    );
  });
});

describe('Plattform-Naht', () => {
  it('hat nie jemanden am Zug und nie eine Aktionsliste', () => {
    const p = neu();
    assert.equal(brocooked.currentActor(p), null);
    assert.deepEqual(brocooked.legalActions(p, 0), []);
  });

  it('haelt eine Stillstandsgrenze, bis der Ausgang steht', () => {
    const p = neu();
    assert.ok((brocooked.interludeMs?.(p) ?? 0) > 0);
    const fertig = brocooked.advanceInterlude?.(p) ?? p;
    assert.notEqual(fertig.ausgang, null);
    assert.equal(brocooked.interludeMs?.(fertig), null);
  });

  it('stellt die Stillstandsgrenze bei jedem Lebenszeichen neu', () => {
    const marke = (p: BroCookedPartie): unknown => brocooked.interludeKey?.(p);
    const p = neu();
    const greift = { art: 'eingabe', eingabe: { takt: 70, nr: 0, art: 'greifen' } } as const;
    const gegriffen = brocooked.act(p, 0, greift);
    const gemeldet = brocooked.act(p, 0, { art: 'ergebnis', meldung: { punkte: 75, sterne: [2, 1], pruef: 'a' } });
    const gegangen = brocooked.markLeft(p, 1);
    assert.equal(new Set([p, gegriffen, gemeldet, gegangen].map(marke)).size, 4);
    assert.equal(marke(brocooked.act(gegriffen, 0, greift)), marke(gegriffen), 'eine doppelte Eingabe ist kein Lebenszeichen');
  });

  describe('wenn nur noch eine Berichtigung fehlt', () => {
    const frist = (p: BroCookedPartie): unknown => brocooked.interludeMs?.(p);
    const greift = { art: 'eingabe', eingabe: { takt: 70, nr: 0, art: 'greifen' } } as const;
    const meldung = (stand: number, punkte: number) =>
      ({ art: 'ergebnis', meldung: { punkte, sterne: [2, 1], pruef: `s${stand}`, stand } }) as const;

    it('wartet der Tisch nur kurz und nimmt dann den neuesten Stand', () => {
      // Sitz 0 ist fertig und im Menue, als die letzte Eingabe von Sitz 1 ankommt.
      let p = brocooked.act(neu(), 0, meldung(0, 75));
      p = brocooked.act(p, 1, greift);
      assert.equal(frist(p), STILLSTAND_MS, 'Sitz 1 hat noch gar nicht gemeldet');
      const vorher = brocooked.interludeKey?.(p);
      p = brocooked.act(p, 1, meldung(1, 90));
      assert.equal(p.ausgang, null);
      assert.equal(frist(p), BERICHTIGUNG_MS);
      assert.notEqual(brocooked.interludeKey?.(p), vorher, 'sonst liefe die alte Frist weiter');
      p = brocooked.advanceInterlude?.(p) ?? p;
      assert.deepEqual(p.ausgang, { punkte: 90, sterne: [2, 1], strittig: false });
    });

    it('gilt das auch, wenn der Letzte geht oder jemand nur mit Bots kocht', () => {
      let p = brocooked.act(neu(), 0, meldung(0, 75));
      p = brocooked.markLeft(brocooked.act(p, 1, greift), 1);
      assert.equal(p.ausgang, null);
      assert.equal(frist(p), BERICHTIGUNG_MS);

      const allein = brocooked.createParty({ config: DEFAULT_REGELN, seats: 2, rounds: 2, seed: 11, botSeats: [1] });
      const fertig = brocooked.act(brocooked.act(allein, 0, greift), 0, meldung(0, 75));
      assert.equal(fertig.ausgang, null);
      assert.equal(frist(fertig), BERICHTIGUNG_MS);
    });
  });

  it('zaehlt ohne jede Meldung nicht als gespielt — sonst waere Weggehen ein Sieg', () => {
    const stillstand = brocooked.advanceInterlude?.(neu()) ?? neu();
    assert.equal(brocooked.isFinished(stillstand), true);
    assert.equal(brocooked.nichtGespielt?.(stillstand), true);
    const alleWeg = brocooked.markLeft(brocooked.markLeft(neu(), 0), 1);
    assert.equal(brocooked.isFinished(alleWeg), true);
    assert.equal(brocooked.nichtGespielt?.(alleWeg), true);
    const gemeldet = brocooked.act(neu(), 0, { art: 'ergebnis', meldung: { punkte: 0, sterne: [0, 0], pruef: 'a' } });
    assert.equal(brocooked.nichtGespielt?.(gemeldet), false);
  });

  it('wertet gemeinsam: alle auf Platz 1, gleiche Punkte', () => {
    let p = neu(3, 1);
    p = brocooked.act(p, 0, { art: 'ergebnis', meldung: { punkte: 75, sterne: [2], pruef: 'a' } });
    p = brocooked.act(p, 1, { art: 'ergebnis', meldung: { punkte: 75, sterne: [2], pruef: 'a' } });
    p = brocooked.act(p, 2, { art: 'ergebnis', meldung: { punkte: 75, sterne: [2], pruef: 'a' } });
    const s = brocooked.standings(p);
    assert.deepEqual(
      s.map((x) => [x.seat, x.place, x.points]),
      [
        [0, 1, 75],
        [1, 1, 75],
        [2, 1, 75],
      ],
    );
  });

  it('gibt bei strittigem Ausgang null Punkte — auseinandergelaufene Geraete fuellen keine Bestenliste', () => {
    let p = neu(2, 1);
    p = brocooked.act(p, 0, { art: 'ergebnis', meldung: { punkte: 75, sterne: [2], pruef: 'a' } });
    p = brocooked.act(p, 1, { art: 'ergebnis', meldung: { punkte: 10, sterne: [0], pruef: 'b' } });
    assert.equal(p.ausgang?.strittig, true);
    assert.ok(brocooked.standings(p).every((s) => s.points === 0));
  });

  it('gibt Erfahrung je Runde, auch strittig', () => {
    let p = neu(2, 3);
    assert.deepEqual(brocooked.xpBasis?.(p), {});
    p = brocooked.advanceInterlude?.(p) ?? p;
    assert.deepEqual(brocooked.xpBasis?.(p), { 0: 36, 1: 36 });
  });
});

describe('Sicht', () => {
  it('liefert den Kopf der Partie und das Taktmass', () => {
    const sicht = brocooked.viewFor(neu(2, 2), 0);
    assert.equal(sicht.saat, 11);
    assert.equal(sicht.sitze, 2);
    assert.equal(sicht.runden, 2);
    assert.equal(sicht.taktMs, TAKT_MS);
    assert.deepEqual([...sicht.kuechen], [...DEFAULT_REGELN.kuechen]);
  });

  it('schneidet ab `seit` zu und nennt die Stelle — sonst laufen Geraete auseinander', () => {
    let p = neu(2, 1);
    for (let i = 0; i < 5; i += 1) {
      p = brocooked.act(p, 0, { art: 'eingabe', eingabe: { takt: i, nr: i, art: 'greifen' } });
    }
    assert.equal(brocooked.viewCursor?.(p), 5);
    const ganz = brocooked.viewFor(p, 0, 0);
    assert.equal(ganz.eingaben.length, 5);
    assert.equal(ganz.abIndex, 0);
    const rest = brocooked.viewFor(p, 0, 3);
    assert.equal(rest.eingaben.length, 2);
    assert.equal(rest.abIndex, 3);
    assert.equal(rest.eingaben[0].nr, 3);
    // Ueber das Ende hinaus fragen gibt nichts zurueck, aber keine Fehlstelle.
    const leer = brocooked.viewFor(p, 0, 99);
    assert.equal(leer.eingaben.length, 0);
    assert.equal(leer.abIndex, 5);
  });

  it('zeigt Zuschauern dasselbe wie Spielenden — die Kueche liegt ohnehin offen', () => {
    const p = neu(2, 1);
    assert.deepEqual(brocooked.spectatorView(p, 0), brocooked.viewFor(p, 0, 0));
  });
});

describe('Schnappschuss', () => {
  it('ueberlebt Serialisieren und Zurueckholen', () => {
    let p = neu(2, 2);
    p = brocooked.act(p, 1, { art: 'eingabe', eingabe: { takt: 4, nr: 0, art: 'werken', an: true } });
    const zurueck = brocooked.deserialize(brocooked.serialize(p));
    assert.deepEqual(zurueck, p);
  });

  it('lehnt einen Schnappschuss aus der Zukunft ab', () => {
    // `serialize` gibt laut Vertrag `unknown` zurueck (die Plattform schreibt
    // es, wie sie mag) — fuer diese Probe genuegt der JSON-Text.
    const roh = JSON.parse(JSON.stringify(brocooked.serialize(neu()))) as { v: number };
    roh.v = 99;
    assert.throws(() => brocooked.deserialize(JSON.stringify(roh)));
  });
});
