/** Der Wildgarten: ein abgeschlossener Raum unter freiem Himmel, der Weg durch das gekippte Fenster, Fluss, Riesenbaum, die drei Ausgänge samt Damm und ihren Waffen, und ob die Bots zurechtkommen. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ABLAGEN, FENSTERSPALT, KAESTEN, STATIONEN, WERKZEUG_FUER, amHohenVorbei, drinnen, flaecheUnter, freieSicht, gangDauer, inWand, istFrei, raumBei } from '../src/jagd/arena.js';
import { menschSchritt, neueLauffigur } from '../src/jagd/bewegung.js';
import { DAMMWEG } from '../src/jagd/damm.js';
import { DARUEBER, ausserReichweite } from '../src/jagd/fliegerlage.js';
import { aufsGelaende, bereichBei, vorDerWand } from '../src/jagd/grund.js';
import { GRUEN, gruenBei } from '../src/jagd/gruen.js';
import { kurbeln, kurbeltempo } from '../src/jagd/knack/kurbeln.js';
import { knotenBei, lagemacher, netz, sucheWege, wegNach } from '../src/jagd/bots/gemeinsam.js';
import { knackzug, neueKnackhand } from '../src/jagd/bots/knacker.js';
import { MENSCHEN } from '../src/jagd/bots/werte.js';
import type { Runde } from '../src/jagd/runde.js';
import { istKurbel, kannKnacken } from '../src/jagd/tun.js';
import type { AusgangArt, KurbelAufgabe, Lauffigur, Mensch, Punkt, Punkt3, WildfluchtArt } from '../src/jagd/typen.js';
import { imGarten, versetze } from '../src/jagd/welt.js';
import { DT, DURCHGANG, GARTENWERTE, KNACK, MENSCH, SCHLAG, STURZ, TAKT, WAFFE } from '../src/jagd/werte.js';
import { WILDTEILE } from '../src/jagd/wildflaechen.js';
import {
  BAUMPILZE, BLUMENKASTEN, EICHHORNAST, FENSTERWEG, FLUSSSTAMM, FLUSSSTEINE, KIPPFENSTER, LOCHRICHTUNG, RIESENBAUM, SPALIER, STROEMUNG, VOR_DEM_BAUM, WILDFLUCHTEN, WILDGARTEN, WILDKAESTEN,
  flussBei, imBaum, imWildgarten,
} from '../src/jagd/wildgarten.js';
import { zufallAus } from '../src/zufall.js';
import { mit } from './jagd-bots-hilfe.js';
import { E, HAUS, ausgang, fehlerhaft, gemeldet, greife, handUeber, knackeBis, laufHinein, raeumeAus, ruesteAus, runde, rundeMitAlien, schlage, spiele, takte } from './jagd-hilfe.js';
import { bis, spieler } from './jagd-spiele-hilfe.js';
import { bewaffne } from './jagd-waffen-hilfe.js';

const FLUCHTEN = Object.keys(WILDFLUCHTEN) as WildfluchtArt[];
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const boden = ({ x, z }: Punkt): Punkt3 => ({ x, y: 0, z });
const MITTEN: Punkt = { x: 22, z: 71.6 };
/** Klettert mit jedem Zug im Takt. */
const klettere = (f: Lauffigur, x: number, z: number): { x: number; z: number; springen: boolean; zieht: boolean } => ({ x, z, springen: false, zieht: f.klettert !== null && f.klettert.seit >= 0.45 });
const lauf = (r: Runde, f: Mensch, x: number, z: number, springen = false): void => { r.handeln(f.sitz, { art: 'laufen', x, z, springen }); };

