import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Runde } from '../src/runde.js';
import type { Aktion, Mensch, MenschId, Moebel, MoebelArt, Punkt, Viertel, Zeichen } from '../src/typen.js';
import { stelleMoebel } from '../src/welt.js';
import { DT, MENSCH, MOEBEL, TAKT, TUN, WECKER, ZEITEN } from '../src/werte.js';
import { zufallAus } from '../src/zufall.js';
import { runde, takte } from './hilfe.js';

interface Knopf { tippen: string | null; halten: string | null; stand: number | null; zielTippen: number | null; zielHalten: number | null; hilfe: boolean }
const knopf = (r: Runde, nr = 0): Knopf => (r.sichtFuer(nr + 1).teile['handeln-mensch'] as unknown as { knopf: Record<string, Knopf> }).knopf[nr]!;

function leer(menschen: 1 | 2 | 3 = 1, startwert = 7): Runde {
  const r = runde(menschen, startwert);
  // Der erste Takt stellt Uhr und Zimmer; danach gilt, was der Test hinstellt.
  takte(r, 1);
  r.welt.moebel = [];
  r.welt.zimmer = 3;
  r.welt.uhr.tag = 3;
  r.welt.menschen.forEach((f, i) => Object.assign(f, { x: 0.5 + i * 0.7, z: 4.6 }));
  return r;
}
const stell = (r: Runde, art: MoebelArt, x: number, z: number, viertel: Viertel = 0): Moebel => stelleMoebel(r.welt, art, x, z, { viertel });
function hin(r: Runde, nr: number, x: number, z: number, zu?: Punkt): Mensch {
  const f = r.welt.menschen[nr]!;
  Object.assign(f, { x, z, winkel: zu ? Math.atan2(zu.x - x, zu.z - z) : 0 });
  return f;
}
const tipp = (r: Runde, nr = 0): boolean => r.handeln(nr + 1, { art: 'benutzen' });
const halt = (r: Runde, nr = 0, an = true): boolean => r.handeln(nr + 1, { art: 'halten', an });
function inDieNacht(r: Runde): void {
  Object.assign(r.welt.uhr, { seit: ZEITEN.tag, dauer: ZEITEN.tag });
  takte(r, 2);
  assert.equal(r.welt.uhr.phase, 'nacht');
}

test('Der Knopf sagt für jeden Gegenstand, was Tippen und Halten tun', () => {
  const erwartet: [MoebelArt, string | null, string | null][] = [
    ['bett', 'verstecken', 'ziehen'], ['schrank', 'verstecken', 'ziehen'], ['tisch', null, 'ziehen'], ['kommode', null, 'ziehen'],
    ['stuhl', 'tragen', null], ['hocker', 'tragen', null], ['vorhang', 'tragen', null], ['pappfigur', 'tragen', null], ['ball', 'tragen', null],
    ['decke', 'tragen', 'seil'], ['sofa', 'feder', 'ziehen'], ['suppe', 'essen', 'tragen'], ['fernseher', 'anschalten', 'ziehen'],
    ['teppich', null, 'ziehen'], ['wecker', 'anschalten', 'tragen'], ['kiste', null, 'ziehen'],
  ];
  for (const [art, tippen, halten] of erwartet) {
    const r = leer(), m = stell(r, art, 9, 2);
    hin(r, 0, 9, 2 + MOEBEL[art].t / 2 + 0.4, m);
    const s = knopf(r);
    assert.deepEqual([s.tippen, s.halten], [tippen, halten], art);
  }
  const r = leer();
  hin(r, 0, 9, 2);
  assert.deepEqual([knopf(r).tippen, knopf(r).halten], [null, null]);
  assert.equal(tipp(r), false);
});

test('So liest es die Anzeige: teile[handeln-mensch].knopf je Figur mit tippen, halten und stand, nie beim Alien', () => {
  const r = leer(2), bett = stell(r, 'bett', 9, 2);
  hin(r, 0, 9, 2 + MOEBEL.bett.t / 2 + 0.4, bett);
  for (const sitz of [1, 2]) {
    const teil = r.sichtFuer(sitz).teile['handeln-mensch'] as unknown as { knopf: Record<string, Knopf> };
    assert.deepEqual(Object.keys(teil.knopf), ['0', '1'], 'nach Nummer der Figur');
    const { tippen, halten, stand } = teil.knopf[0]!;
    assert.deepEqual({ tippen, halten, stand }, { tippen: 'verstecken', halten: 'ziehen', stand: null });
  }
  assert.equal(r.sichtFuer(0).teile['handeln-mensch'], undefined);
});

