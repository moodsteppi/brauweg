/** Tropfstadt unter der Badewanne: ein Ort für sich, in den man hineinläuft, in dem man überall herumklettert und aus dem man immer wieder herauskommt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEST, flaecheUnter, istFrei, istVerdeckt, kreisGegen, liegtUeber, stehtImWeg, unterkante } from '../src/jagd/arena.js';
import { WANNE } from '../src/jagd/badezimmer.js';
import { BECKEN, HAHN } from '../src/jagd/badmoebel.js';
import { menschSchritt, neueLauffigur } from '../src/jagd/bewegung.js';
import { imRohr, ROHREBENE } from '../src/jagd/rohre.js';
import type { Runde } from '../src/jagd/runde.js';
import {
  ABFLUSS, ARMENVIERTEL, AUFBAUTEN, BAUCH, BAUPLAETZE, BAUSTOFFE, DACHWEGE, FARBTOENE, FUNDORTE, KANAL, LAEDEN, LEITUNG, PFLASTER, ROHRHOF, ROHRWOHNUNGEN, STADTEINGANG, STADTFEST, STADTHUB, STADTKOERPER, STADTRAND, STEGE, TONNEN, TORHOEHE, WASSERRAD, WASSERWERK,
  aufStadtgrund, enge, imKanal, imStadt, oertlich, stadtDavor, stadtDrin, stadtOrt, stadtplan, wasserdruck,
} from '../src/jagd/stadt.js';
import { HAENDLER, STADTWERTE, TUSCHELN, abnehmer, stadtAus } from '../src/jagd/stadtleben.js';
import { heimweg, stadtnetz } from '../src/jagd/stadtnetz.js';
import { untenDrin } from '../src/jagd/tunnel.js';
import type { Eingabe, Lauffigur, Mensch, Punkt3 } from '../src/jagd/typen.js';
import { vorDurchgang } from '../src/jagd/tun.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, GARTENWERTE, HORCHEN, MENSCH, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, gemeldet, greife, handUeber, raeumeAus, runde, rundeMitAlien, takte } from './jagd-hilfe.js';

const SUED = E(0, 1), NORD = E(0, -1);
/** Steckt niemand in etwas, und steht er auf etwas? */
function steckt(f: Lauffigur): string | null {
  if (!aufStadtgrund(f.x, f.z, MENSCH.radius)) return 'jenseits vom Rand';
  if (f.gang) return null;
  const in_ = STADTFEST.find((k) => stehtImWeg(k, f.y, MENSCH.stufe) && kreisGegen(f.x, f.z, MENSCH.radius - 0.01, k));
  if (in_ && !f.hochzug) return `in ${in_.id}`;
  return f.amBoden && Math.abs((flaecheUnter(f.x, f.z, f.y, STADTFEST)?.y ?? NaN) - f.y) > 1e-6 ? 'steht in der Luft' : null;
}
function lauf(start: Punkt3 | Lauffigur, n: number, was: (i: number, f: Lauffigur) => Eingabe, halt: (f: Lauffigur) => boolean = () => false): Lauffigur {
  let f = 'vx' in start ? start : neueLauffigur(start);
  for (let i = 0; i < n && !halt(f); i++) f = menschSchritt(f, was(i, f), DT, FEST).figur;
  return f;
}
const hier = (x: number, y: number, z: number): Punkt3 => stadtOrt(x, y, z);

/** Wo er im Bild ist: Dort liegt die Stadt auf ihrer wahren Höhe unter der Wanne (ebene.ts). */
const imBild = (f: Punkt3): Punkt3 => ({ x: f.x, y: imStadt(f.y) ? f.y - STADTHUB : f.y, z: f.z });

