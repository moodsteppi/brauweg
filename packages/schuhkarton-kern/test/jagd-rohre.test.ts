/** Die Rohre in Schränken und Wänden: ein Netz um das halbe Haus, in dem man läuft. Hinein und heraus geht es ohne Druck, und wer darin stillsteht, den findet auch die Welle nicht. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ABLAGEN, DURCHGAENGE, FEST, INNEN, KAESTEN, MAUER, MAUERN, MAUSELOECHER, MOEBEL, ROHRGAENGE, STATIONEN, STREICHE, TUEREN, drinnen, gangDauer, imSchrank, istFrei, raumBei,
} from '../src/jagd/arena.js';
import { AUSSENWAENDE } from '../src/jagd/grund.js';
import { netz, knotenBei, lagemacher, sucheWege, wegNach } from '../src/jagd/bots/gemeinsam.js';
import { passtInsRohr, imRohr, ROHRE, ROHREBENE, ROHRLOECHER, rohrBei, rohrDavor, rohrDrin, rohrVoraus, rohrweg, STOPFEN } from '../src/jagd/rohre.js';
import type { Runde } from '../src/jagd/runde.js';
import { TERRARIENTUER } from '../src/jagd/terrarienraum.js';
import { LOECHER, untenDrin } from '../src/jagd/tunnel.js';
import type { Eingabe, Lauffigur, Mensch, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, MENSCH, ROHRWERTE, TAKT, TUNNELWERTE } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, HAUS, fehlerhaft, gemeldet, greife, handUeber, raeumeAus, runde, rundeMitAlien, schlage, spiele, takte } from './jagd-hilfe.js';

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const davor = (nr: number): Punkt3 => ({ ...rohrDavor(ROHRLOECHER[nr]!), y: 0 }), drin = (nr: number): Punkt3 => ({ ...rohrDrin(ROHRLOECHER[nr]!), y: ROHREBENE });
/** Geradewegs in die Öffnung hinein oder von innen heraus. */
const hinein = (nr: number): Eingabe => E(-ROHRLOECHER[nr]!.nx, -ROHRLOECHER[nr]!.nz), heraus = (nr: number): Eingabe => E(ROHRLOECHER[nr]!.nx, ROHRLOECHER[nr]!.nz);
const zu = (f: Punkt, p: Punkt): Eingabe => { const l = weit(f, p) || 1; return E((p.x - f.x) / l, (p.z - f.z) / l); };
const lauf = (r: Runde, e: Eingabe): void => { r.handeln(1, { art: 'laufen', ...e }); r.schritt(); };

test('neun Öffnungen, in jedem Zimmer zwei und in der Garage eine, vier davon in Möbeln; vor jeder ist frei, und keine sitzt auf etwas anderem', () => {
  assert.equal(ROHRLOECHER.length, 9);
  assert.equal(ROHRLOECHER.filter((_, nr) => raumBei(davor(nr).x, davor(nr).z) === 'garage').length, 1);
  for (const raum of ['schlafzimmer', 'flur', 'wohnzimmer', 'kueche'] as const) assert.equal(ROHRLOECHER.filter((_, nr) => raumBei(davor(nr).x, davor(nr).z) === raum).length, 2, raum);
  assert.deepEqual([...new Set(ROHRLOECHER.map((l) => l.in))].sort(), ['schrank', 'schuhregal', 'spuele', 'wand']);
  assert.ok(imSchrank(davor(0)), 'die im Schrank liegt im Labyrinth');
  for (const [nr, l] of ROHRLOECHER.entries()) {
    const name = `${l.in} ${l.x} ${l.z}`, p = davor(nr);
    assert.ok(istFrei(p.x, 0, p.z, HAUS), `${name}: davor steht etwas`);
    // Dahinter ist wirklich Wand oder Möbel, so breit wie das Loch.
    for (const s of [-0.55, 0, 0.55]) {
      const q = { x: l.x - l.nx * 0.1 + l.nz * s, z: l.z - l.nz * 0.1 + l.nx * s };
      assert.ok(!drinnen(q) || [...MOEBEL, ...MAUERN, ...AUSSENWAENDE].some((m) => Math.abs(q.x - m.x) <= m.b / 2 && Math.abs(q.z - m.z) <= m.t / 2 && m.y - m.dicke <= 0 && m.y >= 1.2), `${name}: dahinter ist nichts bei ${s}`);
    }
    for (const [was, wo, um] of [['Kästchen', KAESTEN, 1.6], ['Ablage', ABLAGEN, 0.6], ['Streich', STREICHE, 2], ['Station', Object.values(STATIONEN), 2], ['Durchgang', DURCHGAENGE.filter((d) => d.art !== 'rohrloch' && d.art !== 'farbrohr').map((d) => d.a), 2], ['Mauseloch', MAUSELOECHER.flatMap((m) => [m.von, m.bis].map((v) => (m.achse === 'x' ? { x: MAUER.x, z: v } : { x: v, z: MAUER.z }))), 1.6]] as const)
      for (const w of wo) assert.ok(weit(w, p) > um, `${name}: ${was} bei ${w.x} ${w.z}`);
  }
});

