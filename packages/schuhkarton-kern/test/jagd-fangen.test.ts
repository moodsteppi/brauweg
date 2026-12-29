import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, DURCHGAENGE, GLAESER, GLASMASS, MOEBEL, gangDauer, istFrei, raumBei, type Ding } from '../src/jagd/arena.js';
import { GARTENTORE, GRUND, torBei, tormitte } from '../src/jagd/grund.js';
import type { Runde } from '../src/jagd/runde.js';
import type { EreignisInhalt, EreignisSicht, GlasNr, Kontext, Mensch, Menschenzahl, MenschId } from '../src/jagd/typen.js';
import { imGarten, loesen, versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, GARTENWERTE, GLASWERTE, JE_ZAHL, KNACKEN, MENSCH, RUNDE, TAKT, TRAGEN } from '../src/jagd/werte.js';
import { TITEL, type Auszeichnung } from '../src/jagd/wertung.js';
import { zufallAus } from '../src/zufall.js';
import { knackzug, neueKnackhand } from '../src/jagd/bots/knacker.js';
import { GEUEBT, falscherZug, greife, handUeber, knackSicht, knackeBis, raeumeAus, ruesteAus, rundeMitAlien, takte } from './jagd-hilfe.js';

// ---------------------------------------------------------------- Handgriffe
// Die Tests stellen die Hand selbst hin und packen nach dem Vertrag von alien-hand.ts zu. Sie steht dabei immer dort, wohin
// der Spieler zeigt, und in Schwebehöhe: So gilt alles hier auch, wenn die echte Hand mitläuft.

/** Das Alien ist da, und kein Tisch steht im Weg: Hier geht es nur um Hand und Glas. */
function runde(menschen: Menschenzahl = 2, startwert = 7): Runde {
  const r = rundeMitAlien(menschen, startwert);
  raeumeAus(r);
  return r;
}
const kontext = (r: Runde): Kontext => (r as unknown as { nach: { k: Kontext }[] }).nach[0]!.k;
const mensch = (r: Runde, id: MenschId): Mensch => r.welt.menschen[id]!;
const sekunden = (s: number): number => Math.round(s * TAKT);