test('Was auf dem Knopf steht, geschieht: Kein Angebot läuft ins Leere, und ohne Angebot geschieht nichts', () => {
  const arten: MoebelArt[] = ['bett', 'schrank', 'tisch', 'stuhl', 'vorhang', 'ball', 'decke', 'sofa', 'suppe', 'fernseher', 'teppich', 'wecker', 'pappfigur', 'hocker', 'kommode'];
  const zufall = zufallAus(5);
  let geprueft = 0;
  for (let n = 0; n < 400; n++) {
    const r = leer(1, n + 1);
    for (let i = 0; i < 4; i++) stell(r, arten[Math.floor(zufall() * arten.length)]!, 8 + zufall() * 2.5, 1.2 + zufall() * 2.5);
    hin(r, 0, 9 + zufall(), 2 + zufall());
    r.welt.menschen[0]!.winkel = zufall() * 6;
    takte(r, 1);
    for (const halten of [false, true]) {
      const vorher = knopf(r), steht = halten ? vorher.halten : vorher.tippen;
      if (halten) {
        halt(r);
        const f = r.welt.menschen[0]!;
        // `halten` ist immer true; ob etwas geschah, zeigt die Figur.
        assert.equal(steht !== null, f.zieht !== null || f.traegt !== null || f.zustand === 'benutzt', `halten: ${steht}`);
      } else if (steht !== 'ablegen') assert.equal(tipp(r), steht !== null, `tippen: ${steht}`);
      if (steht) geprueft++;
      if (r.welt.menschen[0]!.zustand !== 'steht' || r.welt.menschen[0]!.traegt !== null) break;
    }
  }
  assert.ok(geprueft > 200, `${geprueft}`);
});

test('Angeschautes gewinnt vor Nahem, unter Angeschautem das Nähere, der Teppich zuletzt', () => {
  const r = leer(), links = stell(r, 'stuhl', 8, 2.5), rechts = stell(r, 'hocker', 9.6, 2.5);
  hin(r, 0, 8.9, 2.5, links);
  assert.equal(knopf(r).zielTippen, links.id, 'der Hocker ist näher, geschaut wird zum Stuhl');
  hin(r, 0, 8.9, 2.5, { x: 8.9, z: 5 });
  assert.equal(knopf(r).zielTippen, rechts.id, 'schaut zu keinem von beiden: das Nähere');
  const teppich = stell(r, 'teppich', 8.9, 2.5), tisch = stell(r, 'tisch', 8.9, 3.6);
  assert.equal(knopf(r).zielHalten, tisch.id);
  r.welt.moebel = [teppich];
  assert.equal(knopf(r).zielHalten, teppich.id);
});

test('Durch eine Zwischenwand reicht der Knopf nicht', () => {
  const r = leer(), stuhl = stell(r, 'stuhl', 6.4, 1);
  hin(r, 0, 5.6, 1, stuhl);
  assert.equal(knopf(r).tippen, null);
});

test('Kein Flackern: Zwischen zwei gleich guten Zielen bleibt die Wahl, bis das andere deutlich besser ist', () => {
  const r = leer(), a = stell(r, 'stuhl', 8.3, 2), b = stell(r, 'stuhl', 9.7, 2), f = hin(r, 0, 8.98, 2.6);
  f.winkel = Math.PI;
  takte(r, 1);
  assert.equal(knopf(r).zielTippen, a.id);
  let wechsel = 0, bisher = a.id;
  for (let i = 0; i < 100; i++) {
    f.x = 9 + (i % 2 ? 0.05 : -0.05);
    f.winkel = Math.PI + (i % 3 ? 0.05 : -0.05);
    r.schritt();
    const ziel = knopf(r).zielTippen!;
    if (ziel !== bisher) wechsel++;
    bisher = ziel;
  }
  assert.equal(wechsel, 0);
  f.x = 9.3;
  takte(r, 2);
  assert.equal(knopf(r).zielTippen, b.id);
});

test('Ein genanntes Ziel geht vor dem Blick, aber nicht über die Reichweite hinaus', () => {
  const r = leer(), nah = stell(r, 'stuhl', 8, 2.5), auch = stell(r, 'stuhl', 9.6, 2.5), fern = stell(r, 'stuhl', 13, 2.5);
  const f = hin(r, 0, 8.8, 2.5, nah);
  assert.equal(r.handeln(1, { art: 'benutzen', ziel: fern.id }), false);
  assert.equal(r.handeln(1, { art: 'benutzen', ziel: auch.id }), true);
  assert.equal(f.traegt, auch.id);
});

