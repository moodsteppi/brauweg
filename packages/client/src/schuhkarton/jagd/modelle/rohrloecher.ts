/**
 * Was man von den Rohren (rohre.ts im Kern) im Haus sieht: jede Öffnung mit ihrem farbigen Kragen und Pfeilen am Boden davor, darüber ein Stück Leitung, das in der
 * Mauer verschwindet, und wo die Leitung über eine Tür muss oder außen am Haus entlangläuft, sieht man sie dort hängen. So ahnt man, wohin es geht.
 * Wie es innen aussieht, steht in rohrbau.ts.
 */
import { MAUER, TUEREN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { ortImPlan, richtungImPlan } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { AUSSENWAND, GARAGE, GARTENTUEREN, UMRISS } from '@brauweg/schuhkarton-kern/jagd/grund';
import { ROHRLOECHER, rohrDavor, type Rohrloch } from '@brauweg/schuhkarton-kern/jagd/rohre';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { FENSTER, SCHEIBE } from './ausgaenge';
import { abteilBei, kreis, ROHRFARBE, type Haus } from './formen';

const R = Math.PI / 2;
const BLECH: Anstrich = { farbe: '#aebcbf', muster: 'stift', linie: 1.3 }, KRAGEN: Anstrich = { farbe: ROHRFARBE, muster: 'stift', linie: 1.6, licht: [0.2, 0.42] };
/** Halbmesser der Öffnung und ihres Kragens, und wie hoch die Mitte liegt: Unten sitzt sie auf dem Boden auf, denn man läuft einfach hinein. */
const LOCH = 0.62, AUSSEN = 0.86, MITTE = 0.6;
/** So hoch hängt die Leitung über den Türen und außen am Haus: hoch genug, dass man darunter hindurchsieht, und nicht höher, sonst sähe sie niemand. */
const HOCH = 6.4;
/** So weit steht die Öffnung aus der Wand: vor die Fußleiste. */
const VORN = 0.12;

const bogen = (r: number, unter: number, teile: number): P2[] => Array.from({ length: teile + 1 }, (_, i): P2 => { const w = -unter + (i / teile) * (Math.PI + 2 * unter); return [Math.cos(w) * r, Math.max(-MITTE, Math.sin(w) * r)]; });

/** Die Öffnung selbst, von vorn: hinten schwarz, nach vorn heller, damit sie tief aussieht. */
function oeffnung(k: Bastler): void {
  k.bei(lage(0, MITTE, 0), () => {
    for (const [r, hoch, farbe, z] of [[LOCH, 0, '#4d5b60', 0.02], [0.5, 0.03, '#2b363a', 0.026], [0.36, 0.06, '#0d1214', 0.032]] as const) k.bei(lage(0, hoch, 0), () => k.blatt(bogen(r, 1.35, 11).map(([x, y]): P2 => [x, Math.max(-MITTE - hoch, y)]), { farbe, linie: 0.9 }, [], z));
    k.bei(lage(0, 0, 0.13), () => k.platte([...bogen(AUSSEN, 0.77, 12), ...bogen(LOCH, 1.3, 11).reverse()], 0.12, KRAGEN, KRAGEN, KRAGEN));
    for (let i = 0; i < 6; i++) { const w = -0.5 + (i / 5) * (Math.PI + 1); k.bei(lage(Math.cos(w) * 0.74, Math.sin(w) * 0.74, 0.14), () => k.blatt(kreis(0.055, 5), { farbe: FARBE.creme })); }
  });
}
/** Davor am Boden: ein farbiger Halbkreis mit Pfeilen hinein. Den sieht man auch von oben und im Dunkeln. */
function schwelle(k: Bastler): void {
  // Der Schein liegt über dem Blatt: Darunter schiene er je nach Blickwinkel einmal hindurch und einmal nicht.
  k.bei(lage(0, 0, 0.006), () => k.fleck(FLECK.schein, 1.7, 1.5, ROHRFARBE, 0.16, 0.42));
  k.blatt(Array.from({ length: 9 }, (_, i): P2 => { const w = Math.PI + (i / 8) * Math.PI; return [Math.cos(w) * 1.05, Math.sin(w) * 1.1]; }), { farbe: ROHRFARBE, muster: 'stift', linie: 1.3, licht: [0.18, 0.4] }, [], 0.004);
  for (const y of [-0.8, -0.46]) k.zug([[-0.32, y], [0, y + 0.24], [0.32, y]], FARBE.creme, 7, 0.01);
}
/** Vom Kragen hinauf, ein Stück an der Wand entlang und dann hinein in die Mauer. `seite`: wohin die Leitung drinnen weiterläuft. */
function leitung(k: Bastler, seite: number, hoch: number, quer: number): void {
  const r = 0.24, v = 0.3, x = seite * quer;
  k.schlauch([[0, MITTE + LOCH, 0.1], [0, 1.5, v], [0, hoch - 0.5, v], [seite * 0.12, hoch - 0.14, v], [seite * 0.5, hoch, v], [x - seite * 0.35, hoch, v], [x - seite * 0.08, hoch, v - 0.12], [x, hoch, -0.1]], r, 6, BLECH);
  for (const y of [1.62, hoch - 0.62]) k.bei(lage(0, y, v), () => k.drehkoerper([[r + 0.06, 0], [r + 0.06, 0.13]], 6, KRAGEN));
  k.bei(lage(x, hoch, 0.02), () => k.blatt(kreis(r + 0.2, 9), { ...KRAGEN, linie: 1.2 }));
}
/** Eine lange Leitung aus Bahnen, von Schelle zu Schelle. */
function lang(k: Bastler, von: readonly [number, number, number], bis: readonly [number, number, number], r: number, je: number): void {
  const l = Math.hypot(bis[0] - von[0], bis[2] - von[2]), w = Math.atan2(bis[0] - von[0], bis[2] - von[2]), n = Math.max(1, Math.round(l / je));
  k.bei(lage(von[0], von[1], von[2], w), () => k.bei(lage(0, 0, 0, 0, R), () => {
    k.drehkoerper([[r, 0], [r, l]], 7, BLECH);
    for (let i = 0; i <= n; i++) k.bei(lage(0, (i / n) * (l - 0.2), 0), () => k.drehkoerper([[r + 0.08, 0], [r + 0.08, 0.2]], 7, KRAGEN));
  }));
}

/** Wohin die Leitung über jeder Öffnung weiterläuft (1 = von vorn gesehen nach rechts), wie hoch und wie weit; in den Möbeln sieht man keine, und in der Garage hinge sie vor dem Brett mit den Steckern. */
const LEITUNGEN: Readonly<Record<number, readonly [seite: number, hoch: number, quer: number]>> = { 1: [1, 2.9, 1.7], 2: [-1, 2.8, 1.8], 3: [-1, 2.9, 1.7], 5: [1, 3, 1.8], 7: [1, 2.8, 1.9] };

function loch(h: Haus, l: Rohrloch, nr: number): void {
  // In der Garage in den Maßen ihres Plans. Die Öffnung selbst sitzt in der Mauer, also zählt, wo man davor steht.
  const p = rohrDavor(l), a = abteilBei(h, p.x, p.z), { k } = a, drueben = a === h.garage, { x, z } = drueben ? ortImPlan(l) : l, n = drueben ? richtungImPlan({ x: l.nx, z: l.nz }) : { x: l.nx, z: l.nz }, dreh = Math.atan2(n.x, n.z), da = lage(x, 0, z, dreh);
  // Mauern und Kleiderschrank sind für das Alien abgeschnitten: Dort wird die Öffnung so niedrig wie die Mauselöcher.
  k.an(l.in === 'wand' || l.in === 'schrank' ? a.loch : a.fest, () => k.bei(da, () => {
    // Im Schuhregal liegt das Rohr offen im Fach.
    if (l.in === 'schuhregal') k.bei(lage(0, MITTE + 0.04, 0, 0, -R), () => k.drehkoerper([[LOCH + 0.04, 0], [LOCH + 0.04, 2.6]], 9, BLECH));
    k.bei(lage(0, 0, l.in === 'wand' ? VORN : 0), () => oeffnung(k));
  }));
  k.an(a.boden, () => k.bei(amBoden(x, 0.045, z, dreh), () => schwelle(k)));
  const oben = LEITUNGEN[nr];
  if (oben) k.an(a.oben, () => k.bei(da, () => leitung(k, ...oben)));
}

export function rohrloecher(h: Haus): void {
  ROHRLOECHER.forEach((l, nr) => loch(h, l, nr));
  // Über den Türen zwischen Nord und Süd hängt die Leitung frei.
  for (const t of TUEREN) if (t.achse === 'z') { const a = h[t.von < MAUER.x ? 'schlafzimmer' : 'flur']; a.k.an(a.oben, () => lang(a.k, [t.von - 0.1, HOCH, MAUER.z], [t.bis + 0.1, HOCH, MAUER.z], 0.5, 2.8)); }
  // Und außen läuft sie im Westen, Norden und Osten ums Haus. An einer Tür des Alien geht sie mit einem Knie in die Wand hinein und dahinter wieder heraus: Sonst hinge sie quer davor.
  const g = h.garten, { x0, x1, z0, z1 } = UMRISS, d = 0.42;
  g.k.an(g.oben, () => {
    const seite = (ort: (w: number, tief: number) => [number, number, number], von: number, bis: number, tuer: { von: number; bis: number }): void => {
      for (const [a, b, rand] of [[von, tuer.von - 1, tuer.von - 1], [tuer.bis + 1, bis, tuer.bis + 1]] as const) { lang(g.k, ort(a, d), ort(b, d), 0.42, 12); lang(g.k, ort(rand, d), ort(rand, -0.1), 0.42, 12); g.k.bei(lage(...ort(rand, d)), () => g.k.kugel(0.5, 8, KRAGEN)); }
    };
    const [nord, west, ost] = GARTENTUEREN;
    seite((w, t) => [x0 - t, HOCH, w], z0 - d, 40.5, west!);
    seite((w, t) => [w, HOCH, z0 - t], x0 - d, x1 + d, nord!);
    // Rechts kommt gleich nach der Tür das Fluchtfenster: Davor bliebe sie hängen, wer hinausspringt. Sie kommt erst dahinter wieder heraus und verschwindet dann in der Garage.
    seite((w, t) => [x1 + t, HOCH, w], z0 - d, GARAGE.z0 - AUSSENWAND + 0.1, { von: ost!.von, bis: FENSTER.a.z + SCHEIBE.breite / 2 });
  });
}
