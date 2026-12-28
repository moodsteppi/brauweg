/**
 * Der eine Hinweis, der gerade gilt. Es gibt nie zwei: Was dringender ist, steht weiter oben und verdrängt den Rest. Meistens
 * steht hier nichts, denn was man sieht, muss niemand lesen.
 *
 * Solange das Alien repariert, sagt er nichts über die Zeit. Wie lange es noch dauert, weiß das Gerät nicht, und so zu tun, als
 * wüsste es das, brächte jemanden an einen Ausgang, wenn die Hand schon wieder da ist.
 */
import { drinnen, imKleinhaus } from '@brauweg/schuhkarton-kern/jagd/arena';
import { alleSchluessel, vorPanne } from '@brauweg/schuhkarton-kern/jagd/tun';
import { untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { MenschId, MenschSicht, PflichtStufe, Phase, Punkt, Sicht, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { STOERT } from '@brauweg/schuhkarton-kern/jagd/werte';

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
  /** Seit wann man zum ersten Mal unter dem Boden und seit wann man im Garten ist. */
  untenSeit: number | null;
  gartenSeit: number | null;
  /** Seit wann man an einer Hecke hängt, und so oft war das schon. */
  klettertSeit: number | null;
  kletterungen: number;
  /** Von so viel läuft die Pause der Faust und die des Horchens gerade herunter; 0, solange sie bereit sind. */
  faustPause: number;
  horchPause: number;
  /** Die letzte Schallwelle: losgelaufen, und durchs ganze Haus durch. */
  horchtVon: number | null;
  horchtBis: number | null;
  /** Zeit der letzten Sicht: Springt sie zurück, hat eine neue Runde begonnen. */
  zuletzt: number;
}

/** Wen das Horchen verraten hat. `um` ist Spielzeit. */
export interface Echo extends Punkt { mensch: MenschId; um: number }
/** Was zu hören war. Es steht in keiner Sicht, sondern kommt als Vorfall; das Gerät merkt sich das Letzte davon. */
export interface Gehoert { echos: readonly Echo[]; /** Da hat sich jemand beim Knacken vertan, und da ist jemand in den Garten ausgebrochen. Spielzeit, null = noch nie. */ gescheppert: number | null; ausbruch: number | null;
  /** Beim Alien: aller Krach dieser Runde, je mit der groben Richtung (krach.ts). Beim Menschen: wann er selbst welchen gemacht hat. */
  laerm: readonly { um: number; richtung: number }[]; krach: readonly number[] }
export const STILLE: Gehoert = { echos: [], gescheppert: null, ausbruch: null, laerm: [], krach: [] };

/** Bei jeder neuen Sicht: seit wann etwas gilt und wie oft es schon war. */
export function merke(vorher: Seit | null, sicht: Sicht): Seit {
  const { zeit, ich, alien } = sicht, alt = vorher && zeit >= vorher.zuletzt ? vorher : null;
  const stufe = alien.pflicht?.stufe ?? null, { phase } = sicht.uhr, f = ich.mensch === null ? undefined : sicht.menschen.find((m) => m.id === ich.mensch), liegt = f?.zustand === 'geworfen', klettert = f?.zustand === 'klettert';
  const { horcht } = alien, liefSchon = alt !== null && alt.horchtVon !== null && alt.horchtBis === null;
  return {
    stufe, stufeSeit: alt?.stufe === stufe ? alt.stufeSeit : zeit,
    phase, phaseSeit: alt?.phase === phase ? alt.phaseSeit : zeit,
    schluesselSeit: alt?.schluesselSeit ?? (alleSchluessel(sicht.schluessel) ? zeit : null),
    panneSeit: alt?.panneSeit ?? (alien.pannen.length ? zeit : null),
    reparaturen: (alt?.reparaturen ?? 0) + (stufe !== null && (alt?.stufe ?? null) === null ? 1 : 0),
    wuerfe: (alt?.wuerfe ?? 0) + (liegt && !alt?.liegt ? 1 : 0),
    liegt,
    untenSeit: alt?.untenSeit ?? (f && untenDrin(f.y) ? zeit : null),
    gartenSeit: f && f.gang === null && !drinnen(f) ? alt?.gartenSeit ?? zeit : null,
    klettertSeit: klettert ? alt?.klettertSeit ?? zeit : null,
    kletterungen: (alt?.kletterungen ?? 0) + (klettert && (alt?.klettertSeit ?? null) === null ? 1 : 0),
    faustPause: alien.eigen?.schlagPause ? Math.max(alt?.faustPause ?? 0, alien.eigen.schlagPause) : 0,
    horchPause: alien.eigen?.horchPause ? Math.max(alt?.horchPause ?? 0, alien.eigen.horchPause) : 0,
    horchtVon: horcht?.seit ?? alt?.horchtVon ?? null,
    horchtBis: horcht ? null : liefSchon ? zeit : alt?.horchtBis ?? null,
    zuletzt: zeit,
  };
}

/** So lange stehen die kurzen Hinweise (Sekunden). */
export const KURZ = { raus: 5, istWeg: 2.5, endspurt: 4, ziel: 6, panne: 4, wahl: 6, suchen: 5, gehoert: 2.5, unten: 5, garten: 4, ausbruch: 4, laut: 2.5 } as const;
/** Hebt oder pustet die Hand so nah etwas weg, ist es das eigene Versteck. */
const MEIN_VERSTECK = 2.4;
/** So nah bei einem holt sie gerade aus, wenn sie einen selbst meint. */
const MEINT_MICH = 1.8;
/** Danach weiß man es. */
const ERKLAERT = 2;

const ruhig = (text: string, n?: number): Hinweis => (n === undefined ? { text, ton: 'ruhig' } : { text, ton: 'ruhig', n });
const frisch = (zeit: number, seit: number | null, dauer: number): boolean => seit !== null && zeit - seit < dauer;

export function hinweisMensch(sicht: Sicht, ich: MenschSicht | null, tat: Tat | null, seit: Seit, { echos, krach }: Gehoert = STILLE): Hinweis | null {
  if (sicht.ergebnis || sicht.uhr.phase === 'ende') return null;
  const { zeit, alien } = sicht, stufe = alien.pflicht?.stufe ?? null;
  if (!ich || !tat) return ruhig(sicht.stand.some((s) => s.id === sicht.ich.mensch && s.lage === 'raus') ? 'haustier' : sicht.stand.some((s) => s.lage === 'haus' || s.lage === 'glas') ? 'freiWarten' : 'frei');
  if (inDerHand(sicht, ich.id)) return { text: 'inHand', ton: 'warnung' };
  // Beim zweiten Mal weiß man es, und die Zeit im Liegen reicht kaum zum Lesen.
  if (ich.zustand === 'geworfen' && seit.wuerfe === 1) return { text: 'geworfen', ton: 'warnung' };

  const { geste, hand } = alien;
  if ((geste === 'heben' || geste === 'wehen') && ich.imGlas === null && Math.hypot(ich.x - hand.x, ich.z - hand.z) < MEIN_VERSTECK) return { text: 'aufgedeckt', ton: 'warnung' };
  // Weiter hinauf ist er zu langsam, aber loslassen geht noch.
  if (ich.zustand === 'klettert' && alien.anlauf && Math.hypot(ich.x - alien.anlauf.x, ich.z - alien.anlauf.z) < MEINT_MICH) return { text: 'loslassen', ton: 'gross' };
  if (stufe === 'kommt') return { text: 'kommt', ton: 'gross' };
  // Beim Anpfiff ist es schon beim Reparieren: Da zählt nur, dass man aus dem kleinen Haus kommt.
  if (zeit < KURZ.raus && stufe === 'weg') return imKleinhaus(ich.x, ich.z) ? { text: 'raus', ton: 'gross' } : null;
  if (stufe === 'geht' || (stufe === 'weg' && frisch(zeit, seit.stufeSeit, KURZ.istWeg))) return { text: 'istWeg', ton: 'gross' };
  if (echos.some((e) => e.mensch === ich.id && frisch(zeit, e.um, KURZ.gehoert) && zeit >= e.um)) return { text: 'gehoert', ton: 'warnung' };
  if (stufe === null && krach.length <= ERKLAERT && frisch(zeit, krach.at(-1) ?? null, KURZ.laut)) return { text: 'laut', ton: 'warnung' };
  // Was beim Horchen zu tun ist, sagt die Horchwarnung (horchwarnung.ts), viel größer als jede Zeile hier.
  if (ich.zustand === 'klettert') return seit.kletterungen <= ERKLAERT ? ruhig('klettern') : null;
  if (frisch(zeit, seit.gartenSeit, KURZ.garten)) return { text: 'garten', ton: 'gross' };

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
  if (untenDrin(ich.y)) return frisch(zeit, seit.untenSeit, KURZ.unten) ? ruhig('unten') : null;
  const panne = alien.pannen.find((p) => frisch(zeit, p.seit, KURZ.panne));
  if (panne && !alien.pflicht) return { text: `panne.${panne.spiel}`, ton: 'ruhig', spiel: panne.spiel };
  if (tat.laeuft) return null;
  const { da, noetig } = sicht.schluessel, fehlen = Math.max(0, noetig - da);
  if (schluesselFehlen(sicht, ich)) return ruhig(fehlen === 1 ? 'fehltEiner' : 'fehlen', fehlen);
  if (da === 0 && zeit < KURZ.raus + KURZ.ziel) return ruhig('sucht', noetig);
  return null;
}

export function hinweisAlien(sicht: Sicht, seit: Seit, { echos, gescheppert, ausbruch, laerm }: Gehoert = STILLE): Hinweis | null {
  if (sicht.ergebnis || sicht.uhr.phase === 'ende') return null;
  const { zeit, alien } = sicht;
  // Solange es repariert, gehört der Schirm dem Minispiel.
  if (alien.pflicht) return null;
  // Es bleiben ein paar Sekunden, bis er am Tor ist.
  if (frisch(zeit, ausbruch, KURZ.ausbruch)) return { text: 'ausbruch', ton: 'warnung' };
  if (alien.traegt) return ruhig('insGlas');
  if (alien.haelt) return ruhig('abstellen');
  if (seit.phase === 'endspurt' && frisch(zeit, seit.phaseSeit, KURZ.endspurt)) return { text: 'endspurtAlien', ton: 'wichtig' };
  if (seit.reparaturen === 1 && frisch(zeit, seit.stufeSeit, KURZ.suchen)) return { text: 'suchen', ton: 'wichtig' };
  // Steht die Hand schon davor, sagt der große Knopf, was zu tun ist.
  const davor = vorPanne(alien) !== null;
  if (!davor && alien.pannen.length && frisch(zeit, seit.panneSeit, KURZ.wahl)) return ruhig('wahl');
  // Danach reicht, was es ist und was es kostet. Wo es ist, zeigt das Zeichen.
  const neu = alien.pannen.filter((p) => frisch(zeit, p.seit, KURZ.panne)).at(-1);
  if (neu && !davor) return { text: 'kaputt', ton: 'ruhig', spiel: neu.spiel };
  if (laerm.length <= ERKLAERT && frisch(zeit, laerm.at(-1)?.um ?? null, KURZ.laut)) return ruhig('laerm');
  const { horchtVon, horchtBis } = seit;
  if (horchtVon !== null && frisch(zeit, horchtBis, KURZ.gehoert) && !echos.some((e) => e.um >= horchtVon && e.um <= zeit)) return ruhig('nichtsGehoert');
  const kannHorchen = !alien.horcht && !alien.eigen?.horchPause && !alien.pannen.some((p) => STOERT[p.spiel] === 'taub');
  if (kannHorchen && frisch(zeit, gescheppert, KURZ.gehoert)) return ruhig('gescheppert');
  return null;
}
