/**
 * Der Schuhkarton: Hier fängt jeder an, hier landet, wer gefangen wird. Am Anfang läuft man durchs Startloch hinaus; danach führt immer genau ein Weg hinaus, zu dem man
 * hinaufspringen muss, und die langsame Leiter.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, KARTON, KARTONMITTE, KARTONSACHEN, KARTONWEGE, LEITER, PAPPE, STARTLOCH, STARTPLAETZE, bisKarton, gangDauer, imKarton, istFrei, raumBei } from '../src/jagd/arena.js';
import { wirdGefuehrt } from '../src/jagd/bewegung.js';
import { kartonweg, neuerWeg, startlochOffen } from '../src/jagd/karton.js';
import type { Runde } from '../src/jagd/runde.js';
import { LOECHER, untenDrin } from '../src/jagd/tunnel.js';
import type { Durchgang, Mensch, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, KANTE, KARTONWERTE, MENSCH, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, HAUS, IM_KARTON, gemeldet, greife, handUeber, laufHinein, runde, rundeMitAlien, schlage, spiele, takte } from './jagd-hilfe.js';

const alle = (r: Runde): Mensch[] => r.welt.menschen;
/** Dieser Weg gilt, kein anderer, auch nicht das Startloch. */
function setzeWeg(r: Runde, weg: Durchgang | null): Runde {
  for (const d of [...KARTONWEGE, STARTLOCH]) r.welt.durchgaenge[d.nr]!.zustand = d === weg ? 'offen' : 'zu';
  return r;
}
const tun = (r: Runde, f: Mensch): boolean => r.handeln(f.sitz, { art: 'tun' });
const offene = (r: Runde): number[] => KARTONWEGE.filter((d) => r.welt.durchgaenge[d.nr]!.zustand === 'offen').map((d) => d.nr);
/** Auf welcher Sache im Karton steht er? 0 ist der Würfel, -1 der Boden. */
const stufe = (p: Punkt3): number => KARTONSACHEN.findIndex((m) => Math.abs(m.y - p.y) < 1e-6 && Math.abs(p.x - m.x) <= m.b / 2 + MENSCH.radius && Math.abs(p.z - m.z) <= m.t / 2 + MENSCH.radius);

test('alle fangen darin an, auch zu fünft, auf dem Boden, und keiner steht im anderen', () => {
  const r = runde(5);
  for (const [i, f] of alle(r).entries()) {
    assert.ok(imKarton(f) && f.y === 0 && f.x === STARTPLAETZE[i]!.x && istFrei(f.x, 0, f.z, HAUS));
    assert.ok(alle(r).every((g) => g === f || Math.hypot(f.x - g.x, f.z - g.z) >= 2 * MENSCH.radius));
  }
  assert.ok(r.sichtFuer(0).stand.every((s) => s.lage === 'karton'));
});

// ---------------------------------------------------------------- Das Startloch

test('beim Anpfiff steht unten ein Loch offen, alle schauen hin, und sonst führt nur die Leiter hinaus', () => {
  for (let s = 1; s <= 20; s++) {
    const r = runde(5, s);
    assert.ok(startlochOffen(r.welt.durchgaenge) && kartonweg(r.welt.durchgaenge) === undefined && offene(r).length === 0);
    assert.ok(r.sichtFuer(1).durchgaenge[STARTLOCH.nr]!.zustand === 'offen' && r.welt.durchgaenge[LEITER.nr]!.zustand === 'offen');
    for (const f of alle(r)) {
      const l = Math.hypot(STARTLOCH.a.x - f.x, STARTLOCH.a.z - f.z);
      assert.ok((Math.sin(f.winkel) * (STARTLOCH.a.x - f.x) + Math.cos(f.winkel) * (STARTLOCH.a.z - f.z)) / l > 0.999, `Mensch ${f.id}`);
    }
  }
  assert.ok(STARTLOCH.a.y === 0 && STARTLOCH.b.y === 0 && istFrei(STARTLOCH.a.x, 0, STARTLOCH.a.z, HAUS) && istFrei(STARTLOCH.b.x, 0, STARTLOCH.b.z, HAUS));
});