test('hinein und heraus läuft man wie durch eine offene Tür: kein Durchgang, keine Führung, kein Sprung, in jedem Takt so schnell wie vorher', () => {
  assert.ok(istFrei(stadtDavor.x, 0, stadtDavor.z, FEST), 'vor dem Loch ist Platz');
  const vonFern = { ...stadtDavor, z: stadtDavor.z - 2 };
  for (const [von, will] of [[vonFern, SUED], [stadtOrt(0, TORHOEHE, 0.9), NORD]] as const) {
    let f = lauf(von, 3, () => will), wechsel = 0;
    for (let i = 0; i < 12; i++) {
      const g = menschSchritt(f, will, DT, FEST), vor = imBild(f), nach = imBild(g.figur);
      assert.deepEqual(g.vorfaelle, [], 'nichts geschieht dabei, was man hörte');
      assert.ok(g.figur.gang === null && g.figur.amBoden && g.figur.winkel === f.winkel);
      assert.ok(Math.abs(nach.z - vor.z - will.z * MENSCH.tempo * DT) < 1e-9 && nach.x === vor.x && Math.abs(nach.y - vor.y) < 1e-9, `Takt ${i}: ${JSON.stringify([vor, nach])}`);
      wechsel += +(imStadt(f.y) !== imStadt(g.figur.y));
      f = g.figur;
      if (will === NORD ? imBild(f).z < stadtDavor.z - 0.5 : oertlich(f).z > 0.6) break;
    }
    assert.equal(wechsel, 1);
  }
  const drin = lauf(vonFern, 60, () => SUED, (g) => oertlich(g).z > 0.5);
  assert.ok(untenDrin(drin.y) && !imRohr(drin.y) && imRohr(ROHREBENE) && !imStadt(ROHREBENE) && !imStadt(0));
  assert.ok(istVerdeckt(drin.x, drin.y, drin.z, []), 'unten sieht das Alien niemanden');
  assert.equal(vorDurchgang(drin), null);
});

test('auf der Schwelle hin und her, springend, schräg und wild: Im Bild bewegt er sich nie weiter, als er laufen oder fallen kann', () => {
  for (let samen = 0; samen < 40; samen++) {
    const zufall = zufallAus(500 + samen);
    let f = neueLauffigur({ x: STADTEINGANG.x + (zufall() - 0.5) * 2, y: 0, z: STADTEINGANG.z - 0.6 }), e: Eingabe = E(), rest = 0, wechsel = 0;
    for (let i = 0; i < 900; i++) {
      if (rest-- <= 0) {
        // Meist zum Loch hin oder davon weg, sonst liefe er nur im Bad umher.
        const o = oertlich(imStadt(f.y) ? f : { ...f, y: 0 }), w = Math.atan2(-o.x + (zufall() - 0.5), -o.z + (zufall() < 0.5 ? 0.5 : -0.9)) + (zufall() - 0.5) * 1.2;
        e = E(Math.sin(w), Math.cos(w)); rest = 2 + Math.floor(zufall() * 14);
      }
      const g = menschSchritt(f, { ...e, springen: zufall() < 0.3 }, DT, FEST).figur, vor = imBild(f), nach = imBild(g);
      // Weiter drinnen stehen Stufen und Häuser; dort gilt, was überall gilt.
      if (Math.abs(vor.z - STADTEINGANG.z) < 0.6) assert.ok(Math.hypot(nach.x - vor.x, nach.z - vor.z) <= MENSCH.tempo * DT + 0.27 && Math.abs(nach.y - vor.y) < 0.6, `Samen ${samen}, Takt ${i}: ${JSON.stringify([vor, nach])}`);
      assert.ok(!g.gang && (imStadt(g.y) ? steckt(g) === null : g.y >= 0));
      wechsel += +(imStadt(f.y) !== imStadt(g.y));
      f = g;
    }
    assert.ok(wechsel >= 4, `Samen ${samen}: nur ${wechsel} Mal über die Schwelle`);
  }
});

test('wer daneben gegen die Wannenfront läuft, zu hoch springt oder im Flitzer sitzt, bleibt draußen', () => {
  const drinnen = (von: Punkt3, will: Eingabe, n = 12): boolean => imStadt(lauf(von, n, () => will).y);
  const vor = { x: STADTEINGANG.x, y: 0, z: STADTEINGANG.z - 0.3 };
  assert.ok(drinnen(vor, SUED) && drinnen({ ...vor, x: vor.x + 0.3 }, SUED));
  assert.ok(!drinnen({ ...vor, x: vor.x + 1.2 }, SUED) && !drinnen(vor, E(1, 0)) && !drinnen(vor, NORD));
  assert.ok(!drinnen({ ...vor, y: 1.2 }, SUED, 1));
  const imAuto = neueLauffigur(vor);
  imAuto.fahrt = { tempo: 3, rest: 1 } as unknown as Lauffigur['fahrt'];
  assert.ok(!imStadt(menschSchritt(imAuto, SUED, DT, FEST).figur.y));
});

