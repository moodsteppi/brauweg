/** Tropfstadt unter der Badewanne: ein Ort für sich, in den man hineinläuft, in dem man überall herumklettert und aus dem man immer wieder herauskommt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, FEST, STADTGAENGE, ankunft, flaecheUnter, istFrei, istVerdeckt, kreisGegen, liegtUeber, stehtImWeg, unterkante } from '../src/jagd/arena.js';
import { menschSchritt, neueLauffigur } from '../src/jagd/bewegung.js';
import { imRohr, ROHREBENE } from '../src/jagd/rohre.js';
import type { Runde } from '../src/jagd/runde.js';
import {
  ABFLUSS, AUFZUG, BAUPLAETZE, BRUNNEN, FARBTOENE, FUNDORTE, GERUESTE, KANAL, KISTENBAU, LAEDEN, PFLASTER, STADTEBENE, STADTEINGANG, STADTFEST, STADTKOERPER, STADTRAND, STAPEL, TERRASSE, TORHOEHE, TURMBAU,
  aufStadtgrund, imKanal, imStadt, oertlich, stadtDavor, stadtDrin, stadtOrt, stadtVoraus, stadtplan, wasserdruck,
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

test('hinein und heraus geht es ohne Knopf, geradeaus durch das Loch in der Wannenfront', () => {
  assert.ok(istFrei(stadtDavor.x, 0, stadtDavor.z, FEST), 'vor dem Loch ist Platz');
  let f = lauf(stadtDavor, 60, () => SUED, (g) => imStadt(g.y) && !g.gang);
  assert.deepEqual([f.x, f.y, f.z], [stadtDrin.x, stadtDrin.y, stadtDrin.z]);
  assert.ok(untenDrin(f.y) && !imRohr(f.y) && imRohr(ROHREBENE) && !imStadt(ROHREBENE) && !imStadt(0));
  assert.ok(istVerdeckt(f.x, f.y, f.z, []), 'unten sieht das Alien niemanden');
  assert.equal(vorDurchgang(f), null);
  f = lauf(f, 60, () => NORD, (g) => !imStadt(g.y) && !g.gang);
  assert.ok(f.y === 0 && Math.abs(f.x - STADTEINGANG.x) < 0.01 && f.z < STADTEINGANG.z);
});

test('wer am Loch vorbeiläuft, schräg kommt, springt oder daneben steht, bleibt draußen', () => {
  const vor = { x: STADTEINGANG.x, y: 0, z: STADTEINGANG.z - 0.3 };
  assert.ok(stadtVoraus(vor, SUED));
  for (const [p, l] of [[vor, E(1, 0)], [vor, E(0.8, 0.6)], [vor, NORD], [vor, E(0, 0.2)], [{ ...vor, x: vor.x + 0.6 }, SUED], [{ ...vor, z: vor.z - 0.4 }, SUED], [{ ...vor, y: 1 }, SUED]] as const) assert.equal(stadtVoraus(p, l), null, JSON.stringify([p, l]));
  assert.equal(STADTGAENGE.stadtloch.unten && STADTGAENGE.stadtaufzug.unten && !STADTGAENGE.stadtloch.hinaus, true);
});

test('der Aufzug: unten nordwärts darauf, oben südwärts; danach steht man auf der anderen Ebene', () => {
  const hoch = lauf(hier(AUFZUG.unten.x, PFLASTER, AUFZUG.unten.z), 120, (i) => (i < 40 ? NORD : E()), (g) => g.gang === null && g.y > STADTEBENE + 4);
  assert.deepEqual(oertlich(hoch).y.toFixed(3), TORHOEHE.toFixed(3));
  const tief = lauf(hoch, 120, () => SUED, (g) => g.gang === null && g.y < STADTEBENE + 1);
  assert.equal(oertlich(tief).y.toFixed(3), PFLASTER.toFixed(3));
  for (const g of Object.values(STADTGAENGE)) for (const rueck of [false, true]) { const p = ankunft(g, rueck); if (imStadt(p.y)) assert.ok(istFrei(p.x, p.y, p.z, STADTFEST) && flaecheUnter(p.x, p.z, p.y, STADTFEST)?.y === p.y); }
});

test('von überall, wo man stehen kann, kommt man ohne Können wieder hinaus', () => {
  const { stellen } = stadtnetz();
  assert.ok(stellen.length > 3000);
  assert.deepEqual(stellen.filter((s) => s.weit === Infinity).map(oertlich), []);
  // Und wirklich gelaufen, nicht nur gerechnet: ein Bot, der nur dem Weg folgt.
  for (const s of stellen) {
    if (s.nr % 41) continue;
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
    if (i % 1500 === 0) { const s = stadtnetz().stellen; f = neueLauffigur(s[Math.floor(zufall() * s.length)]!); }
    f = menschSchritt(f, { ...e, springen: zufall() < 0.4, zieht: zufall() < 0.3 }, DT, FEST).figur;
    if (!imStadt(f.y) && !f.gang) f = neueLauffigur(stadtDrin);
    assert.equal(imStadt(f.y) ? steckt(f) : null, null, `Takt ${i} bei ${JSON.stringify(oertlich(f))}`);
    if (f.amBoden && imStadt(f.y)) oben.add(flaecheUnter(f.x, f.z, f.y, STADTFEST)!.id);
  }
  assert.ok(BAUPLAETZE.filter((p) => oben.has(p.id)).length >= 8, `nur auf ${[...oben].join(', ')}`);
});

test('auf jedes Dach daneben führt sein Gerüst', () => {
  for (const g of GERUESTE) {
    const p = BAUPLAETZE.find((b) => b.id === g.an)!, [nx, nz] = g.b < g.t ? [Math.sign(g.x - p.x), 0] : [0, Math.sign(g.z - p.z)], f = neueLauffigur(hier(g.x + nx * 0.6, g.y0, g.z + nz * 0.6));
    assert.ok(istFrei(f.x, f.y, f.z, STADTFEST), `vor dem Gerüst an ${g.an}`);
    const ziel = lauf(f, 20 * TAKT, () => E(-nx, -nz), (h) => h.amBoden && h.y > STADTEBENE + g.y - 0.01);
    assert.ok(Math.abs(oertlich(ziel).y - (p.y0 + p.h)) < 0.01, `${g.an}: nur bis ${oertlich(ziel).y}`);
  }
});

test('durch den Kanal watet man langsamer, und mit einem Schritt steht man wieder auf dem Pflaster', () => {
  const im = neueLauffigur(hier(0, 0, (KANAL.z0 + KANAL.z1) / 2));
  assert.ok(imKanal(im) && !imKanal(hier(0, PFLASTER, 0)));
  const f = menschSchritt(im, E(1, 0), DT, FEST).figur;
  assert.ok(Math.abs(f.tempo - MENSCH.tempo * GARTENWERTE.waten) < 1e-6);
  assert.equal(oertlich(lauf(im, 20, () => SUED)).y.toFixed(3), PFLASTER.toFixed(3));
});

test('alles steht auf etwas, und über dem Marktplatz sitzt der Abfluss', () => {
  for (const f of STADTKOERPER) {
    const u = unterkante(f);
    // Die Tücher der Marktstände hängen an Stangen, die man nicht spürt.
    if (f.id === 'grund' || f.id.endsWith('-tuch') || u < 0.01) continue;
    const traeger = STADTKOERPER.some((g) => g !== f && Math.abs(g.x - f.x) <= (g.b + f.b) / 2 + 0.02 && Math.abs(g.z - f.z) <= (g.t + f.t) / 2 + 0.02 && g.y >= u - 0.02 && unterkante(g) <= f.y);
    assert.ok(traeger, `${f.id} schwebt`);
  }
  assert.ok(ABFLUSS.x === BRUNNEN.x && ABFLUSS.y < STADTRAND.decke);
  for (const p of BAUPLAETZE) assert.ok(p.x - p.b / 2 >= STADTRAND.x0 && p.x + p.b / 2 <= STADTRAND.x1 && p.z - p.t / 2 >= STADTRAND.z0 && p.z + p.t / 2 <= STADTRAND.z1, p.id);
  for (const s of STAPEL) assert.ok(s.y > s.y0);
  assert.ok(TERRASSE.y > MENSCH.hoehe);
});

test('der Zufall der Runde baut die Stadt, für alle gleich: jeder Laden kommt vor, jedes Haus, und jede Runde sieht anders aus', () => {
  const einmal = JSON.stringify(stadtplan(77));
  assert.equal(einmal, JSON.stringify(stadtplan(77)));
  assert.notEqual(einmal, JSON.stringify(stadtplan(78)));
  for (let w = 0; w < 200; w++) {
    const plan = stadtplan(w * 7919);
    assert.equal(plan.length, BAUPLAETZE.length);
    assert.equal(new Set(plan.map((h) => h.laden).filter(Boolean)).size, LAEDEN.length, 'jeder Laden');
    assert.ok(new Set(plan.map((h) => h.bau).filter(Boolean)).size >= 11, 'viele Bauweisen');
    for (const p of BAUPLAETZE) {
      const h = plan[p.nr]!;
      assert.ok(h.ton >= 0 && h.ton < FARBTOENE && (h.laden !== null) === (p.theke !== null || p.immer === 'stand'));
      assert.ok(p.immer ? h.bau === null : (p.form === 'kiste' ? KISTENBAU as readonly string[] : TURMBAU as readonly string[]).includes(h.bau!));
      // Was oben rund oder schmal ist, steht nur, wo niemand hinaufkommt.
      if (h.bau === 'tube' || h.bau === 'shampoo') assert.ok(p.spitz);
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
  assert.equal(horche(E()), 0);
  assert.equal(horche(E(-0.5, 0.05)), 1);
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
  for (const o of [stadtDrin, hier(-7.4, TORHOEHE + 2.3, 0.3), hier(18.6, PFLASTER, 7.9), hier(0, 0, -4.5)]) {
    versetze(f, o);
    let n = 0;
    while (imStadt(f.y) && n++ < 40 * TAKT) r.schritt();
    assert.ok(!imStadt(f.y), `hängt bei ${JSON.stringify(oertlich(f))}`);
  }
});

test('es tropft immer etwas in die Stadt, und je weiter die Wanne überläuft, desto mehr', () => {
  const druck = (ueber: number): number => wasserdruck({ wanne: { ueber, auf: false } });
  assert.equal(druck(0), 0.4);
  assert.ok(druck(0.5) > druck(0) && druck(1) > druck(0.5) && druck(1) <= 1);
  assert.ok(DURCHGAENGE.length > 0);
});
