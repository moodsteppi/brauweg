import assert from 'node:assert/strict';
import test from 'node:test';
import { stecktFest } from '../src/alien-hand.js';
import { LAENGSTE_RUNDE, uebergangRest } from '../src/phasen.js';
import type { Runde } from '../src/runde.js';
import { aufDenTisch } from '../src/welt.js';
import { TAKT, UEBERGANG, ZEITEN, ZIMMER_AM_TAG } from '../src/werte.js';
import { ALIEN_SITZ, sek, springe } from './ablauf-hilfe.js';
import { runde, takte } from './hilfe.js';

const uebergang = (r: Runde, sitz = 1): unknown => r.sichtFuer(sitz).teile.phasen?.uebergang;
/** Einen Takt vor dem letzten Gong. */
function kurzVorSchluss(): Runde {
  const r = runde(3);
  springe(r, 'tag', 4);
  takte(r, sek(ZEITEN.tag) - 1);
  assert.equal(r.welt.uhr.phase, 'tag');
  return r;
}

test('Zeiten und Zimmer wie im Konzept', () => {
  assert.deepEqual(ZEITEN, { tag: 75, nacht: 40, tischflucht: 60, tage: 4 });
  assert.deepEqual(ZIMMER_AM_TAG, { 1: 1, 2: 2, 3: 3, 4: 3 });
});

test('Auch die längste Runde bleibt unter zehn Minuten, gerechnet und gespielt', () => {
  assert.ok(LAENGSTE_RUNDE <= 600, `${LAENGSTE_RUNDE} s`);
  const r = runde(3);
  let n = 0;
  while (!r.vorbei && n < 700 * TAKT) {
    r.schritt();
    n++;
    const [a, b] = r.welt.menschen;
    // Alles ausreizen: Eine klettert über den letzten Gong hinaus, eine bleibt bis zuletzt auf dem Tisch.
    if (r.welt.uhr.tag === 4) a!.zustand = 'klettert';
    if (r.welt.uhr.tag === 4 && r.welt.uhr.seit > ZEITEN.tag + UEBERGANG.nachlauf - 0.2 && b!.ort === 'haus') aufDenTisch(r.welt, b!);
  }
  assert.equal(r.vorbei, true);
  assert.ok(n / TAKT <= 600, `${n / TAKT} s`);
  assert.ok(Math.abs(n / TAKT - LAENGSTE_RUNDE) < 0.5, `${n / TAKT} s gespielt, ${LAENGSTE_RUNDE} s gerechnet`);
});

test('Der Übergang zählt in der Phase herunter und verlängert sie nicht', () => {
  const r = runde();
  takte(r, 1);
  assert.equal(uebergang(r), 0, 'der erste Morgen beginnt sofort');
  takte(r, sek(ZEITEN.tag));
  assert.equal(r.welt.uhr.phase, 'nacht');
  assert.equal(uebergang(r), UEBERGANG.dauer);
  assert.equal(uebergang(r, ALIEN_SITZ), UEBERGANG.dauer, 'auch das Alien sieht die Blende');
  takte(r, sek(UEBERGANG.dauer));
  assert.equal(uebergang(r), 0);
  takte(r, sek(ZEITEN.nacht - UEBERGANG.dauer) - 1);
  assert.equal(r.welt.uhr.phase, 'nacht');
  takte(r, 1);
  assert.equal(r.welt.uhr.phase, 'tag');
  assert.ok(uebergangRest(r.welt) > 0);
});

test('Zwischen Tag und Nacht verliert niemand etwas', () => {
  const r = runde();
  springe(r, 'nacht', 1);
  const [a, b] = r.welt.menschen;
  r.welt.herzen = 3;
  a!.material.push('seil');
  a!.kraftBis = r.welt.zeit + 100;
  aufDenTisch(r.welt, b!);
  r.welt.wege.tunnel.push({ id: 0, x: 1, z: 1, gegraben: 12, fertig: false, verdecktVon: null, entdeckt: false, zu: false });
  const kraftBis = a!.kraftBis, moebel = r.welt.moebel.length;
  takte(r, sek(ZEITEN.nacht) + 2);
  assert.equal(r.welt.uhr.phase, 'tag');
  assert.deepEqual([r.welt.herzen, a!.material, a!.kraftBis, b!.ort, r.welt.wege.tunnel[0]!.gegraben, r.welt.moebel.length], [3, ['seil'], kraftBis, 'tisch', 12, moebel]);
});

test('Öffnet sich ein Zimmer, klemmt die neue Zwischenwand niemanden ein, auch nicht neben dem Schrank', () => {
  const r = runde(3);
  springe(r, 'nacht', 1);
  // Zwischen Schrank und Kartonrand ist gerade Platz für eine Figur, neben der dickeren Wand nicht mehr.
  const f = Object.assign(r.welt.menschen[0]!, { x: 5.75, z: 0.25 });
  assert.equal(stecktFest(r.welt, f), false);
  while (r.welt.uhr.phase === 'nacht') r.schritt();
  assert.equal(r.welt.zimmer, 2);
  assert.equal(stecktFest(r.welt, f), false);
  assert.ok(Math.hypot(f.x - 5.75, f.z - 0.25) < 1.5, 'sie steht gleich daneben');
});

test('Letzter Gong: Wer schon klettert, darf zu Ende klettern', () => {
  const r = kurzVorSchluss();
  const f = r.welt.menschen[0]!;
  f.zustand = 'klettert';
  takte(r, sek(1));
  assert.equal(r.welt.uhr.phase, 'tag', 'Aufschub');
  assert.equal(r.sichtFuer(1).uhr.rest, 0, 'die Uhr steht trotzdem auf null');
  aufDenTisch(r.welt, f);
  takte(r, 1);
  assert.equal(r.welt.uhr.phase, 'tischflucht');
});

test('Letzter Gong: Auch eine laufende Prüfung zählt noch, aber der Aufschub ist begrenzt', () => {
  const geprueft = kurzVorSchluss();
  geprueft.welt.alien.prueft = { moebel: geprueft.welt.moebel[0]!.id, seit: geprueft.welt.zeit };
  takte(geprueft, 10);
  assert.equal(geprueft.vorbei, false);
  geprueft.welt.alien.prueft = null;
  takte(geprueft, 1);
  assert.equal(geprueft.vorbei, true);

  const haengt = kurzVorSchluss();
  takte(haengt, 1);
  assert.equal(haengt.vorbei, true, 'ohne Handlung kein Aufschub');
  const klebt = kurzVorSchluss();
  klebt.welt.menschen[0]!.zustand = 'klettert';
  takte(klebt, sek(UEBERGANG.nachlauf));
  assert.equal(klebt.vorbei, false);
  takte(klebt, 1);
  assert.equal(klebt.vorbei, true, 'nach dem Aufschub ist Schluss, auch wenn jemand hängen bleibt');
});
