import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, festmacher, flaecheUnter, imKarton, istFrei, KARTON, KARTONWAENDE, kreisGegen, MAUERN, PAPPE, raumBei } from '../src/jagd/arena.js';
import { lauffigurVon, menschSchritt, neueLauffigur, rappleAuf, type Vorfall } from '../src/jagd/bewegung.js';
import { AUSSENWAENDE, GARAGE, bereichBei, GARTENTUEREN } from '../src/jagd/grund.js';
import { TERRARIENRAUM } from '../src/jagd/terrarienraum.js';
import { lochBei } from '../src/jagd/tunnel.js';
import type { DingStand, Eingabe, Flaeche, Kontext, Lauffigur, Mensch, Punkt, Punkt3, Wandhalt } from '../src/jagd/typen.js';
import { haengtAnWand, kippOrt, klebelage, merkeDelle } from '../src/jagd/wandkleben.js';
import { versetze, wirfUm } from '../src/jagd/welt.js';
import { DT, MENSCH, WURF } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { gemeldet, greife, handUeber, HAUS, raeumeAus, rundeMitAlien, schlage, takte } from './jagd-hilfe.js';

const NICHTS: Eingabe = { x: 0, z: 0, springen: false }, GANZ = WURF.klebt + WURF.loest + WURF.danach;
/** Eben aus der Hand: So fliegt er los. */
const geworfen = (ort: Punkt3, hin: Punkt, tempo: number = WURF.tempo): Lauffigur => ({ ...neueLauffigur(ort), vx: hin.x * tempo, vz: hin.z * tempo, vy: 1, amBoden: false, liegt: WURF.liegen, aufrappeln: { rest: 3, um: 0 }, zustand: 'geworfen', wurf: true });
/** Bis `ende` oder bis er steht; jeder Takt geht durch `je`. */
function fliege(f: Lauffigur, { fest = HAUS, dinge = [], eingabe = NICHTS, je, ende = 10 }: { fest?: readonly Flaeche[]; dinge?: readonly DingStand[]; eingabe?: Eingabe; je?: (f: Lauffigur, v: Vorfall[], t: number) => void; ende?: number } = {}): { f: Lauffigur; vorfaelle: Vorfall[] } {
  const vorfaelle: Vorfall[] = [];
  // Wer aufgekommen ist, ohne zu kleben, klebt auch nicht mehr.
  for (let t = 0; t < ende / DT && f.zustand === 'geworfen' && (f.wurf || f.klebt); t++) {
    const s = menschSchritt(f, eingabe, DT, fest, dinge);
    f = s.figur; vorfaelle.push(...s.vorfaelle); je?.(f, s.vorfaelle, t * DT);
  }
  return { f, vorfaelle };
}
/** Freie Wand in der Küche, zum Flur hin, zwischen Tür und Mauseloch. */
const WAND = { x: 57, z: 23.6 }, DAVOR: Punkt3 = { x: WAND.x, y: 1.6, z: WAND.z + 2 }, HIN: Punkt = { x: 0, z: -1 };
const kleben = (v: readonly Vorfall[]): Extract<Vorfall, { art: 'klebt' }> | undefined => v.find((e): e is Extract<Vorfall, { art: 'klebt' }> => e.art === 'klebt');

test('aus der Hand gegen eine Wand: Er klebt drei Sekunden, kippt langsam herunter und liegt dann nur noch kurz', () => {
  const zeiten: Partial<Record<string, number>> = {}, arten: string[] = [];
  const { f, vorfaelle } = fliege(geworfen(DAVOR, HIN), { je: (_f, v, t) => { for (const e of v) { arten.push(e.art); zeiten[e.art] = t; } if (_f.liegt < WURF.danach) zeiten.unten ??= t; } });
  assert.deepEqual(arten, ['landung', 'klebt', 'pelltAb', 'landung']);
  const halt = kleben(vorfaelle)!.halt;
  assert.ok(Math.abs(halt.z - WAND.z) < 1e-6 && halt.nz === 1 && halt.nx === 0 && !halt.pappe, JSON.stringify(halt));
  assert.ok(Math.abs(zeiten.pelltAb! - zeiten.klebt! - WURF.klebt) < 2 * DT, JSON.stringify(zeiten));
  assert.ok(Math.abs(zeiten.landung! - zeiten.pelltAb! - WURF.loest) < 2 * DT, JSON.stringify(zeiten));
  assert.ok(f.liegt === 0 && f.klebt === null && f.aufrappeln === null && f.amBoden && f.y === 0 && f.zustand === 'steht');
  // Er schaut danach ins Zimmer, nicht gegen die Wand.
  assert.ok(Math.abs(f.winkel) < 1e-6);
});

