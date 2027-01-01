/** Die Spiele der Menschen für sich, ohne Runde: ob jede Aufgabe zu schaffen ist, und ob man an der Aufgabe vorbeikommt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anteil, knackSchritt, knackZug, neueKnackaufgabe, type Knackurteil } from '../src/jagd/knack/index.js';
import { aufBahn } from '../src/jagd/knack/draht.js';
import { STAPELUNGEN, bedeckt, latteBei, ueberdeckt } from '../src/jagd/knack/latten.js';
import { gewirr, knopfOrt } from '../src/jagd/knack/knoten.js';
import { gruen, zeigerOrt } from '../src/jagd/knack/schloss.js';
import { abstand, besteLinie, einerGenuegt, liegtRichtig } from '../src/jagd/knack/trennen.js';
import { striche } from '../src/jagd/knack/tresor.js';
import { passtZu, welleBei } from '../src/jagd/knack/welle.js';
import { staubfeld } from '../src/jagd/knack/wischen.js';
import type { Gewichte, KnackArt, Knackaufgabe, KnackZug, SchlossAufgabe, Seite, Stelle } from '../src/jagd/typen.js';
import { DT, KARTONWERTE, KNACK, KNACKEN, KNACKFELD, KNACKSPIELE } from '../src/jagd/werte.js';
import { knackzug, neueKnackhand } from '../src/jagd/bots/knacker.js';
import { zufallAus } from '../src/zufall.js';
import { GEUEBT } from './jagd-hilfe.js';

type Von<A extends KnackArt> = Extract<Knackaufgabe, { art: A }>;
const neu = <A extends KnackArt>(art: A, startwert = 1, zeit = 0): Von<A> => neueKnackaufgabe(art, zufallAus(startwert * 31), zeit) as Von<A>;
const FELD = ([x, y]: Stelle): boolean => x >= 0 && x <= KNACKFELD.b && y >= 0 && y <= KNACKFELD.h;

test('Jedes Spiel ist mit dem zu schaffen, was in der Sicht steht, und dauert einen geübten Menschen zwischen einer und fünf Sekunden', () => {
  for (const art of KNACKSPIELE) for (let s = 1; s <= 60; s++) {
    const a = neu(art, s), hand = neueKnackhand(), zufall = zufallAus(s);
    let zeit = 0, davor = 0;
    for (; anteil(a) < 1; zeit += DT) {
      assert.ok(zeit < 6, `${art} ${s}`);
      const zug = knackzug(hand, { ziel: { art: 'kasten', nr: 0 }, aufgabe: a, nr: 0, gesperrtBis: 0 }, zeit, GEUEBT, zufall);
      if (zug) assert.notEqual(knackZug(a, zug, zeit), 'falsch', `${art} ${s} nach ${zeit} s`);
      assert.ok(anteil(a) >= davor && anteil(a) <= 1, `${art}: Der Fortschritt geht nie zurück`);
      davor = anteil(a);
    }
    assert.ok(zeit >= KNACKEN.mindestens && zeit <= 5, `${art} ${s}: ${zeit} s`);
    // Ist es geschafft, nimmt es nichts mehr an.
    assert.equal(knackZug(a, { spiel: art, um: zeit, nr: 0, feld: 0, punkte: [0, 0], neu: true, stand: 0, druck: null, gewichte: [0, 0, 0], ort: [0, 0], wellen: 2, hoehe: 20 } as unknown as KnackZug, zeit), 'nichts');
    assert.equal(knackSchritt(a, zeit + 9), 'nichts');
  }
});

test('Ein Zug für ein anderes Spiel ist ein Nachzügler und kein Fehler; gewürfelt wird nur am Anfang', () => {
  for (const art of KNACKSPIELE) {
    const a = neu(art), vorher = structuredClone(a);
    assert.equal(knackZug(a, art === 'schloss' ? { spiel: 'merken', feld: 0, um: 1 } : { spiel: 'schloss', um: 1 }, 1), 'nichts');
    assert.deepEqual(a, vorher);
    // Was in der Aufgabe steht, geht unverändert als JSON über die Leitung.
    assert.deepEqual(JSON.parse(JSON.stringify(a)), a);
  }
});

// ---------------------------------------------------------------- Schloss

test('Schloss: Der Zeiger pendelt gleichmäßig, jedes grüne Feld bleibt lange genug grün, und das nächste liegt woanders', () => {
  const b: SchlossAufgabe = { art: 'schloss', seit: 10, tempo: 0.5, felder: [0, 0.5, 0], treffer: 0 };
  assert.deepEqual([9, 10, 11, 12, 13, 14, 15].map((t) => zeigerOrt(b, t)), [0, 0, 0.5, 1, 0.5, 0, 0.5]);
  assert.deepEqual([knackZug(b, { spiel: 'schloss', um: 11 }, 11), knackZug(b, { spiel: 'schloss', um: 10.2 }, 10.2), b.treffer], ['falsch', 'gut', 1]);
  assert.equal(gruen(b).von, 0.5);
  for (let s = 0; s < 500; s++) {
    const a = neu('schloss', s);
    assert.ok(a.felder.length === KNACK.schloss.treffer && KNACK.schloss.breite / a.tempo >= 0.15);
    a.felder.forEach((f, i) => assert.ok(f >= 0 && f + KNACK.schloss.breite <= 1 + 1e-9 && (i === 0 || Math.abs(f - a.felder[i - 1]!) >= KNACK.schloss.breite), `${a.felder}`));
  }
});

// ---------------------------------------------------------------- Wischen

test('Wischen: Zwei Schichten, jede braucht einen eigenen Strich; stillhalten und auf der Stelle tippen putzt nichts', () => {
  const a = neu('wischen'), [x, y] = staubfeld(14), summe = (): number => a.staub.reduce((n, s) => n + s, 0), voll = summe();
  const wisch = (neuer: boolean, ...punkte: number[]): Knackurteil => knackZug(a, { spiel: 'wischen', punkte, neu: neuer, um: 0 }, 0);
  assert.equal(voll, KNACK.wischen.spalten * KNACK.wischen.zeilen * KNACK.wischen.schichten);
  assert.equal(wisch(true, x, y), 'weiter');
  const nachTipp = summe();
  for (let i = 0; i < 20; i++) assert.equal(wisch(false, x, y), 'nichts', 'der Lappen liegt still');
  assert.equal(summe(), nachTipp);
  // Ein schneller Strich quer über die Karte lässt keine Lücken, auch mit nur zwei Punkten.
  assert.equal(wisch(true, 0, y, KNACKFELD.b, y), 'weiter');
  assert.ok(Array.from({ length: KNACK.wischen.spalten }, (_, i) => a.staub[KNACK.wischen.spalten + i]!).every((s) => s < KNACK.wischen.schichten));
  assert.ok(anteil(a) > 0 && anteil(a) < 0.5);
  // Einmal rundherum genügt nicht.
  const b = neu('wischen');
  for (const zeile of [0, 1, 2, 3]) knackZug(b, { spiel: 'wischen', punkte: [0, staubfeld(zeile * 12)[1], KNACKFELD.b, staubfeld(zeile * 12)[1]], neu: true, um: 0 }, 0);
  assert.ok(anteil(b) < 1);
});

// ---------------------------------------------------------------- Latten

test('Latten: Zwei Bretter liegen deutlich übereinander oder gar nicht, jedes ist an einer freien Stelle zu treffen, und eines geht immer', () => {
  assert.ok(STAPELUNGEN.length >= 24, `${STAPELUNGEN.length}`);
  for (const bretter of STAPELUNGEN) {
    const a: Von<'latten'> = { art: 'latten', bretter: [...bretter], weg: bretter.map(() => false) };
    for (const [i, l] of bretter.entries()) {
      for (const m of bretter.slice(i + 1)) { const n = ueberdeckt(l, m); assert.ok(n <= 0 || n >= 20, `${n} Einheiten übereinander: Das erkennt niemand.`); }
      // Aufs Sichtbare getippt, trifft man genau dieses Brett.
      let trifft = false;
      for (let k = -9; k <= 9 && !trifft; k++) { const p: Stelle = [l.x + (Math.cos(l.winkel) * l.lang * k) / 20, l.y + (Math.sin(l.winkel) * l.lang * k) / 20]; trifft = FELD(p) && latteBei(a, p) === i; }
      assert.ok(trifft, 'ganz verdeckt');
    }
    // Von oben nach unten abgeräumt ist nie eines falsch, und am Anfang sind höchstens zwei frei.
    assert.ok(bretter.filter((_, i) => !bedeckt(a, i)).length <= 2);
    for (let i = bretter.length - 1; i >= 0; i--) assert.equal(knackZug(a, { spiel: 'latten', nr: i, um: 0 }, 0), 'gut');
    assert.equal(anteil(a), 1);
  }
  const a = neu('latten'), unten = a.bretter.findIndex((_, i) => bedeckt(a, i));
  assert.equal(knackZug(a, { spiel: 'latten', nr: unten, um: 0 }, 0), 'falsch');
  assert.ok(a.weg.every((w) => !w) && latteBei(a, [-50, -50]) === null);
});

// ---------------------------------------------------------------- Draht

test('Draht: Der Weg liegt ganz auf der Karte, rechts bleibt Platz für den Finger, und über eine Wand springt auch ein schneller nicht', () => {
  for (let s = 0; s < 300; s++) {
    const a = neu('draht', s), rand = KNACK.draht.schlitz / 2;
    for (const [i, [x, y]] of a.bahn.entries()) {
      assert.ok(x >= rand / 2 && y >= rand - 6 && y <= KNACKFELD.h - rand + 6, `${x} ${y}`);
      if (i > 0) assert.ok(x < a.bahn[i - 1]![0], 'immer weiter nach links');
    }
    // Wer den Finger am Griff hat, mindestens so weit rechts davon, bleibt damit auf der Karte.
    assert.ok(a.bahn[0]![0] + KNACK.draht.griffAb <= KNACKFELD.b - 20);
    // Geradewegs zum Ziel, mitten durch die Wände.
    const ziel = a.bahn.at(-1)!;
    assert.equal(knackZug(a, { spiel: 'draht', punkte: [...ziel], um: 0 }, 0), 'falsch');
    assert.deepEqual(a.spitze, a.bahn[0], 'zurück an den Anfang, der letzte Bogen');
  }
});

test('Draht: Nach einem Fehler geht es am letzten geschafften Bogen weiter, und was geschafft war, zählt noch', () => {
  const a = neu('draht'), zieh = (...punkte: number[]): Knackurteil => knackZug(a, { spiel: 'draht', punkte, um: 0 }, 0);
  const [p0, p1, p2] = a.bahn as [Stelle, Stelle, Stelle], mitte = (p: Stelle, q: Stelle): Stelle => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  assert.equal(zieh(...mitte(p0, p1), ...p1, ...mitte(p1, p2)), 'weiter');
  const weit = anteil(a);
  assert.ok(weit > 0.2 && a.bogen === 1);
  assert.equal(zieh(a.spitze[0], a.spitze[1] < 70 ? 140 : 0, 0, 0), 'falsch');
  const danach = anteil(a);
  assert.deepEqual(a.spitze, p1);
  assert.ok(danach >= weit && danach < 1);
  // Zurück darf man; das bringt nichts, schadet aber auch nicht.
  assert.equal(zieh(...mitte(p0, p1)), 'nichts');
  assert.ok(anteil(a) === danach && aufBahn(a.bahn, a.spitze).daneben < 1);
});

// ---------------------------------------------------------------- Tresor

test('Tresor: Die fünf Striche sind genau die Zone; drinbleiben öffnet, auch losgelassen, darüberfahren nicht', () => {
  for (let s = 0; s < 300; s++) {
    const a = neu('tresor', s), weg = Math.abs(a.stand - a.ort);
    assert.ok((a.stand === 0 || a.stand === 1) && weg >= KNACK.tresor.ort.von - 1e-9 && weg <= KNACK.tresor.ort.bis + 1e-9);
    assert.ok(striche(a) < 5, 'nie gleich am Anfang richtig');
  }
  const a = neu('tresor'), halten = KNACK.tresor.halten, zone = KNACK.tresor.striche.at(-1)!;
  const schiebe = (stand: number, um: number): Knackurteil => knackZug(a, { spiel: 'tresor', stand, um }, um);
  // Langsam ganz hinüber: Durch die Zone dauert es weniger als `halten`.
  for (let i = 0; i <= 20; i++) assert.notEqual(schiebe(a.stand === 0 || i > 0 ? i / 20 : 1 - i / 20, i * 0.05), 'gut');
  assert.equal(anteil(a), 0);
  assert.equal(schiebe(a.ort + zone * 0.9, 2), 'weiter');
  assert.equal(striche(a), 5);
  assert.equal(schiebe(a.ort + zone * 1.1, 2.1), 'weiter');
  assert.equal(striche(a), 4);
  assert.equal(schiebe(a.ort, 3), 'weiter');
  assert.deepEqual([knackSchritt(a, 3 + halten - 0.05), knackSchritt(a, 3 + halten)], ['nichts', 'gut']);
  assert.equal(anteil(a), 1);
  // Kommt das Weiterschieben erst nach der Zeit an, war es trotzdem lange genug.
  const b = neu('tresor');
  knackZug(b, { spiel: 'tresor', stand: b.ort, um: 1 }, 1);
  assert.equal(knackZug(b, { spiel: 'tresor', stand: 0, um: 1.4 }, 1.4), 'gut');
});

// ---------------------------------------------------------------- Merken

test('Merken: Solange die Klappen offen stehen, zählt kein Tipp; nach einem Fehler zeigen sie es noch einmal, Gefundenes bleibt', () => {
  const a = neu('merken', 3, 10), tippe = (feld: number, um: number): Knackurteil => knackZug(a, { spiel: 'merken', feld, um }, um), falsch = [0, 1, 2, 3].find((i) => !a.ziele.includes(i))!;
  assert.equal(new Set(a.ziele).size, KNACK.merken.raeder);
  assert.equal(tippe(a.ziele[0]!, 10.5), 'nichts');
  assert.equal(tippe(a.ziele[0]!, 11), 'gut');
  assert.equal(tippe(a.ziele[0]!, 11.1), 'nichts', 'schon offen');
  assert.equal(tippe(falsch, 11.2), 'falsch');
  assert.deepEqual([a.gefunden, a.zeigtBis], [[a.ziele[0]], 11.2 + KNACKEN.sperre]);
  assert.equal(tippe(a.ziele[1]!, 11.5), 'nichts');
  // Die Reihenfolge ist egal.
  assert.deepEqual([tippe(a.ziele[2]!, 12), tippe(a.ziele[1]!, 12.1), anteil(a)], ['gut', 'gut', 1]);
});

// ---------------------------------------------------------------- Wippe

/** Drückt nach Uhr statt nach Augenmaß; liefert, wann der Riegel aufging, oder null. */
function blind(startwert: number, druck: (zeit: number) => Seite | null, bis = 20): number | null {
  const a = neu('wippe', startwert);
  for (let zeit = 0; zeit < bis; zeit += 1 / 40) { knackZug(a, { spiel: 'wippe', druck: druck(zeit), um: zeit }, zeit); if (anteil(a) >= 1) return zeit; }
  return null;
}
test('Wippe: Wer nichts tut, eine Seite festhält oder blind hin und her drückt, bekommt den Riegel nicht auf', () => {
  const wechsel = (hz: number) => (zeit: number): Seite => (Math.floor(zeit * hz) % 2 ? 'links' : 'rechts');
  const faelle: readonly (readonly [string, (zeit: number) => Seite | null, number])[] = [['nichts', () => null, 0], ['links', () => 'links', 0], ['5 je Sekunde', wechsel(5), 0], ['8 je Sekunde', wechsel(8), 0], ['3 je Sekunde', wechsel(3), 0.03], ['2 je Sekunde', wechsel(2), 0.08]];
  for (const [was, druck, hoechstens] of faelle) {
    let auf = 0;
    for (let s = 1; s <= 200; s++) if (blind(s, druck) !== null) auf++;
    assert.ok(auf <= hoechstens * 200, `${was}: ${auf} von 200 in 20 s`);
  }
});

