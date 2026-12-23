import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HAUS, grundflaeche, innenwaende, moebelHindernisse, ueberlappen } from '../src/haus.js';
import { abstand } from '../src/moebel.js';
import type { Runde } from '../src/runde.js';
import type { Mensch, Moebel, MoebelArt, Punkt, Viertel } from '../src/typen.js';
import { stelleMoebel } from '../src/welt.js';
import { BALL, FENSTER, LAUT, MENSCH, MOEBEL, NOTAUSGANG, TAKT, WECKER } from '../src/werte.js';
import { zufallAus } from '../src/zufall.js';
import { runde, takte } from './hilfe.js';

/** Eine Runde in leeren Zimmern; Uhr und Phasen laufen weiter. */
function leer(menschen: 1 | 2 | 3 = 2, startwert = 7, zimmer: 1 | 2 | 3 = 3): Runde {
  const r = runde(menschen, startwert);
  // Der erste Takt stellt Uhr und Zimmer; danach gilt, was der Test hinstellt.
  takte(r, 1);
  r.welt.moebel = [];
  r.welt.zimmer = zimmer;
  r.welt.uhr.tag = zimmer;
  r.welt.menschen.forEach((f, i) => Object.assign(f, { x: 0.5 + i * 0.7, z: 4.6 }));
  return r;
}
const stell = (r: Runde, art: MoebelArt, x: number, z: number, viertel: Viertel = 0): Moebel => stelleMoebel(r.welt, art, x, z, { viertel });
/** Stellt eine Figur hin und lässt sie dorthin schauen. */
function hin(r: Runde, nr: number, x: number, z: number, zu?: Punkt): Mensch {
  const f = r.welt.menschen[nr]!;
  Object.assign(f, { x, z, winkel: zu ? Math.atan2(zu.x - x, zu.z - z) : 0 });
  return f;
}
const lauf = (r: Runde, nr: number, x: number, z: number): boolean => r.handeln(nr + 1, { art: 'laufen', x, z });
const halt = (r: Runde, nr: number, an = true): boolean => r.handeln(nr + 1, { art: 'halten', an });
const tipp = (r: Runde, nr: number): boolean => r.handeln(nr + 1, { art: 'benutzen' });

test('Kleines trägt eine Figur: Es folgt ihr, steht niemandem im Weg und landet vor ihr', () => {
  const r = leer(), stuhl = stell(r, 'stuhl', 3, 2);
  const f = hin(r, 0, 3, 2.7, stuhl);
  assert.equal(tipp(r, 0), true);
  assert.equal(f.traegt, stuhl.id);
  assert.equal(moebelHindernisse(r.welt.moebel).length, 0);
  lauf(r, 0, 1, 0);
  takte(r, 20);
  assert.ok(Math.abs(f.x - 3 - MENSCH.tempoTragen) < 0.05, `${f.x}`);
  assert.deepEqual([stuhl.x, stuhl.z], [f.x, f.z]);
  lauf(r, 0, 0, 0);
  assert.equal(tipp(r, 0), true);
  assert.equal(stuhl.getragenVon, null);
  assert.ok(stuhl.x > f.x && stuhl.y === 0);
  assert.ok(abstand(f, grundflaeche(stuhl)) >= MENSCH.radius);
});

test('Ohne Platz bleibt Getragenes in der Hand, und nie landet es hinter einer Wand', () => {
  const r = leer(1), stuhl = stell(r, 'stuhl', 5.5, 0.7);
  const f = hin(r, 0, 5.5, 1.4, stuhl);
  tipp(r, 0);
  // Nase an der Zwischenwand zwischen Zimmer 1 und 2.
  hin(r, 0, 6 - 0.33, 0.8, { x: 9, z: 0.8 });
  assert.equal(tipp(r, 0), true);
  assert.ok(stuhl.x < 6, `Stuhl bei ${stuhl.x}`);
  assert.equal(f.traegt, null);
});

