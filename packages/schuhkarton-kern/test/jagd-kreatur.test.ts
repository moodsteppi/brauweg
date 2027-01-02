/** Das Terrarium und die Kreatur darin: die drei Aufgaben, der Lärm nach einem Fehler, die Flucht, das Einfangen und was das Alien davon erfährt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, FEST, KREATURNETZ, KREATURPLATZ, STREICHE, TERRARIUM, TERRARIUMPLATZ, dingFlaeche, freieSicht, imKarton, istFrei, kreisGegen, raumBei } from '../src/jagd/arena.js';
import { WARTEPLATZ, GLASHAUS, KLAPPE } from '../src/jagd/biosphaere.js';
import { knackzug, neueKnackhand } from '../src/jagd/bots/knacker.js';
import { anteil, knackSchritt, knackZug, neueKnackaufgabe, type Knackurteil } from '../src/jagd/knack/index.js';
import { aufBahn } from '../src/jagd/knack/draht.js';
import { aufLinie } from '../src/jagd/knack/schnitt.js';
import { heimflug, hinaus } from '../src/jagd/kreatur.js';
import { weg } from '../src/jagd/kreaturwege.js';
import { leseAktion } from '../src/jagd/protokoll.js';
import { istVerborgen } from '../src/jagd/sicht.js';
import { MOMOTISCH } from '../src/jagd/terrarienraum.js';
import type { Runde } from '../src/jagd/runde.js';
import type { GloeckchenAufgabe, HakenAufgabe, KnackZug, Knackaufgabe, Mensch, SchnittAufgabe, Stelle, TerrariumArt } from '../src/jagd/typen.js';
import { DT, KNACK, KREATUR, TERRARIUMFELD, TERRARIUMSPIELE, TERRARIUMWERTE, TAKT } from '../src/jagd/werte.js';
import { versetze } from '../src/jagd/welt.js';
import { zufallAus } from '../src/zufall.js';
import { GEUEBT, IM_KARTON, gemeldet, greife, handUeber, knackeBis, raeumeAus, runde, rundeMitAlien, takte } from './jagd-hilfe.js';

const neu = (art: TerrariumArt, s = 1): Knackaufgabe => neueKnackaufgabe(art, zufallAus(s * 37), 0);
const laenge = (l: readonly Stelle[]): number => l.reduce((s, p, i) => (i === 0 ? 0 : s + Math.hypot(p[0] - l[i - 1]![0], p[1] - l[i - 1]![1])), 0);
const entlang = (l: readonly Stelle[], weit: number): Stelle => {
  for (let i = 1; i < l.length; i++) {
    const [ax, ay] = l[i - 1]!, [bx, by] = l[i]!, d = Math.hypot(bx - ax, by - ay);
    if (weit <= d) return [ax + ((bx - ax) * weit) / d, ay + ((by - ay) * weit) / d];
    weit -= d;
  }
  return l.at(-1)!;
};

// ---------------------------------------------------------------- Die drei Aufgaben

test('Terrarium: Jede Aufgabe ist lautlos zu schaffen, mit dem, was in der Sicht steht, und dauert vier bis vierzehn Sekunden', (t) => {
  for (const art of TERRARIUMSPIELE) {
    let laengste = 0;
    for (let s = 1; s <= 60; s++) {
      const a = neu(art, s), hand = neueKnackhand(), zufall = zufallAus(s);
      let zeit = 0, davor = 0;
      for (; anteil(a) < 1; zeit += DT) {
        assert.ok(zeit < 16, `${art} ${s}: ${anteil(a)}`);
        const zug = knackzug(hand, { ziel: { art: 'terrarium', nr: 0 }, aufgabe: a, nr: 0, gesperrtBis: 0 }, zeit, GEUEBT, zufall);
        if (zug) assert.notEqual(knackZug(a, zug, zeit), 'falsch', `${art} ${s} nach ${zeit} s`);
        assert.ok(anteil(a) >= davor && anteil(a) <= 1);
        davor = anteil(a);
      }
      assert.ok(zeit >= 4 && zeit <= 14, `${art} ${s}: ${zeit} s`);
      laengste = Math.max(laengste, zeit);
      assert.equal(knackSchritt(a, zeit + 9), 'nichts', 'Danach geht nichts mehr daneben.');
    }
    t.diagnostic(`${art}: höchstens ${laengste.toFixed(1)} s`);
  }
});

test('Schnitt: Die Linie schließt sich, liegt mit Rand im Feld und kreuzt sich nicht zu eng', () => {
  for (let s = 0; s < 200; s++) {
    const { linie } = neu('schnitt', s) as SchnittAufgabe, rand = KNACK.schnitt.daneben + 4;
    assert.deepEqual(linie[0], linie.at(-1));
    for (const [x, y] of linie) assert.ok(x > rand && x < TERRARIUMFELD.b - rand && y > rand && y < TERRARIUMFELD.h - rand, `${s}: ${x} ${y}`);
    assert.ok(laenge(linie) > 600 && laenge(linie) < 900, `${laenge(linie)}`);
  }
});

test('Schnitt: Neben der Linie, zu schnell oder mit einem Satz über die Scheibe geht es schief; langsam und genau nie. Was geschnitten ist, bleibt es, und abkürzen hilft nicht', () => {
  const a = neu('schnitt') as SchnittAufgabe, zieh = (von: number, bis: number, zeit: number, quer = 0): Knackurteil => {
    const punkte: number[] = [];
    for (let w = von + 6; w <= bis; w += 6) { const [x, y] = entlang(a.linie, w); punkte.push(x + quer, y); }
    return knackZug(a, { spiel: 'schnitt', punkte, um: zeit }, zeit);
  };
  assert.equal(zieh(0, 30, 1), 'weiter');
  assert.equal(zieh(30, 60, 2), 'weiter');
  // In einem Zug eine Handbreit weiter: Dafür hätte es länger gebraucht.
  assert.equal(zieh(60, 200, 2.1), 'falsch');
  const bis = a.weit, nah = ([x, y]: Stelle, [u, v]: Stelle): boolean => Math.hypot(x - u, y - v) < 1e-6;
  assert.ok(bis >= 60 && a.hast === 0 && nah(a.spitze, entlang(a.linie, bis)), 'Der Schnitt bleibt stehen, und dort geht es weiter.');
  assert.equal(zieh(bis, bis + 30, 5), 'weiter');
  const weit = a.weit, [x, y] = entlang(a.linie, weit), [u, v] = entlang(a.linie, weit + 1), d = Math.hypot(u - x, v - y), quer = KNACK.schnitt.daneben + 4;
  assert.equal(knackZug(a, { spiel: 'schnitt', punkte: [x - ((v - y) / d) * quer, y + ((u - x) / d) * quer], um: 6 }, 6), 'falsch', 'Daneben quietscht es.');
  assert.ok(Math.abs(a.weit - weit) < 3, `${a.weit} statt ${weit}`);
  // Ein Zug, der noch von vor dem Fehler stammt, liegt weit weg von der Spitze.
  assert.equal(knackZug(a, { spiel: 'schnitt', punkte: [TERRARIUMFELD.b / 2, TERRARIUMFELD.h / 2], um: 6.1 }, 6.1), 'nichts');
  // Rückwärts wäre man gleich am Ende: Das zählt nicht als geschnitten.
  assert.ok(aufLinie(a.linie, entlang(a.linie, laenge(a.linie) - 20), 0).entlang < KNACK.schnitt.fenster + 20);
  const b = neu('schnitt') as SchnittAufgabe;
  assert.equal(knackZug(b, { spiel: 'schnitt', punkte: [...entlang(b.linie, laenge(b.linie) - 20)], um: 1 }, 1), 'nichts');
  assert.equal(anteil(b), 0);
});

test('Haken: Die Rinne liegt im Feld, hat rechte Ecken, und zwei Stücke liegen weiter auseinander, als sie breit ist', () => {
  for (let s = 0; s < 200; s++) {
    const { bahn } = neu('haken', s) as HakenAufgabe, rand = KNACK.haken.rinne / 2;
    for (const [x, y] of bahn) assert.ok(x > rand && x < TERRARIUMFELD.b - rand && y > rand && y < TERRARIUMFELD.h - rand, `${s}: ${x} ${y}`);
    for (let i = 1; i < bahn.length; i++) assert.equal(Number(bahn[i]![0] === bahn[i - 1]![0]) + Number(bahn[i]![1] === bahn[i - 1]![1]), 1, 'waagerecht oder senkrecht');
    const x = bahn.filter((_, i) => i % 2 === 0).map((p) => p[0]);
    for (let i = 1; i < x.length; i++) assert.ok(x[i]! - x[i - 1]! > KNACK.haken.rinne + 20);
  }
});

test('Haken: Er hängt nach und pendelt sich ein. Wer zu weit vorausgreift oder reißt, stößt an und steht wieder an der letzten Ecke, und bis zum ersten Griff geschieht nichts', () => {
  const a = neu('haken') as HakenAufgabe, still = structuredClone(a);
  assert.equal(knackSchritt(a, 30), 'nichts');
  assert.deepEqual(a, still, 'Er hängt still, bis ihn jemand anfasst.');
  // Gleich um die Ecke gezogen, statt der Rinne zu folgen.
  knackZug(a, { spiel: 'haken', ziel: a.bahn[2]!, um: 30 }, 30);
  assert.equal(knackSchritt(a, 34), 'falsch');
  assert.ok(a.patzerUm > 30 && a.patzerUm < 32 && a.ab === null && a.weit === 0 && a.ort[0] === a.bahn[0]![0]);
  // Was noch unterwegs war, reißt ihn nicht gleich wieder los.
  assert.equal(knackZug(a, { spiel: 'haken', ziel: a.bahn[2]!, um: a.patzerUm + 0.3 }, a.patzerUm + 0.3), 'nichts');
  assert.equal(a.ab, null);
  // Sanft die erste Gerade entlang: Er kommt nach und pendelt sich ein.
  const b = neu('haken') as HakenAufgabe;
  let drueber = 0;
  for (let zeit = 0; zeit < 3; zeit += DT) { assert.notEqual(knackZug(b, { spiel: 'haken', ziel: entlang(b.bahn, Math.min(100, zeit * 110)), um: zeit }, zeit), 'falsch'); drueber = Math.max(drueber, aufBahn(b.bahn, b.ort).entlang); }
  assert.ok(drueber > 95 && drueber < 106, `bis ${drueber}`);
  // Hinter der zweiten Ecke angestoßen: Dorthin geht er zurück, nicht an den Anfang.
  const ecke = laenge(b.bahn.slice(0, 3));
  let zeit = 3;
  for (; aufBahn(b.bahn, b.ort).entlang < ecke + 30; zeit += DT) { assert.ok(zeit < 20); assert.notEqual(knackZug(b, { spiel: 'haken', ziel: entlang(b.bahn, 100 + (zeit - 3) * 60), um: zeit }, zeit), 'falsch'); }
  knackZug(b, { spiel: 'haken', ziel: [TERRARIUMFELD.b, 0], um: zeit }, zeit);
  assert.equal(knackSchritt(b, zeit + 4), 'falsch');
  assert.deepEqual([b.ab, b.ort], [null, b.bahn[2]]);
  assert.ok(Math.abs(b.weit - ecke / (laenge(b.bahn) - KNACK.haken.ziel)) < 1e-6);
});

test('Glöckchen: Wer nichts tut, den Deckel schief hält oder blind wippt, bekommt es nicht zu; Gegenhalten schafft es', () => {
  const spiele = (s: number, neigung: (a: GloeckchenAufgabe, zeit: number) => Stelle): boolean => {
    const a = neu('gloeckchen', s) as GloeckchenAufgabe;
    for (let zeit = 0; zeit < 9; zeit += DT) {
      const u = knackZug(a, { spiel: 'gloeckchen', neigung: neigung(a, zeit), um: zeit }, zeit);
      if (u === 'falsch') return false;
      if (anteil(a) >= 1) return true;
    }
    return false;
  };
  for (let s = 1; s <= 60; s++) {
    assert.ok(!spiele(s, () => [0, 0]), `${s}: nichts getan`);
    assert.ok(!spiele(s, () => [0.3, -0.2]), `${s}: schief gehalten`);
    assert.ok(!spiele(s, (_, zeit) => [Math.sin(zeit * 7), Math.cos(zeit * 5)]), `${s}: blind gewippt`);
    assert.ok(spiele(s, ({ ort, schwung }) => [-2.5 * ort[0] - 1.4 * schwung[0], -2.5 * ort[1] - 1.4 * schwung[1]]), `${s}: gegengehalten`);
  }
});

test('Ein Bot, dem es einmal danebengeht, steckt nie fest: Es quietscht, er fängt neu an und wird fertig', () => {
  for (const art of TERRARIUMSPIELE) for (let s = 1; s <= 120; s++) {
    const zufall = zufallAus(s * 31), hand = neueKnackhand(), a = neu(art, s), st = { ...GEUEBT, verzieht: 1 };
    let zeit = 0, gesperrtBis = 0, fehler = 0;
    for (; zeit < 45 && anteil(a) < 1; zeit += DT) {
      // Nach dem ersten Fehler geht nichts mehr daneben, sonst käme er nie ans Ende.
      if (fehler > 0) { st.verzieht = 0; hand.verzieht = false; }
      const zug = zeit < gesperrtBis ? null : knackzug(hand, { ziel: { art: 'terrarium', nr: 0 }, aufgabe: a, nr: 0, gesperrtBis }, zeit, st, zufall), u = zug ? knackZug(a, zug, zeit) : knackSchritt(a, zeit);
      if (u === 'falsch') { fehler++; gesperrtBis = zeit + 1; }
    }
    assert.ok(anteil(a) >= 1, `${art} ${s}: nach ${zeit.toFixed(0)} s erst bei ${anteil(a)}`);
    if (art === 'schnitt') assert.equal(fehler, 1, `${art} ${s}`);
  }
});

test('Haken und Glöckchen: Gerät und Server rechnen in denselben Schritten, egal wie oft sie nachsehen', () => {
  for (const art of ['haken', 'gloeckchen'] as const) {
    const a = neu(art, 4), b = structuredClone(a), zuege: KnackZug[] = Array.from({ length: 20 }, (_, i) => (art === 'haken'
      ? { spiel: 'haken', ziel: entlang((a as HakenAufgabe).bahn, i * 9), um: 1 + i * 0.1 } : { spiel: 'gloeckchen', neigung: [Math.sin(i) * 0.2, Math.cos(i) * 0.2], um: 1 + i * 0.1 }));
    for (const z of zuege) knackZug(a, z, z.um);
    for (const z of zuege) { knackZug(b, z, z.um); for (let t = z.um; t < z.um + 0.09; t += 0.013) knackSchritt(b, t); }
    knackSchritt(a, 3.2);
    knackSchritt(b, 3.2);
    assert.deepEqual(a, b, art);
  }
});

test('Züge vom Gerät: Was nicht ins Feld passt, wird hineingeschoben, Unfug abgewiesen', () => {
  const lies = (zug: unknown): KnackZug | null => { const n = leseAktion({ art: 'knack', nr: 1, zug }); return n?.art === 'knack' ? n.zug : null; };
  assert.deepEqual(lies({ spiel: 'schnitt', punkte: [-5, 999], um: 1 }), { spiel: 'schnitt', punkte: [0, TERRARIUMFELD.h], um: 1 });
  assert.deepEqual(lies({ spiel: 'haken', ziel: [390, 20], um: 1 }), { spiel: 'haken', ziel: [390, 20], um: 1 });
  assert.deepEqual(lies({ spiel: 'gloeckchen', neigung: [-1, 0.5], um: 1 }), { spiel: 'gloeckchen', neigung: [-1, 0.5], um: 1 });
  for (const zug of [{ spiel: 'haken', ziel: [1], um: 1 }, { spiel: 'haken', ziel: [1, 2, 3, 4], um: 1 }, { spiel: 'gloeckchen', neigung: [2, 0], um: 1 }, { spiel: 'gloeckchen', neigung: 'x', um: 1 }, { spiel: 'schnitt', punkte: [NaN, 1], um: 1 }]) assert.equal(lies(zug), null);
});

// ---------------------------------------------------------------- Das Haus

test('Der Glaskasten der Kreatur steht in der Höhle, davor ist Platz, und bis zum Schuhkarton und zu den Streichen ist es weit', () => {
  assert.ok(istFrei(TERRARIUMPLATZ.x, TERRARIUMPLATZ.y, TERRARIUMPLATZ.z, FEST));
  assert.equal(raumBei(TERRARIUM.x, TERRARIUM.z), 'terrarien');
  assert.ok(Math.hypot(TERRARIUM.x - IM_KARTON.x, TERRARIUM.z - IM_KARTON.z) > 15, 'nicht zu nah am Schuhkarton');
  assert.ok(STREICHE.every((s) => Math.hypot(s.x - TERRARIUM.x, s.z - TERRARIUM.z) > 6));
  assert.ok(KREATURPLATZ.x > TERRARIUM.x - TERRARIUM.b / 2 && KREATURPLATZ.x < TERRARIUM.x + TERRARIUM.b / 2 && KREATURPLATZ.y > TERRARIUM.y);
});

test('Der Weg der Kreatur: Jede Stelle und jede Strecke ist frei, alles hängt zusammen, führt durch alle vier Zimmer und an keinem Ding, das am Anfang dasteht, mitten hindurch', () => {
  const { punkte, kanten } = KREATURNETZ;
  for (const [i, p] of punkte.entries()) {
    assert.ok(istFrei(p.x, 0, p.z, FEST, 0.5) && !imKarton({ ...p, y: 0 }), `${i}`);
    assert.ok(i === 0 || weg(0, i).at(-1) === i, `${i} ist abgeschnitten`);
  }
  for (const [a, b] of kanten) for (let t = 0; t <= 1; t += 0.02) {
    const x = punkte[a]!.x + (punkte[b]!.x - punkte[a]!.x) * t, z = punkte[a]!.z + (punkte[b]!.z - punkte[a]!.z) * t;
    assert.ok(istFrei(x, 0, z, FEST, 0.45), `${a}–${b} bei ${x.toFixed(1)} ${z.toFixed(1)}`);
  }
  assert.deepEqual([...new Set(punkte.map((p) => raumBei(p.x, p.z)))].filter(Boolean).sort(), ['flur', 'kueche', 'schlafzimmer', 'terrarien', 'wohnzimmer']);
  assert.ok(punkte[0]!.x > MOMOTISCH.x1 && punkte[0]!.x < MOMOTISCH.x1 + 2 && punkte[0]!.z > KLAPPE.z0 && punkte[0]!.z < KLAPPE.z1, 'Die erste liegt vor dem Tisch, gegenüber der großen Klappe.');
  assert.ok(DINGE.every((d) => punkte.slice(0, 1).every((p) => kreisGegen(p.x, p.z, 0.3, dingFlaeche(d.nr, d)) === null)));
});

test('Hinaus und heim: ein Weg ohne Sprung, vom Moos bis vor die große Klappe, und von überall zurück ins Terrarium', () => {
  const pruefe = (ort: (t: number) => { x: number; y: number; z: number }, dauer: number): void => {
    let davor = ort(0);
    for (let zeit = DT; zeit <= dauer; zeit += DT) { const p = ort(zeit / dauer); assert.ok(Math.hypot(p.x - davor.x, p.y - davor.y, p.z - davor.z) < 2.2 && p.y >= -1e-6, `${zeit}`); davor = p; }
  };
  pruefe(hinaus, KREATUR.raus);
  assert.deepEqual(hinaus(0), KREATURPLATZ);
  assert.deepEqual(hinaus(1), WARTEPLATZ);
  assert.ok(WARTEPLATZ.x > GLASHAUS.x1 && WARTEPLATZ.x < MOMOTISCH.x1 && WARTEPLATZ.y === MOMOTISCH.hoehe);
  const fern = { x: 66, y: 1, z: 44 };
  pruefe((t) => heimflug(fern, t), KREATUR.flug.bis);
  assert.deepEqual(heimflug(fern, 0), fern);
  assert.ok(Math.hypot(heimflug(fern, 1).x - KREATURPLATZ.x, heimflug(fern, 1).y - KREATURPLATZ.y) < 1e-6);
});

// ---------------------------------------------------------------- In der Runde

/** Einer steht vor der Scheibe, der andere irgendwo in der Küche, und die Hand ist weit weg. */
function davor(startwert = 7): { r: Runde; f: Mensch; g: Mensch } {
  const r = rundeMitAlien(2, startwert), [f, g] = r.welt.menschen as [Mensch, Mensch];
  raeumeAus(r);
  versetze(f, TERRARIUMPLATZ);
  versetze(g, { x: 45.5, y: 0, z: 27 });
  handUeber(r, { x: 60, z: 24 });
  return { r, f, g };
}
/** Öffnet es, ohne einen Laut. */
function befreie(r: Runde, f: Mensch): void {
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  knackeBis(r, [f.sitz], () => r.welt.kreatur.lage !== 'drin');
}
const bisLage = (r: Runde, lage: string, hoechstens = 2400): void => { for (let i = 0; r.welt.kreatur.lage !== lage; i++) { assert.ok(i < hoechstens, `wird nie ${lage}`); r.schritt(); } };