/** Zu welcher Hälfte jede Öffnung gehört: West sind Schlafzimmer und Wohnzimmer an der Außenwand, Ost der Rest. */
const WEST = [0, 1, 2], verbunden = (a: number, b: number): boolean => WEST.includes(a) === WEST.includes(b);

test('zwei Hälften: In jeder geht es von Öffnung zu Öffnung, in die andere nie, und alles bleibt in Mauern und Möbeln, außer oben über den Türen', () => {
  const gleich = (a: Punkt, b: Punkt): boolean => weit(a, b) < 1e-6, beruehrt = (i: number, j: number): boolean => [ROHRE[i]!.a, ROHRE[i]!.b].some((p) => [ROHRE[j]!.a, ROHRE[j]!.b].some((q) => gleich(p, q)));
  const stich = (nr: number): number => ROHRE.length - ROHRLOECHER.length + nr, haelfte = (nr: number): Set<number> => {
    const da = new Set([stich(nr)]);
    for (let n = 0; n < ROHRE.length; n++) for (let i = 0; i < ROHRE.length; i++) if (!da.has(i) && [...da].some((j) => beruehrt(i, j))) da.add(i);
    return da;
  };
  const west = haelfte(0), ost = haelfte(3);
  assert.equal(west.size + ost.size, ROHRE.length, 'kein Stück liegt lose herum');
  for (const [nr] of ROHRLOECHER.entries()) assert.deepEqual([west.has(stich(nr)), ost.has(stich(nr))], [WEST.includes(nr), !WEST.includes(nr)], `Öffnung ${nr}`);
  // Es verbindet anders als die Tunnel: Keine Öffnung liegt nah an einem Loch, und jedes Netz unten lässt mindestens ein Zimmer aus.
  for (const [nr] of ROHRLOECHER.entries()) assert.ok(LOECHER.every((l) => weit(l, davor(nr)) > 3), `Öffnung ${nr}`);
  const raeume = new Set([0, 1, 2, 3].map((n) => [...new Set(LOECHER.filter((l) => l.netz === n).map((l) => raumBei(l.x, l.z)))].length));
  assert.ok(Math.max(...raeume) < 5);
  const hinterDemSchrank = (p: Punkt): boolean => p.z > INNEN.z0 && p.z < 1.3 && Math.abs(p.x - ROHRLOECHER[0]!.x) < 1;
  for (const { a, b } of ROHRE) for (let t = 0; t <= 1; t += 1 / 60) {
    const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    if (!drinnen(p) || hinterDemSchrank(p) || (Math.abs(p.z - MAUER.z) < 0.7 && [...TUEREN, ...MAUSELOECHER].some((o) => o.achse === 'z' && p.x > o.von - 0.1 && p.x < o.bis + 0.1))
      || (p.z > INNEN.z1 && p.x > TERRARIENTUER.von - 0.1 && p.x < TERRARIENTUER.bis + 0.1)) continue;
    assert.ok([...MOEBEL, ...MAUERN, ...AUSSENWAENDE].some((m) => Math.abs(p.x - m.x) <= m.b / 2 + 1e-6 && Math.abs(p.z - m.z) <= m.t / 2 + 1e-6) || (Math.abs(p.x - MAUER.x) < 0.7 && Math.abs(p.z - MAUER.z) < 0.7), `${p.x} ${p.z}`);
  }
});