test('Wippe: Gerät und Server rechnen in denselben Schritten, egal wie oft sie nachsehen; ein Sturz kostet das Gehaltene', () => {
  const a = neu('wippe', 4), b = structuredClone(a);
  for (let zeit = 0; zeit < 0.7; zeit += 0.013) knackSchritt(a, zeit);
  knackSchritt(a, 0.7);
  knackSchritt(b, 0.7);
  assert.deepEqual(a, b);
  assert.ok(a.gehalten > 0 && anteil(a) === 0, 'halb gehalten ist nicht halb offen');
  const { hin } = a;
  let zeit = 0.7;
  while (knackSchritt(a, zeit) !== 'falsch') { zeit += DT; assert.ok(zeit < 1.5); }
  assert.deepEqual([a.gehalten, a.hin, a.druck], [0, -hin, null]);
  // Solange gesperrt ist, liegt er still.
  const { lage } = a;
  knackSchritt(a, zeit + KNACKEN.sperre - DT);
  assert.equal(a.lage, lage);
  knackSchritt(a, zeit + KNACKEN.sperre + 0.2);
  assert.notEqual(a.lage, lage);
});

// ---------------------------------------------------------------- Trennen

test('Trennen: Jede Aufgabe hat eine Linie mit Platz zu beiden Seiten, fängt mit mindestens zwei falschen an, und die Punkte liegen auseinander', () => {
  let einer = 0;
  for (let s = 0; s < 500; s++) {
    const a = neu('trennen', s), beste = besteLinie(a.punkte), g = a.gewichte;
    assert.deepEqual([a.punkte.length, a.punkte.filter((p) => p.stern).length], [2 * KNACK.trennen.jeSorte, KNACK.trennen.jeSorte]);
    for (const [i, p] of a.punkte.entries()) {
      assert.ok(Math.abs(p.x) <= 0.85 && Math.abs(p.y) <= 0.85, `${p.x} ${p.y}`);
      for (const q of a.punkte.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= 0.3, `${s}: zwei Punkte aufeinander`);
      assert.ok(Math.abs(abstand(beste, p)) >= 0.17 && liegtRichtig(beste, p), `${s}: zu eng für einen Daumen`);
    }
    assert.ok(a.punkte.filter((p) => !liegtRichtig(g, p)).length >= 2);
    assert.ok([...g, ...beste].every((v) => Math.abs(v) <= 1));
    if (einerGenuegt(g, a.punkte)) einer++;
    // Neben der besten Stellung bleibt an jedem Regler ein gutes Stück, in dem es auch stimmt: vom ganzen Weg mindestens ein Fünfzehntel.
    beste.forEach((v, nr) => {
      let breit = 0;
      for (let w = -1; w <= 1; w += 0.01) if (a.punkte.every((p) => liegtRichtig(beste.map((b, i) => (i === nr ? w : b)) as Gewichte, p))) breit += 0.01;
      assert.ok(breit >= 0.13, `${s}: Regler ${nr} bei ${v}, nur ${breit}`);
    });
  }
  assert.ok(einer <= 2, `${einer} von 500 gehen mit einem einzigen Regler auf`);
});

