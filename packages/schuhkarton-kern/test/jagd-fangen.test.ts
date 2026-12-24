import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GLAESER, GLASMASS, RAND, istFrei, obersteFlaeche } from '../src/jagd/arena.js';
import { fallenLassen } from '../src/jagd/bewegung.js';
import type { Runde } from '../src/jagd/runde.js';
import type { EreignisInhalt, EreignisSicht, GlasNr, Kontext, Mensch, MenschId } from '../src/jagd/typen.js';
import { beweglicheFlaechen, betaeuben, loesen, versetze } from '../src/jagd/welt.js';
import { ALIEN, AUSSTEIGEN, DT, GLASWERTE, MENSCH, RUNDE, TAKT, TRAGEN, zahlenFuer } from '../src/jagd/werte.js';
import { TITEL, type Auszeichnung } from '../src/jagd/wertung.js';
import { zufallAus } from '../src/zufall.js';
import { runde, takte } from './jagd-hilfe.js';

// ---------------------------------------------------------------- Handgriffe
// Die Tests stellen die Hand selbst hin und packen nach dem Vertrag von alien-hand.ts zu. Sie steht dabei immer dort, wohin
// der Spieler zeigt, und in Schwebehöhe: So gilt alles hier auch, wenn die echte Hand mitläuft.

const kontext = (r: Runde): Kontext => (r as unknown as { nach: { k: Kontext }[] }).nach[0]!.k;
const mensch = (r: Runde, id: MenschId): Mensch => r.welt.menschen[id]!;
const sekunden = (s: number): number => Math.round(s * TAKT);

function handNach(r: Runde, x: number, z: number, greift = true): void {
  const a = r.welt.alien;
  a.hand = { x, y: (obersteFlaeche(x, z)?.y ?? 0) + ALIEN.schweben, z };
  r.handeln(a.sitz, { art: 'hand', x, z, greift });
}
/** Greift gerade die echte Hand? Die Prüfungen einer Datei laufen nacheinander, darum genügt ein Merker. */
let echteHand = false;
/**
 * Jede Prüfung zweimal: zugepackt nach dem Vertrag, und zugepackt von alien-hand.ts, mit Anlauf, Pause und Druck wie im Spiel.
 * Drei Prüfungen brauchen den Griff auf den Takt genau oder an jeder Stelle, die gibt es nur nach dem Vertrag; ganze Runden mit
 * der echten Hand spielt jagd-ganze-runde.
 */
const beide = (name: string, pruefe: () => void): void => {
  for (const echt of [false, true]) test(`${name}${echt ? ' (echte Hand)' : ''}`, () => { echteHand = echt; pruefe(); });
};
const nachVertrag = (name: string, pruefe: () => void): void => { test(name, () => { echteHand = false; pruefe(); }); };
function packeEcht(r: Runde, id: MenschId): void {
  const f = mensch(r, id), a = r.welt.alien;
  for (let i = 0; i < 200 && a.traegt === null; i++) {
    handNach(r, f.x, f.z, a.anlauf !== null || (a.griffPause === 0 && r.welt.zeit >= f.unangreifbarBis));
    r.schritt();
  }
  assert.deepEqual([a.traegt?.art, f.zustand], ['mensch', 'zappelt'], 'die Hand bekam ihn nicht');
}
function packe(r: Runde, id: MenschId): void {
  if (echteHand) { packeEcht(r, id); return; }
  const f = mensch(r, id);
  handNach(r, f.x, f.z);
  loesen(f);
  f.zustand = 'zappelt';
  r.welt.alien.traegt = { art: 'mensch', id, seit: r.welt.zeit };
  kontext(r).melde({ art: 'gegriffen', mensch: id, x: f.x, y: f.y, z: f.z });
}
/** Offenes Feld, weit weg von Glas und Möbeln. */
const FELD = { x: 12, y: 0, z: 10.2 };
const lasse = (r: Runde): void => { r.handeln(r.welt.alien.sitz, { art: 'hand', x: r.welt.alien.hand.x, z: r.welt.alien.hand.z, greift: false }); };
/** Packen, einen Takt tragen, über dem Glas loslassen. */
function insGlas(r: Runde, id: MenschId, nr: GlasNr = 0): void {
  versetze(mensch(r, id), FELD);
  packe(r, id);
  r.schritt();
  handNach(r, GLAESER[nr]!.x, GLAESER[nr]!.z);
  lasse(r);
  r.schritt();
}
const ansGlas = (r: Runde, id: MenschId, nr: GlasNr = 0): void => versetze(mensch(r, id), { x: GLAESER[nr]!.x + (nr ? -1.4 : 1.4), y: 0, z: GLAESER[nr]!.z });
const aufSims = (r: Runde, id: MenschId): void => versetze(mensch(r, id), { x: 6 + 4 * id, y: RAND.y, z: 0.3 });
const tun = (r: Runde, id: MenschId, an = true): boolean => r.handeln(mensch(r, id).sitz, { art: 'tun', an });
const zappeln = (r: Runde, id: MenschId): boolean => r.handeln(mensch(r, id).sitz, { art: 'zappeln' });
const ereignisse = <A extends EreignisInhalt['art']>(r: Runde, art: A): Extract<EreignisSicht, { art: A }>[] => r.sichtFuer(1, 0).ereignisse.filter((e) => e.art === art) as never;
/** Takte, bis die Bedingung gilt. */
function bis(r: Runde, bedingung: () => boolean, hoechstens = 1000): number {
  for (let n = 0; n <= hoechstens; n++) { if (bedingung()) return n; r.schritt(); }
  throw new Error(`nach ${hoechstens} Takten noch nicht so weit`);
}
const steigeAus = (r: Runde, ...ids: MenschId[]): void => { for (const id of ids) { aufSims(r, id); assert.ok(tun(r, id)); } takte(r, sekunden(AUSSTEIGEN.dauer)); };

