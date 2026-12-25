import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, GLAESER, GLASMASS, MOEBEL, istFrei, obersteFlaeche, raumBei } from '../src/jagd/arena.js';
import type { Runde } from '../src/jagd/runde.js';
import type { EreignisInhalt, EreignisSicht, GlasNr, Kontext, Mensch, MenschId } from '../src/jagd/typen.js';
import { betaeuben, loesen, versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, DURCHGANG, GLASWERTE, MENSCH, RUNDE, TAKT, TRAGEN } from '../src/jagd/werte.js';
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
  assert.deepEqual([a.traegt?.id, f.zustand], [id, 'zappelt'], 'die Hand bekam ihn nicht');
}
function packe(r: Runde, id: MenschId): void {
  if (echteHand) { packeEcht(r, id); return; }
  const f = mensch(r, id);
  handNach(r, f.x, f.z);
  loesen(f);
  f.zustand = 'zappelt';
  r.welt.alien.traegt = { id, seit: r.welt.zeit };
  kontext(r).melde({ art: 'gegriffen', mensch: id, x: f.x, y: f.y, z: f.z });
}
const TISCH = MOEBEL[0]!;
/** Offener Boden im Startraum, neben dem Tisch. */
const FELD = { x: 9.6, y: 0, z: 13.4 };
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
const ansGlas = (r: Runde, id: MenschId, nr: GlasNr = 0): void => versetze(mensch(r, id), { x: GLAESER[nr]!.x + 1.4, y: 0, z: GLAESER[nr]!.z });
/** Vor die Klappe in der Haustür; sie ist offen, wenn der Test nichts anderes sagt. */
const KLAPPE = DURCHGAENGE[3]!;
function vorKlappe(r: Runde, id: MenschId): void {
  versetze(mensch(r, id), KLAPPE.a);
  r.welt.durchgaenge[KLAPPE.nr]!.zustand = 'offen';
}
const tun = (r: Runde, id: MenschId): boolean => r.handeln(mensch(r, id).sitz, { art: 'tun' });
const laufe = (r: Runde, id: MenschId, x = 1, springen = false): boolean => r.handeln(mensch(r, id).sitz, { art: 'laufen', x, z: 0, springen });
const zappeln = (r: Runde, id: MenschId): boolean => r.handeln(mensch(r, id).sitz, { art: 'zappeln' });
const ereignisse = <A extends EreignisInhalt['art']>(r: Runde, art: A): Extract<EreignisSicht, { art: A }>[] => r.sichtFuer(1, 0).ereignisse.filter((e) => e.art === art) as never;
/** Takte, bis die Bedingung gilt. */
function bis(r: Runde, bedingung: () => boolean, hoechstens = 1000): number {
  for (let n = 0; n <= hoechstens; n++) { if (bedingung()) return n; r.schritt(); }
  throw new Error(`nach ${hoechstens} Takten noch nicht so weit`);
}
/** Durch die Klappe hinaus; mit dem letzten Takt ist er draußen. */
const fliehe = (r: Runde, ...ids: MenschId[]): void => { for (const id of ids) { vorKlappe(r, id); assert.ok(tun(r, id)); } takte(r, sekunden(DURCHGANG.dauer.klappe)); };

// ---------------------------------------------------------------- In der Hand

beide('wer in der Hand ist, hängt an ihr und bricht ab, woran er war', () => {
  const r = runde(), f = mensch(r, 0);
  versetze(f, FELD);
  packe(r, 0);
  r.schritt();
  assert.equal(tun(r, 0), false, 'aus der Hand drückt niemand einen Knopf');
  handNach(r, 14, 10);
  r.schritt();
  assert.deepEqual([f.x, f.z, f.zustand], [r.welt.alien.hand.x, r.welt.alien.hand.z, 'zappelt']);
  assert.ok(f.y > 0 && f.y + MENSCH.hoehe <= r.welt.alien.hand.y + 1e-9, 'unter der Hand, über dem Boden');
});

