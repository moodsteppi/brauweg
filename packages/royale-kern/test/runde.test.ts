// Eine ganze Runde nur mit Bots auf der echten Göttingen-Karte: Abflug, Landung, Beute, Kampf, Zone — und am Ende genau ein Sieger.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { weltAus } from '@brauweg/raid-kern/weltLaden';
import { Wegenetz, type Strasse } from '@brauweg/raid-kern/wegnetz';
import { SPIELGEBIET, type Gelaende } from '@brauweg/raid-kern/welt';
import { TAKT } from '@brauweg/raid-kern/protokoll';
import type { Stufe } from '@brauweg/raid-kern/stufen';
import { BrRaum } from '../src/raum.js';
import { STUFEN } from '../src/regeln.js';
import { zoneBei } from '../src/ablauf.js';

const ORDNER = fileURLToPath(new URL('../../../client/public/raid/welt/', import.meta.url));

function weltLaden() {
  let grk = readFileSync(ORDNER + 'grundrisse.grk');
  if (grk[0] === 0x1f && grk[1] === 0x8b) grk = gunzipSync(grk);
  const json = <T>(p: string) => JSON.parse(readFileSync(ORDNER + p, 'utf8')) as T;
  const strassen = json<Strasse[]>('strassen.json');
  const w = weltAus(grk.buffer.slice(grk.byteOffset, grk.byteOffset + grk.byteLength) as ArrayBuffer, json<Gelaende>('gelaende.json'), existsSync(ORDNER + 'stufen.json') ? json<Stufe[]>('stufen.json') : [], strassen);
  return { ...w, wege: new Wegenetz(strassen, SPIELGEBIET), eimer: json<[number, number, number][]>('muelleimer.json') };
}

test('Zone schrumpft in Stufen bis auf null', () => {
  const info = { kreise: [{ x: 0, y: 0, r: 330 }, ...STUFEN.map((s) => ({ x: 0, y: 0, r: s.r }))], flug: { ax: 0, ay: 0, bx: 1, by: 1, z: 0, tempo: 1, dauer: 1 } };
  assert.equal(zoneBei(info, 0).r, 330);
  assert.equal(zoneBei(info, 0).schrumpft, false);
  assert.ok(zoneBei(info, STUFEN[0].warten + 1).schrumpft);
  assert.equal(zoneBei(info, 10_000).r, 0);
});

test('zehn Bots spielen eine Runde bis zum Sieger', { timeout: 300_000 }, () => {
  const w = weltLaden();
  const raum = new BrRaum(w.welt, w.hoehe, w.wege, w.haeuser, w.eimer, 4711);
  raum.auffuellen();
  assert.equal(raum.teilnehmer.size, 10);
  const kisten = [...raum.dinge.values()].filter((d) => d.art === 'kiste').length;
  let tote = 0, zonenTote = 0, eimer = 0, gelandet = -1;
  const ende = 900 * TAKT;
  for (let n = 0; n < ende && !raum.ende; n++) {
    raum.schritt();
    for (const e of raum.ereignisse) {
      if (e[0] === 'tot') { tote++; if (e[2] === -1) zonenTote++; }
      if (e[0] === 'eimer') eimer++;
    }
    if (gelandet < 0 && [...raum.teilnehmer.values()].every((t) => !t.imFlug && !t.k.luft)) gelandet = raum.zeit;
  }
  const waffen = [...raum.teilnehmer.values()].map((t) => t.erledigt);
  console.log(`Kisten ${kisten}, gelandet nach ${gelandet.toFixed(0)} s, Ende nach ${raum.zeit.toFixed(0)} s, ${tote} ausgeschieden (${zonenTote} durch die Zone), ${eimer} Mülleimer, Erledigte je Bot ${waffen.join(',')}`);
  assert.ok(raum.ende, 'Runde endet');
  assert.equal(raum.ende!.filter(([, p]) => p === 1).length, 1, 'genau ein Sieger');
  assert.ok(gelandet > 0 && gelandet < 90, 'alle landen in den ersten 90 s');
  assert.ok(tote - zonenTote >= 2, 'Bots kämpfen gegeneinander');
});
