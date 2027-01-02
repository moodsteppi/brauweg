import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  WURMLOCH,
  AUSGAENGE, WAFFE_FUER, BAD, BOEDEN, inWand, BODEN, RAUMSCHIFF, RUMPF, RUTSCHBAHN, RUTSCHE, VORRATSSCHRANK, DINGE, DINGMASS, DURCHGAENGE, FEST, FLIEGERWEG, GRABUNG, MASCHINENTEILE, STREICHE, autoFlaeche, HANDSPERREN, HOCHPLATTEN, INNEN, KAESTEN, KARTON, KARTONSACHEN, KARTONWAENDE, KARTONWEGE, KASTENMASS, LACHEN, LEITER, LOCHHOEHE, MAUER, MAUERN, MAUSELOECHER, MOEBEL, PAPPE, SCHNEE, STARTLOCH, STARTPLAETZE, STATIONEN, STEIGWEG, TIEFE, TUEREN,
  SCHRANK, VERSTECKWEITE, amHohenVorbei, ankunft, bisKarton, imIrrgang, imSchrank, aufFleck, dingBeine, dingFlaeche, dingPasst, dingUnter, drinnen, festmacher, flaecheUnter, gangDauer, gangHaltung, gangOrt, springtAb, freieSicht, imKarton, inMauer, istFrei, istVerdeckt, istWildweg, kanteBei, kreisGegen,
  liegtUeber, obersteFlaeche, platzFuerDing, raumBei, unterkante, versteckBei,
} from '../src/jagd/arena.js';
import { imWasser as imBecken, ueberWasser } from '../src/jagd/beckenleben.js';
import { BETTSTUECKE } from '../src/jagd/bett.js';
import { lagemacher, netz, type Knoten } from '../src/jagd/bots/gemeinsam.js';
import { WEGE } from '../src/jagd/bots/werte.js';
import { imGlashaus } from '../src/jagd/biosphaere.js';
import { imGang } from '../src/jagd/deckung.js';
import { ortIn, richtungIn, winkelIn } from '../src/jagd/garagenplan.js';
import { AUSSENWAENDE, GARAGE, GARAGENTOR, GRUND, HINDERNISSE, bereichBei, imBad, imHeizraum, imTerrarienraum, inGarage, vorDerWand } from '../src/jagd/grund.js';
import { PLANETARIUM, TERRARIENRAUM } from '../src/jagd/terrarienraum.js';
import { AUSLASSROHR, BADTEILE } from '../src/jagd/badmoebel.js';
import { ROHREBENE, ROHRLOECHER, imRohr, passtInsRohr } from '../src/jagd/rohre.js';
import { LOECHER, imTunnel, untenDrin } from '../src/jagd/tunnel.js';
import { imWildgarten } from '../src/jagd/wildgarten.js';
import { OHNE_KNOPF, vorDurchgang, vorKasten } from '../src/jagd/tun.js';
import type { DingStand, Flaeche, Gang, Hausstand, Punkt, Raum, Rechteck } from '../src/jagd/typen.js';
import { DT, DURCHGANG, KANTE, MENSCH, SPIELE } from '../src/jagd/werte.js';
import { E, HAUS, spiele } from './jagd-hilfe.js';

const buecher = MOEBEL.find((m) => m.art === 'buecher' && unterkante(m) === 0)!;
/** So stehen die Dinge am Anfang. Jeder Test bekommt seine eigenen. */
const anfang = (): DingStand[] => DINGE.map((d) => ({ nr: d.nr, x: d.x, z: d.z, lage: 'steht', seit: 0, von: { x: d.x, z: d.z } }));
const ganz = (dinge = anfang()): Hausstand => ({ dinge });
const ZIMMER: readonly Raum[] = ['wohnzimmer', 'kueche', 'schlafzimmer', 'flur'];
/** Was in der Garage zum Raumschiff und zur Rutsche gehört. Dafür gibt es weiter unten eigene Prüfungen. */
const inDerGarage = (f: Flaeche): boolean => ['raumschiff', 'rutsche', 'garagentreppe', 'kaefig', 'flugbrett', 'steigrohr', 'steigbrett', 'eimerbrett', 'eimerrohr'].some((art) => f.id.startsWith(art));
/** Freier Abstand zweier Grundrisse; negativ = ineinander. Übereck zählt der größere, da steht nichts voreinander. */
const luecke = (a: Rechteck, b: Rechteck): number => Math.max(Math.abs(a.x - b.x) - (a.b + b.b) / 2, Math.abs(a.z - b.z) - (a.t + b.t) / 2);
const breit = 2 * MENSCH.radius;
/** Hängt es so hoch, dass etwas dieser Höhe darunterpasst? */
const darueber = (f: Flaeche, h: number): boolean => unterkante(f) >= h;

test('Höhen: was unter und was über einem liegt', () => {
  assert.equal(flaecheUnter(buecher.x, buecher.z, 0, FEST)?.id, 'boden');
  assert.equal(flaecheUnter(buecher.x, buecher.z, 2, FEST)?.id, buecher.id);
  assert.equal(obersteFlaeche(buecher.x, buecher.z, FEST)?.y, buecher.y);
  const regal = MOEBEL.find((m) => m.art === 'riesenregal')!;
  assert.equal(obersteFlaeche(regal.x, regal.z, FEST)?.id, 'boden', 'Über Schränke hebt sich die Hand nicht.');
  assert.equal(flaecheUnter(24, 34, -0.5, FEST), null, 'unter dem Boden');
});

test('vier Zimmer des Alien, und der Schuhkarton steht klein in einem davon', () => {
  const groesse = new Map<Raum, number>();
  let klein = 0;
  for (let x = 0; x <= INNEN.x1; x += 0.5) for (let z = 0; z <= INNEN.z1; z += 0.5) {
    const raum = raumBei(x, z);
    assert.ok(raum, `${x} ${z}`);
    groesse.set(raum, (groesse.get(raum) ?? 0) + 1);
    if (!imKarton({ x, y: 0, z })) continue;
    klein++;
    assert.equal(raum, 'wohnzimmer');
  }
  assert.deepEqual([...groesse.keys()].sort(), [...ZIMMER].sort());
  for (const [raum, n] of groesse) assert.ok(n > 3 * klein, `${raum} ist zu klein gegen den Karton.`);
  for (const [x, z] of [[-0.1, 5], [68.1, 5], [5, -0.1], [2, 46.1]] as const) assert.equal(raumBei(x, z), null);
});

