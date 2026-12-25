/** Sagt wirkungVonTun() vorher, was ein Druck auf „Tun“ bewirkt? Gedrückt wird über handeln(), abgelesen an der Welt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUTOMAT, GLAESER, GLASMASS, KLAPPEN, RAND } from '../src/jagd/arena.js';
import { teilliste } from '../src/jagd/bauwerke.js';
import { wirdGefuehrt } from '../src/jagd/bewegung.js';
import { Sichtsender } from '../src/jagd/protokoll.js';
import type { Runde } from '../src/jagd/runde.js';
import { tippenOffen, wirkungVonTun, type TunWirkung } from '../src/jagd/tun.js';
import type { Baustelle, Mensch, Punkt3, Teil, TeilArt, Teilzahl, Welt } from '../src/jagd/typen.js';
import { legeTeil, versetze } from '../src/jagd/welt.js';
import { BAUWERK } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { runde } from './jagd-hilfe.js';

const geordnet = (w: TunWirkung | null): TunWirkung | null => (w?.art === 'einlegen' ? { ...w, teile: [...w.teile].sort() } : w);

function vorhersage(welt: Welt, f: Mensch): TunWirkung | null {
  return geordnet(wirkungVonTun({
    figur: { ...f, ziehtHoch: f.hochzug !== null },
    glaeser: welt.glaeser.map((g) => ({ nr: g.nr, x: g.x, z: g.z, befreibar: g.insassen.some((id) => !welt.menschen.find((m) => m.id === id)!.endgueltig) })),
    baustellen: welt.baustellen, klappen: welt.nachschub.klappen, teile: welt.teile,
  }));
}

const auswahlOffen = (r: Runde, f: Mensch): boolean => (r.sichtFuer(f.sitz).zusatz.automat!.offen as number[]).includes(f.id);

/** Drückt einmal, lässt wieder los und liest ab, was dabei geschehen ist. */
function druecke(r: Runde, f: Mensch): TunWirkung | null {
  const { welt } = r, drin = new Map(welt.baustellen.map((b) => [b.id, teilliste(b.drin)])), { haende } = f, offen = auswahlOffen(r, f);
  const ging = r.handeln(f.sitz, { art: 'tun', an: true }), an = f.tutAn;
  r.handeln(f.sitz, { art: 'tun', an: false });
  const gelesen = (): TunWirkung | null => {
    for (const b of welt.baustellen) {
      const neu = teilliste(b.drin);
      for (const teil of drin.get(b.id)!) neu.splice(neu.indexOf(teil), 1);
      if (neu.length > 0) return { art: 'einlegen', id: b.id, teile: neu.sort(), fertig: an?.art === 'baustelle' };
    }
    if (an?.art === 'rand') return { art: 'aussteigen' };
    if (an?.art === 'glas') return { art: 'befreien', nr: an.nr };
    if (an?.art === 'baustelle') return { art: 'bauen', id: an.id };
    if (an?.art === 'klappe') return { art: 'oeffnen', nr: an.nr };
    if (auswahlOffen(r, f) !== offen) return { art: 'automat' };
    if (haende !== null) return f.haende === null ? { art: 'ablegen', teil: haende } : null;
    return f.haende === null ? null : { art: 'aufheben', teil: f.haende };
  };
  const wirkung = gelesen();
  assert.equal(ging, wirkung !== null, `handeln() liefert ${ging}, geschehen ist ${JSON.stringify(wirkung)}`);
  return wirkung;
}

// ---------------------------------------------------------------- Jede Möglichkeit einzeln

/** Mitten auf dem Boden, weit weg von allem, womit man etwas tun kann. */
const FREI = { x: 12, y: 0, z: 6.4 }, AM_AUTOMATEN = { x: AUTOMAT.x - 1, y: AUTOMAT.y, z: AUTOMAT.z };
const AM_GLAS = { x: GLAESER[0]!.x + GLASMASS.radius + 0.5, y: 0, z: GLAESER[0]!.z }, VOR_KLAPPE = { ...KLAPPEN[2]!, x: 0.6 };
const FERTIG = BAUWERK.leiter.teile;