test('Drei Aufgaben der Reihe nach, lautlos: Das Alien erfährt nichts, bis die Kreatur läuft', () => {
  const { r, f } = davor(), alien = r.welt.alien.sitz, gesehen = new Set<string>(), beimAlien: string[] = [];
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  let ab = r.letztesEreignis;
  knackeBis(r, [f.sitz], () => {
    if (f.knack) gesehen.add(f.knack.aufgabe.art);
    const s = r.sichtFuer(alien, ab);
    ab = r.letztesEreignis;
    beimAlien.push(...s.ereignisse.map((e) => e.art));
    assert.ok(!s.nurKreatur && !s.terrarium.besetzt && s.terrarium.auf === 0 && s.kreatur?.lage === 'drin', 'Im Dunkeln sieht es aus wie immer.');
    return r.welt.kreatur.lage === 'raus' && r.welt.zeit > r.welt.kreatur.seit + 1;
  });
  assert.deepEqual([...gesehen], [...TERRARIUMSPIELE]);
  assert.deepEqual(beimAlien.filter((a) => ['laerm', 'terrariumLaerm', 'befreit', 'knackZug', 'riegel', 'kreaturLos'].includes(a)), []);
  assert.equal(gemeldet(r, 'befreit').length, 1);
  assert.equal(f.tutAn, null);
  bisLage(r, 'frei');
  assert.ok(r.sichtFuer(alien, ab).ereignisse.some((e) => e.art === 'kreaturLos'));
});