test('Einen Tisch zieht eine Figur langsam, in beide Richtungen', () => {
  const r = leer(), tisch = stell(r, 'tisch', 3, 2.5);
  const f = hin(r, 0, 4.1, 2.5, tisch);
  assert.equal(halt(r, 0), true);
  assert.equal(tisch.zustand, 'gezogen');
  takte(r, 1);
  lauf(r, 0, 1, 0);
  takte(r, 20);
  const weg = tisch.x - 3;
  assert.ok(Math.abs(weg - MENSCH.tempoZiehenMittel) < 0.01, `${weg} m in einer Sekunde`);
  assert.ok(Math.abs(f.x - tisch.x - 1.1) < 1e-6, 'der Griff bleibt, wo er war');
  lauf(r, 0, -1, 0);
  takte(r, 20);
  assert.ok(Math.abs(tisch.x - 3) < 0.06, `zurückgeschoben bis ${tisch.x}`);
  halt(r, 0, false);
  assert.equal(tisch.zustand, 'normal');
  assert.equal(f.zieht, null);
});

test('Ein Sofa braucht zwei, allein geht es nur auf dem Teppich, und Kraft macht schneller', () => {
  const zieh = (leute: number, teppich: boolean, kraft = false, nurEinerLaeuft = false): number => {
    const r = leer();
    if (teppich) stell(r, 'teppich', 9, 2.5);
    const sofa = stell(r, 'sofa', 9, 2.5);
    for (let i = 0; i < leute; i++) {
      const f = hin(r, i, 8.6 + i * 0.8, 3.3, { x: 8.6 + i * 0.8, z: 2 });
      if (kraft) f.kraftBis = 100;
      assert.equal(halt(r, i), true);
      if (i === 0 || !nurEinerLaeuft) lauf(r, i, 1, 0);
    }
    takte(r, 20);
    return sofa.x - 9;
  };
  assert.equal(zieh(1, false), 0);
  const zuZweit = zieh(2, false);
  assert.ok(Math.abs(zuZweit - MENSCH.tempoZiehenSchwer) < 0.05, `zu zweit ${zuZweit}`);
  assert.ok(Math.abs(zieh(1, true) - MENSCH.tempoZiehenSchwer) < 0.05);
  assert.ok(Math.abs(zieh(2, false, true) - MENSCH.tempoZiehenSchwer * MENSCH.kraftFaktor) < 0.06);
  const einer = zieh(2, false, false, true);
  assert.ok(einer > 0.2 && einer < zuZweit * 0.7, `einer zieht, einer hält nur fest: ${einer}`);
});

test('Zu zweit zählen beide Richtungen zusammen: quer wird schräg, gegeneinander bleibt es stehen', () => {
  const r = leer(), sofa = stell(r, 'sofa', 9, 2.5);
  hin(r, 0, 8.4, 3.3, { x: 8.4, z: 2 });
  hin(r, 1, 9.6, 3.3, { x: 9.6, z: 2 });
  halt(r, 0);
  halt(r, 1);
  lauf(r, 0, 1, 0);
  lauf(r, 1, 0, 1);
  takte(r, 20);
  assert.ok(sofa.x > 9.2 && sofa.z > 2.7 && Math.abs(sofa.x - 9 - (sofa.z - 2.5)) < 0.02, `${sofa.x} / ${sofa.z}`);
  const vorher = { x: sofa.x, z: sofa.z };
  lauf(r, 0, 1, 0);
  lauf(r, 1, -1, 0);
  takte(r, 20);
  assert.ok(Math.hypot(sofa.x - vorher.x, sofa.z - vorher.z) < 0.02);
});

test('Der Teppich unter dem Sofa rutscht mit', () => {
  const r = leer(), teppich = stell(r, 'teppich', 7.5, 2.5), sofa = stell(r, 'sofa', 7.5, 2.5);
  hin(r, 0, 7.5, 3.3, sofa);
  halt(r, 0);
  lauf(r, 0, 1, 0);
  takte(r, 60);
  assert.ok(sofa.x > 9.4);
  assert.ok(Math.abs(teppich.x - sofa.x) < 1e-6);
});

