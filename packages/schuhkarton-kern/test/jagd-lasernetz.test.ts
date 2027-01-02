/** Das Lasernetz im Spinnentunnel: Ebene für Ebene hindurch, immer wenn die Lücke am weitesten offen ist. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEST, istFrei } from '../src/jagd/arena.js';
import { lauffigurVon, menschSchritt, neueLauffigur, type Vorfall } from '../src/jagd/bewegung.js';
import { netzplan, netzreif } from '../src/jagd/bots/netzhand.js';
import { MENSCHEN } from '../src/jagd/bots/werte.js';
import { istLaut } from '../src/jagd/horchen.js';
import { TUNNELLUKE, VERBINDUNG } from '../src/jagd/grund.js';
import { NETZMITTE, PLAETZE, ebeneX, imNetz, netzabstand, netzdauer, netzdruck, netzoffen, netztakt, netzweg, platzX } from '../src/jagd/lasernetz.js';
import type { Lauffigur, Netzgang, Punkt3 } from '../src/jagd/typen.js';
import { loesen, versetze, wirfUm } from '../src/jagd/welt.js';
import { DT, MENSCH, NETZ, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, gemeldet, runde, rundeMitAlien, spiele, takte } from './jagd-hilfe.js';

const V = VERBINDUNG, LINKS: Punkt3 = { x: 30.6, y: 0, z: NETZMITTE }, RECHTS: Punkt3 = { x: V.x1 + 0.6, y: 0, z: NETZMITTE };
/** Drückt so viele Sekunden neben dem Augenblick: ein Eintrag je Halt, danach nie wieder. */
function winde(plan: readonly (number | null)[], r: 1 | -1 = 1, sekunden = 12, von: Punkt3 | Lauffigur = r > 0 ? LINKS : RECHTS, stick: number = r) {
  let nr = -1, war = false;
  return spiele(von, sekunden * TAKT, (_, f) => {
    const steht = f.netz?.lage === 'steht';
    if (steht && !war) nr++;
    war = steht;
    const p = plan[nr] ?? null;
    return { ...E(stick, 0), zieht: steht && p !== null && Math.abs(f.netz!.seit + DT - netztakt(f.netz!.folge).erst - p) < DT / 2 + 1e-9 };
  });
}
const netz = (v: readonly Vorfall[]): string[] => v.flatMap((e) => (e.art === 'netz' ? [`${e.was}${e.nr}${e.genau ? '!' : ''}`] : []));
const GUT = 0.1, FRUEH = -0.25, SPAET = 0.28;

test('fünf Ebenen im Stück hinter der Luke, davor, dazwischen und dahinter ein freier Platz in der Mitte', () => {
  assert.ok(NETZ.ebenen === 5 && PLAETZE === 6);
  for (let i = 0; i < PLAETZE; i++) assert.ok(istFrei(platzX(i), 0, NETZMITTE, FEST), `${i}`);
  for (let i = 0; i < NETZ.ebenen; i++) assert.ok(Math.abs(ebeneX(i) - (platzX(i) + platzX(i + 1)) / 2) < 1e-9);
  // Zwischen Bad und Heizraum ist nichts im Weg, und vor der anderen Öffnung hat man Platz, sich wieder aufzurichten.
  assert.ok(platzX(0) > TUNNELLUKE.bis + MENSCH.radius && platzX(5) < V.x1 - MENSCH.radius);
  for (const p of [{ x: platzX(0), z: NETZMITTE }, { x: platzX(5), z: NETZMITTE }, { x: 33, z: V.z1 + 0.5 }, { x: 33, z: 49 }]) assert.ok(!imNetz(p), `${p.x} ${p.z}`);
  assert.ok(imNetz({ x: platzX(0) + 0.01, z: V.z0 + 0.1 }));
});

