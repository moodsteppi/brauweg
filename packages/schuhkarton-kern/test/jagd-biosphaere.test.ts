/** Das große Terrarium, in dem man herumläuft: der Weg auf den Bonsai, die Höhle, der kleine Zugang der Menschen, die große Klappe der Kreatur und dass keine Hand hineinkommt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, FEST, MOEBEL, TERRARIUM, TERRARIUMPLATZ, flaecheUnter, istFrei, unterkante } from '../src/jagd/arena.js';
import { AMEISENSTRASSE, AUSGUCK, BIOSPHAERE, FELS, GLASHAUS, HOEHLE, KLAPPE, SCHLUPFLOCH, STAMM, TUEMPEL, VERSATZ, GLASDECKE, hinterGlas, imGlashaus, inHoehle, klappenFlaeche } from '../src/jagd/biosphaere.js';
import { knotenBei, lagemacher, netz, sucheWege, wegNach } from '../src/jagd/bots/gemeinsam.js';
import { gedeckt } from '../src/jagd/deckung.js';
import { imTerrarienraum } from '../src/jagd/grund.js';
import { WARTEPLATZ } from '../src/jagd/kreatur.js';
import { BECKENTISCH, MOMOTISCH, TISCHBEINE } from '../src/jagd/terrarienraum.js';
import type { Runde } from '../src/jagd/runde.js';
import { siehtMensch } from '../src/jagd/sicht.js';
import type { Lauffigur, Mensch, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, KREATUR, MENSCH, TAKT } from '../src/jagd/werte.js';
import { E, fehlerhaft, greife, handUeber, raeumeAus, runde, rundeMitAlien, schlage, spiele } from './jagd-hilfe.js';

const ZU = klappenFlaeche({ offen: false }), OFFEN = klappenFlaeche({ offen: true });
/** Eine Stelle am Boden im eigenen Maß des Terrariums, wie im Plan über biosphaere.ts. */
const B = VERSATZ.y, hier = (x: number, z: number): Punkt3 => ({ x: x + VERSATZ.x, y: B, z: z + VERSATZ.z });
const tuer = { x: (SCHLUPFLOCH.x0 + SCHLUPFLOCH.x1) / 2, innen: GLASHAUS.z1 - 0.7, aussen: GLASHAUS.z1 + 0.7 }, tor = (KLAPPE.z0 + KLAPPE.z1) / 2;
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
/** Läuft geradeaus von Punkt zu Punkt, ohne je zu springen. */
function laufe(start: { x: number; y: number; z: number }, weg: readonly Punkt[], zusatz = ZU): Lauffigur {
  let i = 0;
  const { f, verlauf, vorfaelle } = spiele(start, 40 * TAKT, (_, g) => {
    while (i < weg.length && weit(g, weg[i]!) < 0.15) i++;
    const ziel = weg[i];
    if (!ziel) return E();
    const d = weit(g, ziel);
    return E((ziel.x - g.x) / d, (ziel.z - g.z) / d);
  }, zusatz);
  assert.equal(i, weg.length, `bleibt bei ${f.x.toFixed(2)} ${f.y.toFixed(2)} ${f.z.toFixed(2)} hängen, auf dem Weg nach ${JSON.stringify(weg[i])}`);
  for (const g of verlauf) assert.equal(fehlerhaft(g, zusatz), null);
  assert.ok(vorfaelle.every((v) => v.art !== 'sprung'), 'Dafür muss niemand springen.');
  return f;
}
/** Vom Schlupfloch an den Fuß des Stamms und hinauf bis zum Ausguck. */
const HINAUF: readonly Punkt[] = [{ x: tuer.x, z: tuer.innen }, hier(13.1, 17.5), hier(12.4, 14.4), hier(12.35, 13.3), ...STAMM.map(({ x, z }, i) => (i === 0 ? hier(11.2, 13.4) : { x, z })), AUSGUCK];

// ---------------------------------------------------------------- Bau

