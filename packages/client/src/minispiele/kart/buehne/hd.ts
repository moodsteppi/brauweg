/**
 * HD-Fassungen der Kart-Modelle für die PC-Stufe „ultra“ (Robin, 06.12.2026:
 * „am PC geht mehr“, `qualitaet.ts`).
 *
 * Die Handy-Fassungen sind aus den Tripo-Rohmodellen auf 5–8k Dreiecke und
 * 1024er-Texturen gekürzt. Die HD-Fassung `<name>_hd.glb` liegt daneben: das
 * Rohmodell fast ungekürzt (~19k Dreiecke) mit 2048er-Texturen, gedreht und
 * genormt wie die Handy-Fassung (`entwuerfe/kartrennen/tripo/skripte/hd.py`
 * sucht die Drehung selbst, indem es beide übereinanderlegt).
 *
 * Nur ultra lädt sie, dann statt der Handy-Fassung — das Handy lädt kein Byte mehr.
 */

import type { Object3D } from 'three';

import { QUALITAET } from './qualitaet';

/** Burghof-Ring (`public/kart/modelle`): Modelle mit HD-Fassung. */
export const HD_BURGHOF: ReadonlySet<string> = new Set<string>([
  'baeckerei', 'ballon', 'banner', 'bergfried', 'blumen', 'boot', 'brunnen', 'eiche', 'faesser', 'fass', 'gildehaus', 'haus_blau', 'haus_hoch', 'haus_klein', 'heu', 'kapelle', 'karren', 'kisten', 'laterne', 'muehle', 'pavillon', 'sonnenblumen', 'stand', 'tanne', 'taverne', 'torhaus', 'tribuene', 'turm', 'vogelscheuche', 'wachturm', 'wegweiser', 'ziehbrunnen',
]);

/** Wolkeninsel (`public/kart/wolke/modelle`): Modelle mit HD-Fassung. */
export const HD_WOLKE: ReadonlySet<string> = new Set<string>([
  'banner', 'brueckenhaus', 'brunnen', 'burgmauer', 'burgturm', 'eckhaus', 'haus_breit', 'haus_laden', 'haus_schmal', 'haus_turm', 'heckenbogen', 'insel_baum', 'insel_haus', 'insel_platte', 'kanone', 'kronleuchter', 'laterne', 'luftschiff', 'marktstand', 'muehle', 'ritter', 'ruinenbogen', 'ruinensaeule', 'ruinenwand', 'saeule', 'terrasse', 'thron', 'torhaus', 'urne', 'wimpelmast', 'wolkenburg',
]);

/** Piratenbucht (`public/kart/bucht/modelle`): die neu erzeugten Modelle, alle mit HD-Fassung. */
export const HD_BUCHT: ReadonlySet<string> = new Set<string>(['schaedel', 'hoehlengang', 'hafentor', 'galeone', 'haus_breit', 'haus_schmal', 'taverne', 'ausguckhaus', 'reihe_a', 'reihe_b', 'brandmauer', 'eckhaus']);

/** Wunschliste für useModelle: in ultra `<name>_hd` statt `<name>`, wo es eine HD-Fassung gibt. */
export function hdWuensche(namen: readonly string[], hd: ReadonlySet<string>): { modell: string; ersatz: string }[] {
  return namen.map((modell) => ({ modell: QUALITAET.hd && hd.has(modell) ? `${modell}_hd` : modell, ersatz: '' }));
}

/** Geladene Modelle wieder unter ihrem Namen, damit Plan und Aufstellung nichts von HD wissen müssen. */
export function ohneHd(modelle: Record<string, Object3D>): Record<string, Object3D> {
  const out: Record<string, Object3D> = {};
  for (const [name, m] of Object.entries(modelle)) out[name.endsWith('_hd') ? name.slice(0, -3) : name] = m;
  return out;
}
