/** Sagt wirkungVonTun() vorher, was ein Druck auf den großen Knopf bewirkt? Gedrückt wird über handeln(), abgelesen an der Welt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, GLAESER, GLASMASS, KAESTEN, KASTENMASS, STREICHE, TIEFE } from '../src/jagd/arena.js';
import { wirdGefuehrt } from '../src/jagd/bewegung.js';
import type { Runde } from '../src/jagd/runde.js';
import { streicheAus, tippenOffen, wirkungVonTun, type TunWirkung } from '../src/jagd/tun.js';
import type { DurchgangZustand, KastenZustand, Mensch, Punkt3, Welt } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DURCHGANG, KASTEN, PANNE, TUNNELWERTE, WEG, zahlenFuer } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { ausgang, gemeldet, ruesteAus, runde } from './jagd-hilfe.js';

const vorhersage = (r: Runde, f: Mensch, { welt }: { welt: Welt } = r): TunWirkung | null => wirkungVonTun({
  figur: f, glaeser: welt.glaeser.map((g) => ({ nr: g.nr, x: g.x, z: g.z, befreibar: g.insassen.length > 0 })),
  kaesten: welt.kaesten, durchgaenge: welt.durchgaenge, schluessel: welt.schluessel, werkzeuge: welt.werkzeuge, streiche: streicheAus(r.sichtFuer(f.sitz)),
});

/** Drückt einmal und liest ab, was dabei geschehen ist. */
function druecke(r: Runde, f: Mensch): TunWirkung | null {
  const ab = r.letztesEreignis, ging = r.handeln(f.sitz, { art: 'tun' });
  const streich = gemeldet(r, 'streich').find((e) => e.nr > ab);
  const wirkung: TunWirkung | null = streich ? { art: 'streich', nr: streich.stelle } : f.gang ? { art: 'hindurch', nr: f.gang.nr, rueck: f.gang.rueck }
    : f.tutAn?.art === 'glas' ? { art: 'befreien', nr: f.tutAn.nr } : f.tutAn ? { art: f.tutAn.art === 'kasten' ? 'kasten' : 'knacken', nr: f.tutAn.nr } : null;
  assert.equal(ging, wirkung !== null, `handeln() liefert ${ging}, geschehen ist ${JSON.stringify(wirkung)}`);
  return wirkung;
}

// ---------------------------------------------------------------- Jede Möglichkeit einzeln