/** Ein Takt mit vollem Stick auf das Startloch zu, für alle, die noch drin sind. */
function laufeRaus(r: Runde, wer: readonly Mensch[]): void {
  for (const f of wer) {
    const dx = STARTLOCH.a.x - f.x, dz = STARTLOCH.a.z + 0.3 - f.z, l = Math.hypot(dx, dz) || 1, drin = imKarton(f) && !f.gang;
    r.handeln(f.sitz, { art: 'laufen', x: drin ? dx / l : 0, z: drin ? dz / l : 0, springen: false });
  }
  r.schritt();
}
test('wer darauf zuläuft, ist ohne Knopf und ohne Sprung draußen; ist der Letzte durch, ist es zu und bleibt es', () => {
  for (const n of [1, 3, 5] as const) {
    const r = runde(n), da = alle(r);
    while (da.some((f) => imKarton(f) || f.gang)) {
      assert.ok(r.welt.zeit < 3, `nach ${r.welt.zeit} s sitzt noch jemand darin`);
      laufeRaus(r, da);
      // Niemandem geht die Pappe auf den Fersen zu, und aus Versehen landet keiner auf der Leiter.
      for (const f of da) if (f.gang) assert.ok(f.gang.nr === STARTLOCH.nr && startlochOffen(r.welt.durchgaenge));
    }
    for (const f of da) assert.ok(f.y === 0 && istFrei(f.x, 0, f.z, HAUS) && bisKarton(f) > MENSCH.radius && f.unangreifbarBis > r.welt.zeit);
    takte(r, 2);
    const zu = gemeldet(r, 'zugeklebt');
    assert.ok(zu.length === 1 && !startlochOffen(r.welt.durchgaenge) && offene(r).length === 0, `zu ${n}`);
    // Zurück geht es nicht, und noch einmal zugeklebt wird auch nicht.
    versetze(da[0]!, STARTLOCH.b);
    for (let i = 0; i < 40; i++) { r.handeln(da[0]!.sitz, { art: 'laufen', x: 0, z: -1, springen: i % 5 === 0 }); r.schritt(); }
    assert.ok(!imKarton(da[0]!) && gemeldet(r, 'zugeklebt').length <= 1);
  }
});

test('solange noch einer darin sitzt, bleibt es offen; bringt das Alien den ersten Gefangenen, ist es zu, und einer der anderen Wege gilt', () => {
  const r = rundeMitAlien(2), [f, g] = alle(r) as [Mensch, Mensch];
  versetze(f, { x: 43, y: 0, z: 9 });
  takte(r, 5 * TAKT);
  assert.ok(imKarton(g) && startlochOffen(r.welt.durchgaenge));
  hinein(r, f);
  assert.ok(!startlochOffen(r.welt.durchgaenge) && offene(r).length === 1);
  assert.deepEqual([gemeldet(r, 'imKarton').map((e) => e.zugeklebt), gemeldet(r, 'zugeklebt').length], [[true], 0]);
  // Wer unten vor dem Flicken steht, kommt nicht hindurch.
  versetze(g, STARTLOCH.a);
  for (let i = 0; i < 20; i++) { r.handeln(g.sitz, { art: 'laufen', x: 0, z: 1, springen: false }); r.schritt(); }
  assert.ok(imKarton(g) && !g.gang);
});

test('die Bots laufen beim Anpfiff alle durch das Loch hinaus, zu fünft in wenigen Sekunden', () => {
  for (let s = 1; s <= 6; s++) {
    const r = runde(5, s, true), durch = new Set<number>();
    while (r.welt.zeit < 6) { r.schritt(); for (const e of gemeldet(r, 'durchgang')) if (e.durchgang === STARTLOCH.nr) durch.add(e.mensch); }
    assert.equal(durch.size, 5, `Startwert ${s}`);
    assert.ok(!startlochOffen(r.welt.durchgaenge));
  }
});

