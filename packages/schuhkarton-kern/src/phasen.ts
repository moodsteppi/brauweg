/**
 * Die Uhr der Runde: Tag, Nacht, Tischflucht, Ende. Läuft als erster Regelteil, damit alle anderen im
 * selben Takt schon die neue Phase sehen.
 *
 * Ablauf: Tag 1, Nacht, Tag 2, Nacht, Tag 3, Nacht, Tag 4. Danach
 *  - `tischflucht`, wenn dann noch jemand auf dem Tisch ist; sie endet nach 60 Sekunden oder sobald
 *    niemand mehr auf dem Tisch ist (alle über der Kante oder wieder gefangen);
 *  - sonst sofort `ende`.
 * Hinaus aufs Tischfeld (Mensch.ort 'tisch') kann eine Figur in JEDER Phase, die Uhr läuft dann weiter.
 * Die Phase `tischflucht` ist nur die Nachspielzeit für alle, die beim letzten Gong schon draußen sind.
 *
 * Schreibt: welt.uhr, welt.zimmer, welt.alien.schlaeft. Liest: welt.ergebnis (steht es fest, folgt `ende`).
 * Meldet: phase, zimmerOffen. Das Ereignis `ende` meldet runde.ts, weil wertung.ts erst später im Takt
 * über den Ausgang entscheidet. Zahlen: ZEITEN, ZIMMER_AM_TAG.
 */
import type { Kontext, Phase, RegelteilFabrik, Tag, Welt } from './typen.js';
import { ZEITEN, ZIMMER_AM_TAG } from './werte.js';

const DAUER: Record<Phase, number> = { tag: ZEITEN.tag, nacht: ZEITEN.nacht, tischflucht: ZEITEN.tischflucht, ende: 0 };
const aufDemTisch = (welt: Welt): boolean => welt.menschen.some((f) => f.ort === 'tisch');

function wechsle(k: Kontext, phase: Phase, tag: Tag): void {
  const { welt } = k;
  welt.uhr = { phase, tag, seit: 0, dauer: DAUER[phase], frisch: true };
  welt.alien.schlaeft = phase === 'nacht';
  k.melde({ art: 'phase', phase, tag });
  if (phase === 'tag' && ZIMMER_AM_TAG[tag] !== welt.zimmer) {
    welt.zimmer = ZIMMER_AM_TAG[tag];
    k.melde({ art: 'zimmerOffen', zimmer: welt.zimmer });
  }
}

export const phasen: RegelteilFabrik = () => {
  let begonnen = false;
  return {
    name: 'phasen',
    start() {},
    schritt(k, dt) {
      const { welt } = k;
      if (!begonnen) { begonnen = true; wechsle(k, 'tag', 1); return; }
      const { uhr } = welt;
      uhr.frisch = false;
      if (uhr.phase === 'ende') return;
      uhr.seit += dt;
      if (welt.ergebnis) return wechsle(k, 'ende', uhr.tag);
      if (uhr.phase === 'tischflucht' && !aufDemTisch(welt)) return wechsle(k, 'ende', uhr.tag);
      // Kleiner Spielraum: 1500 mal 0,05 aufaddiert trifft 75 nicht genau.
      if (uhr.seit < uhr.dauer - 1e-6) return;
      if (uhr.phase === 'tag') {
        if (uhr.tag < ZEITEN.tage) wechsle(k, 'nacht', uhr.tag);
        else wechsle(k, aufDemTisch(welt) ? 'tischflucht' : 'ende', uhr.tag);
      } else if (uhr.phase === 'nacht') wechsle(k, 'tag', (uhr.tag + 1) as Tag);
      else wechsle(k, 'ende', uhr.tag);
    },
    handeln: () => false,
    sicht: () => null,
  };
};
