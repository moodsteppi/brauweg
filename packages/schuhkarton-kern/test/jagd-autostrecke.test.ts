/** Mit dem Flitzer durch die Haustür und über die Autostrecke bis auf die Straße. Regeln: autostrecke.ts, flitzer.ts; das Fahren selbst: bewegung.ts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, DURCHGAENGE, FEST, HAUSTUERKLAPPE, dingFlaeche, drinnen, festmacher, flitzerKoerper, istFrei, kreisGegen, liegtUeber, stehtImWeg } from '../src/jagd/arena.js';
import { AUTOTOR, FAHRBREIT, FAHRLINIE, HUETCHENPLAETZE, KIESEL, PFUETZE, SCHANZE, STRECKE, TUERLOCH, imTuerloch, inPfuetze, zurFahrlinie } from '../src/jagd/autostrecke.js';
import { knotenBei, lagemacher, netz, sucheWege } from '../src/jagd/bots/gemeinsam.js';
import { menschSchritt, neueLauffigur } from '../src/jagd/bewegung.js';
import { GARTENTORE, GRUND, HINDERNISSE, UMRISS, torBei, tormitte } from '../src/jagd/grund.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Flitzer, Lauffigur, Mensch, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { imGarten, versetze } from '../src/jagd/welt.js';
import { DT, FLITZER, GARTENWERTE, MENSCH, TAKT } from '../src/jagd/werte.js';
import { E, IM_KARTON, gemeldet, greife, handUeber, rundeMitAlien, schlage, takte, zeige } from './jagd-hilfe.js';

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const VOR_DER_KLAPPE: Punkt3 = { x: TUERLOCH.x, y: 0, z: 2.4 }, NORDEN = Math.PI;
interface Probe { r: Runde; f: Mensch; fl: Flitzer }
/** Der erste Mensch sitzt im Flitzer und schaut auf die Haustür. */
function probe(offen: boolean, ort: Punkt3 = VOR_DER_KLAPPE, winkel = NORDEN, menschen: 1 | 2 = 2): Probe {
  const r = rundeMitAlien(menschen), { welt } = r, f = welt.menschen[0]!;
  welt.durchgaenge[HAUSTUERKLAPPE]!.zustand = offen ? 'offen' : 'zu';
  welt.flitzer = { ...neueLauffigur(ort, winkel), lage: 'steht', fahrer: null };
  if (menschen > 1) versetze(welt.menschen[1]!, { x: 24, y: 0, z: 9 });
  versetze(f, { ...ort, x: ort.x - 1 });
  handUeber(r, { x: 8, z: 40 });
  takte(r, 2);
  assert.ok(r.handeln(f.sitz, { art: 'tun' }) && f.fahrt);
  return { r, f, fl: welt.flitzer };
}
const lenke = (r: Runde, f: Mensch, x: number, z: number): boolean => r.handeln(f.sitz, { art: 'laufen', x, z, springen: false });