test('Ein Fehler macht Lärm mit Richtung, kostet nur ein Stück der laufenden Aufgabe, und die Schallwelle findet einen noch', () => {
  const { r, f } = davor();
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  knackeBis(r, [f.sitz], () => r.welt.terrarium.auf === 1 && f.knack?.aufgabe.art === 'haken' && f.knack.aufgabe.weit > 0.3);
  const laermVorher = gemeldet(r, 'laerm').length, { bahn } = f.knack!.aufgabe as HakenAufgabe;
  assert.ok(r.welt.terrarium.fortschritt > 0.2);
  assert.ok(r.handeln(f.sitz, { art: 'knack', nr: f.knack!.nr + 1, zug: { spiel: 'haken', ziel: [TERRARIUMFELD.b, 0], um: r.welt.zeit } }));
  takte(r, 40);
  assert.equal(gemeldet(r, 'laerm').length, laermVorher + 1);
  assert.deepEqual(gemeldet(r, 'terrariumLaerm').map((e) => [e.was, e.mensch]), [['haken', f.id]]);
  assert.equal(gemeldet(r, 'scheppern').length, 0);
  const a = f.knack!.aufgabe as HakenAufgabe;
  assert.deepEqual([r.welt.terrarium.auf, a.ab, a.bahn], [1, null, bahn], 'Der Schnitt bleibt geschafft.');
  assert.ok(bahn.some(([x, y]) => x === a.ort[0] && y === a.ort[1]) && a.weit > 0, 'Der Haken hängt wieder an der letzten Ecke, nicht am Anfang.');
  assert.ok(Math.abs(r.welt.terrarium.fortschritt - a.weit) < 1e-6);
  // Und sie lässt sich danach ganz normal schaffen.
  knackeBis(r, [f.sitz], () => r.welt.terrarium.auf === 2);
});

