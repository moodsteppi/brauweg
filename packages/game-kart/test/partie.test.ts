import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { kart } from '../src/adapter.js';
import { type KartPartie, BEREIT_MS, DEFAULT_REGELN, NACHLAUF_MS, RUNDE_MIN } from '../src/partie.js';

function neu(sitze: number, botSitze: number[] = []): KartPartie {
  return kart.createParty({ config: DEFAULT_REGELN, seats: sitze, rounds: 1, seed: 42, botSeats: botSitze });
}

const runde = (n = 3, je = 60) => ({ zeit: n * je, runden: Array.from({ length: n }, () => je) });

describe('Kart: Start', () => {
  it('geht erst los, wenn alle Menschen bereit sind — Bots zählen nicht', () => {
    let p = neu(4, [2, 3]);
    assert.equal(p.gestartet, false);
    p = kart.act(p, 0, { art: 'bereit' });
    assert.equal(p.gestartet, false);
    p = kart.act(p, 1, { art: 'bereit' });
    assert.equal(p.gestartet, true);
  });

  it('wartet nicht auf einen, der geht, und nach der Schaupause auf niemanden', () => {
    let p = kart.act(neu(3), 0, { art: 'bereit' });
    p = kart.act(p, 1, { art: 'bereit' });
    assert.equal(p.gestartet, false);
    assert.equal(kart.markLeft(p, 2).gestartet, true);
    assert.ok((kart.interludeMs?.(p) ?? 0) > 0);
    assert.equal(kart.advanceInterlude!(p).gestartet, true);
  });

  it('nimmt kein Ziel vor dem Start an', () => {
    assert.throws(() => kart.act(neu(1), 0, { art: 'ziel', ...runde() }));
  });
});