const handNach = (r: Runde, x: number, z: number): void => handUeber(r, { x, z });
/** Greift gerade die echte Hand? Die Prüfungen einer Datei laufen nacheinander, darum genügt ein Merker. */
let echteHand = false;
/**
 * Jede Prüfung zweimal: zugepackt nach dem Vertrag, und zugepackt von alien-hand.ts, mit Tipp, Anlauf und Pause wie im Spiel.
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
    if (!a.anlauf && !a.griff && a.griffPause === 0 && r.welt.zeit >= f.unangreifbarBis) { handNach(r, f.x, f.z); greife(r, f); }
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
const SOFA = MOEBEL.find((m) => m.art === 'sofa')!;
/** Offener Boden, wenn die Dinge ausgeräumt sind. */
const FELD = { x: 43, y: 0, z: 9 };
/** Mit voller Hand heißt Tippen loslassen. */
const lasse = (r: Runde): void => { greife(r, r.welt.alien.hand); };
/** Packen, einen Takt tragen, über das Glas: Dort lässt sie von allein los. */
function insGlas(r: Runde, id: MenschId, nr: GlasNr = 0): void {
  versetze(mensch(r, id), FELD);
  packe(r, id);
  r.schritt();
  handNach(r, GLAESER[nr]!.x, GLAESER[nr]!.z);
  r.schritt();
}
const ansGlas = (r: Runde, id: MenschId, nr: GlasNr = 0): void => versetze(mensch(r, id), { x: GLAESER[nr]!.x + 1.4, y: 0, z: GLAESER[nr]!.z });
/** Vor die Klappe in der Haustür; sie ist offen, wenn der Test nichts anderes sagt. */
const KLAPPE = DURCHGAENGE.find((d) => d.art === 'klappe')!, HINDURCH = gangDauer(KLAPPE);
function vorKlappe(r: Runde, id: MenschId): void {
  versetze(mensch(r, id), KLAPPE.a);
  r.welt.durchgaenge[KLAPPE.nr]!.zustand = 'offen';
}
const tun = (r: Runde, id: MenschId): boolean => r.handeln(mensch(r, id).sitz, { art: 'tun' });
const laufe = (r: Runde, id: MenschId, x = 1, springen = false): boolean => r.handeln(mensch(r, id).sitz, { art: 'laufen', x, z: 0, springen });
const zappeln = (r: Runde, id: MenschId): boolean => r.handeln(mensch(r, id).sitz, { art: 'zappeln' });
const ereignisse = <A extends EreignisInhalt['art']>(r: Runde, art: A): Extract<EreignisSicht, { art: A }>[] => r.sichtFuer(1, 0).ereignisse.filter((e) => e.art === art) as never;
/** Diese Menschen ziehen am Hebel, bis das Glas aufgeht. Liefert die Takte. */
const ziehe = (r: Runde, von: readonly MenschId[], frei: MenschId = 0): number => knackeBis(r, von.map((id) => mensch(r, id).sitz), () => mensch(r, frei).imGlas === null);
/** Takte, bis die Bedingung gilt. */
function bis(r: Runde, bedingung: () => boolean, hoechstens = 1000): number {
  for (let n = 0; n <= hoechstens; n++) { if (bedingung()) return n; r.schritt(); }
  throw new Error(`nach ${hoechstens} Takten noch nicht so weit`);
}
/** Einen Schritt vor einem Gartentor. */
const VOR_TOR = { x: GRUND.x0 + 0.9, y: 0, z: tormitte(GARTENTORE[0]!).z };
/** Durch die Klappe in den Garten und durch das Tor; mit dem letzten Takt ist er frei. */
function fliehe(r: Runde, ...ids: MenschId[]): void {
  for (const id of ids) { vorKlappe(r, id); assert.ok(tun(r, id)); }
  takte(r, sekunden(HINDURCH));
  for (const id of ids) { assert.ok(imGarten(mensch(r, id))); versetze(mensch(r, id), VOR_TOR); laufe(r, id, -1); }
  bis(r, () => ids.every((id) => mensch(r, id).ort === 'frei'), 5);
}

// ---------------------------------------------------------------- In der Hand

beide('wer in der Hand ist, hängt an ihr und bricht ab, woran er war', () => {
  const r = runde(), f = mensch(r, 0);
  versetze(f, FELD);
  packe(r, 0);
  r.schritt();
  assert.equal(tun(r, 0), false, 'aus der Hand drückt niemand einen Knopf');
  handNach(r, 41, 8);
  r.schritt();
  assert.deepEqual([f.x, f.z, f.zustand], [r.welt.alien.hand.x, r.welt.alien.hand.z, 'zappelt']);
  assert.ok(f.y > 0 && f.y + MENSCH.hoehe <= r.welt.alien.hand.y + 1e-9, 'unter der Hand, über dem Boden');
});

beide('ohne Tippen rutscht man nach 9 s heraus, fleißig nach 4,5 s, und nie früher', () => {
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
  nah(dauer((r) => { for (let i = 0; i < 40; i++) zappeln(r, 0); }), TRAGEN.mindestens);
  const mittel = dauer((r, n) => { if (n > 0 && n <= 40 && n % 4 === 0) zappeln(r, 0); });
  nah(mittel, TRAGEN.hoechstens - 10 * TRAGEN.schritt);
});

beide('entwischt fällt man von dort, wo die Hand gerade ist', () => {
  const r = runde(), f = mensch(r, 0);
  versetze(f, FELD);
  packe(r, 0);
  r.schritt();
  handNach(r, SOFA.x, SOFA.z);
  bis(r, () => r.welt.alien.traegt === null);
  assert.deepEqual([f.x, f.z, f.zustand], [SOFA.x, SOFA.z, 'faellt']);
  assert.ok(f.y > SOFA.y);
  bis(r, () => f.amBoden);
  assert.equal(f.y, SOFA.y, 'auf dem Sofa gelandet');
  assert.ok(r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false }));
  takte(r, 5);
  assert.ok(f.x > SOFA.x);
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
  assert.deepEqual(r.welt.glaeser.map((g) => g.insassen), [[], [0], [], []]);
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