test('Weggehen: Geschafftes bleibt, Angefangenes nicht; zu zweit geht es nicht, und der Zweite kann später weitermachen', () => {
  const { r, f, g } = davor();
  versetze(g, { ...TERRARIUMPLATZ, x: TERRARIUMPLATZ.x + 0.9 });
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  r.schritt();
  assert.ok(!r.handeln(g.sitz, { art: 'tun' }) && r.sichtFuer(g.sitz).terrarium.besetzt);
  knackeBis(r, [f.sitz], () => r.welt.terrarium.auf === 1 && r.welt.terrarium.fortschritt > 0.3);
  assert.ok(r.handeln(f.sitz, { art: 'lassen' }));
  r.schritt();
  assert.deepEqual([r.welt.terrarium.auf, r.welt.terrarium.fortschritt, f.zustand], [1, 0, 'steht']);
  assert.ok(r.handeln(g.sitz, { art: 'tun' }));
  knackeBis(r, [g.sitz], () => r.welt.kreatur.lage === 'raus');
});

const weit2 = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
/** Die Hand geht ihr nach, bis sie sie hat. */
function fange(r: Runde, a: Runde['welt']['alien']): void {
  const c = r.welt.kreatur;
  for (let i = 0; c.lage === 'frei'; i++) {
    assert.ok(i < 600, 'Die Hand bekommt sie nicht.');
    if (!a.griff && !a.anlauf) { if (Math.hypot(a.hand.x - c.x, a.hand.z - c.z) > 4) handUeber(r, c); a.griffPause = 0; greife(r, c); }
    r.schritt();
  }
}

