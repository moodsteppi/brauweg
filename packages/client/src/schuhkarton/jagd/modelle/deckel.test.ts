/**
 * Hat alles einen Deckel? Ein Polster ohne Deckel fällt beim Bauen nicht auf, im Spiel aber sofort: Der Stoff wird von beiden Seiten gezeichnet, also schaut man von oben hinein
 * und sieht die Innenseiten. Diese Probe lässt über jedem Möbel und jedem Ding ein Raster von Lotschnüren herunter und schaut sich dort um, wo sie aufkommen: Sieht sie ringsum
 * Rückseiten, ist sie in etwas Hohles gefallen.
 */
import { expect, it } from 'vitest';

import { BECKEN, DECKEL } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { DINGE, DINGMASS, DURCHGAENGE, MOEBEL } from '@brauweg/schuhkarton-kern/jagd/arena';
import { KLETTERSTELLE } from '@brauweg/schuhkarton-kern/jagd/technik';

import { baueDinge } from './dinge';
import { fertigeListe, leereListe, sammle, type Netzliste } from './flackersuche';
import { baueHaus } from './haus';

/** Schnüre je Richtung und Stück, und so viele davon dürfen danebengehen: Eine trifft immer einmal genau eine Kante. */
const RASTER = 11, ERLAUBT = 3;
/** So hoch über dem Stück beginnen sie, gerade über Nähten und Knöpfen: Weiter oben steht oder hängt oft schon das nächste, und sie begännen mitten darin. */
const DARUEBER = 0.06;
/** Ein Lampenschirm ist oben offen, und die Blätter von Topf und Strauch sind einzelne Blätter, die auch nach unten schauen. */
const DARF_OFFEN: ReadonlySet<string> = new Set(['leuchte', 'blumentopf', 'strauch']);

interface Stueck { name: string; x: number; z: number; b: number; t: number; oben: number }

/** Rundum, waagerecht und nicht genau an den Achsen entlang. */
const RINGSUM = Array.from({ length: 8 }, (_, i) => [Math.cos(0.21 + (i * Math.PI) / 4), Math.sin(0.21 + (i * Math.PI) / 4)] as const);

/** Je Stück, wie viele Schnüre in etwas Hohles fallen. */
function offene({ zahl, ort, nach, dicht, gelenk }: Netzliste, stuecke: readonly Stueck[]): string[] {
  return stuecke.flatMap((s) => {
    const nah: number[] = [];
    for (let i = 0; i < zahl; i++) {
      if (dicht[i] !== 1) continue;
      const k = i * 9, [ax, az, bx, bz, cx, cz] = [ort[k]!, ort[k + 2]!, ort[k + 3]!, ort[k + 5]!, ort[k + 6]!, ort[k + 8]!];
      if (Math.max(ax, bx, cx) > s.x - s.b / 2 && Math.min(ax, bx, cx) < s.x + s.b / 2 && Math.max(az, bz, cz) > s.z - s.t / 2 && Math.min(az, bz, cz) < s.z + s.t / 2) nah.push(i);
    }
    /** Schaut man von dort in fast jede Richtung zuerst auf eine Rückseite? */
    const innen = (x: number, y: number, z: number): boolean => RINGSUM.filter(([rx, rz]) => {
      let weit = Infinity, hinten = false;
      for (const i of nah) {
        const k = i * 9, [ax, ay, az] = [ort[k]!, ort[k + 1]!, ort[k + 2]!], [ux, uy, uz] = [ort[k + 3]! - ax, ort[k + 4]! - ay, ort[k + 5]! - az], [wx, wy, wz] = [ort[k + 6]! - ax, ort[k + 7]! - ay, ort[k + 8]! - az];
        const [px, py, pz] = [-rz * wy, rz * wx - rx * wz, rx * wy], d = ux * px + uy * py + uz * pz;
        if (Math.abs(d) < 1e-9) continue;
        const [sx, sy, sz] = [x - ax, y - ay, z - az], p = (sx * px + sy * py + sz * pz) / d;
        if (p < 0 || p > 1) continue;
        const [qx, qy, qz] = [sy * uz - sz * uy, sz * ux - sx * uz, sx * uy - sy * ux], q = (rx * qx + rz * qz) / d;
        if (q < 0 || p + q > 1) continue;
        const t = (wx * qx + wy * qy + wz * qz) / d;
        if (t > 0.002 && t < weit) { weit = t; hinten = nach[i * 3]! * rx + nach[i * 3 + 2]! * rz > 0; }
      }
      return hinten;
    }).length > 6;
    let hohl = 0, worin = '';
    for (let u = 0; u < RASTER; u++) for (let v = 0; v < RASTER; v++) {
      // Nicht genau auf der Mitte und nicht auf glatten Zahlen: Dort liegen die Kanten.
      const x = s.x + ((u + 0.53) / RASTER - 0.5) * s.b * 0.97, z = s.z + ((v + 0.47) / RASTER - 0.5) * s.t * 0.97;
      let hoch = -Infinity, erst = -1;
      for (const i of nah) {
        const k = i * 9, [ax, ay, az] = [ort[k]!, ort[k + 1]!, ort[k + 2]!], [ux, uy, uz] = [ort[k + 3]! - ax, ort[k + 4]! - ay, ort[k + 5]! - az], [wx, wy, wz] = [ort[k + 6]! - ax, ort[k + 7]! - ay, ort[k + 8]! - az], d = ux * wz - uz * wx;
        if (Math.abs(d) < 1e-9) continue;
        const p = ((x - ax) * wz - (z - az) * wx) / d, q = (ux * (z - az) - uz * (x - ax)) / d;
        if (p < 0 || q < 0 || p + q > 1) continue;
        const y = ay + p * uy + q * wy;
        if (y < s.oben + DARUEBER && y > hoch) { hoch = y; erst = i; }
      }
      // Beginnt sie schon in etwas, das obendrauf steht, sagt sie nichts über das Stück.
      if (erst >= 0 && innen(x, hoch + 0.04, z) && !innen(x, s.oben + DARUEBER, z)) { hohl++; worin = gelenk[erst]!; }
    }
    return hohl > ERLAUBT ? [`${s.name} bei ${s.x.toFixed(1)}/${s.z.toFixed(1)}: ${hohl} von ${RASTER * RASTER}, ${worin}`] : [];
  });
}