test('der Augenblick kommt im Takt immer wieder: Wer wartet, verpasst nichts', () => {
  for (const folge of [0, 2, 9]) {
    const { erst, takt } = netztakt(folge);
    for (const n of [0, 1, 2, 7]) {
      const um = erst + n * takt;
      assert.ok(Math.abs(netzabstand(um, folge)) < 1e-9 && Math.abs(netzoffen(um, folge) - 1) < 1e-9 && netzoffen(um + takt / 2, folge) < 1e-9);
      assert.deepEqual([-0.3, -0.1, 0, 0.1, 0.3].map((d) => netzdruck(um + d, folge)), [n === 0 && um - 0.3 < NETZ.pause ? 'zaehltNicht' : 'frueh', 'gut', 'genau', 'gut', 'spaet'], `${folge} ${n}`);
      // Wer drücken darf, sieht eine weite Lücke.
      assert.ok(netzoffen(um + NETZ.fenster.gut, folge) > 0.65);
    }
  }
  assert.ok(netztakt(3).takt < netztakt(0).takt && netzdauer(3) < netzdauer(1) && netzdauer(9) === netzdauer(NETZ.folge + 1));
  assert.ok(netzweg(0) === 0 && netzweg(1) === 1 && Math.abs(netzweg(0.5) - 0.5) < 1e-9);
});

test('wer jedes Mal trifft, ist in rund fünf Sekunden hindurch, in beide Richtungen, und läuft am Ende einfach weiter', () => {
  for (const r of [1, -1] as const) {
    const s = winde(Array(5).fill(GUT), r), drin = s.verlauf.filter((f) => f.netz).length * DT;
    assert.deepEqual(netz(s.vorfaelle), (r > 0 ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0]).map((n) => `huscht${n}`));
    assert.ok(drin > 4.2 && drin < 5.6, `${drin}`);
    assert.ok(r > 0 ? s.f.x > V.x1 + 1 : s.f.x < V.x0, `${s.f.x}`);
    assert.ok(s.f.netz === null && s.verlauf.find((f, i) => i > 9 && f.netz === null && s.verlauf[i - 3]!.netz !== null && s.verlauf[i - 1]!.netz === null)!.zustand === 'laeuft');
    for (let i = 1; i < s.verlauf.length; i++) {
      const a = s.verlauf[i - 1]!, b = s.verlauf[i]!;
      assert.ok(b.y === 0 && b.amBoden && Math.hypot(b.x - a.x, b.z - a.z) <= MENSCH.tempo * DT + 0.03, `Ruck bei ${a.x} ${b.x}`);
      if (b.netz) assert.ok((b.x - a.x) * r > -0.13, `zurück bei ${a.x}`);
      if (b.netz && a.netz && b.netz.lage === 'steht' && b.netz.seit > 0.4) assert.ok(Math.abs(b.x - platzX(b.netz.platz)) < 1e-2 && Math.abs(b.z - NETZMITTE) < 1e-2);
    }
  }
});

test('genau getroffen geht es in einem Fluss gleich durch zwei, aber nie über das Ende hinaus', () => {
  const s = winde([0, 0, 0]);
  assert.deepEqual(netz(s.vorfaelle), ['huscht0!', 'huscht1!', 'huscht2!', 'huscht3!', 'huscht4!']);
  const drin = s.verlauf.filter((f) => f.netz).length * DT;
  assert.ok(drin < 4.4, `${drin}`);
  assert.ok(s.verlauf.filter((f) => f.netz?.platz === 1).every((f) => f.netz!.lage === 'huscht'), 'dazwischen kein Halt');
  const eine = winde([GUT, GUT, GUT, GUT, 0]);
  assert.ok(eine.f.netz === null && eine.f.x > V.x1);
});

test('daneben zuckt er am Faden und bleibt, zweimal hintereinander wirft es ihn eine Ebene zurück, ganz vorn nicht', () => {
  for (const [wann, spaet] of [[FRUEH, false], [SPAET, true]] as const) {
    const s = winde([GUT, wann], 1, 3.4), n = s.f.netz!;
    assert.deepEqual(netz(s.vorfaelle), ['huscht0', 'streift1']);
    assert.ok(n.platz === 1 && n.lage === 'steht' && n.folge === 0 && n.patzer === 1 && n.spaet === spaet);
    assert.ok(s.verlauf.some((f) => f.zustand === 'zuckt'));
  }
  const zwei = winde([GUT, GUT, SPAET, FRUEH], 1, 6);
  assert.deepEqual(netz(zwei.vorfaelle), ['huscht0', 'huscht1', 'streift2', 'zurueck2']);
  assert.ok(zwei.f.netz!.platz === 1 && zwei.f.netz!.daneben === 0 && Math.abs(zwei.f.x - platzX(1)) < 1e-2);
  assert.deepEqual(netz(winde([FRUEH, SPAET, FRUEH], 1, 5).vorfaelle), ['streift0', 'streift0', 'streift0']);
  // Ein Treffer dazwischen, und es zählt von vorn.
  assert.deepEqual(netz(winde([FRUEH, GUT, FRUEH, GUT], 1, 6).vorfaelle), ['streift0', 'huscht0', 'streift1', 'huscht1']);
});