test('Erst wartet sie vor der Klappe auf dem Tisch: still, und weder Hand noch Faust noch ein Wurf tun ihr etwas; dann hüpft sie von allein herunter', () => {
  const { r, f } = davor(), a = r.welt.alien, c = r.welt.kreatur;
  befreie(r, f);
  bisLage(r, 'wartet');
  const seit = r.welt.zeit;
  assert.deepEqual([c.x, c.y, c.z], [WARTEPLATZ.x, WARTEPLATZ.y, WARTEPLATZ.z]);
  versetze(f, IM_KARTON);
  while (c.lage === 'wartet') {
    handUeber(r, c);
    if (r.welt.zeit < seit + 4) { a.griffPause = 0; if (!a.griff && !a.anlauf) greife(r, c); } else if (a.schlagPause === 0) r.handeln(a.sitz, { art: 'schlag' });
    r.schritt();
    assert.ok(a.kreatur === null && weit2(c, WARTEPLATZ) < 1e-9);
  }
  assert.ok(Math.abs(r.welt.zeit - seit - KREATUR.wartet) < 0.1 && String(c.lage) === 'frei');
  assert.equal(gemeldet(r, 'kreaturGefangen').length, 0);
  assert.ok(gemeldet(r, 'fehlgriff').length > 0);
  assert.ok(gemeldet(r, 'kreaturLaut').every((e) => e.um >= c.seit - 1e-6), 'Gehört wird sie erst danach.');
  handUeber(r, { x: 60, z: 24 });
  const hoch: number[] = [];
  for (let i = 0; i < 3 * TAKT; i++) { r.schritt(); hoch.push(c.y); }
  assert.ok(hoch.at(-1) === 0 && hoch.every((y, i) => i === 0 || Math.abs(y - hoch[i - 1]!) < 0.5), 'Sie kommt unten an, ohne zu springen wie ein Bildfehler.');
});