test('beim ersten Fang wird einer der Wege ausgelost: Loch im Boden, Loch in der Pappe oder Seil; er steht offen, die anderen sind zu', () => {
  const je = new Map<number, number>();
  for (let s = 1; s <= 120; s++) {
    const r = rundeMitAlien(1, s);
    hinein(r, alle(r)[0]!);
    const [nr, ...mehr] = offene(r);
    assert.ok(nr !== undefined && mehr.length === 0 && kartonweg(r.welt.durchgaenge)!.nr === nr);
    assert.ok(KARTONWEGE.every((d) => d.nr === nr || r.welt.durchgaenge[d.nr]!.zustand === 'zu'));
    je.set(nr, (je.get(nr) ?? 0) + 1);
  }
  assert.equal(je.size, KARTONWEGE.length);
  assert.ok([...je.values()].every((n) => n >= 10), JSON.stringify([...je]));
  assert.deepEqual([...new Set(KARTONWEGE.map((d) => d.art))].sort(), ['bodenloch', 'seil', 'wandloch']);
});

// ---------------------------------------------------------------- Der Parcours

test('vom Boden kommt man nur auf den Würfel, und jeder Weg hinaus liegt mindestens vier Sprünge weiter', () => {
  for (const [i, m] of KARTONSACHEN.entries()) {
    assert.equal(m.y <= KANTE.hoehe, i === 0, `${m.art} ${m.y}`);
    if (i > 0) assert.ok(m.y > KARTONSACHEN[i - 1]!.y, 'jede ist höher als die davor');
  }
  for (const d of KARTONWEGE) assert.ok(stufe(d.a) >= 4, `${d.art} ${d.nr} auf Stufe ${stufe(d.a)}`);
  // Mitten im Karton bleibt Platz: Dort lässt die Hand los und dort fängt man an.
  for (const m of KARTONSACHEN) assert.ok(m.x + m.b / 2 < KARTONMITTE.x0 || m.x - m.b / 2 > KARTONMITTE.x1 || m.z + m.t / 2 < KARTONMITTE.z0 || m.z - m.t / 2 > KARTONMITTE.z1, m.art);
});

/** Läuft mit vollem Stick auf eine Stelle zu und springt an der Kante ab. So spielt es jemand, der es zum ersten Mal sieht. */
function hinueber(von: Punkt3, ziel: { x: number; z: number }): Punkt3 {
  const l = Math.hypot(ziel.x - von.x, ziel.z - von.z), dx = (ziel.x - von.x) / l, dz = (ziel.z - von.z) / l;
  let los = false;
  const { f } = spiele(von, 40, (_, g) => {
    const weiter = { x: g.x + dx * MENSCH.tempo / TAKT, z: g.z + dz * MENSCH.tempo / TAKT }, kante = g.amBoden && Math.abs(g.y - von.y) < 1e-6 && !KARTONSACHEN.some((m) => m.y === g.y && Math.abs(weiter.x - m.x) < m.b / 2 && Math.abs(weiter.z - m.z) < m.t / 2);
    if (kante) los = true;
    // Drüben lässt man den Stick los.
    return los && g.amBoden && !kante ? E() : E(dx, dz, kante);
  });
  return f;
}
test('jeder Sprung von einer Sache zur nächsten gelingt mit vollem Stick', () => {
  for (let i = 1; i < KARTONSACHEN.length; i++) {
    const a = KARTONSACHEN[i - 1]!, b = KARTONSACHEN[i]!, nah = (von: number, m: number, halb: number): number => Math.max(m - halb + 0.45, Math.min(m + halb - 0.45, von));
    // Von der Seite, die der nächsten am nächsten ist, geradeaus hinüber.
    const x = a.b > b.b ? nah(b.x, a.x, a.b / 2) : a.x, start = { x, y: a.y, z: a.z }, ziel = { x: b.b > a.b ? nah(a.x, b.x, b.b / 2) : b.x, z: b.z };
    const f = hinueber(start, ziel);
    assert.equal(stufe(f), i, `${a.art} → ${b.art}: endet bei ${f.x.toFixed(2)} ${f.y.toFixed(2)} ${f.z.toFixed(2)}`);
  }
});

test('wer vom Würfel aus gut zielt, spart eine Sache, mehr nicht: Um den halben Parcours kommt niemand herum', () => {
  const [w] = KARTONSACHEN as [(typeof KARTONSACHEN)[number]];
  for (let i = 0; i < 48; i++) {
    const wi = (i / 48) * 2 * Math.PI, f = hinueber({ x: w.x, y: w.y, z: w.z }, { x: w.x + Math.sin(wi), z: w.z + Math.cos(wi) });
    assert.ok(stufe(f) <= 2, `Richtung ${i}: Stufe ${stufe(f)}`);
  }
});