describe('Der Raum', () => {
  it('ist ein Zimmer unter freiem Himmel: Niemand gilt dort als ausgebrochen, und von außen sieht niemand hinein', () => {
    for (const p of [MITTEN, { x: -9, z: 53 }, { x: -13, z: 84 }]) assert.deepEqual([bereichBei(p), raumBei(p.x, p.z), drinnen(p), vorDerWand(p)], ['wildgarten', 'wildgarten', true, false]);
    for (const p of [{ x: 20, z: 87 }, { x: -16, z: 60 }]) assert.ok(vorDerWand(p) && !drinnen(p));
    for (const [a, b] of [[MITTEN, { x: 20, z: 60 }], [{ x: -8, z: 45 }, { x: -8, z: 50 }], [{ x: -9, z: 53 }, { x: 10, z: 53 }], [{ x: 30, z: 70 }, { x: 40, z: 60 }]] as const) assert.ok(!freieSicht(a, b) && !freieSicht(b, a), `${a.x} ${a.z}`);
    // Um das Bad herum schaut auch darin niemand.
    assert.ok(freieSicht(MITTEN, { x: -12, z: 80 }) && !freieSicht({ x: -1, z: 50 }, { x: 30, z: 66 }));
  });

  it('ist abgeschlossen: Wer in irgendeine Richtung rennt und springt, bleibt darin', () => {
    for (const ab of [MITTEN, { x: -11, z: 50 }, { x: -13, z: 81 }, { x: 31, z: 80 }, { x: 0, z: 58 }]) for (let i = 0; i < 12; i++) {
      const w = (i * Math.PI) / 6, s = spiele(boden(ab), 12 * TAKT, (t) => E(Math.sin(w), Math.cos(w), t % 12 < 4));
      for (const f of s.verlauf) assert.ok(imWildgarten(f) && fehlerhaft(f) === null, `${ab.x} ${ab.z} ${i}: ${f.x} ${f.y} ${f.z} ${fehlerhaft(f)}`);
    }
  });

  it('die Hand kommt hin und hält nie in einer Wand oder im Baum', () => {
    for (let x = -16; x <= 35; x += 0.7) for (let z = 45; z <= 88; z += 0.7) {
      const p = amHohenVorbei({ x, z });
      assert.ok(!inWand(p) && weit(p, RIESENBAUM) > RIESENBAUM.r, `${x} ${z}: ${p.x} ${p.z}`);
      if (imWildgarten({ x, z }) && x > WILDGARTEN.x0 + 1 && z < WILDGARTEN.z1 - 1 && (x < 2 || z > 66) && x < WILDGARTEN.x1 - 1 && z > WILDGARTEN.z0 + 1) assert.ok(imWildgarten(p), `${x} ${z}`);
      assert.deepEqual(aufsGelaende(p), p);
    }
    const r = rundeMitAlien(1), a = r.welt.alien;
    handUeber(r, { x: 20, z: 52 });
    r.handeln(a.sitz, { art: 'hand', ...MITTEN });
    takte(r, 6 * TAKT);
    assert.ok(weit(a.hand, MITTEN) < 0.1, 'geradeaus durch die Wand vom Bad');
  });

  it('kein Alarm: Wer dort läuft, steht in keiner Meldung, und das Alien sieht ihn nur in seinem Licht', () => {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
    versetze(f, boden(MITTEN));
    handUeber(r, { x: 40, z: 12 });
    takte(r, 5);
    assert.ok(!imGarten(f) && f.draussenSeit === null && gemeldet(r, 'ausbruch').length === 0);
    assert.deepEqual([r.sichtFuer(0).ausbrecher, r.sichtFuer(0).menschen], [[], []]);
    handUeber(r, { x: MITTEN.x + 1, z: MITTEN.z });
    r.schritt();
    assert.deepEqual(r.sichtFuer(0).menschen.map((m) => m.id), [f.id]);
    greife(r, f);
    for (let i = 0; i < 2 * TAKT && f.zustand !== 'zappelt'; i++) r.schritt();
    assert.equal(f.zustand, 'zappelt');
  });

  it('Kästchen und Ablagen liegen frei, und meist hat eines von den Kästchen einen Schlüssel', () => {
    for (const p of WILDKAESTEN) assert.ok(KAESTEN.some((k) => k.x === p.x && k.z === p.z) && !WILDTEILE.some((t) => Math.abs(t.x - p.x) < (t.b + 0.9) / 2 && Math.abs(t.z - p.z) < (t.t + 0.7) / 2) && !flussBei(p.x, p.z));
    for (const p of ABLAGEN.filter(imWildgarten)) assert.ok(istFrei(p.x, p.y, p.z, HAUS));
    let zu = 0;
    for (let s = 1; s <= 200; s++) if (runde(2, s).welt.kaesten.some((k) => k.zustand === 'zu' && imWildgarten(KAESTEN[k.nr]!))) zu++;
    assert.ok(zu > 130, `${zu} von 200`);
  });

  it('das Grüne: Schilf wie Gras, Farn und Laub wie ein Busch, und darin fehlt man dem Alien', () => {
    const wild = GRUEN.filter((g) => g.wild);
    assert.deepEqual(GRUEN.map((g) => g.nr), GRUEN.map((_, i) => i));
    for (const g of wild) {
      assert.equal(g.art, { gras: 'gras', schilf: 'gras', farn: 'busch', laub: 'busch', busch: 'busch', baum: 'baumloch' }[g.wild!]);
      const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
      versetze(f, boden(g));
      handUeber(r, { x: g.x + 3, z: g.z });
      r.schritt();
      assert.equal(r.sichtFuer(0).menschen.length, 0, `${g.wild} ${g.nr}`);
    }
  });
});