beide('ohne Tippen rutscht man nach 6 s heraus, fleißig nach 2,2 s, und nie früher', () => {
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
  nah(dauer((r) => { for (let i = 0; i < 20; i++) zappeln(r, 0); }), TRAGEN.mindestens);
  const mittel = dauer((r, n) => { if (n > 0 && n <= 40 && n % 4 === 0) zappeln(r, 0); });
  nah(mittel, TRAGEN.hoechstens - 10 * TRAGEN.schritt);
});

beide('entwischt fällt man von dort, wo die Hand gerade ist', () => {
  const r = runde(), f = mensch(r, 0);
  versetze(f, FELD);
  packe(r, 0);
  r.schritt();
  handNach(r, TISCH.x, TISCH.z);
  bis(r, () => r.welt.alien.traegt === null);
  assert.deepEqual([f.x, f.z, f.zustand], [TISCH.x, TISCH.z, 'faellt']);
  assert.ok(f.y > TISCH.y);
  bis(r, () => f.amBoden);
  assert.equal(f.y, TISCH.y, 'auf dem Tisch gelandet');
  assert.ok(r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false }));
  takte(r, 5);
  assert.ok(f.x > TISCH.x);
});

beide('daneben losgelassen ist man frei, über dem Glas sitzt man darin', () => {
  const r = runde(), f = mensch(r, 0);
  versetze(f, FELD);
  packe(r, 0);
  r.schritt();
  handNach(r, GLAESER[0]!.x + GLASMASS.radius + 0.1, GLAESER[0]!.z);
  lasse(r);
  r.schritt();
  assert.deepEqual([f.imGlas, f.faenge, r.welt.alien.traegt], [null, 0, null]);
  assert.equal(ereignisse(r, 'entwischt')[0]!.grund, 'losgelassen');
  bis(r, () => f.amBoden);
  insGlas(r, 0, 1);
  assert.deepEqual([f.imGlas, f.zustand, f.faenge], [1, 'im_glas', 1]);
  assert.deepEqual(r.welt.glaeser.map((g) => g.insassen), [[], [0]]);
  assert.deepEqual(ereignisse(r, 'imGlas').map((e) => [e.mensch, e.glas, e.faenge]), [[0, 1, 1]]);
  r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: true });
  takte(r, 5);
  assert.deepEqual([f.x, f.y, f.z], [GLAESER[1]!.x, 0, GLAESER[1]!.z], 'im Glas läuft niemand weg');
  assert.equal(r.sichtFuer(0).stand[0]!.lage, 'glas');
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