test('Trennen: Die Seite zählt, Schieben allein trennt nichts, und wer nur vorbeidreht, hat noch nichts', () => {
  const a = neu('trennen'), gut = besteLinie(a.punkte), falschHerum = gut.map((v) => -v) as Gewichte, { halten } = KNACK.trennen;
  const dreh = (gewichte: Gewichte, um: number): Knackurteil => knackZug(a, { spiel: 'trennen', gewichte, um }, um);
  assert.equal(dreh(falschHerum, 1), 'weiter');
  assert.ok(a.drinSeit === null && a.punkte.every((p) => !liegtRichtig(falschHerum, p)));
  assert.equal(dreh([0, 0, 1], 1.1), 'weiter');
  assert.ok(a.drinSeit === null && a.punkte.every((p) => liegtRichtig([0, 0, 1], p) === p.stern), 'ohne Richtung gehört alles einer Sorte');
  assert.deepEqual([dreh(gut, 2), dreh(falschHerum, 2 + halten - 0.1), dreh(gut, 3), knackSchritt(a, 3 + halten - 0.05), anteil(a)], ['weiter', 'weiter', 'weiter', 'nichts', 0]);
  assert.deepEqual([knackSchritt(a, 3 + halten), anteil(a)], ['gut', 1]);
});

// ---------------------------------------------------------------- Knoten

