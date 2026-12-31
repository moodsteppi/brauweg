/** In der Hand: Jeder Takt ist anders lang, und trotzdem auf Server und Gerät derselbe. Die Regeln drumherum (was ein Treffer bewirkt, wann sie loslässt) prüft jagd-fangen. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Staerke } from '../src/jagd/bots/werte.js';
import { zappellaengen, zappeltakt } from '../src/jagd/tun.js';
import type { MenschId } from '../src/jagd/typen.js';
import { DT, TRAGEN } from '../src/jagd/werte.js';
import { mit, mitschrift } from './jagd-bots-hilfe.js';
import { gruenAb, handUeber, raeumeAus, rundeMitAlien, taktAb, type Griff } from './jagd-hilfe.js';

const { takt: { sonst, schnell, abstand }, fenster, treffer, hoechstens } = TRAGEN;
/** Griffe aus einer ganzen Runde: jeder Mensch, alle paar Takte. */
const GRIFFE: readonly Griff[] = Array.from({ length: 1200 }, (_, i) => ({ id: (i % 6) as MenschId, seit: Math.round((12 + i * 0.35) * 1000) / 1000 }));
const laengen = (griff: Griff, n = 14): number[] => { const naechster = zappellaengen(griff); return Array.from({ length: n }, naechster); };
const mittel = (werte: readonly number[]): number => werte.reduce((a, b) => a + b, 0) / werte.length;
const istSchnell = (lang: number): boolean => lang <= schnell.bis;

test('jeder Takt liegt im festgelegten Bereich, hin und wieder ist einer schnell, und nie sind zwei hintereinander gleich lang', () => {
  const alle = GRIFFE.map((g) => laengen(g));
  for (const reihe of alle) for (const [i, lang] of reihe.entries()) {
    assert.ok((lang >= schnell.von && lang <= schnell.bis) || (lang >= sonst.von && lang <= sonst.bis), `${lang}`);
    if (i === 0) { assert.ok(!istSchnell(lang), 'der erste nie'); continue; }
    assert.ok(Math.abs(lang - reihe[i - 1]!) >= abstand, `${reihe[i - 1]} und gleich danach ${lang}`);
    assert.ok(!istSchnell(lang) || !istSchnell(reihe[i - 1]!), 'nie zwei schnelle nacheinander');
  }
  const flach = alle.flat(), anteil = flach.filter(istSchnell).length / flach.length;
  assert.ok(anteil > 0.17 && anteil < 0.27, `${anteil}`);
  // Auch die gewöhnlichen kommen in allen Längen vor, nicht nur um die Mitte herum.
  for (let ab: number = sonst.von; ab < sonst.bis - 0.01; ab += 0.11) assert.ok(flach.filter((l) => l >= ab && l < ab + 0.11).length > flach.length * 0.1, `ab ${ab}`);
});

test('derselbe Griff hat immer dieselben Takte, auch mit der gerundeten Zeit aus der Sicht; jeder andere hat andere, und keiner wiederholt sich', () => {
  for (const g of GRIFFE.slice(0, 200)) {
    assert.deepEqual(laengen(g), laengen({ ...g }));
    assert.deepEqual(laengen({ ...g, seit: g.seit + 3e-10 }), laengen(g), 'was sich beim Zählen der Takte an Rundung ansammelt, ändert nichts');
    const gleich = (andere: number[], reihe = laengen(g)): number => andere.filter((l, i) => Math.abs(l - reihe[i]!) < 0.005).length;
    assert.ok(gleich(laengen({ ...g, seit: g.seit + DT })) < 5, 'einen Takt später gepackt');
    assert.ok(gleich(laengen({ ...g, id: ((g.id + 1) % 6) as MenschId })) < 5, 'ein anderer Mensch');
    for (const jede of [2, 3, 4, 5]) assert.ok(gleich(laengen(g).slice(jede)) < 5, `wiederholt sich nach ${jede}`);
  }
});

test('das Fenster liegt in jedem Takt am Ende: je kürzer er ist, desto früher kommt es und desto kürzer ist es, aber nie kürzer als 0,16 s', () => {
  for (const g of GRIFFE.slice(0, 60)) {
    let ab = g.seit;
    for (const [nr, lang] of laengen(g, 10).entries()) {
      if (ab + lang - g.seit > hoechstens) break;
      const druck = (im: number): string => { const t = zappeltakt(g, ab + im); assert.ok(t.nr === nr && Math.abs(t.lang - lang) < 1e-9 && Math.abs(t.im - im) < 1e-6, `${nr}: ${JSON.stringify(t)} bei ${im}`); return t.druck; };
      const gruen = lang * (1 - fenster);
      assert.ok(lang - gruen >= 0.16 - 1e-9, `${lang - gruen}`);
      assert.deepEqual([0, 0.3 * lang, 0.4 * lang, gruen - 0.002, gruen + 0.002, lang - 0.002].map(druck), ['nichts', 'nichts', 'daneben', 'daneben', 'sitzt', 'sitzt']);
      ab += lang;
    }
    assert.ok(Math.abs(ab - g.seit - taktAb(g, 10)) < 1e-9 || ab - g.seit > hoechstens - sonst.bis);
  }
  // Vor dem Zupacken und lange danach fragt nur, wessen Uhr falsch geht.
  assert.equal(zappeltakt(GRIFFE[0]!, -50).nr, 0); assert.ok(zappeltakt(GRIFFE[0]!, 1e12).nr < hoechstens / schnell.von);
});

