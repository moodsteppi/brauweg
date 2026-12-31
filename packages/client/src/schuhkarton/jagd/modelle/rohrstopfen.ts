/**
 * Womit die Rohre verstopft sind (`STOPFEN` in rohre.ts im Kern): im Flur ein Knäuel aus der Werkstatt des Alien, Kabel, Zahnräder, Platinen und eine Lampe, die noch blinkt;
 * zwischen Schlafzimmer und Wohnzimmer alles, was in einem Haus so verschwindet, Socken, Wolle, Löffel, Klopapier und eine Quietscheente. Man läuft dagegen und sieht sofort, dass es
 * hier nicht weitergeht. Zu sehen nur von innen (rohrbau.ts); beide zusammen sind zwei, drei Zeichenaufrufe.
 */
import { Group } from 'three';

import { STOPFEN } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { ROHRWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Guete } from '../../modelle/schnittstellen';
import { Bastler, FARBE, lage, wuerfel, type Anstrich, type P2 } from '../../modelle/stil-haus';
import { kreis } from './formen';

export interface Stopfenmodell { gruppe: Group; stelle(zeit: number): void; entsorgen(): void }

const R = Math.PI / 2;
/** So weit reicht der Kram von der Mitte: bis dahin, wo man mit dem Bauch anstößt. */
export const STOPFENLAENGE = ROHRWERTE.stopfen - ROHRWERTE.halb;
const papp = (farbe: string, linie = 1.2): Anstrich => ({ farbe, muster: 'stift', linie });
const STAHL = '#93a3a8', DUNKEL = '#4a555c', KUPFER = '#c57b45', PLATINE = '#3f8f63', LILA = '#8a63b8';
type Ort = readonly [x: number, y: number, z: number];

/** Ein Zahnrad, flach auf der Seite liegend. */
function zahnrad(k: Bastler, r: number, zaehne: number, farbe: string): void {
  const rand = Array.from({ length: zaehne * 4 }, (_, i): P2 => { const w = (i / (zaehne * 4)) * 2 * Math.PI, d = i % 4 < 2 ? r : r * 0.78; return [Math.cos(w) * d, Math.sin(w) * d]; });
  k.platte(rand, 0.09, papp(farbe), papp(farbe), papp(farbe, 0.8), [kreis(r * 0.3, 8).reverse()]);
}
/** Ein Kabel, das sich einmal quer durch das Rohr windet; `n` würfelt den Verlauf. */
function kabel(k: Bastler, z: () => number, farbe: string, dick: number): void {
  const von = -STOPFENLAENGE * (0.75 + z() * 0.25), punkte = Array.from({ length: 7 }, (_, i): Ort => [von - (i / 6) * 2 * von, 0.12 + z() * 0.62, (i % 2 ? 1 : -1) * (0.12 + z() * 0.36)]);
  k.schlauch(punkte, dick, 5, papp(farbe, 1));
}
function technik(k: Bastler, z: () => number, blinkt: () => void): void {
  // Hinten der dicke Brocken: ein ausgebauter Lüfter, der quer sitzt und das Rohr ausfüllt.
  k.bei(lage(0, 0.44, 0, R + 0.18), () => {
    k.platte(kreis(0.6, 14), 0.3, papp(STAHL), papp(STAHL), papp(DUNKEL), [kreis(0.45, 12).reverse()]);
    for (let i = 0; i < 5; i++) k.bei(lage(0, 0, 0, 0, 0, (i / 5) * 2 * Math.PI), () => k.bei(lage(0.24, 0, 0, 0, 0.5), () => k.brett(0.38, 0.17, 0.03, papp(DUNKEL, 1))));
    k.bei(lage(0, 0, -0.08, 0, R), () => k.drehkoerper([[0.11, 0], [0.11, 0.16]], 8, papp(FARBE.senf)));
  });
  for (const s of [-1, 1]) {
    k.bei(lage(s * 0.5, 0.36, s * 0.2, s * 1.1, 0.35, 0.3), () => { k.brett(0.62, 0.46, 0.05, papp(PLATINE)); for (const [x, y] of [[-0.18, 0.1], [0.12, 0.12], [-0.04, -0.12]] as const) k.bei(lage(x, y, 0.05), () => k.quader(0.14, 0.09, 0.06, papp(FARBE.tinte, 0.8))); k.zug([[-0.24, -0.02], [0.02, -0.02], [0.02, 0.05], [0.24, 0.05]], FARBE.senf, 1.6, 0.032); });
    k.bei(lage(s * 0.72, 0.24, -s * 0.28, s * 0.9, 0.2), () => zahnrad(k, 0.25, 8, KUPFER));
    k.bei(lage(s * 0.58, 0.68, s * 0.02, s * 1.35, -0.3, 0.4), () => zahnrad(k, 0.17, 7, STAHL));
    k.bei(lage(s * 0.78, 0.13, s * 0.1, 0.4, R), () => k.drehkoerper([[0.075, -0.16], [0.075, 0.14], [0.03, 0.14], [0.03, 0.18]], 7, papp(s > 0 ? FARBE.terrakotta : LILA)));
  }
  for (const [farbe, dick] of [[FARBE.terrakotta, 0.045], [FARBE.senf, 0.04], [LILA, 0.05], [FARBE.tinte, 0.045], ['#3f7fb0', 0.04]] as const) kabel(k, z, farbe, dick);
  // Zwei Lampen, von jeder Seite eine zu sehen.
  for (const s of [-1, 1]) k.bei(lage(s * 0.66, 0.52, -s * 0.12), () => k.drehkoerper([[0.09, -0.1], [0.09, 0]], 8, papp(DUNKEL)));
  blinkt();
}

