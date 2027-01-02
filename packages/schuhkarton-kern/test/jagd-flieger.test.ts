/** Der Weg durch die Luft: Käfig, Hakenkanone, Seil, Papierflugzeug, Fehlstart, Loch im Rolltor. Steigrohr, Bretter und Aufprall stehen in jagd-steigrohr.test.ts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUSGAENGE, DURCHGAENGE, FEST, FLIEGERWEG, GRABUNG, WURMLOCH, MOTOR, RAUMSCHIFF, STATIONEN, STEIGWEG, STREICHE, istFrei } from '../src/jagd/arena.js';
import { menschSchritt, neueLauffigur, type Vorfall } from '../src/jagd/bewegung.js';
import { flugstick, luftstick, neueFliegerhand, type Koennen } from '../src/jagd/bots/flieger.js';
import { DARUEBER, ausserReichweite, lageVon, wirkungAmFlieger } from '../src/jagd/fliegerlage.js';
import { DECKENRING, FLUGBRETT, FLUGGRENZE, FLUGZEUGPLATZ, KANONENPLATZ, LOCH, STEIGROHR, imLoch, ueberDerGrenze } from '../src/jagd/fliegerplatz.js';
import { ortIn, winkelIn } from '../src/jagd/garagenplan.js';
import { GARAGE, GRUND, inGarage } from '../src/jagd/grund.js';
import { neuerFlug, neuesSeil } from '../src/jagd/luftweg.js';
import type { Runde } from '../src/jagd/runde.js';
import { laesstSichUmwerfen } from '../src/jagd/schlag.js';
import { taktdruck, taktlaengen } from '../src/jagd/takt.js';
import type { Lauffigur, Mensch, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, FEHLSTART, FLIEGER, FLUG, KANONE, SEIL, zahlenFuer } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { druecke, kaefigAuf, lenke, vorDemKaefig } from './jagd-flieger-hilfe.js';
import { bis, spieler, stufe } from './jagd-spiele-hilfe.js';
import { bewaffne, istZu, oeffne } from './jagd-waffen-hilfe.js';
import { gemeldet, greife, handUeber, knackeBis, runde, rundeMitAlien, takte } from './jagd-hilfe.js';

const nah = (a: number, b: number, um: number, was: string): void => assert.ok(Math.abs(a - b) <= um, `${was}: ${a} statt ${b}`);
const fehlerfrei: Koennen = { trifft: [1, 1], schief: 0 };
/** Das Seil hängt, und der Erste steht davor. */
function amSeil(): { r: Runde; f: Mensch } {
  const l = kaefigAuf();
  l.r.welt.flieger.seil = l.r.welt.zeit;
  versetze(l.f, { x: DECKENRING.x, y: 0, z: DECKENRING.z });
  return l;
}
const AM_FLUGZEUG: Punkt3 = { x: FLUGZEUGPLATZ.x - 0.6, y: FLUGBRETT.y, z: FLUGZEUGPLATZ.z - 1.2 };
function aufDemBrett(loch: boolean): { r: Runde; f: Mensch } {
  const l = amSeil();
  if (loch) l.r.welt.flieger.loch = l.r.welt.zeit;
  versetze(l.f, AM_FLUGZEUG);
  return l;
}
/** Führt ihn wie ein Bot, der nichts falsch macht, bis `fertig` gilt. Liefert die Sekunden. */
function fuehre(r: Runde, f: Mensch, fertig: () => boolean, hoechstens = 60): number {
  const hand = neueFliegerhand(), zufall = zufallAus(9), ab = r.welt.zeit;
  while (!fertig()) {
    assert.ok(r.welt.zeit - ab < hoechstens, `nach ${hoechstens} s noch nicht so weit: ${JSON.stringify(f.luftweg)} y ${f.y}`);
    lenke(r, f, f.luftweg ? luftstick(f, f.luftweg, hand, fehlerfrei, zufall) : {});
    r.schritt();
  }
  return r.welt.zeit - ab;
}

// ---------------------------------------------------------------- Der Käfig

test('Der Käfig ist in jeder Runde da, hat seine eigene Farbe, zählt nicht zu den drei gelosten Ausgängen und braucht kein Werkzeug', () => {
  for (let startwert = 1; startwert <= 12; startwert++) {
    const { welt } = runde(3, startwert), s = welt.durchgaenge[FLIEGERWEG.nr]!;
    assert.deepEqual([s.zustand, s.farbe, s.drin, s.entdeckt], ['verriegelt', 4, true, false]);
    assert.equal(AUSGAENGE.filter((d) => d !== GRABUNG && d !== WURMLOCH && welt.durchgaenge[d.nr]!.zustand === 'verriegelt').length, 3);
    assert.ok(welt.werkzeuge.every((w) => w.farbe !== 4), 'kein Werkzeug für den Käfig');
  }
});

