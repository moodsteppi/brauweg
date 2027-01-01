/** Fußabdrücke: überall, jeder in der Farbe dessen, der dort lief; satt im Schnee und nach einer Lache. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LACHEN, SCHNEE, aufFleck } from '../src/jagd/arena.js';
import type { Runde } from '../src/jagd/runde.js';
import { spurDauer } from '../src/jagd/spuren.js';
import type { Menschenzahl, Punkt, Spur } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, SPUR, TAKT } from '../src/jagd/werte.js';
import { gemeldet, raeumeAus, runde, rundeMitAlien, takte } from './jagd-hilfe.js';
import { stufe } from './jagd-spiele-hilfe.js';

const [KUECHE] = SCHNEE, [FARBE, , MEHL] = LACHEN;
const da = (r: Runde): Spur[] => r.welt.spuren.filter((s): s is Spur => s !== null);
/** So viele Abdrücke stehen in der Sicht dieses Sitzes. */
const sieht = (r: Runde, sitz: number): number => r.sichtFuer(sitz).spuren.filter((s) => s !== null).length;
const laufe = (r: Runde, x: number, z: number, springen = false, sitz = 1): void => { r.handeln(sitz, { art: 'laufen', x, z, springen }); };
/** Stellt den ersten Menschen hin und lässt ihn so weit geradeaus laufen. Die Dinge sind aus dem Weg. */
function gehe(r: Runde, von: Punkt, richtung: Punkt, meter: number): void {
  const f = r.welt.menschen[0]!, tempo = Math.hypot(richtung.x, richtung.z);
  versetze(f, { x: von.x, y: 0, z: von.z });
  r.schritt();
  laufe(r, richtung.x, richtung.z);
  for (let n = 0; Math.hypot(f.x - von.x, f.z - von.z) < meter - 1e-6; n++) { assert.ok(n < (meter / tempo) * TAKT, 'hängt fest'); r.schritt(); }
  laufe(r, 0, 0);
  r.schritt();
}
function frei(menschen: Menschenzahl = 1): Runde { const r = runde(menschen); raeumeAus(r); return r; }

test('jeder Tritt am Boden bleibt stehen, links und rechts im Wechsel, und trägt, wer es war; im Schnee ist er satt', () => {
  const r = frei();
  // Von rechts herein, links hört der Schnee an der Mauer auf; am Tischbein und am Kühlschrank vorbei.
  const vor = -1.5, z = KUECHE!.z - vor, meter = 2 * KUECHE!.rx + 3, rand = KUECHE!.rx * Math.sqrt(1 - (vor / KUECHE!.rz) ** 2);
  gehe(r, { x: KUECHE!.x + KUECHE!.rx + 4, z }, { x: -1, z: 0 }, meter);
  const spuren = da(r);
  assert.ok(spuren.length >= meter / (SPUR.schritt + 0.25) - 1 && spuren.length <= meter / SPUR.schritt, `${spuren.length} Tritte`);
  spuren.forEach((s, i) => {
    if (Math.abs(Math.abs(s.x - KUECHE!.x) - rand) > 0.3) assert.equal(s.satt, aufFleck(KUECHE!, s.x, z), `bei ${s.x}`);
    assert.equal(s.wer, 0);
    assert.ok(Math.abs(Math.abs(s.z - z) - SPUR.breite) < 0.01 && Math.abs(s.winkel + Math.PI / 2) < 0.01, 'neben der Mitte, in Laufrichtung');
    if (i === 0) return;
    assert.notEqual(s.links, spuren[i - 1]!.links);
    const weit = spuren[i - 1]!.x - s.x;
    assert.ok(weit >= SPUR.schritt - 0.02 && weit < SPUR.schritt + 0.25);
  });
  assert.ok(spuren.some((s) => s.satt) && spuren.some((s) => !s.satt));
  assert.equal(r.welt.menschen[0]!.sohle, 0, 'Schnee klebt nicht.');
});

test('auf jedem Boden, und zu dritt hat jeder seine eigenen', () => {
  const r = frei(3);
  // Wohnzimmer, Schlafzimmer, Flur
  const orte = [{ x: 24, z: 38.5 }, { x: 24, z: 8 }, { x: 45.5, z: 8 }];
  r.welt.menschen.forEach((f, i) => versetze(f, { ...orte[i]!, y: 0 }));
  r.schritt();
  for (const sitz of [1, 2, 3]) laufe(r, 1, 0, false, sitz);
  takte(r, 14);
  for (const [wer, o] of orte.entries()) {
    const seine = da(r).filter((s) => s.wer === wer);
    assert.ok(seine.length >= 2 && seine.every((s) => !s.satt && Math.hypot(s.x - o.x, s.z - o.z) < 6), `Mensch ${wer}: ${seine.length}`);
  }
});

test('auch wer schleicht, hinterlässt Spuren; wer steht, springt oder oben läuft, nicht', () => {
  const r = frei();
  gehe(r, { x: KUECHE!.x - 3, z: KUECHE!.z }, { x: 0.5, z: 0 }, 5);
  assert.ok(da(r).length >= 3);

  const s = frei(), f = s.welt.menschen[0]!;
  versetze(f, { x: KUECHE!.x, y: 0, z: KUECHE!.z });
  takte(s, 40);
  assert.equal(da(s).length, 0);
  // Die Schneekugel steht mitten in ihrem Schnee: Obenauf tritt man in keinen.
  versetze(f, { x: 28.1, y: 1.2, z: 5.0 });
  laufe(s, 1, 0);
  takte(s, 4);
  assert.ok(f.y > 1 && da(s).length === 0);
  // Ein Sprung überbrückt eine Lücke von mehr als einem Schritt.
  versetze(f, { x: KUECHE!.x - 4, y: 0, z: KUECHE!.z });
  s.schritt();
  laufe(s, 1, 0, true);
  takte(s, 9);
  assert.ok(!f.amBoden && da(s).length === 0);
});