test('Das Terrarium steht frei bei den anderen Terrarien: nichts ragt hinein, und nur im Glas ist es dicht', () => {
  assert.ok(imTerrarienraum({ x: GLASHAUS.x0, z: GLASHAUS.z0 }) && imTerrarienraum({ x: GLASHAUS.x1, z: GLASHAUS.z1 }) );
  for (const m of MOEBEL) if (m.art !== 'terrarium') assert.ok(m.x + m.b / 2 <= GLASHAUS.x0 || m.x - m.b / 2 >= GLASHAUS.x1 || m.z + m.t / 2 <= GLASHAUS.z0 || m.z - m.t / 2 >= GLASHAUS.z1 || m.y <= B, m.id);
  for (const d of DINGE) assert.ok(!hinterGlas(d), d.art);
  // Ringsum an der Scheibe entlang, einen Schritt daneben: Hinein geht es nur an den beiden Stellen.
  const durch = (x: number, z: number): boolean => istFrei(x, B, z, [...FEST, ...OFFEN]);
  for (let x = GLASHAUS.x0 + 0.05; x < GLASHAUS.x1; x += 0.1) { assert.ok(!durch(x, GLASHAUS.z0 + 0.1)); const luft = Math.min(x - SCHLUPFLOCH.x0, SCHLUPFLOCH.x1 - x) - MENSCH.radius; if (Math.abs(luft) > 0.01) assert.equal(durch(x, GLASHAUS.z1 - 0.1), luft > 0, `${x}`); }
  for (let z = GLASHAUS.z0 + 0.05; z < GLASHAUS.z1; z += 0.1) { assert.ok(!durch(GLASHAUS.x0 + 0.1, z)); const luft = Math.min(z - KLAPPE.z0, KLAPPE.z1 - z) - MENSCH.radius; if (Math.abs(luft) > 0.01) assert.equal(durch(GLASHAUS.x1 - 0.1, z), luft > 0, `${z}`); }
});
test('Der Stamm liegt fast waagrecht: lange Stufen, jede so niedrig, dass man einfach hinaufläuft', () => {
  let davor = 0;
  for (const s of STAMM) { assert.ok(s.y - davor > 0 && s.y - davor < MENSCH.stufe - 1e-6, `${s.y}`); assert.ok(Math.min(s.b, s.t) >= 1); davor = s.y; }
  const lang = STAMM.slice(1).reduce((n, s, i) => n + weit(s, STAMM[i]!), 0);
  assert.ok(davor / lang < 0.3, `steigt auf ${lang.toFixed(1)} m um ${davor} m`);
  assert.ok(Math.abs(AUSGUCK.y - B - davor) < 1e-9 && AUSGUCK.y > B + FELS.dach + 1, 'Oben schaut man über den Felsen hinweg.');
  // Unter dem hohen Teil geht es in die Höhle.
  for (let x = FELS.mund.x0 + 0.3; x < FELS.mund.x1 - 0.25; x += 0.1) for (let z = hier(0, 18).z; z < hier(0, 19.7).z; z += 0.1) assert.ok(istFrei(x, B, z, FEST), `${x} ${z}`);
});

// ---------------------------------------------------------------- Laufen

