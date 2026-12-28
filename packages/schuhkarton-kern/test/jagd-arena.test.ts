import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AUSGAENGE, BODEN, DINGE, DINGMASS, DURCHGAENGE, FEST_GANZ as FEST, GLAESER, GLASMASS, HANDSPERREN, INNEN, KAESTEN, KASTENMASS, KLEINHAUS, LACHEN, LOCHHOEHE, MAUER, MAUERN, MAUSELOECHER, MOEBEL, OEFFNUNG, SCHNEE, STARTPLAETZE, STATIONEN, TIEFE, TUEREN,
  VERSTECKWEITE, WAENDE, WAND, aufFleck, dingBeine, dingFlaeche, dingPasst, dingUnter, drinnen, festmacher, flaecheUnter, gangDauer, gangOrt, freieSicht, handweg, handweite, imKleinhaus, inMauer, istFrei, istVerdeckt, kanteBei, kreisGegen,
  liegtUeber, obersteFlaeche, platzFuerDing, raumBei, unterkante, versteckBei,
} from '../src/jagd/arena.js';
import { lagemacher, netz, type Knoten } from '../src/jagd/bots/gemeinsam.js';
import { WEGE } from '../src/jagd/bots/werte.js';
import { AUSSENWAENDE, HINDERNISSE } from '../src/jagd/grund.js';
import { LOECHER, imTunnel, untenDrin } from '../src/jagd/tunnel.js';
import { vorDurchgang, vorKasten } from '../src/jagd/tun.js';
import type { DingStand, Flaeche, Hausstand, Punkt, Raum, Rechteck } from '../src/jagd/typen.js';
import { DURCHGANG, KANTE, MENSCH } from '../src/jagd/werte.js';
import { HAUS } from './jagd-hilfe.js';

const buecher = MOEBEL.find((m) => m.art === 'buecher')!;
/** So stehen die Dinge am Anfang. Jeder Test bekommt seine eigenen. */
const anfang = (): DingStand[] => DINGE.map((d) => ({ nr: d.nr, x: d.x, z: d.z, lage: 'steht', seit: 0, von: { x: d.x, z: d.z } }));
const ganz = (dinge = anfang()): Hausstand => ({ dinge, waende: WAENDE.map(() => 0) });
const ZIMMER: readonly Raum[] = ['wohnzimmer', 'kueche', 'schlafzimmer', 'werkstatt'];
/** Freier Abstand zweier Grundrisse; negativ = ineinander. Übereck zählt der größere, da steht nichts voreinander. */
const luecke = (a: Rechteck, b: Rechteck): number => Math.max(Math.abs(a.x - b.x) - (a.b + b.b) / 2, Math.abs(a.z - b.z) - (a.t + b.t) / 2);
const breit = 2 * MENSCH.radius;

test('Höhen: was unter und was über einem liegt', () => {
  assert.equal(flaecheUnter(buecher.x, buecher.z, 0, FEST)?.id, 'boden');
  assert.equal(flaecheUnter(buecher.x, buecher.z, 2, FEST)?.id, buecher.id);
  assert.equal(obersteFlaeche(buecher.x, buecher.z, FEST)?.y, buecher.y);
  const regal = MOEBEL.find((m) => m.art === 'riesenregal')!;
  assert.equal(obersteFlaeche(regal.x, regal.z, FEST)?.id, 'boden', 'Über Schränke hebt sich die Hand nicht.');
  assert.equal(flaecheUnter(24, 34, -0.5, FEST), null, 'unter dem Boden');
});

test('vier Zimmer des Alien, und das Haus der Menschen steht klein in einem davon', () => {
  const groesse = new Map<Raum, number>();
  let klein = 0;
  for (let x = 0; x <= INNEN.x1; x += 0.5) for (let z = 0; z <= INNEN.z1; z += 0.5) {
    const raum = raumBei(x, z);
    assert.ok(raum, `${x} ${z}`);
    groesse.set(raum, (groesse.get(raum) ?? 0) + 1);
    if (!imKleinhaus(x, z)) continue;
    klein++;
    assert.equal(raum, 'wohnzimmer');
  }
  assert.deepEqual([...groesse.keys()].sort(), [...ZIMMER].sort());
  for (const [raum, n] of groesse) assert.ok(n > 3 * klein, `${raum} ist zu klein gegen das Haus der Menschen.`);
  for (const [x, z] of [[-0.1, 5], [68.1, 5], [5, -0.1], [5, 46.1]] as const) assert.equal(raumBei(x, z), null);
});

