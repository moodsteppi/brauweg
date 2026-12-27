import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';

/** „Fr 1.1." aus JJJJ-MM-TT — in UTC gerechnet, damit die Zeitzone des Geräts den Tag nicht verschiebt. */
export function cupDatum(tag: string): string {
  const [j, m, d] = tag.split('-').map(Number) as [number, number, number];
  const wt = new Date(Date.UTC(j, m - 1, d)).getUTCDay();
  return tf('cup.datum', { wt: t(`cup.tag.${wt}`), d, m });
}

/**
 * Der Cup-Tag jetzt als JJJJ-MM-TT — nach Berliner Uhr wie am Server (`berlinerTag`), egal wo das Gerät steht.
 * Aus Einzelteilen gesetzt: `en-CA` schreibt je nach Browser JJJJ-MM-TT oder M/D/JJJJ (Chromium 110,
 * Firefox 110/111), und dann wiche der Tag immer ab und der Reiter lüde jede Minute.
 */
export function berlinerTag(jetzt: Date = new Date()): string {
  const teile = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(jetzt);
  const teil = (art: 'year' | 'month' | 'day'): string => (teile.find((x) => x.type === art)?.value ?? '').padStart(2, '0');
  return `${teil('year')}-${teil('month')}-${teil('day')}`;
}