test('Wer aufsteigt, solange sie wartet, mit dem geht es sofort los, und danach ist sie zu packen wie immer', () => {
  const { r, f, g } = davor(), c = r.welt.kreatur;
  befreie(r, f);
  bisLage(r, 'wartet');
  versetze(g, { x: WARTEPLATZ.x + 1, y: WARTEPLATZ.y, z: WARTEPLATZ.z + 1 });
  takte(r, 5);
  assert.ok(Math.abs(c.winkel - Math.atan2(g.x - c.x, g.z - c.z)) < 1e-6, 'Sie schaut ihn an.');
  assert.ok(r.handeln(g.sitz, { art: 'tun' }));
  r.schritt();
  assert.deepEqual([c.lage, c.reiter], ['frei', g.id]);
  assert.equal(gemeldet(r, 'kreaturLos').length, 1);
  for (let i = 0; i < 2 * TAKT; i++) { r.handeln(g.sitz, { art: 'laufen', x: 1, z: 0, springen: false }); r.schritt(); }
  assert.ok(g.ritt && g.x > MOMOTISCH.x1 && Math.abs(c.x - g.x) < 1e-6, `${g.x}`);
});

test('Solange sie frei ist, hört das Alien nur sie: kein Krachen, kein Dröhnen, keine Schallwelle auf Menschen', () => {
  const { r, f, g } = davor(), alien = r.welt.alien.sitz;
  befreie(r, f);
  bisLage(r, 'frei');
  const ab = r.letztesEreignis;
  r.welt.pannen.push({ spiel: 'motor', seit: r.welt.zeit });
  g.lautBis = Infinity;
  r.welt.pannen.length = 0;
  assert.ok(r.handeln(alien, { art: 'horchen' }));
  versetze(f, { x: TERRARIUM.x + 0.8, y: 0, z: TERRARIUM.z + 4.85 });
  takte(r, 100);
  const da = r.sichtFuer(alien, ab);
  assert.ok(da.nurKreatur);
  assert.ok(!da.ereignisse.some((e) => e.art === 'echo' || e.art === 'laerm' || e.art === 'scheppern'));
  const deckel = { art: 'aufgestemmt', mensch: 0, durchgang: 0, x: 60, y: 0, z: 40 } as const;
  assert.ok(istVerborgen(r.welt, deckel), 'Auch einen Deckel, der irgendwo auffliegt, hört es nicht.');
  const laute = gemeldet(r, 'kreaturLaut');
  assert.ok(laute.length >= 3 && laute.length <= 12, `${laute.length}`);
  // Danach hört es wieder alles.
  handUeber(r, r.welt.kreatur);
  r.welt.alien.griffPause = 0;
  for (let i = 0; r.welt.kreatur.lage === 'frei'; i++) { assert.ok(i < 400); if (!r.welt.alien.griff && !r.welt.alien.anlauf) { handUeber(r, r.welt.kreatur); r.welt.alien.griffPause = 0; greife(r, r.welt.kreatur); } r.schritt(); }
  assert.ok(!r.sichtFuer(alien).nurKreatur && !istVerborgen(r.welt, deckel));
});

