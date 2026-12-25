import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE } from '../src/jagd/arena.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Ereignis, Mensch } from '../src/jagd/typen.js';
import { betaeuben, versetze } from '../src/jagd/welt.js';
import { DURCHGANG, TAKT, zahlenFuer } from '../src/jagd/werte.js';
import { runde, takte } from './jagd-hilfe.js';

const gemeldet = (r: Runde, art: Ereignis['art']): Ereignis[] => (r as unknown as { gemerkt: { ereignis: Ereignis }[] }).gemerkt.map((g) => g.ereignis).filter((e) => e.art === art);
const KLAPPE = DURCHGAENGE[3]!;
/** Alle Genannten stehen vor der klemmenden Klappe und drücken. */
function anKlappe(menschen: 1 | 2 | 3, wer = 1): { r: Runde; f: Mensch[] } {
  const r = runde(menschen), f = r.welt.menschen.slice(0, wer);
  r.welt.durchgaenge[KLAPPE.nr]!.zustand = 'klemmt';
  for (const m of f) { versetze(m, KLAPPE.a); assert.ok(r.handeln(m.sitz, { art: 'tun' })); }
  return { r, f };
}

test('jede Runde sind zwei Wege aus dem Startraum und zwei aus dem Haus möglich, und welche, wechselt', () => {
  const paare = { start: new Map<string, number>(), haus: new Map<string, number>() }, n = 600;
  for (let s = 1; s <= n; s++) {
    const { durchgaenge } = runde(2, s).welt;
    for (const [name, hinaus, offen] of [['start', false, 'offen'], ['haus', true, 'klemmt']] as const) {
      const hier = durchgaenge.filter((d) => DURCHGAENGE[d.nr]!.hinaus === hinaus), geht = hier.filter((d) => d.zustand === offen);
      assert.equal(geht.length, name === 'start' ? DURCHGANG.offenStart : DURCHGANG.offenHaus);
      assert.ok(hier.every((d) => d.zustand === offen || d.zustand === 'zu'));
      const paar = geht.map((d) => d.nr).join();
      paare[name].set(paar, (paare[name].get(paar) ?? 0) + 1);
    }
  }
  for (const p of Object.values(paare)) {
    assert.equal(p.size, 3);
    for (const [paar, zahl] of p) assert.ok(zahl > n / 3 - 60 && zahl < n / 3 + 60, `${paar}: ${zahl} von ${n}`);
  }
});

test('ein Druck genügt: Aufdrücken dauert allein genau seine Zeit, zu mehreren kürzer, und wer drückt, geht gleich hindurch', () => {
  for (const [menschen, wer] of [[1, 1], [2, 1], [2, 2], [3, 3]] as const) {
    const { r, f } = anKlappe(menschen, wer), soll = Math.ceil((DURCHGANG.aufdruecken.klappe * zahlenFuer(menschen).klemmt / (1 + DURCHGANG.helfer * (wer - 1))) * TAKT - 1e-6);
    // Ohne Alien, das ihn dabei stört: Es rührt sich hier nicht.
    takte(r, soll - 1);
    assert.equal(r.welt.durchgaenge[KLAPPE.nr]!.zustand, 'klemmt');
    assert.ok(f.every((m) => m.zustand === 'drueckt'));
    assert.deepEqual(r.welt.durchgaenge[KLAPPE.nr]!.drueckt, f.map((m) => m.id));
    r.schritt();
    assert.equal(r.welt.durchgaenge[KLAPPE.nr]!.zustand, 'offen');
    assert.ok(f.every((m) => m.gang?.nr === KLAPPE.nr && m.tutAn === null));
    assert.equal(gemeldet(r, 'ausgangOffen').length, 1);
    takte(r, Math.round(DURCHGANG.dauer.klappe * TAKT));
    assert.deepEqual(gemeldet(r, 'entkommen').length, wer);
    assert.ok(f.every((m) => m.ort === 'frei'));
  }
});

test('Loslaufen und Klopfen hören auf, der Fortschritt bleibt und wartet auf den Nächsten', () => {
  for (const wie of ['laufen', 'klopfen'] as const) {
    const { r, f: [f] } = anKlappe(2), stand = r.welt.durchgaenge[KLAPPE.nr]!;
    takte(r, 100);
    const bisher = stand.fortschritt;
    assert.ok(bisher > 0.1);
    if (wie === 'laufen') r.handeln(1, { art: 'laufen', x: 0, z: 1, springen: false }); else betaeuben(f!, 0.5);
    takte(r, 20);
    assert.deepEqual([stand.fortschritt, stand.drueckt, f!.tutAn], [bisher, [], null], wie);
    assert.notEqual(f!.zustand, 'drueckt');
    versetze(r.welt.menschen[1]!, KLAPPE.a);
    r.handeln(2, { art: 'tun' });
    r.schritt();
    assert.ok(stand.fortschritt > bisher);
  }
});

test('versperrt bleibt versperrt, und durch einen offenen Weg kommt man auch zurück', () => {
  const r = runde(1), f = r.welt.menschen[0]!, spalt = DURCHGAENGE[0]!;
  r.welt.durchgaenge[0]!.zustand = 'zu';
  versetze(f, spalt.a);
  assert.equal(r.handeln(1, { art: 'tun' }), false);
  r.welt.durchgaenge[0]!.zustand = 'offen';
  for (const rueck of [false, true]) {
    assert.ok(r.handeln(1, { art: 'tun' }));
    assert.equal(r.handeln(1, { art: 'tun' }), false, 'unterwegs geschieht nichts mehr');
    takte(r, Math.round(DURCHGANG.dauer.spalt * TAKT));
    assert.equal(f.gang, null);
    const ziel = rueck ? spalt.a : spalt.b;
    assert.deepEqual([f.x, f.z], [ziel.x, ziel.z]);
  }
  assert.deepEqual(gemeldet(r, 'durchgang').map((e) => e.art === 'durchgang' && [e.durchgang, e.rueck]), [[0, false], [0, true]]);
});