test('solange er hängt, rührt er sich nicht und nichts, was er drückt, hilft; erst am Boden kommt er damit schneller hoch', () => {
  let ort: Punkt3 | null = null, um = 0, half = 0, haengt = 0;
  const { f } = fliege(geworfen(DAVOR, HIN), {
    eingabe: { x: 1, z: 1, springen: true, zieht: true },
    je: (g) => {
      um += 0.2;
      const zaehlt = rappleAuf(g, um);
      if (!haengtAnWand(g)) { if (zaehlt && g.klebt) half++; return; }
      assert.ok(!zaehlt, 'Drücken zählte an der Wand');
      haengt++;
      if (klebelage(g.liegt).kippt > 0) return;
      ort ??= { x: g.x, y: g.y, z: g.z };
      assert.deepEqual({ x: g.x, y: g.y, z: g.z }, ort);
      assert.ok(g.y >= WURF.haengt.von && g.y <= WURF.haengt.bis && !g.amBoden && g.tempo === 0);
    },
  });
  assert.ok(half >= 4 && Math.abs(haengt * DT - WURF.klebt - WURF.loest) < 3 * DT, `${half} Drücke, ${haengt * DT} s`);
  assert.equal(f.klebt, null);
});

test('insgesamt dauert es kaum länger als ein gewöhnlicher Wurf', () => {
  assert.ok(WURF.klebt === 3 && WURF.loest >= 1 && WURF.loest <= 1.4);
  assert.ok(GANZ + 0.7 <= WURF.liegen, `${GANZ} s nach dem Einschlag`);
  assert.ok(GANZ - WURF.spart <= WURF.aufrappeln.schnellstens + 1);
});

test('nur der Wurf aus der Hand klebt: weder die Faust noch, wer vorher schon aufkam, noch, wer zu langsam oder schräg ankommt', () => {
  const klebt = (f: Lauffigur): boolean => !!kleben(fliege(f).vorfaelle);
  assert.ok(klebt(geworfen(DAVOR, HIN)));
  assert.ok(!klebt({ ...geworfen(DAVOR, HIN), wurf: false }));
  assert.ok(!klebt(geworfen(DAVOR, HIN, WURF.klebtAb - 1)));
  assert.ok(!klebt(geworfen({ ...DAVOR, x: 53, z: WAND.z + 2 }, { x: Math.sin(1.2), z: -Math.cos(1.2) })));
  // Fliegt flach los, kommt auf und rutscht erst dann gegen die Wand.
  assert.ok(!klebt({ ...geworfen({ ...DAVOR, y: 0.1 }, HIN), vy: 0 }));
  const g = { ...rundeMitAlien().welt.menschen[0]! };
  versetze(g, { ...DAVOR, y: 0, z: WAND.z + 0.8 });
  wirfUm(g, { x: g.x, z: g.z + 1 }, 1);
  assert.ok(Math.hypot(g.vx, g.vz) > WURF.klebtAb && !g.wurf && !klebt(g));
});