test('Durch den kleinen Zugang hinein, den Stamm hinauf bis zum Ausguck, denselben Weg zurück und wieder hinaus: alles im Laufen', () => {
  const oben = laufe({ x: tuer.x, y: B, z: tuer.aussen }, HINAUF);
  assert.ok(Math.abs(oben.y - AUSGUCK.y) < 1e-6 && weit(oben, AUSGUCK) < 0.3);
  const unten = laufe(AUSGUCK, [...HINAUF].reverse().concat({ x: tuer.x, z: tuer.aussen }));
  assert.ok(unten.y === B && !imGlashaus(unten));
});
test('In die Höhle bis vor den Glaskasten und wieder hinaus, auch durch den Tümpel und die Ameisenstraße entlang', () => {
  const mund = { x: (FELS.mund.x0 + FELS.mund.x1) / 2, z: FELS.z1 + 0.4 }, vor = hier(9.2, 19.7);
  // Wo er um die Ecke biegt, ist der Stamm schon hoch genug, um darunter hindurchzulaufen.
  const hin = [{ x: tuer.x, z: tuer.innen }, hier(12.6, 19.2), vor, mund, { x: mund.x, z: hier(0, 17.4).z }], drin = laufe({ x: tuer.x, y: B, z: tuer.aussen }, [...hin, TERRARIUMPLATZ]);
  assert.ok(inHoehle(drin) && drin.y === B && weit(drin, TERRARIUMPLATZ) < 0.3);
  assert.ok(!imGlashaus(laufe(drin, [...hin].reverse().concat({ x: tuer.x, z: tuer.aussen }))));
  laufe(hier(12.6, 16.4), [hier(12.9, 14.4), { x: TUEMPEL.x, z: TUEMPEL.z }, hier(14.6, 15)]);
  laufe({ ...AMEISENSTRASSE[1]!, y: B }, AMEISENSTRASSE.slice(2, -1));
});
test('Nirgends darin bleibt man stecken: Von jeder Stelle des Wegenetzes findet ein Computergegner hinaus, bei geschlossener und bei offener Klappe', () => {
  const n = netz(), r = runde(1), lage = lagemacher(), drin = n.knoten.filter((k) => hinterGlas(k)), start = knotenBei(n, { x: tuer.x, y: B, z: tuer.aussen });
  raeumeAus(r);
  assert.ok(drin.length > 200, `${drin.length}`);
  for (const offen of [false, true]) {
    r.welt.terrarium.offen = offen;
    const l = lage(r.welt), such = (von: number): ReturnType<typeof sucheWege> => sucheWege(n, { start: von, zu: new Set(), gesperrt: new Set(), haende: [], lage: l }), hinein = such(start);
    for (const ziel of [AUSGUCK, TERRARIUMPLATZ]) {
      const k = knotenBei(n, ziel), weg = wegNach(hinein, k);
      assert.ok(weg.length > 0 && hinein.dauer[k]! < 12, `${hinein.dauer[k]}`);
      assert.ok(such(k).dauer[start]! < 12);
    }
    for (const k of drin) if (!l.zu[k.nr] && hinein.dauer[k.nr]! < Infinity) assert.ok(such(k.nr).dauer[start]! < Infinity, `${k.x} ${k.y} ${k.z}`);
  }
});

// ---------------------------------------------------------------- Die beiden Zugänge

/** Einer steht vor der Scheibe, die Hand ist weit weg. */
function davor(startwert = 7): { r: Runde; f: Mensch } {
  const r = rundeMitAlien(1, startwert), f = r.welt.menschen[0]!;
  raeumeAus(r);
  handUeber(r, { x: 60, z: 24 });
  versetze(f, TERRARIUMPLATZ);
  return { r, f };
}
/** Als wäre sie eben befreit worden. */
const lassFrei = (r: Runde): void => { r.welt.terrarium.auf = 3; r.welt.kreatur.lage = 'raus'; r.welt.kreatur.seit = r.welt.zeit; r.welt.kreatur.dauer = KREATUR.raus; };
const hindurch = (r: Runde, f: Mensch, von: { x: number; z: number }, nach: { x: number; z: number }): boolean => {
  versetze(f, { ...von, y: B });
  for (let i = 0; i < 2 * TAKT; i++) { const d = weit(f, nach); if (d < 0.2) return true; r.handeln(f.sitz, { art: 'laufen', x: (nach.x - f.x) / d, z: (nach.z - f.z) / d, springen: false }); r.schritt(); }
  return false;
};

