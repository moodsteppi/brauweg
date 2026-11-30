/**
 * Der Dezember-Kalender (`UMFANG_KALENDER`, src/kalender.ts): jeden Tag ein
 * Spiel mehr in der App.
 *
 * Geprueft werden das Lesen der Variable (Reihenfolge = Tag, `5:spiel`
 * setzt einen Tag), die Oeffnung um Mitternacht Berliner Zeit, die Wirkung
 * auf die Freigabe — nur in der App, ueber `UMFANG` und „Bald" hinweg — und
 * die Route, die spaetere Tuerchen nicht verraten darf.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { APP_ORIGIN, buildApp } from '../src/http/app.js';
import { freigabeAuf, spieleFuer } from '../src/games/registry.js';
import { PartyRuntime } from '../src/runtime/party.js';
import {
  berlinerDatum,
  kalenderAusUmgebung,
  kalenderSicht,
  kalenderTag,
  tuerZustand,
  type Kalender,
} from '../src/kalender.js';
import { ALLES, umfangAusUmgebung, type Umfang } from '../src/umfang.js';
import { createTestContext } from './helpers.js';

const LISTE = 'golf,cambio,mememory';

function kalenderAm(roh: string, heute: string): Kalender {
  const { kalender } = kalenderAusUmgebung(roh, heute);
  assert.ok(kalender);
  return kalender;
}

test('Kalender: ohne Variable kein Kalender, Reihenfolge ist der Tag, 5:spiel setzt ihn', () => {
  assert.equal(kalenderAusUmgebung(undefined).kalender, undefined);
  assert.equal(kalenderAusUmgebung('  ').kalender, undefined);

  const { kalender, fehler } = kalenderAusUmgebung('golf, Cambio ,5:mememory,wizard');
  assert.deepEqual(fehler, []);
  assert.deepEqual(kalender?.tueren, [
    { tag: 1, spiel: 'golf' },
    { tag: 2, spiel: 'cambio' },
    { tag: 5, spiel: 'mememory' },
    { tag: 6, spiel: 'wizard' },
  ]);
});

test('Kalender: doppelte Tage und Spiele und Tage ausserhalb des Dezembers fallen heraus', () => {
  const { kalender, fehler } = kalenderAusUmgebung('golf,1:cambio,golf,32:wizard,mememory');
  assert.deepEqual(kalender?.tueren, [{ tag: 1, spiel: 'golf' }]);
  // Tag 1 doppelt, golf doppelt, Tag 32 — und `mememory` zaehlt danach als Tag 33.
  assert.equal(fehler.length, 4);
});

test('Kalender: Tag 0 vor dem Dezember, danach alles offen — auch im Januar', () => {
  assert.equal(kalenderTag({ jahr: 2026, monat: 11, tag: 30 }), 0);
  assert.equal(kalenderTag({ jahr: 2026, monat: 12, tag: 1 }), 1);
  assert.equal(kalenderTag({ jahr: 2026, monat: 12, tag: 24 }), 24);
  assert.equal(kalenderTag({ jahr: 2027, monat: 1, tag: 9 }), 32);
  assert.equal(kalenderTag({ jahr: 2027, monat: 11, tag: 1 }), 32);
});

test('Kalender: das Tuerchen oeffnet um Mitternacht in Berlin, nicht in UTC', () => {
  // 30.11. 23:30 UTC ist in Berlin schon der 1.12., 0:30 Uhr.
  assert.deepEqual(berlinerDatum(new Date('2026-11-30T23:30:00Z')), { jahr: 2026, monat: 12, tag: 1 });
  const { kalender } = kalenderAusUmgebung(LISTE, undefined, () => new Date('2026-11-30T22:59:00Z'));
  assert.equal(tuerZustand(kalender, 'golf'), 'zu');
  const { kalender: spaeter } = kalenderAusUmgebung(LISTE, undefined, () => new Date('2026-11-30T23:00:00Z'));
  assert.equal(tuerZustand(spaeter, 'golf'), 'offen');
  assert.equal(tuerZustand(spaeter, 'cambio'), 'zu');
  assert.equal(tuerZustand(spaeter, 'doppelkopf'), null);
});

test('Kalender: in der App schaltet das Tuerchen frei — ueber UMFANG und „Bald" hinweg', () => {
  const kalender = kalenderAm(LISTE, '2026-12-02');
  const mitListe: Umfang = { ...umfangAusUmgebung('doppelkopf,skat', ['doppelkopf', 'skat', 'golf']).umfang, kalender };

  // Offen: Golf (Tag 1) und Cambio (Tag 2) — in der App sonst „Bald", hier spielbar,
  // obwohl die UMFANG-Zeile sie nicht nennt.
  assert.equal(freigabeAuf('golf', 'app', mitListe), 'spielbar');
  assert.equal(freigabeAuf('cambio', 'android', mitListe), 'spielbar');
  // Zu: Mememory (Tag 3) bleibt, wie UMFANG es sagt — hier nicht genannt, also aus.
  assert.equal(freigabeAuf('mememory', 'app', mitListe), 'aus');
  // Ohne Tuerchen entscheidet weiter der Umfang.
  assert.equal(freigabeAuf('doppelkopf', 'app', mitListe), 'spielbar');
  assert.equal(freigabeAuf('wizard', 'app', mitListe), 'aus');

  // Die Webseite merkt nichts: dort gilt der Umfang wie vorher.
  assert.equal(freigabeAuf('golf', 'web', mitListe), 'aus');
  const ohneListe: Umfang = { ...ALLES, kalender };
  assert.equal(freigabeAuf('mememory', 'web', ohneListe), 'spielbar');
  // Ein geschlossenes Tuerchen nimmt nichts weg: Mememory bleibt in der App „Bald".
  assert.equal(freigabeAuf('mememory', 'app', ohneListe), 'bald');

  const app = spieleFuer('app', ohneListe);
  assert.equal(app.find((s) => s.meta.id === 'golf')?.availability, 'playable');
  assert.equal(app.find((s) => s.meta.id === 'mememory')?.availability, 'preview');
});

test('Kalender: Tuerchen 1 Doppelkopf versteckt Doppelkopf vorher nicht (Tom, 30.11.2026)', () => {
  const kalender = kalenderAm('doppelkopf,browort,skat,brochess,kartenmanufaktur', '2026-11-30');
  const umfang: Umfang = { ...ALLES, kalender };
  assert.equal(freigabeAuf('doppelkopf', 'app', umfang), 'spielbar');
  assert.equal(freigabeAuf('skat', 'app', umfang), 'spielbar');
});

test('Kalender: ein offenes Tuerchen hebt kein „aus" und kein nurIos auf', () => {
  const kalender = kalenderAm('werwolf,wuerfelglanz', '2026-12-24');
  const umfang: Umfang = { ...ALLES, kalender };
  assert.equal(freigabeAuf('werwolf', 'app', umfang), 'aus');
  assert.equal(freigabeAuf('wuerfelglanz', 'android', umfang), 'aus');
  assert.equal(freigabeAuf('wuerfelglanz', 'app', umfang), 'spielbar');
});

test('Kalender: die Sicht verraet nur offene Tuerchen und das naechste', () => {
  const kalender = kalenderAm('golf,cambio,mememory,5:kommtnoch,6:wizard', '2026-12-02');
  const bekannt = (spiel: string) => spiel !== 'kommtnoch';
  assert.deepEqual(kalenderSicht(kalender, false, bekannt), { aktiv: false, tag: 0, jahr: 0, tueren: [] });
  const sicht = kalenderSicht(kalender, true, bekannt);
  assert.equal(sicht.aktiv, true);
  assert.equal(sicht.tag, 2);
  assert.deepEqual(sicht.tueren, [
    { tag: 1, zustand: 'offen', spiel: 'golf' },
    { tag: 2, zustand: 'heute', spiel: 'cambio' },
    { tag: 3, zustand: 'morgen', spiel: 'mememory' },
    { tag: 5, zustand: 'zu' },
    { tag: 6, zustand: 'zu' },
  ]);
  // Ein Spiel, das es auf dem Server noch nicht gibt, bleibt auch offen geheim.
  const spaeter = kalenderSicht(kalenderAm('golf,cambio,mememory,5:kommtnoch,6:wizard', '2026-12-05'), true, bekannt);
  assert.deepEqual(spaeter.tueren[3], { tag: 5, zustand: 'heute' });
});

test('Kalender: /api/kalender ist fuer die App aktiv, fuer die Webseite nicht', async () => {
  const ctx = await createTestContext();
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const kalender = kalenderAm(LISTE, '2026-12-01');
  const app = await buildApp({
    db: ctx.db, runtime, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30,
    umfang: { ...ALLES, kalender },
  });
  try {
    const web = await app.inject({ method: 'GET', url: '/api/kalender' });
    assert.equal(web.statusCode, 200);
    assert.equal(web.json().aktiv, false);
    const ausApp = await app.inject({ method: 'GET', url: '/api/kalender', headers: { origin: APP_ORIGIN } });
    assert.equal(ausApp.statusCode, 200);
    const sicht = ausApp.json();
    assert.equal(sicht.aktiv, true);
    assert.deepEqual(sicht.tueren.map((t: { zustand: string }) => t.zustand), ['heute', 'morgen', 'zu']);
    assert.equal(sicht.tueren[2].spiel, undefined);
  } finally {
    await app.close();
    await ctx.close();
  }
});