/** Länge der Bahn bis zu jedem Knick. */
const AB: readonly number[] = FAHRLINIE.reduce<number[]>((l, p, i) => [...l, i === 0 ? 0 : l[i - 1]! + weit(FAHRLINIE[i - 1]!, p)], []);
const beiWeg = (s: number): Punkt => {
  const i = Math.max(1, AB.findIndex((a) => a >= s)), a = FAHRLINIE[i - 1]!, b = FAHRLINIE[i]!, t = (s - AB[i - 1]!) / (AB[i]! - AB[i - 1]!);
  return s >= AB.at(-1)! ? { x: FAHRLINIE.at(-1)!.x, z: FAHRLINIE.at(-1)!.z - 2 } : { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
};
/** Lenkt immer zu dem Punkt der Bahn, der `voraus` Meter vor ihm liegt. */
function lenker(voraus: number, gas = 1): (f: Punkt) => Punkt {
  let weg = 0;
  return (f) => {
    while (weg < AB.at(-1)! && weit(beiWeg(weg), f) < voraus) weg += 0.1;
    const z = beiWeg(weg), l = weit(z, f) || 1;
    return { x: ((z.x - f.x) / l) * gas, z: ((z.z - f.z) / l) * gas };
  };
}
/** Fährt die ganze Strecke; liefert die Sekunden von der Hauswand bis zur Freiheit. */
function fahreAb({ r, f }: Probe, lenkt: (f: Punkt, n: number) => Punkt, hoechstens = 40): { dauer: number; rumms: number; nass: number; hoch: number } {
  let ab: number | null = null, nass = 0, hoch = 0;
  for (let n = 0; n < hoechstens * TAKT && f.ort === 'haus'; n++) {
    const p = lenkt(f, n);
    lenke(r, f, p.x, p.z);
    r.schritt();
    if (ab === null && !drinnen(f)) ab = r.welt.zeit;
    if (f.y < 0.05 && inPfuetze(f)) nass++;
    hoch = Math.max(hoch, f.y);
  }
  return { dauer: f.ort === 'frei' ? r.welt.zeit - ab! : Infinity, rumms: gemeldet(r, 'rumms').length, nass: nass * DT, hoch };
}
const zuFuss = (): number => {
  const n = netz(), karte = sucheWege(n, { start: knotenBei(n, DURCHGAENGE[HAUSTUERKLAPPE]!.b), zu: new Set(), gesperrt: new Set(), haende: [], lage: lagemacher()(rundeMitAlien().welt) });
  return Math.min(...GARTENTORE.map((t) => karte.dauer[knotenBei(n, { ...tormitte(t), y: 0 }, 2)]!));
};

// ---------------------------------------------------------------- Durch die Klappe

test('durch die offene Katzenklappe fährt man einfach hindurch, hinaus und wieder herein; gemeldet wird es wie jeder Ausbruch', () => {
  const p = probe(true), { r, f, fl } = p;
  for (let i = 0; i < 1.2 * TAKT && drinnen(f); i++) { lenke(r, f, 0, -1); r.schritt(); }
  assert.ok(!drinnen(f) && f.fahrt && fl.fahrer === f.id, `${f.x} ${f.z}`);
  lenke(r, f, 0, -1);
  takte(r, 4);
  assert.ok(imGarten(f));
  const [e, ...mehr] = gemeldet(r, 'ausbruch');
  assert.ok(e && mehr.length === 0 && e.durchgang === HAUSTUERKLAPPE && e.mensch === f.id && Math.abs(e.x - TUERLOCH.x) < 1 && e.z < UMRISS.z0 && e.z > UMRISS.z0 - 0.6);
  assert.equal(gemeldet(r, 'rumms').length, 0);
  // Zwei Sekunden weiß das Alien, wo, danach nicht mehr.
  assert.ok(r.sichtFuer(0, 0).ereignisse.some((x) => x.art === 'ausbruch'));
  lenke(r, f, 0, 0);
  takte(r, Math.ceil((GARTENWERTE.meldung + 0.5) * TAKT));
  assert.ok(!r.sichtFuer(0, 0).ereignisse.some((x) => x.art === 'ausbruch'));
  for (let i = 0; i < 3 * TAKT && !(drinnen(f) && f.z > 1); i++) { const l = weit(f, VOR_DER_KLAPPE); lenke(r, f, (VOR_DER_KLAPPE.x - f.x) / l, (VOR_DER_KLAPPE.z - f.z) / l); r.schritt(); }
  assert.ok(drinnen(f) && f.fahrt && f.draussenSeit === null, 'und wieder herein');
});

test('ist sie zu, ist sie es auch für das Auto; zu Fuß läuft durch die offene niemand ohne Knopf', () => {
  for (const zustand of ['zu', 'verriegelt'] as const) {
    const { r, f } = probe(false);
    r.welt.durchgaenge[HAUSTUERKLAPPE]!.zustand = zustand;
    for (let i = 0; i < 2 * TAKT; i++) { lenke(r, f, 0, -1); r.schritt(); }
    assert.ok(drinnen(f) && f.z >= FLITZER.radius - 0.01, `${zustand}: ${f.z}`);
    assert.ok(gemeldet(r, 'rumms').length > 0 && gemeldet(r, 'ausbruch').length === 0);
  }
  const { r, f } = probe(true);
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  versetze(f, { ...VOR_DER_KLAPPE, z: 1 });
  for (let i = 0; i < TAKT; i++) { lenke(r, f, 0, -1); r.schritt(); }
  assert.ok(drinnen(f) && !f.gang);
  // Mit dem Knopf klettert er hindurch wie immer.
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  assert.equal((f as Mensch).gang?.nr, HAUSTUERKLAPPE);
});

test('macht das Alien die Klappe zu, während jemand darin steht, kommt er noch heraus, und wer dort aussteigt, steckt nicht in der Wand', () => {
  for (const z of [-0.1, -0.5]) {
    const { r, f } = probe(true, { x: TUERLOCH.x, y: 0, z });
    r.welt.durchgaenge[HAUSTUERKLAPPE]!.zustand = 'verriegelt';
    for (let i = 0; i < TAKT; i++) { lenke(r, f, 0, z > -0.3 ? 1 : -1); r.schritt(); }
    assert.ok(!imTuerloch(f) && f.fahrt, `${f.x} ${f.z}`);
    const q = probe(true, { x: TUERLOCH.x, y: 0, z });
    assert.ok(q.r.handeln(q.f.sitz, { art: 'tun' }) && !q.f.fahrt);
    assert.ok(drinnen(q.f) === z > -0.3 && istFrei(q.f.x, q.f.y, q.f.z, FEST));
  }
});

// ---------------------------------------------------------------- Die Strecke

test('die Bahn ist frei: Überall kommt der Flitzer durch, außer an ihr stößt er nirgends hindurch, und am Rand liegt sie im Garten', () => {
  const r = rundeMitAlien(1), koerper = flitzerKoerper(festmacher()({ ...r.welt, durchgaenge: r.welt.durchgaenge.map((d) => ({ ...d, zustand: 'offen' as const })) }), r.welt.dinge, null);
  for (let s = 0; s < AB.at(-1)! - 0.6; s += 0.1) {
    const p = beiWeg(s), nah = koerper.find((k) => stehtImWeg(k, 0, SCHANZE.hoch) && kreisGegen(p.x, p.z, FLITZER.radius, k));
    assert.ok(!nah, `${p.x.toFixed(1)} ${p.z.toFixed(1)}: ${nah?.id}`);
  }
  assert.equal(AUTOTOR.bei, GRUND.z0);
  assert.equal(AUTOTOR.nr, GARTENTORE.length);
  assert.deepEqual([TUERLOCH.z, TUERLOCH.t].map((v) => Math.round(v * 100) / 100), [-0.3, 0.6]);
  for (const d of DINGE) if (d.art === 'strauch') assert.ok(zurFahrlinie(d) > dingFlaeche(d.nr, d).b / 2 + FAHRBREIT);
  assert.ok(KIESEL.hoch > MENSCH.stufe && KIESEL.hoch < MENSCH.sprung && HUETCHENPLAETZE.length === 2);
  assert.ok(liegtUeber({ id: '', y: 0, dicke: 0, ...STRECKE }, FAHRLINIE[5]!.x, FAHRLINIE[5]!.z));
});

test('gut gefahren ist man etwas eher frei als zu Fuß, schlecht gefahren später, und das Auto ist mit weg', () => {
  const fuss = zuFuss(), p = probe(true), gut = fahreAb(p, lenker(1.7));
  assert.ok(gut.dauer < fuss - 1 && gut.dauer > fuss * 0.6, `gut: ${gut.dauer.toFixed(1)} s statt ${fuss.toFixed(1)}`);
  assert.ok(gut.nass < 0.15 && gut.hoch > SCHANZE.hoch + 0.1, `nass ${gut.nass}, ${gut.hoch} m hoch`);
  assert.deepEqual(gemeldet(p.r, 'entkommen').map((e) => [e.mensch, e.tor]), [[p.f.id, AUTOTOR.nr]]);
  p.r.schritt();
  assert.equal(p.r.welt.flitzer, null);
  // Er schaut kaum voraus, schlingert von Rand zu Rand und bleibt damit zu langsam für die Schanze.
  const q = probe(true), eckig = lenker(0.8, 0.65), schlecht = fahreAb(q, (f, n) => { const z = eckig(f), w = Math.sin(n / 7) * 1.25; return { x: z.x * Math.cos(w) - z.z * Math.sin(w), z: z.x * Math.sin(w) + z.z * Math.cos(w) }; });
  assert.ok(schlecht.dauer > fuss && schlecht.dauer < 40, `schlecht: ${schlecht.dauer.toFixed(1)} s statt ${fuss.toFixed(1)}`);
});

test('wer ohne Schwung über die Schanze rollt, landet in der Pfütze, und die bremst', () => {
  const ueber = (tempo: number): { x: number; nass: number } => {
    let f: Lauffigur = { ...neueLauffigur({ x: SCHANZE.x0 - 0.6, y: 0, z: SCHANZE.z }, Math.PI / 2), fahrt: { tempo } }, nass = 0, geflogen = false;
    for (let i = 0; i < 6 * TAKT && f.x < PFUETZE.x + PFUETZE.b / 2 + 0.3; i++) {
      f = menschSchritt(f, E(tempo / FLITZER.tempo, 0), DT, FEST).figur;
      geflogen ||= !f.amBoden && f.y > SCHANZE.hoch;
      if (f.amBoden && inPfuetze(f)) nass++;
    }
    assert.ok(tempo < 4 || geflogen, `${tempo}`);
    return { x: f.x, nass: nass * DT };
  };
  assert.ok(ueber(FLITZER.tempo).nass < 0.1, `${ueber(FLITZER.tempo).nass}`);
  assert.ok(ueber(3).nass > 0.5, `${ueber(3).nass}`);
});

test('anstoßen bremst und lässt das Auto schlingern, wirft aber niemanden hinaus; im Haus schlingert nichts', () => {
  const kegel = HUETCHENPLAETZE[0]!, { r, f, fl } = probe(true, { x: kegel.x - 2.6, y: 0, z: kegel.z + 0.12 }, Math.PI / 2);
  let kleinst = Infinity, weg = 0;
  for (let i = 0; i < 1.6 * TAKT; i++) {
    lenke(r, f, 1, 0);
    r.schritt();
    if (gemeldet(r, 'rumms').length > 0) { kleinst = Math.min(kleinst, f.fahrt!.tempo); weg = Math.max(weg, Math.abs(Math.atan2(Math.sin(f.winkel - Math.PI / 2), Math.cos(f.winkel - Math.PI / 2)))); }
  }
  assert.ok(gemeldet(r, 'rumms').length >= 1 && kleinst < 4 && weg > 0.2, `${kleinst} ${weg}`);
  assert.ok(f.fahrt && fl.fahrer === f.id && f.liegt === 0 && f.fahrt.schlingert === undefined, 'sitzt noch, und das Schlingern ist vorbei');
  const haus = probe(false);
  for (let i = 0; i < TAKT; i++) { lenke(haus.r, haus.f, 0, -1); haus.r.schritt(); assert.equal(haus.f.fahrt!.schlingert, undefined); }
  assert.ok(gemeldet(haus.r, 'rumms').length > 0);
});

test('zu Fuß bleibt alles beim Alten: Die Schranke geht nur für das Auto hoch, und der Fußweg führt nicht über die Strecke', () => {
  const m = tormitte(AUTOTOR);
  assert.equal(torBei(m), null);
  assert.equal(torBei(m, true), AUTOTOR.nr);
  // Die Schranke braucht ihre Zeit, und wer wegfährt, für den fällt sie wieder zu.
  const w = probe(true, { x: m.x, y: 0, z: -13 });
  for (let i = 0; i < (FLITZER.schranke - 0.3) * TAKT; i++) { lenke(w.r, w.f, 0, -1); w.r.schritt(); }
  assert.ok(w.f.ort === 'haus' && w.f.fahrt!.wartet! > FLITZER.schranke - 0.5);
  takte(w.r, TAKT);
  assert.equal(w.f.ort, 'frei');
  const { r, f } = probe(true);
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  versetze(f, { x: m.x, y: 0, z: m.z + 1 });
  for (let i = 0; i < 2 * TAKT; i++) { lenke(r, f, 0, -1); r.schritt(); }
  assert.equal(f.ort, 'haus');
  // Über die Kiesel kommt er mit einem Sprung wieder hinaus.
  versetze(f, { x: 53, y: 0, z: -4.4 });
  for (let i = 0; i < 2 * TAKT; i++) { r.handeln(f.sitz, { art: 'laufen', x: 0, z: -1, springen: i % 12 < 2 }); r.schritt(); }
  assert.ok(f.z < -5.5, `${f.z}`);
  // Und das Auto kommt nicht hinüber.
  const q = probe(true, { x: 52, y: 0, z: -3 });
  for (let i = 0; i < 1.5 * TAKT; i++) { lenke(q.r, q.f, 0, -1); q.r.schritt(); }
  assert.ok(q.f.z > -4.9, `${q.f.z}`);
  assert.ok(HINDERNISSE.filter((h) => h.art === 'kiesel').every((h) => h.y === KIESEL.hoch));
});

test('außen herum kommt kein Auto zur Schranke, nur über die Strecke', () => {
  // Von der Klappe aus alles, was ein Kreis von der Größe des Flitzers erreicht, ohne die Bahn zwischen den Kieseln zu benutzen: Die Bahn wird an einer Stelle zugemauert.
  const r = rundeMitAlien(1), zu = [{ x0: 57, x1: 64, z0: -5.6, z1: -4.9 }, { x0: 53, x1: 53.4, z0: -8.4, z1: -4.9 }, { x0: 46.6, x1: 48.8, z0: -11.2, z1: -10.8 }];
  const koerper = flitzerKoerper(festmacher()(r.welt), [], null).filter((k) => stehtImWeg(k, 0, MENSCH.stufe));
  const erreicht = (sperren: typeof zu): boolean => {
    const RASTER = 0.25, weg = new Set<string>(), offen: Punkt[] = [{ x: 50, z: -2 }];
    while (offen.length > 0) {
      const p = offen.pop()!, wo = `${p.x}:${p.z}`;
      if (weg.has(wo)) continue;
      weg.add(wo);
      if (p.x < 40 || p.x > 66 || p.z > -1 || p.z < GRUND.z0 + FLITZER.radius || sperren.some((s) => p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1) || koerper.some((k) => kreisGegen(p.x, p.z, FLITZER.radius - 0.02, k))) continue;
      if (torBei({ x: p.x, z: p.z - 0.1 }, true) === AUTOTOR.nr) return true;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) offen.push({ x: p.x + dx * RASTER, z: p.z + dz * RASTER });
    }
    return false;
  };
  assert.ok(erreicht([]), 'über die Strecke schon');
  for (const [i, s] of zu.entries()) assert.ok(!erreicht([s]), `an Sperre ${i} vorbei`);
});