test('hinein und heraus geht es durch bloßes Hineinlaufen, ohne Druck, von etwas daneben auch; wer vorbeiläuft, bleibt draußen', () => {
  for (const [nr, l] of ROHRLOECHER.entries()) {
    const name = `Öffnung ${nr}`, d = ROHRGAENGE[nr]!, dauer = Math.ceil(gangDauer(d) * TAKT);
    for (const quer of [-0.3, 0, 0.3]) {
      const ab = { x: davor(nr).x + l.nz * quer, y: 0, z: davor(nr).z + l.nx * quer }, { f, vorfaelle, verlauf } = spiele(ab, 24, (_, g) => (g.gang || imRohr(g.y) ? E() : hinein(nr)));
      assert.ok(imRohr(f.y) && f.gang === null && weit(f, drin(nr)) < 1e-6 && passtInsRohr(f.x, f.z), `${name} von ${quer}: ${f.x} ${f.y} ${f.z}`);
      assert.deepEqual(vorfaelle, [{ art: 'gang', nr: d.nr, rueck: false }, { art: 'durch', nr: d.nr }]);
      assert.equal(verlauf.filter((g) => g.gang !== null).length, dauer - 1);
      // Auf dem Weg ist er entweder noch davor oder schon dahinter, nie dazwischen: Sonst stünde er einen Takt lang unter dem Haus.
      assert.ok(verlauf.every((g) => g.y === 0 || g.y === ROHREBENE));
    }
    const { f } = spiele(drin(nr), 24, (_, g) => (g.y === 0 ? E() : heraus(nr)));
    assert.ok(f.y === 0 && f.gang === null && weit(f, davor(nr)) < 1e-6, `${name} heraus: ${f.x} ${f.y} ${f.z}`);
    // An der Wand entlang, auch schräg dagegen, und einfach davorstehen.
    for (const s of [-1, 1]) {
      const start = { x: l.x + l.nx * 0.3 - l.nz * s * 0.4, y: 0, z: l.z + l.nz * 0.3 - l.nx * s * 0.4 }, e = E(l.nz * s * 0.8 - l.nx * 0.5, l.nx * s * 0.8 - l.nz * 0.5);
      if (istFrei(start.x, 0, start.z, FEST)) assert.ok(spiele(start, 10, () => e).verlauf.every((g) => g.gang === null && g.y >= 0), `${name} vorbei ${s}`);
    }
    assert.ok(spiele({ ...davor(nr), x: l.x + l.nx * 0.3, z: l.z + l.nz * 0.3 }, 10, () => E()).verlauf.every((g) => g.gang === null));
  }
});

test('wer drückt oder springt, dem hilft das nichts: Einen Knopf gibt es dort nicht', () => {
  const r = runde(1), f = r.welt.menschen[0]!;
  for (const [nr] of ROHRLOECHER.entries()) for (const ort of [davor(nr), drin(nr)]) { versetze(f, ort); r.schritt(); assert.equal(r.handeln(1, { art: 'tun' }), false, `${nr}`); }
});

test('im Rohr läuft man schneller als im Zimmer und langsamer als im Tunnel, bleibt zwischen den Blechwänden und springt nicht', () => {
  assert.ok(ROHRWERTE.schnell > 1 && ROHRWERTE.schnell < TUNNELWERTE.schnell);
  const { f, vorfaelle } = spiele({ x: 12, y: ROHREBENE, z: 23 }, 10, () => E(1, 0, true));
  assert.ok(Math.abs(f.x - 12 - ROHRWERTE.schnell * MENSCH.tempo * 10 * DT) < 0.05 && f.y === ROHREBENE && f.amBoden, `${f.x}`);
  assert.ok(vorfaelle.every((v) => v.art !== 'sprung'));
  const zufall = zufallAus(6);
  for (const [nr] of ROHRLOECHER.entries()) {
    let w = 0;
    for (const g of spiele(drin(nr), 500, (t) => { if (t % 9 === 0) w = zufall() * 2 * Math.PI; return E(Math.sin(w), Math.cos(w), zufall() < 0.2); }).verlauf) assert.equal(fehlerhaft(g), null);
  }
});