test('Auf der Karte steht er erst, wenn jemand ihn gefunden hat; das Alien kennt ihn, denn es hat ihn aufgestellt', () => {
  const r = rundeMitAlien(2), [f] = r.welt.menschen, zustand = (sitz: number): string => r.sichtFuer(sitz).durchgaenge[FLIEGERWEG.nr]!.zustand;
  takte(r, 2);
  assert.deepEqual([zustand(1), zustand(2), zustand(r.welt.alien.sitz)], ['unbekannt', 'unbekannt', 'verriegelt']);
  versetze(f!, { x: KANONENPLATZ.x + 4, y: 0, z: KANONENPLATZ.z });
  takte(r, 2);
  assert.deepEqual([zustand(1), zustand(2)], ['verriegelt', 'verriegelt']);
  assert.deepEqual(gemeldet(r, 'entdeckt').map((e) => [e.durchgang, e.moeglich]), [[FLIEGERWEG.nr, true]]);
});

test('Aufschließen lässt er sich erst mit allen Schlüsseln, und er hat einen Riegel mehr als ein gewöhnlicher Ausgang', () => {
  const { r, f } = vorDemKaefig(), s = r.welt.durchgaenge[FLIEGERWEG.nr]!;
  assert.equal(s.riegel, zahlenFuer(2).riegel + FLIEGER.riegelMehr);
  r.welt.schluessel.da = r.welt.schluessel.noetig - 1;
  druecke(r, f);
  assert.equal(f.tutAn, null, 'ein Schlüssel fehlt');
  r.welt.schluessel.da = r.welt.schluessel.noetig;
  assert.equal(druecke(r, f), true);
  knackeBis(r, [f.sitz], () => s.zustand === 'offen');
  r.schritt();
  assert.equal(gemeldet(r, 'ausgangOffen').at(-1)!.durchgang, FLIEGERWEG.nr);
  assert.equal(f.gang, null, 'durch den Käfig geht niemand hindurch');
  assert.equal(f.zustand, 'steht');
  assert.deepEqual(wirkungAmFlieger(f, lageVon(r.welt.flieger, r.welt.zeit), s.zustand), { art: 'zielen' });
});

// ---------------------------------------------------------------- Der Schuss

test('Ein Treffer am Ring lässt das Seil hängen, bis zum Ende und für jeden', () => {
  const { r, f } = kaefigAuf();
  assert.equal(druecke(r, f), true);
  r.schritt();
  assert.equal(f.zustand, 'zielt');
  const dauer = fuehre(r, f, () => r.welt.flieger.seil !== null, 12);
  assert.ok(dauer > 0.6 && dauer < 5, `kurz gezielt: ${dauer} s`);
  const [e] = gemeldet(r, 'haken');
  assert.equal(e!.trifft, true);
  nah(Math.hypot(e!.x - DECKENRING.x, e!.z - DECKENRING.z), 0, KANONE.trifft, 'Einschlag am Ring');
  assert.equal(f.luftweg, null);
  assert.equal(gemeldet(r, 'laerm').length, 0, 'ein Treffer macht keinen Krach');
  takte(r, 400);
  assert.notEqual(r.welt.flieger.seil, null);
  const g = r.welt.menschen[1]!;
  versetze(g, { x: DECKENRING.x + 0.5, y: 0, z: DECKENRING.z });
  assert.equal(druecke(r, g), true);
  assert.equal(g.luftweg?.art, 'seil');
});

test('Daneben kracht es, das Alien hört die Richtung, und nach dem Nachladen geht es noch einmal', () => {
  const { r, f } = kaefigAuf();
  druecke(r, f);
  // Gegen den Rand gehalten, trifft niemand.
  for (let i = 0; i < 40; i++) { lenke(r, f, { x: 1 }); r.schritt(); }
  const schiesse = (): void => { lenke(r, f, { x: 1, zieht: true }); r.schritt(); r.schritt(); };
  schiesse();
  assert.equal(gemeldet(r, 'haken').at(-1)!.trifft, false);
  assert.equal(r.welt.flieger.seil, null);
  assert.equal(gemeldet(r, 'laerm').length, 1);
  assert.ok(f.lautBis > r.welt.zeit);
  schiesse();
  assert.equal(gemeldet(r, 'haken').length, 1, 'sie lädt erst nach');
  takte(r, Math.ceil(KANONE.laedt / DT));
  schiesse();
  assert.equal(gemeldet(r, 'haken').length, 2);
});

test('Zielen kann nur einer, wer springt, lässt sie stehen, und die Hand greift einen dort wie überall', () => {
  const { r, f } = kaefigAuf(), g = r.welt.menschen[1]!;
  versetze(g, { ...KANONENPLATZ, z: KANONENPLATZ.z + 0.6 });
  assert.equal(druecke(r, f), true);
  assert.equal(druecke(r, g), false);
  lenke(r, f, { springen: true }); r.schritt();
  assert.equal(f.luftweg, null);
  assert.equal(druecke(r, g), true);
  assert.equal(ausserReichweite(g), false);
  handUeber(r, g); greife(r, g);
  for (let i = 0; i < 60 && g.zustand !== 'zappelt'; i++) r.schritt();
  assert.equal(g.zustand, 'zappelt');
  assert.equal(g.luftweg, null);
});