test('Verstecken: weg für das Alien, ein Platz je Möbel, heraus am Eingang', () => {
  const r = leer(2), bett = stell(r, 'bett', 9, 2);
  const f = hin(r, 0, 9, 3.4, bett), g = hin(r, 1, 10, 2, bett);
  Object.assign(r.welt.alien, { blick: { x: 9, z: 2.5 }, blickZiel: { x: 9, z: 2.5 } });
  assert.equal(r.sichtFuer(0).menschen.length, 2);
  const vorher = JSON.stringify(r.sichtFuer(0).moebel);
  tipp(r);
  assert.equal(f.versteckIn, bett.id);
  assert.deepEqual(r.sichtFuer(0).menschen.map((m) => m.id), [1]);
  assert.equal(JSON.stringify(r.sichtFuer(0).moebel), vorher, 'das Bett sieht aus wie leer');
  assert.equal(knopf(r, 1).tippen, null, 'besetzt');
  assert.equal(tipp(r, 1), false);
  assert.equal(knopf(r).tippen, 'herauskommen');
  r.handeln(1, { art: 'laufen', x: 1, z: 0 });
  takte(r, 10);
  assert.deepEqual([f.x, f.z], [bett.x, bett.z], 'drin läuft niemand');
  r.handeln(1, { art: 'laufen', x: 0, z: 0 });
  tipp(r);
  assert.equal(f.versteckIn, null);
  assert.ok(Math.hypot(f.x - 9, f.z - 3.4) < 0.01 && g.versteckIn === null);
});

test('Unter einer Decke versteckt: Nimmt jemand sie weg, steht die Figur im Freien; sie kann sie auch mitnehmen', () => {
  const bau = (): { r: Runde; f: Mensch; tisch: Moebel; decke: Moebel } => {
    const r = leer(), tisch = stell(r, 'tisch', 9, 2), decke = stell(r, 'decke', 12.9, 2), f = hin(r, 0, 12.9, 3.2, decke);
    tipp(r);
    hin(r, 0, 9, 3, tisch);
    assert.equal(knopf(r).tippen, 'zudecken');
    tipp(r);
    assert.equal(knopf(r).tippen, 'verstecken');
    tipp(r);
    assert.equal(f.versteckIn, tisch.id);
    return { r, f, tisch, decke };
  };
  const a = bau();
  a.tisch.verdecktVon = null;
  takte(a.r, 1);
  assert.equal(a.f.versteckIn, null);
  assert.equal(a.f.zustand, 'steht');
  const b = bau();
  assert.equal(knopf(b.r).halten, 'tragen');
  halt(b.r);
  assert.deepEqual([b.f.versteckIn, b.f.traegt, b.tisch.verdecktVon, b.tisch.zustand], [null, b.decke.id, null, 'normal']);
});

test('Suppe: Kraft und Löffel, einmal; wer wegläuft, bricht ab', () => {
  const r = leer(), suppe = stell(r, 'suppe', 9, 2), f = hin(r, 0, 9, 2.6, suppe);
  tipp(r);
  assert.equal(f.zustand, 'benutzt');
  takte(r, 10);
  assert.ok(Math.abs(knopf(r).stand! - (10 * DT) / TUN.essen) < 0.02);
  r.handeln(1, { art: 'laufen', x: 1, z: 0 });
  takte(r, 10);
  assert.equal(f.material.length, 0);
  assert.notEqual(f.zustand, 'benutzt');
  r.handeln(1, { art: 'laufen', x: 0, z: 0 });
  takte(r, TUN.essen * TAKT);
  assert.equal(f.material.length, 0, 'abgebrochen bleibt abgebrochen');
  hin(r, 0, 9, 2.6, suppe);
  tipp(r);
  takte(r, TUN.essen * TAKT + 1);
  assert.deepEqual(f.material, ['loeffel']);
  assert.ok(f.kraftBis > r.welt.zeit + MENSCH.kraftDauer - 0.2);
  assert.equal(knopf(r).tippen, 'tragen', 'die leere Schüssel');
});

test('Sofa: erst die Feder, dann ausruhen für Kraft', () => {
  const r = leer(), sofa = stell(r, 'sofa', 9, 2), f = hin(r, 0, 9, 3, sofa);
  tipp(r);
  takte(r, TUN.feder * TAKT + 1);
  assert.deepEqual([f.material, f.kraftBis], [['feder'], 0]);
  assert.equal(knopf(r).tippen, 'ausruhen');
  tipp(r);
  assert.equal(f.zustand, 'ruht');
  takte(r, TUN.ausruhen * TAKT + 1);
  assert.ok(f.kraftBis > r.welt.zeit);
});

