/**
 * Der Tipp am Uebungstisch der Tafelrunde (Robin, 03.12.2026: „Echte Tipps je
 * Phase"). Gegenstueck zu lernen/LernTipp.tsx beim Doppelkopf.
 *
 * Ein Satz zur Lage, und nur aus dem, was die Sicht ohnehin sagt: freie
 * Feldplaetze (`feldplaetze` gegen `belegt`), was auf der Bank steht, welche
 * Kaeufe `legalActions` erlaubt, die Phase. Er rechnet keine Regel nach
 * (CLAUDE.md): Ob ein Kauf geht, steht in den erlaubten Zuegen, nicht in
 * einem Preisvergleich hier. Der Verschmelz-Hinweis zaehlt nur gleiche
 * Kennungen auf Stufe 1 — verschmolzen wird trotzdem vom Server; stimmt der
 * Hinweis einmal nicht, ist es ein Rat, kein falscher Zug.
 *
 * Eigene Datei ohne React, damit sie sich ohne Tisch pruefen laesst.
 */

import type { Aktion, EigeneSicht } from '../sicht';

export interface Tipp {
  /** Schluessel unter `tafelrunde.ui.neu.tipp.` */
  readonly schluessel: string;
  readonly werte?: Record<string, string | number>;
}

export function uebungstipp({
  phase,
  eigenes,
  legal,
  verschmelzZahl,
  nameVon,
}: {
  phase: 'vorbereitung' | 'kampf' | 'ende';
  eigenes: Pick<EigeneSicht, 'bank' | 'brett' | 'laden' | 'feldplaetze' | 'belegt' | 'bereit' | 'ausRunde'> | null;
  /** In der Ruestphase `legalActions`, im Kampf `kampfZuege`. */
  legal: readonly Aktion[];
  verschmelzZahl: number;
  nameVon: (id: string) => string;
}): Tipp | null {
  if (!eigenes || phase === 'ende') return null;
  if (eigenes.ausRunde !== null) return { schluessel: 'raus' };

  const kaufbar = legal.flatMap((z) => (z.typ === 'kaufen' ? [z.platz] : []));
  if (phase === 'kampf') return { schluessel: kaufbar.length > 0 ? 'kampfKaufen' : 'kampf' };
  if (eigenes.bereit) return { schluessel: 'bereitGedrueckt' };

  const frei = Math.max(0, eigenes.feldplaetze - eigenes.belegt);
  const aufBank = eigenes.bank.filter((k) => k !== null).length;
  if (frei > 0 && aufBank > 0) return { schluessel: 'aufstellen', werte: { n: frei } };

  // Ein Paar vervollstaendigen: Im Laden liegt eine Einheit, von der schon
  // (verschmelzZahl - 1) Stufe-1-Kopien auf Feld und Bank stehen.
  const einser = new Map<string, number>();
  for (const k of [...eigenes.brett, ...eigenes.bank]) {
    if (k && k.stufe === 1) einser.set(k.id, (einser.get(k.id) ?? 0) + 1);
  }
  for (const platz of kaufbar) {
    const id = eigenes.laden[platz];
    if (id && (einser.get(id) ?? 0) >= verschmelzZahl - 1) {
      return { schluessel: 'verschmelzen', werte: { name: nameVon(id), n: verschmelzZahl } };
    }
  }

  if (frei > 0 && kaufbar.length > 0) return { schluessel: 'kaufen', werte: { n: frei } };
  if (frei > 0) return { schluessel: 'sparen' };
  return { schluessel: 'bereit' };
}