test('die Stadt bleibt im Hohlraum unter der Wanne, und ihr Himmel ist der echte Bauch des Beckens', () => {
  const welt = (x: number, z: number): [number, number] => [STADTEINGANG.x + x, STADTEINGANG.z + z];
  const [x0, z0] = welt(STADTRAND.x0, STADTRAND.z0), [x1, z1] = welt(STADTRAND.x1, STADTRAND.z1);
  assert.ok(x0 > WANNE.x0 && x1 < WANNE.x1 && z0 > WANNE.z0 && z1 < WANNE.z1 && STADTRAND.decke - TORHOEHE < WANNE.rand);
  assert.ok(Math.abs(BAUCH.y - TORHOEHE - BECKEN.grund) < 0.1, 'Er hängt so tief wie in echt.');
  const [bx0, bz0] = welt(BAUCH.x0, BAUCH.z0), [bx1, bz1] = welt(BAUCH.x1, BAUCH.z1);
  assert.ok(Math.max(Math.abs(bx0 - BECKEN.x0), Math.abs(bx1 - BECKEN.x1), Math.abs(bz0 - BECKEN.z0), Math.abs(bz1 - BECKEN.z1)) < 0.2);
  // Darunter kann man aufrecht stehen und springen, und auf jeder Hütte gerade noch stehen.
  assert.ok(BAUCH.y - PFLASTER > MENSCH.hoehe + MENSCH.sprung);
  for (const p of BAUPLAETZE) if (p.viertel === 'arm' && !p.immer) assert.ok(p.y0 + p.h + MENSCH.hoehe < BAUCH.y, p.id);
});

test('von überall, wo man stehen kann, kommt man ohne Können wieder hinaus', () => {
  const { stellen } = stadtnetz();
  assert.ok(stellen.length > 600, `${stellen.length}`);
  // Auf die hohen Dächer kommt niemand hinauf, also muss auch niemand herunter.
  assert.deepEqual(stellen.filter((s) => s.weit === Infinity).map(oertlich).filter((o) => !BAUPLAETZE.some((p) => p.spitz && Math.abs(p.y0 + p.h - o.y) < 1e-6 && Math.abs(p.x - o.x) <= p.b / 2 && Math.abs(p.z - o.z) <= p.t / 2)), []);
  // Und wirklich gelaufen, nicht nur gerechnet: ein Bot, der nur dem Weg folgt.
  for (const s of stellen) {
    if (s.nr % 23 || s.weit === Infinity) continue;
    const f = lauf(s, 40 * TAKT, (i, g) => ({ ...(heimweg(g) ?? { x: 0, z: 0 }), springen: g.tempo < 0.2 && i % 30 === 29 }), (g) => !imStadt(g.y) && !g.gang);
    assert.ok(!imStadt(f.y), `hängt von ${JSON.stringify(oertlich(s))} bei ${JSON.stringify(oertlich(f))}`);
  }
});

test('60.000 wilde Eingaben: nie in etwas, nie jenseits vom Rand, nie eingeklemmt, und bis auf die Dächer', () => {
  const zufall = zufallAus(11), oben = new Set<string>();
  let f = neueLauffigur(stadtDrin), e: Eingabe = E(), rest = 0;
  for (let i = 0; i < 60_000; i++) {
    if (rest-- <= 0) { const w = Math.floor(zufall() * 16) * (Math.PI / 8); e = E(Math.sin(w), Math.cos(w)); rest = 4 + Math.floor(zufall() * 40); }
    // Alle paar Minuten woanders hin, sonst käme er selten über den Marktplatz hinaus.
    if (i % 1500 === 0) { const s = stadtnetz().stellen.filter((q) => q.weit < Infinity); f = neueLauffigur(s[Math.floor(zufall() * s.length)]!); }
    f = menschSchritt(f, { ...e, springen: zufall() < 0.4, zieht: zufall() < 0.3 }, DT, FEST).figur;
    if (!imStadt(f.y) && !f.gang) f = neueLauffigur(stadtDrin);
    assert.equal(imStadt(f.y) ? steckt(f) : null, null, `Takt ${i} bei ${JSON.stringify(oertlich(f))}`);
    if (f.amBoden && imStadt(f.y)) oben.add(flaecheUnter(f.x, f.z, f.y, STADTFEST)!.id);
  }
  assert.ok(BAUPLAETZE.filter((p) => oben.has(p.id)).length >= 8, `nur auf ${[...oben].join(', ')}`);
});

