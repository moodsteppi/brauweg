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
 * Übergänge: Die ersten UEBERGANG.dauer Sekunden jeder Phase sind Dämmerung oder Morgen. Sie liegen IN der Phase
 * und halten nichts an, verlängern also weder die Runde noch eine Frist. Verloren geht dabei nichts:
 *  - zwischen Tag und Nacht läuft alles Begonnene weiter, ein Geschenk in der Hand liefert geschenke.ts noch ab;
 *  - nur der letzte Gong beendet die Welt. Wer dann schon klettert oder gerade geprüft wird, bekommt bis zu
 *    UEBERGANG.nachlauf Sekunden, damit die Runde nicht mitten in der Handlung abreißt.
 *
 * Schreibt: welt.uhr, welt.zimmer, welt.alien.schlaeft; den Ort einer Figur nur, wenn die neue Zwischenwand sie träfe. Liest: welt.ergebnis (steht es fest, folgt `ende`).
 * Meldet: phase, zimmerOffen. Das Ereignis `ende` meldet runde.ts, weil wertung.ts erst später im Takt
 * über den Ausgang entscheidet. Zahlen: ZEITEN, ZIMMER_AM_TAG, UEBERGANG.
 */
import { menschenFreistellen } from './alien-hand.js';
import type { Kontext, Phase, RegelteilFabrik, Tag, Welt } from './typen.js';
import { UEBERGANG, ZEITEN, ZIMMER_AM_TAG } from './werte.js';

const DAUER: Record<Phase, number> = { tag: ZEITEN.tag, nacht: ZEITEN.nacht, tischflucht: ZEITEN.tischflucht, ende: 0 };
const aufDemTisch = (welt: Welt): boolean => welt.menschen.some((f) => f.ort === 'tisch');
const mittenDrin = (welt: Welt): boolean => welt.alien.prueft !== null || welt.menschen.some((f) => f.zustand === 'klettert');

/** Sekunden, die der Übergang noch dauert; 0 = vorbei. Am ersten Morgen und am Ende gibt es keinen. */
export function uebergangRest({ uhr }: Welt): number {
  if (uhr.phase === 'ende' || (uhr.phase === 'tag' && uhr.tag === 1)) return 0;
  return Math.max(0, UEBERGANG.dauer - uhr.seit);
}

/** Längste mögliche Runde in Sekunden: Alles wird ausgereizt. */
export const LAENGSTE_RUNDE = ZEITEN.tage * ZEITEN.tag + (ZEITEN.tage - 1) * ZEITEN.nacht + UEBERGANG.nachlauf + ZEITEN.tischflucht;

function wechsle(k: Kontext, phase: Phase, tag: Tag): void {
  const { welt } = k;
  welt.uhr = { phase, tag, seit: 0, dauer: DAUER[phase], frisch: true };
  welt.alien.schlaeft = phase === 'nacht';
  k.melde({ art: 'phase', phase, tag });
  if (phase === 'tag' && ZIMMER_AM_TAG[tag] !== welt.zimmer) {
    welt.zimmer = ZIMMER_AM_TAG[tag];
    // Wo eben noch der Karton aufhörte, steht nun eine Zwischenwand. Sie ist dicker als der Rand vorher und klemmte ein, wer
    // dort in einer engen Lücke stand.
    menschenFreistellen(welt);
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
        else if (mittenDrin(welt) && uhr.seit < uhr.dauer + UEBERGANG.nachlauf - 1e-6) return;
        else wechsle(k, aufDemTisch(welt) ? 'tischflucht' : 'ende', uhr.tag);
      } else if (uhr.phase === 'nacht') wechsle(k, 'tag', (uhr.tag + 1) as Tag);
      else wechsle(k, 'ende', uhr.tag);
    },
    handeln: () => false,
    // Für alle gleich: Der Wechsel selbst ist kein Geheimnis. Auf Zehntel, mehr braucht eine Blende nicht.
    sicht: ({ welt }) => ({ alle: { uebergang: Math.round(uebergangRest(welt) * 10) / 10 } }),
  };
};