test('an Türen, Glas, Klappen und Möbeln prallt er ab wie bisher', () => {
  const gegen = (ort: Punkt3, hin: Punkt): Wandhalt | null => kleben(fliege(geworfen(ort, hin)).vorfaelle)?.halt ?? null;
  for (const t of GARTENTUEREN) {
    const mitte = (t.von + t.bis) / 2, z = t.achse === 'z';
    assert.equal(gegen({ x: z ? mitte : t.bei - t.seite * 1.5, y: 1.6, z: z ? t.bei - t.seite * 1.5 : mitte }, { x: z ? 0 : t.seite, z: z ? t.seite : 0 }), null, JSON.stringify(t));
  }
  for (const art of ['klappe', 'gitter', 'mauerloch', 'abfluss'] as const) {
    const { a, b } = DURCHGAENGE.find((d) => d.art === art)!, l = Math.hypot(b.x - a.x, b.z - a.z), hin = { x: (b.x - a.x) / l, z: (b.z - a.z) / l };
    assert.equal(gegen({ x: a.x - hin.x, y: 1.4, z: a.z - hin.z }, hin), null, art);
  }
  // Mitten in der freien Wand steht ein Schrank: Dann ist es keine freie Wand mehr.
  const schrank: Flaeche = { id: 'probe', x: WAND.x, z: WAND.z + 0.5, b: 3, t: 1, y: 5, dicke: 5 };
  assert.equal(kleben(fliege(geworfen(DAVOR, HIN), { fest: [...HAUS, schrank] }).vorfaelle), undefined);
});

test('am Schuhkarton klebt er außen, innen nie', () => {
  // An der Seite ohne Löcher: Neben einem Weg hinaus klebt niemand, sonst hinge er vor ihm.
  const x = KARTON.x0 - PAPPE.dicke, treffer = Array.from({ length: 12 }, (_, i) => 26.5 + i * 0.3).map((n) => kleben(fliege(geworfen({ x: n, y: 1.6, z: KARTON.z0 - PAPPE.dicke - 1.6 }, { x: 0, z: 1 })).vorfaelle)?.halt).filter((h) => h?.pappe);
  assert.ok(treffer.length > 3, `${treffer.length} an der Pappe`);
  for (const h of treffer) assert.ok(Math.abs(h!.z - KARTON.z0 + PAPPE.dicke) < 1e-6 && h!.y + MENSCH.hoehe < PAPPE.hoehe);
  for (let z = KARTON.z0 + 1; z < KARTON.z1; z += 0.5) assert.ok(!kleben(fliege(geworfen({ x: KARTON.x0 + 2, y: 1.6, z }, { x: -1, z: 0 })).vorfaelle), `innen bei ${z}, Wand ${x}`);
});

test('tausende Würfe durch das ganze Haus: nie in der Wand, nie hinter einem Möbel, nie über einem Loch, und am Ende immer auf freiem Boden', () => {
  const r = rundeMitAlien(2, 11), { dinge } = r.welt, fest = festmacher()(r.welt), z = zufallAus(31), waende = [...MAUERN, ...AUSSENWAENDE, ...KARTONWAENDE], raeume = new Map<string, number>();
  let wuerfe = 0, klebte = 0;
  for (let i = 0; i < 6000; i++) {
    const [x0, x1, z0, z1] = i % 4 === 0 ? ([[TERRARIENRAUM.x0, TERRARIENRAUM.x1, TERRARIENRAUM.z0, TERRARIENRAUM.z1], [4, 32, 47.2, 64], [GARAGE.x0, GARAGE.x1, GARAGE.z0, GARAGE.z1]] as const)[(i / 4) % 3]! : [0, 68, 0, 46] as const, p = { x: x0 + z() * (x1 - x0), y: 0.5 + z() * 1.6, z: z0 + z() * (z1 - z0) }, w = z() * 2 * Math.PI;
    if (!raumBei(p.x, p.z) || imKarton(p) || !istFrei(p.x, p.y, p.z, fest)) continue;
    wuerfe++;
    const start = { ...geworfen(p, { x: Math.sin(w), z: Math.cos(w) }), vy: WURF.hoch }, zimmer = bereichBei(p);
    const { f, vorfaelle } = fliege(start, {
      fest, dinge,
      je: (g) => {
        if (!g.klebt) return;
        assert.ok(istFrei(g.x, g.y, g.z, fest), `steckt bei ${JSON.stringify([g.x, g.y, g.z, g.klebt])}`);
        assert.ok(g.y >= 0 && bereichBei(g) === bereichBei({ x: g.klebt.x + g.klebt.nx * 0.1, z: g.klebt.z + g.klebt.nz * 0.1 }));
      },
    });
    const halt = kleben(vorfaelle)?.halt;
    if (!halt) continue;
    klebte++;
    const wo = halt.pappe ? 'karton' : raumBei(f.x, f.z)!;
    raeume.set(wo, (raeume.get(wo) ?? 0) + 1);
    const hier = JSON.stringify([p, w, halt]);
    assert.ok(waende.some((e) => kreisGegen(halt.x - halt.nx * 0.05, halt.z - halt.nz * 0.05, 0.01, e) && e.y >= PAPPE.hoehe), `keine Wand dahinter: ${hier}`);
    assert.ok(zimmer !== 'garten' && bereichBei(f) !== 'garten', hier);
    assert.ok(f.amBoden && Math.abs(f.y) < 1e-6 && (flaecheUnter(f.x, f.z, 0.1, fest)?.y ?? 0) === 0 && istFrei(f.x, f.y, f.z, fest), `kein freier Boden: ${hier}`);
    assert.ok(!lochBei(f.x, f.z) && f.drin === null && !f.gang, `über einem Loch oder in einem Ding: ${hier}`);
  }
  assert.ok(klebte > 200, `${klebte} von ${wuerfe}`);
  assert.deepEqual([...raeume.keys()].sort(), ['badezimmer', 'flur', 'garage', 'heizraum', 'karton', 'kueche', 'schlafzimmer', 'terrarien', 'wohnzimmer'], JSON.stringify([...raeume]));
});