// ---------------------------------------------------------------- In der Hand

beide('wer in der Hand ist, verliert alles an Ort und Stelle und hängt an ihr', () => {
  const r = runde(), f = mensch(r, 0);
  versetze(f, FELD);
  f.tasche = ['klebeband', 'schnur']; f.haende = 'brett'; f.knoepfe = 2;
  packe(r, 0);
  r.schritt();
  assert.ok(f.tasche.length === 0 && f.haende === null && f.knoepfe === 0);
  const da = r.welt.teile.filter((t) => Math.hypot(t.x - FELD.x, t.z - FELD.z) < 0.01);
  assert.deepEqual(da.map((t) => t.art).sort(), ['brett', 'klebeband', 'knopf', 'knopf', 'schnur']);
  handNach(r, 14, 10);
  r.schritt();
  assert.deepEqual([f.x, f.z, f.zustand], [r.welt.alien.hand.x, r.welt.alien.hand.z, 'zappelt']);
  assert.ok(f.y > 0 && f.y + MENSCH.hoehe <= r.welt.alien.hand.y + 1e-9, 'unter der Hand, über dem Boden');
});

beide('ohne Tippen rutscht man nach 4 s heraus, fleißig nach 2 s, und nie früher', () => {
  const dauer = (tippen: (r: Runde, n: number) => void): number => {
    const r = runde();
    versetze(mensch(r, 0), FELD);
    packe(r, 0);
    let n = 0;
    while (r.welt.alien.traegt && n < 200) { tippen(r, n++); r.schritt(); }
    assert.deepEqual(ereignisse(r, 'entwischt').map((e) => [e.mensch, e.grund]), [[0, 'gezappelt']]);
    assert.equal(mensch(r, 0).faenge, 0);
    return n * DT;
  };
  const nah = (ist: number, soll: number): void => assert.ok(Math.abs(ist - soll) < 1e-9, `${ist} statt ${soll}`);
  nah(dauer(() => {}), TRAGEN.hoechstens);
  nah(dauer((r) => { for (let i = 0; i < 9; i++) zappeln(r, 0); }), TRAGEN.mindestens);
  const mittel = dauer((r, n) => { if (n > 0 && n <= 40 && n % 4 === 0) zappeln(r, 0); });
  nah(mittel, TRAGEN.hoechstens - 10 * TRAGEN.schritt);
});

beide('entwischt fällt man von dort, wo die Hand gerade ist', () => {
  const r = runde(), f = mensch(r, 0);
  versetze(f, FELD);
  packe(r, 0);
  r.schritt();
  handNach(r, 12, 7);
  bis(r, () => r.welt.alien.traegt === null);
  assert.deepEqual([f.x, f.z, f.zustand], [12, 7, 'faellt']);
  assert.ok(f.y > 2.5);
  bis(r, () => f.amBoden);
  assert.equal(f.y, 2.5, 'auf der Insel gelandet');
  assert.ok(r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false }));
  takte(r, 5);
  assert.ok(f.x > 12);
});

beide('daneben losgelassen ist man frei, über dem Glas sitzt man darin', () => {
  const r = runde(), f = mensch(r, 0);
  versetze(f, FELD);
  packe(r, 0);
  r.schritt();
  handNach(r, GLAESER[0]!.x + GLASMASS.radius + 0.1, 10.8);
  lasse(r);
  r.schritt();
  assert.deepEqual([f.imGlas, f.faenge, r.welt.alien.traegt], [null, 0, null]);
  assert.equal(ereignisse(r, 'entwischt')[0]!.grund, 'losgelassen');
  bis(r, () => f.amBoden);
  insGlas(r, 0, 1);
  assert.deepEqual([f.imGlas, f.zustand, f.faenge, f.endgueltig], [1, 'im_glas', 1, false]);
  assert.deepEqual(r.welt.glaeser.map((g) => g.insassen), [[], [0]]);
  assert.deepEqual(ereignisse(r, 'imGlas').map((e) => [e.mensch, e.glas, e.faenge]), [[0, 1, 1]]);
  r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: true });
  takte(r, 5);
  assert.deepEqual([f.x, f.y, f.z], [GLAESER[1]!.x, 0, GLAESER[1]!.z], 'im Glas läuft niemand weg');
  assert.equal(r.sichtFuer(0).stand[0]!.lage, 'glas');
});

