import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DACHPULT, DURCHGAENGE, FEST, MOTOR, RAUMSCHIFF, STREICHE, flaecheUnter, gangDauer, obersteFlaeche, raumBei } from '../src/jagd/arena.js';
import { unterwegs } from '../src/jagd/fehlstart.js';
import { GARAGE, GARAGENTIEFE, GARAGENTOR, GARAGENTREPPE, TREPPE, inGarage, treppenhoehe } from '../src/jagd/grund.js';
import { ortIn } from '../src/jagd/garagenplan.js';
import { KRACHMACHER, grobeRichtung } from '../src/jagd/krach.js';
import type { Runde } from '../src/jagd/runde.js';
import { funkt, motor } from '../src/jagd/spiele/motor.js';
import { dachweite, streicheAus, vorStreich } from '../src/jagd/tun.js';
import { versetze } from '../src/jagd/welt.js';
import { DACH, DT, DURCHGANG, HORCHEN, KRACH, MENSCH, PANNE, SPIEL, STREICH, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, fehlerhaft, gemeldet, greife, handUeber, knackeBis, laufHinein, raeumeAus, repariere, runde, rundeMitAlien, spiele, takte } from './jagd-hilfe.js';
import { bis, eigen, rundeMit, spieler, stufe } from './jagd-spiele-hilfe.js';

const LOCH = DURCHGAENGE.find((d) => d.art === 'bretterloch')!, RUTSCHE = DURCHGAENGE.find((d) => d.art === 'rutsche')!, SEIL = STREICHE[MOTOR]!;

// ---------------------------------------------------------------- Hinein

test('das Loch hinter dem Schrank geht von beiden Seiten auf: zwei kurze Spiele, kein einziger Schlüssel, und dann ist man gleich hindurch', () => {
  for (const [hier, dort] of [[LOCH.a, LOCH.b], [LOCH.b, LOCH.a]] as const) {
    const r = runde(2), [f, g] = r.welt.menschen as [Runde['welt']['menschen'][number], Runde['welt']['menschen'][number]], stand = r.welt.durchgaenge[LOCH.nr]!;
    raeumeAus(r);
    assert.deepEqual([stand.zustand, stand.riegel, stand.auf, r.welt.schluessel.da], ['verriegelt', DURCHGANG.bretter, 0, 0]);
    versetze(f, hier); versetze(g, { x: 20, y: 0, z: 9 });
    assert.ok(r.handeln(f.sitz, { art: 'tun' }));
    assert.deepEqual([f.zustand, f.tutAn], ['knackt', { art: 'ausgang', nr: LOCH.nr }]);
    const erstes = knackeBis(r, [f.sitz], () => stand.auf === 1);
    assert.ok(erstes > 0 && stand.zustand === 'verriegelt', 'ein Brett allein genügt nicht');
    knackeBis(r, [f.sitz], () => stand.zustand === 'offen');
    assert.equal(f.gang?.nr, LOCH.nr);
    takte(r, Math.ceil(gangDauer(LOCH) / DT) + 1);
    assert.deepEqual([f.zustand, inGarage(f)], ['steht', inGarage(dort)]);
    // Offen bleibt offen: Der Nächste geht einfach hindurch.
    versetze(g, hier);
    assert.ok(laufHinein(r, g, LOCH.nr));
  }
});

test('die Rutsche geht nur hinunter: Vom Schrank ist man in einem Zug in der Garage', () => {
  const r = runde(2), f = r.welt.menschen[0]!;
  raeumeAus(r);
  versetze(f, RUTSCHE.a);
  assert.equal(raumBei(f.x, f.z), 'kueche');
  assert.ok(laufHinein(r, f, RUTSCHE.nr));
  // Erst durch die Klappe, dann geht es abwärts.
  let gerutscht = 0;
  for (let i = 0; i <= Math.ceil(gangDauer(RUTSCHE) / DT); i++) { r.schritt(); if (f.gang) { assert.equal(f.gang.nr, RUTSCHE.nr); if (f.zustand === 'rutscht') gerutscht += DT; } }
  assert.ok(gerutscht > 0.7 * gangDauer(RUTSCHE), `${gerutscht}`);
  assert.ok(f.zustand === 'steht' && inGarage(f) && f.y === 0, `${f.zustand} ${f.x} ${f.y} ${f.z}`);
  takte(r, TAKT);
  assert.equal(r.handeln(f.sitz, { art: 'tun' }), false);
});