// ---------------------------------------------------------------- Der Takt und das Seil

test('Die Takte sind verschieden lang, zwei hintereinander nie gleich, und der gleiche Keim gibt die gleiche Folge', () => {
  const eine = taktlaengen(77, 'seil', SEIL), andere = taktlaengen(77, 'seil', SEIL), l = Array.from({ length: 400 }, eine);
  assert.deepEqual(l, Array.from({ length: 400 }, andere));
  const { sonst, schnell, abstand } = SEIL.takt;
  for (const [i, x] of l.entries()) {
    assert.ok((x >= sonst.von && x <= sonst.bis) || (x >= schnell.von && x <= schnell.bis), String(x));
    if (i > 0) assert.ok(Math.abs(x - l[i - 1]!) >= abstand - 0.002, `${l[i - 1]} ${x}`);
  }
  const anteil = l.filter((x) => x <= schnell.bis).length / l.length;
  assert.ok(anteil > 0.12 && anteil < 0.4, `schnelle: ${anteil}`);
  assert.deepEqual([0.1, 0.5, 0.9].map((im) => taktdruck(im, 1, SEIL)), ['nichts', 'daneben', 'sitzt']);
});

test('Fehlerfrei sind es rund 15 Sekunden bis aufs Brett, mit Fehlern bis etwa 25', () => {
  const zeiten = (trifft: number): number[] => Array.from({ length: 16 }, (_, i) => {
    let f: Lauffigur = { ...neueLauffigur({ x: DECKENRING.x, y: 0, z: DECKENRING.z }), amBoden: false, luftweg: neuesSeil(i * 991 + 5) }, s = 0;
    const hand = neueFliegerhand(), zufall = zufallAus(i + 1);
    for (; s < 60 && !(f.amBoden && f.y > 10); s += DT) f = menschSchritt(f, { springen: false, ...(f.luftweg ? luftstick(f, f.luftweg, hand, { trifft: [trifft, trifft], schief: 0 }, zufall) : { x: 0, z: 0 }) }, DT, FEST).figur;
    assert.ok(f.y > 10, 'kommt oben an');
    return s;
  });
  const mittel = (l: number[]): number => l.reduce((a, b) => a + b, 0) / l.length, gut = zeiten(1), schlecht = zeiten(0.72);
  assert.ok(Math.min(...gut) > 13.5 && Math.max(...gut) < 18.5, `fehlerfrei: ${gut.map((s) => s.toFixed(1)).join(' ')}`);
  nah(mittel(gut), 15.5, 1.2, 'fehlerfrei im Mittel');
  assert.ok(mittel(schlecht) > 19 && mittel(schlecht) < 27, `mit Fehlern: ${schlecht.map((s) => s.toFixed(1)).join(' ')}`);
});

test('Beim dritten Verfehlen, gedrückt oder ausgelassen, kracht das Seil, und das Alien weiß, wo; danach zählt es von vorn', () => {
  const { r, f } = amSeil();
  druecke(r, f);
  f.y = 6;
  // Gar nicht drücken: Der erste Takt zählt nicht, danach jeder.
  const ab = r.welt.zeit;
  while (gemeldet(r, 'seilkrach').length === 0) { assert.ok(r.welt.zeit - ab < 6); r.schritt(); }
  const e = gemeldet(r, 'seilkrach')[0]!, seil = f.luftweg!;
  assert.ok(seil.art === 'seil' && seil.patzer === 0);
  const beimAlien = r.sichtFuer(r.welt.alien.sitz).ereignisse.find((x) => x.art === 'seilkrach');
  assert.ok(beimAlien?.art === 'seilkrach');
  nah(Math.hypot(beimAlien.x - DECKENRING.x, beimAlien.z - DECKENRING.z), 0, 0.01, 'genau dort');
  nah(beimAlien.y, e.y, 0.01, 'und wie hoch');
  takte(r, 5);
  assert.ok(f.lautBis > r.welt.zeit);
  assert.ok(f.y < 6 && f.y > 6 - SEIL.rutscht - 0.01, `ein Stück hinuntergerutscht: ${f.y}`);
  // Daneben gedrückt zählt genauso: dreimal, jedes in einem eigenen Takt.
  for (let n = 0; n < 200 && gemeldet(r, 'seilkrach').length < 2; n++) {
    const s = f.luftweg!;
    lenke(r, f, { zieht: s.art === 'seil' && s.druck === null && taktdruck(s.im + DT, s.lang, SEIL) === 'daneben' });
    r.schritt();
  }
  assert.equal(gemeldet(r, 'seilkrach').length, 2);
});