test('stellt ihm die Hand inzwischen etwas in den Weg, fällt er davor herunter und steckt nie darin', () => {
  let fest: readonly Flaeche[] = HAUS, f = geworfen(DAVOR, HIN);
  const kiste: Flaeche = { id: 'probe', x: WAND.x, z: WAND.z + 1.6, b: 2, t: 1.8, y: 2, dicke: 2 };
  for (let t = 0; t < 12 / DT && f.zustand === 'geworfen'; t++) {
    f = menschSchritt(f, NICHTS, DT, fest).figur;
    if (f.klebt) fest = [...HAUS, kiste];
    if (f.klebt) assert.ok(istFrei(f.x, f.y, f.z, fest));
  }
  assert.ok(f.zustand !== 'geworfen' && f.amBoden && f.y === 0);
});

test('das Gerät rechnet dasselbe voraus: Der Zustand übersteht die Leitung', () => {
  let a = geworfen(DAVOR, HIN);
  let b = JSON.parse(JSON.stringify(a)) as Lauffigur;
  for (let t = 0; t < 8 / DT; t++) {
    a = menschSchritt(a, NICHTS, DT, HAUS).figur;
    b = menschSchritt(JSON.parse(JSON.stringify(lauffigurVon(b))) as Lauffigur, NICHTS, DT, HAUS).figur;
    assert.deepEqual(b, a);
  }
});

test('der Bogen herunter fängt in der Delle an, geht nur abwärts und in den Raum und endet am Boden', () => {
  const k: Wandhalt = { x: 10, y: 1.5, z: 4, nx: 0, nz: 1 };
  let vorher = kippOrt(k, 0);
  assert.deepEqual([vorher.x, vorher.y, vorher.z], [10, 1.5, 4 + MENSCH.radius]);
  for (let w = 0.05; w <= 1.0001; w += 0.05) { const p = kippOrt(k, w); assert.ok(p.y <= vorher.y && p.z >= vorher.z - 1e-9); vorher = p; }
  assert.ok(Math.abs(vorher.y) < 1e-6 && Math.abs(vorher.z - 4 - WURF.faellt) < 1e-6);
});

// ---------------------------------------------------------------- In der Runde

