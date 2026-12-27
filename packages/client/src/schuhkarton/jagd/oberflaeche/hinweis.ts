/**
 * Der eine Hinweis, der gerade gilt. Es gibt nie zwei: Was dringender ist, steht weiter oben und verdrängt den Rest. Meistens
 * steht hier nichts, denn was man sieht, muss niemand lesen.
 *
 * Solange das Alien repariert, sagt er nichts über die Zeit. Wie lange es noch dauert, weiß das Gerät nicht, und so zu tun, als
 * wüsste es das, brächte jemanden an einen Ausgang, wenn die Hand schon wieder da ist.
 */
import { imKleinhaus } from '@brauweg/schuhkarton-kern/jagd/arena';
import { alleSchluessel } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { MenschSicht, PflichtStufe, Phase, Sicht, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { inDerHand, schluesselFehlen, wirdAngehoben, type Tat } from './tun';

/** wichtig: Ab jetzt ist etwas anders. gross: jetzt handeln, kurz und riesig. warnung: du bist in Gefahr. ruhig: alles andere. */
export type Ton = 'wichtig' | 'gross' | 'warnung' | 'ruhig';
export interface Hinweis {
  /** Anhang an schuhkarton.jagd.hinweis. */
  text: string;
  ton: Ton;
  n?: number;
  /** Das Bild zur Panne. */
  spiel?: SpielArt;
}
/** Was die Sicht nicht sagt und das Gerät sich merkt, siehe merke(). Alle Zeiten in Spielzeit, null = noch nicht. */
export interface Seit {
  stufe: PflichtStufe | null; stufeSeit: number; phase: Phase; phaseSeit: number;
  /** Alle Schlüssel sind beisammen. */
  schluesselSeit: number | null;
  /** Die erste Panne der Runde. */
  panneSeit: number | null;
  /** So oft war das Alien schon weg, die laufende Reparatur mitgezählt, und so oft lag die eigene Figur schon auf der Nase. */
  reparaturen: number;
  wuerfe: number;
  liegt: boolean;
  /** Von so viel läuft die Pause der Faust gerade herunter; 0, solange sie bereit ist. */
  faustPause: number;
  /** Zeit der letzten Sicht: Springt sie zurück, hat eine neue Runde begonnen. */
  zuletzt: number;
}

/** Bei jeder neuen Sicht: seit wann etwas gilt und wie oft es schon war. */
export function merke(vorher: Seit | null, sicht: Sicht): Seit {
  const { zeit, ich, alien } = sicht, alt = vorher && zeit >= vorher.zuletzt ? vorher : null;
  const stufe = alien.pflicht?.stufe ?? null, { phase } = sicht.uhr, liegt = sicht.menschen.some((m) => m.id === ich.mensch && m.zustand === 'geworfen');
  return {
    stufe, stufeSeit: alt?.stufe === stufe ? alt.stufeSeit : zeit,
    phase, phaseSeit: alt?.phase === phase ? alt.phaseSeit : zeit,
    schluesselSeit: alt?.schluesselSeit ?? (alleSchluessel(sicht.schluessel) ? zeit : null),
    panneSeit: alt?.panneSeit ?? (alien.pannen.length ? zeit : null),
    reparaturen: (alt?.reparaturen ?? 0) + (stufe !== null && (alt?.stufe ?? null) === null ? 1 : 0),
    wuerfe: (alt?.wuerfe ?? 0) + (liegt && !alt?.liegt ? 1 : 0),
    liegt,
    faustPause: alien.eigen?.schlagPause ? Math.max(alt?.faustPause ?? 0, alien.eigen.schlagPause) : 0,
    zuletzt: zeit,
  };
}

/** So lange stehen die kurzen Hinweise (Sekunden). */
export const KURZ = { raus: 5, istWeg: 2.5, endspurt: 4, ziel: 6, panne: 4, wahl: 6, suchen: 4 } as const;
/** Hebt oder pustet die Hand so nah etwas weg, ist es das eigene Versteck. */
const MEIN_VERSTECK = 2.4;

const ruhig = (text: string, n?: number): Hinweis => (n === undefined ? { text, ton: 'ruhig' } : { text, ton: 'ruhig', n });
const frisch = (zeit: number, seit: number | null, dauer: number): boolean => seit !== null && zeit - seit < dauer;

export function hinweisMensch(sicht: Sicht, ich: MenschSicht | null, tat: Tat | null, seit: Seit): Hinweis | null {
  if (sicht.ergebnis || sicht.uhr.phase === 'ende') return null;
  const { zeit, alien } = sicht, stufe = alien.pflicht?.stufe ?? null;
  if (!ich || !tat) return ruhig(sicht.stand.some((s) => s.lage !== 'frei') ? 'freiWarten' : 'frei');
  if (inDerHand(sicht, ich.id)) return { text: 'inHand', ton: 'warnung' };
  // Beim zweiten Mal weiß man es, und die Zeit im Liegen reicht kaum zum Lesen.
  if (ich.zustand === 'geworfen' && seit.wuerfe === 1) return { text: 'geworfen', ton: 'warnung' };

  const { geste, hand } = alien;
  if ((geste === 'heben' || geste === 'wehen') && ich.imGlas === null && Math.hypot(ich.x - hand.x, ich.z - hand.z) < MEIN_VERSTECK) return { text: 'aufgedeckt', ton: 'warnung' };
  if (stufe === 'kommt') return { text: 'kommt', ton: 'gross' };
  // Beim Anpfiff ist es schon beim Reparieren: Da zählt nur, dass man aus dem kleinen Haus kommt.
  if (zeit < KURZ.raus && stufe === 'weg') return imKleinhaus(ich.x, ich.z) ? { text: 'raus', ton: 'gross' } : null;
  if (stufe === 'geht' || (stufe === 'weg' && frisch(zeit, seit.stufeSeit, KURZ.istWeg))) return { text: 'istWeg', ton: 'gross' };

  if (ich.imGlas !== null) {
    if (tat.art === 'helfen') return ruhig('wirdBefreit');
    // Mehr Tippen bringt nichts, aber draußen hebt noch jemand an: Dann zählt nicht die Uhr des Glases.
    const glas = sicht.glaeser.find((g) => g.nr === ich.imGlas);
    if (glas && wirdAngehoben(sicht, glas)) return ruhig('hilfeDa');
    const um = sicht.zusatz.glas?.offenUm, offen = Array.isArray(um) ? um[ich.imGlas] : null;
    return typeof offen === 'number' ? ruhig('imGlas', Math.max(1, Math.ceil(offen - zeit))) : null;
  }
  // Über das Knacken selbst sagt die Karte alles.
  if (!tat.laeuft && seit.phase === 'endspurt' && frisch(zeit, seit.phaseSeit, KURZ.endspurt)) return { text: 'endspurt', ton: 'wichtig' };
  if (!tat.laeuft && frisch(zeit, seit.schluesselSeit, KURZ.ziel)) return { text: 'alleSchluessel', ton: 'wichtig' };
  const panne = alien.pannen.find((p) => frisch(zeit, p.seit, KURZ.panne));
  if (panne && !alien.pflicht) return { text: `panne.${panne.spiel}`, ton: 'ruhig', spiel: panne.spiel };
  if (tat.laeuft) return null;
  const { da, noetig } = sicht.schluessel, fehlen = Math.max(0, noetig - da);
  if (schluesselFehlen(sicht, ich)) return ruhig(fehlen === 1 ? 'fehltEiner' : 'fehlen', fehlen);
  if (da === 0 && zeit < KURZ.raus + KURZ.ziel) return ruhig('sucht', noetig);
  return null;
}

export function hinweisAlien(sicht: Sicht, seit: Seit): Hinweis | null {
  if (sicht.ergebnis || sicht.uhr.phase === 'ende') return null;
  const { zeit, alien } = sicht;
  // Solange es repariert, gehört der Schirm dem Minispiel.
  if (alien.pflicht) return null;
  if (alien.traegt) return ruhig('insGlas');
  if (alien.haelt) return ruhig('abstellen');
  if (seit.phase === 'endspurt' && frisch(zeit, seit.phaseSeit, KURZ.endspurt)) return { text: 'endspurtAlien', ton: 'wichtig' };
  if (seit.reparaturen === 1 && frisch(zeit, seit.stufeSeit, KURZ.suchen)) return { text: 'suchen', ton: 'wichtig' };
  if (alien.pannen.length && frisch(zeit, seit.panneSeit, KURZ.wahl)) return ruhig('wahl');
  return null;
}