/** Läuft im Rohr die Strecke entlang, die der Wegesucher findet, und an der anderen Öffnung hinaus. */
function durch(r: Runde, f: Mensch, von: number, nach: number): void {
  const n = netz(), karte = sucheWege(n, { start: knotenBei(n, drin(von)), zu: new Set(DURCHGAENGE.map((d) => d.nr)), gesperrt: new Set(), haende: [], lage: lagemacher()(r.welt) });
  for (const { kante } of wegNach(karte, knotenBei(n, drin(nach)))) { const p = n.knoten[kante.nach]!; for (let i = 0; i < 20 && weit(f, p) > 0.3; i++) lauf(r, zu(f, p)); }
  for (let i = 0; i < 40 && untenDrin(f.y); i++) lauf(r, weit(f, drin(nach)) > 0.3 && !f.gang && Math.abs((f.x - drin(nach).x) * ROHRLOECHER[nach]!.nz + (f.z - drin(nach).z) * ROHRLOECHER[nach]!.nx) > 0.3 ? zu(f, drin(nach)) : heraus(nach));
}
test('aus dem Kleiderschrank in die Ecke vom Wohnzimmer, aus dem Schuhregal unter die Spüle oder in die Garage: Man sucht sich aus, wo man herauskommt', () => {
  for (const [von, nach] of [[0, 1], [0, 2], [4, 6], [4, 3], [4, 8]] as const) {
    const r = runde(1), f = r.welt.menschen[0]!;
    versetze(f, davor(von));
    for (let i = 0; i < 20 && !(imRohr(f.y) && !f.gang); i++) lauf(r, hinein(von));
    assert.ok(imRohr(f.y));
    r.schritt();
    assert.ok(f.verdeckt);
    durch(r, f, von, nach);
    assert.ok(!untenDrin(f.y), `${von} nach ${nach}: ${f.x} ${f.z}`);
    r.handeln(1, { art: 'laufen', ...E() });
    takte(r, TAKT);
    assert.ok(weit(f, davor(nach)) < 1.6, `${von} nach ${nach}: ${f.x} ${f.z}`);
    assert.deepEqual(gemeldet(r, 'durchgang').map((e) => [e.durchgang, e.rueck]), [[ROHRGAENGE[von]!.nr, false], [ROHRGAENGE[nach]!.nr, true]]);
  }
});

test('das Alien sieht darin niemanden und kommt nicht hinein; vor der Öffnung ist man wieder dran', () => {
  for (const [nr] of ROHRLOECHER.entries()) {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
    raeumeAus(r);
    versetze(f, drin(nr));
    handUeber(r, davor(nr));
    greife(r, davor(nr));
    takte(r, 2 * TAKT);
    schlage(r);
    takte(r, 2 * TAKT);
    assert.ok(imRohr(f.y) && f.liegt === 0 && f.zustand !== 'zappelt', `Öffnung ${nr}`);
    assert.equal(r.sichtFuer(0).menschen.length, 0);
    for (let i = 0; i < 20 && imRohr(f.y); i++) lauf(r, heraus(nr));
    takte(r, 6);
    r.welt.alien.griffPause = 0;
    handUeber(r, f);
    greife(r, f);
    takte(r, TAKT);
    assert.equal(f.zustand, 'zappelt', `vor Öffnung ${nr}`);
  }
});