const kontext = (r: ReturnType<typeof rundeMitAlien>): Kontext => (r as unknown as { nach: { k: Kontext }[] }).nach[0]!.k;
/** Das Alien hat ihn vor der freien Wand in der Hand und wirft ihn dagegen. */
function wirfAnDieWand(startwert = 7): { r: ReturnType<typeof rundeMitAlien>; f: Mensch; g: Mensch } {
  const r = rundeMitAlien(2, startwert);
  raeumeAus(r);
  const [f, g] = r.welt.menschen as [Mensch, Mensch], a = r.welt.alien;
  versetze(g, { x: 14, y: 0, z: 27 });
  versetze(f, { ...DAVOR, y: 0, z: WAND.z + 3 });
  handUeber(r, f);
  f.zustand = 'zappelt'; a.traegt = { id: f.id, seit: r.welt.zeit };
  kontext(r).melde({ art: 'gegriffen', mensch: f.id, x: f.x, y: f.y, z: f.z });
  takte(r, Math.ceil(WURF.fruehestens / DT) + 1);
  a.handZiel = { x: a.hand.x, z: a.hand.z - 6 };
  assert.ok(r.handeln(0, { art: 'werfen' }));
  for (let i = 0; i < 60 && !f.klebt; i++) r.schritt();
  assert.ok(f.klebt, 'er klebt nicht');
  return { r, f, g };
}

test('in der Runde: Beide Seiten sehen, wo er hängt, aber nur solange er dort hängt, und hören davon', () => {
  const { r, f } = wirfAnDieWand(), sicht = (sitz: number) => r.sichtFuer(sitz, 0).menschen.find((m) => m.id === f.id)!;
  for (const sitz of [0, f.sitz]) { const s = sicht(sitz); assert.ok(s.klebt && s.klebt.nz === 1 && s.liegt! > 5, JSON.stringify(s)); }
  assert.equal(gemeldet(r, 'klebt').length, 1);
  while (f.zustand === 'geworfen') r.schritt();
  assert.ok(!('klebt' in sicht(f.sitz)) && !('liegt' in sicht(f.sitz)));
  assert.equal(gemeldet(r, 'pelltAb').length, 1);
  assert.equal(r.welt.dellen.length, 1);
  assert.deepEqual(r.sichtFuer(0, 0).dellen, r.sichtFuer(f.sitz, 0).dellen);
});

test('greifen darf ihn das Alien auch von der Wand; ein Faustschlag daneben holt ihn nicht herunter, und mitgerissen wird von dort niemand', () => {
  const { r, f, g } = wirfAnDieWand();
  versetze(g, { x: f.x + 0.8, y: 0, z: f.z + 0.6 });
  takte(r, 10);
  assert.notEqual(g.zustand, 'geworfen');
  versetze(g, { x: 14, y: 0, z: 27 });
  handUeber(r, { x: f.x, z: f.z + 1 });
  while (!schlage(r)) r.schritt();
  while (gemeldet(r, 'schlag').length === 0) r.schritt();
  assert.ok(f.klebt && haengtAnWand(f) && f.y >= WURF.haengt.von);
  handUeber(r, f);
  for (let i = 0; i < 90 && f.zustand !== 'zappelt'; i++) { greife(r, f); r.schritt(); }
  assert.equal(f.zustand, 'zappelt');
  assert.deepEqual([f.klebt, f.liegt, f.aufrappeln, f.wurf], [null, 0, null, false]);
});

test('eine Delle bleibt bis zum Ende der Runde, höchstens die letzten sechs, und eine neue am selben Fleck ersetzt die alte', () => {
  const welt = { zeit: 0, dellen: [] as ReturnType<typeof rundeMitAlien>['welt']['dellen'] };
  for (let i = 0; i < 9; i++) { welt.zeit = i; merkeDelle(welt, { x: i * 3, y: 1, z: 0, nx: 0, nz: 1 }); }
  assert.deepEqual(welt.dellen.map((d) => d.um), [3, 4, 5, 6, 7, 8]);
  welt.zeit = 20;
  merkeDelle(welt, { x: 15.5, y: 1.2, z: 0, nx: 0, nz: 1 });
  assert.deepEqual(welt.dellen.map((d) => d.um), [3, 4, 6, 7, 8, 20]);
  // Auf der anderen Seite derselben Mauer ist eine andere Wand.
  merkeDelle(welt, { x: 15.5, y: 1.2, z: -1.2, nx: 0, nz: -1 });
  assert.equal(welt.dellen.length, WURF.dellen);
  assert.ok(welt.dellen.some((d) => d.nz === 1 && d.x === 15.5));
});
