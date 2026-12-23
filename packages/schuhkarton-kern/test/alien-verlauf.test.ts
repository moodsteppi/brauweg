import assert from 'node:assert/strict';
import test from 'node:test';
import { freierStand } from '../src/alien-hand.js';
import { Runde } from '../src/runde.js';
import { stelleMoebel } from '../src/welt.js';
import { zufallAus } from '../src/zufall.js';
import { nichtsIneinander } from './alien-hilfe.js';
import { sitze } from './hilfe.js';

/** Eine ganze Runde lang drückt das Alien alles, was es hat, und die Menschen laufen und zappeln. */
function spiele(startwert: number, pruefeOrdnung = false): { spur: string; ereignisse: Map<string, number> } {
  const r = new Runde({ startwert, sitze: sitze(3, false) });
  const w = zufallAus(startwert * 31 + 5);
  const spur: string[] = [];
  const ereignisse = new Map<string, number>();
  let seit = 0;
  for (const art of ['decke', 'ball', 'pappfigur'] as const) {
    const m = stelleMoebel(r.welt, art, 0, 0);
    Object.assign(m, freierStand(r.welt, m, { x: 1.8 + w() * 3, z: 2.6 }));
  }
  for (let i = 0; !r.vorbei && i < 9000; i++) {
    const breite = r.welt.zimmer * 6;
    if (i % 12 === 0) for (const s of [1, 2, 3]) r.handeln(s, { art: 'laufen', x: w() * 2 - 1, z: w() * 2 - 1 });
    if (i % 5 === 0) for (const s of [1, 2, 3]) r.handeln(s, { art: 'zappeln' });
    if (i % 60 === 0) {
      const f = r.sichtFuer(0).menschen[0];
      const x = f && w() < 0.6 ? f.x : w() * breite, z = f ? f.z : w() * 5;
      r.handeln(0, { art: 'blick', x, z });
      r.handeln(0, { art: 'hand', x, y: 0.9, z, greift: false });
    }
    if (i % 60 === 30) { const h = r.welt.alien.handZiel; r.handeln(0, { art: 'hand', x: h.x, y: 0.9, z: h.z, greift: true }); }
    if (i % 400 === 25) for (const m of r.welt.moebel) if (r.handeln(0, { art: 'pruefen', moebel: m.id })) break;
    if (i % 500 === 58) r.handeln(0, { art: 'wand', wand: (['vorn', 'links', 'rechts'] as const)[Math.floor(w() * 3)]!, hoch: w() < 0.7 });
    if (i > 4000 && i % 7 === 0) r.handeln(0, { art: 'kippen', richtung: w() < 0.5 ? 1 : -1 });
    r.schritt();
    for (const e of r.sichtFuer(1, seit).ereignisse) ereignisse.set(e.art, (ereignisse.get(e.art) ?? 0) + 1);
    seit = r.letztesEreignis;
    if (pruefeOrdnung && !r.welt.alien.kippt && !r.welt.alien.prueft) nichtsIneinander(r, `Startwert ${startwert}, Takt ${i}`);
    if (i % 50 === 0) spur.push(JSON.stringify(r.welt), JSON.stringify(r.sichtFuer(0)), JSON.stringify(r.sichtFuer(2)));
  }
  return { spur: spur.join('\n'), ereignisse };
}

test('Gleicher Startwert, gleicher Verlauf, mit allem, was das Alien kann', () => {
  const a = spiele(5), b = spiele(5);
  assert.equal(a.spur, b.spur);
  for (const art of ['gehoben', 'abgesetzt', 'geprueft', 'kippen']) assert.ok((a.ereignisse.get(art) ?? 0) > 0, `${art} kam vor`);
  assert.equal(a.ereignisse.get('kippen'), 1);
  assert.notEqual(a.spur, spiele(6).spur);
});

test('Eine ganze Runde lang steckt in keinem Takt etwas ineinander', () => {
  for (const s of [1, 2, 3]) spiele(s, true);
});