describe('Das Kippfenster', () => {
  /** Vom hinteren Wannenrand aus. */
  const RAND = 4.2;
  it('innen führen zwei Sprünge über die Ablagen hinauf', () => {
    const [a, b] = FENSTERWEG.ablagen;
    let f = neueLauffigur({ x: a.x + a.b / 2 + 0.7, y: RAND, z: 63.6 });
    for (const [y, bisX] of [[a.y, a.x], [b.y, b.x], [KIPPFENSTER.sims, FENSTERWEG.sims.x + 0.5]] as const) {
      const s = spiele(f, 3 * TAKT, (t, g) => (g.amBoden && Math.abs(g.y - y) < 0.01 ? E(Math.max(-1, Math.min(1, (bisX - g.x) * 3))) : E(-1, 0, t < 6)));
      f = s.f;
      assert.ok(f.amBoden && Math.abs(f.y - y) < 1e-6, `auf ${y}: ${f.x} ${f.y}`);
      // An die linke Kante für den nächsten Sprung.
      if (y !== KIPPFENSTER.sims) f = spiele(f, 20, (_, g) => (g.x > bisX - 0.5 ? E(-0.6) : E())).f;
    }
  });

  it('oder man klettert am Handtuch hinauf', () => {
    const s = spiele({ x: 11.4, y: RAND, z: 63.6 }, 5 * TAKT, (_, f) => (f.y === KIPPFENSTER.sims && f.amBoden ? E() : klettere(f, 1, 0)));
    assert.ok(s.f.y === KIPPFENSTER.sims && s.verlauf.some((f) => f.klettert), `${s.f.y}`);
  });

  it('außen klettert man am Spalier hinauf, im Takt schneller als ohne', () => {
    const dauer = (zieht: boolean): number => spiele({ x: SPALIER.x, y: 0, z: 66 }, 12 * TAKT, (_, f) => (zieht ? klettere(f, 0, -1) : E(0, -1))).verlauf.findIndex((f) => f.y === SPALIER.oben && f.amBoden) * DT;
    const gut = dauer(true), ohne = dauer(false);
    assert.ok(gut > 2 && gut < 4.6 && ohne > gut * 1.25 && ohne < 7, `${gut} und ${ohne}`);
  });

  it('hindurch geht es in beide Richtungen, ohne Alarm, und außen in zwei Sätzen hinunter, ohne liegen zu bleiben', () => {
    const r = runde(1), f = r.welt.menschen[0]!;
    versetze(f, FENSTERSPALT.a);
    assert.ok(laufHinein(r, f, FENSTERSPALT.nr));
    takte(r, Math.ceil(gangDauer(FENSTERSPALT) * TAKT) + 1);
    assert.ok(raumBei(f.x, f.z) === 'wildgarten' && f.y === SPALIER.oben && f.amBoden && f.draussenSeit === null);
    assert.ok(laufHinein(r, f, FENSTERSPALT.nr));
    takte(r, Math.ceil(gangDauer(FENSTERSPALT) * TAKT) + 1);
    assert.equal(raumBei(f.x, f.z), 'badezimmer');
    let hoch = 0;
    const s = spiele(FENSTERSPALT.b, 6 * TAKT, (_, g) => { hoch = Math.max(hoch, g.liegt); return g.y === 0 ? E() : g.y > BLUMENKASTEN.y && g.x < BLUMENKASTEN.x ? E(1) : g.y > BLUMENKASTEN.y ? E() : E(0, 1); });
    assert.ok(s.f.y === 0 && hoch === 0 && s.verlauf.some((g) => g.amBoden && g.y === BLUMENKASTEN.y), `${s.f.x} ${s.f.y} ${s.f.z}`);
  });

  it('auf dem Brett pflückt das Alien einen ab, innen wie außen', () => {
    for (const p of [FENSTERSPALT.a, FENSTERSPALT.b]) {
      const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
      versetze(f, p);
      r.welt.alien.hand = { x: p.x, y: p.y + 1.6, z: p.z + (raumBei(p.x, p.z) === 'badezimmer' ? -1 : 1) };
      r.schritt();
      greife(r, f);
      for (let i = 0; i < 3 * TAKT && f.zustand !== 'zappelt'; i++) r.schritt();
      assert.equal(f.zustand, 'zappelt', raumBei(p.x, p.z)!);
    }
  });
});

describe('Der Fluss', () => {
  const IM_WASSER: Punkt = { x: -6.3, z: 63.1 };
  it('trägt den, der still steht, sacht davon, leise und nie durch die Hecke', () => {
    const hin = flussBei(IM_WASSER.x, IM_WASSER.z)!, s = spiele(boden(IM_WASSER), TAKT, () => E());
    const weg = (s.f.x - IM_WASSER.x) * hin.x + (s.f.z - IM_WASSER.z) * hin.z;
    assert.ok(Math.abs(weg - STROEMUNG) < 0.15, `${weg}`);
    assert.ok(s.verlauf.every((f) => f.tempo === 0 && f.zustand === 'steht'));
    const lang = spiele(boden(IM_WASSER), 90 * TAKT, () => E());
    assert.ok(imWildgarten(lang.f) && fehlerhaft(lang.f) === null);
  });
  it('darin watet man langsam und kommt auch gegen den Strom voran; auf Steinen und Stamm bleibt man trocken und schnell', () => {
    const hin = flussBei(IM_WASSER.x, IM_WASSER.z)!, gegen = spiele(boden(IM_WASSER), TAKT, () => E(-hin.x, -hin.z));
    const weg = -((gegen.f.x - IM_WASSER.x) * hin.x + (gegen.f.z - IM_WASSER.z) * hin.z);
    assert.ok(weg > 0.8 && weg < MENSCH.tempo * GARTENWERTE.waten, `${weg}`);
    for (const p of [...FLUSSSTEINE.map((q) => ({ ...q, y: 0.42 })), { x: (FLUSSSTAMM.a.x + FLUSSSTAMM.b.x) / 2, y: FLUSSSTAMM.y, z: (FLUSSSTAMM.a.z + FLUSSSTAMM.b.z) / 2 }]) {
      const s = spiele(p, TAKT, () => E());
      assert.ok(s.f.x === p.x && s.f.z === p.z && s.f.y === p.y, `${p.x} ${p.z}`);
    }
  });
  it('danach sind die Füße nass', () => {
    const r = runde(1), f = r.welt.menschen[0]!;
    versetze(f, boden({ x: -8.4, z: 60 }));
    for (let i = 0; i < 2 * TAKT; i++) { lauf(r, f, 1, 0); r.schritt(); }
    assert.ok(r.welt.spuren.some((s) => s?.nass) && !r.welt.spuren.some((s) => s && flussBei(s.x, s.z) && !s.nass));
  });
});

