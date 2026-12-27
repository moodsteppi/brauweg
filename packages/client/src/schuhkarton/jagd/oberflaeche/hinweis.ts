/**
 * Der eine Hinweis, der gerade gilt. Es gibt nie zwei: Was dringender ist, steht weiter oben und verdrängt den Rest. Meistens
 * steht hier nichts, denn was man sieht, muss niemand lesen.
 *
 * Solange das Alien weg ist, sagt er nichts über die Zeit. Wie lange es noch dauert, weiß das Gerät nicht, und so zu tun, als
 * wüsste es das, brächte jemanden an einen Ausgang, wenn die Hand schon wieder da ist.
 */
import { raumBei } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { MenschSicht, PflichtStufe, Phase, Sicht, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { inDerHand, schluesselFehlen, wirdAngehoben, type Tat } from './tun';

/** ruf: Es passiert gleich etwas. gross: jetzt handeln, kurz und riesig. warnung: du bist in Gefahr. ruhig: alles andere. */
export type Ton = 'ruf' | 'gross' | 'warnung' | 'ruhig';
export interface Hinweis {
  /** Anhang an schuhkarton.jagd.hinweis. */
  text: string;
  ton: Ton;
  n?: number;
  /** Nur beim Alien: das Bild zum Ruf. */
  spiel?: SpielArt;
}
/** Seit wann etwas gilt, in Spielzeit. Merkt sich das Gerät, siehe merke() in lage.ts. */
export interface Seit {
  stufe: PflichtStufe | null; stufeSeit: number; phase: Phase; phaseSeit: number;
  /** Alle Schlüssel sind beisammen; null = noch nicht. */
  schluesselSeit: number | null;
  /** Zeit der letzten Sicht: Springt sie zurück, hat eine neue Runde begonnen. */
  zuletzt: number;
}

/** So lange stehen die kurzen Hinweise (Sekunden). */
export const KURZ = { istWeg: 2.5, endspurt: 4, ziel: 6 } as const;
/** Hebt oder pustet die Hand so nah etwas weg, ist es das eigene Versteck. */
const MEIN_VERSTECK = 2.4;

const ruhig = (text: string, n?: number): Hinweis => (n === undefined ? { text, ton: 'ruhig' } : { text, ton: 'ruhig', n });
export const imStartraum = (f: MenschSicht): boolean => raumBei(f.x, f.z) === 'start';

export function hinweisMensch(sicht: Sicht, ich: MenschSicht | null, tat: Tat | null, seit: Seit): Hinweis | null {
  if (sicht.ergebnis || sicht.uhr.phase === 'ende') return null;
  const { zeit, alien } = sicht, stufe = alien.pflicht?.stufe ?? null;
  if (!ich || !tat) return ruhig(sicht.stand.some((s) => s.lage !== 'frei') ? 'freiWarten' : 'frei');
  if (inDerHand(sicht, ich.id)) return { text: 'inHand', ton: 'warnung' };

  const { geste, hand } = alien;
  if ((geste === 'heben' || geste === 'wehen') && ich.imGlas === null && Math.hypot(ich.x - hand.x, ich.z - hand.z) < MEIN_VERSTECK) return { text: 'aufgedeckt', ton: 'warnung' };
  if (stufe === 'kommt') return { text: 'kommt', ton: 'gross' };
  if (stufe === 'geht' || (stufe === 'weg' && zeit - seit.stufeSeit < KURZ.istWeg)) return { text: 'istWeg', ton: 'gross' };
  if (stufe === 'ruf') return { text: 'gleichWeg', ton: 'ruf' };

  if (ich.imGlas !== null) {
    if (tat.art === 'helfen') return ruhig('wirdBefreit');
    // Mehr Tippen bringt nichts, aber draußen hebt noch jemand an: Dann zählt nicht die Uhr des Glases.
    const glas = sicht.glaeser.find((g) => g.nr === ich.imGlas);
    if (glas && wirdAngehoben(sicht, glas)) return ruhig('hilfeDa');
    const um = sicht.zusatz.glas?.offenUm, offen = Array.isArray(um) ? um[ich.imGlas] : null;
    return typeof offen === 'number' ? ruhig('imGlas', Math.max(1, Math.ceil(offen - zeit))) : null;
  }
  // Über das Knacken selbst sagt die Karte alles.
  if (tat.laeuft) return null;
  if (seit.phase === 'endspurt' && zeit - seit.phaseSeit < KURZ.endspurt) return { text: 'endspurt', ton: 'ruf' };
  const { da, noetig } = sicht.schluessel, fehlen = Math.max(0, noetig - da);
  if (seit.schluesselSeit !== null && zeit - seit.schluesselSeit < KURZ.ziel) return { text: 'alleSchluessel', ton: 'ruf' };
  if (schluesselFehlen(sicht, ich)) return ruhig(fehlen === 1 ? 'fehltEiner' : 'fehlen', fehlen);
  if (da === 0 && zeit < KURZ.istWeg + KURZ.ziel) return ruhig('sucht', noetig);
  return null;
}

export function hinweisAlien(sicht: Sicht, seit: Seit): Hinweis | null {
  if (sicht.ergebnis || sicht.uhr.phase === 'ende') return null;
  const { zeit, alien } = sicht, p = alien.pflicht;
  // Ab hier gehört der Schirm dem Minispiel.
  if (p && (p.stufe === 'geht' || p.stufe === 'weg')) return null;
  if (p?.stufe === 'kommt') return { text: 'zurueck', ton: 'ruf' };
  if (p) return { text: p.spiel, ton: 'ruf', spiel: p.spiel };
  if (alien.traegt) return ruhig('insGlas');
  if (alien.haelt) return ruhig('abstellen');
  if (seit.phase === 'endspurt' && zeit - seit.phaseSeit < KURZ.endspurt) return { text: 'endspurtAlien', ton: 'ruf' };
  return null;
}