// ---------------------------------------------------------------- Der Motor

const laeuft = (r: Runde): boolean => r.welt.pannen.some((p) => p.spiel === 'motor'), geht = (r: Runde): boolean => streicheAus(r.sichtFuer(1))[MOTOR]!.bereit;
/** Eine Runde, in der von allein nichts dazwischenkommt; der Erste steht am Seilzug. */
function amSeil(): Runde {
  const r = rundeMitAlien(2);
  handUeber(r, { x: 20, z: 8 });
  bis(r, () => r.welt.pannen.length > 0);
  r.welt.pannen = [];
  versetze(r.welt.menschen[0]!, SEIL);
  return bis(r, () => geht(r));
}
function reisseAn(r: Runde): Runde {
  versetze(r.welt.menschen[0]!, SEIL);
  assert.equal(r.handeln(1, { art: 'tun' }), true);
  return bis(r, laeuft);
}
/** Das Alien geht hin und zieht einen Stecker nach dem anderen. Beim zweiten Mal fliegt das Schiff erst gegen das Tor; so lange kommt es nicht heran. */
function stelleAb(r: Runde): void {
  if (unterwegs(r.welt.flieger, r.welt.zeit)) { assert.equal(repariere(r, 'motor'), false); bis(r, () => !unterwegs(r.welt.flieger, r.welt.zeit)); }
  assert.equal(repariere(r, 'motor'), true);
  bis(r, () => !laeuft(r), spieler(r));
  bis(r, () => stufe(r) === null);
}

test('anreißen kann ihn nur, wer im Raumschiff steht', () => {
  const r = amSeil(), f = r.welt.menschen[0]!;
  assert.deepEqual([SEIL.y, vorStreich(f)], [RAUMSCHIFF.boden, MOTOR]);
  versetze(f, ortIn({ x: 50.6, y: 0, z: 50.5 }));
  assert.equal(vorStreich(f), null);
});

test('solange er läuft, ist das Alien taub: Horchen geht nicht, Krach geht unter, und es hört nur, woher der Lärm kommt', () => {
  const r = reisseAn(amSeil()), { alien } = r.welt, laerm = (): number[] => gemeldet(r, 'laerm').map((e) => e.richtung), richtung = grobeRichtung(alien.hand, SEIL, 0);
  takte(r, 4 * KRACH.droehnt.alle * TAKT);
  assert.ok(laerm().length >= 4);
  assert.deepEqual([...new Set(laerm())], [richtung]);
  const vorher = laerm().length, g = r.welt.menschen[1]!, ente = KRACHMACHER.find((k) => k.art === 'ente' && Math.hypot(k.x - alien.hand.x, k.z - alien.hand.z) > 12)!, war = gemeldet(r, 'krach').length;
  versetze(g, { x: ente.x - 0.8, y: 0, z: ente.z });
  for (let i = 0; i < TAKT; i++) { r.handeln(2, { art: 'laufen', x: 1, z: 0, springen: false }); r.schritt(); }
  assert.equal(gemeldet(r, 'krach').length, war + 1, 'die anderen hören die Ente');
  assert.ok(laerm().length <= vorher + 1 && laerm().every((x) => x === richtung), 'das Alien nicht');
  alien.horchPause = 0;
  assert.equal(r.handeln(0, { art: 'horchen' }), false);
});

test('er geht zweimal je Runde, dazwischen ist Ruhe', () => {
  const r = amSeil();
  assert.equal(STREICH.motor, 2);
  for (let n = 1; n <= STREICH.motor; n++) {
    assert.ok(geht(r), `${n}. Mal`);
    reisseAn(r);
    stelleAb(r);
    assert.deepEqual([laeuft(r), geht(r)], [false, false]);
    r.welt.uhr.dauer = r.welt.zeit + 200;
    takte(r, Math.round((PANNE.ruhe + 1) / DT));
  }
  assert.deepEqual([geht(r), streicheAus(r.sichtFuer(1))[MOTOR]!.vorbei], [false, true]);
});