describe('Der Riesenbaum', () => {
  it('auf den Pilzen springt man rundherum hinauf bis auf den Ast', () => {
    let f: Lauffigur = neueLauffigur(boden({ x: BAUMPILZE[0]!.x + 1.4, z: BAUMPILZE[0]!.z }));
    for (const p of [...BAUMPILZE, { ...EICHHORNAST.von, x: EICHHORNAST.von.x + 0.6 }]) {
      const hin = (g: Lauffigur, k = 1): [number, number] => { const l = weit(g, p); return l < 0.12 ? [0, 0] : [((p.x - g.x) / l) * k, ((p.z - g.z) / l) * k]; };
      f = spiele(f, 2 * TAKT, (t, g) => { const da = g.amBoden && Math.abs(g.y - p.y) < 0.01, [x, z] = hin(g, da ? Math.min(1, weit(g, p) * 3) : 1); return E(x, z, !da && t < 5); }).f;
      assert.ok(f.amBoden && Math.abs(f.y - p.y) < 0.01, `${p.y}: ${f.x} ${f.y} ${f.z}`);
    }
  });
  it('wer von oben fällt, landet hart, und auch dort oben holt einen die Hand', () => {
    const s = spiele({ x: 9, y: EICHHORNAST.von.y, z: 79.1 }, 3 * TAKT, (_, f) => (f.y > 1 ? E(0, -1) : E()));
    assert.ok(s.verlauf.some((f) => f.liegt > STURZ.liegen - 0.1), 'ein Sturz');
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!, oben = { x: 9.4, y: EICHHORNAST.von.y, z: 79.1 };
    versetze(f, oben);
    assert.ok(!ausserReichweite(f));
    r.welt.alien.hand = { x: oben.x + 1, y: oben.y + 1.6, z: oben.z };
    r.schritt();
    greife(r, f);
    for (let i = 0; i < 3 * TAKT && f.zustand !== 'zappelt'; i++) r.schritt();
    assert.equal(f.zustand, 'zappelt');
  });

  it('hinein geht es nur durch das Loch', () => {
    for (let i = 0; i < 24; i++) {
      const w = (i * Math.PI) / 12, ab = { x: RIESENBAUM.x + Math.cos(w) * 4.6, z: RIESENBAUM.z + Math.sin(w) * 4.6 };
      const s = spiele(boden(ab), 2 * TAKT, (_, f) => { const l = weit(f, RIESENBAUM); return l < 0.3 ? E() : E((RIESENBAUM.x - f.x) / l, (RIESENBAUM.z - f.z) / l); });
      const vorn = Math.cos(w) * LOCHRICHTUNG.x + Math.sin(w) * LOCHRICHTUNG.z;
      if (vorn < 0.9) assert.ok(!imBaum(s.f), `${i}`); else if (vorn > 0.99) assert.ok(weit(s.f, RIESENBAUM) < 0.5, `${i}: ${s.f.x} ${s.f.z}`);
    }
    assert.equal(flaecheUnter(RIESENBAUM.x, RIESENBAUM.z, 0, HAUS)!.y, 0);
  });

  it('drinnen ist man gedeckt, und wer zu lange bleibt, raschelt', () => {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
    versetze(f, boden(RIESENBAUM));
    handUeber(r, VOR_DEM_BAUM);
    r.schritt();
    assert.equal(gruenBei(f)?.art, 'baumloch');
    assert.equal(r.sichtFuer(0).menschen.length, 0);
    greife(r, RIESENBAUM);
    takte(r, 2 * TAKT);
    assert.notEqual(f.zustand, 'zappelt');
    takte(r, Math.ceil(GARTENWERTE.raschelt * TAKT));
    assert.ok(gemeldet(r, 'raschelt').length >= 1 && gemeldet(r, 'laerm').length >= 1);
  });

  it('haut die Faust gegen den Stamm, von welcher Seite auch immer, fliegt man durch das Loch hinaus und liegt davor', () => {
    for (const w of [0, 2, 4]) {
      const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
      raeumeAus(r);
      versetze(f, boden(RIESENBAUM));
      handUeber(r, amHohenVorbei({ x: RIESENBAUM.x + Math.cos(w) * 4.1, z: RIESENBAUM.z + Math.sin(w) * 4.1 }));
      r.welt.alien.schlagPause = 0;
      assert.ok(schlage(r));
      takte(r, Math.ceil(SCHLAG.anlauf * TAKT) + 2);
      assert.ok(f.liegt > 2 && !imBaum(f), `${w}: ${f.x} ${f.z}`);
      takte(r, TAKT);
      assert.ok((f.x - RIESENBAUM.x) * LOCHRICHTUNG.x + (f.z - RIESENBAUM.z) * LOCHRICHTUNG.z > RIESENBAUM.r && imWildgarten(f));
    }
    // Weit weg geschlagen, merkt er drinnen nichts davon.
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
    versetze(f, boden(RIESENBAUM));
    handUeber(r, { x: RIESENBAUM.x + LOCHRICHTUNG.x * 6.5, z: RIESENBAUM.z + LOCHRICHTUNG.z * 6.5 });
    r.welt.alien.schlagPause = 0;
    schlage(r);
    takte(r, TAKT);
    assert.equal(f.liegt, 0);
  });
});

