/**
 * Der eine Hinweis, der gerade gilt. Es gibt nie zwei: Was dringender ist, steht weiter oben und verdrängt den Rest.
 *
 * Solange das Alien weg ist, steht hier nichts über die Zeit. Wie lange es noch dauert, weiß das Gerät nicht, und so zu tun,
 * als wüsste es das, brächte jemanden auf den Rand, wenn die Hand schon wieder da ist.
 */
import type { MenschSicht, PflichtStufe, Phase, Sicht, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { inDerHand, type Geist, type Tat } from './tun';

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
/** Seit wann die Stufe und die Phase gelten, in Spielzeit. Merkt sich das Gerät, siehe merke() in lage.ts. */
export interface Seit { stufe: PflichtStufe | null; stufeSeit: number; phase: Phase; phaseSeit: number }

/** So lange stehen die beiden kurzen Hinweise (Sekunden). */
export const KURZ = { istWeg: 2.5, endspurt: 4 } as const;

const ruhig = (text: string, n?: number): Hinweis => (n === undefined ? { text, ton: 'ruhig' } : { text, ton: 'ruhig', n });

export function hinweisMensch(sicht: Sicht, ich: MenschSicht | null, tat: Tat | null, geist: Geist | null, seit: Seit): Hinweis | null {
  if (sicht.ergebnis || sicht.uhr.phase === 'ende') return null;
  const { zeit, alien } = sicht, stufe = alien.pflicht?.stufe ?? null;
  if (!ich || !tat) return ruhig('frei');
  if (inDerHand(sicht, ich.id)) return { text: 'inHand', ton: 'warnung' };
  if (alien.schuettelt && ich.imGlas === null) return { text: alien.schuettelt.stufe === 'ankuendigung' ? 'schuettelnGleich' : 'schuettelt', ton: 'warnung' };

  if (stufe === 'kommt') return { text: 'kommt', ton: 'gross' };
  if (stufe === 'geht' || (stufe === 'weg' && zeit - seit.stufeSeit < KURZ.istWeg)) return { text: 'istWeg', ton: 'gross' };
  if (stufe === 'ruf') return { text: 'gleichWeg', ton: 'ruf' };

  if (ich.imGlas !== null) {
    const endgueltig = sicht.stand.find((s) => s.id === ich.id)?.lage === 'endgueltig';
    // Auch wer selbst drinbleibt, macht das Glas für die anderen mit Tippen schneller auf.
    if (tat.art === 'helfen') return ruhig(endgueltig ? 'hilfMit' : 'wirdBefreit');
    // Der Satz spricht vom dritten Fang, also von GLASWERTE.leben.
    if (endgueltig) return ruhig('endgueltig');
    // Mehr Tippen bringt nichts, aber draußen hält noch jemand: Dann zählt nicht die Uhr des Glases.
    if ((sicht.glaeser.find((g) => g.nr === ich.imGlas)?.fortschritt ?? 0) > 0) return ruhig('hilfeDa');
    const um = sicht.zusatz.glas?.offenUm, offen = Array.isArray(um) ? um[ich.imGlas] : null;
    return typeof offen === 'number' ? ruhig('imGlas', Math.max(1, Math.ceil(offen - zeit))) : null;
  }
  if (tat.art === 'aussteigen') return ruhig('amRand');
  if (geist) return ruhig(geist.passt ? 'platzSuchen' : 'passtNicht');
  if (seit.phase === 'endspurt' && zeit - seit.phaseSeit < KURZ.endspurt) return { text: 'endspurt', ton: 'ruf' };
  return null;
}

export function hinweisAlien(sicht: Sicht, seit: Seit): Hinweis | null {
  if (sicht.ergebnis || sicht.uhr.phase === 'ende') return null;
  const { zeit, alien } = sicht, p = alien.pflicht;
  // Ab hier gehört der Schirm dem Minispiel: Uhr und Gläser, sonst nichts.
  if (p && (p.stufe === 'geht' || p.stufe === 'weg')) return null;
  if (p?.stufe === 'kommt') return { text: 'zurueck', ton: 'ruf' };
  if (p) return { text: p.spiel, ton: 'ruf', spiel: p.spiel };
  if (alien.geblendet) return { text: 'geblendet', ton: 'warnung' };
  if (alien.traegt) return ruhig(alien.traegt.art === 'mensch' ? 'insGlas' : 'wagen');
  if (alien.reisst) return ruhig('reisst');
  if (seit.phase === 'endspurt' && zeit - seit.phaseSeit < KURZ.endspurt) return { text: 'endspurt', ton: 'ruf' };
  return null;
}