test('der Stick sagt nur die Richtung: Mittendrin kann man umkehren, an den Enden läuft man hinaus, und ohne ihn steht man einfach', () => {
  const da = winde([GUT, GUT], 1, 2.8).f;
  assert.equal(da.netz!.platz, 2);
  const steht = spiele(da, 200, () => E(0, 0));
  assert.ok(steht.f.netz!.platz === 2 && steht.f.zustand === 'duckt' && steht.f.netz!.hin === 1 && steht.vorfaelle.length === 0);
  const heim = winde([GUT, GUT, GUT], -1, 8, steht.f);
  assert.deepEqual(netz(heim.vorfaelle), ['huscht1', 'huscht0']);
  assert.ok(heim.f.x < platzX(0) - 1);
  // Quer zum Gang gedrückt, ist weder das eine noch das andere.
  assert.ok(spiele(steht.f, 20, () => E(-0.1, 1)).f.netz!.hin === 1);
  const raus = spiele(winde([], 1, 1).f, 10, () => E(-1, 0));
  assert.ok(raus.f.netz === null && raus.f.x < platzX(0));
});

test('auch wer springt, kommt ungedrückt nicht daran vorbei, und wer mittendrin landet, steht auf dem nächsten Platz', () => {
  for (let ab = 1; ab <= 12; ab++) {
    const s = spiele({ ...LINKS, x: 29.4 }, 100, (t) => E(1, 0, t >= ab && t < ab + 3));
    assert.ok(s.f.netz?.platz === 0 || netz(s.vorfaelle).every((v) => v.startsWith('streift')), `${ab}: ${s.f.x}`);
    assert.ok(s.verlauf.every((f) => f.x < platzX(1)), `${ab}`);
  }
  for (const [x, platz] of [[32.2, 1], [33.5, 3], [34.9, 4]] as const) {
    const f = { ...neueLauffigur({ x, y: 0.5, z: NETZMITTE + 0.3 }, -Math.PI / 2), amBoden: false, zustand: 'faellt' as const }, s = spiele(f, 20, () => E(0, 0));
    assert.ok(s.f.netz?.platz === platz && s.f.netz.hin === -1 && s.f.y === 0 && Math.abs(s.f.z - NETZMITTE) < 1e-2, `${x}: ${s.f.netz?.platz} ${s.f.y}`);
  }
});

test('die Vorhersage rechnet dasselbe: Eine Kopie mitten darin läuft genauso weiter und hängt nicht am Original', () => {
  const mitte = winde([GUT], 1, 1.3).f, kopie = lauffigurVon(mitte);
  assert.deepEqual(kopie, mitte);
  assert.notEqual(kopie.netz, mitte.netz);
  let a = mitte, b = lauffigurVon(JSON.parse(JSON.stringify(mitte)) as Lauffigur);
  for (let t = 0; t < 120; t++) { const e = { ...E(1, 0), zieht: t % 17 === 0 }; a = menschSchritt(a, e, DT, FEST).figur; b = menschSchritt(b, e, DT, FEST).figur; }
  assert.deepEqual(a, b);
});

test('auf der Kreatur gilt es nicht, und wer darin absteigt, umfällt oder gepackt wird, hängt nicht mehr daran', () => {
  const f = winde([GUT], 1, 1.6).f;
  assert.ok(f.netz);
  const ritt = { ...lauffigurVon(f), ritt: { lage: 'boden', vx: 0, vz: 0, nx: 0, nz: 0, wy: 0, rest: 0, dauer: 0, ausgang: null, nach: null } as unknown as Lauffigur['ritt'] };
  const reitet = menschSchritt(ritt, E(1, 0), DT, FEST).figur;
  assert.ok(reitet.netz === null && reitet.zustand === 'reitet');
  // Von den Regelteilen aus: umgeworfen, in die Hand, abgestiegen.
  const q = runde(2), m = q.welt.menschen[0]!;
  const hinein = (): void => { versetze(m, { x: platzX(2), y: 0, z: NETZMITTE }); q.schritt(); assert.equal(m.netz?.platz, 2); };
  hinein(); loesen(m); assert.equal(m.netz, null);
  hinein(); wirfUm(m, { x: 1, z: 0 }, 1); q.schritt(); assert.ok(m.netz === null && m.zustand === 'geworfen');
  for (let t = 0; t < 5 * TAKT && m.liegt > 0; t++) q.schritt();
  q.schritt();
  assert.ok(m.liegt === 0 && m.netz, 'wieder auf den Beinen, ist er wieder darin');
});