/** Weit weg von allem, womit man etwas tun kann. */
const FREI = { x: 45.5, y: 0, z: 14 }, AM_GLAS = { x: GLAESER[0]!.x + GLASMASS.radius + 0.5, y: 0, z: GLAESER[0]!.z };
/** Gerade noch nah genug am ersten Kästchen. */
const AM_KASTEN = { x: KAESTEN[0]!.x, z: KAESTEN[0]!.z + KASTENMASS.t / 2 + KASTEN.reichweite - 0.01 };
interface Szene { f: Mensch; stelle(ort: Punkt3): void; zustand(nr: number, z: DurchgangZustand): void; kasten(nr: number, z: KastenZustand): void; schluessel(da: number): void; werkzeug(): void; /** Setzt den zweiten Menschen in Glas 0. */ imGlas(): void }
function szene(): Szene & { r: Runde } {
  const r = runde(2);
  // Weit in der Runde und ohne Panne: Dann sind auch die Streiche bereit.
  while (r.welt.zeit < WEG.vorsprungHoechstens + PANNE.ruhe + 5) { r.welt.alien.pannen = []; r.schritt(); }
  const { welt } = r, f = welt.menschen[0]!, g = welt.menschen[1]!;
  versetze(g, { x: 45.5, y: 0, z: 16 });
  return {
    r, f,
    stelle: (ort) => versetze(f, ort),
    zustand: (nr, z) => { welt.durchgaenge[nr]!.zustand = z; },
    kasten: (nr, z) => { welt.kaesten[nr]!.zustand = z; },
    schluessel: (da) => { welt.schluessel.da = da; },
    werkzeug: () => ruesteAus(r),
    imGlas: () => { Object.assign(g, { imGlas: 0, zustand: 'im_glas' }); welt.glaeser[0]!.insassen.push(g.id); },
  };
}
const FAELLE: [string, (s: Szene) => void, TunWirkung | null][] = [
  ['weit weg von allem', (s) => s.stelle(FREI), null],
  ['am leeren Glas', (s) => s.stelle(AM_GLAS), null],
  ['am Glas mit jemandem darin', (s) => { s.stelle(AM_GLAS); s.imGlas(); }, { art: 'befreien', nr: 0 }],
  ['auf dem Deckel des Glases', (s) => { s.stelle({ ...GLAESER[0]!, y: GLASMASS.hoehe }); s.imGlas(); }, { art: 'befreien', nr: 0 }],
  ...DURCHGAENGE.flatMap((d): typeof FAELLE => [
    [`vor ${d.art} ${d.nr}, offen`, (s) => { s.stelle(d.a); s.zustand(d.nr, 'offen'); }, { art: 'hindurch', nr: d.nr, rueck: false }],
    [`vor ${d.art} ${d.nr}, vernagelt`, (s) => { s.stelle(d.a); s.zustand(d.nr, 'zu'); s.schluessel(99); }, null],
    ...(d.hinaus
      ? [
        [`vor ${d.art}, verriegelt, alle Schlüssel und sein Werkzeug da`, (s: Szene) => { s.stelle(d.a); s.zustand(d.nr, 'verriegelt'); s.schluessel(99); s.werkzeug(); }, { art: 'knacken', nr: d.nr }] as (typeof FAELLE)[number],
        [`vor ${d.art}, verriegelt, alle Schlüssel, aber kein Werkzeug`, (s: Szene) => { s.stelle(d.a); s.zustand(d.nr, 'verriegelt'); s.schluessel(99); }, null] as (typeof FAELLE)[number],
        [`vor ${d.art}, verriegelt, einer fehlt noch`, (s: Szene) => { s.stelle(d.a); s.zustand(d.nr, 'verriegelt'); s.schluessel(zahlenFuer(2).schluessel - 1); }, null] as (typeof FAELLE)[number],
      ]
      : [[`hinter ${d.art} ${d.nr}, offen`, (s: Szene) => { s.stelle(d.b); s.zustand(d.nr, 'offen'); }, { art: 'hindurch', nr: d.nr, rueck: true }] as (typeof FAELLE)[number]]),
  ]),
  ['am Kästchen, noch zu', (s) => { s.stelle({ ...AM_KASTEN, y: 0 }); s.kasten(0, 'zu'); }, { art: 'kasten', nr: 0 }],
  ['auf dem Kästchen', (s) => { s.stelle({ ...KAESTEN[0]!, y: KASTENMASS.h }); s.kasten(0, 'zu'); }, { art: 'kasten', nr: 0 }],
  ...(['offen', 'leer'] as const).map((z): (typeof FAELLE)[number] => [`am Kästchen, ${z}`, (s) => { s.stelle({ ...AM_KASTEN, y: 0 }); s.kasten(0, z); }, null]),
  ['knapp außer Reichweite des Kästchens', (s) => { s.stelle({ ...AM_KASTEN, y: 0, z: AM_KASTEN.z + 0.02 }); s.kasten(0, 'zu'); }, null],
  ['knapp in Reichweite', (s) => { const { a } = DURCHGAENGE[1]!; s.stelle({ ...a, z: a.z + DURCHGANG.reichweite - 0.01 }); }, { art: 'hindurch', nr: 1, rueck: false }],
  ['knapp außer Reichweite', (s) => { const { a } = DURCHGAENGE[1]!; s.stelle({ ...a, z: a.z + DURCHGANG.reichweite + 0.01 }); }, null],
  ['im Tunnel fast schon am Loch vorbei', (s) => { const { b } = DURCHGAENGE[1]!; s.stelle({ ...b, z: b.z + TUNNELWERTE.reichweite - 0.01 }); }, { art: 'hindurch', nr: 1, rueck: true }],
  ['im Tunnel zwischen zwei Löchern', (s) => s.stelle({ ...DURCHGAENGE[1]!.b, z: DURCHGAENGE[1]!.b.z + TUNNELWERTE.reichweite + 0.01 }), null],
  ['im Tunnel unter einem Kästchen', (s) => { s.stelle({ x: KAESTEN[0]!.x, y: -TIEFE, z: KAESTEN[0]!.z }); s.kasten(0, 'zu'); }, null],
  ['im Sprung über dem Brett', (s) => { s.stelle(DURCHGAENGE[1]!.a); Object.assign(s.f, { amBoden: false, zustand: 'springt' }); }, null],
  ...STREICHE.map(({ nr, x, z }): (typeof FAELLE)[number] => [`an der Stelle für Streich ${nr}`, (s) => s.stelle({ x, y: 0, z }), { art: 'streich', nr }]),
  ['unten vor der Kommode, das Fenster ist oben', (s) => { s.stelle({ x: 66, y: 0, z: 26 }); s.zustand(ausgang('fenster'), 'verriegelt'); s.schluessel(99); }, null],
];
for (const [name, baue, soll] of FAELLE) test(`Tun ${name}: ${soll ? soll.art : 'nichts'}`, () => {
  const s = szene();
  baue(s);
  assert.deepEqual(vorhersage(s.r, s.f), soll, 'vorhergesagt');
  assert.deepEqual(druecke(s.r, s.f), soll, 'geschehen');
});