it('nichts ist oben offen', () => {
  const h = baueHaus({ guete: 'hoch' }), d = baueDinge({ guete: 'hoch' });
  h.ansicht('mensch');
  h.durchgaenge(DURCHGAENGE.map(({ nr }) => ({ nr, zustand: 'zu', riegel: 3, auf: 0, fortschritt: 0, farbe: null, drin: false })));
  for (let i = 0; i < 90; i++) h.aktualisieren(1 / 30);
  d.stelle({ dinge: DINGE.map(({ nr, x, z }) => ({ nr, x, z, lage: 'steht', seit: 0, von: { x, z } })), zeit: 10, hand: () => null, gemeint: [], werkzeuge: [] });
  const l = leereListe();
  sammle(l, h.gruppe, 'haus', (o) => o.name !== 'umgebung');
  sammle(l, d.gruppe, 'dinge');
  const n = fertigeListe(l);
  h.entsorgen(); d.entsorgen();
  const stuecke: Stueck[] = [...MOEBEL.map(({ art, x, z, b, t, y }) => ({ name: art, x, z, b, t, oben: y })), ...DINGE.map(({ art, x, z }) => ({ name: art, x, z, b: DINGMASS[art].b, t: DINGMASS[art].t, oben: DINGMASS[art].h }))];
  expect(offene(n, stuecke.filter((s) => !DARF_OFFEN.has(s.name)))).toEqual([]);
}, 300_000);

it('auf dem Aquarium steht man frei: Auch aus Wand und Decke ragt dort nichts in die Figur, weder Deckenleiste noch Wandschmuck', () => {
  for (const guete of ['hoch', 'niedrig'] as const) {
    const h = baueHaus({ guete }); h.ansicht('mensch'); for (let i = 0; i < 90; i++) h.aktualisieren(1 / 30);
    const l = leereListe(); sammle(l, h.gruppe, 'haus', (o) => o.name !== 'umgebung'); const { zahl, ort, gelenk } = fertigeListe(l); h.entsorgen();
    // Näher als zehn Zentimeter kommt keine Figur mit dem Leib an die Wand. Was flach auf dem Deckel liegt, etwa das Kabel zum Filter, zählt nicht, ebenso das Ende vom
    // Kletterkabel ganz vorn an der Kante. Den Deckel selbst mit seinen Pfosten prüft aquarium.test.ts.
    const RAND = 0.1, von = [BECKEN.x0 + RAND, DECKEL.hoehe + 0.35, BECKEN.z0], bis = [BECKEN.x1 - RAND, DECKEL.hoehe + 1.1, BECKEN.z1 - RAND], darin = new Set<string>();
    for (let i = 0; i < zahl; i++) {
      if (gelenk[i]!.endsWith('aquarium-deckel')) continue;
      const auf = (a: number): number[] => [ort[i * 9 + a]!, ort[i * 9 + 3 + a]!, ort[i * 9 + 6 + a]!];
      if ([0, 1, 2].every((a) => Math.max(...auf(a)) > von[a]! && Math.min(...auf(a)) < bis[a]!) && !(Math.abs(auf(0)[0]! - KLETTERSTELLE.x) < 1 && auf(2)[0]! < BECKEN.z0 + 1)) darin.add(`${guete}: ${gelenk[i]} bei ${[0, 1, 2].map((a) => (auf(a).reduce((s, n) => s + n, 0) / 3).toFixed(1)).join('/')}`);
    }
    expect([...new Set([...darin].map((t) => t.replace(/(\d+)\.\d/g, "$1")))].slice(0, 30)).toEqual([]);
  }
}, 300_000);