// ---------------------------------------------------------------- Das Alien, und was aus dem Auto wird

test('das Alien zieht den Fahrer im Garten vom Sitz, das Auto bleibt dort stehen, und der Nächste fährt damit weiter', () => {
  const { r, f, fl } = probe(true, { x: 57, y: 0, z: -4 }, 0), zweiter = r.welt.menschen[1]!;
  handUeber(r, f);
  assert.ok(greife(r, f));
  for (let i = 0; i < 2 * TAKT && !r.welt.alien.traegt; i++) r.schritt();
  assert.equal(r.welt.alien.traegt?.id, f.id);
  r.schritt();
  assert.ok(r.welt.alien.flitzer === null && fl.fahrer === null && !f.fahrt);
  for (let i = 0; i < 8 * TAKT && r.welt.alien.traegt; i++) { zeige(r, IM_KARTON); r.schritt(); }
  assert.ok(!drinnen(fl) && fl.lage === 'steht' && r.welt.flitzer === fl);
  versetze(zweiter, { x: fl.x - 1, y: 0, z: fl.z });
  r.schritt();
  assert.ok(r.handeln(zweiter.sitz, { art: 'tun' }) && zweiter.fahrt && fl.fahrer === zweiter.id);
});

test('es kann das leere Auto auch draußen nehmen und werfen, und die Faust wirft den Fahrer dort hinaus', () => {
  const { r, f, fl } = probe(true, { x: 58.6, y: 0, z: -4 }, 0);
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  versetze(f, { x: 47, y: 0, z: -2 });
  takte(r, TAKT);
  handUeber(r, fl);
  assert.ok(greife(r, fl));
  for (let i = 0; i < 2 * TAKT && !r.welt.alien.flitzer; i++) r.schritt();
  assert.ok(r.welt.alien.flitzer && fl.lage === 'hand');
  takte(r, TAKT);
  assert.ok(r.handeln(0, { art: 'werfen' }));
  takte(r, 5 * TAKT);
  assert.ok((fl.lage as string) === 'steht' && istFrei(fl.x, fl.y, fl.z, flitzerKoerper(FEST, r.welt.dinge, fl).filter((k) => k.y > fl.y + MENSCH.stufe), FLITZER.radius - 0.05), `${fl.x} ${fl.y} ${fl.z}`);

  const p = probe(true, { x: 58.6, y: 0, z: -4 }, 0);
  handUeber(p.r, { x: 57.4, z: -3.4 });
  assert.ok(schlage(p.r));
  for (let i = 0; i < 2 * TAKT && p.f.fahrt; i++) p.r.schritt();
  assert.ok(!p.f.fahrt && p.f.zustand === 'geworfen' && p.fl.fahrer === null && gemeldet(p.r, 'geworfen').some((e) => e.mensch === p.f.id));
});

