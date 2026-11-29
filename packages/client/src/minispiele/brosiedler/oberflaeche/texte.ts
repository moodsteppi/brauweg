/**
 * Brosiedler-Oberfläche: Namen und Meldungen aus Kennungen des Kerns.
 *
 * Der Kern liefert nur Kennungen (`fisch`, `huette`, `kein_ufer` …), nie
 * fertigen Text — sonst spräche das Spiel auf Englisch Deutsch. Die Schlüssel
 * werden hier zusammengesetzt und sind darum für die Textsuche in
 * `schluessel-im-code.test.ts` unsichtbar; `texte.test.ts` hält stattdessen
 * fest, dass es zu jeder Kennung des Katalogs in jeder Sprache einen gibt.
 */

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import type { Dienst, Ereignis, Fruchtbarkeit, GebaeudeId, Grund, Klima, Schiffsart, Stufe, Ware, ZielId } from '../kern';
import type { Sicht } from '../kern';

export const wareName = (w: Ware): string => t(`brosiedler.ware.${w}`);
export const gebaeudeName = (g: GebaeudeId): string => t(`brosiedler.geb.${g}`);
export const stufeName = (s: Stufe): string => t(`brosiedler.stufe.${s}`);
export const dienstName = (d: Dienst): string => t(`brosiedler.dienst.${d}`);
export const schiffName = (s: Schiffsart): string => t(`brosiedler.schiff.${s}`);
export const klimaName = (k: Klima): string => t(`brosiedler.klima.${k}`);
export const fruchtName = (f: Fruchtbarkeit): string => t(`brosiedler.frucht.${f}`);
export const zielName = (z: ZielId): string => t(`brosiedler.ziel.${z}`);
export const grundText = (g: Grund): string => t(`brosiedler.grund.${g}`);

/** Wie ernst eine Meldung ist — bestimmt Farbe und wie lange der Hinweis steht. */
export type Ton = 'gut' | 'neutral' | 'schlecht';

export const TON: Record<Ereignis['art'], Ton> = {
  haus_aufgestiegen: 'gut',
  stufe_erreicht: 'gut',
  ziel_erreicht: 'gut',
  mangel: 'schlecht',
  schiff_fertig: 'gut',
  insel_gegruendet: 'gut',
  insel_erobert: 'gut',
  insel_verloren: 'schlecht',
  kontor_beschossen: 'schlecht',
  piraten_gesichtet: 'schlecht',
  piraten_ueberfall: 'schlecht',
  schiff_versenkt: 'neutral',
  aufstieg_wartet_platz: 'neutral',
  haendler_besuch: 'neutral',
};

export function ereignisTon(e: Ereignis): Ton {
  return TON[e.art] ?? 'neutral';
}

/**
 * Text einer Meldung. Die Daten tragen Ids (Insel, Schiff, Ziel); die Namen
 * dazu stehen in der Sicht. Fehlt etwas (Schiff schon versenkt), steht der
 * Name der Art da statt einer Zahl.
 */
export function ereignisText(e: Ereignis, sicht: Pick<Sicht, 'inseln' | 'schiffe'>): string {
  const d = e.daten;
  const insel = typeof d.insel === 'number' ? (sicht.inseln[d.insel]?.name ?? '') : '';
  const schiffAusSicht = typeof d.schiff === 'number' ? sicht.schiffe.find((s) => s.id === d.schiff) : undefined;
  const schiff = schiffAusSicht?.name || (typeof d.art === 'string' ? schiffName(d.art as Schiffsart) : schiffName('handelsschiff'));
  const werte: Record<string, string> = {};
  // Zahlen aus den Daten (gekauft, verkauft, taler …) gehen unverändert in den Text.
  for (const [k, v] of Object.entries(d)) if (typeof v === 'number') werte[k] = String(v);
  Object.assign(werte, {
    insel,
    schiff,
    stufe: typeof d.stufe === 'string' ? stufeName(d.stufe as Stufe) : '',
    ware: typeof d.ware === 'string' ? wareName(d.ware as Ware) : '',
    ziel: typeof d.ziel === 'string' ? zielName(d.ziel as ZielId) : '',
  });
  return tf(`brosiedler.ereignis.${e.art}`, werte);
}