test('über die Dächer: die Tonnen hinauf, über die Bretter, zum Hof am Steigrohr und am Nordrand bis unter den Wannenrand', () => {
  const nach = (von: Lauffigur, x: number, y: number, z: number, springt = true): Lauffigur => {
    const p = hier(x, y, z), da = (g: Lauffigur): boolean => g.amBoden && Math.abs(g.y - p.y) < 0.02 && Math.hypot(g.x - p.x, g.z - p.z) < 0.12;
    const f = lauf(von, 6 * TAKT, (i, g) => { const dx = p.x - g.x, dz = p.z - g.z, l = Math.hypot(dx, dz); return E((dx / l) * Math.min(1, l * 4), (dz / l) * Math.min(1, l * 4), springt && i % 12 < 6); }, da);
    assert.ok(da(f), `kommt nicht nach ${JSON.stringify([x, y, z])}, steht bei ${JSON.stringify(oertlich(f))}`);
    return f;
  };
  let f = neueLauffigur(hier(4.7, PFLASTER, 4.3));
  for (const w of TONNEN) f = nach(f, w.x + (w.x - ABFLUSS.x) * 0.1, w.y, w.z + (w.z - ABFLUSS.z) * 0.1);
  const [brett, , feile] = DACHWEGE;
  f = nach(f, 2.6, brett!.y, 2.81, false);
  nach(f, 1.9, PFLASTER + 1.3, 2.4, false);
  // Vom Tor auf die erste Hütte und über die nächste zum Hof.
  f = neueLauffigur(hier(-0.4, TORHOEHE, 0.6));
  f = nach(f, -1.1, PFLASTER + 1.25, 1.5);
  f = nach(f, -1.1, PFLASTER + 1.15, 2.7, false);
  nach(f, -1.8, ROHRHOF.y, 2.9, false);
  f = neueLauffigur(hier(4.9, PFLASTER, 1.35));
  f = nach(f, 5, PFLASTER + 1.4, 0.5);
  nach(f, 6.3, PFLASTER + 2.9, 0.5);
  nach(neueLauffigur(hier(7.7, PFLASTER + 1.3, 2.6)), (feile!.x0 + feile!.x1) / 2, PFLASTER + 1.4, 0.5);
});

test('zwei Viertel: Reich wohnt am Rand und am Rohr, wo es hoch ist, Arm unter dem Bauch; jedes baut mit eigenen Sachen', () => {
  const unterm = (p: { x: number; z: number }): boolean => p.x > BAUCH.x0 && p.x < BAUCH.x1 && p.z > BAUCH.z0 && p.z < BAUCH.z1;
  for (const p of BAUPLAETZE) if (p.immer !== 'stand') assert.equal(unterm(p), p.viertel === 'arm', p.id);
  const hoch = (v: string): number => { const l = BAUPLAETZE.filter((p) => p.viertel === v && !p.immer); return l.reduce((s, p) => s + p.h, 0) / l.length; };
  assert.ok(hoch('reich') > 2.5 * hoch('arm'));
  for (const a of AUFBAUTEN) assert.ok(BAUPLAETZE.find((p) => p.id === a.auf)!.viertel === 'arm' && BAUCH.y - a.y < 0.1);
  assert.deepEqual([enge(ABFLUSS.x, ABFLUSS.z), enge(8.5, 3.4), enge(1.5, 3.3), enge(-2.2, 3.3)], [1, 1, 1, enge(-2.2, 3.3)]);
  assert.ok(ARMENVIERTEL.length === 3 && enge(11, 3) < 0.4 && enge(-2.3, 3.3) < 0.1 && enge(0, 5.3) < 0.1);
  const gemeinsam = [...BAUSTOFFE.reich.kiste, ...BAUSTOFFE.reich.rund].filter((b) => ([...BAUSTOFFE.arm.kiste, ...BAUSTOFFE.arm.rund] as string[]).includes(b));
  assert.deepEqual(gemeinsam, []);
});