beide('losgelassen über Schreibtisch, Wand oder Glasrand: Man landet frei im Haus, nie auf einer Wand, und kann laufen', () => {
  for (const [x, z] of [[-11, -8], [41, 29], [12, 28], [0, 10.8], [12, 7], [17, 1], [5, 9], [3.2, 11.6], [30, 0], [6.6, 12], [25, 0.7]] as const) {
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
    assert.ok(istFrei(f.x, f.y, f.z) && f.y < 2 && raumBei(f.x, f.z), `${x} ${z}: steckt bei ${f.x} ${f.y} ${f.z}`);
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
    assert.ok(istFrei(f.x, f.y, f.z));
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

nachVertrag('Weglaufen, Springen, Klopfen und ein Griff brechen das Befreien ab, ein zweiter Druck nicht', () => {
  const abbruch: Record<string, (r: Runde) => void> = {
    laufen: (r) => { laufe(r, 1); },
    springen: (r) => { laufe(r, 1, 0, true); },
    klopfen: (r) => { betaeuben(mensch(r, 1), 0.5); },
    griff: (r) => { packe(r, 1); },
  };
  const angefangen = (): Runde => {
    const r = runde();
    insGlas(r, 0);
    ansGlas(r, 1);
    tun(r, 1);
    takte(r, sekunden(2.9));
    assert.equal(mensch(r, 1).zustand, 'befreit');
    assert.ok(r.welt.glaeser[0]!.fortschritt > 0.9);
    return r;
  };
  for (const [name, brich] of Object.entries(abbruch)) {
    const r = angefangen();
    brich(r);
    takte(r, 5);
    assert.deepEqual([r.welt.glaeser[0]!.fortschritt, r.welt.glaeser[0]!.befreier, mensch(r, 1).tutAn], [0, [], null], name);
    assert.notEqual(mensch(r, 1).zustand, 'befreit', name);
    assert.equal(mensch(r, 0).imGlas, 0, name);
  }
  const r = angefangen();
  tun(r, 1);
  takte(r, 2);
  assert.equal(mensch(r, 0).imGlas, null);
});

beide('befreien geht nur nah am besetzten Glas', () => {
  const r = runde();
  ansGlas(r, 1);
  assert.equal(tun(r, 1), false, 'leeres Glas');
  insGlas(r, 0);
  versetze(mensch(r, 1), { x: GLAESER[0]!.x + GLASMASS.radius + GLASWERTE.reichweite + 0.1, y: 0, z: GLAESER[0]!.z });
  assert.equal(tun(r, 1), false, 'zu weit weg');
});

beide('von selbst auf: nach 25 s, und nach 8 s, wenn niemand mehr frei ist; dann hat niemand befreit', () => {
  for (const zahl of [1, 2, 3] as const) {
    const r = runde(zahl);
    insGlas(r, 0);
    const n = bis(r, () => mensch(r, 0).imGlas === null);
    assert.equal(n, sekunden(zahl === 1 ? GLASWERTE.alleDrin : GLASWERTE.dauer));
    assert.deepEqual(ereignisse(r, 'befreit').map((e) => e.von), [[]]);
  }
  const alle = runde(2);
  insGlas(alle, 0, 0);
  takte(alle, sekunden(5));
  insGlas(alle, 1, 1);
  assert.equal(alle.welt.ergebnis, null, 'alle im Glas ist noch kein Ende');
  assert.equal(bis(alle, () => mensch(alle, 0).imGlas === null), sekunden(GLASWERTE.alleDrin));
  assert.equal(mensch(alle, 1).imGlas, 1, 'jetzt ist einer frei, der helfen kann');

  // Einer ist schon draußen: Er kann nicht helfen, also zählt er nicht als frei.
  const einerWeg = runde(2);
  fliehe(einerWeg, 0);
  insGlas(einerWeg, 1);
  assert.equal(bis(einerWeg, () => mensch(einerWeg, 1).imGlas === null), sekunden(GLASWERTE.alleDrin));
});

beide('wer aus dem Glas kommt, steht frei im Startraum, auch wenn dort schon alle stehen', () => {
  for (const nr of [0, 1] as const) {
    const r = runde(3);
    insGlas(r, 0, nr);
    ansGlas(r, 1, nr);
    versetze(mensch(r, 2), { x: GLAESER[nr]!.x, y: 0, z: GLAESER[nr]!.z + 1.3 });
    bis(r, () => mensch(r, 0).imGlas === null);
    const f = mensch(r, 0);
    assert.ok(istFrei(f.x, f.y, f.z));
    assert.equal(raumBei(f.x, f.z), 'start');
  }
});

// ---------------------------------------------------------------- Sieg

beide('die Menschen gewinnen im selben Takt, in dem der Letzte draußen ist', () => {
  for (const zahl of [1, 2, 3] as const) {
    const r = runde(zahl);
    for (let id = 0; id < zahl; id++) { assert.ok(!r.vorbei); fliehe(r, id as MenschId); }
    assert.ok(r.vorbei);
    assert.deepEqual(r.welt.ergebnis, { sieger: 'menschen', grund: 'entkommen' });
    assert.equal(ereignisse(r, 'ende').length, 1);
  }
});

beide('das Alien gewinnt mit dem dritten Fang derselben Person, vorher nicht', () => {
  for (const zahl of [1, 2, 3] as const) {
    const r = runde(zahl);
    // Verteilt auf verschiedene Personen reicht es nicht, auch wenn alle zugleich im Glas sitzen.
    for (let id = 0; id < zahl; id++) insGlas(r, id as MenschId);
    assert.equal(r.welt.ergebnis, null);
    bis(r, () => mensch(r, 0).imGlas === null);
    mensch(r, 0).faenge = GLASWERTE.leben - 1;
    insGlas(r, 0);
    assert.deepEqual(r.welt.ergebnis, { sieger: 'alien', grund: 'dreimalGefangen' });
  }
});

/** Einer hängt über dem Glas und wird im selben Takt fallen gelassen, in dem der andere draußen ankommt. */
function gleichzeitig(r: Runde, gefangen: MenschId, flieht: MenschId): void {
  mensch(r, gefangen).faenge = GLASWERTE.leben - 1;
  versetze(mensch(r, gefangen), FELD);
  packe(r, gefangen);
  vorKlappe(r, flieht);
  tun(r, flieht);
  takte(r, sekunden(DURCHGANG.dauer.klappe) - 1);
  handNach(r, GLAESER[0]!.x, GLAESER[0]!.z);
  lasse(r);
  r.schritt();
  assert.deepEqual([mensch(r, gefangen).faenge, mensch(r, flieht).ort], [GLASWERTE.leben, 'frei']);
}
beide('der letzte Fang beendet die Runde, auch wenn im selben Takt ein anderer hinauskommt: Es müssen alle raus', () => {
  const r = runde(2);
  gleichzeitig(r, 0, 1);
  assert.deepEqual(r.welt.ergebnis, { sieger: 'alien', grund: 'dreimalGefangen' });
});

beide('Zeit um: Wer schon im Ausgang steckt, darf noch hinaus, wer davor steht, nicht mehr', () => {
  for (const [vorher, sieger] of [[1, 'menschen'], [0, 'alien']] as const) {
    const r = runde(1);
    takte(r, RUNDE.dauer * TAKT - 1 - vorher);
    vorKlappe(r, 0);
    if (vorher) { tun(r, 0); r.schritt(); }
    r.schritt();
    if (vorher) { assert.ok(!r.vorbei); assert.equal(r.welt.uhr.rest, 0); }
    bis(r, () => r.vorbei, sekunden(DURCHGANG.dauer.klappe));
    assert.deepEqual(r.welt.ergebnis, { sieger, grund: sieger === 'alien' ? 'zeitUm' : 'entkommen' });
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

nachVertrag('niemand hängt je ohne Ausweg fest: 24 wilde Runden, jede Figur, jeder Takt', () => {
  let faenge = 0, befreit = 0, frei = 0, dreimal = 0;
  for (let nr = 0; nr < 24; nr++) {
    const zahl = ((nr % 3) + 1) as 1 | 2 | 3, r = runde(zahl, nr), zufall = zufallAus(1000 + nr), inHand = [0, 0, 0], imGlas = [0, 0, 0];
    // In der Hälfte der Runden steht das Haus offen, sonst käme in dem Durcheinander niemand hinaus.
    if (nr % 2) for (const d of r.welt.durchgaenge) d.zustand = 'offen';
    while (!r.vorbei) {
      const w = r.welt;
      for (const f of w.menschen) {
        if (f.ort === 'frei') continue;
        const p = zufall(), los = f.imGlas === null && f.zustand !== 'zappelt' && !f.gang;
        if (p < 0.02) tun(r, f.id);
        else if (p < 0.05) zappeln(r, f.id);
        else if (p < 0.06) r.handeln(f.sitz, { art: 'laufen', x: zufall() * 2 - 1, z: zufall() * 2 - 1, springen: zufall() < 0.5 });
        else if (p < 0.0612 && los) { versetze(f, DURCHGAENGE[Math.floor(zufall() * DURCHGAENGE.length)]!.a); laufe(r, f.id, 0); tun(r, f.id); }
        else if (p < 0.064 && los) { ansGlas(r, f.id, zufall() < 0.5 ? 0 : 1); laufe(r, f.id, 0); tun(r, f.id); }
      }
      const greifbar = w.menschen.filter((f) => f.ort === 'haus' && f.imGlas === null && f.y > -0.5 && w.zeit >= f.unangreifbarBis);
      if (!w.alien.traegt && greifbar.length && zufall() < 0.004) packe(r, greifbar[Math.floor(zufall() * greifbar.length)]!.id);
      else if (w.alien.traegt && zufall() < 0.05) { const g = GLAESER[zufall() < 0.5 ? 0 : 1]!; handNach(r, zufall() < 0.7 ? g.x : zufall() * 40 - 8, g.z, zufall() < 0.3); }
      if (zufall() < 0.001) r.setzeBot(1, !r.sitze[1]!.bot);
      r.schritt();
      for (const f of w.menschen) {
        inHand[f.id] = f.zustand === 'zappelt' ? inHand[f.id]! + 1 : 0;
        imGlas[f.id] = f.imGlas !== null ? imGlas[f.id]! + 1 : 0;
        assert.ok(inHand[f.id]! <= sekunden(TRAGEN.hoechstens), `Runde ${nr}: ${f.id} hängt in der Hand`);
        assert.ok(imGlas[f.id]! <= sekunden(GLASWERTE.dauer), `Runde ${nr}: ${f.id} hängt im Glas`);
        assert.ok(f.faenge < GLASWERTE.leben || r.vorbei);
        assert.equal(f.zustand === 'im_glas', f.imGlas !== null);
        assert.equal(w.glaeser.filter((g) => g.insassen.includes(f.id)).length, f.imGlas === null ? 0 : 1);
        if (f.ort === 'haus' && f.amBoden && !f.gang && f.imGlas === null && inHand[f.id] === 0) assert.ok(istFrei(f.x, f.y, f.z) || istFrei(f.x, f.y + MENSCH.stufe, f.z), `Runde ${nr}: ${f.id} steckt in etwas bei ${f.x} ${f.y} ${f.z}, ${f.zustand}`);
      }
    }
    faenge += ereignisse(r, 'imGlas').length;
    befreit += ereignisse(r, 'befreit').filter((e) => e.von.length).length;
    frei += ereignisse(r, 'entkommen').length;
    if (r.welt.ergebnis!.grund === 'dreimalGefangen') dreimal++;
  }
  assert.ok(faenge > 30 && befreit > 3 && frei > 3 && dreimal > 3, `prüft zu wenig: ${faenge} ${befreit} ${frei} ${dreimal}`);
});

beide('die Sicht nennt, wann ein Glas von selbst aufgeht', () => {
  const r = runde(2);
  assert.deepEqual(r.sichtFuer(0).zusatz.glas, { offenUm: [null, null] });
  insGlas(r, 0, 1);
  assert.deepEqual(r.sichtFuer(1).zusatz.glas, { offenUm: [null, r.welt.zeit + GLASWERTE.dauer] });
});

// ---------------------------------------------------------------- Auszeichnungen

const auszeichnungen = (r: Runde): Auszeichnung[] => (r.sichtFuer(0).zusatz.wertung?.auszeichnungen ?? []) as unknown as Auszeichnung[];
const kurz = (r: Runde): [number, string][] => auszeichnungen(r).map((a) => [a.sitz, a.art]);
const abpfeifen = (r: Runde): void => { r.welt.ergebnis = { sieger: 'alien', grund: 'zeitUm' }; r.schritt(); };

beide('Auszeichnungen erst am Ende, je Person höchstens eine, alle verschieden', () => {
  const r = runde(3), k = kontext(r);
  // Sucht die Hand woanders, ist niemand im Versteck.
  handNach(r, 26, 14, false);
  k.melde({ art: 'befreit', mensch: 2, glas: 0, von: [0] });
  k.melde({ art: 'befreit', mensch: 2, glas: 0, von: [1] });
  // Drückt eine Sekunde an der Klappe.
  versetze(mensch(r, 0), KLAPPE.a);
  r.welt.durchgaenge[KLAPPE.nr]!.zustand = 'klemmt';
  assert.ok(tun(r, 0));
  takte(r, TAKT);
  assert.deepEqual(auszeichnungen(r), []);
  abpfeifen(r);
  // Zwei Befreiungen gleichauf: 0 bekommt den Türöffner, damit 1 nicht leer ausgeht. Niemand wurde gefangen: Das bleibt für 2.
  assert.deepEqual(kurz(r), [[2, 'meisteBefreiungen'], [1, 'tueroeffner'], [3, 'laengsteUngefangen']]);
  const { wert, ...tuer } = auszeichnungen(r)[1]!;
  assert.deepEqual(tuer, { art: 'tueroeffner', sitz: 1, titel: TITEL.tueroeffner });
  assert.ok(Math.abs(wert - 1) < 0.11, `${wert}`);
});

beide('knappste Flucht, bestes Versteck und längste Zeit ungefangen', () => {
  const r = runde(1);
  vorKlappe(r, 0);
  tun(r, 0);
  handNach(r, KLAPPE.a.x + 1, KLAPPE.a.z, false);
  takte(r, sekunden(DURCHGANG.dauer.klappe));
  const flucht = auszeichnungen(r).find((a) => a.art === 'knappsteFlucht')!;
  assert.equal(flucht.sitz, 1);
  assert.ok(flucht.wert >= 1 && flucht.wert <= ALIEN.lauerNaehe);

  // Beide unter einem Tisch, aber nur über einem sucht die Hand.
  const s = runde(2);
  versetze(mensch(s, 1), { x: MOEBEL[4]!.x, y: 0, z: MOEBEL[4]!.z });
  handNach(s, 9.5, 13, false);
  takte(s, 60);
  abpfeifen(s);
  const versteck = auszeichnungen(s).find((a) => a.art === 'bestesVersteck')!;
  assert.equal(versteck.sitz, 1);
  assert.ok(versteck.wert >= 2.9);

  const t = runde(2);
  versetze(mensch(t, 1), { x: 14.5, y: 0, z: 6 });
  takte(t, 20);
  insGlas(t, 0);
  takte(t, 20);
  abpfeifen(t);
  assert.deepEqual(auszeichnungen(t).filter((a) => a.art === 'laengsteUngefangen').map((a) => a.sitz), [2]);
});

beide('das Alien: ein Fang ist der schnellste, mehrere sind die meisten', () => {
  const alien = (faenge: number): string[] => {
    const r = runde(1);
    for (let i = 0; i < faenge; i++) { insGlas(r, 0); if (i + 1 < faenge) bis(r, () => mensch(r, 0).imGlas === null); }
    abpfeifen(r);
    const seine = auszeichnungen(r).filter((a) => a.sitz === 0);
    if (seine[0]?.art === 'schnellsterFang') assert.ok(Math.abs(seine[0].wert - 2 * DT) < 1e-9);
    return seine.map((a) => a.art);
  };
  assert.deepEqual(alien(0), []);
  assert.deepEqual(alien(1), ['schnellsterFang']);
  assert.deepEqual(alien(2), ['meisteFaenge']);
});

beide('jeder Titel steht in beiden Sprachen, ohne Anrede', () => {
  for (const t of Object.values(TITEL) as { de: string; en: string }[]) {
    assert.ok(t.de && t.en && t.de !== t.en);
    assert.ok(!/\b(du|dein\w*|sie|ihr\w*|you|your)\b/i.test(`${t.de} ${t.en}`));
  }
});