test('oben läuft man einfach hinein, gleich aus welcher Richtung und ohne einen Druck; wer davor stehen bleibt, bleibt stehen', () => {
  for (const d of KARTONWEGE) {
    const l = Math.hypot(d.b.x - d.a.x, d.b.z - d.a.z), zu = d.art === 'bodenloch' ? { x: 0, z: 1 } : { x: (d.b.x - d.a.x) / l, z: (d.b.z - d.a.z) / l };
    let gelaufen = 0;
    for (let i = 0; i < 8; i++) for (const ab of [0.45, 0.7, 0.9]) {
      const w = (i / 8) * 2 * Math.PI, von = { x: d.a.x + Math.sin(w) * ab, y: d.a.y, z: d.a.z + Math.cos(w) * ab };
      // Nur, wo neben dem Weg noch etwas zum Stehen ist, und von dort, wo es noch nicht losgeht.
      if (!istFrei(von.x, von.y, von.z, HAUS) || !imKarton(von) || (d.art !== 'bodenloch' && (von.x - d.a.x) * zu.x + (von.z - d.a.z) * zu.z > -0.3)) continue;
      const r = setzeWeg(runde(1), d), f = alle(r)[0]!, unterwegs = (): number | undefined => f.gang?.nr;
      versetze(f, von);
      takte(r, 10);
      if (!f.amBoden || Math.abs(f.y - d.a.y) > 0.05) continue;
      assert.equal(unterwegs(), undefined, `${d.art} ${d.nr}: steht nur davor`);
      assert.equal(tun(r, f), false, 'einen Knopf gibt es dort nicht');
      for (let t = 0; t < 12 && unterwegs() === undefined; t++) { const dx = d.a.x - f.x, dz = d.a.z - f.z, n = Math.hypot(dx, dz); r.handeln(1, { art: 'laufen', x: dx / n, z: dz / n, springen: false }); r.schritt(); }
      assert.equal(unterwegs(), d.nr, `${d.art} ${d.nr} aus Richtung ${i}`);
      assert.equal(gemeldet(r, 'durchgang').length, 1);
      gelaufen++;
    }
    assert.ok(d.art === 'bodenloch' || gelaufen > 0, `${d.art} ${d.nr}: nie geprüft`);
  }
});

test('wer aus dem Lauf auf die Sache mit dem Weg springt und weiterläuft, ist hinaus, ohne anzuhalten, auch wenn er dabei andauernd springt', () => {
  for (const d of KARTONWEGE) for (const huepft of [false, true]) {
    const i = KARTONSACHEN.findIndex((m) => Math.hypot(m.x - d.a.x, m.z - d.a.z) < 1.4 && Math.abs(m.y - d.a.y) < 0.01), von = KARTONSACHEN[i - 1]!;
    const r = setzeWeg(runde(1), d), f = alle(r)[0]!;
    versetze(f, { x: von.x, y: von.y, z: von.z });
    let zeit = 0;
    for (; zeit < 3 * TAKT && !f.gang; zeit++) {
      const dx = d.a.x - f.x, dz = d.a.z - f.z, n = Math.hypot(dx, dz);
      r.handeln(1, { art: 'laufen', x: dx / n, z: dz / n, springen: huepft ? zeit >= 2 && zeit % 10 < 5 : zeit >= 2 });
      r.schritt();
    }
    assert.equal(f.gang?.nr, d.nr, `${d.art} ${d.nr} ${huepft}`);
  }
});