test('alle beginnen im kleinen Haus; in jedem Zimmer stehen ein Glas und eine Stelle zum Reparieren nicht im Weg', () => {
  assert.equal(STARTPLAETZE.length, 3);
  for (const p of STARTPLAETZE) assert.ok(istFrei(p.x, p.y, p.z, HAUS) && imKleinhaus(p.x, p.z));
  for (const a of STARTPLAETZE) for (const b of STARTPLAETZE) assert.ok(a === b || Math.hypot(a.x - b.x, a.z - b.z) >= breit);
  assert.deepEqual(GLAESER.map((g) => raumBei(g.x, g.z)).sort(), [...ZIMMER].sort());
  for (const g of GLAESER) assert.ok(!imKleinhaus(g.x, g.z));
  for (const [spiel, p] of Object.entries(STATIONEN)) assert.ok(raumBei(p.x, p.z) && HANDSPERREN.every((f) => kreisGegen(p.x, p.z, 0.7, f) === null), spiel);
});

test('Mauern halten Blick und Hand auf, Türen nicht; ein Mauseloch ist nur für die Kleinen da', () => {
  for (const t of TUEREN) {
    const mitte = (t.von + t.bis) / 2, [a, b]: Punkt[] = t.achse === 'x' ? [{ x: MAUER.x - 4, z: mitte }, { x: MAUER.x + 4, z: mitte }] : [{ x: mitte, z: MAUER.z - 4 }, { x: mitte, z: MAUER.z + 4 }];
    assert.ok(freieSicht(a!, b!) && freieSicht(b!, a!));
    assert.ok(t.bis - t.von >= 6, 'breit genug für den ganzen Körper');
    for (const m of MAUERN) assert.equal(kreisGegen((a!.x + b!.x) / 2, (a!.z + b!.z) / 2, 2.5, m), null);
  }
  for (const l of MAUSELOECHER) {
    const mitte = (l.von + l.bis) / 2, bei = (quer: number): Punkt => (l.achse === 'x' ? { x: MAUER.x + quer, z: mitte } : { x: mitte, z: MAUER.z + quer });
    assert.ok(!freieSicht(bei(-3), bei(3)), 'Hindurch sieht das Alien nichts.');
    for (let q = -2; q <= 2; q += 0.1) { const p = bei(q); assert.ok(istFrei(p.x, 0, p.z, HAUS), `${l.achse} ${mitte} ${q}`); }
    assert.ok(inMauer(bei(0.5).x, bei(0.5).z) && !inMauer(bei(0.7).x, bei(0.7).z));
    assert.ok(istVerdeckt(bei(0).x, 0, bei(0).z, []));
  }
  assert.ok(LOCHHOEHE > MENSCH.hoehe);
});

test('die Hand findet von überall überallhin: geradeaus oder durch die nächsten Türen', () => {
  const stellen: Punkt[] = [];
  for (let x = 1.5; x < INNEN.x1; x += 5) for (let z = 1.5; z < INNEN.z1; z += 5) if (HANDSPERREN.every((f) => kreisGegen(x, z, 0.7, f) === null)) stellen.push({ x, z });
  for (const von of stellen) for (const nach of stellen) {
    let ort = von, weit = 0;
    for (let i = 0; i < 400 && Math.hypot(nach.x - ort.x, nach.z - ort.z) > 0.01; i++) {
      const h = handweg(ort, nach), d = Math.hypot(h.x - ort.x, h.z - ort.z), t = Math.min(1, 0.5 / d);
      const neu = { x: ort.x + (h.x - ort.x) * t, z: ort.z + (h.z - ort.z) * t };
      weit += Math.hypot(neu.x - ort.x, neu.z - ort.z);
      ort = neu;
    }
    assert.ok(Math.hypot(nach.x - ort.x, nach.z - ort.z) <= 0.01, `${von.x} ${von.z} nach ${nach.x} ${nach.z}: hängt bei ${ort.x} ${ort.z}`);
    assert.ok(weit < handweite(von, nach) * 1.25 + 4, `${von.x} ${von.z} nach ${nach.x} ${nach.z}: ${weit.toFixed(1)} statt ${handweite(von, nach).toFixed(1)}`);
  }
});