test('ein Stecker geht nur heraus, während er nicht funkt; sind alle fünf draußen, steht der Motor', () => {
  for (let s = 1; s <= 40; s++) {
    const a = motor.neu(zufallAus(s), 3);
    assert.equal(a.stecker.length, SPIEL.motor.stecker);
    let zeit = 3, fehler = 0;
    for (const nr of a.stecker.keys()) {
      // Jeder tut beides, und auf die Ruhe wartet man nie länger als einen Takt.
      const ab = zeit;
      while (!funkt(a, nr, zeit)) zeit += DT;
      assert.equal(motor.zug(a, { spiel: 'motor', stecker: nr, um: zeit }, zeit), 'falsch');
      fehler++;
      while (funkt(a, nr, zeit)) zeit += DT;
      assert.ok(zeit - ab <= SPIEL.motor.takt.bis + 2 * DT);
      assert.equal(motor.fertig(a), false);
      assert.equal(motor.zug(a, { spiel: 'motor', stecker: nr, um: zeit }, zeit), 'gut');
      assert.equal(motor.zug(a, { spiel: 'motor', stecker: nr, um: zeit }, zeit), 'nichts', 'er ist schon heraus');
    }
    assert.ok(fehler === 5 && motor.fertig(a));
  }
  const r = rundeMit('motor');
  assert.equal(eigen(r)?.aufgabe?.art, 'motor');
});

// ---------------------------------------------------------------- Die Treppe an der Tür des Alien

test('hinter der Tür des Alien liegt ein Podest auf Höhe der Küche, und davor führen Stufen auf den Boden', () => {
  const [podest, ...stufen] = TREPPE;
  assert.deepEqual([podest!.y, podest!.x - podest!.b / 2, stufen.length], [GARAGENTIEFE, GARAGE.x0, GARAGENTREPPE.stufen]);
  for (const [i, f] of TREPPE.entries()) {
    assert.deepEqual([f.z - f.t / 2, f.z + f.t / 2], [GARAGENTOR.von, GARAGENTOR.bis]);
    const naechste = TREPPE[i + 1];
    if (naechste) assert.ok(Math.abs(f.x + f.b / 2 - (naechste.x - naechste.b / 2)) < 1e-9, 'ohne Lücke');
    // Jede Stufe geht man einfach hinauf, die letzte vom Boden aus.
    assert.ok(f.y - (naechste?.y ?? 0) <= MENSCH.stufe + 1e-9, `${f.id}: ${f.y}`);
    assert.equal(treppenhoehe(f), f.y);
    assert.equal(obersteFlaeche(f.x, f.z, FEST)?.y, f.y, 'die Hand geht darüber');
  }
  assert.equal(treppenhoehe({ x: podest!.x, z: GARAGENTOR.von - 0.1 }), 0);
});

test('ein Mensch läuft die Treppe hinauf und wieder hinunter, aber durch die Tür kommt er nicht', () => {
  const mitte = (GARAGENTOR.von + GARAGENTOR.bis) / 2, unten = { x: GARAGE.x0 + 6, y: 0, z: mitte };
  const oben = spiele(unten, 3 * TAKT, () => E(-1, 0)).f;
  assert.deepEqual([oben.y, oben.amBoden], [GARAGENTIEFE, true]);
  assert.ok(Math.abs(oben.x - (GARAGE.x0 + MENSCH.radius)) < 0.02, `${oben.x}`);
  assert.equal(flaecheUnter(oben.x, oben.z, oben.y, FEST)?.id, 'garagentreppe-0');
  const wieder = spiele(oben, 3 * TAKT, () => E(1, 0)).f;
  assert.equal(wieder.y, 0);
});

// ---------------------------------------------------------------- Das Dach

const AM_PULT = { x: DACHPULT.x - 1, y: 0, z: DACHPULT.z }, KLAPPT = Math.round((DACH.dauer + DACH.sperre) / DT) + 1;