test('alle beginnen im Schuhkarton; in jedem Zimmer gibt es etwas zu reparieren, und keine Stelle dafür ist im Weg', () => {
  assert.equal(STARTPLAETZE.length, 6);
  for (const p of STARTPLAETZE) assert.ok(istFrei(p.x, p.y, p.z, HAUS) && imKarton(p));
  for (const a of STARTPLAETZE) for (const b of STARTPLAETZE) assert.ok(a === b || Math.hypot(a.x - b.x, a.z - b.z) >= breit);
  assert.deepEqual([...new Set(SPIELE.map((s) => raumBei(STATIONEN[s].x, STATIONEN[s].z)))].sort(), [...ZIMMER, 'garage', 'badezimmer', 'terrarien'].sort());
  for (const [spiel, p] of Object.entries(STATIONEN)) {
    // Den gegrabenen Gang macht es vom Garten aus zu.
    assert.ok((raumBei(p.x, p.z) || spiel === WAFFE_FUER.grabung) && HANDSPERREN.every((f) => kreisGegen(p.x, p.z, 0.7, f) === null), spiel);
  }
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

test('die Hand hält nie in einer Mauer oder einem hohen Schrank, und wo Platz ist, genau dort, wohin der Finger zeigt', () => {
  const frei = (p: Punkt): boolean => HANDSPERREN.every((f) => kreisGegen(p.x, p.z, 0.25, f) === null);
  let genau = 0;
  for (let x = 0.5; x < INNEN.x1; x += 1) for (let z = 0.5; z < INNEN.z1; z += 1) {
    const p = amHohenVorbei({ x, z });
    assert.ok(frei(p), `${x} ${z}: hält bei ${p.x} ${p.z}`);
    if (p.x === x && p.z === z) genau++;
  }
  assert.ok(genau > 2000, `nur ${genau} Stellen genau getroffen`);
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
  for (let x = 0; x <= INNEN.x1; x += 0.25) for (let z = 0; z <= GARAGE.z1; z += 0.25) {
    // Im Wildgarten versteckt man sich im Grünen (jagd-wildgarten).
    if (!drinnen({ x, z }) || imWildgarten({ x, z })) continue;
    // Hinter den Möbeln, im Kleiderschrank und unter dem Bett ist man schon gedeckt, und hinaus geht es dort nur an wenigen Stellen. Durchs Glas vom Terrarium greift niemand.
    // Und im Aquarium schwimmt man davon.
    if (ueberWasser({ x, z }) || !istFrei(x, 0, z, HAUS) || imIrrgang({ x, z }) || imGang({ x, z }) || imGlashaus({ x, z })) continue;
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
  for (const k of knoten) if (k.y === 0 && drinnen(k) && !imWildgarten(k) && !imKarton(k) && !imIrrgang(k) && !imGang(k) && !imGlashaus(k) && !ueberWasser(k) && !lage.zu[k.nr]) assert.ok(weg[k.nr]! <= VERSTECKWEITE + WEGE.raster, `${k.x} ${k.z}: ${weg[k.nr]!.toFixed(2)} m zu laufen`);
});

test('Möbel und Kästchen: nicht ineinander, an die Wand gerückt oder mit Platz dahinter', () => {
  // Die Fächer im Kleiderschrank und unter dem Bett sind eng: Neben dem Kästchen darin ist so wenig Platz wie an einer Wand.
  // Was unter dem Bett steht, prüft jagd-bett.test.ts.
  const unterm = new Set<string>(BETTSTUECKE.map((b) => b.art)), fach = MOEBEL.filter((m) => (m.y === SCHRANK.innen && imSchrank(m)) || unterm.has(m.art)), wand = [...KARTONWAENDE, ...MAUERN], garten: Flaeche[] = [...AUSSENWAENDE, ...HINDERNISSE], bad: Flaeche[] = [...BADTEILE, AUSLASSROHR], steht = FEST.filter((f) => !BOEDEN.has(f) && !bad.includes(f) && !inDerGarage(f) && !MASCHINENTEILE.includes(f) && !wand.includes(f) && !garten.includes(f) && !f.id.startsWith('sturz') && !f.id.startsWith('bio-') && !f.id.startsWith('aquarium-') && f.id !== 'spacarium' && !ueberWasser(f) && !imWildgarten(f));
  // Das eine mehr ist das Pult mit dem Knopf für das Garagendach.
  assert.equal(steht.length, MOEBEL.length + HOCHPLATTEN.length + KAESTEN.filter((k) => !imWildgarten(k) && !ueberWasser(k)).length + 1);
  // Für das Bad und das Aquarium gibt es eigene Prüfungen (jagd-badezimmer.test.ts, jagd-aquarium.test.ts).
  // Oben auf einem Möbel: ganz auf seiner Fläche und mit Platz zum nächsten.
  const oben = steht.filter((f) => unterkante(f) > 0 && !HOCHPLATTEN.includes(f as (typeof HOCHPLATTEN)[number]) && !fach.includes(f as (typeof fach)[number]) && (f as { art?: string }).art !== 'riesenbett');
  assert.ok(oben.length >= 7);
  for (const a of oben) {
    const t = a.rund ? a.b : a.t;
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) assert.ok(Math.abs((flaecheUnter(a.x + (i * a.b) / 2, a.z + (j * t) / 2, unterkante(a) + 0.01, FEST)?.y ?? 0) - unterkante(a)) < 1e-6, `${a.id} ragt über den Rand`);
    // Zwischen den drei kleinen Welten ist nur ein Spalt Luft, in den niemand hineinpasst.
    const welt = (f: Flaeche): boolean => (f as { art?: string }).art === 'becken';
    for (const b of oben) if (a !== b) assert.ok(luecke(a, b) >= breit || (welt(a) && welt(b) && luecke(a, b) > 0.2 && luecke(a, b) < 0.35), `${a.id} und ${b.id}`);
  }
  const engerKasten = (f: Flaeche): boolean => KAESTEN.some((k) => f.id === `kasten-${k.nr}` && imIrrgang(k));
  for (const a of steht.filter((f) => unterkante(f) === 0)) {
    // Lehne und Sofa gehören zusammen und stehen aneinander, die Lampenstange steckt in ihrem Fuß.
    if (engerKasten(a)) { for (const w of fach) { const l = luecke(a, w); assert.ok(l > 0.2 && (l < 0.35 || l >= breit), `${a.id} und ${w.id}: ${l}`); } continue; }
    if (fach.includes(a as (typeof fach)[number])) continue;
    for (const b of steht) if (a !== b && unterkante(b) === 0 && !engerKasten(b) && !(a.id.startsWith('moebel') && b.id.startsWith('moebel') && (Math.abs(luecke(a, b)) < 1e-9 || [a, b].some((f) => (f as { art?: string }).art === 'lampenstange')))) assert.ok(luecke(a, b) >= breit, `${a.id} und ${b.id}: ${luecke(a, b)}`);
    for (const w of wand) { const l = luecke(a, w); assert.ok(l > -1e-9 && (l < 0.35 || l >= breit), `${a.id} und ${w.id}: ${l}`); }
    const r = inGarage(a) ? GARAGE : imBad(a) ? BAD : imTerrarienraum(a) ? TERRARIENRAUM : INNEN;
    for (const l of [a.x - a.b / 2 - r.x0, r.x1 - a.x - a.b / 2, a.z - a.t / 2 - r.z0, r.z1 - a.z - a.t / 2]) assert.ok(l > -1e-9 && (l < 0.35 || l >= breit), `${a.id} am Rand: ${l}`);
  }
  // Der Tisch mit dem Planeten steht auf einem Fuß in der Mitte; hinauf geht es über die Bücher davor (jagd-planet.test.ts).
  // Die Regalbretter, die Fensterbank und das Brett im Flur hängen an der Wand, das Rutschbrett liegt auf, und die Werkbank steht hinten an der Wand.
  // Die beiden Tische der Terrarien lehnen an der Wand und haben hinten keine (terrarienraum.ts); das Brett vor dem Schlupfloch hängt am Tisch.
  for (const p of HOCHPLATTEN) if (!['momotisch', 'beckentisch', 'schlupfbrett', 'planettisch', 'tischtuch', 'rueckenlehne', 'regalbrett', 'rutschbrett', 'fensterbank', 'fensterbrett'].includes(p.art)) assert.equal(MOEBEL.filter((m) => m.griffig && m.y === p.y && Math.abs(Math.abs(m.x - p.x) - p.b / 2) < 1e-9 && Math.abs(Math.abs(m.z - p.z) - p.t / 2) < 1e-9).length, p.art === 'werkbank' ? 2 : 4, `${p.art}: an jeder Ecke ein Bein, an dem es außen hinaufgeht`);
});

test('die Maschinen der Sabotagen: Sie stehen frei, man kommt überall vorbei, und vor jeder ist Platz', () => {
  const auto = autoFlaeche([]), wrack = autoFlaeche([{ nr: 0, stufe: 'vorbei' }]), sonst = FEST.filter((f) => !BOEDEN.has(f) && !MASCHINENTEILE.includes(f));
  assert.deepEqual([auto.length, wrack.length, autoFlaeche([{ nr: 0, stufe: 'laeuft' }]).length], [1, 1, 0], 'Unterwegs stößt es niemanden.');
  for (const a of [...MASCHINENTEILE, ...auto]) for (const f of sonst) {
    if (darueber(f, a.y)) continue;
    const l = luecke(a, f);
    assert.ok(l >= breit, `${a.id} und ${f.id}: ${l}`);
  }
  assert.ok(wrack.every((w) => sonst.every((f) => f.id.startsWith('mauer') || f.id.startsWith('aussen') || darueber(f, w.y) || luecke(w, f) >= breit)), 'Auch am Schalter liegt es niemandem im Weg.');
  for (const s of STREICHE) assert.ok(istFrei(s.x, s.y, s.z, [...FEST, ...auto]), `${s.nr}: Hier steht man.`);
});

test('zu Beginn steht kein Ding in etwas anderem, und jedes dort, wo das Alien es auch hinstellen dürfte', () => {
  const dinge = anfang();
  for (const d of dinge) {
    const f = dingFlaeche(d.nr, d), name = `${d.nr} ${DINGE[d.nr]!.art}`;
    for (const k of FEST) if (!BOEDEN.has(k) && !darueber(k, f.y)) assert.ok(luecke(f, k) > 0, `${name} und ${k.id}`);
    for (const e of dinge) if (e !== d) assert.ok(luecke(f, dingFlaeche(e.nr, e)) > 0, `${name} und ${e.nr}`);
    assert.ok(dingPasst(d.nr, d, dinge), name);
  }
});

test('ein Ding findet immer den nächsten freien Platz, nie auf etwas und nie vor einem Durchgang', () => {
  const dinge = anfang();
  const nr0 = (art: string): number => DINGE.find((d) => d.art === art)!.nr;
  for (const nr of ['bank', 'busch', 'karton', 'tablett'].map(nr0)) for (const ort of [{ x: MOEBEL[8]!.x, z: MOEBEL[8]!.z }, STARTPLAETZE[0]!, KAESTEN[4]!, DURCHGAENGE[2]!.a, { x: 0, z: 0 }, { x: KARTON.x1, z: 40 }, { x: MAUER.x - 1, z: 3.6 }, { x: 24, z: 32 }]) {
    dinge[nr]!.lage = 'gehoben';
    const p = platzFuerDing(nr, ort, dinge);
    assert.ok(p && dingPasst(nr, p, dinge), `${DINGE[nr]!.art} bei ${ort.x} ${ort.z}`);
    const f = dingFlaeche(nr, p);
    for (const k of FEST) if (!BOEDEN.has(k) && !darueber(k, f.y)) assert.ok(luecke(f, k) > 0, k.id);
    for (const d of DURCHGAENGE) if (!d.hinaus || d.a.y === 0) assert.ok(!liegtUeber(f, d.a.x, d.a.z), `vor ${d.art}`);
    dinge[nr]!.lage = 'steht';
  }
  // Nichts landet auf Leuten, die stelleAb freihalten will.
  const ort = { x: 28, z: 17.5 }, frei = platzFuerDing(nr0('bank'), ort, dinge)!;
  assert.deepEqual(frei, ort);
  for (const art of ['bank', 'karton'] as const) assert.ok(!dingPasst(nr0(art), ort, dinge, [ort]) && dingPasst(nr0(art), ort, dinge, [{ x: ort.x, z: ort.z + 4 }]), art);
});

test('unter dem Finger: Das nächste Ding zählt, auch knapp daneben, aber nur, wenn es steht', () => {
  const dinge = anfang(), hocker = DINGE.find((d) => d.art === 'hocker')!, rand = hocker.x + DINGMASS.hocker.b / 2;
  assert.equal(dingUnter(hocker.x, hocker.z, dinge)?.nr, hocker.nr);
  assert.equal(dingUnter(rand + 0.3, hocker.z, dinge), null);
  assert.equal(dingUnter(rand + 0.3, hocker.z, dinge, 0.35)?.nr, hocker.nr);
  dinge[hocker.nr]!.lage = 'gehoben';
  assert.equal(dingUnter(hocker.x, hocker.z, dinge), null);
});

test('das Haus zum Anstoßen: Nur Dinge auf Beinen kommen dazu, und die Liste ist dieselbe, bis sich etwas bewegt', () => {
  const fest = festmacher(), dinge = anfang(), stand = ganz(dinge), vorher = fest(stand), mitBeinen = DINGE.filter((d) => DINGMASS[d.art].beine);
  assert.equal(vorher.length, FEST.length + 2 + 5 * mitBeinen.length, 'Dazu kommen nur noch das Aufziehauto und die Klappe vom Terrarium.');
  assert.equal(fest(ganz()), vorher);
  dinge.find((d) => d.nr === mitBeinen[0]!.nr)!.lage = 'gehoben';
  assert.equal(fest(stand).length, vorher.length - 5, 'Wer ihn trägt, nimmt Platte und Beine mit.');
  for (const d of mitBeinen) for (const b of dingBeine(d.nr, d)) assert.ok(liegtUeber(dingFlaeche(d.nr, d), b.x, b.z) && b.y === unterkante(dingFlaeche(d.nr, d)), b.id);
});

test('Schuhkarton: innen nur der Parcours, die Pappe zu hoch und zu glatt, und draußen steht nichts so nah, dass man hinein- oder herausspringen könnte', () => {
  const innen = { x: (KARTON.x0 + KARTON.x1) / 2, z: (KARTON.z0 + KARTON.z1) / 2, b: KARTON.x1 - KARTON.x0, t: KARTON.z1 - KARTON.z0 };
  assert.equal(KARTONSACHEN.length, 8);
  for (const f of HAUS) {
    if (BOEDEN.has(f) || KARTONWAENDE.includes(f)) continue;
    if (KARTONSACHEN.some((m) => m.id === f.id)) assert.ok(f.x - f.b / 2 >= KARTON.x0 && f.x + f.b / 2 <= KARTON.x1 && f.z - f.t / 2 >= KARTON.z0 && f.z + f.t / 2 <= KARTON.z1, `${f.id} steckt in der Pappe`);
    // Auf den Maschinen der Sabotagen steht niemand, und so hoch wie die Pappe kommt von ihrer Spitze auch keiner. Vorbeilaufen kann man.
    else assert.ok(luecke(innen, f) > (f.spitz && f.y + MENSCH.sprung < PAPPE.hoehe ? PAPPE.dicke + breit + 0.2 : 1.5), `${f.id}: ${luecke(innen, f)}`);
  }
  for (const d of anfang()) assert.ok(luecke(innen, dingFlaeche(d.nr, d)) > PAPPE.dicke, `${d.nr}`);
  assert.ok(PAPPE.hoehe > Math.max(...KARTONSACHEN.map((m) => m.y)) + MENSCH.sprung, 'Auch von ganz oben springt niemand hinüber.');
  for (const w of KARTONWAENDE) assert.ok(w.spitz && !w.griffig && w.y === PAPPE.hoehe && unterkante(w) === 0, 'Am Rand hält sich niemand fest.');
  assert.deepEqual([bisKarton(STARTPLAETZE[0]!), bisKarton({ x: KARTON.x1 + PAPPE.dicke, z: 34 }), bisKarton({ x: KARTON.x1 + PAPPE.dicke + 2, z: 34 })].map((w) => Math.round(w * 1e6) / 1e6), [0, 0, 2]);
  assert.ok(!imKarton({ ...STARTPLAETZE[0]!, y: -TIEFE }), 'Unter seinem Boden ist man draußen.');
});

test('Durchgänge: beide Enden frei; die Bretter führen hinunter, die Ausgänge in den Garten oder aus dem Wildgarten ganz hinaus, in jedem Zimmer mindestens einer', () => {
  // Der Käfig wird aufgeschlossen wie ein Ausgang, aber hindurch geht dort niemand (jagd-flieger.test.ts).
  const hinaus = DURCHGAENGE.filter((d) => d.hinaus && d !== FLIEGERWEG);
  assert.deepEqual(DURCHGAENGE.map((d) => d.nr), DURCHGAENGE.map((_, i) => i));
  assert.deepEqual(DURCHGAENGE.map((d) => d.art), [...LOECHER.map(() => 'brett'), 'klappe', 'fenster', 'luke', 'gitter', 'mauerloch', 'oberlicht', 'abfluss', 'grabung', 'bodenloch', 'bodenloch', 'wandloch', 'wandloch', 'seil', 'leiter', ...ROHRLOECHER.map(() => 'rohrloch'), 'bretterloch', 'rutsche', 'schiffsluke', 'toilette', 'flieger', 'steigrohr', 'startloch', 'farbrohr', 'kippfenster', 'eichhorn', 'maeher', 'papierboot', 'filter', 'wurmloch']);
  assert.deepEqual([AUSGAENGE, KARTONWEGE], [hinaus, DURCHGAENGE.filter((d) => d.karton && d !== LEITER && d !== STARTLOCH)]);
  for (const d of DURCHGAENGE.filter((e) => !OHNE_KNOPF.has(e.art) || e.art === 'rohrloch')) {
    if (d === GRABUNG) assert.ok(d.a.y === -TIEFE && imTunnel(d.a.x, d.a.z), 'Die Grabung beginnt unten im Tunnel.');
    // Der Filter liegt mitten im Wasser: Davor schwimmt man.
    else if (imBecken(d.a)) assert.ok(istFrei(d.a.x, d.a.y, d.a.z, HAUS), `${d.art} ${d.nr}: Anfang`);
    else assert.ok(istFrei(d.a.x, d.a.y, d.a.z, HAUS) && flaecheUnter(d.a.x, d.a.z, d.a.y, HAUS)?.y === d.a.y, `${d.art} ${d.nr}: Anfang`);
    assert.equal(gangDauer(d), DURCHGANG.dauer[d.art]);
    if (d.karton) assert.ok(imKarton(d.a) && !imKarton(d.b) && drinnen(d.b), `${d.art} führt aus dem Karton ins Haus`);
    if (d.art === 'rohrloch') { assert.ok(d.b.y === ROHREBENE && passtInsRohr(d.b.x, d.b.z) && drinnen(d.a) && !d.karton, `${d.nr}: Ende`); continue; }
    if (d.unten && !d.hinaus) { assert.deepEqual(d.b, { x: d.a.x, y: -TIEFE, z: d.a.z }); continue; }
    if (d.karton) { assert.ok(istFrei(d.b.x, d.b.y, d.b.z, HAUS) && bisKarton(d.b) < 1, `${d.art} ${d.nr}: Ende`); continue; }
    if (d.art === 'bretterloch' || d.art === 'rutsche') { assert.ok(raumBei(d.a.x, d.a.z) === 'kueche' && inGarage(d.b) && istFrei(d.b.x, d.b.y, d.b.z, HAUS) && !freieSicht(d.a, d.b), `${d.art}: Ende`); continue; }
    if (d === FLIEGERWEG) { assert.deepEqual(d.b, d.a); assert.ok(inGarage(d.a)); continue; }
    if (d.art === 'schiffsluke' || d === STEIGWEG) { assert.ok(inGarage(d.a) && inGarage(d.b) && d.b.y > d.a.y && istFrei(d.b.x, d.b.y, d.b.z, HAUS) && flaecheUnter(d.b.x, d.b.z, d.b.y, HAUS)?.y === d.b.y, `${d.art}: Ende`); continue; }
    if (d.art === 'kippfenster') { assert.ok(raumBei(d.a.x, d.a.z) === 'badezimmer' && raumBei(d.b.x, d.b.z) === 'wildgarten' && istFrei(d.b.x, d.b.y, d.b.z, HAUS) && flaecheUnter(d.b.x, d.b.z, d.b.y, HAUS)?.y === d.b.y); continue; }
    // Das Wurmloch endet dicht vor der Scheibe, auf ihren Ring zu: Weiter geht es erst im Film.
    if (d === WURMLOCH) { assert.ok(d.b.x === d.a.x && d.b.z > d.a.z && d.b.z < PLANETARIUM.z - PLANETARIUM.glas && d.b.y > PLANETARIUM.boden); continue; }
    assert.equal(raumBei(d.b.x, d.b.z), null, `${d.art} endet im Haus`);
    if (istWildweg(d.nr)) { assert.ok(!drinnen(d.b) && vorDerWand(d.b), `${d.art} endet hinter der Hecke`); continue; }
    assert.ok(istFrei(d.b.x, d.b.y, d.b.z, HAUS) && !drinnen(d.b), `${d.art}: Ende`);
  }
  assert.deepEqual([...new Set(hinaus.map((d) => raumBei(d.a.x, d.a.z)))].sort(), [...ZIMMER.filter((z) => z !== 'kueche'), 'garage', 'badezimmer', 'wildgarten', 'terrarien'].sort(), 'Aus der Küche kommt man durch die Garage hinaus.');
  // Weit genug auseinander, dass das Alien nie zwei zugleich im Licht hat: Entweder steht eine Mauer dazwischen, oder es ist zu weit.
  // Unter die Erde leuchtet es ohnehin nicht.
  // Im Wildgarten sitzt das Eichhörnchen elf Meter über dem Fluss: Dort zählt der Abstand im Raum.
  const oben = hinaus.filter((d) => d !== GRABUNG);
  for (const a of oben) for (const b of oben) if (a !== b) assert.ok(Math.hypot(a.a.x - b.a.x, a.a.y - b.a.y, a.a.z - b.a.z) > 10 || !freieSicht(a.a, b.a), `${a.art} und ${b.art}`);
});

test('der Weg durch einen Durchgang: von da, wo er steht, bis genau ans andere Ende, ohne Sprung, unten bleibt der Kopf unter dem Boden', () => {
  // Hinaus und aus dem Karton geht es nur in eine Richtung. Ein Rohr wechselt mittendrin auf seine eigene Ebene; das prüft jagd-rohre.test.ts.
  for (const d of DURCHGAENGE.filter((e) => (!OHNE_KNOPF.has(e.art) || e === STEIGWEG) && e !== FLIEGERWEG)) for (const rueck of d.hinaus || d.karton || d.art === 'rutsche' ? [false] : [false, true]) {
    const dauer = gangDauer(d, rueck), ein = rueck ? d.b : d.a, aus = ankunft(d, rueck), von = { x: ein.x + 0.3, y: ein.y, z: ein.z - 0.2 };
    const bei = (t: number): ReturnType<typeof gangOrt> => gangOrt({ nr: d.nr, rueck, von, rest: dauer * (1 - t), dauer, zug: null });
    let vor = bei(0), tief = Math.min(0, vor.y);
    assert.ok(Math.hypot(vor.x - von.x, vor.y - von.y, vor.z - von.z) < 1e-9, d.art);
    for (let t = DT / dauer; t <= 1.0001; t += DT / dauer) {
      const p = bei(Math.min(1, t));
      // Schneller als beim Fall aus dem Fenster wird niemand. Nur vom Klo bis in den Garten geht es unter der Erde in einem Rutsch.
      if (d.art !== 'toilette' || Math.min(p.y, vor.y) > -MENSCH.hoehe) assert.ok(Math.hypot(p.x - vor.x, p.y - vor.y, p.z - vor.z) < 17 * DT, `${d.art} springt bei ${t}`);
      tief = Math.min(tief, p.y);
      vor = p;
    }
    vor = bei(1);
    assert.ok(Math.hypot(vor.x - aus.x, vor.y - aus.y, vor.z - aus.z) < 1e-9, d.art);
    assert.ok(Math.abs(Math.min(tief, vor.y) + (d.unten ? TIEFE : 0)) < 1e-9, d.art);
  }
  assert.ok(TIEFE > MENSCH.hoehe);
});

test('von einer Kante springt man hinunter: erst hinauf auf sie, dann ein Bogen wie jeder Sprung, und niemand klettert dabei in der Luft', () => {
  const mitKante = DURCHGAENGE.filter((d) => ['leiter', 'seil', 'wandloch', 'fenster', 'oberlicht'].includes(d.art));
  for (const d of DURCHGAENGE) {
    const dauer = gangDauer(d), bei = (s: number): Gang => ({ nr: d.nr, rueck: false, von: d.a, rest: dauer - s, dauer, zug: null });
    const bilder = Array.from({ length: Math.floor(dauer / DT) }, (_, i) => bei(i * DT)), ab = bilder.findIndex(springtAb);
    assert.equal(ab > 0, mitKante.includes(d), d.art);
    if (ab < 0) continue;
    const flug = bilder.slice(ab).map((g) => ({ ...gangOrt(g), tut: gangHaltung(g) })), kante = gangOrt(bilder[ab - 1]!).y;
    assert.ok(bilder.slice(ab).every(springtAb));
    assert.deepEqual([...new Set(flug.map((p) => p.tut))], ['springt', 'faellt'], d.art);
    const gipfel = Math.max(...flug.map((p) => p.y));
    assert.ok(gipfel > kante && gipfel < kante + 0.7, `${d.art}: ${gipfel} über ${kante}`);
    // So schnell wie jeder Fall: Von Bild zu Bild wird er um die Schwerkraft schneller.
    for (let i = 2; i < flug.length; i++) assert.ok(Math.abs(2 * flug[i - 1]!.y - flug[i]!.y - flug[i - 2]!.y - MENSCH.schwerkraft * DT * DT) < 1e-6, d.art);
    // Geklettert und hochgezogen wird nur am Karton oder an der Wand, nicht daneben.
    const vorher = bilder.slice(0, ab).map(gangHaltung);
    assert.equal(vorher.includes('zieht_hoch'), d.art === 'leiter' || d.art === 'seil');
  }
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
    assert.ok(aufFleck(f, f.x, f.z) && !aufFleck(f, f.x + f.rx + 0.01, f.z) && raumBei(f.x, f.z) !== null && !imKarton({ x: f.x, y: 0, z: f.z }));
    let frei = 0, alle = 0;
    for (let x = f.x - f.rx; x <= f.x + f.rx; x += 0.25) for (let z = f.z - f.rz; z <= f.z + f.rz; z += 0.25) if (aufFleck(f, x, z)) { alle++; if (istFrei(x, 0, z, HAUS)) frei++; }
    assert.ok(frei > alle * 0.45, `${f.x} ${f.z}: nur ${frei} von ${alle}`);
  }
  for (const l of LACHEN) for (const s of SCHNEE) assert.ok(!aufFleck(s, l.x, l.z));
});

test('das Wegenetz verbindet alles: jede Bodenstelle, jedes Kästchen und jeden Durchgang, auch zwischen den Tischbeinen', () => {
  const { knoten } = netz(), lage = lagemacher()(ganz());
  const { a, b: draussen } = KARTONWEGE.find((d) => d.art === 'wandloch')!, bei = (p: Punkt): number => knoten.find((k) => k.y === 0 && Math.hypot(k.x - p.x, k.z - p.z) < 0.5)!.nr;
  // Zu Fuß und im Sprung, ohne die Tunnel: Die sind eine Abkürzung und nie der einzige Weg. Nur aus dem Schuhkarton führt keiner heraus und keiner hinein.
  const zuFuss = (start: number): Set<number> => {
    const da = new Set<number>([start]), offen = [start];
    while (offen.length) for (const k of knoten[offen.pop()!]!.kanten) if (k.art !== 'gang' && !lage.zu[k.nach] && !da.has(k.nach)) { da.add(k.nach); offen.push(k.nach); }
    return da;
  };
  const gesehen = zuFuss(bei(draussen)), garage = zuFuss(bei(DURCHGAENGE.find((d) => d.art === 'bretterloch')!.b));
  assert.ok([...garage].every((nr) => inGarage(knoten[nr]!) && !gesehen.has(nr)), 'In die Garage kommt man nur durch das Loch hinter dem Schrank, über die Rutsche und durch die Rohre.');
  for (const nr of garage) gesehen.add(nr);
  for (const k of knoten) if (k.y === 0 && drinnen(k) && !imWildgarten(k) && !imKarton(k) && !lage.zu[k.nr]) assert.equal(gesehen.has(k.nr), !imKarton(k), `${k.x} ${k.z}`);
  // In der Garage kommt man überall hin: auf Werkzeugkiste, Werkbank, Waschmaschine und jedes Brett, und durch die Luke ins Raumschiff.
  assert.ok(garage.has(bei(DURCHGAENGE.find((d) => d.art === 'rutsche')!.b)));
  const hoehen = new Set([...garage].map((nr) => knoten[nr]!.y));
  const imSchiff = knoten.filter((k) => k.y === RAUMSCHIFF.boden && Math.hypot(k.x - RAUMSCHIFF.x, k.z - RAUMSCHIFF.z) < RAUMSCHIFF.radius), luke = DURCHGAENGE.find((d) => d.art === 'schiffsluke')!.nr, durch = (von: readonly Knoten[], nach: readonly Knoten[]): boolean => von.some((k) => k.kanten.some((e) => e.gang === luke && nach.some((n) => n.nr === e.nach)));
  const amGrund = knoten.filter((k) => k.y === 0 && garage.has(k.nr));
  assert.ok(imSchiff.length > 40 && imSchiff.every((k) => !garage.has(k.nr)) && durch(amGrund, imSchiff) && durch(imSchiff, amGrund));
  for (const y of [...HOCHPLATTEN.filter(inGarage).map((p) => p.y), 1.5, 3.2]) assert.ok(hoehen.has(y), `Auf ${y} m kommt niemand.`);
  // In den Wildgarten kommt man nur durch das Fenster, und von dort überall hin, auch auf den Ast.
  assert.ok([...gesehen].every((nr) => !imWildgarten(knoten[nr]!)));
  const wild = new Set<number>([knoten.find((k) => k.y === 0 && Math.hypot(k.x - 20, k.z - 72) < 0.5)!.nr]), draus = [...wild];
  while (draus.length) for (const k of knoten[draus.pop()!]!.kanten) if (k.art !== 'gang' && !wild.has(k.nach)) { wild.add(k.nach); draus.push(k.nach); }
  for (const k of knoten) if (k.y === 0 && imWildgarten(k)) assert.ok(wild.has(k.nr), `${k.x} ${k.z}`);
  assert.ok([...wild].every((nr) => imWildgarten(knoten[nr]!)), 'Aus dem Wildgarten führt nur das Fenster.');
  for (const nr of wild) gesehen.add(nr);
  for (const k of imSchiff) gesehen.add(k.nr);
  // Im Karton kommt man vom Startplatz über die Sachen zu jedem Weg hinaus.
  const drin = new Set<number>([bei(STARTPLAETZE[0]!)]), weiter = [...drin];
  while (weiter.length) for (const k of knoten[weiter.pop()!]!.kanten) if (k.art !== 'gang' && !drin.has(k.nach)) { drin.add(k.nach); weiter.push(k.nach); }
  for (const d of KARTONWEGE) assert.ok([...drin].some((nr) => knoten[nr]!.kanten.some((k) => k.gang === d.nr)), `aus dem Karton durch ${d.nr}`);
  assert.ok([...drin].every((nr) => imKarton(knoten[nr]!)), 'Anders kommt niemand hinaus.');
  assert.ok(imKarton(a) && knoten.every((k) => imKarton(k) || k.kanten.every((e) => !imKarton(knoten[e.nach]!))));
  assert.ok([...gesehen].every((nr) => drinnen(knoten[nr]!)), 'In den Garten geht es nur durch einen Ausgang.');
  const da = knoten.filter((k) => gesehen.has(k.nr)).map((k) => ({ ...k, amBoden: true, taucht: imBecken(k) ? { fisch: null, zuckt: 0 } : null }));
  // Zur Grabung geht es nur durch den Tunnel: durch ein Loch hinunter und unten weiter.
  const unten = new Set<number>(da.flatMap((k) => k.kanten.filter((e) => e.gang !== undefined && DURCHGAENGE[e.gang]!.art === 'brett').map((e) => e.nach))), tiefer = [...unten];
  while (tiefer.length) for (const k of knoten[tiefer.pop()!]!.kanten) if (k.art !== 'gang' && !unten.has(k.nach)) { unten.add(k.nach); tiefer.push(k.nach); }
  assert.ok([...unten].some((nr) => vorDurchgang({ ...knoten[nr]!, amBoden: true })?.nr === GRABUNG.nr), 'Zur Grabung führt kein Weg.');
  for (const { nr, y } of KAESTEN) assert.ok(da.some((k) => k.y === y && vorKasten(k) === nr), `Kästchen ${nr}`);
  // Das Steigrohr steht nicht darin: Unter die Decke will kein Bot, dort säße er die Runde aus.
  for (const d of DURCHGAENGE) if (!d.karton && !OHNE_KNOPF.has(d.art) && d !== GRABUNG) assert.ok(da.some((k) => { const v = vorDurchgang(k); return v?.nr === d.nr && !v.rueck; }), `${d.art} ${d.nr}`);
  for (const k of knoten) {
    if (imRohr(k.y)) { assert.ok(k.y === ROHREBENE && passtInsRohr(k.x, k.z)); continue; }
    if (untenDrin(k.y)) { assert.ok(k.y === -TIEFE && imTunnel(k.x, k.z)); continue; }
    // Vor dem Filter steht niemand, dort schwebt man.
    assert.ok(istFrei(k.x, k.y, k.z, FEST) && (imBecken(k) || FEST.some((f) => f.y === k.y && liegtUeber(f, k.x, k.z))));
    assert.ok([...KARTONWAENDE, ...MAUERN, ...AUSSENWAENDE].every((w) => kreisGegen(k.x, k.z, MENSCH.radius - 1e-9, w) === null));
  }
});

test('Kästchen: übers ganze Haus verteilt und keines unter einem Ding', () => {
  for (const k of KAESTEN) {
    for (const d of DINGE) if (k.y === 0) assert.ok(luecke(dingFlaeche(d.nr, d), { x: k.x, z: k.z, b: KASTENMASS.b, t: KASTENMASS.t }) > 0);
    for (const e of KAESTEN) if (e !== k) assert.ok(Math.hypot(e.x - k.x, e.z - k.z) > (imBecken(k) ? 5 : 6) || (imBecken(k) && Math.abs(e.y - k.y) > 4) || raumBei(e.x, e.z) !== raumBei(k.x, k.z), `${k.nr} und ${e.nr}`);
  }
  for (const raum of [...ZIMMER, 'garage', 'badezimmer', 'terrarien'] as const) assert.ok(KAESTEN.filter((k) => raumBei(k.x, k.z) === raum && !imKarton(k)).length >= 2, raum);
});

// ---------------------------------------------------------------- Die Garage

test('Garage: Sie gehört zum Haus, hineinsehen kann das Alien nur durch ihr Tor, und aus dem Garten niemand', () => {
  const mitte = (GARAGENTOR.von + GARAGENTOR.bis) / 2, drin = { x: 74, z: mitte };
  assert.deepEqual([bereichBei(drin), bereichBei({ x: 68.6, z: 27 }), bereichBei({ x: 67.9, z: 27 }), bereichBei({ x: 34, z: 50 }), bereichBei({ x: 40, z: 50 }), bereichBei({ x: 70, z: 19 })], ['garage', 'garage', 'haus', 'heizraum', 'terrarien', 'garten']);
  assert.ok(raumBei(drin.x, drin.z) === 'garage' && drinnen(drin));
  const davor = { x: 62, z: mitte };
  for (const [a, b] of [[davor, drin], [drin, davor]] as const) assert.ok(freieSicht(a, b));
  for (const [a, b] of [[{ x: 62, z: 44 }, { x: 74, z: 44 }], [{ x: 10, z: 28 }, drin], [{ x: 57, z: 10 }, drin], [{ x: 72, z: 16 }, { x: 76, z: 24 }], [{ x: 32, z: -6 }, drin], [{ x: 57, z: 52 }, drin]] as const) assert.ok(!freieSicht(a, b) && !freieSicht(b, a), `${a.x} ${a.z}`);
  assert.ok(freieSicht({ x: 70, z: 47 }, { x: 85, z: 21 }), 'In ihr steht keine Mauer.');
  // Die Hand hält auch dort nie in einer Wand, und hinter der Garage ist nichts.
  for (let x = 20; x <= 92; x += 0.7) for (let z = 15; z <= 70; z += 0.7) {
    const p = amHohenVorbei({ x, z });
    assert.ok(!inWand(p) && (inGarage(p) || imBad(p) || imHeizraum(p) || imTerrarienraum(p) || imWildgarten(p) || (p.z <= GRUND.z1 && p.x <= GRUND.x1)), `${x} ${z}: ${p.x} ${p.z}`);
    if (x > GARAGE.x0 + 1 && x < GARAGE.x1 - 1 && z > GARAGE.z0 + 1 && z < GARAGE.z1 - 1) assert.ok(inGarage(p), `${x} ${z}`);
  }
});

test('Raumschiff: Man läuft darunter hindurch, der Rand ist rundum dicht, die Haube zu, und hinein geht es nur durch die Luke', () => {
  const { x, z, radius, unten, boden, rand, luke, haube } = RAUMSCHIFF, platte = RUMPF.find((f) => f.id === 'raumschiff-boden')!, auf = DURCHGAENGE.find((d) => d.art === 'schiffsluke')!;
  assert.ok(platte.rund && platte.y === boden && unterkante(platte) === unten && unten > MENSCH.hoehe + 0.3);
  // Von der Mitte aus in jede Richtung gerannt und gesprungen: Hinaus kommt so niemand.
  for (let w = 0; w < 48; w++) {
    const r = (w / 48) * 2 * Math.PI, s = spiele({ x: x + Math.cos(r), y: boden, z: z + Math.sin(r) }, 90, (t) => E(Math.cos(r), Math.sin(r), t % 12 < 2));
    assert.ok(s.verlauf.every((f) => f.y >= boden - 1e-6 && Math.hypot(f.x - x, f.z - z) < radius), `Richtung ${w}: ${s.f.x} ${s.f.y} ${s.f.z}`);
  }
  // Von außen auch nicht hinauf, und vom obersten Regalbrett nicht auf die Haube.
  for (let w = 0; w < 24; w++) {
    const r = (w / 24) * 2 * Math.PI, s = spiele({ x: x + Math.cos(r) * (radius + 0.4), y: 0, z: z + Math.sin(r) * (radius + 0.4) }, 60, (t) => E(-Math.cos(r), -Math.sin(r), t % 12 < 2));
    assert.ok(s.verlauf.every((f) => f.y < unten), `${w}: ${s.f.y}`);
  }
  const brett = HOCHPLATTEN.filter((p) => p.art === 'regalbrett' && inGarage(p)).reduce((a, b) => (a.y > b.y ? a : b));
  assert.ok(haube.bis > brett.y + 1.2 && spiele({ x: brett.x, y: brett.y, z: brett.z }, 60, (t) => E(0, -1, t % 12 < 2)).verlauf.every((f) => f.y < haube.bis - 0.4));
  // Quer darunter hindurch, ohne zu springen.
  const quer = spiele({ x: x - radius - 0.5, y: 0, z: z - 0.6 }, 90, () => E(1, 0));
  assert.ok(quer.f.x > x + radius && quer.verlauf.every((f) => f.y === 0));
  // Oben ist rund um die Luke Platz, drinnen verdeckt einen der Rand.
  assert.ok(istFrei(auf.b.x, auf.b.y, auf.b.z, HAUS) && istFrei(luke.x, 0, luke.z, HAUS) && rand.hoehe >= boden + MENSCH.hoehe);
  const wege = Array.from({ length: 23 }, (_, i) => gangOrt({ nr: auf.nr, rueck: false, zug: null, von: auf.a, dauer: gangDauer(auf), rest: gangDauer(auf) * (1 - i / 22) }));
  assert.ok(wege.every((p) => p.y <= unten - MENSCH.hoehe + 1e-6 || p.y >= boden - 0.1 || Math.hypot(p.x - luke.x, p.z - luke.z) < 0.35), 'durch die Luke, nicht durch das Blech');
});

test('Rutsche: Sie geht nur hinunter, wird dabei schneller, und niemand kommt an ihr hinauf', () => {
  const rutsche = DURCHGAENGE.find((d) => d.art === 'rutsche')!, dauer = gangDauer(rutsche);
  assert.ok(rutsche.a.y === VORRATSSCHRANK.hoehe && rutsche.b.y === 0);
  assert.ok(RUTSCHBAHN.every((p, i) => i === 0 || p.x === GARAGE.x0 || (p.y < RUTSCHBAHN[i - 1]!.y && p.winkel >= RUTSCHBAHN[i - 1]!.winkel)), 'immer bergab und immer links herum');
  // Mehr als einmal um die Spule, und dazwischen ist so viel Luft, dass niemand an das Blech über ihm stößt.
  const { mitte, radius, runden } = RUTSCHE, windung = RUTSCHBAHN.filter((p) => Math.abs(Math.hypot(p.x - mitte.x, p.z - mitte.z) - radius) < 0.01);
  assert.ok(runden > 1 && Math.abs(windung[windung.length - 1]!.winkel - winkelIn(runden * 2 * Math.PI)) < 1e-9);
  for (const p of windung) for (const q of windung) if (q.y < p.y && Math.hypot(p.x - q.x, p.z - q.z) < 0.3 && p.winkel !== q.winkel && Math.abs(p.winkel - q.winkel) > 1) assert.ok(p.y - q.y > MENSCH.hoehe + 1);
  const wege = Array.from({ length: Math.floor(dauer / DT) }, (_, i) => gangOrt({ nr: rutsche.nr, rueck: false, von: rutsche.a, rest: dauer - i * DT, dauer, zug: null }));
  const tempo = (t: number): number => { const i = Math.floor(t * (wege.length - 1)), a = wege[i - 1]!, b = wege[i]!; return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / DT; };
  assert.ok(tempo(0.3) < tempo(0.6) && tempo(0.6) < tempo(0.9));
  // Er schaut immer dorthin, wohin es geht, ohne Sprung.
  for (let i = Math.ceil(0.2 * wege.length); i + 1 < wege.length; i++) {
    const [a, b] = [wege[i]!, wege[i + 1]!], dreht = Math.atan2(Math.sin(b.winkel! - a.winkel!), Math.cos(b.winkel! - a.winkel!)), ab = Math.atan2(b.x - a.x, b.z - a.z) - a.winkel!;
    assert.ok(Math.abs(dreht) < 0.35 && Math.cos(ab) > 0.9, `${i}: ${dreht} ${ab}`);
  }
  // Unten steht er vor dem Raumschiff, die Rampe gleich rechts, und von dort führt kein Druck zurück.
  assert.ok(Math.hypot(rutsche.b.x - RAUMSCHIFF.x, rutsche.b.z - RAUMSCHIFF.z) - RAUMSCHIFF.radius < 2.5);
  assert.notEqual(vorDurchgang({ ...rutsche.b, amBoden: true })?.nr, rutsche.nr);
  for (let i = 0; i < 40; i++) {
    const s = spiele({ x: 39.6 - (i % 5) * 0.6, y: 0, z: 57.4 + Math.floor(i / 5) * 0.2 }, 120, (t) => E(-0.2, -1, t % 12 < 2));
    assert.ok(s.verlauf.every((f) => f.y < 2.4 || !f.amBoden), `${i}: oben auf der Rutsche`);
  }
});