describe('Kart: Ziel', () => {
  const gestartet = (sitze: number, bots: number[] = []) => {
    let p = neu(sitze, bots);
    for (let s = 0; s < sitze; s += 1) if (!bots.includes(s)) p = kart.act(p, s, { art: 'bereit' });
    return p;
  };

  it('prüft die Rundenzeiten', () => {
    const p = gestartet(1);
    assert.throws(() => kart.act(p, 0, { art: 'ziel', zeit: 3 * (RUNDE_MIN - 1), runden: [RUNDE_MIN - 1, RUNDE_MIN - 1, RUNDE_MIN - 1] }), /Rundenzeit/);
    assert.throws(() => kart.act(p, 0, { art: 'ziel', zeit: 120, runden: [60, 60] }), /Rundenzahl/);
    assert.throws(() => kart.act(p, 0, { art: 'ziel', zeit: 100, runden: [60, 60, 60] }), /passen nicht/);
    assert.ok(kart.act(p, 0, { art: 'ziel', ...runde() }).ausgang);
  });

  it('nimmt fremde Ziele nur für Bots an, und die erste Meldung zählt', () => {
    let p = gestartet(3, [2]);
    assert.throws(() => kart.act(p, 0, { art: 'ziel', fuer: 1, ...runde() }), /Nur Bots/);
    p = kart.act(p, 0, { art: 'ziel', fuer: 2, ...runde(3, 50) });
    p = kart.act(p, 1, { art: 'ziel', fuer: 2, ...runde(3, 70) });
    assert.equal(p.ziele[2]!.zeit, 150);
  });

  it('wartet nach den Menschen auf die Bots, höchstens den Nachlauf; nicht angekommene nach der gemeldeten Lage', () => {
    let p = gestartet(4, [2, 3]);
    p = kart.advanceInterlude!(p); // Startfrist vorbei
    const imRennen = kart.interludeKey!(p);
    p = kart.act(p, 1, { art: 'ziel', ...runde(3, 55) });
    assert.equal(p.ausgang, null);
    p = kart.act(p, 0, { art: 'ziel', ...runde(3, 65), rest: [3, 2] });
    // Robin, 11.12.2026: Online heißen Auffüller wie echte Fahrer — das Rennen darf nicht mit dem letzten Menschen enden.
    assert.equal(p.ausgang, null);
    assert.equal(kart.interludeMs?.(p), NACHLAUF_MS);
    assert.notEqual(kart.interludeKey!(p), imRennen, 'der Nachlauf bekommt eine eigene, volle Frist');
    p = kart.advanceInterlude!(p);
    assert.deepEqual(p.ausgang?.folge, [1, 0, 3, 2]);
    const st = kart.standings(p);
    assert.deepEqual(st.map((s) => [s.seat, s.place]), [[1, 1], [0, 2], [3, 3], [2, 4]]);
    assert.ok(st[0]!.points > st[1]!.points);
  });

  it('endet, sobald nach den Menschen auch die Bots im Ziel sind', () => {
    let p = gestartet(3, [1, 2]);
    p = kart.act(p, 0, { art: 'ziel', ...runde(3, 50) });
    p = kart.act(p, 0, { art: 'ziel', fuer: 2, ...runde(3, 52) });
    assert.equal(p.ausgang, null);
    p = kart.act(p, 0, { art: 'ziel', fuer: 1, ...runde(3, 58) });
    assert.deepEqual(p.ausgang?.folge, [0, 2, 1]);
  });

  it('ohne Menschen wartet niemand auf die Bots', () => {
    let p = gestartet(2, [1]);
    p = kart.markLeft(p, 0);
    assert.ok(p.ausgang);
  });

  it('wer aussteigt, landet hinten und hält den Endstand nicht auf', () => {
    let p = gestartet(2);
    p = kart.act(p, 1, { art: 'aufgabe' });
    p = kart.act(p, 0, { art: 'ziel', ...runde() });
    assert.deepEqual(p.ausgang?.folge, [0, 1]);
    assert.equal(kart.standings(p).find((s) => s.seat === 1)?.left, true);
  });

  it('die Startfrist beendet ein schon gestartetes Rennen nicht', () => {
    // Alle waren vor Ablauf der 25 s bereit: Der Ablauf der Frist darf nur sie beenden, nicht das Rennen.
    let p = gestartet(2);
    assert.equal(kart.interludeMs?.(p), BEREIT_MS);
    p = kart.advanceInterlude!(p);
    assert.equal(p.ausgang, null);
    assert.equal(p.gestartet, true);
    assert.equal(kart.interludeMs?.(p), 9.5 * 60_000);
  });

  it('schließt nach der Stillstandspause mit dem ab, was vorliegt', () => {
    let p = gestartet(2);
    p = kart.act(p, 0, { art: 'ziel', ...runde() });
    p = kart.advanceInterlude!(p);
    p = kart.advanceInterlude!(p);
    assert.deepEqual(p.ausgang?.folge, [0, 1]);
    assert.equal(kart.interludeMs?.(p), null);
  });

  it('übersteht Speichern und Laden', () => {
    const p = kart.act(gestartet(2), 0, { art: 'ziel', ...runde() });
    assert.deepEqual(kart.deserialize(JSON.parse(JSON.stringify(kart.serialize(p)))), p);
  });
});

describe('Kart: Regelsatz', () => {
  it('kennt die Burghof-Strecke und 1–5 Runden', () => {
    assert.deepEqual(kart.validateConfig(DEFAULT_REGELN, 4, 1), []);
    assert.ok(kart.validateConfig({ strecke: 'mond' }, 4, 1).length > 0);
    assert.ok(kart.validateConfig({ runden: 9 }, 4, 1).length > 0);
    assert.ok(kart.validateConfig(DEFAULT_REGELN, 9, 1).length > 0);
  });
});

