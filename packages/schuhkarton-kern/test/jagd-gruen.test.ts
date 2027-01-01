/** Das Grüne im Garten: Gras, Büsche und die Gänge durch dicke Hecken. Darin sieht das Alien niemanden; dazu die zwei Sekunden, in denen es erfährt, wer gerade ausbricht. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, FEST, drinnen, istFrei, liegtUeber } from '../src/jagd/arena.js';
import { knotenBei, lagemacher, netz, sucheWege, wegNach } from '../src/jagd/bots/gemeinsam.js';
import { DICKHECKEN, GARTENTORE, GRUND, HECKENGANG, HINDERNISSE, UMRISS, tormitte, vorDerWand } from '../src/jagd/grund.js';
import { GRUEN, gangenden, gruenBei, gruenRand, type Gruen } from '../src/jagd/gruen.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Punkt } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { GARTENWERTE, HORCHEN, MENSCH, TAKT } from '../src/jagd/werte.js';
import { GARTENAUSGAENGE as AUSGAENGE, E, gemeldet, greife, handUeber, laufHinein, repariere, runde, rundeMitAlien, spiele, takte } from './jagd-hilfe.js';

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const siehtIhn = (r: Runde): boolean => r.sichtFuer(0).menschen.some((m) => m.id === 0);
/** Eine Stelle mitten darin, an der man stehen kann. */
function mitten(g: Gruen): Punkt {
  const stellen: Punkt[] = [{ x: g.x, z: g.z }];
  for (let x = g.x - g.b / 2 + 0.5; x < g.x + g.b / 2 - 0.4; x += 0.4) for (let z = g.z - g.t / 2 + 0.5; z < g.z + g.t / 2 - 0.4; z += 0.4) stellen.push({ x, z });
  const p = stellen.find((o) => gruenBei(o) === g && istFrei(o.x, 0, o.z, FEST));
  assert.ok(p, `${g.art} ${g.nr}: kein Platz`);
  return p;
}
/** Ohne das im Wildgarten: Der ist ein Raum für sich (jagd-wildgarten). */
const GARTENGRUEN: readonly Gruen[] = GRUEN.filter((g) => !g.wild);
const nurVon = (art: Gruen['art']): Gruen[] => GRUEN.filter((g) => g.art === art);

// ---------------------------------------------------------------- Der Weg

/** Der schnellste Weg von einem Ausgang ins nächste Tor: wie lange, was ihn unterwegs deckt, und wie lange er dabei gedeckt ist. */
function weg(nr: number): { dauer: number; gedeckt: number; deckungen: Gruen[] } {
  const n = netz(), karte = sucheWege(n, { start: knotenBei(n, AUSGAENGE[nr]!.b), zu: new Set(), gesperrt: new Set(), haende: [], lage: lagemacher()(runde().welt) });
  const ziel = GARTENTORE.map((t) => knotenBei(n, { ...tormitte(t), y: 0 }, 2)).sort((a, b) => karte.dauer[a]! - karte.dauer[b]!)[0]!, deckungen: Gruen[] = [];
  let gedeckt = 0;
  for (const { von, kante } of wegNach(karte, ziel)) {
    const g = gruenBei(n.knoten[kante.nach]!) ?? gruenBei(n.knoten[von]!);
    if (!g) continue;
    gedeckt += kante.kosten;
    if (deckungen.at(-1) !== g) deckungen.push(g);
  }
  return { dauer: karte.dauer[ziel]!, gedeckt, deckungen };
}

test('auf jedem Fluchtweg wechselt es: zwei bis vier Deckungen, mindestens zwei Arten, und den größeren Teil läuft man offen', () => {
  for (const [i, a] of AUSGAENGE.entries()) {
    const { dauer, gedeckt, deckungen } = weg(i), wo = `${a.art}: ${deckungen.map((g) => g.art).join(' ')}, ${(100 * gedeckt / dauer).toFixed(0)} %`;
    assert.ok(deckungen.length >= 2 && deckungen.length <= 4, wo);
    assert.ok(new Set(deckungen.map((g) => g.art)).size >= 2, wo);
    assert.ok(gedeckt / dauer > 0.2 && gedeckt / dauer < 0.45, wo);
    assert.equal(gruenBei(a.b), null, `${a.art}: Hinter dem Ausgang ist man erst einmal zu sehen.`);
  }
});