test('Unten zieht das Alien einen vom Seil, oben nicht mehr, und loslassen geht jederzeit', () => {
  const greifeBei = (y: number): boolean => {
    const { r, f } = amSeil();
    druecke(r, f);
    f.y = y;
    handUeber(r, f);
    greife(r, f);
    for (let i = 0; i < 40 && f.zustand !== 'zappelt'; i++) r.schritt();
    assert.equal(f.luftweg === null, f.zustand === 'zappelt');
    return f.zustand === 'zappelt';
  };
  assert.equal(greifeBei(SEIL.greifbar + 2), false);
  assert.equal(greifeBei(SEIL.greifbar - 1.5), true);
  const { r, f } = amSeil();
  druecke(r, f);
  f.y = SEIL.greifbar + 1;
  assert.equal(laesstSichUmwerfen(r.welt, f), false, 'auch die Faust nicht');
  f.y = 3;
  lenke(r, f, { springen: true }); r.schritt(); takte(r, 30);
  assert.deepEqual([f.luftweg, f.amBoden, f.liegt], [null, true, 0], 'aus geringer Höhe steht er unten einfach da');
});

// ---------------------------------------------------------------- Das Flugzeug

test('Ob das Seil hängt, das Flugzeug fehlt oder ein Brett knarrt, sieht das Alien nur, wo es hinschaut; vom Loch wissen alle', () => {
  const { r } = kaefigAuf(), { alien } = r.welt, stand = { seil: 1, flugzeug: 999, fehlstarts: 2, start: 2, loch: 5, gummi: 6, bretter: [{ knarrt: 3, kippt: null }, { knarrt: null, kippt: 4 }] };
  Object.assign(r.welt.flieger, structuredClone(stand));
  alien.pflicht = null;
  alien.hand = { x: 5, y: 1, z: 5 };
  assert.deepEqual(r.sichtFuer(alien.sitz).flieger, { ...stand, seil: null, flugzeug: 0, bretter: [{ knarrt: null, kippt: null }, { knarrt: null, kippt: null }] });
  assert.deepEqual(r.sichtFuer(1).flieger, stand);
  alien.hand = { x: DECKENRING.x + 2, y: 1, z: DECKENRING.z - 1 };
  assert.deepEqual({ ...r.sichtFuer(alien.sitz).flieger, bretter: r.sichtFuer(alien.sitz).flieger.bretter[0] }, { ...stand, bretter: stand.bretter[0] });
});

test('Es trägt einen, das Alien erfährt vom Abflug, und nach 40 Sekunden hängt ein neues da', () => {
  const { r, f } = aufDemBrett(false), g = r.welt.menschen[1]!;
  assert.equal(druecke(r, f), true);
  assert.equal(f.luftweg?.art, 'flug');
  r.schritt();
  assert.ok(r.sichtFuer(r.welt.alien.sitz).ereignisse.some((e) => e.art === 'abflug'));
  versetze(g, AM_FLUGZEUG);
  assert.equal(druecke(r, g), false, 'es ist weg');
  const ab = r.welt.zeit;
  while (r.welt.zeit < ab + FLIEGER.neues - 0.2) { versetze(g, AM_FLUGZEUG); r.schritt(); }
  assert.equal(druecke(r, g), false);
  takte(r, 5);
  versetze(g, AM_FLUGZEUG);
  assert.equal(druecke(r, g), true);
});

/** Fliegt ohne Runde, nur mit der Bewegung, bis etwas geschieht. */
function flug(stick: (f: Lauffigur, s: number) => Punkt, loch: boolean, ab: Partial<Lauffigur> = {}, dauer = 30): { f: Lauffigur; s: number; vorfaelle: Vorfall[]; bahn: Punkt3[] } {
  let f: Lauffigur = { ...neueLauffigur({ ...FLUGZEUGPLATZ, y: FLUGZEUGPLATZ.y + FLUG.hebt }, FLUGZEUGPLATZ.winkel), amBoden: false, luftweg: neuerFlug(loch), ...ab }, s = 0;
  const vorfaelle: Vorfall[] = [], bahn: Punkt3[] = [];
  for (; s < dauer && f.luftweg && !vorfaelle.some((v) => v.art === 'frei'); s += DT) {
    const x = menschSchritt(f, { springen: false, ...stick(f, s) }, DT, FEST);
    f = x.figur; vorfaelle.push(...x.vorfaelle); bahn.push({ x: f.x, y: f.y, z: f.z });
  }
  return { f, s, vorfaelle, bahn };
}
type Flug = Extract<NonNullable<Lauffigur['luftweg']>, { art: 'flug' }>;
/** Steuert aufs Loch zu, ob es eines gibt oder nicht. */
const zumLoch = (f: Lauffigur): Punkt => flugstick(f, { ...(f.luftweg as Flug), loch: true });

test('Gut gelenkt geht es durch das Loch und über die Grenze, ohne Loch gegen die Wand', () => {
  const durch = flug(zumLoch, true);
  assert.deepEqual(durch.vorfaelle.map((v) => v.art), ['hindurch', 'frei']);
  assert.ok(durch.s > 4 && durch.s < 12, `der Flug dauert ${durch.s.toFixed(1)} s`);
  assert.ok(ueberDerGrenze(durch.f));
  const wand = flug(zumLoch, false);
  assert.equal(wand.vorfaelle[0]!.art, 'absturz');
  nah(wand.bahn.at(-1)!.z, GARAGE.z0, 1, 'am Rolltor');
});

