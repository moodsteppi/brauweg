/**
 * Was ein Mensch tun muss, solange das Alien horcht: Erst läuft eine kleine Welle vorbei, das ist die Vorwarnung. Kurz bevor die große
 * ankommt, heißt es stehen bleiben, und dabei sieht man, ob man gerade zu hören ist. Danach steht da, ob es gut ging.
 * Wer gerade an einem Schloss arbeitet, ist immer zu hören und muss erst abbrechen: Er bekommt den Befehl deshalb sofort.
 *
 * Reine Rechnung mit den Regeln des Kerns (horchen.ts); gezeichnet wird in HorchwarnungAnzeige.tsx.
 */
import { drinnen, imKarton } from '@brauweg/schuhkarton-kern/jagd/arena';
import { amWerk, wellenankunft } from '@brauweg/schuhkarton-kern/jagd/horchen';
import { imRohr } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { imStadt } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import { aliensIn } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { AlienSicht, MenschSicht, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { HORCHEN, MENSCH, ROHRWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Echo } from './hinweis';
import { inDerHand } from './tun';

export interface Horchlage {
  /**
   * gleich: Sie kommt, lauf noch zu Ende. jetzt: stehen bleiben. finger: abbrechen. gut: Sie ist durch und hat einen nicht gefunden.
   * sicher: im Versteck oder in einem Gang. unten: Im Tunnel hilft nichts. In den Rohren gilt dasselbe wie im Zimmer, nur ist dort auch der leiseste Schritt zu laut.
   */
  art: 'gleich' | 'jetzt' | 'finger' | 'gut' | 'sicher' | 'unten';
  /** Bewegt sich oder arbeitet gerade: So fände sie einen. */
  laut: boolean;
  /** Welche Welle es ist, und wann sie über einen hinweg ist (Spielzeit, gerundet). */
  welle: number;
  um: number;
}

/** So lange vorher (s) wird aus der Vorwarnung der Befehl: genug, um anzuhalten, und zu kurz, um es wieder zu vergessen. Wer nah dran steht, liest ihn sofort. */
export const VORHER = 1.1;
/** So lange steht danach da, dass es gut ging (s). Ob es ein Echo gab, sagt der Server etwas später. */
const DANACH = [0.25, 1.4] as const;

/** Laufen zwei Wellen zugleich, gilt die, bei der man etwas tun muss; bei gleichem Rang die, die zuerst da ist. */
const RANG: Record<Horchlage['art'], number> = { finger: 0, jetzt: 0, unten: 1, gleich: 2, sicher: 3, gut: 4 };

export function horchlage(sicht: Sicht, ich: MenschSicht | null, echos: readonly Echo[]): Horchlage | null {
  // Im Schuhkarton weiß es ohnehin, wo man ist.
  if (!ich || imKarton(ich) || ich.zustand === 'zappelt' || inDerHand(sicht, ich.id)) return null;
  const lagen = aliensIn(sicht).flatMap(({ horcht }) => (horcht && beiWelle(horcht, sicht, ich, echos)) ?? []);
  return lagen.sort((a, b) => RANG[a.art] - RANG[b.art] || a.um - b.um)[0] ?? null;
}

function beiWelle(w: NonNullable<AlienSicht['horcht']>, { zeit, ich: { figur } }: Sicht, ich: MenschSicht, echos: readonly Echo[]): Horchlage | null {
  const rohr = imRohr(ich.y) || imStadt(ich.y), unten = untenDrin(ich.y) && !rohr;
  // Im offenen Garten sieht es ohnehin jeden: Dort hilft nur rennen. In Gras, Busch und Hecke zählt es wieder.
  if (!unten && !rohr && ich.gang === null && !drinnen(ich) && !ich.geheim?.gedeckt) return null;
  const an = wellenankunft(w, ich), durch = an + HORCHEN.nachsicht, arbeitet = amWerk(ich.zustand), laut = arbeitet || ich.tanzt !== undefined || ich.tempo > (rohr ? ROHRWERTE.steht : MENSCH.leise) || !ich.amBoden || (figur?.hochzug ?? null) !== null;
  const lage = (art: Horchlage['art']): Horchlage => ({ art, laut: laut && (art === 'gleich' || art === 'jetzt' || art === 'finger'), welle: w.seit, um: Math.round(durch * 10) / 10 });
  if (zeit >= durch) {
    const gehoert = echos.some((e) => e.mensch === ich.id && e.um >= w.seit);
    return !gehoert && !unten && zeit >= durch + DANACH[0] && zeit < durch + DANACH[1] ? lage('gut') : null;
  }
  if (unten) return lage('unten');
  if ((ich.geheim?.verdeckt && !rohr) || ich.gang !== null) return lage('sicher');
  if (arbeitet) return lage('finger');
  return lage(an - zeit > VORHER ? 'gleich' : 'jetzt');
}
