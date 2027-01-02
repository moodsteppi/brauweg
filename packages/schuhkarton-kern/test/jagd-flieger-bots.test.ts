/** Bots auf dem Weg durch die Luft: Wer sich das vornimmt, kann ihn gehen. Dass es kaum einer tut, misst jagd-ausgleich-simulation.ts. Dazu die Auszeichnung am Ende. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLIEGERWEG } from '../src/jagd/arena.js';
import { neueLauffigur } from '../src/jagd/bewegung.js';
import { luftstick, neueFliegerhand } from '../src/jagd/bots/flieger.js';
import { VORHABEN } from '../src/jagd/bots/werte.js';
import { nimmtDenFlieger, zieheMensch, type MenschWesen } from '../src/jagd/bots/wesen.js';
import { DARUEBER } from '../src/jagd/fliegerlage.js';
import { FLUGZEUGPLATZ, KANONENPLATZ, brettUnter } from '../src/jagd/fliegerplatz.js';
import { ortImPlan, richtungIn } from '../src/jagd/garagenplan.js';
import { neuesZielen, ziele, type Luftvorfall } from '../src/jagd/luftweg.js';
import { Runde } from '../src/jagd/runde.js';
import type { Mensch } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT } from '../src/jagd/werte.js';
import type { Auszeichnung } from '../src/jagd/wertung.js';
import { zufallAus } from '../src/zufall.js';
import { druecke, kaefigAuf, lenke } from './jagd-flieger-hilfe.js';
import { gemeldet, handUeber, IM_KARTON, raeumeAus } from './jagd-hilfe.js';

/** Alle Bots dieser Runde wollen fliegen, auch der ängstlichste. */
function mitFernweh<T>(tu: () => T): T {
  const war = VORHABEN.flieger, w = VORHABEN as { flieger: number };
  w.flieger = 1e9;
  try { return tu(); } finally { w.flieger = war; }
}
/** Ein Bot in der Garage, alle Schlüssel sind da, das Alien schaut weg. */
function inDerGarage(startwert: number): { r: Runde; f: Mensch } {
  const r = new Runde({ startwert, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'B', bot: true }] }), f = r.welt.menschen[0]!;
  while (r.welt.alien.pflicht) r.schritt();
  handUeber(r, { x: 5, z: 5 });
  raeumeAus(r);
  r.welt.schluessel.da = r.welt.schluessel.noetig;
  versetze(f, { x: 44, y: 0, z: 55 });
  return { r, f };
}

test('Kaum einer nimmt sich vor zu fliegen', () => assert.ok(VORHABEN.flieger > 0 && VORHABEN.flieger <= 0.1, `${VORHABEN.flieger}`));

test('Wer sich das vornimmt, ist eher mutig und geschickt; über alle Bots bleibt es beim selben Anteil', () => {
  const zufall = zufallAus(7), n = 60000, wer: MenschWesen[] = [];
  for (let i = 0; i < n; i++) { const w = zieheMensch(zufall); if (nimmtDenFlieger(w, zufall())) wer.push(w); }
  const mittel = (was: 'mut' | 'geschick' | 'neugier'): number => wer.reduce((s, w) => s + w[was], 0) / wer.length;
  assert.ok(Math.abs(wer.length / n - VORHABEN.flieger) < 0.004, `${wer.length / n}`);
  assert.ok(mittel('mut') > 0.35 && mittel('geschick') > 0.35 && Math.abs(mittel('neugier')) < 0.1, `${mittel('mut')} ${mittel('geschick')} ${mittel('neugier')}`);
  const feige: MenschWesen = { geschick: 1, mut: -1, neugier: 1, teamgeist: 0 };
  assert.equal(nimmtDenFlieger(feige, 0), false);
});

test('Wer es sich vornimmt, geht den ganzen Weg: Käfig auf, Haken in den Ring, am Seil hinauf und durch das Loch davon', () => mitFernweh(() => {
  const weit = { seil: 0, flug: 0, frei: 0 }, n = 5;
  for (let startwert = 1; startwert <= n; startwert++) {
    const { r, f } = inDerGarage(startwert);
    for (let i = 0; i < 20 * 150 && f.ort !== 'frei'; i++) {
      if (r.welt.flieger.seil !== null) r.welt.flieger.loch ??= r.welt.zeit;
      r.welt.pannen = [];
      r.schritt();
    }
    if (r.welt.flieger.seil !== null) weit.seil++;
    if (gemeldet(r, 'abflug').length) weit.flug++;
    if (gemeldet(r, 'entkommen').some((e) => e.tor === DARUEBER)) weit.frei++;
  }
  assert.ok(weit.seil === n && weit.flug >= n - 1 && weit.frei >= 1, JSON.stringify(weit));
}));

