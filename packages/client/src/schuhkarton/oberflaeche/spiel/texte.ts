/** Zusammengesetzte Schlüssel an einer Stelle; texte.test.ts hält fest, dass es jeden davon in jeder Sprache gibt. */
import type { GeschenkArt, MoebelArt, WunschArt } from '@brauweg/schuhkarton-kern/typen';

import { t } from '../../../i18n';
import type { Geste } from './Bilder';
import type { Tat } from './knopf';

export const tatName = (x: Tat): string => t(`schuhkarton.spiel.tat.${x}`);
export const gestenName = (x: Geste): string => t(`schuhkarton.spiel.zeichen.${x}`);
export const wunschKurz = (x: WunschArt): string => t(`schuhkarton.spiel.wunsch.${x}`);
export const dingName = (x: MoebelArt): string => t(`schuhkarton.spiel.ding.${x}`);
export const nutzenVon = (x: GeschenkArt): string => t(`schuhkarton.spiel.nutzen.${x}`);
