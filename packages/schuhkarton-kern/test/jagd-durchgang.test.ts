import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WURMLOCH, ankunft, DURCHGAENGE, FLIEGERWEG, GRABUNG, WERKZEUG_FUER, drinnen, gangDauer, istWildweg, WILDWEGE } from '../src/jagd/arena.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Mensch } from '../src/jagd/typen.js';
import { imGarten, versetze } from '../src/jagd/welt.js';
import { DURCHGANG, TAKT, zahlenFuer } from '../src/jagd/werte.js';
import { gemeldet, knackeBis, laufHinein, ruesteAus, runde, rundeMitAlien, takte } from './jagd-hilfe.js';

const KLAPPE = DURCHGAENGE.find((d) => d.art === 'klappe')!, LOCH = DURCHGAENGE[1]!;
/** Alle Genannten stehen vor der verriegelten Klappe, Schlüssel und Werkzeug sind da, und sie haben gedrückt. */
function anKlappe(menschen: 1 | 2 | 3, wer = 1): { r: Runde; f: Mensch[]; stand: Runde['welt']['durchgaenge'][number] } {
  const r = runde(menschen), f = r.welt.menschen.slice(0, wer), stand = r.welt.durchgaenge[KLAPPE.nr]!;
  stand.zustand = 'verriegelt';
  ruesteAus(r);
  for (const m of f) { versetze(m, KLAPPE.a); assert.ok(r.handeln(m.sitz, { art: 'tun' })); }
  return { r, f, stand };
}

test('jede Runde lassen sich drei Ausgänge öffnen, davon einer oder zwei im Wildgarten oder durch den Filter, welche, wechselt; die Grabung, das Wurmloch, die Bretter und der Käfig in der Garage gehen immer', () => {
  const offen = new Map<number, number>(), n = 700;
  let zwei = 0;
  for (let s = 1; s <= n; s++) {
    const r = runde(2, s), { durchgaenge } = r.welt, hinaus = durchgaenge.filter((d) => DURCHGAENGE[d.nr]!.hinaus && d.nr !== GRABUNG.nr && d.nr !== FLIEGERWEG.nr && d.nr !== WURMLOCH.nr), grabung = durchgaenge[GRABUNG.nr]!;
    assert.deepEqual([grabung.zustand, grabung.riegel, grabung.farbe], ['verriegelt', zahlenFuer(2).riegel * DURCHGANG.grabung, DURCHGANG.offenHaus]);
    assert.deepEqual([durchgaenge[FLIEGERWEG.nr]!.zustand, durchgaenge[WURMLOCH.nr]!.zustand], ['verriegelt', 'verriegelt']);
    assert.equal(hinaus.filter((d) => d.zustand === 'verriegelt').length, DURCHGANG.offenHaus);
    assert.ok(hinaus.every((d) => d.riegel === zahlenFuer(2).riegel && d.auf === 0));
    assert.ok(durchgaenge.filter((d) => !DURCHGAENGE[d.nr]!.hinaus && !DURCHGAENGE[d.nr]!.karton).every((d) => d.zustand === (DURCHGAENGE[d.nr]!.art === 'bretterloch' ? 'verriegelt' : 'offen')), 'verriegelt ist nur das Loch hinter den Brettern');
    const wilde = hinaus.filter((d) => istWildweg(d.nr) && d.zustand !== 'zu').length;
    assert.ok(wilde === 1 || wilde === 2, `${wilde} im Wildgarten`);
    if (wilde === 2) zwei++;
    for (const d of hinaus) if (d.zustand !== 'zu') offen.set(d.nr, (offen.get(d.nr) ?? 0) + 1);
  }
  assert.equal(offen.size, 12);
  assert.ok(Math.abs(zwei / n - DURCHGANG.zweiWilde) < 0.06, `${zwei} von ${n}`);
  const wild = (n * (1 + DURCHGANG.zweiWilde)) / WILDWEGE.length, haus = (n * (2 - DURCHGANG.zweiWilde)) / 8;
  for (const [nr, zahl] of offen) { const soll = istWildweg(nr) ? wild : haus; assert.ok(Math.abs(zahl - soll) < 60, `${DURCHGAENGE[nr]!.art}: ${zahl} von ${n}`); }
});

test('ohne alle Schlüssel geht kein Ausgang auf, mit dem letzten sofort', () => {
  const r = runde(2), f = r.welt.menschen[0]!, { schluessel, durchgaenge } = r.welt;
  ruesteAus(r);
  durchgaenge[KLAPPE.nr]!.zustand = 'verriegelt';
  versetze(f, KLAPPE.a);
  for (schluessel.da = 0; schluessel.da < schluessel.noetig; schluessel.da++) assert.equal(r.handeln(f.sitz, { art: 'tun' }), false, `${schluessel.da} von ${schluessel.noetig}`);
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  assert.deepEqual([f.zustand, f.tutAn], ['knackt', { art: 'ausgang', nr: KLAPPE.nr }]);
  r.schritt();
  assert.deepEqual(durchgaenge[KLAPPE.nr]!.knackt, [f.id]);
});

