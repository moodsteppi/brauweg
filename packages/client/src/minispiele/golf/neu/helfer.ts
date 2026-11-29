/**
 * Kleine Helfer der Oberfläche von „Golf neu", die mehrere Bausteine teilen:
 * wie ein Sitz heißt, wie ein Link geteilt wird, was im Browser gemerkt ist.
 * Ohne React, damit Tests sie ohne Bildschirm prüfen können.
 */

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';

/** Was die Bausteine von einem Sitz wissen müssen — schmaler als `SeatInfo`. */
export interface Sitzzeile {
  seat: number;
  displayName: string | null;
  accountId: string | null;
  avatarUrl: string | null;
  isBot: boolean;
  farbe?: number | null;
  gast?: boolean;
}

/**
 * Wie ein Sitz heißt — an EINER Stelle, damit Kopfband, Scorekarte, Fähnchen
 * und Abschluss denselben Namen zeigen.
 *
 * Bots ohne Namen werden durchgezählt („Bot 1", „Bot 2"), in der Reihenfolge
 * ihrer Sitze: Drei Schilder mit demselben „Bot" sagen nicht, wer wer ist
 * (dieselbe Lehre wie bei Tafelrunde, 27.11.2026).
 */
export function sitzName(sitze: readonly Sitzzeile[], sitz: number): string {
  const zeile = sitze.find((s) => s.seat === sitz);
  if (zeile?.displayName) return zeile.displayName;
  if (zeile?.isBot) {
    const bots = sitze.filter((s) => s.isBot && !s.displayName).sort((a, b) => a.seat - b.seat);
    const nr = bots.findIndex((s) => s.seat === sitz);
    return nr >= 0 && bots.length > 1 ? tf('golf.neu.sitz.bot', { n: nr + 1 }) : t('golf.lobby.bot');
  }
  return tf('golf.ergebnis.spieler', { n: sitz + 1 });
}

/** Die Namen aller Sitze einer Partie, nach Sitznummer. */
export function sitzNamen(sitze: readonly Sitzzeile[], anzahl: number): string[] {
  return Array.from({ length: anzahl }, (_, sitz) => sitzName(sitze, sitz));
}

/**
 * Einen Link teilen — über das Teilen-Blatt des Geräts, sonst in die
 * Zwischenablage. Gibt zurück, was passiert ist, damit der Knopf es sagen
 * kann.
 *
 * Dieselbe Abfolge wie im Wartesaal von Tafelrunde neu (`teileLink` dort).
 * Hier noch einmal, weil ein Import von dort den ganzen Tafelrunde-Tisch in
 * das Golf-Paket zöge.
 */
export async function teileLink(url: string, titel: string): Promise<'geteilt' | 'kopiert' | 'nichts'> {
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (typeof nav.share === 'function') {
    try {
      await nav.share({ title: titel, url });
      return 'geteilt';
    } catch (err) {
      // Abgebrochen heißt: Der Nutzer wollte nicht. Dann auch nicht kopieren.
      if (err instanceof DOMException && err.name === 'AbortError') return 'nichts';
    }
  }
  try {
    await navigator.clipboard?.writeText(url);
    return navigator.clipboard ? 'kopiert' : 'nichts';
  } catch {
    return 'nichts';
  }
}

/** Eine gemerkte Zahl aus dem Browser. Gesperrte Seitendaten sind kein Fehler, nur leer. */
export function gemerkteZahl(schluessel: string, vorgabe: number, min: number, max: number): number {
  try {
    const roh = localStorage.getItem(schluessel);
    if (roh === null) return vorgabe;
    const wert = Number(roh);
    if (!Number.isFinite(wert) || wert < min || wert > max) return vorgabe;
    return Math.round(wert);
  } catch {
    return vorgabe;
  }
}

export function gemerkterText<T extends string>(schluessel: string, erlaubt: readonly T[], vorgabe: T): T {
  try {
    const roh = localStorage.getItem(schluessel);
    return erlaubt.includes(roh as T) ? (roh as T) : vorgabe;
  } catch {
    return vorgabe;
  }
}

export function merke(schluessel: string, wert: string | number): void {
  try {
    localStorage.setItem(schluessel, String(wert));
  } catch {
    /* Privates Fenster. Die Wahl gilt trotzdem — nur eben nicht morgen. */
  }
}