beide('geblendet lässt die Hand sofort fallen, auch über dem Glas', () => {
  const r = runde();
  versetze(mensch(r, 0), FELD);
  packe(r, 0);
  r.schritt();
  handNach(r, GLAESER[0]!.x, GLAESER[0]!.z);
  r.welt.alien.geblendetBis = r.welt.zeit + 2;
  r.schritt();
  assert.equal(r.welt.alien.traegt, null);
  assert.equal(mensch(r, 0).imGlas, null);
  assert.equal(ereignisse(r, 'entwischt')[0]!.grund, 'geblendet');
});

beide('leert ein anderer Regelteil die Hand, bleibt niemand in der Luft hängen', () => {
  const r = runde(), f = mensch(r, 0);
  versetze(f, FELD);
  packe(r, 0);
  r.schritt();
  r.welt.alien.traegt = null;
  r.schritt();
  assert.equal(f.zustand, 'faellt');
  assert.equal(ereignisse(r, 'entwischt').length, 1);
});

beide('losgelassen über Tisch, Wand oder Glasrand: Man landet frei im Karton und kann laufen', () => {
  for (const [x, z] of [[-11, -8], [35, 24], [12, 24], [0, 10.8], [4, 11.99], [5, 10.8], [24, 0], [23, 4], [4.6, 5.5], [9.4, 6]] as const) {
    const r = runde(), f = mensch(r, 0);
    versetze(f, FELD);
    packe(r, 0);
    r.schritt();
    handNach(r, x, z);
    lasse(r);
    r.schritt();
    assert.equal(r.welt.alien.traegt, null);
    if (f.imGlas !== null) continue;
    assert.ok(istFrei(f.x, f.y, f.z), `${x} ${z}: fällt schon in etwas los`);
    bis(r, () => f.amBoden, 100);
    assert.ok(istFrei(f.x, f.y, f.z, beweglicheFlaechen(r.welt)), `${x} ${z}: steckt bei ${f.x} ${f.y} ${f.z}`);
  }
});

// ---------------------------------------------------------------- Glas

beide('befreien: 3 s halten, jede weitere Person 60 % dazu', () => {
  const dauer = (helfer: MenschId[]): number => {
    const r = runde(3);
    insGlas(r, 0);
    for (const id of helfer) { ansGlas(r, id); assert.ok(tun(r, id)); }
    const n = bis(r, () => mensch(r, 0).imGlas === null);
    const e = ereignisse(r, 'befreit');
    assert.deepEqual(e.map((b) => [b.mensch, b.glas, b.von]), [[0, 0, helfer]]);
    for (const id of helfer) assert.deepEqual([mensch(r, id).zustand, mensch(r, id).tutAn], ['steht', null]);
    return n;
  };
  assert.equal(dauer([1]), sekunden(GLASWERTE.befreien));
  assert.equal(dauer([1, 2]), Math.ceil(GLASWERTE.befreien / (1 + GLASWERTE.helfer) * TAKT));
});

beide('Tippen von innen spart höchstens 1 s, auch zu zweit im Glas, und nur solange jemand hilft', () => {
  for (const insassen of [[0], [0, 1]] as MenschId[][]) {
    const r = runde(3);
    for (const id of insassen) insGlas(r, id);
    for (const id of insassen) for (let i = 0; i < 40; i++) assert.equal(zappeln(r, id), false, 'ohne Hilfe wirkt es nicht');
    ansGlas(r, 2);
    tun(r, 2);
    r.schritt();
    let n = 1;
    while (mensch(r, 0).imGlas !== null && n < 200) { for (const id of insassen) for (let i = 0; i < 9; i++) zappeln(r, id); r.schritt(); n++; }
    assert.equal(n, sekunden(GLASWERTE.befreien - GLASWERTE.tippenHoechstens));
  }
  const r = runde();
  insGlas(r, 0);
  ansGlas(r, 1);
  tun(r, 1);
  r.schritt();
  for (let i = 0; i < 5; i++) assert.ok(zappeln(r, 0));
  assert.equal(1 + bis(r, () => mensch(r, 0).imGlas === null), sekunden(GLASWERTE.befreien - 5 * GLASWERTE.schritt));
  assert.equal(mensch(r, 0).zappeln, 0, 'draußen ist der Balken wieder leer');
});