test('erst das Werkzeug, dann die Schlösser: Angesetzt ist es mit einem Druck, auch ohne einen einzigen Schlüssel, und ein fremdes hilft nicht', () => {
  const r = runde(2), f = r.welt.menschen[0]!, { schluessel, durchgaenge, werkzeuge } = (ruesteAus(r), r.welt), stand = durchgaenge[KLAPPE.nr]!;
  Object.assign(stand, { zustand: 'verriegelt', drin: false });
  versetze(f, KLAPPE.a);
  schluessel.da = 0;
  const meines = werkzeuge.find((w) => w.art === WERKZEUG_FUER.klappe)!;
  // Weit weg, sonst nimmt er es im Stehen mit.
  Object.assign(meines, { x: 60, z: 40, da: false });
  assert.equal(r.handeln(f.sitz, { art: 'tun' }), false);
  meines.da = true;
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  takte(r, 3);
  assert.deepEqual([stand.drin, stand.zustand, stand.auf, f.zustand, f.tutAn], [true, 'verriegelt', 0, 'steht', null]);
  assert.deepEqual(gemeldet(r, 'angesetzt').map((e) => [e.mensch, e.durchgang]), [[f.id, KLAPPE.nr]]);
  assert.equal(r.handeln(f.sitz, { art: 'tun' }), false, 'jetzt fehlen die Schlüssel');
  schluessel.da = schluessel.noetig;
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  knackeBis(r, [f.sitz], () => stand.zustand === 'offen');
  assert.equal(f.gang?.nr, KLAPPE.nr);
});

test('erst die Schlösser, dann das Werkzeug: Danach hat man die Hände frei, und wer es ansetzt, ist sofort hindurch', () => {
  const r = runde(2), f = r.welt.menschen[0]!, { durchgaenge, werkzeuge } = (ruesteAus(r), r.welt), stand = durchgaenge[KLAPPE.nr]!;
  Object.assign(stand, { zustand: 'verriegelt', drin: false });
  versetze(f, KLAPPE.a);
  const meines = werkzeuge.find((w) => w.art === WERKZEUG_FUER.klappe)!;
  // Weit weg, sonst nimmt er es im Stehen mit.
  Object.assign(meines, { x: 60, z: 40, da: false });
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  knackeBis(r, [f.sitz], () => stand.auf === stand.riegel);
  takte(r, 3);
  assert.deepEqual([stand.zustand, f.zustand, f.tutAn, stand.knackt], ['verriegelt', 'steht', null, []]);
  assert.equal(r.handeln(f.sitz, { art: 'tun' }), false, 'jetzt fehlt das Werkzeug');
  meines.da = true;
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  r.schritt();
  assert.deepEqual([stand.zustand, f.gang?.nr, gemeldet(r, 'ausgangOffen').length], ['offen', KLAPPE.nr, 1]);
});

test('jeder Ausgang, der geht, hat seine eigene Farbe, ein vernagelter keine; wer ihn nicht kennt, erfährt sie nicht', () => {
  for (let s = 1; s <= 40; s++) {
    const r = runde(2, s), hinaus = r.welt.durchgaenge.filter((d) => DURCHGAENGE[d.nr]!.hinaus);
    assert.deepEqual(hinaus.filter((d) => d.zustand !== 'zu').map((d) => d.farbe).sort(), [0, 1, 2, 3, 4, 5]);
    assert.ok(hinaus.every((d) => (d.farbe === null) === (d.zustand === 'zu')));
    assert.ok(r.sichtFuer(1).durchgaenge.every((d) => d.farbe === null));
    assert.deepEqual(r.sichtFuer(0).durchgaenge.map((d) => d.farbe), r.welt.durchgaenge.map((d) => d.farbe), 'das Alien kennt sie');
  }
});

test('Riegel für Riegel, und wer dabei ist, wenn der letzte aufgeht, ist ohne weiteren Druck im Garten, aber noch nicht frei', () => {
  for (const [menschen, wer] of [[1, 1], [2, 1], [2, 2], [3, 3]] as const) {
    const { r, f, stand } = anKlappe(menschen, wer);
    knackeBis(r, f.map((m) => m.sitz), () => stand.zustand === 'offen');
    assert.deepEqual(gemeldet(r, 'riegel').map((e) => e.rest), Array.from({ length: zahlenFuer(menschen).riegel }, (_, i) => zahlenFuer(menschen).riegel - 1 - i));
    assert.ok(f.every((m) => m.gang?.nr === KLAPPE.nr && m.tutAn === null && m.knack === null));
    assert.deepEqual([gemeldet(r, 'ausgangOffen').length, stand.knackt], [1, []]);
    takte(r, Math.ceil(gangDauer(KLAPPE) * TAKT - 1e-6));
    assert.deepEqual(gemeldet(r, 'ausbruch').map((e) => [e.durchgang, e.mensch]), f.map((m) => [KLAPPE.nr, m.id]));
    assert.equal(gemeldet(r, 'entkommen').length, 0);
    assert.ok(f.every((m) => m.ort === 'haus' && imGarten(m)));
    for (const m of f) assert.equal(r.handeln(m.sitz, { art: 'tun' }), false, 'Zurück geht es nicht.');
  }
});