test('Seil aus der Decke: nur solange der Knopf gehalten wird, dann ist die Decke weg', () => {
  const r = leer(), decke = stell(r, 'decke', 9, 2), f = hin(r, 0, 9, 3, decke);
  halt(r);
  takte(r, 20);
  halt(r, 0, false);
  takte(r, TUN.seil * TAKT);
  assert.deepEqual([f.material, r.welt.moebel.length], [[], 1]);
  tipp(r);
  assert.equal(f.traegt, decke.id);
  halt(r);
  takte(r, TUN.seil * TAKT + 1);
  assert.deepEqual([f.material, f.traegt, r.welt.moebel.length], [['seil'], null, 0]);
});

test('Zwei am selben Sofa: Nur eine Feder ist drin', () => {
  const r = leer(2), sofa = stell(r, 'sofa', 9, 2);
  hin(r, 0, 8.5, 3, sofa);
  hin(r, 1, 9.5, 3, sofa);
  tipp(r, 0);
  tipp(r, 1);
  takte(r, TUN.feder * TAKT + 5);
  assert.equal(r.welt.menschen.flatMap((f) => f.material).length, 1);
  assert.ok(r.welt.menschen.every((f) => f.zustand !== 'benutzt'));
});

test('Sofa allein: Der Knopf zieht und sagt, dass jemand fehlt', () => {
  const r = leer(2), sofa = stell(r, 'sofa', 9, 2);
  hin(r, 0, 8.5, 3, sofa);
  hin(r, 1, 9.5, 3, sofa);
  halt(r, 0);
  takte(r, 1);
  assert.deepEqual([knopf(r).halten, knopf(r).hilfe], ['ziehen', true]);
  halt(r, 1);
  assert.equal(knopf(r).hilfe, false);
});

test('Zeichen ans Team: zu sehen, solange es gilt, auch aus dem Versteck, dann aber nicht für das Alien', () => {
  const r = leer(2), bett = stell(r, 'bett', 9, 2);
  hin(r, 0, 9, 3.4, bett);
  const zeichen: Zeichen = 'hierher';
  tipp(r);
  assert.equal(r.handeln(1, { art: 'zeichen', zeichen }), true);
  assert.equal(r.sichtFuer(2).menschen[0]!.zeichen, zeichen);
  assert.ok(!JSON.stringify(r.sichtFuer(0)).includes(zeichen));
  takte(r, MENSCH.zeichenDauer * TAKT + 1);
  assert.equal(r.welt.menschen[0]!.zeichen, null);
});

test('In der Hand steht Zappeln auf dem Knopf, mit Fortschritt, und sonst geht nichts', () => {
  const r = leer(), stuhl = stell(r, 'stuhl', 9, 2), f = hin(r, 0, 9, 2.7, stuhl);
  Object.assign(f, { zustand: 'gehoben', zappeln: 0.24 });
  assert.deepEqual([knopf(r).tippen, knopf(r).halten, knopf(r).stand], ['zappeln', null, 0.24]);
  assert.equal(tipp(r), false);
  assert.equal(f.traegt, null);
});

test('Nachts mit Löffel: „graben“ auf dem Knopf; lehnt der Tunnel ab, zieht derselbe Knopf', () => {
  const r = leer(), bett = stell(r, 'bett', 9, 2), f = hin(r, 0, 9, 3.3, bett);
  f.material.push('loeffel');
  assert.equal(knopf(r).halten, 'ziehen', 'tags');
  inDieNacht(r);
  assert.equal(knopf(r).halten, 'graben');
  // tunnel.ts ist hier noch leer und lehnt deshalb immer ab.
  halt(r);
  if (f.zustand === 'graebt') return;
  halt(r, 0, false);
  assert.equal(knopf(r).halten, 'ziehen');
  halt(r);
  assert.equal(f.zieht, bett.id);
});