test('Ohne zu lenken kommt niemand hinaus, und das Loch ist rund: Am Rand bleibt man hängen', () => {
  assert.equal(flug(() => ({ x: 0, z: 0 }), true).vorfaelle[0]!.art, 'absturz');
  for (const [y, x, geht] of [[LOCH.y, LOCH.x, true], [LOCH.y + LOCH.hoch, LOCH.x, false], [LOCH.y, LOCH.x - LOCH.breit, false], [LOCH.y - LOCH.hoch, LOCH.x, false]] as const) assert.equal(imLoch(y, x, FLUG.eng), geht);
});

test('In jeder Richtung über die Grenze ist man frei', () => {
  const { x0, x1, z0, z1 } = FLUGGRENZE;
  for (const [x, z, winkel] of [[x1 - 2, 20, Math.PI / 2], [x0 + 2, 20, -Math.PI / 2], [75, z0 + 2, Math.PI], [75, z1 - 2, 0]] as const) {
    const { vorfaelle } = flug(() => ({ x: 0, z: 0 }), true, { x, y: 7, z, winkel }, 3);
    assert.ok(vorfaelle.some((v) => v.art === 'frei'), `bei ${x}, ${z}`);
  }
});

test('Es sinkt immer: Weder Auf und Ab noch Kreisen gewinnt Höhe, und nach zwanzig Sekunden ist jeder unten', () => {
  const arten: [string, (s: number) => Punkt][] = [['geradeaus', () => ({ x: 0, z: 0 })], ['Nase hoch', () => ({ x: 0, z: -1 })], ['Nase runter', () => ({ x: 0, z: 1 })], ['kreist', () => ({ x: 1, z: 0 })],
    ['Auf und Ab', (s) => ({ x: 0, z: Math.sin(s * 3) > 0 ? 1 : -1 })], ['langsam auf und ab', (s) => ({ x: 0, z: Math.sin(s * 1.3) > 0 ? 1 : -1 })]];
  const dauer = Object.fromEntries(arten.map(([name, stick]) => {
    // Ohne Wände, und nach jedem Schritt zurück an dieselbe Stelle: Hier zählt nur die Höhe.
    const hier = { x: 75, z: 40 }, hoehen: number[] = [];
    let f: Lauffigur = { ...neueLauffigur({ ...hier, y: 11 }, 0), amBoden: false, luftweg: neuerFlug(false) }, s = 0;
    for (; s < 40 && f.luftweg; s += DT) { f = menschSchritt({ ...f, ...hier }, { springen: false, ...stick(s) }, DT, []).figur; hoehen.push(f.y); }
    assert.ok(Math.max(...hoehen) < FLUG.decke + 1e-6);
    for (let i = 100; i < hoehen.length; i++) assert.ok(hoehen[i]! < hoehen[i - 100]! - 1, `${name}: in fünf Sekunden mindestens einen Meter tiefer`);
    return [name, s];
  }));
  assert.ok(Object.values(dauer).every((s) => s < 20), JSON.stringify(dauer));
  assert.ok(dauer['Nase runter']! < dauer.geradeaus!);
});

test('Solange er hoch ist, greift und trifft ihn nichts, ganz tief schon', () => {
  const { r, f } = aufDemBrett(true);
  druecke(r, f);
  assert.equal(ausserReichweite(f), true);
  assert.equal(laesstSichUmwerfen(r.welt, f), false);
  f.y = FLUG.greifbar - 0.5;
  assert.equal(ausserReichweite(f), false);
  assert.equal(laesstSichUmwerfen(r.welt, f), true);
});

test('Landet er im Garten, läuft er zu Fuß weiter wie sonst', () => {
  const { r, f } = aufDemBrett(true);
  druecke(r, f);
  Object.assign(f, { x: 69.4, y: 1.2, z: 12, winkel: Math.PI });
  for (let i = 0; i < 100 && f.luftweg; i++) { lenke(r, f, {}); r.schritt(); }
  assert.equal(gemeldet(r, 'gelandet').length, 1);
  assert.deepEqual([f.ort, f.amBoden, f.liegt], ['haus', true, 0]);
  const von = f.z;
  for (let i = 0; i < 20; i++) { lenke(r, f, { z: 1 }); r.schritt(); }
  assert.ok(f.z > von + 2, 'zu Fuß weiter');
});

test('Gegen die Wand: Krach, das Flugzeug ist hin, er fällt und liegt kurz benommen da', () => {
  const { r, f } = aufDemBrett(false);
  druecke(r, f);
  for (let i = 0; i < 200 && gemeldet(r, 'absturz').length === 0; i++) { lenke(r, f, {}); r.schritt(); }
  assert.equal(f.luftweg, null);
  r.schritt();
  assert.ok(gemeldet(r, 'laerm').length >= 1);
  assert.equal(f.zustand, 'geworfen');
  for (let i = 0; i < 80 && !f.amBoden; i++) r.schritt();
  assert.ok(gemeldet(r, 'landung').at(-1)!.wucht! > 5, 'schlägt auf wie geschleudert');
  assert.ok(f.liegt > 1 && f.aufrappeln);
  assert.ok(inGarage(f));
});