test('Gezogenes stößt an Wand, Möbel und Menschen, bleibt bündig stehen und zittert nicht', () => {
  for (const was of ['wand', 'kommode', 'mensch'] as const) {
    const r = leer(), tisch = stell(r, 'tisch', 9, 1);
    if (was === 'kommode') stell(r, 'kommode', 11, 1);
    if (was === 'mensch') hin(r, 1, 11, 1);
    const f = hin(r, 0, 7.9, 1, tisch);
    halt(r, 0);
    lauf(r, 0, 1, 0);
    takte(r, 100);
    const rand = { wand: 12 - HAUS.wandStaerke / 2, kommode: 10.5, mensch: 11 - MENSCH.radius }[was];
    assert.ok(Math.abs(tisch.x + 0.7 - rand) < 0.01, `${was}: Kante bei ${tisch.x + 0.7} statt ${rand}`);
    const steht = tisch.x, figur = f.x;
    for (let i = 0; i < 40; i++) {
      r.schritt();
      assert.ok(Math.abs(tisch.x - steht) < 0.002 && Math.abs(f.x - figur) < 0.002, `${was}: zittert`);
      assert.ok(f.tempo < 0.05, 'die Beine stehen still');
    }
  }
});

test('Auch rückwärts geht niemand durch die Wand: Stößt die Figur an, hält das Möbel mit', () => {
  const r = leer(), tisch = stell(r, 'tisch', 9, 1), f = hin(r, 0, 10.1, 1, tisch);
  halt(r, 0);
  lauf(r, 0, 1, 0);
  takte(r, 100);
  assert.ok(Math.abs(f.x - (12 - HAUS.wandStaerke / 2 - MENSCH.radius)) < 0.01, `${f.x}`);
  assert.ok(Math.abs(f.x - tisch.x - 1.1) < 0.06, 'der Tisch blieb an der Figur');
});

test('Loses vor dem Tisch rutscht mit und klemmt an der Wand, statt darin zu verschwinden', () => {
  const r = leer(), tisch = stell(r, 'tisch', 9, 1), suppe = stell(r, 'suppe', 10.2, 1);
  hin(r, 0, 7.9, 1, tisch);
  halt(r, 0);
  lauf(r, 0, 1, 0);
  takte(r, 100);
  assert.ok(!ueberlappen({ ...grundflaeche(tisch), b: 1.39 }, grundflaeche(suppe)));
  assert.ok(suppe.x + 0.2 <= 12 + 1e-6 && suppe.x > 11);
});