test('in jedem Ding ist man verdeckt, darauf und daneben nicht, und nur solange es steht; unter dem Boden immer', () => {
  const dinge = anfang();
  assert.deepEqual([...new Set(DINGE.map((d) => d.art))].sort(), Object.keys(DINGMASS).sort(), 'Jede Art kommt vor.');
  for (const d of dinge) {
    const f = dingFlaeche(d.nr, d), name = `${d.nr} ${DINGE[d.nr]!.art}`;
    assert.equal(versteckBei(d.x, 0, d.z, dinge), d, name);
    assert.ok(istFrei(d.x, 0, d.z, HAUS), `${name}: kein Platz darin`);
    if (DINGMASS[DINGE[d.nr]!.art].beine) {
      assert.ok(unterkante(f) >= MENSCH.hoehe, `${name}: zu niedrig zum Stehen`);
      assert.ok(istFrei(d.x, f.y, d.z, HAUS) && !istVerdeckt(d.x, f.y, d.z, dinge), `${name}: Oben steht man im Freien.`);
    }
    // Knapp daneben, aber nicht schon im nächsten.
    assert.notEqual(versteckBei(d.x + f.b / 2 + 0.05, 0, d.z, dinge), d, name);
    for (const lage of ['gehoben', 'fliegt', 'kaputt'] as const) {
      d.lage = lage;
      assert.equal(versteckBei(d.x, 0, d.z, dinge), null, `${name} ${lage}`);
    }
    d.lage = 'steht';
  }
  for (const m of MOEBEL) assert.ok(!istVerdeckt(m.x, m.y, m.z, dinge), m.id);
  assert.ok(istVerdeckt(24, -TIEFE, 34, dinge));
});

test('verstecken geht überall: Von jeder freien Stelle ist es nicht weit, auch zu Fuß nicht', () => {
  const flaechen = DINGE.map((d) => dingFlaeche(d.nr, d));
  for (let x = 0; x <= INNEN.x1; x += 0.25) for (let z = 0; z <= INNEN.z1; z += 0.25) {
    if (!istFrei(x, 0, z, HAUS)) continue;
    const weit = Math.min(...flaechen.map((f) => (f.rund ? Math.hypot(x - f.x, z - f.z) - f.b / 2 : Math.hypot(Math.max(0, Math.abs(x - f.x) - f.b / 2), Math.max(0, Math.abs(z - f.z) - f.t / 2)))));
    assert.ok(weit <= VERSTECKWEITE, `${x} ${z}: ${weit.toFixed(2)} m`);
  }
  // Dasselbe um Wände und Möbel herum gelaufen, bis hinein. Das Netz kennt nur acht Richtungen, darum ein Feld mehr.
  const { knoten } = netz(), lage = lagemacher()(ganz()), weg = knoten.map((k) => (lage.deckt[k.nr] && !lage.zu[k.nr] ? 0 : Infinity));
  let offen = knoten.filter((k) => weg[k.nr] === 0);
  while (offen.length) {
    const naechste = new Set<Knoten>();
    for (const n of offen) for (const e of n.kanten) {
      const k = knoten[e.nach]!, w = weg[n.nr]! + Math.hypot(k.x - n.x, k.z - n.z);
      // Gehen gilt in beide Richtungen, darum lässt es sich von den Verstecken aus rechnen.
      if (e.art !== 'gehen' || lage.zu[k.nr] || w >= weg[k.nr]! - 1e-9) continue;
      weg[k.nr] = w;
      naechste.add(k);
    }
    offen = [...naechste];
  }
  for (const k of knoten) if (k.y === 0 && drinnen(k) && !lage.zu[k.nr]) assert.ok(weg[k.nr]! <= VERSTECKWEITE + WEGE.raster, `${k.x} ${k.z}: ${weg[k.nr]!.toFixed(2)} m zu laufen`);
});

