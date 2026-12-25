import { tf, tn } from '../i18n/einsetzen';
import { zahl } from '../i18n/format';

/**
 * Zahlen fuer die Kartenmanufaktur, immer ohne Kommastellen-Gewimmel:
 *
 *   1.240 · 12 Tsd. · 3,4 Mio. · 34 Mio. · 1,2 Mrd. · 5 Bio. · 1 aa · 7,5 ab
 *
 * Englisch: 1,240 · 12K · 3.4M · 34M · 1.2B · 5T · 1 aa · 7.5 ab.
 *
 * Bis 9.999 steht die ganze Zahl da, bis unter einer Million ganze Tausender,
 * darueber eine Nachkommastelle nur, solange die Zahl einstellig ist. Nach den
 * Billionen kommen Buchstabenpaare wie in Idle-Spielen ueblich — eine Zahl mit
 * dreissig Stellen liest am Handy niemand. Abgerundet wird immer: Es steht nie
 * mehr da, als da ist. Gerechnet wird intern weiter mit double.
 */

/** Woerterbuch-Schluessel ab der Million (Stufe 2); danach Buchstabenpaare, die in jeder Sprache gleich sind. */
const EINHEITEN = ['manufaktur.zahl.million', 'manufaktur.zahl.milliarde', 'manufaktur.zahl.billion'];

function buchstaben(n: number): string {
  // n = 0 → aa, 1 → ab, …, 25 → az, 26 → ba
  const a = 'abcdefghijklmnopqrstuvwxyz';
  return `${a[Math.floor(n / 26) % 26]}${a[n % 26]}`;
}

/** Abrunden mit Toleranz — sonst wird aus 3,4 durch Gleitkomma 3,3999… und daraus 3,3. */
function ab(wert: number, stellen: number): number {
  const f = 10 ** stellen;
  return Math.floor(wert * f + 1e-9) / f;
}

export function kurz(wert: number): string {
  if (!Number.isFinite(wert)) return '∞';
  const vorzeichen = wert < 0 ? '−' : '';
  const betrag = Math.abs(wert);
  if (betrag < 10_000) return vorzeichen + zahl(ab(betrag, 0));
  if (betrag < 1e6) return vorzeichen + tf('manufaktur.zahl.tausend', { n: zahl(ab(betrag / 1000, 0)) });
  const stufe = Math.floor(Math.log10(betrag) / 3 + 1e-12);
  const geteilt = betrag / 1000 ** stufe;
  const n = zahl(ab(geteilt, geteilt < 10 ? 1 : 0), { maximumFractionDigits: 1 });
  const einheit = EINHEITEN[stufe - 2];
  return vorzeichen + (einheit ? tf(einheit, { n }) : `${n} ${buchstaben(stufe - 2 - EINHEITEN.length)}`);
}

/** Sekunden fuer Kennzahlen: „3 s", „1,5 s" unter zehn Sekunden — dort zaehlt das Zehntel. */
export function sekunden(wert: number): string {
  return tf('manufaktur.zeit.sekunden', { n: zahl(ab(wert, wert < 10 ? 1 : 0), { maximumFractionDigits: 1 }) });
}

/**
 * Eine Rate fuer die Hauptzeile im Upgrade-Blatt: unter 100 mit einer
 * Nachkommastelle. Ganzzahlig stand dort „6 → 6", obwohl die Stufe 6,2 auf
 * 6,7 hob — der Ausbau sah nutzlos aus.
 */
export function proSekunde(wert: number): string {
  if (Math.abs(wert) >= 100) return kurz(wert);
  return zahl(ab(wert, 1), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** „3 Std. 12 Min." für die Offline-Meldung. */
export function dauer(sekunden: number): string {
  const std = Math.floor(sekunden / 3600);
  const min = Math.floor((sekunden % 3600) / 60);
  if (std > 0) return min > 0 ? tf('manufaktur.zeit.stundenMinuten', { std, min }) : tf('manufaktur.zeit.stunden', { n: std });
  return tf('manufaktur.zeit.minuten', { n: Math.max(1, min) });
}

/**
 * Welche Zahl `kurz` zeigt, fuer Einzahl oder Mehrzahl: 1,4 Taler stehen als „1" da, also „1 thaler" und nicht
 * „1 thalers". Dieselbe Toleranz wie in `ab`, sonst liefen Zahl und Wort auseinander.
 */
export const gezeigt = (wert: number): number => Math.floor(wert + 1e-9);

/** „1 Taler", „5.700 Taler" — die Zahl gekuerzt wie ueberall, das Wort passend dazu. */
export function talerText(betrag: number): string {
  return tn('manufaktur.taler', gezeigt(betrag), { n: kurz(betrag) });
}