test('horcht es, dröhnt das Blech: Es findet jeden, der sich darin bewegt, auch wer schleicht; wer stillsteht, ist sicher', () => {
  const horche = (jeTakt: (r: Runde, i: number) => void): number[] => {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
    raeumeAus(r);
    versetze(f, { x: 40, y: ROHREBENE, z: 23 });
    handUeber(r, { x: 40, z: 36 });
    r.welt.alien.horchPause = 0;
    assert.ok(r.handeln(0, { art: 'horchen' }));
    for (let i = 0; i < 3 * TAKT; i++) { jeTakt(r, i); r.schritt(); }
    return gemeldet(r, 'echo').map((e) => { assert.ok(e.unten && imRohr(e.y)); return e.mensch; });
  };
  const renne = (tempo: number) => (r: Runde, i: number): void => { r.handeln(1, { art: 'laufen', x: (i % 40 < 20 ? 1 : -1) * tempo, z: 0, springen: false }); };
  assert.deepEqual(horche(renne(1)), [0]);
  assert.ok(0.25 * MENSCH.tempo * ROHRWERTE.schnell < MENSCH.leise, 'das ist im Zimmer nicht zu hören');
  assert.deepEqual(horche(renne(0.25)), [0]);
  assert.deepEqual(horche(() => {}), []);
});

test('ein Bot findet den Weg durch die Rohre hinein, hindurch und heraus, wenn es der kürzeste ist', () => {
  const n = netz(), bretter = new Set(DURCHGAENGE.filter((d) => d.art !== 'rohrloch').map((d) => d.nr));
  const karte = sucheWege(n, { start: knotenBei(n, davor(3)), zu: bretter, gesperrt: new Set(), haende: [], lage: lagemacher()(runde(1).welt) });
  const weg = wegNach(karte, knotenBei(n, davor(5)));
  assert.deepEqual(weg.flatMap(({ kante }) => (kante.art === 'gang' ? [kante.gang] : [])), [ROHRGAENGE[3]!.nr, ROHRGAENGE[5]!.nr]);
  for (const [nr] of ROHRLOECHER.entries()) for (const p of [davor(nr), drin(nr)]) assert.ok(knotenBei(n, p, 1) >= 0 && Number.isFinite(karte.dauer[knotenBei(n, p, 1)]!), `Öffnung ${nr}`);
  // Und er läuft ihn auch. Wann er durch die Wand geht, entscheidet er selbst; hier zählt, dass er es tut und auf der anderen Seite wieder herauskommt.
  const spiel = (start: number, ab: Punkt3, kasten: number | null = 7): { r: Runde; f: Mensch; schritt: () => void } => {
    const r = runde(1, start), f = r.welt.menschen[0]!;
    for (const k of r.welt.kaesten) k.zustand = k.nr === kasten ? 'zu' : 'leer';
    r.welt.schluessel.noetig = 1;
    versetze(f, ab);
    r.setzeBot(1, true);
    return { r, f, schritt: () => { r.schritt(); if (weit(r.welt.alien.hand, f) < 14) handUeber(r, { x: f.x < 34 ? 60 : 8, z: 40 }); } };
  };
  let gegangen = 0;
  for (let start = 5; start < 13 && !gegangen; start++) {
    const { r, f, schritt } = spiel(start, davor(3), null);
    // Ein Werkzeug gleich hinter der anderen Öffnung: Dorthin ist es durchs Blech am kürzesten.
    for (const w of r.welt.werkzeuge) Object.assign(w, { ...davor(5), gesehen: true });
    for (let i = 0; i < 30 * TAKT && !imRohr(f.y); i++) schritt();
    if (!imRohr(f.y)) continue;
    const von = f.gang?.nr;
    for (let i = 0; i < 20 * TAKT && (imRohr(f.y) || f.gang); i++) { schritt(); if (f.gang) gegangen = f.gang.nr; }
    assert.ok(!untenDrin(f.y), `Runde ${start}: ${f.x} ${f.z}`);
    assert.notEqual(gegangen, von);
  }
  assert.ok(gegangen > 0);
  for (const ab of [{ x: 40, z: 23 }, { x: -0.6, z: 9 }, { x: 68.6, z: 12 }, drin(6)]) {
    const { f, schritt } = spiel(3, { x: ab.x, y: ROHREBENE, z: ab.z });
    for (let i = 0; i < 20 * TAKT && untenDrin(f.y); i++) schritt();
    assert.ok(!untenDrin(f.y), `ab ${ab.x} ${ab.z}: ${f.x} ${f.z}`);
  }
});

