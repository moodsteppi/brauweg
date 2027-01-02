/** Einfach hindurchlaufen: Ein offener Durchgang braucht keinen Knopf, und aus Versehen nimmt er einen nicht mit. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, GRABUNG, KARTONWEGE, FLIEGERWEG, LEITER, STARTLOCH, ankunft, gangDauer } from '../src/jagd/arena.js';
import { einstiegVoraus } from '../src/jagd/einstieg.js';
import { DECKENRING, FLUGZEUGPLATZ } from '../src/jagd/fliegerplatz.js';
import type { Runde } from '../src/jagd/runde.js';
import { OHNE_KNOPF } from '../src/jagd/tun.js';
import type { Durchgang, Mensch } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, MENSCH, TAKT } from '../src/jagd/werte.js';
import { handUeber, laufHinein, raeumeAus, runde, rundeMitAlien, steuereHinein, takte } from './jagd-hilfe.js';

/** Alles, was früher einen Knopf „Hindurch“ hatte. Die Wege oben aus dem Schuhkarton und die Rohre liefen schon immer von selbst. */
const WEGE = DURCHGAENGE.filter((d) => !OHNE_KNOPF.has(d.art) && !KARTONWEGE.includes(d) && d !== STARTLOCH && d !== FLIEGERWEG);
const zurueck = (d: Durchgang): boolean => !d.hinaus && !d.karton && d.art !== 'rutsche' && d.art !== 'brett';
const lenke = (r: Runde, f: Mensch, x: number, z: number): boolean => r.handeln(f.sitz, { art: 'laufen', x, z, springen: false });
function vor(d: Durchgang, rueck = false, offen = true): { r: Runde; f: Mensch } {
  const r = runde(1), f = r.welt.menschen[0]!;
  raeumeAus(r);
  r.welt.durchgaenge[d.nr]!.zustand = offen ? 'offen' : d.hinaus ? 'verriegelt' : 'zu';
  // Auf einem Loch im Boden selbst steht niemand: Man kommt daneben heraus.
  versetze(f, d.art === 'brett' ? ankunft(d, true) : rueck ? d.b : d.a);
  return { r, f };
}

test('durch jeden offenen Durchgang kommt man, indem man hineinläuft, ohne einen Druck und drüben genau dort, wo man hinwill', () => {
  for (const d of WEGE) for (const rueck of zurueck(d) ? [false, true] : [false]) {
    const { r, f } = vor(d, rueck), wo = `${d.art} ${d.nr}${rueck ? ' zurück' : ''}`;
    assert.ok(laufHinein(r, f, d.nr), wo);
    assert.equal(f.gang?.rueck, rueck, wo);
    for (let i = 0; f.gang; i++) { assert.ok(i < (gangDauer(d, rueck) + 1) * TAKT, wo); r.schritt(); }
    const soll = ankunft(d, rueck);
    if (f.ort === 'haus') assert.ok(Math.hypot(f.x - soll.x, f.z - soll.z) < 0.7 && Math.abs(f.y - soll.y) < 0.1, `${wo}: ${f.x} ${f.y} ${f.z}`);
  }
});

test('wer davor nur steht, bleibt stehen, und an einem verschlossenen läuft man vergeblich', () => {
  for (const d of WEGE) for (const offen of [true, false]) {
    const { r, f } = vor(d, false, offen);
    for (let i = 0; i < TAKT; i++) { if (!offen) steuereHinein(r, f, d.nr); r.schritt(); assert.equal(f.gang, null, `${d.art} ${d.nr} ${offen ? 'offen' : 'zu'}`); }
  }
});

test('wer den Stick weiter festhält, landet nicht gleich wieder auf der anderen Seite, und vom schmalen Fensterbrett fällt er auch nicht', () => {
  for (const d of WEGE.filter((e) => !e.hinaus && e !== LEITER)) for (const rueck of zurueck(d) ? [false, true] : [false]) {
    const { r, f } = vor(d, rueck), wo = `${d.art} ${d.nr}${rueck ? ' zurück' : ''}`;
    for (let i = 0; !f.gang; i++) { assert.ok(i < 2 * TAKT, wo); steuereHinein(r, f, d.nr); r.schritt(); }
    while (f.gang) r.schritt();
    const y = f.y;
    for (let i = 0; i < (d.art === 'kippfenster' ? 3 * TAKT : 6); i++) { r.schritt(); assert.equal(f.gang, null, wo); if (d.art === 'kippfenster') assert.ok(f.amBoden && f.y === y, wo); }
  }
});