test('aus dem Karton kommt, wer oben in den Weg läuft; danach ist er draußen oder im Tunnel und kurz nicht zu greifen', () => {
  for (const d of KARTONWEGE) {
    const r = setzeWeg(runde(2), d), [f, g] = alle(r) as [Mensch, Mensch];
    // Am Boden darunter geht nichts, man muss hinauf.
    versetze(g, { ...IM_KARTON });
    assert.equal(tun(r, g), false);
    versetze(f, d.a);
    assert.ok(istFrei(d.a.x, d.a.y, d.a.z, HAUS));
    takte(r, Math.ceil(gangDauer(d) * TAKT) + 2);
    assert.ok(!imKarton(f) && f.gang === null && !wirdGefuehrt(f), `${d.art} ${d.nr}`);
    assert.equal(untenDrin(f.y), d.art === 'bodenloch');
    if (!untenDrin(f.y)) assert.ok(istFrei(f.x, f.y, f.z, HAUS) && bisKarton(f) > MENSCH.radius);
    assert.ok(f.unangreifbarBis > r.welt.zeit + MENSCH.unangreifbar - 0.2 && f.unangreifbarBis < r.welt.zeit + MENSCH.unangreifbar + 0.2);
    assert.ok(imKarton(g), 'der andere sitzt noch darin');
    // An einem Weg, der diese Runde nicht gilt, ist nur Pappe.
    const zu = KARTONWEGE.find((x) => x !== d)!;
    versetze(g, zu.a);
    assert.equal(tun(r, g), false, `${zu.art} ${zu.nr}`);
    takte(r, 5);
    assert.ok(g.gang === null && imKarton(g), `${zu.art} ${zu.nr}`);
  }
});

test('hinein geht es nie: weder durch das offene Loch noch am Seil hinauf noch aus dem Tunnel', () => {
  for (const d of [...KARTONWEGE, STARTLOCH, LEITER]) {
    const r = setzeWeg(runde(1), d), f = alle(r)[0]!;
    versetze(f, d.b);
    assert.equal(tun(r, f), false, d.art);
    for (let i = 0; i < 40; i++) { r.handeln(1, { art: 'laufen', x: Math.sign(d.a.x - d.b.x), z: Math.sign(d.a.z - d.b.z), springen: i % 5 === 0 }); r.schritt(); }
    assert.ok(!imKarton(f), d.art);
  }
});

test('niemand springt oder klettert über den Rand, auch nicht von ganz oben, gleich was er drückt', () => {
  const hoechste = Math.max(...KARTONSACHEN.map((m) => m.y));
  assert.ok(PAPPE.hoehe > hoechste + MENSCH.sprung);
  for (let s = 0; s < 4; s++) {
    // Alles zugeklebt: Durch einen offenen Weg liefen sie ja hinaus.
    const r = setzeWeg(runde(5, s + 1), null), zufall = zufallAus(s);
    for (let i = 0; i < 40 * TAKT; i++) {
      // Immer wieder hinauf, sonst springen alle nur unten herum.
      if (i % 60 === 0) for (const f of alle(r)) { const m = KARTONSACHEN[Math.floor(zufall() * KARTONSACHEN.length)]!; versetze(f, { x: m.x, y: m.y, z: m.z }); }
      for (const f of alle(r)) if (i % 6 === f.id) r.handeln(f.sitz, { art: 'laufen', x: zufall() * 2 - 1, z: zufall() * 2 - 1, springen: zufall() < 0.6 });
      r.schritt();
      for (const f of alle(r)) assert.ok(imKarton(f), `${f.x} ${f.y} ${f.z}`);
    }
  }
});

test('gleich draußen vor jedem Weg liegt ein Loch im Boden, und durch die Tunnel kommt man von dort in ein anderes Zimmer', () => {
  const imZimmer = raumBei(IM_KARTON.x, IM_KARTON.z), ringsum = LOECHER.filter((l) => bisKarton(l) < 2.6);
  // Auf jeder Seite eins: Das Alien kann sich nicht vor das eine stellen.
  const seiten = ringsum.map((l) => (l.x < KARTON.x0 ? 'links' : l.x > KARTON.x1 ? 'rechts' : l.z < KARTON.z0 ? 'hinten' : 'vorn'));
  assert.deepEqual([...new Set(seiten)].sort(), ['hinten', 'links', 'rechts', 'vorn']);
  assert.ok(ringsum.every((l) => raumBei(l.x, l.z) === imZimmer));
  for (const l of ringsum) assert.ok(LOECHER.some((m) => m.netz === l.netz && raumBei(m.x, m.z) !== imZimmer), `${l.x} ${l.z} führt in kein anderes Zimmer`);
  const erreichbar = new Set(ringsum.flatMap((l) => LOECHER.filter((m) => m.netz === l.netz).map((m) => raumBei(m.x, m.z))));
  assert.equal(erreichbar.size, 4, 'zusammen kommt man in jedes Zimmer');
  for (const d of KARTONWEGE) if (!untenDrin(d.b.y)) assert.ok(ringsum.some((l) => Math.hypot(l.x - d.b.x, l.z - d.b.z) < 2.6), `${d.art} ${d.nr}: kein Loch in der Nähe`);
});