test('Möbel, Kästchen und Gläser: nicht ineinander, an die Wand gerückt oder mit Platz dahinter, und im kleinen Haus führt keins auf eine Wand', () => {
  const wand = [...WAENDE, ...MAUERN], garten: Flaeche[] = [...AUSSENWAENDE, ...HINDERNISSE], steht = FEST.filter((f) => f !== BODEN && !wand.includes(f) && !garten.includes(f) && !f.id.startsWith('sturz'));
  assert.equal(steht.length, MOEBEL.length + KAESTEN.length + GLAESER.length);
  for (const a of steht) {
    // Lehne und Sofa gehören zusammen und stehen aneinander, die Lampenstange steckt in ihrem Fuß.
    for (const b of steht) if (a !== b && !(a.id.startsWith('moebel') && b.id.startsWith('moebel') && (Math.abs(luecke(a, b)) < 1e-9 || [a, b].some((f) => (f as { art?: string }).art === 'lampenstange')))) assert.ok(luecke(a, b) >= breit, `${a.id} und ${b.id}: ${luecke(a, b)}`);
    for (const w of wand) { const l = luecke(a, w); assert.ok(l > -1e-9 && (l < 0.35 || l >= breit), `${a.id} und ${w.id}: ${l}`); }
    for (const l of [a.x - a.b / 2 - INNEN.x0, INNEN.x1 - a.x - a.b / 2, a.z - a.t / 2 - INNEN.z0, INNEN.z1 - a.z - a.t / 2]) assert.ok(l > -1e-9 && (l < 0.35 || l >= breit), `${a.id} am Rand: ${l}`);
  }
  for (const m of MOEBEL) if (imKleinhaus(m.x, m.z)) assert.ok(m.y + KANTE.hoehe <= WAND.hoehe + 1e-9, `${m.id} ist eine Treppe auf die Wand`);
  for (const [art, m] of Object.entries(DINGMASS)) assert.ok(m.h + KANTE.hoehe <= WAND.hoehe + 1e-9, `${art} ist eine Treppe auf die Wand`);
  assert.ok(GLASMASS.hoehe + KANTE.hoehe > WAND.hoehe && GLASMASS.hoehe + KANTE.arme <= WAND.hoehe, 'Vom Glasdeckel aus reichen die Arme nicht hinauf.');
  for (const g of GLAESER) for (const w of WAENDE) assert.ok(luecke({ x: g.x, z: g.z, b: 2 * GLASMASS.radius, t: 2 * GLASMASS.radius }, w) > 2, 'und vom Deckel springt niemand auf das kleine Haus');
});

test('zu Beginn steht kein Ding in etwas anderem, und jedes dort, wo das Alien es auch hinstellen dürfte', () => {
  const dinge = anfang();
  for (const d of dinge) {
    const f = dingFlaeche(d.nr, d), name = `${d.nr} ${DINGE[d.nr]!.art}`;
    for (const k of FEST) if (k !== BODEN) assert.ok(luecke(f, k) > 0, `${name} und ${k.id}`);
    for (const e of dinge) if (e !== d) assert.ok(luecke(f, dingFlaeche(e.nr, e)) > 0, `${name} und ${e.nr}`);
    assert.ok(dingPasst(d.nr, d, dinge), name);
  }
});

test('ein Ding findet immer den nächsten freien Platz, nie auf etwas und nie vor einem Durchgang', () => {
  const dinge = anfang();
  const nr0 = (art: string): number => DINGE.find((d) => d.art === art)!.nr;
  for (const nr of ['tisch', 'busch', 'karton', 'bett'].map(nr0)) for (const ort of [{ x: MOEBEL[8]!.x, z: MOEBEL[8]!.z }, GLAESER[0]!, KAESTEN[4]!, DURCHGAENGE[2]!.a, { x: 0, z: 0 }, { x: KLEINHAUS.x1, z: 40 }, { x: MAUER.x - 1, z: 3.6 }, { x: 24, z: 32 }]) {
    dinge[nr]!.lage = 'gehoben';
    const p = platzFuerDing(nr, ort, dinge);
    assert.ok(p && dingPasst(nr, p, dinge), `${DINGE[nr]!.art} bei ${ort.x} ${ort.z}`);
    const f = dingFlaeche(nr, p);
    for (const k of FEST) if (k !== BODEN) assert.ok(luecke(f, k) > 0, k.id);
    for (const d of DURCHGAENGE) if (!d.hinaus || d.a.y === 0) assert.ok(!liegtUeber(f, d.a.x, d.a.z), `vor ${d.art}`);
    dinge[nr]!.lage = 'steht';
  }
  // Nichts landet auf Leuten, die stelleAb freihalten will.
  const ort = { x: 28, z: 16 }, frei = platzFuerDing(nr0('tisch'), ort, dinge)!;
  assert.deepEqual(frei, ort);
  for (const art of ['tisch', 'karton'] as const) assert.ok(!dingPasst(nr0(art), ort, dinge, [ort]) && dingPasst(nr0(art), ort, dinge, [{ x: ort.x, z: ort.z + 4 }]), art);
});

