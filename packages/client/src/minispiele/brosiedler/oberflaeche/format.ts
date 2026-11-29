/**
 * Brosiedler-Oberfläche: Zahlen und Zeiten.
 *
 * Eigene kleine Helfer statt `toFixed` in jedem Bildschirm: Die Kopfleiste,
 * die Tafeln und das Startmenü zeigen dieselben Größen (Taler, Bilanz,
 * Spielzeit), und wenn eine davon anders rundet als die andere, sieht der
 * Spieler zwei Wahrheiten. Zahlen gehen durch `zahl()` der Plattform, damit
 * Englisch „1,234“ und Deutsch „1.234“ liest.
 */

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { zahl } from '../../../i18n/format';

/** Ganze Menge, abgerundet — „3,7 Fisch“ gibt es im Lager nicht zu sehen. */
export function menge(n: number): string {
  return zahl(Math.max(0, Math.floor(n + 1e-9)));
}

/** Taler: ganz, abgerundet, mit Tausendertrenner. */
export function taler(n: number): string {
  return zahl(Math.floor(n + 1e-9));
}

/**
 * Bilanz je Minute mit Vorzeichen. Unter 10 mit einer Nachkommastelle: Eine
 * Hütte bringt 6 Taler, ein Holzfäller kostet 1 — „+0“ statt „+0,5“ hieße,
 * der Bau habe nichts geändert.
 */
export function bilanz(n: number): string {
  const betrag = Math.abs(n);
  // Erst runden, dann Nachkommastelle und Vorzeichen aus dem gerundeten Wert: Vorher galten 0,05
  // weder als null noch als Kommazahl, und heraus kam „+0“.
  const gerundet = betrag < 10 ? Math.round(betrag * 10) / 10 : Math.round(betrag);
  if (!(gerundet > 0)) return '±0';
  const text = zahl(gerundet, { maximumFractionDigits: gerundet < 10 ? 1 : 0, minimumFractionDigits: 0 });
  // Echtes Minuszeichen statt Bindestrich: Es ist so breit wie das Plus, die Zahl springt nicht.
  return `${n > 0 ? '+' : '−'}${text}`;
}

/** Je Minute, z. B. „+12/min“. */
export function jeMinute(n: number): string {
  return tf('brosiedler.jeMinute', { wert: bilanz(n) });
}

/** Anteil 0–1 als ganze Prozent. */
export function prozent(anteil: number): string {
  return zahl(Math.max(0, Math.min(1, anteil)), { style: 'percent', maximumFractionDigits: 0 });
}

/**
 * Eine Dauer in Sekunden, so grob wie nötig: „45 s“, „12 min“, „2 h 5 min“,
 * „3 T 4 h“. Mehr als zwei Einheiten liest am Handy niemand.
 */
export function dauer(sekunden: number): string {
  const s = Math.max(0, Math.floor(sekunden));
  if (s < 60) return tf('brosiedler.dauer.s', { s });
  const m = Math.floor(s / 60);
  if (m < 60) return tf('brosiedler.dauer.m', { m });
  const h = Math.floor(m / 60);
  if (h < 24) {
    const rest = m % 60;
    return rest ? tf('brosiedler.dauer.hm', { h, m: rest }) : tf('brosiedler.dauer.h', { h });
  }
  return tf('brosiedler.dauer.tage', { d: Math.floor(h / 24), h: h % 24 });
}

/** „gerade eben“ oder „vor 3 h 10 min“, aus zwei Zeitpunkten in Millisekunden. */
export function vorWann(damals: number, jetzt: number): string {
  const s = (jetzt - damals) / 1000;
  if (!Number.isFinite(s) || s < 60) return t('brosiedler.wann.eben');
  return tf('brosiedler.wann.vor', { dauer: dauer(s) });
}