test('Von der Kanone bis zur Freiheit in einem Zug, ohne ein Gartentor', () => {
  const { r, f } = kaefigAuf();
  r.welt.flieger.loch = r.welt.zeit;
  druecke(r, f);
  fuehre(r, f, () => r.welt.flieger.seil !== null, 12);
  versetze(f, { x: DECKENRING.x - 0.5, y: 0, z: DECKENRING.z });
  assert.equal(druecke(r, f), true);
  const klettert = fuehre(r, f, () => f.amBoden && f.y > 10, 30);
  assert.ok(klettert > 13 && klettert < 19, `${klettert}`);
  versetze(f, AM_FLUGZEUG);
  assert.equal(druecke(r, f), true);
  assert.deepEqual(r.sichtFuer(0).ausbrecher, [], 'noch im Haus');
  fuehre(r, f, () => f.draussenSeit !== null, 10);
  // Wer durch das Loch ist, zeigt sich dem Alien wie an jedem Ausgang, einen Augenblick lang.
  assert.deepEqual(r.sichtFuer(0).ausbrecher.map((a) => a.mensch), [f.id]);
  fuehre(r, f, () => f.ort === 'frei', 15);
  assert.deepEqual(gemeldet(r, 'ausbruch').map((e) => e.durchgang), [FLIEGERWEG.nr]);
  assert.deepEqual(gemeldet(r, 'entkommen').map((e) => [e.mensch, e.tor]), [[f.id, DARUEBER]]);
});

// ---------------------------------------------------------------- Das Loch

/** Lässt den Motor laufen und räumt danach auf, als hätte das Alien ihn repariert. */
function motor(r: Runde, f: Mensch): void {
  // Anderes geht von allein kaputt, auch dabei.
  const s = STREICHE[MOTOR]!, laeufe = (): number => gemeldet(r, 'panne').filter((e) => e.spiel === 'motor').length, vorher = laeufe();
  r.welt.uhr.rest = 200;
  for (let i = 0; i < 2000 && laeufe() === vorher; i++) {
    r.welt.pannen = [];
    if (f.zustand !== 'sabotiert') { versetze(f, { x: s.x, y: s.y, z: s.z }); druecke(r, f); }
    r.schritt();
  }
  assert.equal(laeufe(), vorher + 1);
  r.schritt();
  r.welt.pannen = [];
}

test('Beim zweiten Mal hebt das Raumschiff ab und kracht ins Rolltor; erst dann ist das Loch da, für alle gleich, auch für jemanden, der danach dazukommt', () => {
  const r = rundeMitAlien(2), f = r.welt.menschen[0]!;
  handUeber(r, { x: 5, z: 5 });
  motor(r, f);
  takte(r, 200);
  assert.deepEqual([r.welt.flieger.fehlstarts, r.welt.flieger.start, r.welt.flieger.loch], [1, null, null], 'einmal reicht nicht');
  assert.equal(gemeldet(r, 'loch').length + gemeldet(r, 'fehlstart').length, 0);
  motor(r, f);
  assert.equal(r.welt.flieger.fehlstarts, 2);
  assert.equal(gemeldet(r, 'fehlstart').length, 1);
  assert.equal(r.welt.flieger.loch, null, 'erst muss es hinfliegen');
  takte(r, Math.round((FEHLSTART.liegt + 1) * 20));
  const [e] = gemeldet(r, 'loch'), { start, loch } = r.welt.flieger;
  assert.deepEqual([e!.x, e!.y, e!.z], [LOCH.x, LOCH.y, LOCH.z]);
  assert.ok(Math.abs(loch! - start! - FEHLSTART.kracht) < 0.06, `${loch! - start!}`);
  // Niemand muss dabei gewesen sein: Alles steht im Stand, und den bekommt jeder Sitz.
  for (const s of r.sitze) assert.deepEqual([r.sichtFuer(s.nr).flieger.start, r.sichtFuer(s.nr).flieger.loch], [start, loch]);
  // Der Motor ist hin.
  const vorher = gemeldet(r, 'panne').filter((p) => p.spiel === 'motor').length;
  for (let i = 0; i < 1500; i++) { r.welt.pannen = []; r.welt.uhr.rest = 200; if (i % 20 === 0) { versetze(f, STREICHE[MOTOR]!); druecke(r, f); } r.schritt(); }
  assert.equal(gemeldet(r, 'panne').filter((p) => p.spiel === 'motor').length, vorher);
  assert.equal(r.welt.flieger.loch, loch);
});

/** Lässt das Schiff verrücktspielen, ohne dass jemand dafür im Schiff war. */
function starte(r: Runde): void {
  r.welt.flieger.fehlstarts = 1;
  (r as unknown as { melde(e: object): void }).melde({ art: 'panne', spiel: 'motor' });
}