test('Wild gezogen, zu dritt, eine Minute lang: nichts steckt je in Wand, Möbel oder Mensch', () => {
  for (let startwert = 1; startwert <= 4; startwert++) {
    const r = leer(3, startwert), zufall = zufallAus(startwert * 31);
    for (const [art, x, z] of [['tisch', 3, 2.5], ['sofa', 9, 2.5], ['kommode', 4.8, 1], ['stuhl', 8, 4.5], ['teppich', 9, 2.5], ['schrank', 14, 1], ['suppe', 7, 3]] as const) stell(r, art, x, z);
    hin(r, 0, 3, 3.3); hin(r, 1, 8.5, 1.7); hin(r, 2, 9.5, 1.7);
    r.welt.uhr.dauer = 1000;
    let tiefste = 0, laengster = 0;
    for (let t = 0; t < 60 * TAKT; t++) {
      for (let i = 0; i < 3; i++) {
        if (zufall() < 0.05) lauf(r, i, zufall() * 2 - 1, zufall() * 2 - 1);
        if (zufall() < 0.03) halt(r, i, zufall() < 0.75);
        if (zufall() < 0.01) tipp(r, i);
      }
      const vorher = r.welt.menschen.map((f) => ({ x: f.x, z: f.z, drin: f.versteckIn }));
      r.schritt();
      const feste = moebelHindernisse(r.welt.moebel).map((k) => ({ ...k }));
      for (const m of r.welt.moebel.filter((n) => MOEBEL[n.art].fest && n.getragenVon === null && n.y < 0.05)) {
        const g = grundflaeche(m);
        for (const k of [...feste, ...innenwaende(3)]) {
          if ('id' in k && (k as { id?: number }).id === m.id) continue;
          if (k.x === g.x && k.z === g.z) continue;
          tiefste = Math.max(tiefste, Math.min((g.b + k.b) / 2 - Math.abs(g.x - k.x), (g.t + k.t) / 2 - Math.abs(g.z - k.z)));
        }
        assert.ok(g.x - g.b / 2 > -0.001 && g.x + g.b / 2 < 18.001 && g.z - g.t / 2 > -0.001 && g.z + g.t / 2 < 5.001, `${m.art} ragt hinaus`);
      }
      r.welt.menschen.forEach((f, i) => {
        if (f.versteckIn !== null || vorher[i]!.drin !== null) return;
        laengster = Math.max(laengster, Math.hypot(f.x - vorher[i]!.x, f.z - vorher[i]!.z));
        for (const k of [...feste, ...innenwaende(3)]) tiefste = Math.max(tiefste, MENSCH.radius - abstand(f, k));
      });
    }
    assert.ok(tiefste < 0.01, `Startwert ${startwert}: ${tiefste} m tief ineinander`);
    assert.ok(laengster < 0.2, `Startwert ${startwert}: Sprung von ${laengster} m`);
  }
});

test('Notausgang: Wer in der Ecke eingebaut ist, kommt nach einer Sekunde heraus und nicht früher', () => {
  const r = leer(1);
  const f = hin(r, 0, 0.3, 0.3);
  stell(r, 'kommode', 0.5, 0.85 + 0.0);
  stell(r, 'schrank', 1.25, 0.3, 1);
  let takt = 0;
  while (f.z < 1 && f.x < 1.5 && takt < 100) { r.schritt(); takt++; }
  const erwartet = NOTAUSGANG.dauer * TAKT;
  assert.ok(takt >= erwartet && takt <= erwartet + 2 * NOTAUSGANG.alleTakte, `nach ${takt} Takten`);
  for (const k of moebelHindernisse(r.welt.moebel)) assert.ok(abstand(f, k) >= MENSCH.radius - 0.01);
  const da = { x: f.x, z: f.z };
  takte(r, 60);
  assert.deepEqual({ x: f.x, z: f.z }, da, 'wer frei steht, wird nicht mehr versetzt');
});

test('Entsteht die Wand zum nächsten Zimmer, wo jemand steht, kommt er frei, auch wenn er dabei zieht und loslässt', () => {
  const r = leer(1, 7, 1), f = hin(r, 0, 5.75, 0.32);
  stell(r, 'bett', 4.9, 1.0);
  r.welt.zimmer = 2;
  for (let i = 0; i < 6; i++) { halt(r, 0, i % 2 === 0); takte(r, 5); }
  halt(r, 0, false);
  takte(r, NOTAUSGANG.alleTakte);
  for (const k of [...moebelHindernisse(r.welt.moebel), ...innenwaende(2)]) assert.ok(abstand(f, k) >= MENSCH.radius - 0.01, `${f.x}/${f.z}`);
});

