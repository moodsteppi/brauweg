import { type FaehigkeitArt, type ManufakturStand, type Rang, type StationArt, type Ziel, MAX_MANUFAKTUR, MAX_PRESSEN, wirkMs, wirkung } from '@brauweg/manufaktur-kern';

import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { zahl } from '../i18n/format';

/*
 * Alles hier sind Funktionen, keine Tabellen: Eine Konstante mit fertigem Text
 * entstuende einmal beim Laden des Moduls und bliebe nach einem Sprachwechsel
 * in der alten Sprache stehen.
 */

/** Je Presse eine Kartenart — tiefer heisst wertvoller (Spielentwurf). */
export function kartenart(index: number): string {
  return index < MAX_PRESSEN ? t(`manufaktur.karte.${index}`) : '';
}

/** Die fuenf Standorte, in dieser Reihenfolge bezogen (Umzug). */
export function manufakturName(nummer: number): string {
  return nummer <= MAX_MANUFAKTUR ? t(`manufaktur.ort.${nummer}`) : tf('manufaktur.ort.weiterer', { n: nummer });
}

/** Name einer Station fuer Blaetter und Vorlesegeraete. */
export function stationName(ziel: Ziel): string {
  if (ziel.art === 'presse') return tf('manufaktur.station.presse', { n: ziel.index + 1, karte: kartenart(ziel.index) });
  return t(`manufaktur.station.${ziel.art}`);
}

/** In einer Aufzaehlung bricht die Zeile nur zwischen den Namen um, nicht mitten in „Presse 4 · Canasta". */
export const zusammen = (name: string): string => name.replaceAll(' ', '\u00a0');

/** Name einer Station ohne die Kartenart — fuer die Knoepfe in der Welt. */
export function stationKurz(ziel: Ziel): string {
  return ziel.art === 'presse' ? tf('manufaktur.station.presse.kurz', { n: ziel.index + 1 }) : t(`manufaktur.station.${ziel.art}`);
}

/** Sprachfeste Kennung, z. B. als React-Schluessel: Am Namen haengend baute ein Sprachwechsel die Abschnitte neu auf. */
export function stationKennung(ziel: Ziel): string {
  return ziel.art === 'presse' ? `presse-${ziel.index}` : ziel.art;
}

/** Raenge, wie sie im Blatt stehen. */
export function rangName(rang: Rang): string {
  return t(`manufaktur.rang.${rang}`);
}

/** Der Satz zu einem Ziel der Kette. Der Kern beschreibt sie auf Deutsch, zugeordnet wird ueber die Kennung. */
export function zielText(kennung: string): string {
  return t(`manufaktur.ziel.${kennung}`);
}

/** „A" oder „A und B" — mehr als zwei Stationen kommen hier nie zusammen. */
export function aufzaehlung(namen: string[]): string {
  return namen.length === 2 ? tf('manufaktur.und', { a: namen[0]!, b: namen[1]! }) : namen.join(', ');
}

/**
 * Was die Faehigkeit tut, in einem Satz: „Tempo ×5 für 3 min". Die Zahlen
 * kommen aus dem Kern (WIRKUNG, RAENGE) — hier steht nur die Wortwahl.
 */
export function faehigkeitText(stand: ManufakturStand, station: StationArt, rang: Rang, art: FaehigkeitArt): string {
  const w = wirkung(station, rang, art);
  // Mit dem Werkstattbuch (Erfahrene Meister) krumme Minuten — eine Nachkommastelle genuegt.
  const dauer = tf('manufaktur.faehigkeit.dauer', { n: zahl(Math.round((wirkMs(stand, rang) / 60_000) * 10) / 10, { maximumFractionDigits: 1 }) });
  if (art === 'rabatt') return tf('manufaktur.faehigkeit.rabatt', { n: Math.round(w * 100), dauer });
  return tf('manufaktur.faehigkeit', { was: t(`manufaktur.faehigkeit.${art}.${station}`), w, dauer });
}