test('Wer beim Start im Schiff, darunter oder in seiner Bahn ist, wird fortgeschleudert, benommen, und steckt danach nirgends fest', () => {
  const { x, z, boden } = RAUMSCHIFF;
  for (const [was, ort, dach] of [['am Griff', STREICHE[MOTOR]!, false], ['im Schiff', { x: x - 1, y: boden, z: z + 1 }, true], ['darunter', { x: x + 1, y: 0, z: z - 1 }, false], ['genau in der Mitte', { x, y: 0, z }, true]] as const) {
    const r = rundeMitAlien(2), f = r.welt.menschen[0]!;
    handUeber(r, { x: 5, z: 5 });
    r.welt.uhr.rest = 200;
    r.welt.dach.auf = dach;
    versetze(f, ort);
    starte(r);
    takte(r, Math.round((FEHLSTART.zuendet - 0.2) * 20));
    assert.notEqual(f.zustand, 'geworfen', `${was}: erst stottert es nur`);
    takte(r, 8);
    assert.ok(f.liegt > 0, was);
    takte(r, 120);
    assert.equal(f.ort, 'haus', was);
    assert.ok(f.liegt === 0 && f.amBoden && f.y === 0, `${was}: ${JSON.stringify([f.x, f.y, f.z, f.liegt])}`);
    assert.ok(istFrei(f.x, 0, f.z, FEST), was);
    assert.notEqual(r.welt.flieger.loch, null, was);
    const weit = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([dx, dz]) => { const von = { x: f.x, z: f.z }; for (let i = 0; i < 12; i++) { lenke(r, f, { x: dx, z: dz }); r.schritt(); } return Math.hypot(f.x - von.x, f.z - von.z); });
    assert.ok(Math.max(...weit) > 1.5, `${was}: kommt weg`);
  }
});

test('Wer dem Schiff auf dem Weg zum Tor in die Quere fliegt, stürzt ab; wer woanders fliegt, dem geht das Loch auf', () => {
  for (const [was, ort, trifft] of [['in der Bahn', ortIn({ x: 57, y: 8, z: 54 }), true], ['daneben', { ...FLUGZEUGPLATZ, y: 11 }, false]] as const) {
    const r = rundeMitAlien(2), f = r.welt.menschen[0]!;
    handUeber(r, { x: 5, z: 5 });
    starte(r);
    takte(r, Math.round((FEHLSTART.schiesst + 0.15) * 20));
    versetze(f, ort);
    f.luftweg = neuerFlug(false); f.zustand = 'fliegt'; f.amBoden = false; f.winkel = winkelIn(Math.PI / 2);
    r.schritt();
    assert.equal(gemeldet(r, 'absturz').length, trifft ? 1 : 0, was);
    assert.equal(f.luftweg === null, trifft, was);
    if (trifft) continue;
    for (let i = 0; i < 20 && r.welt.flieger.loch === null; i++) r.schritt();
    assert.ok((f.luftweg as Flug | null)?.loch, was);
  }
});

// ---------------------------------------------------------------- Der Kaugummi

/** Das Alien hat das Loch mit der Kaugummikanone verstopft und ist wieder weit weg. */
function verstopft(): { r: Runde; f: Mensch } {
  const { r, f } = kaefigAuf(), nr = oeffne(r, 'flieger');
  r.welt.schluessel.da = r.welt.schluessel.noetig;
  bewaffne(r, nr);
  assert.ok(r.handeln(r.welt.alien.sitz, { art: 'zumachen' }));
  bis(r, () => istZu(r, nr), spieler(r));
  bis(r, () => stufe(r) === null);
  handUeber(r, { x: 5, z: 5 });
  return { r, f };
}

test('Die Kaugummikanone gibt es erst, wenn Loch und Seil da sind; sie verstopft nur das Loch, und alle sehen es', () => {
  const { r } = kaefigAuf(), stand = r.welt.flieger;
  takte(r, 2);
  assert.equal(r.welt.waffen.length, 0, 'der offene Käfig allein führt nirgends hin');
  stand.loch = r.welt.zeit; takte(r, 2);
  assert.equal(r.welt.waffen.length, 0, 'ohne Seil kommt niemand hinauf');
  stand.loch = null; stand.seil = r.welt.zeit; takte(r, 2);
  assert.equal(r.welt.waffen.length, 0, 'ohne Loch kommt niemand hinaus');
  stand.loch = r.welt.zeit; takte(r, 2);
  assert.deepEqual(r.welt.waffen.map((w) => [w.art, w.durchgang]), [['kaugummi', FLIEGERWEG.nr]]);

  const zu = verstopft(), { flieger, durchgaenge, schluessel, waffen, alien } = zu.r.welt;
  assert.ok(flieger.gummi !== null && flieger.loch !== null && flieger.seil !== null, 'Loch und Seil sind noch da');
  assert.deepEqual([durchgaenge[FLIEGERWEG.nr]!.zustand, durchgaenge[FLIEGERWEG.nr]!.geflickt ?? false, schluessel.da], ['offen', false, schluessel.noetig]);
  assert.deepEqual([waffen, alien.waffe, gemeldet(zu.r, 'ausgangZu').map((e) => e.durchgang)], [[], null, [FLIEGERWEG.nr]]);
  for (const sitz of [0, 1, 2]) assert.equal(zu.r.sichtFuer(sitz).flieger.gummi, flieger.gummi);
});