/** Der beste Zug mit einem Knopf, auf einem Gitter gesucht. */
function einZug(knoepfe: readonly Stelle[]): Stelle[] {
  let beste = [...knoepfe], wert = Infinity;
  for (let nr = 0; nr < knoepfe.length; nr++) for (let x = 20; x <= 340; x += 20) for (let y = 20; y <= 120; y += 10) {
    const k = knoepfe.map((o, i): Stelle => (i === nr ? [x, y] : o)), g = gewirr(k), w = g.kreuze.length + g.faeden.size;
    if (w < wert) { wert = w; beste = k; }
  }
  return beste;
}
test('Knoten: Jede Schnur kreuzt sich am Anfang mindestens dreimal, liegt ganz auf der Karte und ist mit wenigen Knöpfen entwirrt', () => {
  const zuege = [0, 0, 0, 0];
  for (let s = 0; s < 120; s++) {
    let { knoepfe } = neu('knoten', s), n = 0;
    assert.ok(gewirr(knoepfe).kreuze.length >= 3, `${s}`);
    for (const k of knoepfe) assert.deepEqual(knopfOrt(k), k);
    for (const [i, k] of knoepfe.entries()) for (const l of knoepfe.slice(i + 1)) assert.ok(Math.hypot(k[0] - l[0], k[1] - l[1]) >= 32, `${s}: zwei Knöpfe aufeinander`);
    for (; gewirr(knoepfe).faeden.size > 0; n++) { assert.ok(n < 3, `${s} hängt fest`); knoepfe = einZug(knoepfe); }
    zuege[n]!++;
  }
  assert.ok(zuege[0] === 0 && zuege[1]! < 60, `Meist braucht es mehr als einen Knopf: ${zuege}`);
});