test('ein Druck am Pult klappt das Dach auf, der nächste wieder zu, und dazwischen rührt sich der Knopf nicht', () => {
  const r = rundeMitAlien(2), [f, g] = r.welt.menschen as [Runde['welt']['menschen'][number], Runde['welt']['menschen'][number]], weit = (): number => dachweite(r.sichtFuer(1).dach, r.welt.zeit);
  raeumeAus(r);
  handUeber(r, { x: 20, z: 8 });
  assert.deepEqual([r.welt.dach.auf, weit()], [false, 0]);
  versetze(f, AM_PULT); versetze(g, ortIn({ x: 45, y: 0, z: 50 }));
  assert.equal(r.handeln(g.sitz, { art: 'tun' }), false, 'von weitem geht es nicht');
  assert.equal(r.handeln(f.sitz, { art: 'tun' }), true);
  assert.equal(r.handeln(f.sitz, { art: 'tun' }), false);
  takte(r, Math.round(DACH.dauer / 2 / DT));
  assert.ok(Math.abs(weit() - 0.5) < 0.02, `${weit()}`);
  assert.equal(r.handeln(f.sitz, { art: 'tun' }), false, 'mitten im Aufklappen');
  takte(r, KLAPPT);
  assert.equal(weit(), 1);
  // Beide Seiten sehen dasselbe.
  assert.deepEqual(r.sichtFuer(0).dach, r.sichtFuer(1).dach);
  assert.equal(r.handeln(f.sitz, { art: 'tun' }), true);
  takte(r, KLAPPT);
  assert.deepEqual([weit(), gemeldet(r, 'dach').map((e) => [e.auf, e.mensch])], [0, [[true, f.id], [false, f.id]]]);
});

test('das Dach hat keine Folgen: Das Alien hört nichts, nichts geht kaputt, und eine Schallwelle findet den am Knopf nicht', () => {
  const r = rundeMitAlien(2), f = r.welt.menschen[0]!, war = r.letztesEreignis;
  raeumeAus(r);
  handUeber(r, { x: 20, z: 8 });
  versetze(f, AM_PULT); versetze(r.welt.menschen[1]!, ortIn({ x: 45, y: 0, z: 50 }));
  const vorher = r.welt.pannen.length, laut = f.lautBis;
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  assert.deepEqual([f.lautBis, f.zustand], [laut, 'steht']);
  r.welt.alien.horchPause = 0;
  assert.ok(r.handeln(0, { art: 'horchen' }));
  const ereignisse = new Set<string>();
  for (let i = 0; i < Math.round((HORCHEN.anlauf + HORCHEN.weite / HORCHEN.tempo + 1) / DT); i++) { r.schritt(); for (const e of r.sichtFuer(0, war).ereignisse) ereignisse.add(e.art); }
  assert.deepEqual(['dach', 'laerm', 'scheppern', 'echo', 'panne'].filter((a) => ereignisse.has(a)), []);
  assert.equal(r.welt.pannen.length, vorher);
  assert.ok(r.welt.durchgaenge.every((d) => !DURCHGAENGE[d.nr]!.hinaus || d.zustand !== 'offen'));
});

test('das Alien drückt den Knopf, indem es danach greift: kein Fehlgriff, und wer dort zu sehen ist, geht vor', () => {
  const r = rundeMitAlien(2), [f, g] = r.welt.menschen as [Runde['welt']['menschen'][number], Runde['welt']['menschen'][number]];
  raeumeAus(r);
  versetze(f, { x: 20, y: 0, z: 9 }); versetze(g, { x: 20, y: 0, z: 11 });
  handUeber(r, { x: DACHPULT.x - 1.2, z: DACHPULT.z });
  assert.ok(greife(r, DACHPULT));
  takte(r, 2 * TAKT);
  assert.deepEqual([r.welt.dach.auf, gemeldet(r, 'dach').map((e) => e.mensch), gemeldet(r, 'fehlgriff').length], [true, [null], 0]);
  assert.ok(r.sichtFuer(0, 0).ereignisse.some((e) => e.art === 'dach'), 'es sieht, was es tut');
  // Ist jemand im Kreis, packt es ihn, und das Dach bleibt, wie es ist.
  takte(r, KLAPPT);
  versetze(f, AM_PULT);
  assert.ok(greife(r, AM_PULT));
  takte(r, TAKT);
  assert.deepEqual([r.welt.alien.traegt?.id, r.welt.dach.auf], [f.id, true]);
});

test('zwischen Waschmaschine und Treppe ist kein Spalt, in dem jemand festklemmt', () => {
  for (let x = 69.5; x < 72; x += 0.3) {
    const { verlauf } = spiele({ x, y: treppenhoehe({ x, z: 24.6 }), z: 24.6 }, 30, () => E(0, -1));
    for (const f of verlauf) assert.equal(fehlerhaft(f), null);
  }
});