test('wer in eine Lache tritt, hinterlässt danach ' + SPUR.tritte + ' satte Tritte, und in der Lache selbst sieht man nichts', () => {
  const r = frei();
  gehe(r, { x: FARBE!.x + FARBE!.rx + 0.5, z: FARBE!.z }, { x: -1, z: 0 }, 2 * FARBE!.rx + 0.5 + SPUR.tritte * SPUR.schritt + 0.4);
  const spuren = da(r), f = r.welt.menschen[0]!;
  assert.ok(spuren.filter((s) => s.satt).length > 0 && spuren.every((s) => s.satt === s.x < FARBE!.x && !aufFleck({ ...FARBE!, rx: FARBE!.rx - 0.05, rz: FARBE!.rz - 0.05 }, s.x, s.z)));
  assert.deepEqual(gemeldet(r, 'bekleckst').map((e) => [e.mensch, e.farbe]), [[0, FARBE!.farbe]], 'gemeldet nur beim ersten Mal');
  // Bis die Sohle sauber ist; danach sind es wieder gewöhnliche.
  gehe(r, { x: 58, z: 19 }, { x: 0, z: -1 }, 9);
  assert.equal(da(r).filter((s) => s.satt).length, SPUR.tritte);
  assert.ok(f.sohle === 0 && da(r).some((s) => !s.satt));
  // In einer anderen Lache beginnt es von vorn.
  gehe(r, { x: MEHL!.x - 0.8, z: MEHL!.z + 0.4 }, { x: 1, z: 0 }, 1);
  assert.equal(f.sohle, SPUR.tritte);
  assert.deepEqual(gemeldet(r, 'bekleckst').map((e) => e.farbe), [FARBE!.farbe, MEHL!.farbe]);
});

test('Spuren verblassen: gewöhnliche nach ' + SPUR.dauer + ' s, satte nach ' + SPUR.satt + ' s', () => {
  assert.deepEqual([spurDauer({ satt: false }), spurDauer({ satt: true })], [SPUR.dauer, SPUR.satt]);
  const r = frei();
  gehe(r, { x: KUECHE!.x + KUECHE!.rx + 3, z: KUECHE!.z - 1.5 }, { x: -1, z: 0 }, 5);
  const alle = da(r).map((s) => ({ ...s })), bis = r.welt.zeit + SPUR.satt + 0.1;
  assert.ok(alle.some((s) => s.satt) && alle.some((s) => !s.satt));
  while (r.welt.zeit < bis) {
    r.schritt();
    assert.deepEqual(da(r), alle.filter((s) => r.welt.zeit - s.um < spurDauer(s)), `nach ${r.welt.zeit} s`);
  }
  assert.equal(da(r).length, 0);
});

test('es gibt höchstens ' + SPUR.plaetze + ' Abdrücke, und der älteste macht dem neuen Platz', () => {
  const r = frei(5);
  // Alle fünf rennen im Schnee hin und her, wo jeder Tritt lange bleibt.
  r.welt.menschen.forEach((f, i) => versetze(f, { x: KUECHE!.x - 3, y: 0, z: KUECHE!.z - 1 + i * 0.6 }));
  let meiste = 0, n = 0;
  for (; n < 40 * TAKT; n++) {
    const hin = Math.floor(n / 24) % 2 === 0 ? 1 : -1;
    for (const { sitz } of r.welt.menschen) laufe(r, hin, 0, false, sitz);
    r.schritt();
    meiste = Math.max(meiste, da(r).length);
  }
  assert.ok(r.welt.spuren.length === SPUR.plaetze && meiste === SPUR.plaetze, `${meiste}`);
  const zeiten = da(r).map((s) => s.um).sort((a, b) => a - b);
  assert.ok(r.welt.zeit - zeiten.at(-1)! < 0.2 && r.welt.zeit - zeiten[0]! < SPUR.satt);
});

test('das Alien sieht Spuren nur in seinem Licht und keine, solange es weg ist; die Menschen sehen alle', () => {
  const r = frei();
  assert.notEqual(stufe(r), null, 'am Anfang ist es fort');
  gehe(r, { x: KUECHE!.x - 4, z: KUECHE!.z }, { x: 1, z: 0 }, 8);
  const alle = da(r).length, { hand } = r.welt.alien;
  assert.ok(alle >= 6);
  hand.x = KUECHE!.x; hand.z = KUECHE!.z;
  assert.deepEqual([sieht(r, 0), sieht(r, 1)], [0, alle], 'weg heißt weg, auch mit der Hand darüber');

  const s = rundeMitAlien(1);
  raeumeAus(s);
  gehe(s, { x: KUECHE!.x - 4, z: KUECHE!.z }, { x: 1, z: 0 }, 8);
  for (const x of [KUECHE!.x, KUECHE!.x + ALIEN.licht, KUECHE!.x + 15]) {
    s.welt.alien.hand = { x, y: ALIEN.schweben, z: KUECHE!.z };
    const soll = s.welt.spuren.map((p) => p !== null && Math.hypot(p.x - x, p.z - KUECHE!.z) <= ALIEN.licht), sicht = s.sichtFuer(0).spuren;
    // Jeder Platz bleibt an seiner Stelle, sonst hielte das Gerät einen alten Abdruck für einen neuen.
    assert.deepEqual(sicht.map((p) => p !== null), soll, `Hand bei ${x}`);
    assert.equal(soll.filter(Boolean).length > 0, x < KUECHE!.x + 12);
    assert.equal(sieht(s, 1), da(s).length);
  }
});