beide('alle Insassen kommen zugleich frei, nebeneinander, 2 s unangreifbar; das andere Glas bleibt zu', () => {
  const r = runde(3);
  insGlas(r, 0);
  insGlas(r, 1);
  assert.deepEqual(r.welt.glaeser[0]!.insassen, [0, 1]);
  ansGlas(r, 2);
  tun(r, 2);
  bis(r, () => mensch(r, 0).imGlas === null);
  const [a, b] = [mensch(r, 0), mensch(r, 1)];
  assert.equal(b.imGlas, null);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 2 * MENSCH.radius);
  for (const f of [a, b]) {
    assert.ok(istFrei(f.x, f.y, f.z, beweglicheFlaechen(r.welt)));
    assert.ok(Math.abs(f.unangreifbarBis - r.welt.zeit - MENSCH.unangreifbar) < 1e-9);
    assert.equal(f.zustand, 'steht');
  }
  assert.deepEqual([r.welt.glaeser[0]!.insassen, r.welt.glaeser[0]!.fortschritt], [[], 0]);
  assert.ok(r.sichtFuer(0).menschen.find((m) => m.id === 0)!.blinkt);

  const s = runde(3);
  insGlas(s, 0, 0);
  insGlas(s, 1, 1);
  ansGlas(s, 2, 1);
  tun(s, 2);
  bis(s, () => mensch(s, 1).imGlas === null);
  assert.equal(mensch(s, 0).imGlas, 0);
});

nachVertrag('Loslassen, Weglaufen, Klopfen und ein Griff brechen das Befreien ab', () => {
  const abbruch: Record<string, (r: Runde) => void> = {
    loslassen: (r) => { tun(r, 1, false); },
    laufen: (r) => { r.handeln(2, { art: 'laufen', x: 1, z: 0, springen: false }); },
    klopfen: (r) => { betaeuben(mensch(r, 1), 0.5); },
    griff: (r) => { packe(r, 1); },
  };
  for (const [name, brich] of Object.entries(abbruch)) {
    const r = runde();
    insGlas(r, 0);
    ansGlas(r, 1);
    tun(r, 1);
    takte(r, sekunden(2.9));
    assert.equal(mensch(r, 1).zustand, 'befreit', name);
    assert.ok(r.welt.glaeser[0]!.fortschritt > 0.9);
    brich(r);
    takte(r, 5);
    assert.deepEqual([r.welt.glaeser[0]!.fortschritt, r.welt.glaeser[0]!.befreier, mensch(r, 1).tutAn], [0, [], null], name);
    assert.notEqual(mensch(r, 1).zustand, 'befreit', name);
    assert.equal(mensch(r, 0).imGlas, 0, name);
  }
});

beide('befreien geht nur nah am besetzten Glas', () => {
  const r = runde();
  ansGlas(r, 1);
  assert.equal(tun(r, 1), false, 'leeres Glas');
  tun(r, 1, false);
  insGlas(r, 0);
  versetze(mensch(r, 1), { x: GLAESER[0]!.x + GLASMASS.radius + GLASWERTE.reichweite + 0.1, y: 0, z: 10.8 });
  assert.equal(tun(r, 1), false, 'zu weit weg');
});

beide('von selbst auf: allein nach 12 s, sonst nach 25 s, und dann hat niemand befreit', () => {
  for (const zahl of [1, 2, 3] as const) {
    const r = runde(zahl);
    insGlas(r, 0);
    const n = bis(r, () => mensch(r, 0).imGlas === null);
    assert.equal(n, sekunden(zahlenFuer(zahl).glasDauer));
    assert.deepEqual(ereignisse(r, 'befreit').map((e) => e.von), [[]]);
  }
});

beide('der dritte Fang ist endgültig: kein Befreien, kein Aufgehen, und die anderen im Glas kommen trotzdem heraus', () => {
  const r = runde(3), f = mensch(r, 0);
  for (let i = 1; i <= 3; i++) {
    insGlas(r, 0);
    assert.deepEqual([f.faenge, f.endgueltig], [i, i === 3]);
    if (i < 3) bis(r, () => f.imGlas === null);
  }
  assert.deepEqual(ereignisse(r, 'endgueltig').map((e) => e.mensch), [0]);
  ansGlas(r, 2);
  assert.equal(tun(r, 2), false, 'niemand mehr zu befreien');
  tun(r, 2, false);
  insGlas(r, 1);
  ansGlas(r, 2);
  assert.ok(tun(r, 2));
  bis(r, () => mensch(r, 1).imGlas === null);
  assert.deepEqual(r.welt.glaeser[0]!.insassen, [0]);
  takte(r, sekunden(30));
  assert.equal(f.imGlas, 0);
  assert.equal(r.sichtFuer(0).stand[0]!.lage, 'endgueltig');
});