interface Szene {
  f: Mensch;
  welt: Welt;
  stelle(ort: Punkt3): void;
  teil(art: TeilArt, ort: Punkt3, liegt?: boolean): Teil;
  baustelle(id: number, x: number, drin: Teilzahl): Baustelle;
  /** Setzt den zweiten Menschen in Glas 0. */
  imGlas(endgueltig?: boolean): void;
  haengt(): void;
}
function szene(): Szene & { r: Runde } {
  const r = runde(2);
  r.schritt();
  const { welt } = r, f = welt.menschen[0]!, g = welt.menschen[1]!;
  welt.teile.length = 0;
  for (const k of welt.nachschub.klappen) k.zustand = 'zu';
  versetze(g, { x: 14, y: 0, z: 8.5 });
  return {
    r, f, welt,
    stelle: (ort) => versetze(f, { x: ort.x, y: ort.y, z: ort.z }),
    teil: (art, ort, liegt = true) => Object.assign(legeTeil(welt, art, ort), { liegt }),
    baustelle: (id, x, drin) => {
      const b: Baustelle = { id, art: 'leiter', ort: { x, y: 0, z: FREI.z, viertel: 0, hoehe: 2.5 }, von: g.id, drin: { ...drin }, baut: [], fortschritt: 0, seit: 0 };
      welt.baustellen.push(b);
      return b;
    },
    imGlas: (endgueltig = false) => { Object.assign(g, { imGlas: 0, zustand: 'im_glas', endgueltig }); welt.glaeser[0]!.insassen.push(g.id); },
    haengt: () => { Object.assign(f, { klettertAn: 'leiter-links', amBoden: false, zustand: 'klettert' }); },
  };
}

const FAELLE: [string, (s: Szene) => void, TunWirkung | null][] = [
  ['weit weg von allem', (s) => s.stelle(FREI), null],
  ['auf dem Sims', (s) => s.stelle({ x: 12, y: RAND.y, z: 0.3 }), { art: 'aussteigen' }],
  ['auf dem Sims mit vollen Händen', (s) => { s.stelle({ x: 12, y: RAND.y, z: 0.3 }); s.f.haende = 'brett'; }, { art: 'aussteigen' }],
  ['am leeren Glas', (s) => s.stelle(AM_GLAS), null],
  ['am Glas mit jemandem darin, auch mit vollen Händen', (s) => { s.stelle(AM_GLAS); s.imGlas(); s.f.haende = 'brett'; }, { art: 'befreien', nr: 0 }],
  ['am Glas, aus dem niemand mehr herausdarf', (s) => { s.stelle(AM_GLAS); s.imGlas(true); }, null],
  ['an der Baustelle: Tasche und Hände auf einmal', (s) => { s.stelle(FREI); s.baustelle(900, 13, {}); s.f.tasche = ['schnur', 'batterie']; s.f.haende = 'brett'; },
    { art: 'einlegen', id: 900, teile: ['brett', 'schnur'], fertig: false }],
  ['an der Baustelle: danach fehlt nichts mehr', (s) => { s.stelle(FREI); s.baustelle(900, 13, { brett: 1, schnur: 1 }); s.f.haende = 'brett'; },
    { art: 'einlegen', id: 900, teile: ['brett'], fertig: true }],
  ['an der Baustelle, für die nichts passt', (s) => { s.stelle(FREI); s.baustelle(900, 13, {}); s.f.haende = 'ballon'; }, { art: 'ablegen', teil: 'ballon' }],
  ['an der vollen Baustelle', (s) => { s.stelle(FREI); s.baustelle(900, 13, FERTIG); s.f.haende = 'brett'; }, { art: 'bauen', id: 900 }],
  ['zwischen zwei Baustellen: Für die nähere passt nichts', (s) => { s.stelle(FREI); s.baustelle(901, 11, FERTIG); s.baustelle(900, 12.8, { brett: 1 }); }, { art: 'bauen', id: 901 }],
  ['an der vollen Baustelle im Sprung', (s) => { s.stelle(FREI); s.baustelle(900, 13, FERTIG); Object.assign(s.f, { amBoden: false, zustand: 'springt' }); }, null],
  ['vor der Klappe, neben einem Brett', (s) => { s.stelle(VOR_KLAPPE); s.welt.nachschub.klappen[2]!.zustand = 'voll'; s.teil('brett', VOR_KLAPPE); }, { art: 'oeffnen', nr: 2 }],
  ['vor der Klappe, die noch zu ist', (s) => { s.stelle(VOR_KLAPPE); s.welt.nachschub.klappen[2]!.zustand = 'angekuendigt'; }, null],
  ['vor der Klappe an einer Leiter', (s) => { s.stelle(VOR_KLAPPE); s.welt.nachschub.klappen[2]!.zustand = 'voll'; s.haengt(); }, null],
  ['am Automaten, auch mit vollen Händen', (s) => { s.stelle(AM_AUTOMATEN); s.f.haende = 'ballon'; }, { art: 'automat' }],
  ['am Automaten, davor liegt ein Brett', (s) => { s.stelle(AM_AUTOMATEN); s.teil('brett', AM_AUTOMATEN); }, { art: 'aufheben', teil: 'brett' }],
  ['am Automaten, davor liegt ein Brett, die Hände sind voll', (s) => { s.stelle(AM_AUTOMATEN); s.teil('brett', AM_AUTOMATEN); s.f.haende = 'ballon'; }, { art: 'automat' }],
  // Früher geschah hier gar nichts: Der Automat trat zurück, und aufheben ließ es sich noch nicht.
  ['am Automaten, das Brett davor fällt noch', (s) => { s.stelle(AM_AUTOMATEN); s.teil('brett', { ...AM_AUTOMATEN, y: AUTOMAT.y + 0.3 }, false); }, { art: 'automat' }],
  ['zwischen zwei großen Teilen', (s) => { s.stelle(FREI); s.teil('ballon', { ...FREI, x: 12.8 }); s.teil('brett', { ...FREI, x: 11.6 }); }, { art: 'aufheben', teil: 'brett' }],
  ['neben einem kleinen Teil', (s) => { s.stelle(FREI); s.teil('schnur', FREI); }, null],
  ['neben einem Teil, das noch fällt', (s) => { s.stelle(FREI); s.teil('brett', { ...FREI, y: 0.5 }, false); }, null],
  ['an der Leiter mit vollen Händen', (s) => { s.stelle(FREI); s.haengt(); s.f.haende = 'brett'; }, { art: 'ablegen', teil: 'brett' }],
  ['an der Leiter neben einem Brett', (s) => { s.stelle(FREI); s.haengt(); s.teil('brett', FREI); }, null],
];
for (const [name, baue, soll] of FAELLE) test(`Tun ${name}: ${soll ? soll.art : 'nichts'}`, () => {
  const s = szene();
  baue(s);
  assert.deepEqual(vorhersage(s.welt, s.f), geordnet(soll), 'vorhergesagt');
  assert.deepEqual(druecke(s.r, s.f), geordnet(soll), 'geschehen');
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
      if (zufall() > 0.03 || f.ort === 'frei' || wirdGefuehrt(f) || f.benommen > 0) continue;
      // Der Bot lässt für diesen einen Druck los und spielt danach weiter.
      r.setzeBot(f.sitz, false);
      const sagt = vorhersage(r.welt, f), wo = `${menschen} Menschen, Startwert ${startwert}, Takt ${r.welt.takt}, Mensch ${f.id} bei ${f.x} ${f.y} ${f.z}`;
      assert.deepEqual(druecke(r, f), sagt, wo);
      r.setzeBot(f.sitz, true);
      const art = sagt?.art ?? 'nichts';
      gesehen.set(art, (gesehen.get(art) ?? 0) + 1);
    }
  }
  t.diagnostic(JSON.stringify(Object.fromEntries(gesehen)));
  assert.ok(gesehen.size >= 5, `nur ${[...gesehen.keys()].join(', ')} kamen vor`);
});