test('unter dem Finger: Das nächste Ding zählt, auch knapp daneben, aber nur, wenn es steht', () => {
  const dinge = anfang(), hocker = DINGE.find((d) => d.art === 'hocker')!, rand = hocker.x + DINGMASS.hocker.b / 2;
  assert.equal(dingUnter(hocker.x, hocker.z, dinge)?.nr, hocker.nr);
  assert.equal(dingUnter(rand + 0.3, hocker.z, dinge), null);
  assert.equal(dingUnter(rand + 0.3, hocker.z, dinge, 0.35)?.nr, hocker.nr);
  dinge[hocker.nr]!.lage = 'gehoben';
  assert.equal(dingUnter(hocker.x, hocker.z, dinge), null);
});

test('das Haus zum Anstoßen: Nur Dinge auf Beinen kommen dazu, und die Liste ist dieselbe, bis sich etwas bewegt oder kaputtgeht', () => {
  const fest = festmacher(), dinge = anfang(), stand = ganz(dinge), vorher = fest(stand), mitBeinen = DINGE.filter((d) => DINGMASS[d.art].beine);
  assert.equal(vorher.length, FEST.length + 5 * mitBeinen.length);
  assert.equal(fest(ganz()), vorher);
  dinge.find((d) => d.nr === mitBeinen[0]!.nr)!.lage = 'gehoben';
  assert.equal(fest(stand).length, vorher.length - 5, 'Wer ihn trägt, nimmt Platte und Beine mit.');
  assert.equal(fest({ dinge, waende: WAENDE.map((_, i) => (i === 3 ? 12 : 0)) }).length, vorher.length - 6, 'Eine Wand in Trümmern stößt niemanden.');
  for (const d of mitBeinen) for (const b of dingBeine(d.nr, d)) assert.ok(liegtUeber(dingFlaeche(d.nr, d), b.x, b.z) && b.y === unterkante(dingFlaeche(d.nr, d)), b.id);
});

test('Öffnungen des kleinen Hauses: breit genug für zwei, und davor steht nichts; die Wände dazwischen sind in Stücken', () => {
  for (const [name, o] of Object.entries(OEFFNUNG)) {
    assert.ok(o.bis - o.von >= 2 * breit - 1e-9, name);
    const mitte = (o.von + o.bis) / 2;
    for (let q = -1; q <= 1; q += 0.2) assert.ok(o.achse === 'x' ? istFrei(o.bei + q, 0, mitte, HAUS) : istFrei(mitte, 0, o.bei + q, HAUS), `${name} ${q}`);
  }
  for (const w of WAENDE) assert.ok(Math.max(w.b, w.t) < 4 && Math.max(w.b, w.t) > 0.5, `${w.id}: ${Math.max(w.b, w.t)}`);
});