/** Spielt mit festem Zufall los und gibt den ganzen Verlauf zurück. */
function verlauf(startwert: number, sekunden: number, je: (r: Runde) => void = () => undefined): string[] {
  const r = runde(3, startwert), zufall = zufallAus(startwert + 1000), spur: string[] = [];
  for (const [art, x, z] of [['sofa', 3.6, 0.8], ['decke', 1.8, 2.9], ['suppe', 4.6, 3.4], ['ball', 2.4, 4.4], ['wecker', 5.4, 4.4], ['fernseher', 5, 1.6], ['teppich', 3.4, 2.4]] as const) stell(r, art, x, z);
  for (let t = 0; t < sekunden * TAKT && !r.vorbei; t++) {
    for (let nr = 1; nr <= 3; nr++) {
      const w = zufall();
      const aktion: Aktion | null = w < 0.04 ? { art: 'laufen', x: zufall() * 2 - 1, z: zufall() * 2 - 1 } : w < 0.06 ? { art: 'benutzen' }
        : w < 0.08 ? { art: 'halten', an: zufall() < 0.8 } : w < 0.083 ? { art: 'zeichen', zeichen: 'leise' } : null;
      if (aktion) r.handeln(nr, aktion);
    }
    if (zufall() < 0.05) r.handeln(0, { art: 'blick', x: zufall() * 18, z: zufall() * 5 });
    r.schritt();
    je(r);
    spur.push(JSON.stringify(r.welt));
  }
  return spur;
}

test('Derselbe Startwert gibt denselben Verlauf, Takt für Takt', () => {
  const [a, b] = [verlauf(11, 200), verlauf(11, 200)];
  assert.equal(a.length, 200 * TAKT);
  assert.equal(a.findIndex((s, i) => s !== b[i]), -1);
  assert.notEqual(verlauf(12, 200).at(-1), a.at(-1));
});

test('sichtFuer verrät dem Alien nichts Verdecktes, in keinem Takt', () => {
  const gesehen = { versteckt: 0, material: 0, wecker: 0, traegtVersteckt: 0, blind: 0 };
  for (const startwert of [3, 4, 5]) {
    verlauf(startwert, 200, (r) => {
      const { welt } = r, s = r.sichtFuer(0), text = JSON.stringify(s);
      for (const wort of ['versteckIn', 'material', 'geheim', 'klingeltUm', 'rollt', 'gezogenVon', 'knopf', 'kraftBis', 'zielTippen', 'loeffel', 'feder', '"seil",', '"seil"]']) {
        assert.ok(!text.includes(wort), `„${wort}“ in der Sicht des Alien`);
      }
      assert.equal(s.teile['handeln-mensch'], undefined);
      assert.equal(s.teile['moebel'], undefined);
      const zu = welt.menschen.filter((f) => f.versteckIn !== null);
      for (const f of zu) {
        gesehen.versteckt++;
        assert.ok(!s.menschen.some((m) => m.id === f.id), 'ein Versteckter ist zu sehen');
        assert.ok(!s.moebel.some((m) => m.getragenVon === f.id));
      }
      if (welt.menschen.some((f) => f.material.length)) gesehen.material++;
      if (s.blind) { gesehen.blind++; assert.deepEqual([s.menschen, s.moebel], [[], []]); }
      // Ein gestellter Wecker sieht aus wie jeder andere, bis er klingelt.
      for (const m of welt.moebel) if (m.klingeltUm && !m.an) { gesehen.wecker++; assert.ok(!s.moebel.some((n) => n.id === m.id && n.an)); }
      assert.ok(s.ereignisse.every((e) => !['material', 'versteckt', 'geraeusch', 'teil'].includes(e.art)));
    });
  }
  assert.ok(gesehen.versteckt > 100 && gesehen.material > 100 && gesehen.wecker > 20 && gesehen.blind > 100, JSON.stringify(gesehen));
  assert.ok(WECKER.vorlauf > 0);
});

test('Ob jemand im Versteck sitzt oder daneben geflohen ist, macht für das Alien keinen Unterschied', () => {
  const sicht = (versteckt: boolean): string => {
    const r = leer(1), bett = stell(r, 'bett', 9, 2);
    hin(r, 0, 9, 3.4, bett);
    r.schritt();
    if (versteckt) tipp(r);
    else r.welt.menschen[0]!.verdeckt = true;
    const { menschen, moebel, ereignisse, teile } = r.sichtFuer(0);
    return JSON.stringify({ menschen, moebel, ereignisse, teile });
  };
  assert.equal(sicht(true), sicht(false));
});

test('Botwechsel mitten im Ziehen und Knüpfen lässt nichts hängen', () => {
  const r = leer(2), tisch = stell(r, 'tisch', 9, 2), decke = stell(r, 'decke', 15, 2);
  hin(r, 0, 9, 2.9, tisch);
  hin(r, 1, 15, 3, decke);
  halt(r, 0);
  halt(r, 1);
  takte(r, 5);
  r.setzeBot(1, true);
  r.setzeBot(2, true);
  takte(r, 2);
  assert.deepEqual(tisch.gezogenVon, []);
  for (const f of r.welt.menschen) assert.deepEqual([f.zieht, f.haelt, f.zustand], [null, false, 'steht'], `Figur ${f.id as MenschId}`);
});