function socke(k: Bastler, farbe: string, streif: string): void {
  k.schlauch([[0, 0.34, 0], [0, 0.12, 0.01], [0.02, -0.04, 0.06], [0.02, -0.1, 0.24], [0, -0.1, 0.36]], (t) => 0.13 - Math.abs(t - 0.55) * 0.05, 7, papp(farbe));
  k.bei(lage(0, 0.24, 0), () => k.drehkoerper([[0.142, 0], [0.142, 0.05]], 8, papp(streif, 0.8)));
  k.bei(lage(0, 0.14, 0.01), () => k.drehkoerper([[0.14, 0], [0.142, 0.04]], 8, papp(streif, 0.8)));
}
function ente(k: Bastler): void {
  const gelb = papp('#f0c53c');
  k.kugel(0.2, 9, gelb, 0.15);
  k.bei(lage(0, 0.2, 0.1), () => { k.kugel(0.125, 9, gelb); k.bei(lage(0, -0.015, 0.11, 0, R), () => k.drehkoerper([[0.06, 0], [0.045, 0.07], [0, 0.09]], 6, papp('#e07b2f'))); for (const s of [-1, 1]) k.bei(lage(s * 0.075, 0.035, 0.09), () => k.kugel(0.022, 5, { farbe: FARBE.tinte, linie: 0 })); });
  k.bei(lage(0, 0.07, -0.18, 0, -0.7), () => k.drehkoerper([[0.09, 0], [0, 0.14]], 5, gelb));
}
function haushalt(k: Bastler, z: () => number): void {
  // Hinten das Kissen, das alles aufhält; davor von beiden Seiten, was hängen geblieben ist.
  k.bei(lage(0, 0.42, 0, R), () => { k.bei(lage(0, 0, 0, 0, 0, 0.12), () => k.kugel(0.6, 11, papp('#9db8d9'), 0.5)); });
  for (const s of [-1, 1]) {
    k.bei(lage(s * 0.62, 0.24, -s * 0.22), () => { k.kugel(0.25, 10, papp(s > 0 ? FARBE.terrakotta : LILA)); for (let i = 0; i < 4; i++) k.bei(lage(0, 0, 0, z() * 3, z() * 3), () => k.bogen(0, 0, 0.256, FARBE.creme, 1.4)); });
    k.bei(lage(s * 0.56, 0.3, s * 0.3, s * 0.8 + R, -0.3, 0.5), () => socke(k, s > 0 ? '#5f97a8' : FARBE.creme, s > 0 ? FARBE.creme : FARBE.terrakotta));
    k.bei(lage(s * 0.5, 0.74, -s * 0.08, 0.5, R - 0.2), () => { k.drehkoerper([[0.16, -0.16], [0.16, 0.16]], 10, papp(FARBE.weiss)); k.bei(lage(0, 0.162, 0, 0, -R), () => k.blatt(kreis(0.07, 8), { farbe: FARBE.pappeTief, linie: 1 })); });
    // Ein Löffel und eine Zahnbürste ragen heraus.
    k.bei(lage(s * 0.66, 0.5, s * 0.18, s * 0.5, 0, -s * 1.05), () => { k.drehkoerper([[0.022, -0.3], [0.022, 0.16]], 5, papp(STAHL, 0.9)); k.bei(lage(0, 0.24, 0), () => k.kugel(0.075, 7, papp(STAHL, 1), 0.11)); });
    k.bei(lage(s * 0.74, 0.1, s * 0.02, s * 0.3, 0, R - 0.1), () => k.kugel(0.075, 6, papp(s > 0 ? PLATINE : FARBE.senf, 1), 0.075));
  }
  k.bei(lage(0.7, 0.62, 0.12, R + 0.3, 0.1), () => ente(k));
  k.bei(lage(-0.68, 0.56, 0.06, -R - 0.2, 0.2), () => { k.brett(0.42, 0.26, 0.16, papp('#e8cf4e')); k.bei(lage(0, 0, -0.1), () => k.brett(0.42, 0.26, 0.05, papp(PLATINE))); });
  k.schlauch([[-0.85, 0.05, -0.3], [-0.3, 0.16, 0.42], [0.2, 0.6, 0.45], [0.55, 0.36, -0.42], [0.86, 0.05, 0.28]], 0.022, 4, papp(FARBE.terrakotta, 0.8));
}

export function baueStopfen(guete: Guete): Stopfenmodell {
  const k = new Bastler(), gruppe = new Group(), fest = k.gelenk('fest'), lampen = k.gelenk('lampen');
  gruppe.name = 'stopfen';
  for (const s of STOPFEN) {
    const z = wuerfel(Math.round(s.x * 10));
    k.an(fest, () => k.bei(lage(s.x, 0, s.z), () => (s.womit === 'haushalt' ? haushalt(k, z) : technik(k, z, () => k.an(lampen, () => { for (const d of [-1, 1]) k.bei(lage(d * 0.66, 0.55, -d * 0.12), () => k.kugel(0.075, 8, { farbe: '#ff5a46', linie: 0.9, licht: [1, 1] })); })))));
  }
  const fertig = k.fertig(gruppe, guete, 0.8);
  return {
    gruppe,
    stelle(zeit) {
      // Zweimal kurz, dann Pause: Da ist noch Strom drauf.
      const t = zeit % 2.2;
      const an = t < 0.18 || (t > 0.36 && t < 0.54) ? 1 : 0;
      lampen.matrix.makeScale(an, an, an);
      lampen.matrixWorldNeedsUpdate = true;
    },
    entsorgen() { fertig.entsorgen(); },
  };
}
