import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Sichtsender, sichtErgaenzen } from '../src/jagd/protokoll.js';
import type { Sicht } from '../src/jagd/typen.js';
import { sitze } from './jagd-hilfe.js';
import { Runde } from '../src/jagd/runde.js';

/** Das Ziel aus dem Regelwerk: höchstens 6 kB je Sekunde und Spieler, ungepackt gerechnet. */
const HOECHSTENS = 6000;
const wieAmGeraet = (s: Sicht): Sicht => JSON.parse(JSON.stringify(s)) as Sicht;

for (const menschen of [1, 2, 3, 4, 5] as const) {
  test(`Eine ganze Runde mit ${menschen} Menschen: Jedes Gerät hat in jedem Takt genau seine Sicht, bei höchstens 6 kB/s`, () => {
    const r = new Runde({ startwert: 40 + menschen, sitze: sitze(menschen).map((s) => ({ ...s, bot: true })) });
    const geraete = r.sitze.map((s) => ({ nr: s.nr, sender: new Sichtsender(), da: null as Sicht | null, gesehen: 0, bytes: 0 }));
    let warWeg = false;
    while (!r.vorbei) {
      r.schritt();
      for (const g of geraete) {
        const sicht = r.sichtFuer(g.nr, g.gesehen), vorher = g.da && JSON.stringify(g.da), alt = g.da;
        g.gesehen = r.letztesEreignis;
        const text = g.sender.nachricht(sicht);
        g.bytes += Buffer.byteLength(text);
        g.da = sichtErgaenzen(g.da, JSON.parse(text));
        assert.deepEqual(g.da, wieAmGeraet(sicht), `Takt ${sicht.takt}, Sitz ${g.nr}`);
        // Das Bild gleitet noch in der alten Sicht: Sie darf sich nicht unter ihm ändern.
        assert.equal(alt && JSON.stringify(alt), vorher);
      }
      warWeg ||= r.welt.alien.pflicht?.stufe === 'weg';
    }
    assert.ok(warWeg, 'Weggehen und Wiederkommen waren dabei');
    for (const g of geraete) {
      const jeSekunde = g.bytes / r.welt.zeit;
      assert.ok(jeSekunde < HOECHSTENS, `Sitz ${g.nr}: ${jeSekunde.toFixed(0)} Byte/s`);
    }
  });
}

test('Ausgelassene Takte und wiederholte Vorfälle kommen richtig an', () => {
  const r = new Runde({ startwert: 9, sitze: sitze(2).map((s) => ({ ...s, bot: true })) });
  const sender = new Sichtsender();
  let da: Sicht | null = null;
  for (let i = 0; i < 400; i++) {
    r.schritt();
    // So lässt der Server bei einer verstopften Leitung Bilder aus.
    if (i % 7 > 2) continue;
    // Immer ab 0: Dieselben Vorfälle stehen in zwei Sichten nacheinander und müssen zweimal ankommen.
    const s = r.sichtFuer(1, 0);
    da = sichtErgaenzen(da, JSON.parse(sender.nachricht(s)));
    assert.deepEqual(da, wieAmGeraet(s));
  }
});

test('Ohne volle Sicht ergibt eine Änderung nichts', () => {
  assert.equal(sichtErgaenzen(null, { voll: false, s: { takt: 3 } }), null);
});