test('die Rohre stimmen von Anfang bis Ende: aus dem Boden durch das Glas bis in den Fuß des Wasserhahns, und der Abfluss vom Becken in den Boden', () => {
  const { r, herein, hinauf } = LEITUNG;
  for (const l of [herein, hinauf]) for (let i = 1; i < l.length; i++) {
    const a = l[i - 1]!, b = l[i]!;
    assert.equal([a.x - b.x, a.y - b.y, a.z - b.z].filter((d) => Math.abs(d) > 1e-9).length, 1, 'jedes Stück läuft gerade, jeder Knick ist ein Knie');
    // Unterwegs steht es niemandem im Weg: Es liegt am Boden im Wasserwerk oder über allen Köpfen.
    if (a.y === b.y && a.y > 2) assert.ok(a.y - r > ROHRHOF.y + MENSCH.hoehe && a.y + r < BAUCH.y);
  }
  assert.equal(herein[0]!.y, 0);
  assert.deepEqual([herein[herein.length - 1]!.x, hinauf[0]!.x], [WASSERWERK.x + WASSERWERK.halb, WASSERWERK.x - WASSERWERK.halb]);
  const oben = hinauf[hinauf.length - 1]!, x = STADTEINGANG.x + oben.x, z = STADTEINGANG.z + oben.z;
  assert.ok(oben.y === STADTRAND.decke && Math.abs(z - HAHN.z) < 1e-9 && Math.abs(x - HAHN.x) + r < 0.5, 'Der Fuß des Hahns ist einen Meter breit.');
  assert.ok(oben.x + r < BAUCH.x0, 'Es geht am Becken vorbei, nicht hindurch.');
  // Das Rad passt ins Glas, und zwischen beidem ist Luft.
  assert.ok(Math.hypot(WASSERRAD.r / WASSERWERK.hoch, WASSERRAD.breit / 2 / WASSERWERK.tief) < 0.95 && WASSERRAD.r < WASSERWERK.halb - 0.1);
  for (const w of ROHRWOHNUNGEN) assert.ok(Math.hypot(w.x - oben.x, w.z - oben.z) < r + w.r + 0.6 && w.y0 >= ROHRHOF.y && w.y < STADTRAND.decke && w.x - w.r >= STADTRAND.x0 - 0.01 && w.x + w.r < BAUCH.x0);
  for (const t of TONNEN) assert.ok(Math.hypot(t.x - ABFLUSS.x, t.z - ABFLUSS.z) <= ABFLUSS.r + t.r + 0.02);
  assert.ok(Math.abs(STADTEINGANG.x + ABFLUSS.x - (BECKEN.x0 + BECKEN.x1) / 2) < 1 && Math.abs(STADTEINGANG.z + ABFLUSS.z - (BECKEN.z0 + BECKEN.z1) / 2) < 0.1, 'Er sitzt unter dem Stöpsel.');
});

test('durch den Kanal watet man langsamer, und mit einem Schritt steht man wieder auf dem Pflaster', () => {
  const im = neueLauffigur(hier(8.5, 0, (KANAL.z0 + KANAL.z1) / 2));
  assert.ok(imKanal(im) && !imKanal(hier(8.5, PFLASTER, 1.2)));
  const f = menschSchritt(im, E(1, 0), DT, FEST).figur;
  assert.ok(Math.abs(f.tempo - MENSCH.tempo * GARTENWERTE.waten) < 1e-6);
  assert.equal(oertlich(lauf(im, 20, () => NORD)).y.toFixed(3), PFLASTER.toFixed(3));
});

test('alles steht auf etwas oder hängt am Becken', () => {
  for (const f of STADTKOERPER) {
    const u = unterkante(f);
    // Bauch und Rand sind das Becken selbst, der Sturz ist die Wannenfront.
    if (['grund', 'bauch', 'wannenrand', 'sturz'].includes(f.id) || u < 0.01) continue;
    const traeger = STADTKOERPER.some((g) => g !== f && Math.abs(g.x - f.x) <= (g.b + f.b) / 2 + 0.02 && Math.abs(g.z - f.z) <= (g.t + f.t) / 2 + 0.02 && g.y >= u - 0.3 && unterkante(g) <= f.y);
    assert.ok(traeger, `${f.id} schwebt`);
  }
  for (const p of BAUPLAETZE) assert.ok(p.x - p.b / 2 >= STADTRAND.x0 - 1e-9 && p.x + p.b / 2 <= STADTRAND.x1 + 1e-9 && p.z - p.t / 2 >= STADTRAND.z0 - 1e-9 && p.z + p.t / 2 <= STADTRAND.z1 + 1e-9, p.id);
  // Unter Brettern und Stegen geht man hindurch, ohne sich zu bücken.
  for (const w of DACHWEGE) assert.ok(unterkante(STADTKOERPER.find((f) => f.id === w.id)!) >= PFLASTER + MENSCH.hoehe);
  assert.ok(STEGE.every((s) => s.x - s.b / 2 > KANAL.x0 && s.x + s.b / 2 < KANAL.x1));
});