// ---------------------------------------------------------------- Die Leiter

test('die Leiter bringt jeden hinaus, der nur auf sie zuläuft: ohne einen Druck, von jedem Startplatz, ohne einen Sprung, gleich welcher Weg gerade gilt', () => {
  for (let s = 1; s <= 12; s++) {
    const r = runde(5, s);
    for (const f of alle(r)) {
      let los: number | null = null;
      while (imKarton(f) || f.gang) {
        assert.ok(r.welt.zeit < 12 * KARTONWERTE.leiter, `Startwert ${s}, Mensch ${f.id} kommt nicht an`);
        if (!f.gang) {
          const dx = LEITER.a.x - f.x, dz = LEITER.a.z - f.z, l = Math.hypot(dx, dz);
          if (l > 0.3) r.handeln(f.sitz, { art: 'laufen', x: dx / l, z: dz / l, springen: false });
          else { assert.ok(laufHinein(r, f, LEITER.nr)); los = r.welt.zeit; }
        }
        r.schritt();
        assert.ok(!f.gang || f.gang.nr === LEITER.nr);
      }
      assert.ok(Math.abs(r.welt.zeit - los! - KARTONWERTE.leiter) < 0.11, `${r.welt.zeit - los!} s`);
      assert.ok(f.y === 0 && istFrei(f.x, 0, f.z, HAUS) && bisKarton(f) > MENSCH.radius && !wirdGefuehrt(f));
      assert.ok(f.unangreifbarBis > r.welt.zeit + MENSCH.unangreifbar - 0.2);
    }
  }
});

test('hinauf geht es Sprosse für Sprosse, nie zurück, erst oben über den Rand und nie durch die Pappe', () => {
  const r = runde(1), f = alle(r)[0]!, hoehen: number[] = [];
  versetze(f, LEITER.a);
  assert.ok(laufHinein(r, f, LEITER.nr));
  let pausen = 0;
  while (f.gang) {
    const y = f.y, war = imKarton(f);
    r.schritt();
    if (!war) continue;
    assert.ok(f.y >= y - 1e-9);
    if (hoehen.length && y > 0 && f.y - y < 1e-9) pausen++;
    if (f.x < KARTON.x0 - 1e-9) assert.ok(Math.abs(f.y - PAPPE.hoehe) < 0.7, `${f.x} ${f.y}`);
    hoehen.push(f.y);
  }
  assert.ok(Math.max(...hoehen) > PAPPE.hoehe - 0.05);
  assert.ok(pausen > 2 * KARTONWERTE.sprossen, `${pausen} Takte verschnauft`);
});

test('im Takt gezogen geht es auf der Leiter schneller; danebenliegen und hämmern kostet nichts und bringt fast nichts', () => {
  // `takt`: so oft wird gedrückt (Sekunden); 0: gar nicht.
  const dauer = (takt: number): number => {
    const r = runde(1), f = alle(r)[0]!;
    versetze(f, LEITER.a);
    assert.ok(laufHinein(r, f, LEITER.nr));
    const los = r.welt.zeit;
    let seit = 0, y = 0;
    while (f.gang) {
      const zieht = takt > 0 && (seit += DT) >= takt - 1e-9;
      if (zieht) seit = 0;
      r.handeln(f.sitz, { art: 'laufen', x: 0, z: 0, springen: false, zieht });
      r.schritt();
      if (imKarton(f)) { assert.ok(f.y >= y - 1e-9); y = f.y; }
      assert.ok(f.gang?.zug === null || !f.gang || imKarton(f), 'oben am Rand ist nichts mehr zu ziehen');
    }
    assert.ok(istFrei(f.x, 0, f.z, HAUS) && f.y === 0);
    return r.welt.zeit - los;
  };
  const { leiter } = KARTONWERTE, gut = dauer(0.55);
  assert.ok(Math.abs(dauer(0) - leiter) < 0.11);
  assert.ok(gut > 8 && gut < 10.5, `im Takt ${gut.toFixed(1)} s`);
  for (const daneben of [0.15, 0.25, 0.9]) { const t = dauer(daneben); assert.ok(t <= leiter + 0.11 && t > leiter - 2, `alle ${daneben} s: ${t.toFixed(1)} s`); }
});

