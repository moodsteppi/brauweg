/**
 * Tischszenerien — der Untergrund, auf dem gespielt wird.
 *
 * Persoenlich wie das Kartenblatt: Jeder am Tisch sieht seine eigene. Sonst
 * muesste einer fuer alle entscheiden, und wer die Karten auf dunklem Grund
 * schlecht sieht, muesste damit leben.
 *
 * Die Kennungen muessen zu src/scenes.ts im Server passen — der prueft sie,
 * kennt aber das Aussehen nicht.
 */

import { t } from './i18n';

export interface Szene {
  readonly id: string;
  readonly name: string;
  /** Ein Satz zur Einordnung, steht unter dem Namen in der Auswahl. */
  readonly hinweis: string;
}

/** Namen als Getter: Die Liste entsteht einmal beim Laden, die Sprache kann danach wechseln. */
export const SZENEN: readonly Szene[] = [
  { id: 'stube', get name() { return t('szene.stube'); }, get hinweis() { return t('szene.stube.hint'); } },
  { id: 'filz-blau', get name() { return t('szene.filz-blau'); }, get hinweis() { return t('szene.filz-blau.hint'); } },
  { id: 'filz-rot', get name() { return t('szene.filz-rot'); }, get hinweis() { return t('szene.filz-rot.hint'); } },
  { id: 'filz-grau', get name() { return t('szene.filz-grau'); }, get hinweis() { return t('szene.filz-grau.hint'); } },
  { id: 'holz-hell', get name() { return t('szene.holz-hell'); }, get hinweis() { return t('szene.holz-hell.hint'); } },
  { id: 'winter', get name() { return t('szene.winter'); }, get hinweis() { return t('szene.winter.hint'); } },
  { id: 'sommer', get name() { return t('szene.sommer'); }, get hinweis() { return t('szene.sommer.hint'); } },
  { id: 'nacht', get name() { return t('szene.nacht'); }, get hinweis() { return t('szene.nacht.hint'); } },
  // Mit dem Zauberer gekommen, aber fuer jedes Spiel waehlbar: Eine Szenerie
  // ist der Untergrund, keine Regel.
  { id: 'zauberturm', get name() { return t('szene.zauberturm'); }, get hinweis() { return t('szene.zauberturm.hint'); } },
  { id: 'sternenwiese', get name() { return t('szene.sternenwiese'); }, get hinweis() { return t('szene.sternenwiese.hint'); } },

  // Zweiter Satz, im Shop zu haben. Was sie kosten, sagt der Server
  // (tischware.ts) — hier steht nur, wie sie heissen.
  { id: 'wirtshaus', get name() { return t('szene.wirtshaus'); }, get hinweis() { return t('szene.wirtshaus.hint'); } },
  { id: 'kaminzimmer', get name() { return t('szene.kaminzimmer'); }, get hinweis() { return t('szene.kaminzimmer.hint'); } },
  { id: 'bibliothek', get name() { return t('szene.bibliothek'); }, get hinweis() { return t('szene.bibliothek.hint'); } },
  { id: 'berghuette', get name() { return t('szene.berghuette'); }, get hinweis() { return t('szene.berghuette.hint'); } },
  { id: 'gartenlaube', get name() { return t('szene.gartenlaube'); }, get hinweis() { return t('szene.gartenlaube.hint'); } },
  { id: 'herbst', get name() { return t('szene.herbst'); }, get hinweis() { return t('szene.herbst.hint'); } },
  { id: 'marmor', get name() { return t('szene.marmor'); }, get hinweis() { return t('szene.marmor.hint'); } },
  { id: 'samt-blau', get name() { return t('szene.samt-blau'); }, get hinweis() { return t('szene.samt-blau.hint'); } },
  { id: 'kapitaen', get name() { return t('szene.kapitaen'); }, get hinweis() { return t('szene.kapitaen.hint'); } },
  { id: 'basar', get name() { return t('szene.basar'); }, get hinweis() { return t('szene.basar.hint'); } },
];

export const STANDARD_SZENE = 'stube';

/** Bild zu einer Szenerie. Unbekanntes faellt auf die Stube zurueck. */
export function szeneBild(id: string | null | undefined): string {
  const gefunden = SZENEN.some((s) => s.id === id);
  return `/hub/szene-${gefunden ? id : STANDARD_SZENE}.webp`;
}
