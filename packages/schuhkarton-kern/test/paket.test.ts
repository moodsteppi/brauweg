import assert from 'node:assert/strict';
import test from 'node:test';
import type { Runde } from '../src/runde.js';
import type { Moebel } from '../src/typen.js';
import { stelleMoebel } from '../src/welt.js';
import { PAKET, PAKET_WEG, TAKT, ZEITEN } from '../src/werte.js';
import { runde, takte } from './hilfe.js';
import { figur, setze, springe, zahl } from './wege-hilfe.js';

function mitKiste(menschen: 1 | 2 | 3 = 2): { r: Runde; kiste: Moebel } {
  const r = runde(menschen);
  takte(r, 1);
  const kiste = stelleMoebel(r.welt, 'kiste', 4.5, 3.9, { geschenktAm: 1 });
  takte(r, 1);
  setze(figur(r), 4.5, 3);
  return { r, kiste };
}
const benutze = (r: Runde, sitz = 1): boolean => r.handeln(sitz, { art: 'benutzen' });
const schuettle = (r: Runde, kiste: Moebel): boolean => r.handeln(0, { art: 'schuetteln', moebel: kiste.id });

test('Die Abholzeit steht mit der Lieferung fest: am nächsten Morgen, und beide Seiten sehen sie', () => {
  const { r } = mitKiste();
  const { abholungUm } = r.welt.wege.paket;
  assert.ok(Math.abs(abholungUm - (ZEITEN.tag + ZEITEN.nacht + PAKET.abholzeit)) < 0.2);
  assert.ok(Math.abs(r.sichtFuer(0).wege.paket.abholungUm - abholungUm) < 0.001);
  assert.ok(Math.abs(r.sichtFuer(1).wege.paket.abholungUm - abholungUm) < 0.001);
});

test('Einer passt hinein, und an der Kiste ist für das Alien nichts anders', () => {
  const { r, kiste } = mitKiste();
  const vorher = r.sichtFuer(0);
  assert.ok(benutze(r));
  takte(r, 1);
  const f = figur(r);
  assert.equal(f.versteckIn, kiste.id);
  assert.equal(r.welt.wege.paket.insasse, f.id);
  const { x, z } = figur(r, 1);
  setze(figur(r, 1), 4.5, 3);
  benutze(r, 2);
  assert.equal(figur(r, 1).versteckIn, null);
  setze(figur(r, 1), x, z);
  const s = r.sichtFuer(0);
  const zeile = (q: typeof s): unknown => q.moebel.find((m) => m.id === kiste.id);
  assert.deepEqual(zeile(s), zeile(vorher));
  assert.deepEqual(s.wege.paket, vorher.wege.paket);
  // Vorher stand sie sichtbar davor und war eine der Gestalten, jetzt ist sie fort. Das sieht das Alien zu Recht (es
  // könnte ebenso ein anderes Versteck sein); sonst darf sich an den Teilen nichts geändert haben.
  const ohneSie = (q: typeof s): unknown => {
    const blick = q.teile['alien-blick'] as { gestalten: { x: number; z: number }[] };
    return { ...q.teile, 'alien-blick': { gestalten: blick.gestalten.filter((g) => Math.hypot(g.x - 4.5, g.z - 3) > 0.01) } };
  };
  assert.deepEqual(s.teile, ohneSie(vorher));
  assert.ok(!s.menschen.some((m) => m.id === f.id));
  assert.equal(zahl(r, 'kisteBestiegen', 0), 0);
  assert.equal(zahl(r, 'kisteBestiegen', 1), 1);
});

test('Wieder heraus geht es mit demselben Knopf', () => {
  const { r } = mitKiste();
  benutze(r); takte(r, 1); benutze(r); takte(r, 1);
  assert.equal(figur(r).versteckIn, null);
  assert.equal(r.welt.wege.paket.insasse, null);
  assert.equal(figur(r).zustand, 'steht');
});

test('Zur Abholzeit räumt das Alien die Kiste weg, wer darin sitzt, steht auf dem Tisch', () => {
  const { r, kiste } = mitKiste();
  benutze(r);
  springe(r, 'tag', 2);
  r.welt.wege.paket.abholungUm = r.welt.zeit + 1;
  takte(r, TAKT + 1);
  assert.ok(!r.welt.moebel.includes(kiste));
  assert.equal(figur(r).ort, 'tisch');
  assert.deepEqual(figur(r).weg, { art: 'paket', tunnel: null });
  assert.equal(zahl(r, 'kisteAbgeholt', 0), 1);
  assert.equal(zahl(r, 'draussen', 0), 0, 'ob jemand darin war, bleibt offen');
  assert.equal(r.welt.wege.paket.kiste, null);
});