test('auf jeder der drei Gartenseiten führt ein Gang durch eine dicke Hecke, und man kommt von einem Ende zum anderen hindurch', () => {
  const seite = (p: Punkt): string => (p.z < UMRISS.z0 ? 'oben' : p.x < UMRISS.x0 ? 'links' : 'rechts');
  assert.deepEqual([...new Set(nurVon('heckengang').map(seite))].sort(), ['links', 'oben', 'rechts']);
  assert.equal(nurVon('heckengang').length, DICKHECKEN.length);
  for (const g of nurVon('heckengang')) for (const hin of [0, 1] as const) {
    const enden = gangenden(g), a = enden[hin], b = enden[1 - hin]!, dx = Math.sign(b.x - a.x), dz = Math.sign(b.z - a.z), start = { x: a.x - dx * 0.6, y: 0, z: a.z - dz * 0.6 };
    const { verlauf, f } = spiele(start, 5 * TAKT, () => E(dx, dz));
    assert.ok(verlauf.some((v) => gruenBei(v) === g) && (f.x - b.x) * dx + (f.z - b.z) * dz > 0, `${g.nr}: kommt nur bis ${f.x} ${f.z}`);
    // Darin springt niemand: Das Laub ist gleich über dem Kopf.
    assert.ok(verlauf.every((v) => gruenBei(v) !== g || v.y < HECKENGANG.hoch - MENSCH.hoehe + 0.02), `${g.nr}: zu hoch`);
  }
});

test('alles Grüne liegt im Garten, nicht im Haus, nicht vor einem Tor, und nichts davon überdeckt sich', () => {
  for (const g of GARTENGRUEN) {
    assert.ok(g.x - g.b / 2 >= GRUND.x0 - 1e-9 && g.x + g.b / 2 <= GRUND.x1 + 1e-9 && g.z - g.t / 2 >= GRUND.z0 - 1e-9 && g.z + g.t / 2 <= GRUND.z1 + 1e-9, `${g.nr}`);
    assert.ok(!drinnen(mitten(g)));
    for (const t of GARTENTORE) assert.ok(weit(tormitte(t), g) > 1.4 && gruenBei(tormitte(t)) === null, `${g.nr} vor Tor ${t.nr}`);
    for (const h of GARTENGRUEN) assert.ok(h === g || Math.abs(g.x - h.x) >= (g.b + h.b) / 2 - 1e-9 || Math.abs(g.z - h.z) >= (g.t + h.t) / 2 - 1e-9, `${g.nr} und ${h.nr}`);
    assert.ok(gruenRand(g, g) > 0 && gruenRand(g, { x: g.x + g.b, z: g.z + g.t }) < 0);
  }
  // Ein Strauch mitten im Gras oder im Laub wäre keiner, den man sieht.
  for (const d of DINGE) if (d.art === 'strauch') assert.ok(!HINDERNISSE.some((h) => liegtUeber(h, d.x, d.z)) && gruenBei(d)?.art !== 'heckengang', `Strauch ${d.nr}`);
});

// ---------------------------------------------------------------- Die Sicht des Alien

test('wer darin ist, fehlt dem Alien sofort und ganz, auch dicht unter seiner Hand; er selbst und die anderen Menschen sehen es', () => {
  for (const g of GRUEN) {
    const r = rundeMitAlien(2), f = r.welt.menschen[0]!, p = mitten(g);
    versetze(f, { ...p, y: 0 });
    for (const hand of [p, { x: p.x + 3, z: p.z }, { x: p.x - 2, z: p.z - 6 }]) {
      handUeber(r, hand);
      r.schritt();
      const s = r.sichtFuer(0);
      assert.ok(!siehtIhn(r), `${g.art} ${g.nr}`);
      assert.ok(!JSON.stringify(s.menschen).includes('"id":0'));
    }
    for (const sitz of [1, 2]) assert.deepEqual(r.sichtFuer(sitz).menschen.find((m) => m.id === 0)?.geheim, { verdeckt: false, gedeckt: true }, `${g.art}, Sitz ${sitz}`);
    // Wer herausläuft, ist im selben Takt wieder da.
    versetze(f, { x: 71.5, y: 0, z: -3 });
    r.schritt();
    assert.ok(siehtIhn(r));
  }
});

