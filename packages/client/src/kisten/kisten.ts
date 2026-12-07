/**
 * Kisten im Client — was mehrere Bildschirme gleich zeigen müssen.
 *
 * Bilder, Namen und die Weiche „neu oder alt". Gerechnet wird hier nichts:
 * Chancen, Preise, Restzeiten und Teile-Stände kommen fertig vom Server
 * (`GET /api/kisten`). Wer hier eine Zahl ausrechnen will, braucht stattdessen
 * ein Feld in der Übersicht (CLAUDE.md: „Was das Modul weiß, schreibt der
 * Client nicht ab").
 */

import { api, type AktiverBoost, type BoostArt, type KistenArt, type TeilStufe } from '../api';
import { emoteBild, emoteMit } from '../emotes';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { portraitVon } from '../startseite/lobby';
import { figurVonSkin } from '../spind/skin';
import { imUmfang } from '../umfang';

/**
 * Zeigt der Client die neuen Kisten?
 *
 * Nur mit Umfang `kisten` (wie beim Shop), und `?kisten=alt` holt den alten
 * Bildschirm zurück — so steht es im Kisten-Rework: „Das Alte bleibt bis zum
 * Update unter `?kisten=alt` erreichbar." Ohne diese Weiche gäbe es auf staging
 * keinen Vergleich mehr, sobald der Umfang dort an ist.
 */
export function kistenNeu(suche: string = typeof location === 'undefined' ? '' : location.search): boolean {
  return imUmfang('kisten') && new URLSearchParams(suche).get('kisten') !== 'alt';
}

/**
 * Bild einer geschlossenen Kiste. Holz, Silber, Gold und Diamant bleiben die
 * Truhen von heute (Robin, 07.12.2026: nicht neu malen); neu gemalt ist nur
 * die Tageskiste.
 */
export function kistenBild(art: KistenArt): string {
  return art === 'tag' ? '/kisten/kiste-tag.webp' : `/hub/truhe-${art}.webp`;
}

/** Die offene Kiste — die alten Truhen haben ihr Offen-Bild unter `/truhe/`. */
export function kisteOffenBild(art: KistenArt): string {
  return art === 'tag' ? '/kisten/kiste-tag-offen.webp' : `/truhe/truhe-${art}-offen.webp`;
}

export function kistenName(art: KistenArt): string {
  return t(`kisten.art.${art}`);
}

export const teilBild = (stufe: TeilStufe, art: 'skin' | 'emote' = 'skin'): string =>
  art === 'emote' ? '/kisten/teil-emote.webp' : `/kisten/teil-${stufe}.webp`;
export const jokerBild = (stufe: TeilStufe): string => `/kisten/joker-${stufe}.webp`;
export const boostBild = (art: BoostArt): string => `/kisten/boost-${art}.webp`;
export const boostName = (art: BoostArt): string => t(`kisten.boost.${art}.name`);
export const boostText = (art: BoostArt): string => t(`kisten.boost.${art}.text`);

/** Reihenfolge im Boost-Fach: erst die beiden, die überall wirken, dann je Spiel. */
export const BOOST_REIHE: readonly BoostArt[] = [
  'xp',
  'muenzen',
  'manufaktur-schub',
  'manufaktur-ertrag',
  'siedler-eile',
  'startschild',
  'zweites-leben',
];

/**
 * Name eines Sammelstücks (Skin oder Emote) aus seiner Katalogkennung.
 * Skins heißen `skin-…` und stehen im Wörterbuch als `kosmetik.skin-…`;
 * Emotes heißen `emote-…` und tragen ihren Namen in `emotes.ts`.
 */
export function sammelName(id: string): string {
  if (id.startsWith('emote-')) return emoteMit(id.slice('emote-'.length))?.name ?? id;
  return t(`kosmetik.${id}`);
}

/** Bild eines Sammelstücks: Porträt des Skins bzw. das Emote-Gesicht. */
export function sammelBild(id: string): string {
  if (id.startsWith('emote-')) return emoteBild(id.slice('emote-'.length));
  return portraitVon(figurVonSkin(id));
}

/** Restzeit wie am Regal: „2 Std 41" bzw. „41 Min", ab einer Minute aufwärts gerundet. */
export function restText(ms: number): string {
  const min = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(min / 60);
  if (h === 0) return tf('kisten.zeit.minuten', { m: min });
  // „6 Std 0" liest sich wie ein abgeschnittener Text — volle Stunden ohne Rest.
  return min % 60 === 0 ? tf('kisten.zeit.volleStunden', { h }) : tf('kisten.zeit.stunden', { h, m: min % 60 });
}

/** Eine Anfrage-Kennung je Kauf (Wiederholungsschutz am Server). */
export function neueAnfrage(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // Ältere WebViews ohne randomUUID: RFC-4122-Form aus Zufallsbytes.
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Prozent für die Chancen-Anzeige: „8 %", „0,5 %". */
export function prozent(anteil: number): string {
  const p = Math.round(anteil * 1000) / 10;
  return `${String(p).replace('.', t('kisten.komma'))} %`;
}

/**
 * Wie viele Kisten bzw. Truhen bereitliegen — die Zahl an Aufgaben-Pille und
 * Start-Punkt. Mit neuen Kisten zählt der Server sie selbst (`bereit.kisten`:
 * fertige im Regal, Tageskiste, Stufenkisten); ohne bleibt es die alte Zahl.
 */
export function bereiteTruhen(bereit: { truhen: number; kisten?: number }): number {
  return kistenNeu() && bereit.kisten !== undefined ? bereit.kisten : bereit.truhen;
}

/**
 * Was an Boosts gerade wirkt — für die Spiele, die selbst etwas anwenden
 * (Startschild im Runner, Siedler-Eile). Ohne Kisten oder ohne Verbindung
 * eine leere Liste: Dann läuft das Spiel einfach ohne Boost.
 */
export async function wirkendeBoosts(): Promise<AktiverBoost[]> {
  if (!kistenNeu()) return [];
  try {
    return (await api.kisten()).aktiv ?? [];
  } catch {
    return [];
  }
}