/** Vor diesem Ausgang, mit allen Schlüsseln und dem Werkzeug in der Tasche. */
function davor(art: WildfluchtArt, menschen: 1 | 2 = 1): { r: Runde; f: Mensch; nr: number; stand: Runde['welt']['durchgaenge'][number] } {
  const r = rundeMitAlien(menschen), f = r.welt.menschen[0]!, nr = ausgang(art), stand = r.welt.durchgaenge[nr]!;
  ruesteAus(r);
  Object.assign(stand, { zustand: 'verriegelt', drin: false, riegel: 2 });
  handUeber(r, { x: 60, z: 12 });
  versetze(f, WILDFLUCHTEN[art].davor);
  r.schritt();
  return { r, f, nr, stand };
}

describe('Die drei Ausgänge', () => {
  it('jeder steht frei, hat sein Werkzeug, und davor kommt man überallhin', () => {
    const n = netz(), karte = sucheWege(n, { start: knotenBei(n, FENSTERSPALT.a, 1), zu: new Set(), gesperrt: new Set(), haende: [], lage: lagemacher()(runde().welt) });
    for (const art of FLUCHTEN) {
      const { davor: p, werkzeug } = WILDFLUCHTEN[art];
      assert.ok(istFrei(p.x, p.y, p.z, HAUS) && flaecheUnter(p.x, p.z, p.y, HAUS)?.y === p.y, art);
      assert.equal(WERKZEUG_FUER[art as AusgangArt], werkzeug);
      assert.ok(Number.isFinite(karte.dauer[knotenBei(n, p, 1)]!), art);
    }
  });

  it('Werkzeug ansetzen, Schlösser auf, und dann geht es gleich ganz hinaus, ohne Gartentor', () => {
    for (const art of FLUCHTEN) {
      const { r, f, nr, stand } = davor(art);
      assert.ok(r.handeln(f.sitz, { art: 'tun' }));
      r.schritt();
      assert.ok(stand.drin && stand.zustand === 'verriegelt');
      assert.ok(r.handeln(f.sitz, { art: 'tun' }));
      knackeBis(r, [f.sitz], () => stand.zustand === 'offen');
      assert.equal(f.gang?.nr, nr);
      assert.ok(ausserReichweite(f), 'Ihm kommt keine Hand mehr hinterher.');
      for (let i = 0; i < 5 * TAKT && f.ort === 'haus'; i++) r.schritt();
      assert.equal(f.ort, 'frei', art);
      assert.deepEqual(gemeldet(r, 'ausbruch').map((e) => e.durchgang), [nr]);
      assert.deepEqual(gemeldet(r, 'entkommen').map((e) => e.tor), [DARUEBER]);
    }
  });

  it('ein offener bleibt für den Nächsten offen, bis das Alien ihn mit seiner Waffe schließt; danach ist er wieder zu knacken', () => {
    for (const art of FLUCHTEN) {
      const { r, nr, stand } = davor(art, 2), g = r.welt.menschen[1]!;
      Object.assign(stand, { zustand: 'offen', auf: stand.riegel, drin: true });
      r.schritt();
      const w = r.welt.waffen.find((e) => e.durchgang === nr)!;
      assert.ok(raumBei(w.x, w.z) !== 'wildgarten' && weit(w, STATIONEN[w.art]) > 40, art);
      bewaffne(r, nr);
      assert.ok(r.handeln(r.welt.alien.sitz, { art: 'zumachen' }), art);
      const alien = spieler(r), ab = r.welt.zeit;
      bis(r, () => stand.zustand !== 'offen', alien);
      assert.ok(r.welt.zeit - ab < WAFFE.hoechstens, `${art}: gewonnen, nicht ausgesessen`);
      assert.deepEqual([stand.zustand, stand.auf, stand.drin, stand.geflickt], ['verriegelt', 0, false, true]);
      assert.equal(gemeldet(r, 'ausgangZu').length, 1);
      versetze(g, WILDFLUCHTEN[art].davor);
      r.schritt();
      assert.ok(r.handeln(g.sitz, { art: 'tun' }));
      r.schritt();
      assert.ok(stand.drin, 'Das Werkzeug haben sie noch.');
    }
  });
});