test('Loslaufen hört auf, der Fortschritt bleibt und wartet auf den Nächsten', () => {
  const { r, f: [f], stand } = anKlappe(2);
  knackeBis(r, [1], () => stand.auf === 1 && stand.fortschritt > 0);
  const bisher = [stand.auf, stand.fortschritt];
  r.handeln(1, { art: 'laufen', x: 0, z: 1, springen: false });
  takte(r, 20);
  assert.deepEqual([stand.auf, stand.fortschritt, stand.knackt, f!.tutAn, f!.knack], [...bisher, [], null, null]);
  assert.notEqual(f!.zustand, 'knackt');
  versetze(r.welt.menschen[1]!, KLAPPE.a);
  r.handeln(2, { art: 'tun' });
  assert.ok(knackeBis(r, [2], () => stand.auf === 2) > 0);
  assert.equal(stand.riegel - stand.auf, zahlenFuer(2).riegel - 2);
});

test('die Grabung: unten im Tunnel, mit Schaufel und Schlüsseln, doppelt so viele Schlösser, und heraus kommt man an der Außenwand', () => {
  const r = runde(4), f = r.welt.menschen[0]!, stand = r.welt.durchgaenge[GRABUNG.nr]!, { schluessel } = r.welt;
  // Von oben ist dort nichts.
  versetze(f, { x: GRABUNG.a.x - 1, y: 0, z: GRABUNG.a.z });
  ruesteAus(r);
  assert.equal(r.handeln(1, { art: 'tun' }), false);
  versetze(f, GRABUNG.a);
  stand.drin = false; schluessel.da = 0;
  assert.ok(r.handeln(1, { art: 'tun' }));
  assert.deepEqual([stand.drin, f.zustand === 'knackt'], [true, false], 'die Schaufel steckt, gegraben wird erst mit allen Schlüsseln');
  assert.equal(r.handeln(1, { art: 'tun' }), false);
  schluessel.da = schluessel.noetig;
  assert.ok(r.handeln(1, { art: 'tun' }));
  assert.equal(stand.riegel, 2 * zahlenFuer(4).riegel);
  // So viele Schlösser wie Spiele: Trotzdem kommt nie dasselbe zweimal nacheinander.
  const arten: string[] = [];
  knackeBis(r, [1], () => { const art = f.knack?.aufgabe.art; if (art && f.knack!.riegel === arten.length) arten.push(art); return stand.zustand === 'offen'; });
  assert.equal(arten.length, stand.riegel);
  assert.ok(arten.every((a, i) => a !== arten[i - 1]));
  assert.ok(f.gang?.nr === GRABUNG.nr);
  takte(r, Math.ceil(gangDauer(GRABUNG) * TAKT) + 1);
  assert.ok(imGarten(f) && !drinnen(f) && Math.hypot(f.x - GRABUNG.b.x, f.z - GRABUNG.b.z) < 0.01);
});

test('dass jemand gräbt, sieht das Alien nicht, auch nicht genau darüber; erst das Loch draußen sieht es', () => {
  const r = rundeMitAlien(2), stand = r.welt.durchgaenge[GRABUNG.nr]!, sieht = (): unknown[] => { const d = r.sichtFuer(0).durchgaenge[GRABUNG.nr]!; return [d.zustand, d.auf]; };
  stand.auf = 1;
  for (const p of [GRABUNG.a, GRABUNG.b]) { Object.assign(r.welt.alien.hand, { x: p.x, z: p.z }); assert.deepEqual(sieht(), ['verriegelt', 0]); }
  Object.assign(stand, { zustand: 'offen', auf: stand.riegel });
  assert.deepEqual(sieht(), ['offen', stand.riegel]);
});

test('vernagelt bleibt vernagelt, und durch ein Loch kommt man hinunter und wieder herauf', () => {
  const r = runde(1), f = r.welt.menschen[0]!;
  r.welt.schluessel.da = 99;
  r.welt.durchgaenge[KLAPPE.nr]!.zustand = 'zu';
  versetze(f, KLAPPE.a);
  assert.equal(r.handeln(1, { art: 'tun' }), false);
  versetze(f, LOCH.a);
  for (const rueck of [false, true]) {
    // Hinunter läuft man hinein, hinauf genügt auch ein Druck.
    assert.ok(rueck ? r.handeln(1, { art: 'tun' }) : laufHinein(r, f, LOCH.nr));
    assert.equal(r.handeln(1, { art: 'tun' }), false, 'unterwegs geschieht nichts mehr');
    takte(r, Math.ceil(gangDauer(LOCH) * TAKT - 1e-6));
    assert.equal(f.gang, null);
    const ziel = ankunft(LOCH, rueck);
    assert.deepEqual([f.x, f.y, f.z], [ziel.x, ziel.y, ziel.z]);
  }
  assert.deepEqual(gemeldet(r, 'durchgang').map((e) => [e.durchgang, e.rueck]), [[1, false], [1, true]]);
});