test('Durchgänge: beide Enden frei; die Bretter führen hinunter, die anderen in den Garten, in jedem Zimmer einer', () => {
  const loecher = DURCHGAENGE.filter((d) => !d.hinaus), hinaus = DURCHGAENGE.filter((d) => d.hinaus);
  assert.deepEqual(DURCHGAENGE.map((d) => d.nr), DURCHGAENGE.map((_, i) => i));
  assert.deepEqual(DURCHGAENGE.map((d) => d.art), [...LOECHER.map(() => 'brett'), 'klappe', 'fenster', 'luke', 'gitter']);
  assert.deepEqual(AUSGAENGE, hinaus);
  for (const d of DURCHGAENGE) {
    assert.ok(istFrei(d.a.x, d.a.y, d.a.z, HAUS) && flaecheUnter(d.a.x, d.a.z, d.a.y, HAUS)?.y === d.a.y, `${d.art} ${d.nr}: Anfang`);
    assert.equal(gangDauer(d), DURCHGANG.dauer[d.art]);
    if (!d.hinaus) { assert.deepEqual(d.b, { x: d.a.x, y: -TIEFE, z: d.a.z }); continue; }
    assert.equal(raumBei(d.b.x, d.b.z), null, `${d.art} endet im Haus`);
    assert.ok(istFrei(d.b.x, d.b.y, d.b.z, HAUS) && !drinnen(d.b), `${d.art}: Ende`);
  }
  assert.equal(loecher.filter((d) => imKleinhaus(d.a.x, d.a.z)).length, 2, 'Zwei beginnen im kleinen Haus: Die Haustür allein lässt sich bewachen.');
  assert.deepEqual(hinaus.map((d) => raumBei(d.a.x, d.a.z)).sort(), [...ZIMMER].sort());
  // Weit genug auseinander, dass das Alien nie zwei zugleich im Licht hat: Entweder steht eine Mauer dazwischen, oder es ist zu weit.
  for (const a of hinaus) for (const b of hinaus) if (a !== b) assert.ok(Math.hypot(a.a.x - b.a.x, a.a.z - b.a.z) > 10 || !freieSicht(a.a, b.a), `${a.art} und ${b.art}`);
});

test('der Weg durch einen Durchgang: von da, wo er steht, bis genau ans andere Ende, ohne Sprung, unten bleibt der Kopf unter dem Boden', () => {
  for (const d of DURCHGAENGE) for (const rueck of d.hinaus ? [false] : [false, true]) {
    const dauer = gangDauer(d), [ein, aus] = rueck ? [d.b, d.a] : [d.a, d.b], von = { x: ein.x + 0.3, y: ein.y, z: ein.z - 0.2 };
    const bei = (t: number): ReturnType<typeof gangOrt> => gangOrt({ nr: d.nr, rueck, von, rest: dauer * (1 - t), dauer });
    let vor = bei(0), tief = 0;
    assert.ok(Math.hypot(vor.x - von.x, vor.y - von.y, vor.z - von.z) < 1e-9, d.art);
    for (let t = 0.01; t <= 1.0001; t += 0.01) {
      const p = bei(Math.min(1, t)), weit = Math.hypot(aus.x - ein.x, aus.z - ein.z) + 2 * TIEFE + 1;
      assert.ok(Math.hypot(p.x - vor.x, p.y - vor.y, p.z - vor.z) < weit * 0.12, `${d.art} springt bei ${t}`);
      tief = Math.min(tief, p.y);
      vor = p;
    }
    assert.ok(Math.hypot(vor.x - aus.x, vor.y - aus.y, vor.z - aus.z) < 1e-9, d.art);
    assert.equal(tief, d.unten ? -TIEFE : 0);
  }
  assert.ok(TIEFE > MENSCH.hoehe);
});

test('Kanten: nur vor der Figur, nur in Reichweite, nur mit Platz oben', () => {
  const klotz: Flaeche = { id: 'klotz', x: 24.5, z: 33.6, b: 1, t: 1, y: 1.5, dicke: 1.5 };
  const vor = { x: 23.7, z: 33.6 }, fest = [BODEN, klotz];
  assert.equal(kanteBei(vor, { x: 1, z: 0 }, 1, 1.6, fest)?.y, 1.5);
  assert.equal(kanteBei(vor, { x: -1, z: 0 }, 1, 1.6, fest), null, 'schaut weg');
  assert.equal(kanteBei(vor, { x: 1, z: 0 }, 1, 1.4, fest), null, 'zu hoch');
  assert.equal(kanteBei({ x: 23.3, z: 33.6 }, { x: 1, z: 0 }, 1, 1.6, fest), null, 'zu weit weg');
  assert.equal(kanteBei(vor, { x: 1, z: 0 }, 1, 1.6, [...fest, { ...klotz, id: 'deckel', y: 2.2, dicke: 0.2, b: 2 }]), null, 'kein Platz für den Kopf');
});