beide('losgelassen über Wand, Möbel, Glasrand oder draußen: Man landet frei im Haus oder im Garten, nie auf einer Wand, und kann laufen', () => {
  for (const [x, z] of [[-11, -8], [79, 61], [20, 60], [0, 15], [21, 36], [12, 34], [9, 37], [13.8, 36], [12, 25.6], [6, 5], [34, 12], [57.6, 1.7], [67.2, 26], [28.6, 5], [53, 35.6], [48.3, 10.6], [50, 0.2]] as const) {
    const r = runde(), f = mensch(r, 0);
    versetze(f, FELD);
    packe(r, 0);
    r.schritt();
    handNach(r, x, z);
    lasse(r);
    // Über einem Schrank oder vor dem Haus lässt sie nicht los, sie nimmt die nächste Stelle, an die sie kommt.
    bis(r, () => r.welt.alien.traegt === null, 45);
    if (f.imGlas !== null) continue;
    assert.ok(istFrei(f.x, f.y, f.z, kontext(r).fest), `${x} ${z}: fällt schon in etwas los`);
    bis(r, () => f.amBoden, 100);
    assert.ok(istFrei(f.x, f.y, f.z, kontext(r).fest) && f.y < 3.5 && (raumBei(f.x, f.z) || imGarten(f)), `${x} ${z}: steckt bei ${f.x} ${f.y} ${f.z}`);
  }
});

// ---------------------------------------------------------------- Glas

beide('befreien: 14 Züge am Hebel, zusammen gezählt; zu zweit geht es doppelt so schnell', () => {
  const dauer = (helfer: MenschId[]): number => {
    const r = runde(3);
    insGlas(r, 0);
    for (const id of helfer) { ansGlas(r, id); assert.ok(tun(r, id)); }
    const vorher = ereignisse(r, 'knackZug').length, n = ziehe(r, helfer), e = ereignisse(r, 'befreit');
    assert.deepEqual(e.map((b) => [b.mensch, b.glas, b.von]), [[0, 0, helfer]]);
    assert.equal(ereignisse(r, 'knackZug').length - vorher, GLASWERTE.zuege);
    r.schritt();
    for (const id of helfer) assert.deepEqual([mensch(r, id).zustand, mensch(r, id).tutAn, mensch(r, id).knack], ['steht', null, null]);
    return n;
  };
  const allein = dauer([1]), beide = dauer([1, 2]);
  assert.ok(allein * DT >= KNACKEN.mindestens && allein * DT < 3, `${allein}`);
  assert.ok(Math.abs(beide - allein / 2) <= 3, `${allein} ${beide}`);
});

beide('nur daneben zu stehen befreit niemanden, und ein falscher Zug kostet Zeit, aber nichts, was schon geschafft ist', () => {
  const r = runde();
  insGlas(r, 0);
  ansGlas(r, 1);
  tun(r, 1);
  takte(r, sekunden(3));
  assert.deepEqual([r.welt.glaeser[0]!.fortschritt, r.welt.glaeser[0]!.befreier], [0, [1]]);
  knackeBis(r, [2], () => r.welt.glaeser[0]!.fortschritt > 0.4);
  const bisher = r.welt.glaeser[0]!.fortschritt, k = mensch(r, 1).knack!;
  r.schritt();
  assert.ok(r.handeln(2, { art: 'knack', nr: k.nr + 1, zug: falscherZug(k.aufgabe, r.welt.zeit)! }));
  assert.ok(k.gesperrtBis > r.welt.zeit && r.welt.glaeser[0]!.fortschritt === bisher);
  ziehe(r, [1]);
});