describe('Der Damm', () => {
  it('erst die Kurbel, dann das Kurbeln: Das letzte Schloss wartet auf sie', () => {
    const { r, f, stand } = davor('papierboot'), lage = r.welt;
    const kurbel = lage.werkzeuge.find((w) => w.art === 'kurbel')!;
    lage.werkzeuge = lage.werkzeuge.filter((w) => w !== kurbel);
    assert.ok(r.handeln(f.sitz, { art: 'tun' }));
    knackeBis(r, [f.sitz], () => stand.auf === 1);
    takte(r, 3);
    assert.ok(istKurbel(stand) && !kannKnacken(stand, lage) && f.zustand !== 'knackt');
    assert.ok(!r.handeln(f.sitz, { art: 'tun' }), 'Ohne Kurbel geht nichts.');
    lage.werkzeuge.push(kurbel);
    assert.ok(r.handeln(f.sitz, { art: 'tun' }) && stand.drin);
    r.schritt();
    assert.ok(r.handeln(f.sitz, { art: 'tun' }));
    takte(r, 2);
    assert.equal(f.knack?.aufgabe.art, 'kurbeln');
  });

  it('jeder sieht, wie weit er ist: zu, wird gekurbelt, offen; das Alien sieht das Kurbeln nur, wenn es hinschaut', () => {
    const { r, f, stand } = davor('papierboot');
    Object.assign(stand, { drin: true, auf: 1 });
    assert.deepEqual(r.sichtFuer(1).damm, { lage: 'zu', seit: 0, weit: 0, quietschUm: null });
    r.handeln(f.sitz, { art: 'tun' });
    takte(r, 2);
    assert.deepEqual([r.sichtFuer(1).damm.lage, r.sichtFuer(0).damm.lage], ['kurbelt', 'zu']);
    knackeBis(r, [f.sitz], () => r.welt.damm.weit > 0.2);
    const { weit: halb } = r.sichtFuer(1).damm;
    r.handeln(f.sitz, { art: 'lassen' });
    takte(r, 3);
    assert.deepEqual([r.welt.damm.lage, r.sichtFuer(1).damm.weit], ['zu', halb], 'Der Schieber bleibt, wo er ist.');
    r.handeln(f.sitz, { art: 'tun' });
    knackeBis(r, [f.sitz], () => stand.zustand === 'offen');
    r.schritt();
    for (const sitz of [0, 1]) assert.deepEqual([r.sichtFuer(sitz).damm.lage, r.sichtFuer(sitz).damm.weit], ['offen', 1]);
    assert.equal(DAMMWEG.nr, ausgang('papierboot'));
  });

  const Z = KNACK.kurbeln;
  /** Dreht `sekunden` lang mit diesem Tempo, in Rucken von `ruck` Umdrehungen, und sammelt, was dabei geschah. */
  const drehe = (a: KurbelAufgabe, ab: number, sekunden: number, tempo: number, ruck = tempo / 12): { um: number; laut: number[]; fertig: number | null } => {
    const laut: number[] = [], merke = (u: string): void => { if (u === 'laut') laut.push(a.quietschUm!); };
    let um = ab, fertig: number | null = null;
    for (const ende = ab + sekunden; um < ende && fertig === null;) {
      um += ruck / tempo;
      merke(kurbeln.schritt!(a, um));
      merke(kurbeln.zug(a, { spiel: 'kurbeln', stand: a.stand + ruck, um }, um));
      if (kurbeln.anteil(a) >= 1) fertig = um - ab;
    }
    return { um, laut, fertig };
  };

  it('je schneller man kurbelt, desto eher ist der Damm offen; zügig sind es sechs bis acht Sekunden, mit dem Finger wie mit dem Knopf', () => {
    const dauer = (tempo: number, ruck?: number): number => { const e = drehe(kurbeln.neu(zufallAus(1), 10), 10, 60, tempo, ruck); assert.deepEqual(e.laut, [], `Bei ${tempo} quietscht nichts.`); return e.fertig!; };
    const finger = [1.5, 1.8, 2, 2.4].map((t) => dauer(t)), knopf = [5, 6, 7].map((n) => dauer(n * Z.tipp, Z.tipp));
    for (const l of [finger, knopf]) for (let i = 1; i < l.length; i++) assert.ok(l[i]! < l[i - 1]!, l.join(' '));
    for (const d of [finger[0]!, finger[1]!, knopf[0]!]) assert.ok(d >= 6 && d <= 8.2, `${d}`);
  });
  it('schneller als erlaubt geht es nicht, gleich wie viel jemand auf einmal schickt', () => {
    for (const ruck of [0.2, 3, 400]) {
      const a = kurbeln.neu(zufallAus(1), 0);
      let um = 0;
      while (kurbeln.anteil(a) < 1) { um += 0.05; kurbeln.zug(a, { spiel: 'kurbeln', stand: a.stand + ruck, um }, um); }
      assert.ok(um >= (Z.umdrehungen - Z.vorrat) / Z.hoechstens - 0.06, `mit ${ruck} in ${um.toFixed(2)} s`);
    }
  });
  it('zu langsam oder aufgehört: Sie quietscht, aber nie im Anlauf und nicht ständig, und was geschafft ist, bleibt', () => {
    const a = kurbeln.neu(zufallAus(1), 0);
    assert.equal(kurbeln.schritt!(a, 30), 'nichts', 'Wer noch gar nicht dreht, macht keinen Lärm.');
    const { um, laut } = drehe(a, 30, 3, 2), war = a.geschafft;
    assert.deepEqual(laut, []);
    assert.equal(kurbeln.schritt!(a, um + 0.1), 'nichts');
    assert.equal(kurbeln.schritt!(a, um + 1), 'laut');
    assert.ok(a.quietschUm! > um + 0.1 && a.quietschUm! < um + 0.6 && Math.abs(kurbeltempo(a, a.quietschUm!) - Z.langsam) < 0.01, 'genau dann, wenn das Tempo unter die Grenze fällt');
    for (let t = um + 1; t < um + 20; t += 0.05) assert.equal(kurbeln.schritt!(a, t), 'nichts', 'Steht sie still, ist Ruhe.');
    assert.equal(a.geschafft, war);

    const b = kurbeln.neu(zufallAus(1), 0), { laut: oft } = drehe(b, 0, 11, 0.6);
    assert.ok(oft[0]! >= Z.anlauf && oft.length >= 3 && oft.length <= 5, oft.join(' '));
    for (let i = 1; i < oft.length; i++) assert.ok(oft[i]! - oft[i - 1]! >= Z.pause - 0.002, oft.join(' '));
  });
  it('das Alien hört das Quietschen mit Richtung, und wer dreht, erfährt davon; ist es weg, hört es nichts', () => {
    for (const weg of [false, true]) {
      const { r, f, stand } = davor('papierboot');
      Object.assign(stand, { drin: true, auf: 1 });
      if (weg) r.welt.alien.pflicht = { stufe: 'weg', spiel: 'kabel', bis: r.welt.zeit + 60, seit: r.welt.zeit } as unknown as typeof r.welt.alien.pflicht;
      r.handeln(f.sitz, { art: 'tun' });
      takte(r, 2);
      const gehoert = gemeldet(r, 'laerm').length;
      let nr = f.knack!.nr;
      for (let i = 0; i < 2 * TAKT; i++) { const a = f.knack!.aufgabe as KurbelAufgabe; r.handeln(f.sitz, { art: 'knack', nr: ++nr, zug: { spiel: 'kurbeln', stand: a.stand + 0.1, um: r.welt.zeit } }); r.schritt(); }
      const war = stand.fortschritt;
      assert.ok(war > 0.2 && gemeldet(r, 'laerm').length === gehoert, 'zügig gedreht ist es still');
      takte(r, 2 * TAKT);
      const a = f.knack!.aufgabe as KurbelAufgabe;
      assert.equal(gemeldet(r, 'laerm').length - gehoert, weg ? 0 : 1);
      assert.ok(a.quietschUm !== null && a.gehoertUm === (weg ? null : a.quietschUm) && r.welt.damm.quietschUm === a.quietschUm);
      assert.ok(stand.fortschritt >= war, 'Der Schieber fällt nicht.');
      assert.equal(f.knack!.gesperrtBis <= r.welt.zeit, true, 'Man darf gleich weiterdrehen.');
      // Wer loslässt und neu ansetzt, macht dort weiter, wo der Schieber steht.
      r.handeln(f.sitz, { art: 'lassen' }); takte(r, 3); r.handeln(f.sitz, { art: 'tun' });
      const ab = r.welt.zeit;
      knackeBis(r, [f.sitz], () => stand.zustand === 'offen');
      assert.ok(r.welt.zeit - ab < 7, `${r.welt.zeit - ab}`);
    }
  });
  it('Bots kurbeln je nach Stärke: Die schwachen kommen öfter ins Stocken und brauchen länger', () => {
    const miss = (st: (typeof MENSCHEN)['leicht']): { dauer: number; laut: number } => {
      const zufall = zufallAus(5);
      let dauer = 0, laut = 0;
      for (let i = 0; i < 200; i++) {
        const a = kurbeln.neu(zufall, 0), h = neueKnackhand();
        let t = 0;
        for (; kurbeln.anteil(a) < 1; t += DT) {
          assert.ok(t < 40, 'Jeder wird fertig.');
          const zug = knackzug(h, { ziel: { art: 'ausgang', nr: DAMMWEG.nr }, aufgabe: a, nr: 0, gesperrtBis: 0 }, t, st, zufall);
          if (kurbeln.schritt!(a, t) === 'laut') laut++;
          if (zug?.spiel === 'kurbeln') kurbeln.zug(a, zug, t);
        }
        dauer += t;
      }
      return { dauer: dauer / 200, laut: laut / 200 };
    };
    const [l, m, s] = [MENSCHEN.leicht, MENSCHEN.mittel, MENSCHEN.schwer].map(miss) as [ReturnType<typeof miss>, ReturnType<typeof miss>, ReturnType<typeof miss>];
    assert.ok(l.dauer > m.dauer && m.dauer > s.dauer && s.dauer > 4.4 && l.dauer < 13, JSON.stringify({ l, m, s }));
    assert.ok(l.laut > m.laut && m.laut > s.laut && m.laut > 0.1 && s.laut < 0.5, JSON.stringify({ l, m, s }));
  });
});