beide('ein zugestelltes Glas: Die Befreiten stehen trotzdem frei', () => {
  const r = runde();
  r.welt.bauwerke.push(...[2.2, 3.4, 4.6, 5.8].map((x, i) => ({
    id: 900 + i, art: 'rampe' as const, ort: { x, y: 0, z: 9.7, viertel: 2 as const, hoehe: 2.5 }, seit: 0, wackelt: 0, pauseBis: 0, hub: 0,
  })));
  insGlas(r, 0);
  assert.equal(mensch(r, 0).imGlas, 0);
  bis(r, () => mensch(r, 0).imGlas === null);
  const f = mensch(r, 0);
  assert.ok(istFrei(f.x, f.y, f.z, beweglicheFlaechen(r.welt)));
});

// ---------------------------------------------------------------- Aussteigen

beide('aussteigen: 1 s auf dem Sims halten; darunter und in der Luft geht es nicht', () => {
  const r = runde(2);
  aufSims(r, 0);
  versetze(mensch(r, 1), { x: 2, y: 5, z: 0.3 });
  assert.ok(tun(r, 0));
  tun(r, 1);
  assert.notEqual(mensch(r, 1).tutAn?.art, 'rand');
  takte(r, sekunden(AUSSTEIGEN.dauer) - 1);
  assert.deepEqual([mensch(r, 0).zustand, mensch(r, 0).ort], ['steigt_aus', 'arena']);
  assert.ok(Math.abs(mensch(r, 0).fortschritt - 0.95) < 1e-9);
  r.schritt();
  assert.equal(mensch(r, 0).ort, 'frei');
  const s = runde(2);
  aufSims(s, 0);
  mensch(s, 0).y += 0.5;
  fallenLassen(mensch(s, 0));
  tun(s, 0);
  assert.notEqual(mensch(s, 0).tutAn?.art, 'rand');
});

nachVertrag('Griff, Loslassen, Loslaufen und Klopfen unterbrechen das Aussteigen, danach beginnt es von vorn', () => {
  const abbruch: ((r: Runde) => void)[] = [
    (r) => packe(r, 0), (r) => { tun(r, 0, false); }, (r) => { r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false }); }, (r) => betaeuben(mensch(r, 0), 0.5),
  ];
  for (const brich of abbruch) {
    const r = runde(2), f = mensch(r, 0);
    aufSims(r, 0);
    assert.ok(tun(r, 0));
    takte(r, sekunden(AUSSTEIGEN.dauer) - 1);
    assert.equal(f.zustand, 'steigt_aus');
    brich(r);
    takte(r, 3);
    assert.deepEqual([f.ort, f.fortschritt, f.tutAn], ['arena', 0, null]);
    assert.notEqual(f.zustand, 'steigt_aus');
    assert.equal(r.welt.ergebnis, null);
  }
});

// ---------------------------------------------------------------- Sieg

beide('die Menschen gewinnen im selben Takt, in dem genug entkommen sind: 1, 1, 2', () => {
  for (const zahl of [1, 2, 3] as const) {
    const r = runde(zahl);
    if (zahl === 3) { steigeAus(r, 0); assert.ok(!r.vorbei); steigeAus(r, 1); } else steigeAus(r, 0);
    assert.ok(r.vorbei);
    assert.deepEqual(r.welt.ergebnis, { sieger: 'menschen', grund: 'entkommen' });
    assert.equal(ereignisse(r, 'ende').length, 1);
  }
});

beide('das Alien gewinnt, wenn alle noch nicht Entkommenen im Glas sitzen, aber nicht gegen einen allein', () => {
  const allein = runde(1);
  insGlas(allein, 0);
  assert.equal(allein.welt.ergebnis, null);

  const zwei = runde(2);
  insGlas(zwei, 0, 0);
  assert.equal(zwei.welt.ergebnis, null);
  insGlas(zwei, 1, 1);
  assert.deepEqual(zwei.welt.ergebnis, { sieger: 'alien', grund: 'alleImGlas' });

  const drei = runde(3);
  insGlas(drei, 0);
  insGlas(drei, 1);
  assert.equal(drei.welt.ergebnis, null);
  insGlas(drei, 2);
  assert.deepEqual(drei.welt.ergebnis, { sieger: 'alien', grund: 'alleImGlas' });

  const einerWeg = runde(3);
  steigeAus(einerWeg, 0);
  insGlas(einerWeg, 1);
  assert.equal(einerWeg.welt.ergebnis, null);
  insGlas(einerWeg, 2);
  assert.deepEqual(einerWeg.welt.ergebnis, { sieger: 'alien', grund: 'alleImGlas' });
});

beide('wer in der Hand hängt, sitzt noch nicht im Glas', () => {
  const r = runde(2);
  insGlas(r, 0);
  versetze(mensch(r, 1), FELD);
  packe(r, 1);
  takte(r, 10);
  assert.equal(r.welt.ergebnis, null);
});