// ---------------------------------------------------------------- Was die Geräte dafür wissen

test('Ob ein Teil noch fällt, erfahren nur die Menschen', () => {
  // Unter offenem Himmel: Unter einem Steg sähe das Alien es gar nicht.
  const s = szene(), { r } = s, teil = s.teil('brett', { x: 7, y: 1.5, z: 6.4 }, false);
  const auf = (sitz: number) => r.sichtFuer(sitz).teile.find((t) => t.id === teil.id)!;
  assert.equal(auf(1).faellt, true);
  assert.ok(auf(0) && !('faellt' in auf(0)), 'das Alien sieht das Teil, aber nicht mehr als bisher');
  for (let i = 0; i < 40 && !teil.liegt; i++) r.schritt();
  assert.ok(teil.liegt && !('faellt' in auf(1)), 'liegt es, ist das Feld wieder weg');
});

test('„Fällt noch“ kostet in einer ganzen Runde kaum Leitung', (t) => {
  const r = runde(3, 41, true), mit = new Sichtsender(), ohne = new Sichtsender();
  let gesehen = 0, viel = 0, wenig = 0;
  while (!r.vorbei) {
    r.schritt();
    const s = r.sichtFuer(1, gesehen);
    gesehen = r.letztesEreignis;
    viel += Buffer.byteLength(mit.nachricht(s));
    wenig += Buffer.byteLength(ohne.nachricht({ ...s, teile: s.teile.map(({ faellt: _faellt, ...rest }) => rest) }));
  }
  const { zeit } = r.welt;
  t.diagnostic(`${(wenig / zeit).toFixed(0)} Byte/s ohne, ${(viel / zeit).toFixed(0)} Byte/s mit`);
  assert.ok(viel > wenig && viel < wenig * 1.05, `${wenig} → ${viel} Byte`);
});