test('Schnee und Farbe liegen im Haus, wo man auch laufen kann, und nicht ineinander', () => {
  const flecken = [...SCHNEE, ...LACHEN];
  assert.deepEqual(LACHEN.map((l) => l.farbe), [1, 2, 3], '0 heißt sauber');
  for (const f of flecken) {
    assert.ok(aufFleck(f, f.x, f.z) && !aufFleck(f, f.x + f.rx + 0.01, f.z) && raumBei(f.x, f.z) !== null && !imKleinhaus(f.x, f.z));
    let frei = 0, alle = 0;
    for (let x = f.x - f.rx; x <= f.x + f.rx; x += 0.25) for (let z = f.z - f.rz; z <= f.z + f.rz; z += 0.25) if (aufFleck(f, x, z)) { alle++; if (istFrei(x, 0, z, HAUS)) frei++; }
    assert.ok(frei > alle * 0.45, `${f.x} ${f.z}: nur ${frei} von ${alle}`);
  }
  for (const l of LACHEN) for (const s of SCHNEE) assert.ok(!aufFleck(s, l.x, l.z));
});

test('das Wegenetz verbindet alles: jede Bodenstelle, jedes Kästchen und jeden Durchgang, auch zwischen den Tischbeinen', () => {
  const { knoten } = netz(), lage = lagemacher()(ganz());
  const erster = knoten.find((k) => k.y === 0 && Math.hypot(k.x - STARTPLAETZE[0]!.x, k.z - STARTPLAETZE[0]!.z) < 0.5)!;
  const gesehen = new Set<number>([erster.nr]), offen = [erster.nr];
  // Zu Fuß und im Sprung, ohne die Tunnel: Die sind eine Abkürzung und nie der einzige Weg.
  while (offen.length) for (const k of knoten[offen.pop()!]!.kanten) if (k.art !== 'gang' && !lage.zu[k.nach] && !gesehen.has(k.nach)) { gesehen.add(k.nach); offen.push(k.nach); }
  for (const k of knoten) if (k.y === 0 && drinnen(k) && !lage.zu[k.nr]) assert.ok(gesehen.has(k.nr), `${k.x} ${k.z} ist abgeschnitten`);
  assert.ok([...gesehen].every((nr) => drinnen(knoten[nr]!)), 'In den Garten geht es nur durch einen Ausgang.');
  const da = knoten.filter((k) => gesehen.has(k.nr)).map((k) => ({ ...k, amBoden: true }));
  for (const { nr } of KAESTEN) assert.ok(da.some((k) => k.y === 0 && vorKasten(k) === nr), `Kästchen ${nr}`);
  for (const d of DURCHGAENGE) assert.ok(da.some((k) => { const v = vorDurchgang(k); return v?.nr === d.nr && !v.rueck; }), `${d.art} ${d.nr}`);
  for (const k of knoten) {
    if (untenDrin(k.y)) { assert.ok(k.y === -TIEFE && imTunnel(k.x, k.z)); continue; }
    assert.ok(istFrei(k.x, k.y, k.z, FEST) && FEST.some((f) => f.y === k.y && liegtUeber(f, k.x, k.z)));
    assert.ok([...WAENDE, ...MAUERN, ...AUSSENWAENDE].every((w) => kreisGegen(k.x, k.z, MENSCH.radius, w) === null));
  }
});

test('Kästchen: übers ganze Haus verteilt und keines unter einem Ding', () => {
  for (const k of KAESTEN) {
    for (const d of DINGE) assert.ok(luecke(dingFlaeche(d.nr, d), { x: k.x, z: k.z, b: KASTENMASS.b, t: KASTENMASS.t }) > 0);
    for (const e of KAESTEN) if (e !== k) assert.ok(Math.hypot(e.x - k.x, e.z - k.z) > 6, `${k.nr} und ${e.nr}`);
  }
  for (const raum of ZIMMER) assert.ok(KAESTEN.filter((k) => raumBei(k.x, k.z) === raum && !imKleinhaus(k.x, k.z)).length >= 2, raum);
});