test('Knoten: Ein Knopf bleibt auf der Karte, ein Faden darf unter keinem fremden durch, und erst wenn es so bleibt, ist es geschafft', () => {
  const quadrat: Stelle[] = [[40, 30], [180, 30], [320, 30], [320, 110], [180, 110], [40, 110]], a: Von<'knoten'> = { ...neu('knoten'), knoepfe: structuredClone(quadrat) }, { halten } = KNACK.knoten;
  assert.deepEqual(gewirr(quadrat), { kreuze: [], drauf: new Set(), faeden: new Set() });
  const zieh = (nr: number, ort: Stelle, um: number): Knackurteil => knackZug(a, { spiel: 'knoten', nr, ort, um }, um);
  assert.equal(zieh(1, [-500, 900], 1), 'weiter');
  assert.deepEqual(a.knoepfe[1], [KNACK.knoten.rand, KNACKFELD.h - KNACK.knoten.rand]);
  assert.ok(gewirr(a.knoepfe).faeden.size > 0 && a.drinSeit === null);
  // Genau auf dem Faden gegenüber: Er kreuzt nichts, aber man sähe nicht, ob der Faden hindurchläuft.
  zieh(1, [250, 100], 2);
  assert.deepEqual([[...gewirr(a.knoepfe).drauf], a.drinSeit], [[1], null]);
  assert.deepEqual([zieh(1, [180, 30], 3), zieh(1, [180, 30], 3.1), knackSchritt(a, 3 + halten - 0.05), knackSchritt(a, 3 + halten), anteil(a)], ['weiter', 'nichts', 'nichts', 'gut', 1]);
});