describe('Die Bots', () => {
  it('finden im Netz vom Haus durch das Fenster hinein und wieder heraus', () => {
    const n = netz(), lage = lagemacher()(runde().welt), weg = (von: Punkt3, nach: Punkt3): number[] => {
      const karte = sucheWege(n, { start: knotenBei(n, von, 1), zu: new Set(), gesperrt: new Set(), haende: [], lage });
      return wegNach(karte, knotenBei(n, nach, 1)).flatMap((s) => s.kante.gang ?? []);
    };
    assert.ok(weg({ x: 20, y: 0, z: 52 }, boden(MITTEN)).includes(FENSTERSPALT.nr) && weg(boden(MITTEN), { x: 20, y: 0, z: 52 }).includes(FENSTERSPALT.nr));
  });

  it('ein Bot, der dort ist, nimmt den offenen Ausgang, von jedem Ende des Gartens und zu jedem', () => {
    for (const art of FLUCHTEN) for (const ab of [{ x: 31, z: 70 }, { x: -11, z: 81 }]) {
      const r = runde(1, 11, true), f = r.welt.menschen[0]!;
      for (const d of r.welt.durchgaenge) if (d.farbe !== null || d.zustand === 'verriegelt') { d.zustand = 'zu'; d.entdeckt = true; }
      Object.assign(r.welt.durchgaenge[ausgang(art)]!, { zustand: 'offen', drin: true, entdeckt: true });
      r.welt.schluessel.da = r.welt.schluessel.noetig;
      r.sitze[0]!.bot = false;
      versetze(f, boden(ab));
      for (let i = 0; i < 70 * TAKT && f.ort === 'haus'; i++) r.schritt();
      assert.equal(f.ort, 'frei', `${art} von ${ab.x}: ${f.x.toFixed(1)} ${f.y.toFixed(1)} ${f.z.toFixed(1)}`);
    }
  });

  it('und vom Haus aus auch: hinüber durch das Bad, das Fenster hinauf und außen hinunter', () => {
    const r = runde(1, 5, true), f = r.welt.menschen[0]!;
    for (const d of r.welt.durchgaenge) if (d.farbe !== null) { d.zustand = 'zu'; d.entdeckt = true; }
    Object.assign(r.welt.durchgaenge[ausgang('maeher')]!, { zustand: 'offen', drin: true, entdeckt: true });
    r.welt.schluessel.da = r.welt.schluessel.noetig;
    r.sitze[0]!.bot = false;
    versetze(f, { x: 20, y: 0, z: 43 });
    for (let i = 0; i < 90 * TAKT && f.ort === 'haus'; i++) r.schritt();
    assert.equal(f.ort, 'frei', `${f.x.toFixed(1)} ${f.y.toFixed(1)} ${f.z.toFixed(1)}`);
  });

  it('das Alien sucht auch dort, und wer sich im Baum versteckt, ist nicht für immer sicher', () => {
    let geholt = 0;
    // Im Schnitt holt es ihn in einer von drei Runden; bei sechs Runden war es manchmal nur eine.
    for (let s = 1; s <= 15; s++) {
      const r = mit(runde(1, s, true), 'schwer'), f = r.welt.menschen[0]!, a = r.welt.alien;
      r.sitze[1]!.bot = false;
      while (a.pflicht) r.schritt();
      versetze(f, boden(RIESENBAUM));
      handUeber(r, { x: 10, z: 70 });
      for (let i = 0; i < 90 * TAKT && f.faenge === 0 && f.liegt === 0 && f.zustand !== 'zappelt'; i++) r.schritt();
      if (f.liegt > 0 || f.zustand === 'zappelt' || f.faenge > 0) geholt++;
    }
    assert.ok(geholt >= 2, `${geholt} von 15`);
  });
});

it('Gerät und Server rechnen im Fluss und am Baum dasselbe: Der Schritt braucht nichts als die Figur und das Haus', () => {
  const f = neueLauffigur(boden({ x: -8.8, z: 59 })), a = menschSchritt(f, E(0.3, 0.8), DT, HAUS).figur, b = menschSchritt(structuredClone(f), E(0.3, 0.8), DT, HAUS).figur;
  assert.deepEqual(a, b);
  assert.ok(DURCHGANG.dauer.kippfenster < 1);
});
