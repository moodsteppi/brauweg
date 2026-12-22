// Rutschen (raid-kern/rutschen.ts): gilt im Raid und im Battle Royale. Liegt hier, weil raid-kern selbst keine Testumgebung hat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bewegen, neuerKoerper, RENNEN, type Absicht, type Koerper } from '@brauweg/raid-kern/bewegung';
import { RUTSCH } from '@brauweg/raid-kern/rutschen';
import type { Grundrisse } from '@brauweg/raid-kern/kollision';

const DT = 1 / 30;
const frei = { schieben: (p: Koerper, dx: number, dy: number) => { p.x += dx; p.y += dy; }, kistenSchieben() {}, dachBei: () => null } as unknown as Grundrisse;
/** läuft mit vollem Tempo nach Norden auf einem Hang (gefaelle = Meter Fall je Meter) und ändert die Eingabe nach Plan */
function lauf(gefaelle: number, sekunden: number, plan: (t: number) => Partial<Absicht>) {
  const hoehe = (_x: number, y: number) => -gefaelle * y, k = neuerKoerper(0, 0, 0); k.vy = RENNEN;
  let schnellste = 0, weitester = 0, ab = 0;
  for (let i = 0; i < sekunden * 30; i++) {
    const war = k.amBoden;
    bewegen(k, { vor: 1, seit: 0, rennen: true, springen: false, blick: 0, ...plan(i * DT) }, DT, frei, hoehe);
    schnellste = Math.max(schnellste, Math.hypot(k.vx, k.vy));
    if (war && !k.amBoden) ab = k.y;
    if (!war && k.amBoden) weitester = Math.max(weitester, k.y - ab);
  }
  return { k, schnellste, weitester };
}

test('Rutschen schiebt kurz an und läuft auf ebener Straße aus', () => {
  const { schnellste } = lauf(0, 0.2, () => ({ rutschen: true }));
  assert.ok(schnellste > RENNEN + 1.5 && schnellste <= RUTSCH.KICK_MAX, `${schnellste} m/s`);
  const { k } = lauf(0, 2.3, () => ({ rutschen: true, vor: 0 }));
  assert.ok((k.rutsch ?? 0) <= 0, 'nach gut zwei Sekunden ist Schluss');
});

test('bergab wird man schneller, bis zur Obergrenze', () => {
  assert.ok(lauf(0.08, 3, () => ({ rutschen: true })).schnellste > 12);
  assert.ok(lauf(0.5, 6, () => ({ rutschen: true })).schnellste <= RUTSCH.MAX + 1e-6);
});

test('ein Sprung aus dem Rutschen fliegt deutlich weiter', () => {
  const normal = lauf(0, 2, (t) => ({ springen: t > 0.3 && t < 0.35 })).weitester, rutsch = lauf(0, 2.5, (t) => ({ rutschen: true, springen: t > 0.3 && t < 0.35 })).weitester;
  assert.ok(rutsch > normal * 1.7, `${rutsch.toFixed(1)} m statt ${normal.toFixed(1)} m`);
});

test('Dauerhüpfen und Dauertippen bringen in der Ebene kaum etwas', () => {
  const rennen = lauf(0, 10, () => ({})).k.y;
  assert.ok(lauf(0, 10, () => ({ rutschen: true, springen: true })).k.y < rennen * 1.05);
  assert.ok(lauf(0, 10, (t) => ({ rutschen: t % 0.2 < 0.1 })).k.y < rennen * 1.12);
});

test('im weiten Sprung gilt für Wände höchstens die Höhe eines normalen Sprungs', () => {
  let hoechste = 0; const welt = { ...frei, schieben: (p: Koerper, dx: number, dy: number, _r: number, fuss: number) => { p.x += dx; p.y += dy; hoechste = Math.max(hoechste, fuss); } } as unknown as Grundrisse;
  const k = neuerKoerper(0, 0, 0); k.vy = RENNEN; let oben = 0;
  for (let i = 0; i < 60; i++) { bewegen(k, { vor: 1, seit: 0, rennen: true, springen: i === 5, blick: 0, rutschen: true }, DT, welt, () => 0); oben = Math.max(oben, k.z); }
  assert.ok(oben > 1.3 && hoechste <= 0.8 + 1e-9, `Flughöhe ${oben.toFixed(2)}, Wandhöhe ${hoechste.toFixed(2)}`);
});

test('wer umgehauen ist, rutscht nicht', () => {
  const k = neuerKoerper(0, 0, 0); k.vy = RENNEN; k.kriecht = true;
  for (let i = 0; i < 10; i++) bewegen(k, { vor: 1, seit: 0, rennen: true, springen: false, blick: 0, rutschen: true }, DT, frei, () => 0);
  assert.equal(k.rutsch ?? 0, 0);
});
