'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const r = require('../src/regeln.cjs');

test('Ziel: Produktion als Vorgabe, staging und eigener Server auf Wunsch', () => {
  assert.equal(r.zielAdresse([]), r.PRODUKTION);
  assert.equal(r.zielAdresse(['electron', '.', '--staging']), r.STAGING);
  assert.equal(r.zielAdresse(['--ziel=http://localhost:5173/irgendwas']), 'http://localhost:5173');
  // Unlesbares oder Fremdes fällt auf die Produktion zurück, nie auf ein leeres Fenster.
  assert.equal(r.zielAdresse(['--ziel=kaputt']), r.PRODUKTION);
  assert.equal(r.zielAdresse(['--ziel=file:///c:/x.html']), r.PRODUKTION);
  // Die Staging-Fassung lädt ohne Parameter staging; --ziel gilt weiter.
  assert.equal(r.zielAdresse([], 'staging'), r.STAGING);
  assert.equal(r.zielAdresse(['--ziel=kaputt'], 'staging'), r.STAGING);
  assert.equal(r.zielAdresse(['--ziel=http://localhost:5173'], 'staging'), 'http://localhost:5173');
});

test('Nur die eigene Herkunft bleibt in der Hülle', () => {
  const ziel = r.PRODUKTION;
  assert.equal(r.bleibtInHuelle('https://www.brauweg-spielen.de/beitritt/ABC', ziel), true);
  assert.equal(r.bleibtInHuelle('https://brauweg-spielen.de/', ziel), false);
  assert.equal(r.bleibtInHuelle('https://accounts.google.com/o/oauth2', ziel), false);
  assert.equal(r.bleibtInHuelle('https://www.brauweg-spielen.de.boese.de/', ziel), false);
  assert.equal(r.bleibtInHuelle('kein link', ziel), false);
});

test('Nach draußen nur Web und Mail, keine Dateien oder Programme', () => {
  assert.equal(r.darfNachDraussen('https://discord.gg/x'), true);
  assert.equal(r.darfNachDraussen('mailto:hallo@example.org'), true);
  assert.equal(r.darfNachDraussen('file:///C:/Windows/system32/calc.exe'), false);
  assert.equal(r.darfNachDraussen('ms-settings:privacy'), false);
  assert.equal(r.darfNachDraussen('javascript:alert(1)'), false);
});

test('Vollbild mit F11 und Alt+Enter, nicht mit Enter allein', () => {
  assert.equal(r.istVollbildTaste({ type: 'keyDown', key: 'F11' }), true);
  assert.equal(r.istVollbildTaste({ type: 'keyDown', key: 'Enter', alt: true }), true);
  assert.equal(r.istVollbildTaste({ type: 'keyDown', key: 'Enter', alt: false }), false);
  assert.equal(r.istVollbildTaste({ type: 'keyUp', key: 'F11' }), false);
  assert.equal(r.istVollbildTaste({ type: 'keyDown', key: 'Enter', alt: true, control: true }), false);
});

test('Links von außen öffnen nur bekannte Pfade', () => {
  assert.equal(r.pfadAusLink('broweggames://beitritt/ABC123'), '/beitritt/ABC123');
  assert.equal(r.pfadAusLink('broweggames://beitritt/ABC123/'), '/beitritt/ABC123');
  assert.equal(r.pfadAusLink('broweggames://broremote'), '/broremote');
  assert.equal(r.pfadAusLink('broweggames://pc-anmeldung?id=xyz'), '/pc-anmeldung?id=xyz');
  assert.equal(r.pfadAusLink('broweggames://api/auth/logout'), null);
  // Jede Fassung nimmt nur ihr eigenes Schema an.
  assert.equal(r.pfadAusLink('broweggames-staging://broremote'), null);
  assert.equal(r.pfadAusLink('broweggames-staging://broremote', 'broweggames-staging'), '/broremote');
  assert.equal(r.pfadAusLink('broweggames://broremote', 'broweggames-staging'), null);
  assert.equal(r.pfadAusLink('broweggames://beitritt/../../api'), null);
  assert.equal(r.pfadAusLink('https://www.brauweg-spielen.de/beitritt/ABC'), null);
  assert.equal(r.pfadAusLink(undefined), null);
});

test('Fenster: gemerkte Größe nur, wenn sie noch auf einen Bildschirm passt', () => {
  const flaechen = [{ x: 0, y: 0, width: 1920, height: 1040 }];
  assert.deepEqual(r.fensterRahmen(null, flaechen), { width: 1600, height: 900 });
  assert.deepEqual(r.fensterRahmen({ x: 100, y: 50, width: 1400, height: 800 }, flaechen),
    { x: 100, y: 50, width: 1400, height: 800, maximiert: false });
  // Zweiter Monitor abgesteckt: Das Fenster stünde im Nichts.
  assert.deepEqual(r.fensterRahmen({ x: 2500, y: 50, width: 1400, height: 800 }, flaechen), { width: 1600, height: 900 });
  // Nie kleiner als 1280 × 720.
  assert.equal(r.fensterRahmen({ x: 0, y: 0, width: 600, height: 400 }, flaechen).width, 1280);
  assert.deepEqual(r.fensterRahmen({ x: 'a' }, flaechen), { width: 1600, height: 900 });
});

test('Kanal: nur ein ausdrückliches staging ist staging', () => {
  assert.equal(r.kanal({ brauwegKanal: 'staging' }), 'staging');
  assert.equal(r.kanal({}), 'produktion');
  assert.equal(r.kanal({ brauwegKanal: 'irgendwas' }), 'produktion');
  assert.equal(r.kanal(null), 'produktion');
  assert.notEqual(r.KANAELE.staging.schema, r.KANAELE.produktion.schema);
  assert.notEqual(r.KANAELE.staging.appId, r.KANAELE.produktion.appId);
});
