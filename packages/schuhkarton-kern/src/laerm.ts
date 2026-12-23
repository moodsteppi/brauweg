/**
 * Lärm sammeln und das Alien wecken.
 *
 * Aufgabe: Neue Geräusche in den Weckwert rechnen, ihn abklingen lassen, nachts an der Schwelle das Alien wecken:
 * Es ist ALIEN.wachDauer Sekunden wach, mit Taschenlampe und Blick zum lauten Zimmer.
 *
 * Liest: welt.laerm.geraeusche (runde.ts trägt ein und wirft nach LAERM.merken Sekunden weg), welt.moebel.
 *   Neu ist, was eine höhere Nummer hat als beim letzten Mal. Die Zeit taugt dafür nicht: Was in handeln() laut
 *   wird, trägt noch die Zeit des vorigen Takts.
 * Schreibt: welt.laerm.pegel (0 bis 1), welt.alien.wachBis, welt.alien.blickZiel beim Wecken; dämpft die Stärke
 *   dessen, was ein Fernseher übertönt, denn das soll auch die grobe Anzeige des Alien nicht mehr hören.
 * Meldet: geweckt mit dem Zimmer, nie mit dem Ort. Geräusch: schritte im Haus, die sonst niemandem gehören.
 * Zahlen: LAERM, WECKWERT, LAUT, ALIEN.wachDauer.
 * Nicht hier: alle anderen Geräusche (jeder Teil selbst über k.geraeusch) und die Lampe zeichnen (Client).
 *
 * Tags zählt nichts: Da ist das Alien ohnehin wach, und die Nacht soll mit einem ruhigen Haus beginnen.
 */
import { HAUS, grundflaeche, innenwaende, streckeTrifft, zimmerBei, zimmerMitte } from './haus.js';
import type { Geraeusch, Kontext, MenschId, Punkt, RegelteilFabrik, Welt, Zimmer } from './typen.js';
import { ALIEN, LAERM, LAUT, MENSCH, WECKWERT } from './werte.js';

/** Ein laufender Fernseher im selben Zimmer. Sich selbst übertönt er nicht. */
const uebertoent = (welt: Welt, g: Geraeusch): boolean => g.art !== 'fernseher'
  && welt.moebel.some((m) => m.art === 'fernseher' && m.an && !m.inDerHand && zimmerBei(m.x) === zimmerBei(g.x));

/** Wo das schlafende Alien liegt: vor der Mitte des Hauses. */
const ohr = (welt: Welt): Punkt => ({ x: (welt.zimmer * HAUS.zimmerBreite) / 2, z: HAUS.tiefe + WECKWERT.ohr });

/** Was von einem Geräusch beim Alien ankommt: weniger mit der Entfernung und hinter jeder Zwischenwand. */
export function kommtAn(welt: Welt, g: { x: number; z: number; staerke: number }): number {
  const o = ohr(welt), weit = Math.max(0, Math.hypot(g.x - o.x, g.z - o.z) - WECKWERT.nah);
  const waende = innenwaende(welt.zimmer).filter((w) => streckeTrifft(g, o, w)).length;
  return g.staerke * (WECKWERT.halb / (WECKWERT.halb + weit)) * WECKWERT.wand ** waende;
}

export const laerm: RegelteilFabrik = () => {
  let gehoert = 0;
  /** Weckwert je Zimmer; das lauteste nennt die Richtung. */
  let jeZimmer: Record<Zimmer, number> = { 1: 0, 2: 0, 3: 0 };
  const gelaufen = new Map<MenschId, number>();

  function schritte(k: Kontext, dt: number): void {
    const { welt } = k;
    for (const f of welt.menschen) {
      if (f.ort !== 'haus' || f.zieht !== null || f.versteckIn !== null || f.tempo <= 0) continue;
      const weg = (gelaufen.get(f.id) ?? 0) + f.tempo * dt;
      gelaufen.set(f.id, weg % LAUT.schrittWeg);
      if (weg < LAUT.schrittWeg) continue;
      const teppich = welt.moebel.some((m) => m.art === 'teppich' && m.getragenVon === null && !m.inDerHand && streckeTrifft(f, f, grundflaeche(m)));
      const staerke = LAUT.schritt * (f.tempo / MENSCH.tempo) ** 2 * (teppich ? LAERM.teppich : 1);
      if (staerke >= LAUT.schrittAb) k.geraeusch('schritte', f.x, f.z, staerke, f.id);
    }
  }

  function wecken(k: Kontext): void {
    const { welt } = k, a = welt.alien;
    const zimmer = ([1, 2, 3] as const).reduce((x, y) => (jeZimmer[y] > jeZimmer[x] ? y : x));
    a.wachBis = welt.zeit + ALIEN.wachDauer;
    // Nur das Zimmer. Der genaue Ort stünde sonst als Mitte des Lichtkegels auf dem Schirm.
    a.blickZiel = zimmerMitte(zimmer);
    k.melde({ art: 'geweckt', zimmer });
    jeZimmer = { 1: 0, 2: 0, 3: 0 };
    jeZimmer[zimmer] = WECKWERT.nachWecken;
  }

  return {
    name: 'laerm',
    start() {},
    schritt(k, dt) {
      const { welt } = k, { laerm: l, alien: a } = welt;
      schritte(k, dt);
      const neu = l.geraeusche.filter((g) => g.id > gehoert);
      gehoert = l.geraeusche.at(-1)?.id ?? gehoert;
      for (const g of neu) if (uebertoent(welt, g)) g.staerke *= 1 - LAERM.fernseher;
      if (welt.uhr.phase !== 'nacht') {
        jeZimmer = { 1: 0, 2: 0, 3: 0 };
        l.pegel = 0;
        return;
      }
      // Wach hört es, was es hört; der Weckwert wartet, bis es wieder schläft.
      const schlaeft = a.schlaeft && welt.zeit >= a.wachBis;
      const summe = jeZimmer[1] + jeZimmer[2] + jeZimmer[3], rest = summe > 0 ? Math.max(0, summe - LAERM.abklingen * dt) / summe : 0;
      if (schlaeft) for (const z of [1, 2, 3] as const) jeZimmer[z] *= rest;
      if (schlaeft) for (const g of neu) if (g.x >= 0 && g.x <= welt.zimmer * HAUS.zimmerBreite) jeZimmer[zimmerBei(g.x)] += kommtAn(welt, g);
      if (schlaeft && jeZimmer[1] + jeZimmer[2] + jeZimmer[3] >= WECKWERT.schwelle) wecken(k);
      l.pegel = Math.min(1, jeZimmer[1] + jeZimmer[2] + jeZimmer[3]);
    },
    handeln() { return false; },
    sicht() { return null; },
  };
};