test('Durch den Kaugummi fliegt niemand mehr, aber wer schon in der Luft ist, kommt hindurch', () => {
  for (const zuerst of ['Flug', 'Kaugummi'] as const) {
    const { r, f } = aufDemBrett(true);
    if (zuerst === 'Kaugummi') r.welt.flieger.gummi = r.welt.zeit;
    assert.equal(druecke(r, f), true);
    r.schritt();
    r.welt.flieger.gummi ??= r.welt.zeit;
    for (let i = 0; i < 20 * 25 && f.luftweg && f.ort !== 'frei'; i++) { lenke(r, f, zumLoch(f)); r.schritt(); }
    assert.equal(f.ort === 'frei', zuerst === 'Flug', zuerst);
  }
});

test('Mit der Hakenkanone schießt man den Kaugummi weg, daneben kracht es wie sonst, und wer gerade kreist, dem geht das Loch auf', () => {
  const { r, f } = verstopft(), g = r.welt.menschen[1]!, stand = r.welt.flieger, seil = stand.seil;
  versetze(f, KANONENPLATZ);
  assert.deepEqual(wirkungAmFlieger(f, lageVon(stand, r.welt.zeit), 'offen'), { art: 'zielen', gummi: true });
  assert.equal(druecke(r, f), true);
  for (let i = 0; i < 40; i++) { lenke(r, f, { x: 1 }); r.schritt(); }
  lenke(r, f, { x: 1, zieht: true }); r.schritt(); r.schritt();
  const daneben = gemeldet(r, 'haken').at(-1)!;
  assert.deepEqual([daneben.trifft, daneben.gummi, stand.gummi !== null, gemeldet(r, 'laerm').length > 0], [false, true, true, true]);
  nah(daneben.z, LOCH.z, 0.5, 'am Tor'); assert.ok(daneben.x > LOCH.x + LOCH.breit, 'rechts neben dem Loch');
  versetze(g, ortIn({ x: 50, y: 11, z: 55 }));
  g.luftweg = neuerFlug(false); g.zustand = 'fliegt'; g.amBoden = false;
  fuehre(r, f, () => stand.gummi === null, 14);
  const e = gemeldet(r, 'haken').at(-1)!;
  assert.deepEqual([e.trifft, e.gummi, gemeldet(r, 'geplatzt').length, stand.seil, stand.loch !== null], [true, true, 1, seil, true]);
  assert.ok(imLoch(e.y, e.x, 0));
  if (g.luftweg?.art === 'flug') assert.equal(g.luftweg.loch, true);
  assert.equal(f.luftweg, null);
  // Danach ist die Kanone wieder zu nichts gut, und das Alien bekommt nach einer Pause eine neue.
  assert.equal(wirkungAmFlieger(f, lageVon(stand, r.welt.zeit), 'offen')?.art === 'zielen', false);
  bis(r, () => r.welt.waffen.length > 0);
  assert.equal(r.welt.waffen[0]!.art, 'kaugummi');
});

test('Solange das Schiff unterwegs ist, kann das Alien den Motor nicht anfassen, danach schon', () => {
  const r = rundeMitAlien(2), { sitz } = r.welt.alien;
  r.welt.uhr.rest = 200;
  r.welt.pannen = [{ spiel: 'motor', seit: r.welt.zeit }];
  starte(r);
  handUeber(r, STATIONEN.motor);
  takte(r, 20);
  assert.equal(r.handeln(sitz, { art: 'reparieren', spiel: 'motor' }), false);
  takte(r, Math.round(FEHLSTART.liegt * 20));
  handUeber(r, STATIONEN.motor);
  assert.equal(r.handeln(sitz, { art: 'reparieren', spiel: 'motor' }), true);
});

// ---------------------------------------------------------------- Maße

test('Nichts davon steht im Weg, und die Nummern der anderen Durchgänge bleiben', () => {
  for (const [was, p] of [['Käfig', KANONENPLATZ], ['Seil', { ...DECKENRING, y: 0 }], ['Rohr unten', STEIGROHR.unten], ['Rohr oben', STEIGROHR.oben], ['Brett', FLUGBRETT.steig], ['Flugzeug', FLUGZEUGPLATZ]] as const) assert.ok(istFrei(p.x, p.y, p.z, FEST), was);
  assert.equal(GRUND.x1, FLUGGRENZE.x1);
  assert.deepEqual([FLIEGERWEG.nr, STEIGWEG.nr, DURCHGAENGE.length], [45, 46, 55]);
});