test('An der Hakenkanone schießt er öfter daneben, trifft aber immer in absehbarer Zeit', () => {
  let schuesse = 0;
  const n = 300, zufall = zufallAus(11), f = neueLauffigur(KANONENPLATZ);
  for (let keim = 1; keim <= n; keim++) {
    const z = neuesZielen(keim), hand = neueFliegerhand(), vorfaelle: Luftvorfall[] = [];
    for (let da = false; !da;) {
      const s = luftstick(f, z, hand, { trifft: [1, 1], schief: VORHABEN.fliegerSchief }, zufall);
      da = ziele(z, s, s.zieht === true, false, DT, vorfaelle) !== null;
      assert.ok(z.seit < 20, `Keim ${keim}: nach ${z.seit} s hat er noch immer nicht getroffen`);
    }
    schuesse += vorfaelle.length;
  }
  assert.ok(schuesse / n > 1.1 && schuesse / n < 2.5, `${schuesse / n} Schüsse`);
});

test('Ohne Loch wartet er oben nicht ewig, und niemand bleibt auf einem der Bretter sitzen', () => mitFernweh(() => {
  const { r, f } = inDerGarage(3);
  let oben = 0, laengste = 0, steht = 0, still = 0, war = { x: f.x, z: f.z };
  for (let i = 0; i < 20 * 200 && f.ort !== 'frei'; i++) {
    r.welt.pannen = [];
    r.schritt();
    oben = f.amBoden && brettUnter(f) !== null ? oben + 1 : 0;
    laengste = Math.max(laengste, oben / 20);
    if (oben === 0 || Math.hypot(f.x - war.x, f.z - war.z) > 0.3) { steht = 0; war = { x: f.x, z: f.z }; } else still = Math.max(still, ++steht / 20);
  }
  assert.ok(laengste > 25 && laengste < 40, `${laengste} s am Stück: Er wartet, aber er fliegt, bevor das Brett kippt`);
  assert.ok(still < 4, `${still} s steht er still`);
  assert.deepEqual([gemeldet(r, 'abflug').length, gemeldet(r, 'kippt').length], [1, 0]);
}));

test('Vor dem verstopften Loch bleibt niemand hängen: Unten schießt er den Kaugummi mit der Hakenkanone weg und fliegt; wer schon oben steht, gleitet hinunter und kommt anders hinaus', () => mitFernweh(() => {
  for (const wann of ['vorher', 'oben'] as const) {
    let frei = 0, auf = 0;
    const n = 4;
    for (let startwert = 1; startwert <= n; startwert++) {
      const { r, f } = inDerGarage(startwert), stand = r.welt.flieger;
      let verstopft = false;
      for (let i = 0; i < 20 * 150 && f.ort !== 'frei'; i++) {
        if (stand.seil !== null) stand.loch ??= r.welt.zeit;
        if (!verstopft && stand.seil !== null && (wann === 'vorher' || (f.amBoden && brettUnter(f) !== null))) { stand.gummi = r.welt.zeit; verstopft = true; }
        r.welt.pannen = [];
        r.schritt();
      }
      assert.ok(verstopft);
      if (stand.gummi === null) auf++;
      if (f.ort === 'frei') frei++;
    }
    assert.ok(wann === 'vorher' ? auf >= n - 1 && frei >= 1 : frei >= n - 1, `${wann}: ${auf} von ${n} machen es wieder auf, ${frei} kommen hinaus`);
  }
}));

test('Wer so entkommt, ist am Ende Flugkapitän, mit den Sekunden in der Luft; wer nur kreist, nicht', () => {
  for (const loch of [true, false]) {
    const { r, f } = kaefigAuf();
    r.welt.flieger.seil = r.welt.zeit;
    if (loch) r.welt.flieger.loch = r.welt.zeit;
    const neben = richtungIn({ x: -0.6, z: -1.2 });
    versetze(f, { x: FLUGZEUGPLATZ.x + neben.x, y: FLUGZEUGPLATZ.y, z: FLUGZEUGPLATZ.z + neben.z });
    assert.equal(druecke(r, f), true);
    // Eine einfache Bahn: hinüber, etwas nach links, hindurch und geradeaus über die Einfahrt, im Plan der Garage gerechnet.
    for (let i = 0; i < 400 && f.luftweg; i++) {
      const hier = ortImPlan(f), hin = richtungIn({ x: (hier.x < 55 ? 57 : 110) - hier.x, z: 51.2 - hier.z }), soll = Math.atan2(hin.x, hin.z), weg = Math.atan2(Math.sin(soll - f.winkel), Math.cos(soll - f.winkel));
      lenke(r, f, { x: loch ? Math.max(-1, Math.min(1, -weg * 2.4)) : 1, z: 0 });
      r.schritt();
    }
    assert.equal(f.ort === 'frei', loch, `ort ${f.ort}`);
    const [zweiter] = r.welt.menschen.slice(1);
    versetze(zweiter!, IM_KARTON);
    r.welt.ergebnis = { sieger: 'alien', grund: 'zeitUm' };
    r.schritt();
    const alle = (r.sichtFuer(0).zusatz.wertung?.auszeichnungen ?? []) as unknown as Auszeichnung[], a = alle.find((e) => e.art === 'flugkapitaen');
    assert.equal(a?.sitz, loch ? f.sitz : undefined);
    if (loch) assert.ok(a!.wert > 3 && a!.wert < 20, `${a!.wert} s`);
  }
  assert.equal(FLIEGERWEG.hinaus, true);
});