test('wer an der Wand entlangrennt oder ein Loch nur streift, läuft daran vorbei', () => {
  const offen = DURCHGAENGE.map(({ nr }) => ({ nr, zustand: 'offen' as const }));
  for (const d of WEGE.filter((e) => ['klappe', 'gitter', 'fenster', 'mauerloch', 'oberlicht', 'abfluss', 'bretterloch', 'kippfenster'].includes(e.art))) {
    const l = Math.hypot(d.b.x - d.a.x, d.b.z - d.a.z), n = { x: (d.b.x - d.a.x) / l, z: (d.b.z - d.a.z) / l };
    for (const s of [-1, 1]) for (const quer of [-0.6, 0, 0.6]) {
      assert.equal(einstiegVoraus({ x: d.a.x + n.z * quer, y: d.a.y, z: d.a.z - n.x * quer }, { x: n.z * s, z: -n.x * s }, offen), null, `${d.art} entlang`);
      assert.equal(einstiegVoraus({ x: d.a.x + n.z * quer, y: d.a.y, z: d.a.z - n.x * quer }, { x: -n.x, z: -n.z }, offen), null, `${d.art} davon weg`);
    }
    assert.equal(einstiegVoraus(d.a, n, offen)?.nr, d.nr, `${d.art} geradeaus`);
  }
  for (const d of DURCHGAENGE.filter((e) => e.art === 'brett')) {
    for (const quer of [-0.6, 0.6]) assert.equal(einstiegVoraus({ x: d.a.x - 0.5, y: 0, z: d.a.z + quer }, { x: 1, z: 0 }, offen), null, `Loch ${d.nr} gestreift`);
    assert.equal(einstiegVoraus({ x: d.a.x - 0.5, y: 0, z: d.a.z }, { x: 1, z: 0 }, offen)?.nr, d.nr);
  }
});

test('unten geht es hinauf, wo man unter dem Loch gegen die Erde weiterläuft; wer im Gang nur darunter hindurchrennt, bleibt unten', () => {
  for (const d of DURCHGAENGE.filter((e) => e.art === 'brett')) {
    let hinauf = 0;
    for (let w = 0; w < 8; w++) {
      const r = runde(1), f = r.welt.menschen[0]!, x = Math.sin((w / 4) * Math.PI), z = Math.cos((w / 4) * Math.PI);
      versetze(f, d.b);
      for (let i = 0; i < TAKT && !f.gang; i++) { const von = { x: f.x, z: f.z }; lenke(r, f, x, z); r.schritt(); if ((f.x - von.x) * x + (f.z - von.z) * z > 0.5 * MENSCH.tempo * DT) assert.equal(f.gang, null, `Loch ${d.nr}: mitten im Lauf`); }
      // Mancher kommt in der Zeit schon unter das nächste Loch.
      assert.ok(!f.gang || f.gang.rueck, `Loch ${d.nr}`);
      if (f.gang?.nr === d.nr) hinauf++;
    }
    assert.ok(hinauf > 0, `Loch ${d.nr}: aus keiner Richtung`);
  }
  const { r, f } = vor(GRABUNG);
  assert.ok(laufHinein(r, f, GRABUNG.nr));
});

test('ans Seil und in das Papierflugzeug steigt, wer hineinläuft; fliegen will es erst, wenn das Loch im Tor frei ist', () => {
  const hin = (ziel: { x: number; y: number; z: number }, frei: boolean): Mensch => {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
    raeumeAus(r);
    handUeber(r, { x: 5, z: 5 });
    Object.assign(r.welt.flieger, { seil: r.welt.zeit - 5, loch: frei ? r.welt.zeit : null });
    versetze(f, { x: ziel.x + 0.7, y: ziel.y, z: ziel.z });
    takte(r, 5);
    assert.equal(f.luftweg, null, 'Davorstehen genügt nicht.');
    for (let i = 0; i < 10 && !f.luftweg; i++) { lenke(r, f, -1, 0); r.schritt(); }
    return f;
  };
  assert.equal(hin({ ...DECKENRING, y: 0 }, false).luftweg?.art, 'seil');
  assert.equal(hin(FLUGZEUGPLATZ, true).luftweg?.art, 'flug');
  assert.equal(hin(FLUGZEUGPLATZ, false).luftweg, null);
});