test('im Mittel ist man so schnell frei wie mit lauter Takten von 0,75 s, und selten viel früher', () => {
  const frei = GRIFFE.map((g) => gruenAb(g, treffer - 1)).sort((a, b) => a - b), an = (anteil: number): number => frei[Math.floor(anteil * frei.length)]!, vorher = treffer * 0.75 - 0.3;
  assert.ok(Math.abs(mittel(frei) / vorher - 1) < 0.05, `${mittel(frei)} statt ${vorher}`);
  assert.ok(an(0.05) > 3.3 && an(0.95) < 5.1 && frei[0]! > 2.6, `${frei[0]} ${an(0.05)} ${an(0.95)}`);
});

test('Hämmern hilft auch bei schnellen Takten nicht', () => {
  for (const jeSekunde of [6, 8, 12]) {
    let gut = 0, alle = 0;
    for (const g of GRIFFE.slice(0, 300)) {
      let zuletzt = -1;
      for (let um = g.seit; um < g.seit + 8; um += 1 / jeSekunde) {
        const { nr, druck } = zappeltakt(g, um);
        if (druck === 'nichts' || nr <= zuletzt) continue;
        zuletzt = nr; alle++;
        if (druck === 'sitzt') gut++;
      }
    }
    assert.ok(gut / alle < 0.1, `${jeSekunde} Drücke je Sekunde: ${gut} von ${alle}`);
  }
});

/** Ein Computergegner in der Hand, die ihn immer wieder zwölf Sekunden hält: wie jeder Takt für ihn ausging. */
function versuche(staerke: Staerke, griffe: number): { lang: number; traf: boolean; frueh: boolean; spaet: boolean }[] {
  const r = mit(rundeMitAlien(1, 11), 'mittel', staerke), f = r.welt.menschen[0]!, { alien } = r.welt, aus: ReturnType<typeof versuche> = [];
  raeumeAus(r); handUeber(r, { x: 43, z: 9 }); r.setzeBot(f.sitz, true);
  const zeilen = mitschrift(r, f.sitz);
  for (let i = 0; i < griffe; i++) {
    const griff = { id: f.id, seit: r.welt.zeit };
    Object.assign(f, { zustand: 'zappelt', fahrt: null }); alien.traegt = { ...griff }; zeilen.length = 0;
    // Er kommt nie frei: So sieht man jeden Takt bis zum letzten.
    while (r.welt.zeit - griff.seit < hoechstens - 0.2) { r.schritt(); f.zappeln = 0; Object.assign(r.welt.uhr, { dauer: r.welt.zeit + 100 }); }
    alien.traegt = null;
    const druecke = zeilen.filter((z) => z.aktion.art === 'zappeln').map((z) => zappeltakt(griff, z.um));
    for (const [nr, lang] of laengen(griff, 40).entries()) {
      if (taktAb(griff, nr + 2) > hoechstens - 0.2) break;
      const hier = druecke.filter((d) => d.nr === nr && d.druck !== 'nichts');
      assert.ok(hier.length <= 1, 'je Takt drückt er einmal');
      aus.push({ lang, traf: hier[0]?.druck === 'sitzt', frueh: hier[0]?.druck === 'daneben', spaet: druecke.some((d) => d.nr === nr + 1 && d.druck === 'nichts') });
    }
  }
  return aus;
}
const quote = (v: readonly { traf: boolean }[]): number => v.filter((t) => t.traf).length / v.length;

test('Computergegner treffen lange Takte meistens und schnelle nur jedes zweite Mal; daneben heißt mal zu früh, mal zu spät', () => {
  const alle = versuche('mittel', 90), kurz = alle.filter((t) => istSchnell(t.lang)), lang = alle.filter((t) => t.lang > 0.95), daneben = alle.filter((t) => !t.traf);
  assert.ok(kurz.length > 150 && lang.length > 200, `${kurz.length} ${lang.length}`);
  assert.ok(quote(kurz) > 0.45 && quote(kurz) < 0.63, `schnell: ${quote(kurz)}`);
  assert.ok(quote(lang) > 0.77 && quote(lang) < 0.91, `lang: ${quote(lang)}`);
  const frueh = daneben.filter((t) => t.frueh).length / daneben.length, spaet = daneben.filter((t) => t.spaet).length / daneben.length;
  assert.ok(frueh > 0.35 && spaet > 0.35 && frueh + spaet > 0.98, `zu früh ${frueh}, zu spät ${spaet}`);
  const [leicht, schwer] = [quote(versuche('leicht', 40)), quote(versuche('schwer', 40))];
  assert.ok(leicht < quote(alle) - 0.07 && schwer > quote(alle) + 0.07 && schwer < 0.96, `${leicht} ${quote(alle)} ${schwer}`);
});