test('Ein Stapel: nur Stufen, höchstens drei, nur vom Obersten wieder herunter, und er lässt sich nicht ziehen', () => {
  const r = leer(1), tisch = stell(r, 'tisch', 17.2, 2.5), stuehle = [0, 1, 2].map((i) => stell(r, 'stuhl', 13 + i * 0.8, 1));
  for (const stuhl of stuehle) {
    hin(r, 0, stuhl.x, 1.7, stuhl);
    tipp(r, 0);
    hin(r, 0, 16.1, 2.5, tisch);
    tipp(r, 0);
  }
  const [a, b, c] = stuehle as [Moebel, Moebel, Moebel];
  assert.deepEqual([a.auf, b.auf, c.auf], [tisch.id, a.id, null]);
  assert.ok(Math.abs(b.y - MOEBEL.tisch.h - MOEBEL.stuhl.h) < 1e-9);
  Object.assign(c, { x: 3, z: 3 });
  const f = hin(r, 0, 16.1, 2.5, tisch);
  halt(r, 0);
  assert.equal(f.zieht, null, 'ein Stapel bleibt stehen');
  tipp(r, 0);
  assert.equal(f.traegt, b.id);
  assert.equal(b.auf, null);
});

test('Decke über den Tisch: Sie geht mit, wenn man zieht, und verschwindet mit der Decke', () => {
  const r = leer(1), tisch = stell(r, 'tisch', 3, 2.5), decke = stell(r, 'decke', 5, 2.5);
  hin(r, 0, 5, 3.5, decke);
  tipp(r, 0);
  hin(r, 0, 4.1, 2.5, tisch);
  tipp(r, 0);
  assert.equal(tisch.verdecktVon, decke.id);
  assert.equal(tisch.zustand, 'verdeckt');
  halt(r, 0);
  lauf(r, 0, 1, 0);
  takte(r, 20);
  assert.ok(tisch.x > 3.9);
  assert.deepEqual([decke.x, decke.z, tisch.zustand], [tisch.x, tisch.z, 'verdeckt']);
  halt(r, 0, false);
  decke.inDerHand = true;
  r.schritt();
  assert.equal(tisch.verdecktVon, null);
  assert.equal(tisch.zustand, 'normal');
});

test('Vorhang: Am Fenster abgelegt hängt er genau davor, woanders vor den Füßen', () => {
  const r = leer(1, 7, 1), vorhang = stell(r, 'vorhang', 3, 2.5);
  hin(r, 0, 3, 3, vorhang);
  tipp(r, 0);
  const f = hin(r, 0, FENSTER.hinten[0] + 0.4, 0.9, { x: 3, z: 0 });
  tipp(r, 0);
  assert.deepEqual([vorhang.x, vorhang.z, vorhang.viertel], [FENSTER.hinten[0], FENSTER.abstand, 0]);
  hin(r, 0, FENSTER.hinten[0], 0.8, vorhang);
  tipp(r, 0);
  assert.equal(f.traegt, vorhang.id);
  hin(r, 0, 4.5, 2.5, { x: 4.5, z: 5 });
  tipp(r, 0);
  assert.ok(vorhang.z > 2.5 && Math.abs(vorhang.x - 4.5) < 0.01);
});

test('Der Ball rollt, prallt hörbar ab, wird leiser und kommt zur Ruhe; Anlaufen kickt ihn', () => {
  const r = leer(1), ball = stell(r, 'ball', 9, 1), f = hin(r, 0, 8, 1, ball);
  tipp(r, 0);
  tipp(r, 0);
  assert.ok(Math.abs(Math.hypot(ball.rollt!.x, ball.rollt!.z) - BALL.wurf) < 1e-9);
  const toene: number[] = [];
  let seit = 0;
  for (let t = 0; t < 200; t++) {
    r.schritt();
    for (const g of r.welt.laerm.geraeusche) if (g.id > seit) { seit = g.id; if (g.art === 'ball') toene.push(g.staerke); }
  }
  assert.ok(toene.length >= 1 && toene.every((s, i) => i === 0 || s <= toene[i - 1]!), toene.join(' '));
  assert.equal(ball.rollt, null);
  assert.ok(ball.x > 6 && ball.x < 12, 'er blieb im Zimmer');
  Object.assign(ball, { x: 9, z: 1 });
  hin(r, 0, 8, 1, ball);
  lauf(r, 0, 1, 0);
  takte(r, 20);
  assert.ok(ball.x > f.x + 0.4, `Ball ${ball.x}, Figur ${f.x}`);
});