beide('das Alien gewinnt, sobald zu wenige übrig sind: allein beim dritten Fang, zu dritt beim zweiten Endgültigen', () => {
  const allein = runde(1);
  for (let i = 0; i < 3; i++) { bis(allein, () => mensch(allein, 0).imGlas === null); insGlas(allein, 0); }
  assert.deepEqual(allein.welt.ergebnis, { sieger: 'alien', grund: 'zuWenigUebrig' });

  const drei = runde(3);
  mensch(drei, 0).faenge = mensch(drei, 1).faenge = GLASWERTE.leben - 1;
  insGlas(drei, 0);
  assert.equal(drei.welt.ergebnis, null, 'zwei können es noch schaffen');
  insGlas(drei, 1);
  assert.deepEqual(drei.welt.ergebnis, { sieger: 'alien', grund: 'zuWenigUebrig' });

  // Einer ist schon draußen und zählt mit: Der dritte kann es noch schaffen.
  const einerWeg = runde(3);
  steigeAus(einerWeg, 2);
  mensch(einerWeg, 0).faenge = GLASWERTE.leben - 1;
  insGlas(einerWeg, 0);
  assert.equal(einerWeg.welt.ergebnis, null);

  // Zu zweit genügt einer, also entscheidet dort erst das volle Glas.
  const zwei = runde(2);
  mensch(zwei, 0).faenge = GLASWERTE.leben - 1;
  insGlas(zwei, 0);
  assert.equal(zwei.welt.ergebnis, null);
});

beide('letzter Fang im selben Takt wie das Aussteigen: Die Flucht zählt', () => {
  const r = runde(2);
  mensch(r, 0).faenge = GLASWERTE.leben - 1;
  versetze(mensch(r, 0), FELD);
  packe(r, 0);
  aufSims(r, 1);
  tun(r, 1);
  takte(r, sekunden(AUSSTEIGEN.dauer) - 1);
  handNach(r, GLAESER[0]!.x, GLAESER[0]!.z);
  lasse(r);
  r.schritt();
  assert.ok(mensch(r, 0).endgueltig && mensch(r, 1).ort === 'frei');
  assert.deepEqual(r.welt.ergebnis, { sieger: 'menschen', grund: 'entkommen' });

  // Zu dritt ebenso, wenn dieser Fang der zweite endgültige ist.
  const d = runde(3);
  steigeAus(d, 2);
  mensch(d, 0).faenge = GLASWERTE.leben - 1;
  versetze(mensch(d, 0), FELD);
  packe(d, 0);
  aufSims(d, 1);
  tun(d, 1);
  takte(d, sekunden(AUSSTEIGEN.dauer) - 1);
  handNach(d, GLAESER[0]!.x, GLAESER[0]!.z);
  lasse(d);
  d.schritt();
  assert.deepEqual(d.welt.ergebnis, { sieger: 'menschen', grund: 'entkommen' });
});

beide('Zeit um während des Aussteigens: Im letzten Takt fertig zählt noch, einen Takt später nicht', () => {
  for (const [vorher, sieger] of [[sekunden(AUSSTEIGEN.dauer), 'menschen'], [sekunden(AUSSTEIGEN.dauer) - 1, 'alien']] as const) {
    const r = runde(1);
    takte(r, RUNDE.dauer * TAKT - vorher);
    aufSims(r, 0);
    tun(r, 0);
    takte(r, vorher);
    assert.ok(r.vorbei);
    assert.equal(r.welt.ergebnis!.sieger, sieger);
    assert.equal(r.welt.ergebnis!.grund, sieger === 'alien' ? 'zeitUm' : 'entkommen');
  }
});

beide('ein Bot übernimmt einen Gefangenen, in der Hand und im Glas: Der Weg hinaus bleibt derselbe', () => {
  const r = runde(2), f = mensch(r, 0);
  versetze(f, FELD);
  packe(r, 0);
  takte(r, 10);
  r.setzeBot(1, true);
  const n = bis(r, () => r.welt.alien.traegt === null);
  assert.ok(n + 10 <= sekunden(TRAGEN.hoechstens) && n + 10 >= sekunden(TRAGEN.mindestens));
  r.setzeBot(1, false);
  bis(r, () => f.amBoden);
  insGlas(r, 0);
  r.setzeBot(1, true);
  assert.deepEqual([f.imGlas, f.faenge], [0, 1]);
  ansGlas(r, 1);
  tun(r, 1);
  takte(r, 10);
  // Auch der Befreier darf den Platz wechseln; seine Hand ist dann vom Glas, niemand hängt halb am Knopf.
  r.setzeBot(2, true);
  r.setzeBot(2, false);
  r.schritt();
  assert.deepEqual([mensch(r, 1).zustand, r.welt.glaeser[0]!.fortschritt], ['steht', 0]);
  bis(r, () => f.imGlas === null);
});