test('Niemand wartet ewig: Jede Kiste geht vor dem letzten Gong hinaus, egal wann sie kam', () => {
  for (const tag of [1, 2, 3, 4] as const) {
    const r = runde();
    if (tag > 1) springe(r, 'tag', tag); else takte(r, 1);
    takte(r, 5 * TAKT);
    const kiste = stelleMoebel(r.welt, 'kiste', 4.5, 3.9, { geschenktAm: tag });
    takte(r, 1);
    let warte = 0;
    while (r.welt.moebel.includes(kiste) && !r.vorbei && warte < 200 * TAKT) { r.schritt(); warte++; }
    assert.ok(!r.vorbei && !r.welt.moebel.includes(kiste), `Tag ${tag}`);
    assert.ok(tag === 4 || r.welt.uhr.tag === tag + 1);
  }
});

test('Schütteln verrät den Insassen und geht je Kiste nur einmal', () => {
  const { r, kiste } = mitKiste();
  benutze(r); takte(r, 1);
  assert.ok(schuettle(r, kiste));
  takte(r, 1);
  assert.equal(kiste.zustand, 'wackelt');
  assert.ok(r.welt.laerm.geraeusche.some((g) => g.art === 'rutschen'));
  takte(r, PAKET_WEG.schuettelDauer * TAKT + 1);
  const f = figur(r);
  const meldung = r.sichtFuer(0).ereignisse.find((e) => e.art === 'kisteGeschuettelt');
  assert.ok(meldung && meldung.art === 'kisteGeschuettelt' && meldung.gefunden);
  assert.equal(f.versteckIn, null);
  assert.equal(f.ort, 'haus');
  assert.equal(kiste.zustand, 'offen');
  assert.equal(schuettle(r, kiste), false);
  takte(r, PAKET_WEG.benommen * TAKT + 2);
  setze(f, 4.5, 3);
  assert.ok(benutze(r), 'danach ist die Kiste sogar sicher');
});

test('Die Antwort auf Schütteln verrät nichts vorab, und kurz vor dem Abholen ist es zu spät', () => {
  for (const besetzt of [false, true]) {
    const { r, kiste } = mitKiste();
    if (besetzt) benutze(r);
    takte(r, 1);
    assert.equal(schuettle(r, kiste), true);
    takte(r, 40);
    const e = r.sichtFuer(0).ereignisse.find((x) => x.art === 'kisteGeschuettelt');
    assert.equal(e?.art === 'kisteGeschuettelt' && e.gefunden, besetzt);
  }
  const { r, kiste } = mitKiste();
  r.welt.wege.paket.abholungUm = r.welt.zeit + PAKET_WEG.schuettelSperre - 0.1;
  assert.equal(schuettle(r, kiste), false);
  assert.ok(benutze(r), 'einsteigen geht noch');
});

test('Schlafend oder mit voller Hand schüttelt das Alien nicht', () => {
  const { r, kiste } = mitKiste();
  r.welt.alien.haelt = { art: 'moebel', id: 1, seit: 0 };
  assert.equal(schuettle(r, kiste), false);
  r.welt.alien.haelt = null;
  springe(r, 'nacht', 1);
  assert.equal(schuettle(r, kiste), false);
});

test('Festhalten sperrt den Weg nicht, und eine zweite Kiste rückt nach', () => {
  const { r, kiste } = mitKiste();
  const zweite = stelleMoebel(r.welt, 'kiste', 2.5, 1, { geschenktAm: 1 });
  benutze(r);
  kiste.inDerHand = true;
  r.welt.alien.haelt = { art: 'moebel', id: kiste.id, seit: 0 };
  r.welt.wege.paket.abholungUm = r.welt.zeit;
  takte(r, 1);
  assert.equal(figur(r).ort, 'tisch');
  assert.equal(r.welt.alien.haelt, null);
  assert.equal(r.welt.wege.paket.kiste, zweite.id);
  assert.equal(r.welt.wege.paket.insasse, null);
  assert.ok(r.welt.wege.paket.abholungUm > r.welt.zeit);
});