beide('Tippen von innen spart höchstens ein gutes Drittel der Züge, auch zu zweit im Glas, und nur solange jemand hilft', () => {
  /** So viele Züge braucht es von außen noch, wenn innen jeder so oft tippt. */
  const zuege = (insassen: MenschId[], tippen: number): number => {
    const r = runde(3);
    for (const id of insassen) insGlas(r, id);
    for (const id of insassen) for (let i = 0; i < 40; i++) assert.equal(zappeln(r, id), false, 'ohne Hilfe wirkt es nicht');
    ansGlas(r, 2);
    tun(r, 2);
    r.schritt();
    for (const id of insassen) for (let i = 0; i < tippen; i++) zappeln(r, id);
    ziehe(r, [2]);
    for (const id of insassen) assert.equal(mensch(r, id).zappeln, 0, 'draußen ist der Balken wieder leer');
    return ereignisse(r, 'knackZug').length;
  };
  const gespart = (anteil: number): number => Math.ceil(GLASWERTE.zuege * (1 - anteil) - 1e-9);
  assert.equal(zuege([0], 0), GLASWERTE.zuege);
  assert.equal(zuege([0], 5), gespart(5 * GLASWERTE.schritt));
  assert.equal(zuege([0], 40), gespart(GLASWERTE.tippenHoechstens));
  assert.equal(zuege([0, 1], 40), gespart(GLASWERTE.tippenHoechstens));
});

beide('alle Insassen kommen zugleich frei, nebeneinander, 2 s unangreifbar; das andere Glas bleibt zu', () => {
  const r = runde(3);
  insGlas(r, 0);
  insGlas(r, 1);
  assert.deepEqual(r.welt.glaeser[0]!.insassen, [0, 1]);
  ansGlas(r, 2);
  tun(r, 2);
  ziehe(r, [2]);
  const [a, b] = [mensch(r, 0), mensch(r, 1)];
  assert.equal(b.imGlas, null);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 2 * MENSCH.radius);
  for (const f of [a, b]) {
    assert.ok(istFrei(f.x, f.y, f.z, kontext(r).fest));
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
  ziehe(s, [2], 1);
  assert.equal(mensch(s, 0).imGlas, 0);
});