test('die Leiter steht immer offen: am Anfang, wenn das Alien jemanden hineinsteckt und auch, wenn alle darin sitzen', () => {
  for (let s = 1; s <= 10; s++) {
    const r = rundeMitAlien(2, s), [f, g] = alle(r) as [Mensch, Mensch], offen = (): boolean => r.welt.durchgaenge[LEITER.nr]!.zustand === 'offen' && r.sichtFuer(f.sitz).durchgaenge[LEITER.nr]!.zustand === 'offen';
    assert.ok(offen());
    versetze(g, { x: 43, y: 0, z: 9 });
    hinein(r, f);
    assert.ok(offen());
    hinein(r, g);
    assert.ok(offen() && kartonweg(r.welt.durchgaenge)!.nr !== LEITER.nr);
  }
});

test('gut springen lohnt sich: Die Leiter dauert mindestens anderthalbmal so lang wie der Weg der Bots', () => {
  const zeiten: number[] = [];
  for (let s = 1; s <= 10; s++) {
    // Wie nach einem Fang: Das Startloch ist zu.
    const r = runde(3, s, true);
    neuerWeg({ welt: r.welt, zufall: zufallAus(s) });
    while (r.welt.zeit < 40 && zeiten.length < 3 * s) { r.schritt(); for (const e of gemeldet(r, 'durchgang')) if (KARTONWEGE.some((d) => d.nr === e.durchgang) && e.um < 40) zeiten.push(e.um); }
  }
  const mittel = zeiten.reduce((a, b) => a + b, 0) / zeiten.length;
  assert.ok(KARTONWERTE.leiter > 1.5 * mittel, `Bots im Mittel ${mittel.toFixed(1)} s`);
});

// ---------------------------------------------------------------- Das Alien und der Karton

test('im Schuhkarton sieht das Alien jeden, aber die Hand greift dort niemanden, und die Faust trifft keinen', () => {
  const r = rundeMitAlien(3), f = alle(r)[0]!;
  handUeber(r, { x: 58, z: 8 });
  r.schritt();
  assert.equal(r.sichtFuer(0).menschen.length, 3, 'auch aus der Ferne');
  versetze(f, IM_KARTON);
  handUeber(r, f);
  greife(r, f);
  takte(r, 2 * TAKT);
  assert.equal(r.welt.alien.traegt, null);
  handUeber(r, { x: KARTON.x0 - 0.5, z: IM_KARTON.z });
  schlage(r);
  takte(r, 2 * TAKT);
  assert.equal(gemeldet(r, 'geworfen').length, 0);
});

/** Aus der Hand hinein, wie es fangen.ts tut. */
function hinein(r: Runde, f: Mensch): void {
  versetze(f, { ...IM_KARTON, y: 4 });
  f.zustand = 'zappelt';
  r.welt.alien.hand = { ...IM_KARTON, y: 5 };
  r.welt.alien.traegt = { id: f.id, seit: r.welt.zeit };
  r.schritt();
}
test('steckt es jemanden in den leeren Karton, gilt danach ein anderer Weg; sitzt noch jemand darin, bleibt er', () => {
  for (let s = 1; s <= 20; s++) {
    const r = rundeMitAlien(2, s), [f, g] = alle(r) as [Mensch, Mensch], [vorher] = offene(r);
    versetze(g, { x: 43, y: 0, z: 9 });
    hinein(r, f);
    const [jetzt, ...mehr] = offene(r);
    assert.ok(jetzt !== vorher && mehr.length === 0, `Startwert ${s}`);
    // Unten in der Mitte: Den ganzen Weg hinauf hat er noch vor sich.
    assert.ok(f.y === 0 && f.x >= KARTONMITTE.x0 && f.x <= KARTONMITTE.x1 && f.z >= KARTONMITTE.z0 && f.z <= KARTONMITTE.z1 && f.faenge === 1);
    hinein(r, g);
    assert.deepEqual(offene(r), [jetzt]);
    assert.deepEqual(gemeldet(r, 'imKarton').map((e) => e.zugeklebt), [true, false]);
  }
});