test('der Faden zischt: Das hört das Alien wie einen Krachmacher, aber nicht jedes Mal gleich wieder; ein Treffer ist leise', () => {
  const q = rundeMitAlien(2), m = q.welt.menschen[0]!, druecke = (neben: number): void => {
    while (m.netz!.lage !== 'steht' || m.netz!.seit + DT < netztakt(m.netz!.folge).erst + neben - 1e-9) q.schritt();
    q.handeln(m.sitz, { art: 'laufen', x: 1, z: 0, springen: false, zieht: true });
    q.schritt();
  };
  versetze(m, { x: platzX(0) + 0.1, y: 0, z: NETZMITTE });
  q.schritt();
  druecke(GUT);
  takte(q, 3);
  assert.deepEqual([gemeldet(q, 'netz').map((e) => e.was), gemeldet(q, 'laerm').length], [['huscht'], 0]);
  assert.ok(!istLaut(m, q.welt.zeit));
  druecke(SPAET);
  takte(q, 2);
  const laerm = gemeldet(q, 'laerm');
  assert.deepEqual([gemeldet(q, 'netz').map((e) => e.was), laerm.length], [['huscht', 'streift'], 1]);
  assert.ok(istLaut(m, q.welt.zeit));
  // Gleich noch einmal: Es wirft ihn zurück, aber gemeldet ist er schon.
  druecke(SPAET);
  takte(q, 2);
  assert.ok(gemeldet(q, 'netz').at(-1)!.was === 'zurueck');
  const sicht = q.sichtFuer(q.welt.menschen[1]!.sitz).menschen.find((f) => f.id === m.id)!;
  assert.deepEqual(sicht.netz, { platz: m.netz!.platz, hin: 1, lage: 'zurueck', dauer: NETZ.zurueck, folge: 0 });
});

test('ein Bot kommt aus eigener Kraft hindurch, jede Stärke, in beide Richtungen', () => {
  for (const st of ['leicht', 'mittel', 'schwer'] as const) for (const r of [1, -1] as const) {
    const zufall = zufallAus(5);
    let um: number | null = null;
    const s = spiele(r > 0 ? LINKS : RECHTS, 60 * TAKT, (t, f) => {
      const n = f.netz;
      if (!n || n.lage !== 'steht') um = null; else um ??= t * DT - n.seit + netzplan(n, MENSCHEN[st].zugtakt, zufall());
      return { ...E(r, 0), zieht: um !== null && t * DT + DT >= um };
    });
    const drin = s.verlauf.filter((f) => f.netz).length * DT;
    assert.ok(s.f.netz === null && drin < (st === 'leicht' ? 30 : 16), `${st} ${r}: ${drin}`);
  }
});

test('Bots: fehlerlos ohne je zwei auf einmal, und schwer trifft öfter als mittel, mittel öfter als leicht', () => {
  const s = spiele(LINKS, 12 * TAKT, (_, f) => ({ ...E(1, 0), zieht: f.netz !== null && netzreif(f.netz) }));
  assert.deepEqual(netz(s.vorfaelle), ['huscht0', 'huscht1', 'huscht2', 'huscht3', 'huscht4']);
  const n: Netzgang = winde([], 1, 1).f.netz!, trifft = (st: keyof typeof MENSCHEN): number => {
    let gut = 0;
    for (let i = 0; i < 200; i++) if (['gut', 'genau'].includes(netzdruck(Math.ceil(netzplan(n, MENSCHEN[st].zugtakt, i / 200) / DT) * DT, 0))) gut++;
    return gut / 200;
  };
  const [l, m, k] = [trifft('leicht'), trifft('mittel'), trifft('schwer')];
  assert.ok(l >= 0.4 && l < m && m < k && k > 0.9, `${l} ${m} ${k}`);
});