nachVertrag('Weglaufen, Springen und ein Griff brechen das Befreien ab, ein zweiter Druck nicht', () => {
  const abbruch: Record<string, (r: Runde) => void> = {
    laufen: (r) => { laufe(r, 1); },
    springen: (r) => { laufe(r, 1, 0, true); },
    griff: (r) => { packe(r, 1); },
  };
  const angefangen = (): Runde => {
    const r = runde();
    insGlas(r, 0);
    ansGlas(r, 1);
    tun(r, 1);
    knackeBis(r, [2], () => r.welt.glaeser[0]!.fortschritt > 0.9);
    assert.equal(mensch(r, 1).zustand, 'befreit');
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
  assert.ok(ziehe(r, [1]) <= 4);
});

beide('befreien geht nur nah am besetzten Glas', () => {
  const r = runde();
  ansGlas(r, 1);
  assert.equal(tun(r, 1), false, 'leeres Glas');
  insGlas(r, 0);
  versetze(mensch(r, 1), { x: GLAESER[0]!.x + GLASMASS.radius + GLASWERTE.reichweite + 0.1, y: 0, z: GLAESER[0]!.z });
  assert.equal(tun(r, 1), false, 'zu weit weg');
});

beide('von selbst auf: nach 25 s, und nach 10 s, wenn niemand mehr frei ist; dann hat niemand befreit', () => {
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

beide('wer aus dem Glas kommt, steht frei im Haus daneben, auch wenn dort schon alle stehen', () => {
  for (const nr of [0, 1, 2, 3] as const) {
    const r = runde(3);
    insGlas(r, 0, nr);
    ansGlas(r, 1, nr);
    versetze(mensch(r, 2), { x: GLAESER[nr]!.x, y: 0, z: GLAESER[nr]!.z + 1.3 });
    bis(r, () => mensch(r, 0).imGlas === null);
    const f = mensch(r, 0);
    assert.ok(istFrei(f.x, f.y, f.z, kontext(r).fest));
    assert.ok(raumBei(f.x, f.z));
    assert.ok(Math.hypot(f.x - GLAESER[nr]!.x, f.z - GLAESER[nr]!.z) < 3);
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

/** Der dritte Fang: Danach ist er raus. */
function letzterFang(r: Runde, id: MenschId, nr: GlasNr = 0): void { mensch(r, id).faenge = GLASWERTE.leben - 1; insGlas(r, id, nr); }

beide('das Alien gewinnt erst, wenn es alle behalten hat', () => {
  for (const zahl of [1, 2, 3] as const) {
    const r = runde(zahl);
    // Alle zugleich im Glas reicht nicht.
    for (let id = 0; id < zahl; id++) insGlas(r, id as MenschId);
    assert.equal(r.welt.ergebnis, null);
    bis(r, () => r.welt.menschen.every((f) => f.imGlas === null));
    for (let id = 0; id < zahl; id++) { assert.ok(!r.vorbei); letzterFang(r, id as MenschId); }
    assert.deepEqual(r.welt.ergebnis, { sieger: 'alien', grund: 'dreimalGefangen' });
    assert.equal(ereignisse(r, 'behalten').length, zahl);
  }
});

beide('wer zum dritten Mal gefangen wird, ist allein raus: Er tut nichts mehr, das Glas bleibt leer, die anderen spielen weiter', () => {
  const r = runde(3), f = mensch(r, 0);
  letzterFang(r, 0, 2);
  assert.deepEqual([f.ort, f.faenge, f.imGlas, r.welt.alien.traegt, r.vorbei], ['raus', GLASWERTE.leben, null, null, false]);
  assert.deepEqual(r.welt.glaeser.map((g) => g.insassen.length), [0, 0, 0, 0]);
  assert.deepEqual([ereignisse(r, 'imGlas').map((e) => [e.mensch, e.glas, e.faenge]), ereignisse(r, 'behalten').map((e) => e.mensch)], [[[0, 2, 3]], [0]]);
  // Alle sehen, was aus ihm wurde; auf dem Feld steht er für niemanden mehr, auch nicht für sich selbst.
  for (const s of r.sitze) {
    const sicht = r.sichtFuer(s.nr);
    assert.deepEqual(sicht.stand[0], { id: 0, lage: 'raus', faenge: GLASWERTE.leben });
    assert.ok(sicht.menschen.every((m) => m.id !== 0));
  }
  assert.equal(r.sichtFuer(f.sitz).ich.figur, null);
  const ort = { x: f.x, z: f.z };
  for (const a of [{ art: 'laufen', x: 1, z: 0, springen: true }, { art: 'tun' }, { art: 'zappeln' }] as const) assert.equal(r.handeln(f.sitz, a), false, a.art);
  r.setzeBot(f.sitz, true);
  takte(r, sekunden(3));
  assert.deepEqual([{ x: f.x, z: f.z }, f.ort, r.vorbei], [ort, 'raus', false]);
  // In dasselbe Glas kommt der Nächste, und befreien lässt er sich wie immer.
  insGlas(r, 1, 2);
  assert.deepEqual(r.welt.glaeser[2]!.insassen, [1]);
  ansGlas(r, 2, 2); assert.ok(tun(r, 2));
  ziehe(r, [2], 1);
  assert.equal(mensch(r, 1).imGlas, null);
});

beide('die Mehrheit entscheidet, gleich in welcher Reihenfolge; bei Gleichstand ist es unentschieden', () => {
  for (const [zahl, behaelt, sieger] of [[2, [0], 'unentschieden'], [2, [1], 'unentschieden'], [3, [0], 'menschen'], [3, [1, 2], 'alien'], [4, [0], 'menschen'], [4, [0, 3], 'unentschieden'], [4, [0, 1, 2], 'alien'], [5, [1, 4], 'menschen'], [5, [0, 2, 3], 'alien']] as const) for (const erstFlucht of [true, false]) {
    const r = runde(zahl), frei = ([0, 1, 2, 3, 4] as MenschId[]).slice(0, zahl).filter((id) => !(behaelt as readonly number[]).includes(id));
    const flucht = (): void => { for (const id of frei) { assert.ok(!r.vorbei); fliehe(r, id); } }, fang = (): void => { for (const id of behaelt) { assert.ok(!r.vorbei); letzterFang(r, id); } };
    if (erstFlucht) { flucht(); fang(); } else { fang(); flucht(); }
    assert.deepEqual(r.welt.ergebnis, { sieger, grund: 'geteilt' }, `${zahl} Menschen, behalten: ${behaelt.join(', ')}`);
    for (const s of r.sitze) assert.deepEqual(r.sichtFuer(s.nr).ergebnis, { sieger, grund: 'geteilt' });
  }
});

beide('ist jemand raus, brauchen die anderen nur so viele Schlüssel, wie zu so wenigen nötig sind; geholte bleiben geholt', () => {
  const r = runde(3), s = r.welt.schluessel;
  assert.equal(s.noetig, JE_ZAHL[3].schluessel);
  letzterFang(r, 0);
  assert.equal(s.noetig, JE_ZAHL[2].schluessel);
  s.da = JE_ZAHL[1].schluessel + 1;
  letzterFang(r, 1);
  assert.deepEqual(s, { da: JE_ZAHL[1].schluessel + 1, noetig: JE_ZAHL[1].schluessel + 1 });
  // Mehr als vorher werden es nie.
  const q = runde(2);
  q.welt.schluessel.da = JE_ZAHL[2].schluessel + 1;
  letzterFang(q, 0);
  assert.equal(q.welt.schluessel.noetig, JE_ZAHL[2].schluessel);
});

/** Einer hängt über dem Glas und wird im selben Takt fallen gelassen, in dem der andere durchs Gartentor läuft. */
function gleichzeitig(r: Runde, gefangen: MenschId, flieht: MenschId): void {
  mensch(r, gefangen).faenge = GLASWERTE.leben - 1;
  versetze(mensch(r, gefangen), FELD);
  packe(r, gefangen);
  versetze(mensch(r, flieht), VOR_TOR);
  while (torBei({ x: mensch(r, flieht).x - MENSCH.tempo * DT, z: VOR_TOR.z }) === null) { laufe(r, flieht, -1); r.schritt(); }
  handNach(r, GLAESER[0]!.x, GLAESER[0]!.z);
  r.schritt();
  assert.deepEqual([mensch(r, gefangen).faenge, mensch(r, flieht).ort], [GLASWERTE.leben, 'frei']);
}
beide('der letzte Fang und die letzte Flucht im selben Takt: unentschieden', () => {
  const r = runde(2);
  gleichzeitig(r, 0, 1);
  assert.deepEqual(r.welt.ergebnis, { sieger: 'unentschieden', grund: 'geteilt' });
});

beide('Zeit um: Wer schon im Ausgang steckt oder im Garten ist, hat noch einen Augenblick bis zum Tor, wer davor steht, nicht', () => {
  for (const [wo, rennt, sieger] of [['im Ausgang', true, 'menschen'], ['im Garten', true, 'menschen'], ['im Garten', false, 'alien'], ['davor', true, 'alien']] as const) {
    const r = runde(1), f = mensch(r, 0);
    takte(r, RUNDE.dauer * TAKT - 2 - r.welt.takt);
    vorKlappe(r, 0);
    if (wo === 'im Garten') versetze(f, { ...VOR_TOR, x: VOR_TOR.x + 4 });
    if (wo === 'im Ausgang') tun(r, 0);
    takte(r, 2);
    assert.deepEqual([r.vorbei, r.welt.uhr.rest], [wo === 'davor', 0]);
    if (wo === 'im Ausgang') { takte(r, sekunden(HINDURCH)); versetze(f, VOR_TOR); }
    if (rennt) laufe(r, 0, -1);
    bis(r, () => r.vorbei, sekunden(GARTENWERTE.nachspiel) + 2);
    if (!rennt) assert.ok(Math.abs(r.welt.zeit - RUNDE.dauer - GARTENWERTE.nachspiel) < 2 * DT);
    assert.deepEqual(r.welt.ergebnis, { sieger, grund: sieger === 'alien' ? 'zeitUm' : 'entkommen' }, wo);
  }
});

beide('Zeit um: Wer noch drin ist, bleibt beim Alien, und die Mehrheit entscheidet', () => {
  for (const [zahl, fliehen, sieger] of [[2, 1, 'unentschieden'], [3, 1, 'alien'], [3, 2, 'menschen'], [5, 2, 'alien']] as const) {
    const r = runde(zahl);
    for (let id = 0; id < fliehen; id++) fliehe(r, id as MenschId);
    assert.ok(!r.vorbei);
    versetze(mensch(r, fliehen as MenschId), FELD);
    takte(r, RUNDE.dauer * TAKT - r.welt.takt + 1);
    assert.deepEqual(r.welt.ergebnis, { sieger, grund: 'zeitUm' });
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
  knackeBis(r, [2], () => r.welt.glaeser[0]!.fortschritt > 0.3);
  // Auch der Befreier darf den Platz wechseln; seine Hand ist dann vom Glas, niemand hängt halb am Knopf.
  r.setzeBot(2, true);
  r.setzeBot(2, false);
  r.schritt();
  assert.deepEqual([mensch(r, 1).zustand, r.welt.glaeser[0]!.fortschritt], ['steht', 0]);
  bis(r, () => f.imGlas === null);
});

nachVertrag('niemand hängt je ohne Ausweg fest: 18 wilde Runden, jede Figur, jeder Takt', () => {
  let faenge = 0, befreit = 0, frei = 0, dreimal = 0;
  for (let nr = 0; nr < 18; nr++) {
    const zahl = ((nr % 3) + 1) as 1 | 2 | 3, r = runde(zahl, nr), zufall = zufallAus(1000 + nr), inHand = [0, 0, 0], imGlas = [0, 0, 0], haende = [0, 1, 2].map(() => neueKnackhand());
    // In der Hälfte der Runden steht das Haus offen, sonst käme in dem Durcheinander niemand hinaus.
    if (nr % 2) for (const d of r.welt.durchgaenge) d.zustand = 'offen';
    while (!r.vorbei) {
      const w = r.welt, { fest } = kontext(r);
      for (const f of w.menschen) {
        if (f.ort !== 'haus') continue;
        const p = zufall(), los = f.imGlas === null && f.zustand !== 'zappelt' && !f.gang;
        if (f.knack && f.tutAn && p < 0.3) { const zug = knackzug(haende[f.id]!, knackSicht(f)!, w.zeit, GEUEBT, zufall); if (zug) r.handeln(f.sitz, { art: 'knack', nr: f.knack.nr + 1, zug }); }
        else if (p < 0.02) tun(r, f.id);
        else if (p < 0.05) zappeln(r, f.id);
        else if (p < 0.06) r.handeln(f.sitz, { art: 'laufen', x: zufall() * 2 - 1, z: zufall() * 2 - 1, springen: zufall() < 0.5 });
        else if (p < 0.0608 && los) { const d = DURCHGAENGE[Math.floor(zufall() * DURCHGAENGE.length)]!; if (w.durchgaenge[d.nr]!.zustand !== 'offen' && nr % 2) continue; versetze(f, d.a); laufe(r, f.id, 0); tun(r, f.id); }
        else if (p < 0.2 && los && imGarten(f)) { versetze(f, VOR_TOR); laufe(r, f.id, -1); }
        else if (p < 0.064 && los) { ansGlas(r, f.id, zufall() < 0.5 ? 0 : 3); laufe(r, f.id, 0); tun(r, f.id); }
      }
      const greifbar = w.menschen.filter((f) => f.ort === 'haus' && f.imGlas === null && f.y > -0.5 && w.zeit >= f.unangreifbarBis);
      if (!w.alien.traegt && greifbar.length && zufall() < 0.004) packe(r, greifbar[Math.floor(zufall() * greifbar.length)]!.id);
      else if (w.alien.traegt && zufall() < 0.05) { const g = GLAESER[zufall() < 0.5 ? 0 : 3]!; handNach(r, zufall() < 0.7 ? g.x : zufall() * 80 - 6, g.z); if (zufall() < 0.7) lasse(r); }
      if (zufall() < 0.001) r.setzeBot(1, !r.sitze[1]!.bot);
      r.schritt();
      for (const f of w.menschen) {
        inHand[f.id] = f.zustand === 'zappelt' ? inHand[f.id]! + 1 : 0;
        imGlas[f.id] = f.imGlas !== null ? imGlas[f.id]! + 1 : 0;
        assert.ok(inHand[f.id]! <= sekunden(TRAGEN.hoechstens), `Runde ${nr}: ${f.id} hängt in der Hand`);
        assert.ok(imGlas[f.id]! <= sekunden(GLASWERTE.dauer), `Runde ${nr}: ${f.id} hängt im Glas`);
        assert.equal(f.faenge >= GLASWERTE.leben, f.ort === 'raus');
        assert.equal(f.zustand === 'im_glas', f.imGlas !== null);
        assert.equal(w.glaeser.filter((g) => g.insassen.includes(f.id)).length, f.imGlas === null ? 0 : 1);
        if (f.ort === 'haus' && f.amBoden && !f.gang && f.imGlas === null && inHand[f.id] === 0) assert.ok(istFrei(f.x, f.y, f.z, fest) || istFrei(f.x, f.y + MENSCH.stufe, f.z, fest), `Runde ${nr}: ${f.id} steckt in etwas bei ${f.x} ${f.y} ${f.z}, ${f.zustand}`);
      }
    }
    faenge += ereignisse(r, 'imGlas').length;
    befreit += ereignisse(r, 'befreit').filter((e) => e.von.length).length;
    frei += ereignisse(r, 'entkommen').length;
    dreimal += ereignisse(r, 'behalten').length;
  }
  assert.ok(faenge > 30 && befreit > 3 && frei > 2 && dreimal > 3, `prüft zu wenig: ${faenge} ${befreit} ${frei} ${dreimal}`);
});

beide('die Sicht nennt, wann ein Glas von selbst aufgeht', () => {
  const r = runde(2);
  assert.deepEqual(r.sichtFuer(0).zusatz.glas, { offenUm: [null, null, null, null] });
  insGlas(r, 0, 1);
  assert.deepEqual(r.sichtFuer(1).zusatz.glas, { offenUm: [null, r.welt.zeit + GLASWERTE.dauer, null, null] });
});

// ---------------------------------------------------------------- Auszeichnungen

const auszeichnungen = (r: Runde): Auszeichnung[] => (r.sichtFuer(0).zusatz.wertung?.auszeichnungen ?? []) as unknown as Auszeichnung[];
const kurz = (r: Runde): [number, string][] => auszeichnungen(r).map((a) => [a.sitz, a.art]);
const abpfeifen = (r: Runde): void => { r.welt.ergebnis = { sieger: 'alien', grund: 'zeitUm' }; r.schritt(); };

beide('Auszeichnungen erst am Ende, je Person höchstens eine, alle verschieden', () => {
  const r = runde(3), k = kontext(r);
  // Sucht die Hand woanders, ist niemand im Versteck.
  handNach(r, 60, 40);
  k.melde({ art: 'befreit', mensch: 2, glas: 0, von: [0] });
  k.melde({ art: 'befreit', mensch: 2, glas: 0, von: [1] });
  // Knackt eine Sekunde an der Klappe.
  versetze(mensch(r, 0), KLAPPE.a);
  ruesteAus(r);
  r.welt.durchgaenge[KLAPPE.nr]!.zustand = 'verriegelt';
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
  handNach(r, KLAPPE.a.x + 1, KLAPPE.a.z);
  takte(r, sekunden(HINDURCH));
  versetze(mensch(r, 0), VOR_TOR);
  laufe(r, 0, -1);
  bis(r, () => r.vorbei, 5);
  const flucht = auszeichnungen(r).find((a) => a.art === 'knappsteFlucht')!;
  assert.equal(flucht.sitz, 1);
  assert.ok(flucht.wert >= 1 && flucht.wert <= ALIEN.lauerNaehe);

  // Beide unter einem Tisch, aber nur über einem sucht die Hand.
  const s = rundeMitAlien(2), [hier, dort] = DINGE.filter((d) => d.art === 'bank') as [Ding, Ding];
  versetze(mensch(s, 0), { x: hier.x, y: 0, z: hier.z });
  versetze(mensch(s, 1), { x: dort.x, y: 0, z: dort.z });
  handNach(s, hier.x, hier.z);
  takte(s, 60 + sekunden(MENSCH.untertauchen));
  abpfeifen(s);
  const versteck = auszeichnungen(s).find((a) => a.art === 'bestesVersteck')!;
  assert.equal(versteck.sitz, 1);
  assert.ok(versteck.wert >= 2.9);

  const t = runde(2);
  versetze(mensch(t, 1), { x: 24.5, y: 0, z: 17.5 });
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