// ---------------------------------------------------------------- Welle

test('Welle: Am Anfang stimmt weder Länge noch Höhe, das Ziel ist mit einem Zug zu erreichen, und beide Wellen bleiben auf der Karte', () => {
  const { wellen: W, hoehe: H } = KNACK.welle;
  for (let s = 0; s < 500; s++) {
    const a = neu('welle', s);
    assert.deepEqual(passtZu(a), { wellen: false, hoehe: false });
    for (const f of [a.hier, a.ziel]) {
      assert.ok(f.wellen >= W.von && f.wellen <= W.bis && f.hoehe >= H.von && f.hoehe <= H.bis, JSON.stringify(f));
      for (let x = 0; x <= KNACKFELD.b; x += 5) assert.ok(FELD([x, welleBei(f, x)]));
    }
    assert.ok(Math.abs(a.hier.wellen - a.ziel.wellen) <= W.weg.bis + 0.01 && Math.abs(a.hier.hoehe - a.ziel.hoehe) <= H.weg.bis + 0.01);
  }
});

test('Welle: Nur Länge oder nur Höhe genügt nicht, und beides muss kurz so bleiben', () => {
  const a = neu('welle'), { ziel, hier } = structuredClone(a), { halten, wellen: { genau } } = KNACK.welle;
  const zieh = (wellen: number, hoehe: number, um: number): Knackurteil => knackZug(a, { spiel: 'welle', wellen, hoehe, um }, um);
  zieh(ziel.wellen, hier.hoehe, 1); assert.deepEqual([passtZu(a), a.drinSeit], [{ wellen: true, hoehe: false }, null]);
  zieh(hier.wellen, ziel.hoehe, 2); assert.deepEqual([passtZu(a), a.drinSeit], [{ wellen: false, hoehe: true }, null]);
  assert.deepEqual([zieh(ziel.wellen + genau * 0.9, ziel.hoehe, 3), knackSchritt(a, 3 + halten - 0.05), zieh(ziel.wellen + genau * 1.2, ziel.hoehe, 3.32), a.drinSeit], ['weiter', 'nichts', 'weiter', null]);
  assert.deepEqual([zieh(ziel.wellen, ziel.hoehe, 4), knackSchritt(a, 4 + halten), anteil(a)], ['weiter', 'gut', 1]);
});