nachVertrag('niemand hängt je ohne Ausweg fest: 40 wilde Runden, jede Figur, jeder Takt', () => {
  let faenge = 0, befreit = 0, frei = 0, endgueltig = 0;
  for (let nr = 0; nr < 40; nr++) {
    const zahl = ((nr % 3) + 1) as 1 | 2 | 3, r = runde(zahl, nr), zufall = zufallAus(1000 + nr), inHand = [0, 0, 0], imGlas = [0, 0, 0];
    while (!r.vorbei) {
      const w = r.welt;
      for (const f of w.menschen) {
        if (f.ort === 'frei') continue;
        const p = zufall();
        if (p < 0.02) tun(r, f.id, !f.tut);
        else if (p < 0.05) zappeln(r, f.id);
        else if (p < 0.06) r.handeln(f.sitz, { art: 'laufen', x: zufall() * 2 - 1, z: zufall() * 2 - 1, springen: zufall() < 0.5 });
        else if (p < 0.0605 && f.imGlas === null && f.zustand !== 'zappelt') aufSims(r, f.id);
        else if (p < 0.0633 && f.imGlas === null && f.zustand !== 'zappelt') { ansGlas(r, f.id, zufall() < 0.5 ? 0 : 1); r.handeln(f.sitz, { art: 'laufen', x: 0, z: 0, springen: false }); tun(r, f.id, false); tun(r, f.id); }
      }
      const greifbar = w.menschen.filter((f) => f.ort === 'arena' && f.imGlas === null && w.zeit >= f.unangreifbarBis);
      if (!w.alien.traegt && greifbar.length && zufall() < 0.004) packe(r, greifbar[Math.floor(zufall() * greifbar.length)]!.id);
      else if (w.alien.traegt && zufall() < 0.05) { const g = GLAESER[zufall() < 0.5 ? 0 : 1]!; handNach(r, zufall() < 0.7 ? g.x : zufall() * 40 - 8, g.z, zufall() < 0.3); }
      if (zufall() < 0.001) r.setzeBot(1, !r.sitze[1]!.bot);
      r.schritt();
      for (const f of w.menschen) {
        inHand[f.id] = f.zustand === 'zappelt' || f.zustand === 'gehoben' ? inHand[f.id]! + 1 : 0;
        imGlas[f.id] = f.imGlas !== null ? imGlas[f.id]! + 1 : 0;
        assert.ok(inHand[f.id]! <= sekunden(TRAGEN.hoechstens), `Runde ${nr}: ${f.id} hängt in der Hand`);
        assert.ok(f.endgueltig || imGlas[f.id]! <= sekunden(r.zahlen.glasDauer), `Runde ${nr}: ${f.id} hängt im Glas`);
        assert.equal(f.endgueltig, f.faenge >= GLASWERTE.leben);
        assert.equal(f.zustand === 'im_glas', f.imGlas !== null);
        assert.equal(w.glaeser.filter((g) => g.insassen.includes(f.id)).length, f.imGlas === null ? 0 : 1);
        if (f.ort === 'arena' && f.amBoden && f.imGlas === null && inHand[f.id] === 0) assert.ok(istFrei(f.x, f.y + MENSCH.stufe, f.z), `Runde ${nr}: ${f.id} steckt in etwas`);
      }
    }
    faenge += ereignisse(r, 'imGlas').length;
    befreit += ereignisse(r, 'befreit').filter((e) => e.von.length).length;
    frei += ereignisse(r, 'entkommen').length;
    endgueltig += ereignisse(r, 'endgueltig').length;
  }
  assert.ok(faenge > 30 && befreit > 3 && frei > 3 && endgueltig > 3, `prüft zu wenig: ${faenge} ${befreit} ${frei} ${endgueltig}`);
});

beide('die Sicht nennt, wann ein Glas von selbst aufgeht', () => {
  const r = runde(2);
  assert.deepEqual(r.sichtFuer(0).zusatz.glas, { offenUm: [null, null] });
  insGlas(r, 0, 1);
  assert.deepEqual(r.sichtFuer(1).zusatz.glas, { offenUm: [null, r.welt.zeit + 25] });
});

// ---------------------------------------------------------------- Auszeichnungen

const auszeichnungen = (r: Runde): Auszeichnung[] => (r.sichtFuer(0).zusatz.wertung?.auszeichnungen ?? []) as unknown as Auszeichnung[];
const kurz = (r: Runde): [number, string][] => auszeichnungen(r).map((a) => [a.sitz, a.art]);
const abpfeifen = (r: Runde): void => { r.welt.ergebnis = { sieger: 'alien', grund: 'zeitUm' }; r.schritt(); };

beide('Auszeichnungen erst am Ende, je Person höchstens eine, alle verschieden', () => {
  const r = runde(3), k = kontext(r), ort = { x: 1, y: 0, z: 1 };
  for (let i = 0; i < 3; i++) k.melde({ art: 'teilGenommen', mensch: 0, teil: 'schnur', ...ort });
  k.melde({ art: 'teilGenommen', mensch: 1, teil: 'schnur', ...ort });
  for (let i = 0; i < 9; i++) k.melde({ art: 'teilGenommen', mensch: 1, teil: 'knopf', ...ort });
  k.melde({ art: 'befreit', mensch: 2, glas: 0, von: [0] });
  k.melde({ art: 'befreit', mensch: 2, glas: 0, von: [1] });
  r.schritt();
  assert.deepEqual(auszeichnungen(r), []);
  abpfeifen(r);
  // Zwei Befreiungen gleichauf: 0 bekommt die Teile, damit 1 nicht leer ausgeht. Niemand wurde gefangen: Das bleibt für 2.
  assert.deepEqual(kurz(r), [[2, 'meisteBefreiungen'], [1, 'meisteTeile'], [3, 'laengsteUngefangen']]);
  assert.deepEqual(auszeichnungen(r)[1], { art: 'meisteTeile', sitz: 1, titel: TITEL.meisteTeile, wert: 3 });
});