test('Tippen im Glas zählt, bis alle zusammen den Vorteil verbraucht haben', () => {
  assert.equal(tippenOffen([]), 1);
  assert.ok(Math.abs(tippenOffen([0.25, 0.5]) - 0.25) < 1e-12);
  assert.equal(tippenOffen([0.5, 0.5]), 0);
  // Zehnmal ein Zehntel gibt nicht genau 1.
  assert.equal(tippenOffen([Array.from({ length: 10 }, () => 0.1).reduce((a, b) => a + b, 0)]), 0);
});

// ---------------------------------------------------------------- Ganze Runden

test('Ganze Runden: Vorhersage und Wirkung stimmen immer überein', (t) => {
  const gesehen = new Map<string, number>();
  for (const menschen of [1, 2, 3] as const) for (const startwert of [201, 202]) {
    const r = runde(menschen, startwert, true), zufall = zufallAus(startwert * 31 + menschen);
    for (r.schritt(); !r.vorbei; r.schritt()) {
      const f = r.welt.menschen[Math.floor(zufall() * menschen)]!;
      if (f.ort !== 'haus' || wirdGefuehrt(f) || f.gang || f.liegt > 0) continue;
      const sagt = vorhersage(r, f);
      // Vor einem Loch, für einen Streich und an einem vollen Glas steht ein Bot nur einen Takt lang, darum dort öfter.
      if (zufall() > (['hindurch', 'streich', 'befreien'].includes(sagt?.art ?? '') ? 0.5 : 0.05)) continue;
      // Der Bot lässt für diesen einen Druck los und spielt danach weiter.
      r.setzeBot(f.sitz, false);
      assert.deepEqual(druecke(r, f), sagt, `${menschen} Menschen, Startwert ${startwert}, Takt ${r.welt.takt}, Mensch ${f.id} bei ${f.x} ${f.y} ${f.z}`);
      r.setzeBot(f.sitz, true);
      const art = sagt?.art ?? 'nichts';
      gesehen.set(art, (gesehen.get(art) ?? 0) + 1);
    }
  }
  t.diagnostic(JSON.stringify(Object.fromEntries(gesehen)));
  assert.equal(gesehen.size, 6, `nur ${[...gesehen.keys()].join(', ')} kamen vor`);
});