test('Sie läuft durch alle Zimmer, macht dabei nie einen Satz durch die Wand und rennt vor der Hand weg', () => {
  const { r, f } = davor();
  befreie(r, f);
  bisLage(r, 'frei');
  const zimmer = new Set<string>(), c = r.welt.kreatur;
  let davorOrt = { x: c.x, z: c.z }, schreck = 0;
  // Viel länger, als ein Alien je braucht: Von selbst hört sie nicht auf.
  for (const ende = c.seit + 150; r.welt.zeit < ende;) {
    // Einmal kommt ihr die Hand nahe.
    if (r.welt.zeit > c.seit + 20 && schreck === 0 && freieSicht({ x: c.x + 3, z: c.z }, c) && raumBei(c.x + 3, c.z)) { handUeber(r, { x: c.x + 3, z: c.z }); schreck = r.welt.zeit; }
    if (schreck > 0 && r.welt.zeit > schreck + 0.3 && r.welt.zeit < schreck + 0.8) assert.ok(c.flitzt && c.tempo === KREATUR.rennt);
    if (schreck > 0 && r.welt.zeit > schreck + 1) handUeber(r, { x: 60, z: 60 });
    r.schritt();
    assert.ok(Math.hypot(c.x - davorOrt.x, c.z - davorOrt.z) <= KREATUR.rennt * DT + 1e-6);
    assert.ok(istFrei(c.x, 0, c.z, FEST, 0.4), `${c.x} ${c.z}`);
    davorOrt = { x: c.x, z: c.z };
    zimmer.add(raumBei(c.x, c.z) ?? 'tuer');
  }
  assert.ok(schreck > 0);
  assert.ok(zimmer.size >= 4, [...zimmer].join());
  assert.equal(c.lage, 'frei');
  assert.ok(r.sichtFuer(r.welt.alien.sitz).nurKreatur, 'Solange sie niemand fängt, hört das Alien nur sie.');
});

test('Ist sie wieder daheim, ist der Deckel zu, und nach langer Pause geht es noch einmal, dann nicht mehr', () => {
  const { r, f } = davor(), a = r.welt.alien;
  for (const mal of [1, 2]) {
    versetze(f, TERRARIUMPLATZ);
    r.welt.pannen.length = 0;
    if (mal === 2) {
      const { wieder } = r.sichtFuer(f.sitz).terrarium;
      assert.ok(!r.handeln(f.sitz, { art: 'tun' }) && wieder !== null && Math.abs(wieder - r.welt.zeit - TERRARIUMWERTE.pause) < 0.2, `${wieder}`);
      takte(r, Math.ceil(TERRARIUMWERTE.pause / DT) + 1);
      versetze(f, TERRARIUMPLATZ);
    }
    befreie(r, f);
    // Danach steht er irgendwo, wo ihn niemand stört.
    versetze(f, IM_KARTON);
    bisLage(r, 'frei');
    fange(r, a);
    assert.ok(!r.sichtFuer(a.sitz).nurKreatur);
    bisLage(r, 'heim');
    bisLage(r, 'drin');
    assert.equal(r.welt.terrarium.auf, 0);
    assert.deepEqual([r.welt.kreatur.x, r.welt.kreatur.z], [KREATURPLATZ.x, KREATURPLATZ.z]);
  }
  takte(r, Math.ceil(TERRARIUMWERTE.pause / DT) + 1);
  versetze(f, TERRARIUMPLATZ);
  if (!r.vorbei) assert.ok(!r.handeln(f.sitz, { art: 'tun' }) && r.sichtFuer(f.sitz).terrarium.vorbei);
});