test('auch was er darin tut, verrät ihn nicht: kein Sprung, keine Landung, keine Spur kommt beim Alien an, und kein Bild der eigenen Figur', () => {
  for (const g of [nurVon('gras')[1]!, nurVon('busch')[1]!, nurVon('heckengang')[2]!]) {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!, p = mitten(g);
    handUeber(r, { x: p.x, z: p.z });
    versetze(f, { ...p, y: 0 });
    r.schritt();
    const ab = r.letztesEreignis, laengs = g.b > g.t ? { x: 1, z: 0 } : { x: 0, z: 1 };
    for (let n = 0; n < 30; n++) {
      // Hin und her, damit er darin bleibt.
      const hin = n % 10 < 5 ? 1 : -1;
      r.handeln(1, { art: 'laufen', x: laengs.x * hin, z: laengs.z * hin, springen: g.art === 'busch' && n === 12 });
      r.schritt();
      // Aus dem Busch schaut er im Sprung heraus, wenn er hoch genug kommt; am Boden nie.
      if (gruenBei(f)) assert.ok(!siehtIhn(r), `${g.art}: nach ${n}`);
    }
    const s = r.sichtFuer(0, ab);
    assert.deepEqual(s.ereignisse.filter((e) => 'mensch' in e && e.mensch === 0 && e.art !== 'raschelt' && e.art !== 'sprung' && e.art !== 'landung'), [], g.art);
    if (g.art !== 'busch') assert.deepEqual(s.ereignisse, [], g.art);
    assert.ok(s.spuren.every((x) => x === null || weit(x, p) > 3), `${g.art}: Spuren`);
    assert.equal(s.ich.figur, null);
  }
});

test('im hohen Gras ist man langsamer, im Heckengang auch, durch den Busch läuft man; und wer im Gras hüpft, schaut heraus', () => {
  const tempoIn = (g: Gruen): number => { const p = mitten(g), laengs = g.b > g.t; return Math.max(...spiele({ x: laengs ? g.x - g.b / 2 + 0.6 : p.x, y: 0, z: laengs ? p.z : g.z - g.t / 2 + 0.6 }, 14, () => E(laengs ? 1 : 0, laengs ? 0 : 1)).verlauf.slice(6).filter((f) => gruenBei(f) === g).map((f) => f.tempo)); };
  const gras = tempoIn(nurVon('gras')[1]!), gang = tempoIn(nurVon('heckengang')[2]!), busch = tempoIn(nurVon('busch')[1]!);
  assert.ok(Math.abs(gras - MENSCH.tempo * GARTENWERTE.gras) < 0.1, `Gras ${gras}`);
  assert.ok(Math.abs(gang - MENSCH.tempo * GARTENWERTE.heckengang) < 0.1, `Gang ${gang}`);
  assert.ok(busch > MENSCH.tempo - 0.1, `Busch ${busch}`);
  const g = nurVon('gras')[1]!, { verlauf } = spiele({ ...mitten(g), y: 0 }, 30, (t) => E(0, 0, t === 1));
  assert.ok(verlauf.some((f) => f.y > 0.3 && gruenBei(f) === null) && gruenBei(verlauf.at(-1)!) === g);
});

test('eine Hand, die genau dort zupackt, fängt auch in Gras und Busch; in den Heckengang kommt sie nicht hinein', () => {
  for (const g of GRUEN) {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!, p = mitten(g);
    versetze(f, { ...p, y: 0 });
    handUeber(r, p);
    greife(r, p);
    for (let n = 0; n < 1.5 * TAKT && f.zustand !== 'zappelt'; n++) r.schritt();
    assert.equal(f.zustand === 'zappelt', g.art !== 'heckengang' && g.art !== 'baumloch', `${g.art} ${g.nr}`);
  }
});

test('Horchen findet auch im Grünen jeden, der rennt, und keinen, der stillsteht', () => {
  for (const g of [nurVon('gras')[1]!, nurVon('busch')[2]!, nurVon('heckengang')[3]!]) for (const rennt of [true, false]) {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!, p = mitten(g), laengs = g.b > g.t;
    versetze(f, { ...p, y: 0 });
    handUeber(r, { x: p.x, z: p.z + 3 });
    const ab = r.letztesEreignis;
    assert.ok(r.handeln(0, { art: 'horchen' }));
    for (let n = 0; n < (HORCHEN.weite / HORCHEN.tempo + 2) * TAKT; n++) { const hin = n % 8 < 4 ? 1 : -1; if (rennt) r.handeln(1, { art: 'laufen', x: laengs ? hin : 0, z: laengs ? 0 : hin, springen: false }); r.schritt(); }
    assert.equal(r.sichtFuer(0, ab).ereignisse.some((e) => e.art === 'echo' && e.mensch === 0), rennt, `${g.art}, rennt ${rennt}`);
  }
});