test('der Zufall der Runde baut die Stadt, für alle gleich: jeder Laden kommt vor, jedes Haus, und jede Runde sieht anders aus', () => {
  const einmal = JSON.stringify(stadtplan(77));
  assert.equal(einmal, JSON.stringify(stadtplan(77)));
  assert.notEqual(einmal, JSON.stringify(stadtplan(78)));
  for (let w = 0; w < 200; w++) {
    const plan = stadtplan(w * 7919);
    assert.equal(plan.length, BAUPLAETZE.length);
    assert.equal(new Set(plan.map((h) => h.laden).filter(Boolean)).size, LAEDEN.length, 'jeder Laden');
    assert.equal(new Set(plan.map((h) => h.bau).filter(Boolean)).size, Object.values(BAUSTOFFE).reduce((n, b) => n + b.kiste.length + b.rund.length, 0), 'jede Bauweise');
    for (const p of BAUPLAETZE) {
      const h = plan[p.nr]!;
      assert.ok(h.ton >= 0 && h.ton < FARBTOENE && (h.laden !== null) === (p.theke !== null || p.immer === 'stand'));
      assert.ok(p.immer ? h.bau === null : (BAUSTOFFE[p.viertel][p.form] as readonly string[]).includes(h.bau!));
      // Was oben rund oder schmal ist, steht nur, wo niemand hinaufkommt.
      if (h.bau === 'tube' || h.bau === 'shampoo' || h.bau === 'badekugel') assert.ok(p.spitz);
    }
  }
  assert.ok(LAEDEN.length >= 12);
});

// ---------------------------------------------------------------- Was darin gilt

const inDieStadt = (r: Runde, f: Mensch, p: Punkt3 = stadtDrin): void => { versetze(f, p); r.schritt(); };
const alienHoert = (r: Runde): number => gemeldet(r, 'laerm').length;

test('die Hand kommt nicht hinein, und die Welle findet nur, wer sich bewegt', () => {
  const r = rundeMitAlien(2), f = r.welt.menschen[0]!;
  raeumeAus(r);
  inDieStadt(r, f);
  handUeber(r, { x: f.x, z: f.z });
  greife(r, { x: f.x, z: f.z });
  takte(r, TAKT);
  assert.equal(gemeldet(r, 'gegriffen').length, 0);
  assert.equal(r.sichtFuer(r.welt.alien.sitz).menschen.find((m) => m.id === f.id), undefined, 'das Alien sieht ihn nicht');
  assert.equal(stadtAus(r.sichtFuer(r.welt.alien.sitz)), null, 'und weiß auch nichts von der Stadt');
  const horche = (e: Eingabe): number => {
    const vorher = gemeldet(r, 'echo').filter((x) => x.mensch === f.id).length;
    r.welt.alien.horchPause = 0;
    r.handeln(r.welt.alien.sitz, { art: 'horchen' });
    for (let i = 0; i < (HORCHEN.weite / HORCHEN.tempo + 0.5) * TAKT; i++) { r.handeln(1, { art: 'laufen', ...e }); r.schritt(); }
    return gemeldet(r, 'echo').filter((x) => x.mensch === f.id).length - vorher;
  };
  inDieStadt(r, f, hier(-1, PFLASTER, 5));
  assert.equal(horche(E()), 0);
  assert.equal(horche(E(0.5, 0.05)), 1);
});

test('nach einer halben Minute tuscheln sie, nach vierzig Sekunden läutet die Glocke, wieder und wieder, bis er geht', () => {
  const r = rundeMitAlien(2), f = r.welt.menschen[0]!, stufen = (): string[] => gemeldet(r, 'stadt').map((e) => e.was);
  raeumeAus(r);
  inDieStadt(r, f);
  const leise = alienHoert(r);
  takte(r, Math.round((STADTWERTE.geduld - STADTWERTE.vorher - 1) * TAKT));
  assert.deepEqual(stufen(), []);
  takte(r, 2 * TAKT);
  assert.deepEqual(stufen(), ['warnt']);
  assert.ok(stadtAus(r.sichtFuer(1))!.unruhe[f.id]! >= TUSCHELN);
  assert.equal(alienHoert(r), leise, 'noch hört das Alien nichts');
  takte(r, Math.round(STADTWERTE.vorher * TAKT));
  assert.deepEqual(stufen(), ['warnt', 'laeutet']);
  assert.equal(alienHoert(r), leise + 1);
  takte(r, Math.round(2 * STADTWERTE.wieder * TAKT));
  assert.equal(stufen().filter((s) => s === 'laeutet').length, 3);
  // Kurz hinaus genügt nicht, eine halbe Minute schon.
  versetze(f, stadtDavor); takte(r, TAKT); inDieStadt(r, f); takte(r, 2 * TAKT);
  assert.equal(stufen().filter((s) => s === 'laeutet').length, 4);
  versetze(f, stadtDavor); takte(r, Math.ceil(STADTWERTE.geduld / STADTWERTE.vergessen) * TAKT + 1);
  inDieStadt(r, f); takte(r, 20 * TAKT);
  assert.equal(stufen().filter((s) => s === 'laeutet').length, 4);
});