test('Einfangen: Die Hand packt sie wie einen Menschen, hält sie kurz und ist so lange beschäftigt; dann schwebt sie heim', () => {
  const { r, f } = davor(), a = r.welt.alien;
  befreie(r, f);
  bisLage(r, 'frei');
  takte(r, 60);
  const c = r.welt.kreatur;
  fange(r, a);
  assert.equal(c.lage, 'hand');
  assert.equal(gemeldet(r, 'kreaturGefangen').length, 1);
  assert.ok(a.kreatur && r.sichtFuer(f.sitz).alien.kreatur && !r.handeln(a.sitz, { art: 'schlag' }));
  const seit = r.welt.zeit;
  bisLage(r, 'heim');
  assert.ok(r.welt.zeit - seit >= KREATUR.hand - DT && r.welt.zeit - seit < KREATUR.hand + 0.2 && a.kreatur === null);
  bisLage(r, 'drin');
  assert.equal(gemeldet(r, 'kreaturDaheim').length, 1);
});

test('Mensch zuerst: Stehen beide im Kreis, packt die Hand den Menschen', () => {
  const { r, f } = davor(), a = r.welt.alien;
  befreie(r, f);
  bisLage(r, 'frei');
  takte(r, 40);
  const c = r.welt.kreatur;
  versetze(f, { x: c.x + 0.6, y: 0, z: c.z });
  handUeber(r, c);
  a.griffPause = 0;
  assert.ok(greife(r, c));
  for (let i = 0; i < 12 && !a.traegt; i++) r.schritt();
  assert.equal(a.traegt?.id, f.id);
  assert.notEqual(c.lage, 'hand');
});

test('Das Alien sieht sie nur im Licht, die Menschen immer; und während es repariert, erfährt es gar nichts', () => {
  const { r, f } = davor(), { sitz } = r.welt.alien, c = r.welt.kreatur;
  befreie(r, f);
  bisLage(r, 'frei');
  handUeber(r, { x: 60, z: 40 });
  takte(r, 2);
  assert.equal(r.sichtFuer(sitz).kreatur, null);
  assert.equal(r.sichtFuer(f.sitz).kreatur?.lage, 'frei');
  handUeber(r, { x: c.x + 1, z: c.z });
  assert.equal(r.sichtFuer(sitz).kreatur?.lage, 'frei');
  assert.deepEqual([r.sichtFuer(sitz).terrarium.wieder, r.sichtFuer(sitz).terrarium.vorbei], [null, false], 'Mitzählen kann es nicht.');
});

test('Zwei Aliens: Beide hören nur sie, und jedes darf sie fangen', () => {
  const r = runde(4, 11, false, 2), f = r.welt.menschen[0]!;
  while (r.welt.aliens.some((a) => a.pflicht)) r.schritt();
  raeumeAus(r);
  versetze(f, TERRARIUMPLATZ);
  befreie(r, f);
  bisLage(r, 'frei');
  const zweites = r.welt.aliens[1]!;
  for (const a of r.welt.aliens) assert.ok(r.sichtFuer(a.sitz).nurKreatur);
  const c = r.welt.kreatur;
  for (let i = 0; c.lage === 'frei'; i++) {
    assert.ok(i < 600);
    if (!zweites.griff && !zweites.anlauf) { zweites.griffPause = 0; if (Math.hypot(zweites.hand.x - c.x, zweites.hand.z - c.z) > 4) Object.assign(zweites.hand, { x: c.x, z: c.z }); r.handeln(zweites.sitz, { art: 'greifen', x: c.x, z: c.z }); }
    r.schritt();
  }
  assert.ok(zweites.kreatur && r.welt.aliens[0]!.kreatur === null);
});

test('Computergegner: Menschen befreien sie ab und zu, manchmal scheppert es dabei, und die Aliens fangen sie wieder ein', (t) => {
  let befreit = 0, laerm = 0, gefangen = 0;
  for (let s = 1; s <= 10; s++) {
    const r = runde(3, s * 17, true);
    let ab = 0;
    while (!r.vorbei) {
      r.schritt();
      for (const art of ['befreit', 'terrariumLaerm', 'kreaturGefangen'] as const) for (const e of gemeldet(r, art)) if (e.nr > ab) { if (art === 'befreit') befreit++; else if (art === 'terrariumLaerm') laerm++; else gefangen++; }
      ab = r.letztesEreignis;
    }
  }
  t.diagnostic(JSON.stringify({ befreit, laerm, gefangen }));
  assert.ok(befreit > 0 && gefangen > 0, JSON.stringify({ befreit, laerm, gefangen }));
});