beide('Bauwerke zählen für alle, die daran gebaut haben', () => {
  const r = runde(2), k = kontext(r), ort = { x: 6, y: 0, z: 10.5, viertel: 0 as const, hoehe: 0 };
  r.welt.baustellen.push({ id: 700, art: 'blinklampe', ort, von: 0, drin: {}, baut: [1], fortschritt: 0.5, seit: 0 });
  // Mensch 1 baut wirklich mit: bauen.ts zählt in jedem Takt neu, wer gerade an der Baustelle arbeitet.
  versetze(mensch(r, 1), { x: 6, y: 0, z: 10 });
  Object.assign(mensch(r, 1), { zustand: 'baut', tutAn: { art: 'baustelle', id: 700 } });
  r.schritt();
  // bauen.ts vergibt für das fertige Bauwerk eine eigene Nummer.
  r.welt.baustellen = [];
  k.melde({ art: 'bauwerkFertig', id: 701, bauwerk: 'blinklampe', x: ort.x, y: ort.y, z: ort.z });
  abpfeifen(r);
  assert.ok(kurz(r).some(([s, a]) => s === 2 && a === 'meisteBauwerke'));
});

beide('knappste Flucht, höchster Sprung und längste Zeit ungefangen', () => {
  const r = runde(2);
  aufSims(r, 0);
  tun(r, 0);
  handNach(r, mensch(r, 0).x + 1, 0.3, false);
  takte(r, sekunden(AUSSTEIGEN.dauer));
  const flucht = auszeichnungen(r).find((a) => a.art === 'knappsteFlucht')!;
  assert.equal(flucht.sitz, 1);
  assert.ok(flucht.wert <= 1.01);

  // Ein gewöhnlicher Hüpfer ist kein höchster Sprung, einer mit Ballon schon.
  const s = runde(2);
  for (const id of [0, 1] as const) versetze(mensch(s, id), { x: 11 + 2 * id, y: 0, z: 10.8 });
  mensch(s, 1).haende = 'ballon';
  for (const id of [0, 1] as const) s.handeln(1 + id, { art: 'laufen', x: 0, z: 0, springen: true });
  takte(s, 30);
  abpfeifen(s);
  const sprung = auszeichnungen(s).find((a) => a.art === 'hoechsterSprung')!;
  assert.equal(sprung.sitz, 2);
  assert.ok(sprung.wert > MENSCH.sprung && sprung.wert <= MENSCH.sprungBallon + 0.01);

  const t = runde(2);
  takte(t, 20);
  insGlas(t, 0);
  takte(t, 20);
  abpfeifen(t);
  assert.deepEqual(auszeichnungen(t).filter((a) => a.art === 'laengsteUngefangen').map((a) => a.sitz), [2]);
});

beide('das Alien: ein Fang ist der schnellste, mehrere die meisten, und wer mehr abreißt, bekommt das', () => {
  const alien = (faenge: number, abrisse: number): string[] => {
    const r = runde(1);
    for (let i = 0; i < faenge; i++) { insGlas(r, 0); if (i + 1 < faenge) bis(r, () => mensch(r, 0).imGlas === null); }
    for (let i = 0; i < abrisse; i++) kontext(r).melde({ art: 'bauwerkAbgerissen', id: 1, bauwerk: 'leiter', x: 0, y: 0, z: 0 });
    abpfeifen(r);
    const seine = auszeichnungen(r).filter((a) => a.sitz === 0);
    if (seine[0]?.art === 'schnellsterFang') assert.ok(Math.abs(seine[0].wert - 2 * DT) < 1e-9);
    return seine.map((a) => a.art);
  };
  assert.deepEqual(alien(0, 0), []);
  assert.deepEqual(alien(1, 0), ['schnellsterFang']);
  assert.deepEqual(alien(2, 1), ['meisteFaenge']);
  assert.deepEqual(alien(1, 2), ['meisteAbrisse']);
});

beide('jeder Titel steht in beiden Sprachen, ohne Anrede', () => {
  for (const t of Object.values(TITEL) as { de: string; en: string }[]) {
    assert.ok(t.de && t.en && t.de !== t.en);
    assert.ok(!/\b(du|dein\w*|sie|ihr\w*|you|your)\b/i.test(`${t.de} ${t.en}`));
  }
});