test('der Handel: Fund auflesen, zum richtigen Laden, und ein Werkzeug steht auf der Karte; je Runde einmal', () => {
  for (let s = 0; s < 12; s++) {
    const r = runde(2, 100 + s), f = r.welt.menschen[0]!, lage = () => stadtAus(r.sichtFuer(1))!;
    raeumeAus(r); r.schritt();
    const { wurf, fund } = lage(), o = FUNDORTE[fund!.ort]!, ziele = abnehmer(wurf, fund!.art);
    assert.ok(ziele.length > 0 && HAENDLER[fund!.art]);
    const p = hier(o.x, o.y, o.z);
    assert.equal(flaecheUnter(p.x, p.z, p.y + 0.01, STADTFEST)?.y.toFixed(3), p.y.toFixed(3), `Fundort ${fund!.ort} liegt auf`);
    // Ohne den Fund geschieht am Laden nichts.
    const vorLaden = stadtnetz().stellen.find((q) => { const l = oertlich(q); return Math.abs(l.y - ziele[0]!.y) < 0.1 && Math.hypot(l.x - ziele[0]!.x, l.z - ziele[0]!.z) < 1; })!;
    inDieStadt(r, f, vorLaden); takte(r, 3);
    assert.equal(lage().fund!.mensch, null);
    inDieStadt(r, f, p); takte(r, 2);
    assert.equal(lage().fund!.mensch, f.id);
    const vorher = r.welt.werkzeuge.filter((w) => w.gesehen).length;
    inDieStadt(r, f, vorLaden); takte(r, 2);
    assert.ok(lage().fund!.fertig);
    assert.equal(r.welt.werkzeuge.filter((w) => w.gesehen).length, vorher + 1);
    assert.equal(gemeldet(r, 'werkzeugGesehen').length, vorher + 1);
    inDieStadt(r, f, p); inDieStadt(r, f, vorLaden); takte(r, 5);
    assert.equal(r.welt.werkzeuge.filter((w) => w.gesehen).length, vorher + 1);
  }
});

test('jeder Fundort liegt auf etwas, und man kommt hin', () => {
  for (const [nr, o] of FUNDORTE.entries()) {
    const p = hier(o.x, o.y, o.z);
    assert.ok(istFrei(p.x, p.y, p.z, STADTFEST) && STADTFEST.some((k) => Math.abs(k.y - p.y) < 1e-6 && liegtUeber(k, p.x, p.z)), `Fundort ${nr}`);
  }
});

test('ein Bot, der hineingerät, findet heraus', () => {
  const r = runde(2, 5, true), f = r.welt.menschen[0]!;
  for (const o of [stadtDrin, hier(6.3, PFLASTER + 2.9, 0.5), hier(11.1, PFLASTER, 5.2), hier(7.1, 0, 2.05), hier(8.25, PFLASTER, 4.15)]) {
    versetze(f, o);
    let n = 0;
    while (imStadt(f.y) && n++ < 40 * TAKT) r.schritt();
    assert.ok(!imStadt(f.y), `hängt bei ${JSON.stringify(oertlich(f))}`);
  }
});

test('irgendwo im Haus läuft immer Wasser; ist der Hahn an der Wanne auf, strömt es durch die Leitung', () => {
  const druck = (auf: boolean, ueber: number): number => wasserdruck({ wanne: { ueber, auf } });
  assert.deepEqual([druck(false, 0), druck(true, 0), druck(true, 1)], [0.4, 1, 1]);
  assert.equal(druck(false, 1), 0.4, 'Der Hahn zählt, nicht die Pfütze.');
});