test('die Öffnung verlangt, dass man auf sie zuläuft: von innen wie von außen', () => {
  const l = ROHRLOECHER[1]!, vorn = { x: l.x + l.nx * 0.3, z: l.z + l.nz * 0.3 }, innen: Punkt = { x: l.x - l.nx * 0.4, z: l.z - l.nz * 0.4 };
  assert.equal(rohrVoraus(vorn, hinein(1), false), 1);
  assert.equal(rohrVoraus(vorn, heraus(1), false), null);
  assert.equal(rohrVoraus(innen, heraus(1), true), 1);
  assert.equal(rohrVoraus(innen, hinein(1), true), null);
  assert.equal(rohrVoraus(vorn, E(0, 0.2), false), null, 'ein Zucken am Stick zählt nicht');
  assert.ok(rohrBei(innen.x, innen.z).daneben < 1e-6);
  const f: Lauffigur = spiele({ ...vorn, y: 0 }, 1, () => hinein(1)).f;
  assert.ok(f.gang !== null && f.zustand === 'kriecht');
});

test('der kürzeste Weg zu einer Öffnung bleibt im Rohr, endet an ihr und ist von keiner Ecke aus länger als ein Umweg', () => {
  for (const { a, b } of ROHRE) for (const t of [0, 0.3, 0.5, 1]) for (const [nr, l] of ROHRLOECHER.entries()) {
    const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, { weg, laenge } = rohrweg(p, nr), stationen = [p, ...weg];
    // Hinter einem Stopfen: Dorthin gibt es keinen Weg, und zwar von überall in dieser Hälfte.
    if (laenge === Infinity) { assert.ok(ROHRLOECHER.some((_, n) => rohrweg(p, n).laenge < Infinity && !verbunden(n, nr))); continue; }
    assert.ok(ROHRLOECHER.every((_, n) => verbunden(n, nr) === rohrweg(p, n).laenge < Infinity));
    assert.ok(weit(weg.at(-1)!, l) < 1e-6);
    for (let i = 1; i < stationen.length; i++) for (const s of [0.25, 0.5, 0.75]) { const [u, v] = [stationen[i - 1]!, stationen[i]!]; assert.ok(rohrBei(u.x + (v.x - u.x) * s, u.z + (v.z - u.z) * s).daneben < 1e-6, `${nr} von ${p.x} ${p.z}`); }
    assert.ok(Math.abs(laenge - stationen.slice(1).reduce((s, q, i) => s + weit(q, stationen[i]!), 0)) < 1e-6);
    assert.ok(laenge >= weit(p, l) - 1e-9);
    // Dreiecksungleichung: Über eine andere Öffnung ist es nie kürzer.
    for (const [n, o] of ROHRLOECHER.entries()) assert.ok(laenge <= rohrweg(p, n).laenge + rohrweg(o, nr).laenge + 1e-6);
  }
});

test('an den Stopfen ist Schluss, von beiden Seiten, auch wer lange dagegen läuft; die Stellen liegen in der Mauer und nicht über einer Tür', () => {
  assert.deepEqual(STOPFEN.map((s) => s.womit).sort(), ['haushalt', 'technik']);
  for (const s of STOPFEN) {
    for (const seite of [-1, 1]) {
      const { f } = spiele({ x: s.x + seite * 4, z: s.z, y: ROHREBENE }, 3 * TAKT, () => E(-seite, 0));
      assert.ok(imRohr(f.y) && (f.x - s.x) * seite >= ROHRWERTE.stopfen - ROHRWERTE.halb - 1e-6, `${s.womit} von ${seite}: ${f.x}`);
      assert.ok((f.x - s.x) * seite < ROHRWERTE.stopfen + 0.1, 'bis dicht davor kommt man');
    }
    assert.ok(![...TUEREN, ...MAUSELOECHER].some((o) => o.achse === 'z' && Math.abs(s.z - MAUER.z) < 1 && s.x + ROHRWERTE.stopfen > o.von && s.x - ROHRWERTE.stopfen < o.bis), s.womit);
  }
});
