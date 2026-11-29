/**
 * Brosiedler-Kern: Meilensteine.
 *
 * Endlos-Siedlung ohne festes Ende (Plan, Abschnitt 1): Die Ziele geben
 * trotzdem eine Richtung. Geprüft wird alle zehn Takte — genauer muss eine
 * Meldung „50 Bürger“ nicht sein, und so kostet es nichts.
 */

import type { ZielId } from './katalog';
import { STUFEN, STUFENWERTE, ZIELE } from './katalog';
import { melde } from './abgeleitet';
import type { Spielstand } from './typen';

export interface Kennzahlen {
  bewohner: number;
  jeStufe: number[];
  haeuser: number;
  inseln: number;
  routen: number;
}

export function kennzahlen(stand: Spielstand, sp: number): Kennzahlen {
  const jeStufe = [0, 0, 0, 0];
  let haeuser = 0;
  for (const g of stand.gebaeude) {
    if (g.besitzer !== sp || !g.haus) continue;
    haeuser += 1;
    jeStufe[STUFEN.indexOf(g.haus.stufe)] += STUFENWERTE[g.haus.stufe].bewohner;
  }
  return {
    bewohner: jeStufe.reduce((a, b) => a + b, 0),
    jeStufe,
    haeuser,
    inseln: stand.inseln.filter((i) => i.besitzer === sp).length,
    routen: stand.schiffe.filter((s) => s.besitzer === sp && s.route).length,
  };
}

function erfuellt(stand: Spielstand, sp: number, id: ZielId, kz: Kennzahlen): boolean {
  const s = stand.spieler[sp];
  switch (id) {
    case 'erste_huette':
      return kz.haeuser > 0;
    case 'bewohner_50':
      return kz.bewohner >= 50;
    case 'erste_buerger':
      return kz.jeStufe[1] > 0;
    case 'buerger_50':
      return kz.jeStufe[1] >= 50;
    case 'zweite_insel':
      return kz.inseln >= 2;
    case 'erste_route':
      return kz.routen > 0;
    case 'bewohner_200':
      return kz.bewohner >= 200;
    case 'erste_kaufleute':
      return kz.jeStufe[2] > 0;
    case 'drei_inseln':
      return kz.inseln >= 3;
    case 'bewohner_500':
      return kz.bewohner >= 500;
    case 'erster_adel':
      return kz.jeStufe[3] > 0;
    case 'taler_10000':
      return s.taler >= 10000;
    case 'bewohner_1000':
      return kz.bewohner >= 1000;
    case 'erste_eroberung':
      return s.eroberungen > 0;
    case 'piraten_versenkt':
      return s.piratenVersenkt > 0;
  }
}

export function zieleTakt(stand: Spielstand): void {
  for (const s of stand.spieler) {
    const kz = kennzahlen(stand, s.id);
    for (const z of ZIELE) {
      if (s.ziele[z.id] !== undefined) continue;
      if (!erfuellt(stand, s.id, z.id, kz)) continue;
      s.ziele[z.id] = stand.takt;
      melde(stand, s.id, 'ziel_erreicht', { ziel: z.id });
    }
  }
}
