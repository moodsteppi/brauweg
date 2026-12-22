// Umlagern im Versteck (raid-kern/umlagern.ts). Liegt hier, weil raid-kern selbst keine Testumgebung hat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { einlegen, entnehmen, FACH_MAX, LAGER_MAX, type Speicher } from '@brauweg/raid-kern/umlagern';
import { DINGE, MAX_BRETTER, neuesInventar, type Art, type Inventar } from '@brauweg/raid-kern/kampf';

const leer = (): Speicher => ({ lager: [], fach: [] });
function ausgeruestet(): Inventar {
  const i = neuesInventar();
  i.plaetze = [{ art: 'gewehr', n: 1, stufe: 2, magazin: 5 }, { art: 'pistole', n: 1, stufe: 0, magazin: 12 }, { art: 'verband', n: 3, stufe: 0, magazin: 0 }, null, null];
  i.aktiv = 1; i.nah = 'machete'; i.muni.muni_g = 40; i.bretter = 8; i.rucksack = ['schmuck', 'schmuck'];
  return i;
}
/** alles, was es gibt, mit Stufe und Magazin – darf sich durch Umlagern nie ändern */
function bestand(inventare: Inventar[], s: Speicher) {
  const m = new Map<string, number>(), dazu = (k: string, n: number) => { if (n) m.set(k, (m.get(k) ?? 0) + n); };
  const stueck = (q: { art: Art; n: number; stufe: number; magazin: number }) => dazu(`${q.art}/${q.stufe}/${DINGE[q.art].typ === 'fern' ? q.magazin : 0}`, q.n);
  for (const i of inventare) {
    if (i.nah !== 'faust') dazu(`${i.nah}/${i.nahStufe}/0`, 1);
    for (const p of i.plaetze) if (p) stueck(p);
    for (const [a, n] of Object.entries(i.muni)) dazu(`${a}/0/0`, n);
    dazu('bretter/0/0', i.bretter); for (const a of i.rucksack) dazu(a, 1);
  }
  for (const a of s.lager) dazu(a, 1); for (const f of s.fach) stueck(f);
  return [...m].sort();
}

test('Waffe einlagern und auf einen belegten Platz zurückholen tauscht', () => {
  const i = ausgeruestet(), s = leer();
  assert.ok(einlegen(i, s, 'gewehr', 1, 1).ok);
  assert.equal(i.plaetze[0], null);
  assert.ok(entnehmen(i, s, 'gewehr', 1, 0, 2).ok);
  assert.deepEqual([i.plaetze[1]?.art, i.plaetze[1]?.stufe, i.plaetze[1]?.magazin], ['gewehr', 2, 5]);
  assert.deepEqual(s.fach.map((f) => [f.art, f.magazin]), [['pistole', 12]]);
});

test('Munition stapelt sich, Teilmengen gehen, Bretter nur bis zur Tragegrenze', () => {
  const i = ausgeruestet(), s = leer();
  einlegen(i, s, 'muni_g', 10); einlegen(i, s, 'muni_g', 10);
  assert.deepEqual([i.muni.muni_g, s.fach.length, s.fach[0].n], [20, 1, 20]);
  s.fach.push({ art: 'bretter', n: 100, stufe: 0, magazin: 0 });
  entnehmen(i, s, 'bretter', 100, 1);
  assert.equal(i.bretter, MAX_BRETTER);
});

test('Koffer bleibt draußen, volles Lager nimmt nichts mehr an', () => {
  const i = ausgeruestet(), s = leer(); i.rucksack.push('koffer');
  assert.equal(einlegen(i, s, 'koffer', 1).ok, false);
  s.lager = Array<Art>(LAGER_MAX).fill('schmuck'); s.fach = Array.from({ length: FACH_MAX }, () => ({ art: 'axt' as Art, n: 1, stufe: 0, magazin: 0 }));
  assert.equal(einlegen(i, s, 'schmuck', 1).ok, false);
  assert.equal(einlegen(i, s, 'gewehr', 1, 1).ok, false);
  assert.equal(i.plaetze[0]?.art, 'gewehr');
});

test('2 Leute, 12.000 zufällige Griffe: nichts verschwindet, nichts verdoppelt sich', () => {
  let z = 7; const w = (n: number) => { z = (Math.imul(z, 1103515245) + 12345) & 0x7fffffff; return (z >> 8) % n; };
  const alle = Object.keys(DINGE) as Art[], oft: Art[] = ['gewehr', 'verband', 'pistole', 'machete', 'muni_g', 'bretter', 'schmuck'];
  for (let lauf = 0; lauf < 100; lauf++) {
    const leute = [ausgeruestet(), ausgeruestet()], s = leer(), vorher = bestand(leute, s);
    for (let k = 0; k < 120; k++) {
      const i = leute[w(2)], art = w(3) ? oft[w(oft.length)] : alle[w(alle.length)], n = 1 + w(40), platz = w(2) ? undefined : 1 + w(5);
      if (w(2)) einlegen(i, s, art, n, platz); else entnehmen(i, s, art, n, w(5) - 1, platz);
      assert.ok(s.fach.length <= FACH_MAX && s.lager.length <= LAGER_MAX && (!i.aktiv || i.plaetze[i.aktiv - 1]));
    }
    assert.deepEqual(bestand(leute, s), vorher);
  }
});