test('Loses steckt nie ineinander: Der Ball prallt an der Pappfigur ab, der Tisch schiebt beide vor sich her', () => {
  const eng = (a: Moebel, b: Moebel): boolean => ueberlappen(grundflaeche(a), grundflaeche(b));
  const r = leer(1), ball = stell(r, 'ball', 9, 1), figur = stell(r, 'pappfigur', 10.2, 1);
  Object.assign(ball, { rollt: { x: BALL.wurf, z: 0 } });
  for (let t = 0; t < 100; t++) { r.schritt(); assert.ok(!eng(ball, figur), `Takt ${t}`); }
  assert.ok(ball.x < 9.6, `zurück bis ${ball.x}`);

  const q = leer(1), tisch = stell(q, 'tisch', 8.2, 1), b = stell(q, 'ball', 9.3, 1), p = stell(q, 'pappfigur', 9.9, 1);
  hin(q, 0, 7.1, 1, tisch);
  halt(q, 0);
  lauf(q, 0, 1, 0);
  for (let t = 0; t < 40; t++) { q.schritt(); assert.ok(!eng(tisch, b) && !eng(b, p) && !eng(tisch, p), `Takt ${t}`); }
  assert.ok(p.x > 10.3, `mitgeschoben bis ${p.x}`);
});

test('Der Wecker klingelt erst nach dem Vorlauf und dann eine Weile, der Fernseher läuft, bis ihn jemand abstellt', () => {
  const r = leer(1), wecker = stell(r, 'wecker', 9, 2.5), tv = stell(r, 'fernseher', 3, 2.5);
  hin(r, 0, 9, 3.2, wecker);
  tipp(r, 0);
  takte(r, WECKER.vorlauf * TAKT - 2);
  assert.equal(wecker.an, false);
  takte(r, 3);
  assert.equal(wecker.an, true);
  takte(r, WECKER.dauer * TAKT);
  assert.equal(wecker.an, false);
  hin(r, 0, 3, 3.2, tv);
  tipp(r, 0);
  takte(r, 200);
  assert.equal(tv.an, true);
  assert.ok(r.welt.laerm.geraeusche.some((g) => g.art === 'fernseher'));
  tipp(r, 0);
  assert.equal(tv.an, false);
});

test('Ziehen ist je Weg zu hören: auf dem Teppich leiser, ohne Bewegung gar nicht', () => {
  const laut = (teppich: boolean, x: number): number[] => {
    const r = leer(1);
    if (teppich) stell(r, 'teppich', 9, 2.5);
    const tisch = stell(r, 'tisch', 9, 2.5);
    hin(r, 0, 10.1, 2.5, tisch);
    halt(r, 0);
    lauf(r, 0, x, 0);
    takte(r, 20);
    return r.welt.laerm.geraeusche.filter((g) => g.art === 'ziehen').map((g) => g.staerke);
  };
  const [ohne, mit] = [laut(false, 1), laut(true, 1)];
  assert.equal(ohne.length, 2);
  assert.ok(ohne[0] === LAUT.ziehen.mittel && mit[0]! < ohne[0]! / 2);
  assert.deepEqual(laut(false, 0), []);
});

test('Packt das Alien zu, ist alles losgelassen, und der Tisch gehorcht nicht mehr', () => {
  const r = leer(1), tisch = stell(r, 'tisch', 9, 2.5), f = hin(r, 0, 10.1, 2.5, tisch);
  halt(r, 0);
  lauf(r, 0, 1, 0);
  takte(r, 5);
  f.zustand = 'gehoben';
  const x = tisch.x;
  takte(r, 5);
  assert.equal(f.zieht, null);
  assert.deepEqual([tisch.x, tisch.gezogenVon.length, tisch.zustand], [x, 0, 'normal']);
});