// ---------------------------------------------------------------- Rascheln

test('wer zu lange in derselben Deckung bleibt, raschelt: Die Menschen hören, wo, das Alien nur die grobe Richtung', () => {
  for (const g of [nurVon('gras')[1]!, nurVon('busch')[1]!, nurVon('heckengang')[2]!]) {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!, p = mitten(g), ab = r.letztesEreignis;
    handUeber(r, { x: p.x + 12, z: 10 });
    versetze(f, { ...p, y: 0 });
    takte(r, GARTENWERTE.raschelt * TAKT - 2);
    assert.equal(gemeldet(r, 'raschelt').length, 0);
    takte(r, 5);
    assert.deepEqual(gemeldet(r, 'raschelt').map((e) => [e.mensch, e.x, e.z]), [[0, f.x, f.z]]);
    const alien = r.sichtFuer(0, ab).ereignisse;
    assert.deepEqual(alien.map((e) => e.art).filter((a) => a === 'raschelt' || a === 'laerm'), ['laerm']);
    assert.ok(alien.every((e) => !('x' in e)), 'keine Stelle');
    assert.ok(!siehtIhn(r));
    takte(r, GARTENWERTE.raschelt * TAKT);
    assert.equal(gemeldet(r, 'raschelt').length, 2, 'und noch einmal');
  }
});

test('wer nur hindurchläuft oder zwischendurch herauskommt, raschelt nicht', () => {
  const g = nurVon('gras')[1]!, r = rundeMitAlien(1), f = r.welt.menschen[0]!, p = mitten(g);
  for (let mal = 0; mal < 3; mal++) {
    versetze(f, { ...p, y: 0 });
    takte(r, (GARTENWERTE.raschelt - 1) * TAKT);
    versetze(f, { x: g.x + g.b / 2 + 1.5, y: 0, z: p.z });
    takte(r, 3);
  }
  assert.equal(gemeldet(r, 'raschelt').length, 0);
});

// ---------------------------------------------------------------- Die Meldung beim Ausbruch

/** Er geht durch einen offenen Ausgang; `je` läuft nach jedem Takt. */
function brichtAus(r: Runde, nr: number, je: () => void = () => {}): void {
  const f = r.welt.menschen[0]!, d = AUSGAENGE[nr]!;
  r.welt.durchgaenge[d.nr]!.zustand = 'offen';
  versetze(f, d.a);
  assert.ok(laufHinein(r, f, d.nr), d.art);
  for (let n = 0; n < 6 * TAKT && f.draussenSeit === null; n++) { r.schritt(); je(); }
  assert.ok(f.draussenSeit !== null, d.art);
}

test('mit dem ersten Schritt durch die Hauswand bekommt jedes Alien für genau zwei Sekunden seinen Ort, sonst niemand, und danach nie wieder', () => {
  for (const [nr, d] of AUSGAENGE.entries()) {
    const r = rundeMitAlien(2), f = r.welt.menschen[0]!;
    handUeber(r, { x: 34, z: 30 });
    brichtAus(r, nr, () => { if (f.draussenSeit === null) assert.deepEqual(r.sichtFuer(0).ausbrecher, [], `${d.art}: noch im Haus`); });
    assert.ok(vorDerWand(f) && f.draussenSeit === r.welt.zeit, d.art);
    let mal = 0;
    for (let n = 0; n < 5 * TAKT; n++) {
      const s = r.sichtFuer(0), [a] = s.ausbrecher;
      if (a) { mal++; assert.ok(a.mensch === 0 && weit(a, f) < 0.01, 'Sie geht mit.'); }
      assert.equal(a !== undefined, r.welt.zeit - f.draussenSeit! < GARTENWERTE.meldung - 1e-6, `${d.art}: nach ${n} Takten`);
      for (const sitz of [1, 2]) assert.deepEqual(r.sichtFuer(sitz).ausbrecher, []);
      r.schritt();
    }
    assert.equal(mal, GARTENWERTE.meldung * TAKT, d.art);
    assert.equal(gemeldet(r, 'ausbruch').length, 1, d.art);
    // Auch der Vorfall trägt eine Stelle: Wer sich später zuschaltet, bekommt ihn nicht nachgereicht.
    assert.ok(!r.sichtFuer(0, 0).ereignisse.some((e) => e.art === 'ausbruch'), d.art);
  }
});