test('Der kleine Zugang ist immer offen, in beide Richtungen; die große Klappe nur, solange die Kreatur draußen ist', () => {
  const { r, f } = davor(), klein = [{ x: tuer.x, z: tuer.aussen }, { x: tuer.x, z: tuer.innen }] as const, gross = [{ x: GLASHAUS.x1 + 0.8, z: tor }, { x: GLASHAUS.x1 - 1, z: tor }] as const;
  const pruefe = (offen: boolean, wann: string): void => {
    assert.equal(r.welt.terrarium.offen, offen, wann);
    assert.ok(hindurch(r, f, ...klein) && hindurch(r, f, klein[1], klein[0]), `${wann}: der kleine Zugang`);
    assert.equal(hindurch(r, f, ...gross), offen, `${wann}: hinein`);
    assert.equal(hindurch(r, f, gross[1], gross[0]), offen, `${wann}: hinaus`);
  };
  pruefe(false, 'am Anfang');
  lassFrei(r);
  while (r.welt.kreatur.lage === 'raus') r.schritt();
  pruefe(true, 'sie wartet davor');
  // Eingefangen und heimgeschwebt.
  Object.assign(r.welt.kreatur, { lage: 'heim', seit: r.welt.zeit, dauer: 2, von: { x: r.welt.kreatur.x, y: 0, z: r.welt.kreatur.z } });
  assert.ok(r.welt.terrarium.offen, 'Sie muss ja noch hindurch.');
  while (r.welt.kreatur.lage !== 'drin') r.schritt();
  pruefe(false, 'sie ist wieder daheim');
});
test('Schnappt die Klappe zu, während jemand darin steht, wird niemand zerdrückt: Er steht danach frei auf einer der beiden Seiten', () => {
  for (const x of [GLASHAUS.x1 - 0.5, GLASHAUS.x1 - 0.3, GLASHAUS.x1 - 0.15, GLASHAUS.x1 - 0.05, GLASHAUS.x1 + 0.2]) for (const z of [KLAPPE.z0 + 0.3, tor, KLAPPE.z1 - 0.3]) {
    const { r, f } = davor();
    r.welt.terrarium.offen = true;
    versetze(f, { x, y: B, z });
    r.schritt();
    r.welt.terrarium.offen = false;
    for (let i = 0; i < TAKT / 2; i++) r.schritt();
    assert.equal(fehlerhaft(f, ZU), null, `${x} ${z}`);
    assert.ok(istFrei(f.x, f.y, f.z, [...FEST, ...ZU]), `${x} ${z} → ${f.x} ${f.z}`);
  }
});
test('Das Alien erfährt von der Klappe erst, wenn es die Kreatur hört oder sie auf dem Tisch sitzen sieht', () => {
  for (const schaut of [false, true]) {
    const { r } = davor(), alien = r.welt.alien.sitz, k = r.welt.kreatur;
    lassFrei(r);
    let auf = 0;
    for (; k.lage === 'raus' || k.lage === 'wartet'; r.schritt()) {
      if (schaut && k.lage === 'wartet') handUeber(r, WARTEPLATZ);
      if (!r.welt.terrarium.offen) continue;
      auf += DT;
      assert.ok(r.sichtFuer(r.welt.menschen[0]!.sitz).terrarium.offen);
      const s = r.sichtFuer(alien), sieht = schaut && k.lage === 'wartet';
      // Im ersten Takt danach kann die Hand noch unterwegs sein.
      if (r.welt.zeit - k.seit > 0.1) { assert.equal(s.terrarium.offen, sieht); assert.equal(s.kreatur?.lage, sieht ? 'wartet' : 'drin'); }
      assert.ok(!s.nurKreatur);
    }
    assert.ok(auf > KREATUR.wartet, `${auf}`);
    assert.ok(r.sichtFuer(alien).terrarium.offen && r.sichtFuer(alien).nurKreatur);
  }
});

// ---------------------------------------------------------------- Die Tische

test('Unter den Tischen läuft man hindurch, hinauf geht es an jedem Tischbein und mit ein paar Sätzen über die Sachen davor, auch für Computergegner', () => {
  for (let x = MOMOTISCH.x0 + 1; x < MOMOTISCH.x1 - 1; x += 0.5) for (const z of [48.4, 52, 55]) assert.ok(istFrei(x, 0, z, FEST), `${x} ${z}`);
  // Am Bein: geradewegs dagegen, nach vorn zum Zimmer hin frei.
  for (const { tisch, x, z } of TISCHBEINE) {
    const platte = tisch === 'momotisch' ? MOMOTISCH : BECKENTISCH, hin = tisch === 'beckentisch' ? { x: 1, z: 0 } : z > 50 ? { x: 0, z: -1 } : { x: -1, z: 0 }, von = { x: x - hin.x * 1.2, y: 0, z: z - hin.z * 1.2 };
    if (!istFrei(von.x, 0, von.z, FEST)) continue;
    const { f } = spiele(von, 5 * TAKT, (_, g) => (g.y >= platte.hoehe - 0.01 ? E() : E(hin.x, hin.z)), ZU);
    assert.ok(Math.abs(f.y - platte.hoehe) < 0.01, `${tisch} ${x} ${z}: ${f.x.toFixed(2)} ${f.y.toFixed(2)} ${f.z.toFixed(2)}`);
  }
  const n = netz(), r = runde(1);
  raeumeAus(r);
  const l = lagemacher()(r.welt), such = (p: Punkt3): ReturnType<typeof sucheWege> => sucheWege(n, { start: knotenBei(n, p), zu: new Set(), gesperrt: new Set(), haende: [], lage: l }), tuerVorn = { x: 57.4, y: 0, z: 47 }, hoch = such(tuerVorn);
  for (const ziel of [WARTEPLATZ, { x: tuer.x, y: B, z: tuer.aussen }, { x: 61.7, y: BECKENTISCH.hoehe, z: 52.3 }]) assert.ok(hoch.dauer[knotenBei(n, ziel)]! < 9 && such(ziel).dauer[knotenBei(n, tuerVorn)]! < 9, `${ziel.x}: ${hoch.dauer[knotenBei(n, ziel)]}`);
});
test('Unter dem Tisch packt die Hand zu wie unter jedem anderen, oben daneben auch, und über dem Glas schwebt sie nur', () => {
  for (const ort of [{ x: 45, y: 0, z: 52 }, { x: 52.4, y: B, z: 48.6 }]) {
    const { r, f } = davor();
    versetze(f, ort); handUeber(r, { x: ort.x + 3, z: ort.z }); r.schritt();
    greife(r, ort);
    for (let i = 0; i < 3 * TAKT && f.zustand !== 'zappelt'; i++) { r.schritt(); const { x, y, z } = r.welt.alien.hand; assert.ok(!(hinterGlas({ x, y: y - 0.2, z }) && y > B + 0.5) || y > GLASDECKE - 3, `${x} ${y} ${z}`); }
    assert.equal(f.zustand, 'zappelt', JSON.stringify(ort));
  }
});

