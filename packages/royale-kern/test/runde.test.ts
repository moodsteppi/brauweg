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

test('ein Mensch springt ab, hebt eine Pistole auf und trifft einen Bot', () => {
  const w = weltLaden();
  const raum = new BrRaum(w.welt, w.hoehe, w.wege, w.haeuser, w.eimer, 99);
  const ich = raum.beitreten('Tom', 'kuh')!;
  raum.auffuellen();
  let seq = 0;
  const ein = (e: Partial<Parameters<BrRaum['eingabe']>[1][number]> = {}) =>
    raum.eingabe(ich.id, [{ seq: ++seq, vor: 0, seit: 0, rennen: false, springen: false, blick: 0, ...e }]);
  // ein einzelner Takt mit „springen“ genügt für den Absprung
  for (let n = 0; n < 3 * TAKT; n++) { ein(); raum.schritt(); }
  ein({ springen: true }); raum.schritt();
  assert.equal(ich.imFlug, false, 'abgesprungen');
  for (let n = 0; n < 60 * TAKT && ich.k.luft; n++) { ein(); raum.schritt(); }
  assert.equal(ich.k.luft, 0, 'gelandet');
  // neben die nächste Pistole stellen und aufheben
  const pistole = [...raum.dinge.values()].filter((d) => d.art === 'pistole').sort((a, b) => Math.hypot(a.x - ich.k.x, a.y - ich.k.y) - Math.hypot(b.x - ich.k.x, b.y - ich.k.y))[0];
  Object.assign(ich.k, { x: pistole.x + 0.4, y: pistole.y, z: pistole.z, vx: 0, vy: 0, vz: 0 });
  ein({ nutzen: true }); raum.schritt(); ein(); raum.schritt();
  assert.equal(ich.inv.waffen[0], 'pistole');
  // einen Bot sechs Meter entfernt in einer Richtung ohne Wand festhalten und auf ihn schießen (Blick 0 = Norden)
  const bot = [...raum.teilnehmer.values()].find((t) => t.bot && !t.imFlug && t.platz === 0)!;
  let blick = 0;
  for (let k = 0; k < 32; k++) { const b = (k / 32) * Math.PI * 2; if (w.welt.strahl(ich.k.x, ich.k.y, ich.k.x + Math.sin(b) * 8, ich.k.y + Math.cos(b) * 8, ich.k.z + 1.3, -1) >= 1) { blick = b; break; } }
  for (let n = 0; n < 2 * TAKT; n++) {
    Object.assign(bot.k, { x: ich.k.x + Math.sin(blick) * 6, y: ich.k.y + Math.cos(blick) * 6, z: ich.k.z, vx: 0, vy: 0, vz: 0, luft: 0, amBoden: true });
    ein({ schuss: n % 8 === 0, zielen: true, blick }); raum.schritt();
  }
  assert.ok(bot.leben < 100, `Bot getroffen (Leben ${bot.leben})`);
});