describe('Kart: Cup', () => {
  const cup = (sitze: number, bots: number[] = []): KartPartie =>
    kart.createParty({ config: { ...DEFAULT_REGELN, cup: 'bro' }, seats: sitze, rounds: 1, seed: 7, botSeats: bots });
  const fahre = (p: KartPartie, folge: number[], bots: number[]): KartPartie => {
    for (let s = 0; s < p.sitze; s += 1) if (!bots.includes(s)) p = kart.act(p, s, { art: 'bereit' });
    folge.forEach((s, i) => {
      p = kart.act(p, bots.includes(s) ? folge.find((x) => !bots.includes(x))! : s, { art: 'ziel', fuer: s, ...runde(3, 50 + i) });
    });
    return p;
  };

  it('bietet den Cup als Spielart an und prüft den Namen', () => {
    assert.ok(kart.meta.spielarten?.some((a) => a.id === 'cup-bro'));
    assert.deepEqual(kart.validateConfig({ cup: 'gibtsnicht' }, 4, 1).map((x) => x.path), ['cup']);
  });

  it('fährt vier Rennen, zählt Punkte und wertet zwischendurch', () => {
    const bots = [2, 3];
    let p = cup(4, bots);
    assert.equal(kart.viewFor(p, 0).strecke, 'burghof');
    const saat0 = kart.viewFor(p, 0).saat;
    p = fahre(p, [0, 1, 2, 3], bots);
    assert.equal(p.zwischen, true);
    assert.equal(p.ausgang, null);
    assert.deepEqual(p.cup!.punkte, [15, 12, 10, 9]);
    assert.deepEqual(kart.viewFor(p, 0).cup!.zuletzt, [15, 12, 10, 9]);
    assert.equal(kart.interludeMs?.(p), 20_000);
    const zwischenKey = kart.interludeKey!(p);
    // Weiter, wenn alle Menschen tippen.
    p = kart.act(p, 0, { art: 'weiter' });
    assert.equal(p.zwischen, true);
    p = kart.act(p, 1, { art: 'weiter' });
    assert.equal(p.zwischen, false);
    // Die Fahrzeugwahl des nächsten Rennens hat ihre eigene Frist, statt die alte zu erben (Robin, 11.12.2026).
    assert.equal(kart.interludeMs?.(p), BEREIT_MS);
    assert.notEqual(kart.interludeKey!(p), zwischenKey);
    assert.equal(kart.viewFor(p, 0).strecke, 'wolkeninsel');
    assert.notEqual(kart.viewFor(p, 0).saat, saat0);
    assert.equal(p.gestartet, false);
    // Zweites Rennen, danach weiter über die Frist.
    p = fahre(p, [3, 1, 0, 2], bots);
    p = kart.advanceInterlude!(p);
    assert.equal(kart.viewFor(p, 0).strecke, 'piratenbucht');
    p = fahre(p, [1, 0, 3, 2], bots);
    p = kart.advanceInterlude!(p);
    p = fahre(p, [1, 3, 0, 2], bots);
    assert.ok(p.ausgang);
    // 0: 15+10+12+10 = 47, 1: 12+12+15+15 = 54, 3: 9+15+10+12 = 46, 2: 10+9+9+9 = 37
    assert.deepEqual(p.ausgang!.folge, [1, 0, 3, 2]);
    const st = kart.standings(p);
    assert.equal(st.find((x) => x.seat === 1)!.points, 54);
    assert.equal(kart.xpBasis!(p)[0], 120);
  });

  // Der Stern-Cup hatte zuerst zwei Strecken, seit dem 09.12.2026 vier (Robin): Nach dem vierten Rennen ist Schluss.
  it('Stern-Cup: vier Rennen, Sofie, Weihnachtsmarkt, Eisberg und Göttingen, danach die Endwertung', () => {
    assert.ok(kart.meta.spielarten?.some((a) => a.id === 'cup-stern'));
    const bots = [1];
    let p = kart.createParty({ config: { ...DEFAULT_REGELN, cup: 'stern' }, seats: 2, rounds: 1, seed: 3, botSeats: bots });
    assert.equal(kart.viewFor(p, 0).strecke, 'sofie');
    p = fahre(p, [0, 1], bots);
    assert.equal(p.zwischen, true);
    p = kart.act(p, 0, { art: 'weiter' });
    assert.equal(kart.viewFor(p, 0).strecke, 'weihnachtsmarkt');
    p = fahre(p, [1, 0], bots);
    assert.equal(p.zwischen, true);
    p = kart.act(p, 0, { art: 'weiter' });
    assert.equal(kart.viewFor(p, 0).strecke, 'eisberg');
    p = fahre(p, [0, 1], bots);
    assert.equal(p.zwischen, true);
    p = kart.act(p, 0, { art: 'weiter' });
    assert.equal(kart.viewFor(p, 0).strecke, 'goettingen');
    p = fahre(p, [0, 1], bots);
    assert.ok(p.ausgang);
    assert.equal(p.zwischen, false);
    // Eigene Spielart bleibt der Eisberg trotzdem (Einzelrennen); einen Gipfel-Cup gibt es nicht mehr.
    assert.ok(kart.meta.spielarten?.some((a) => a.id === 'eisberg'));
    assert.ok(!kart.meta.spielarten?.some((a) => a.id === 'cup-gipfel'));
  });

  it('Zufallscup: vier verschiedene Strecken aus der Saat, auf allen Geräten dieselben', () => {
    const art = kart.meta.spielarten?.find((a) => a.id === 'cup-zufall');
    assert.ok(art, 'als Spielart in der Lobby');
    // Der erste Cup, wie „Zufall“ die erste Strecke ist.
    assert.equal(kart.meta.spielarten?.find((a) => a.id.startsWith('cup-'))?.id, 'cup-zufall');
    assert.equal(kart.meta.spielarten?.[0]?.id, 'zufall', 'die Vorgabe des Einstiegs bleibt das Einzelrennen Zufall');
    assert.deepEqual(kart.validateConfig(art.config, 4, 1), []);
    const bots = [1];
    const neu = (seed: number): KartPartie => kart.createParty({ config: art.config as typeof DEFAULT_REGELN, seats: 2, rounds: 1, seed, botSeats: bots });
    let p = neu(11);
    const strecken = p.cup!.strecken;
    assert.equal(strecken.length, 4);
    assert.equal(new Set(strecken).size, 4, 'keine Strecke doppelt');
    assert.ok(!strecken.includes('burgnacht'), 'die Nacht ist nur eine Fassung des Burghofs');
    assert.deepEqual(neu(11).cup!.strecken, strecken, 'gleiche Saat, gleiche Strecken');
    // Die Saat streut: Über viele Tische kommt jede Strecke einmal vor, und nicht immer dieselbe zuerst.
    const erste = new Set<string>();
    const alle = new Set<string>();
    for (let seed = 1; seed <= 200; seed += 1) {
      const z = neu(seed).cup!.strecken;
      erste.add(z[0]!);
      z.forEach((x) => alle.add(x));
    }
    assert.equal(alle.size, 8);
    assert.ok(erste.size >= 6);
    // Gefahren wird in der gezogenen Reihenfolge, bis zur Endwertung.
    for (let nr = 0; nr < 4; nr += 1) {
      assert.equal(kart.viewFor(p, 0).strecke, strecken[nr]);
      p = fahre(p, [0, 1], bots);
      if (nr < 3) p = kart.act(p, 0, { art: 'weiter' });
    }
    assert.ok(p.ausgang);
    // Übersteht Speichern und Laden mit denselben Strecken.
    assert.deepEqual(kart.deserialize(kart.serialize(p)).cup!.strecken, strecken);
  });

  it('verwirft späte Meldungen in der Zwischenwertung und endet, wenn alle Menschen gehen', () => {
    let p = fahre(cup(2, [1]), [0, 1], [1]);
    assert.equal(p.zwischen, true);
    assert.equal(kart.act(p, 0, { art: 'ziel', fuer: 1, ...runde() }), p);
    p = kart.markLeft(p, 0);
    assert.ok(p.ausgang);
  });

  it('nimmt die Teilewahl mit „bereit“ an und verteilt sie in der Sicht (Baukasten, 09.12.2026)', () => {
    let p = neu(3);
    assert.deepEqual(kart.viewFor(p, 0).teile, {});
    p = kart.act(p, 0, { art: 'bereit', teile: { kart: 'eisbrecher', reifen: 'slick', gleiter: 'moewe' } });
    // Kaputte Wahl: Das Bereit zählt trotzdem, die Wahl nicht.
    p = kart.act(p, 1, { art: 'bereit', teile: { kart: 'ÄÖÜ', reifen: 'x', gleiter: 'y' } as never });
    const v = kart.viewFor(p, 2);
    assert.deepEqual(v.teile[0], { kart: 'eisbrecher', reifen: 'slick', gleiter: 'moewe' });
    assert.equal(v.teile[1], undefined);
    assert.deepEqual(v.bereit, [0, 1]);
  });
});