// ---------------------------------------------------------------- Das Alien davor

test('Hinter Glas kommt keine Hand und keine Faust an jemanden heran, auch nicht durch die offene Klappe; draußen davor schon', () => {
  for (const offen of [false, true]) for (const ort of [hier(13.4, 16.6), AUSGUCK, TERRARIUMPLATZ, { x: GLASHAUS.x1 - 0.5, y: B, z: tor }]) {
    const { r, f } = davor();
    r.welt.terrarium.offen = offen;
    versetze(f, ort);
    handUeber(r, ort);
    greife(r, ort);
    for (let i = 0; i < 2 * TAKT; i++) r.schritt();
    assert.notEqual(f.zustand, 'zappelt', JSON.stringify(ort));
    schlage(r);
    for (let i = 0; i < 2 * TAKT; i++) r.schritt();
    assert.ok(f.liegt === 0 && weit(f, ort) < 0.1, JSON.stringify(ort));
  }
  const { r, f } = davor(), draussen = { x: GLASHAUS.x1 + 1.2, y: B, z: tor };
  versetze(f, draussen);
  handUeber(r, draussen);
  greife(r, draussen);
  for (let i = 0; i < 2 * TAKT && f.zustand !== 'zappelt'; i++) r.schritt();
  assert.equal(f.zustand, 'zappelt');
});
test('Durch das Glas sieht es, wer dort läuft; in der Höhle sieht es niemanden, so nah die Hand auch ist', () => {
  const { r, f } = davor();
  versetze(f, hier(13.4, 16.6));
  handUeber(r, f);
  r.schritt();
  assert.ok(siehtMensch(r.welt, f));
  for (const p of [TERRARIUMPLATZ, hier(6, 17.8), hier(9.4, 16.8)]) { assert.ok(inHoehle(p) && gedeckt(p, p)); versetze(f, p); handUeber(r, p); r.schritt(); assert.ok(!siehtMensch(r.welt, f)); }
  assert.ok(!inHoehle(AUSGUCK) && !inHoehle(hier(7.6, 19.4)) && !gedeckt(AUSGUCK, AUSGUCK));
});
test('Die Maße passen zusammen: Der Glaskasten füllt den Schacht hinten, davor ist Platz, und über ihm ist offen', () => {
  assert.ok(Math.abs(HOEHLE.z0 - (TERRARIUM.z + TERRARIUM.t / 2)) < 1e-9 && TERRARIUM.h < FELS.dach && TERRARIUM.y === B);
  assert.ok(FELS.schacht.z1 > TERRARIUM.z + TERRARIUM.t / 2 && FELS.schacht.z0 <= TERRARIUM.z - TERRARIUM.t / 2 + 1e-9);
  assert.ok(FELS.decke > MENSCH.hoehe + 0.9);
  // Der Boden darin ist die Tischplatte.
  for (const p of [TERRARIUMPLATZ, TUEMPEL, AMEISENSTRASSE[3]!]) assert.equal(flaecheUnter(p.x, p.z, B + 0.2, FEST)?.y, B);
  assert.ok(BIOSPHAERE.every((f) => f.dicke > 0 && unterkante(f) > B - 1e-9));
});
