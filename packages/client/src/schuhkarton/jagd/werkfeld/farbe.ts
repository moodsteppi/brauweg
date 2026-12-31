import type { Farbe } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';

/** Farben für Kabel und Socken. Sie unterscheiden sich auch in der Helligkeit; verlässlich ist aber immer Form oder Muster. */
export const SPIELFARBE: Record<Farbe, string> = { rot: FARBE.terrakotta, blau: '#4f86a8', gelb: '#e8bb4a', gruen: FARBE.blattgruen, lila: FARBE.pflaume };