test('auch wer dabei schon gedeckt ist, ist die zwei Sekunden zu sehen, aber nur als Ort; danach ist er weg', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, g = nurVon('gras')[1]!;
  handUeber(r, { x: 34, z: 30 });
  brichtAus(r, 0);
  versetze(f, { ...mitten(g), y: 0 });
  r.schritt();
  assert.ok(!siehtIhn(r));
  assert.equal(r.sichtFuer(0).ausbrecher.length, 1);
  takte(r, GARTENWERTE.meldung * TAKT);
  assert.ok(!siehtIhn(r) && r.sichtFuer(0).ausbrecher.length === 0);
});

test('auch ein Alien, das gerade repariert, erfährt es', () => {
  const r = rundeMitAlien(1);
  r.welt.pannen.push({ spiel: 'kabel', seit: r.welt.zeit });
  assert.ok(repariere(r, 'kabel'));
  brichtAus(r, 0);
  assert.ok(r.welt.alien.pflicht);
  assert.equal(r.sichtFuer(0).ausbrecher[0]?.mensch, 0);
});

test('kommt er zurück ins Haus und bricht noch einmal aus, gilt es wieder', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
  handUeber(r, { x: 34, z: 30 });
  brichtAus(r, 0);
  takte(r, 3 * TAKT);
  assert.deepEqual(r.sichtFuer(0).ausbrecher, []);
  versetze(f, AUSGAENGE[2]!.a);
  r.schritt();
  assert.equal(f.draussenSeit, null);
  brichtAus(r, 2);
  assert.equal(r.sichtFuer(0).ausbrecher.length, 1);
  assert.equal(gemeldet(r, 'ausbruch').length, 2);
});

// ---------------------------------------------------------------- Die Computergegner

test('der Mensch-Bot kommt von jedem Ausgang durch die Deckungen, und in keiner bleibt er sitzen', () => {
  for (const d of AUSGAENGE) {
    const r = rundeMitAlien(1, 9), f = r.welt.menschen[0]!, drin = new Set<number>();
    handUeber(r, { x: 34, z: 40 });
    versetze(f, d.b);
    r.setzeBot(1, true);
    for (let n = 0; n < GARTENWERTE.nachspiel * TAKT && f.ort === 'haus'; n++) { r.schritt(); const g = gruenBei(f); if (g) drin.add(g.nr); }
    assert.equal(f.ort, 'frei', d.art);
    assert.ok(drin.size >= 2, `${d.art}: nur ${drin.size} Deckungen`);
    assert.equal(gemeldet(r, 'raschelt').length, 0, d.art);
  }
});

test('das Alien-Bot sucht nach der Meldung dort weiter, wo es ihn zuletzt gesehen hat, und weiß nicht mehr als das', () => {
  const g = nurVon('gras')[1]!, gleich = (wo: Punkt): Punkt[] => {
    // Zwei Runden, in denen er sich nach der Meldung anders versteckt: Solange es ihn nicht sieht, tut die Hand in beiden dasselbe.
    const r = rundeMitAlien(1, 21), f = r.welt.menschen[0]!, spur: Punkt[] = [];
    handUeber(r, { x: 20, z: 30 });
    r.setzeBot(0, true);
    versetze(f, { x: g.x - g.b / 2 - 1, y: 0, z: g.z });
    f.draussenSeit = r.welt.zeit;
    takte(r, 4);
    f.draussenSeit = -Infinity;
    versetze(f, { ...wo, y: 0 });
    for (let n = 0; n < 1.2 * TAKT; n++) { r.schritt(); spur.push({ x: r.welt.alien.hand.x, z: r.welt.alien.hand.z }); }
    assert.ok(weit(r.welt.alien.hand, g) < weit({ x: 20, z: 30 }, g), 'Sie geht dorthin.');
    return spur;
  };
  const drin = mitten(g), a = gleich(drin), b = gleich({ x: drin.x, z: drin.z + 1.2 });
  assert.deepEqual(a, b);
});
