/**
 * Der eine Hinweis, der gerade gilt. Es gibt nie zwei: Was dringender ist, steht weiter oben und verdrängt den Rest. Meistens
 * steht hier nichts, denn was man sieht, muss niemand lesen.
 *
 * Solange das Alien weg ist, sagt er nichts über die Zeit. Wie lange es noch dauert, weiß das Gerät nicht, und so zu tun, als
 * wüsste es das, brächte jemanden an einen Ausgang, wenn die Hand schon wieder da ist.
 */
import { raumBei } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { MenschSicht, PflichtStufe, Phase, Sicht, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { inDerHand, type Tat } from './tun';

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
  /** Zum ersten Mal aus dem Startraum heraus; null = noch nie. */
  hausSeit: number | null;
  /** Zeit der letzten Sicht: Springt sie zurück, hat eine neue Runde begonnen. */
  zuletzt: number;
}

/** So lange stehen die kurzen Hinweise (Sekunden). */
export const KURZ = { istWeg: 2.5, endspurt: 4, ziel: 6 } as const;

const ruhig = (text: string, n?: number): Hinweis => (n === undefined ? { text, ton: 'ruhig' } : { text, ton: 'ruhig', n });
export const imStartraum = (f: MenschSicht): boolean => raumBei(f.x, f.z) === 'start';

export function hinweisMensch(sicht: Sicht, ich: MenschSicht | null, tat: Tat | null, seit: Seit): Hinweis | null {
  if (sicht.ergebnis || sicht.uhr.phase === 'ende') return null;
  const { zeit, alien } = sicht, stufe = alien.pflicht?.stufe ?? null;
  if (!ich || !tat) return ruhig(sicht.stand.some((s) => s.lage !== 'frei') ? 'freiWarten' : 'frei');
  if (inDerHand(sicht, ich.id)) return { text: 'inHand', ton: 'warnung' };

  if (stufe === 'kommt') return { text: 'kommt', ton: 'gross' };
  if (stufe === 'geht' || (stufe === 'weg' && zeit - seit.stufeSeit < KURZ.istWeg)) return { text: 'istWeg', ton: 'gross' };
  if (stufe === 'ruf') return { text: 'gleichWeg', ton: 'ruf' };

  if (ich.imGlas !== null) {
    if (tat.art === 'helfen') return ruhig('wirdBefreit');
    // Mehr Tippen bringt nichts, aber draußen hebt noch jemand an: Dann zählt nicht die Uhr des Glases.
    if ((sicht.glaeser.find((g) => g.nr === ich.imGlas)?.fortschritt ?? 0) > 0) return ruhig('hilfeDa');
    const um = sicht.zusatz.glas?.offenUm, offen = Array.isArray(um) ? um[ich.imGlas] : null;
    return typeof offen === 'number' ? ruhig('imGlas', Math.max(1, Math.ceil(offen - zeit))) : null;
  }
  // Wer jetzt losläuft, bricht ab. Das muss dastehen, solange es gilt.
  if (tat.art === 'druecken' || tat.art === 'befreien') return ruhig(tat.laeuft ? 'bleibStehen' : tat.art === 'druecken' ? 'klemmt' : 'glasAnheben');
  if (seit.phase === 'endspurt' && zeit - seit.phaseSeit < KURZ.endspurt) return { text: 'endspurt', ton: 'ruf' };
  if (seit.hausSeit !== null && zeit - seit.hausSeit < KURZ.ziel) return ruhig('ausDemHaus');
  // Erst verstecken, dann laufen: Wer sofort losrennt, während die Hand über dem Zimmer hängt, sitzt fast immer im Glas.
  if (seit.hausSeit === null && zeit < KURZ.ziel) return ruhig('verstecken');
  if (seit.hausSeit === null && stufe === 'weg' && zeit - seit.stufeSeit < KURZ.istWeg + KURZ.ziel) return ruhig('ausDemZimmer');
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
  if (seit.phase === 'endspurt' && zeit - seit.phaseSeit < KURZ.endspurt) return { text: 'endspurtAlien', ton: 'ruf' };
  if (zeit < KURZ.ziel) return ruhig('bewachen');
  return null;
}
