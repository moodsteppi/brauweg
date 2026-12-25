/** Fehler von Verbindungen: gedrosselt und ohne Inhalt der Nachricht (src/realtime/fehlerprotokoll.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Fehlerprotokoll } from '../src/realtime/fehlerprotokoll.js';

test('hoechstens fuenf Zeilen je Fenster, der Rest als Zahl im naechsten', () => {
  let jetzt = 0;
  const zeilen: string[] = [];
  const p = new Fehlerprotokoll('Raid', (z) => zeilen.push(z), () => jetzt);
  for (let i = 0; i < 1000; i++) p.melden('Verbindung', new Error('x'));
  assert.equal(zeilen.length, Fehlerprotokoll.MAX);
  jetzt = Fehlerprotokoll.FENSTER_MS;
  p.melden('Verbindung', new Error('x'));
  assert.equal(zeilen[Fehlerprotokoll.MAX], 'Raid: 995 weitere Fehler nicht gezeigt');
  assert.equal(zeilen.length, Fehlerprotokoll.MAX + 2);
});

test('der Meldungstext bleibt draussen, Kennung oder Stelle im Code stehen drin', () => {
  const zeilen: string[] = [];
  const p = new Fehlerprotokoll('Raid', (z) => zeilen.push(z));
  p.melden('Verbindung', Object.assign(new RangeError('geheim'), { code: 'WS_ERR_INVALID_OPCODE' }));
  p.melden('Nachricht', new TypeError('geheim'));
  // Mehrzeiliger Text steht auch im Stapel: Seine Zeilen duerfen nicht als Stelle durchgehen.
  p.melden('Nachricht', new TypeError('erste Zeile\ngeheim'));
  p.melden('Nachricht', 'geheim');
  assert.equal(zeilen[0], 'Raid (Verbindung): WS_ERR_INVALID_OPCODE');
  assert.match(zeilen[1]!, /^Raid \(Nachricht\): TypeError in fehlerprotokoll\.test\.js:\d+$/);
  assert.equal(zeilen[3], 'Raid (Nachricht): unbekannt');
  assert.ok(!zeilen.join('\n').includes('geheim'));
});