test('steht es draußen lange herum, steht es wieder an seinem Platz im Haus, nach einer Flucht auch', () => {
  const r = rundeMitAlien(2), { welt } = r, [f, g] = welt.menschen as [Mensch, Mensch];
  r.welt.durchgaenge[HAUSTUERKLAPPE]!.zustand = 'offen';
  // Der Platz vom Anfang gilt; `runde` in jagd-hilfe.ts räumt nur das Auto selbst weg.
  const stelle = (ort: Punkt3): Flitzer => (welt.flitzer = { ...neueLauffigur(ort, NORDEN), lage: 'steht', fahrer: null });
  for (const m of [f, g]) versetze(m, { x: 24, y: 0, z: 9 });
  handUeber(r, { x: 8, z: 40 });
  stelle({ x: 58.6, y: 0, z: -4 });
  takte(r, (FLITZER.heim.leer - 1) * TAKT);
  assert.ok(!drinnen(welt.flitzer!));
  takte(r, 2 * TAKT);
  const [heim] = gemeldet(r, 'flitzerHeim');
  assert.ok(heim && drinnen(welt.flitzer!) && welt.flitzer!.x === heim.x && welt.flitzer!.lage === 'steht');
  // Im Haus bleibt es stehen, wo es ist.
  takte(r, (FLITZER.heim.leer + 2) * TAKT);
  assert.equal(gemeldet(r, 'flitzerHeim').length <= 1, true);
  // Davongefahren: Erst ist es fort, dann steht es wieder da. Solange jemand auf seinem Platz steht, wartet es.
  stelle({ x: 58.2, y: 0, z: -12.7 });
  versetze(f, { x: 57.2, y: 0, z: -12.7 });
  takte(r, 2);
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  for (let i = 0; i < 4 * TAKT && f.ort === 'haus'; i++) { lenke(r, f, 0, -1); r.schritt(); }
  assert.equal(f.ort, 'frei');
  versetze(g, { x: heim.x + 1.2, y: 0, z: heim.z });
  lenke(r, g, 0, 0);
  takte(r, (FLITZER.heim.flucht + 1) * TAKT);
  if (g.ort === 'haus' && weit(g, heim) < FLITZER.heim.leute) assert.equal(welt.flitzer, null);
  versetze(g, { x: 24, y: 0, z: heim.x < 30 && heim.z < 14 ? 40 : 9 });
  takte(r, 2);
  assert.ok(welt.flitzer && weit(welt.flitzer, heim) < 1e-9);
});
