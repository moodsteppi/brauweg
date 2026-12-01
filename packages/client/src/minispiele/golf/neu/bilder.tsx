/**
 * Gemalte Bilder von „Golf neu", die es noch nicht gibt: das Titelbild und
 * die drei Kursbilder (Bestellung in docs/ASSETS-GOLF-NEU.md, Paket E).
 *
 * Die Pfade stehen schon fest, die Dateien fehlen noch. Ein `<img>` darauf
 * wäre der weiße Kasten aus der CLAUDE.md („Kein `<img>` auf eine Datei, die
 * es noch nicht gibt"). Deshalb wird jedes Bild erst im Hintergrund geladen
 * und nur gezeigt, WENN es geladen hat; bis dahin — und wenn es fehlt —
 * steht der Ersatz des Aufrufers (Bahnminiatur, Banner oder nichts).
 *
 * Sobald die Dateien unter `public/golf/neu/` liegen, erscheinen sie von
 * selbst; an dieser Datei ändert sich dann nichts.
 */

import { type ReactNode, useEffect, useState } from 'react';

export const TITELBILD = '/golf/neu/titel.webp';

export function kursbild(kurs: string): string {
  return `/golf/neu/kurs-${kurs}.webp`;
}

/** Je Pfad einmal fragen: `true` geladen, `false` fehlt. Hält für die Sitzung. */
const bekannt = new Map<string, boolean>();
const unterwegs = new Map<string, Promise<boolean>>();

function lade(pfad: string): Promise<boolean> {
  const fertig = bekannt.get(pfad);
  if (fertig !== undefined) return Promise.resolve(fertig);
  let lauf = unterwegs.get(pfad);
  if (lauf === undefined) {
    lauf = new Promise<boolean>((antwort) => {
      if (typeof Image === 'undefined') {
        antwort(false);
        return;
      }
      const bild = new Image();
      bild.onload = () => antwort(bild.naturalWidth > 0);
      bild.onerror = () => antwort(false);
      bild.src = pfad;
    }).then((da) => {
      bekannt.set(pfad, da);
      unterwegs.delete(pfad);
      return da;
    });
    unterwegs.set(pfad, lauf);
  }
  return lauf;
}

/** Ist dieses Bild da? `false`, solange es lädt und wenn es fehlt. */
export function useBildDa(pfad: string | null): boolean {
  const [da, setDa] = useState<boolean>(() => (pfad !== null ? (bekannt.get(pfad) ?? false) : false));
  useEffect(() => {
    if (pfad === null) {
      setDa(false);
      return;
    }
    let lebt = true;
    setDa(bekannt.get(pfad) ?? false);
    void lade(pfad).then((ergebnis) => {
      if (lebt) setDa(ergebnis);
    });
    return () => {
      lebt = false;
    };
  }, [pfad]);
  return da;
}

/**
 * Welche dieser Bilder da sind — für Listen, deren Länge sich ändern kann
 * (die Kurskarten). Am Schlüssel (den Pfaden als Text) und nicht an der
 * Liste: Die kommt bei jedem Zeichnen neu (CLAUDE.md).
 */
export function useBilderDa(pfade: readonly string[]): ReadonlySet<string> {
  const schluessel = pfade.join('|');
  const [da, setDa] = useState<ReadonlySet<string>>(() => new Set(pfade.filter((pfad) => bekannt.get(pfad) === true)));
  useEffect(() => {
    if (schluessel === '') return;
    let lebt = true;
    for (const pfad of schluessel.split('|')) {
      void lade(pfad).then((ok) => {
        if (lebt && ok) setDa((alt) => (alt.has(pfad) ? alt : new Set(alt).add(pfad)));
      });
    }
    return () => {
      lebt = false;
    };
  }, [schluessel]);
  return da;
}

/**
 * Ein gemaltes Bild — oder der Ersatz, solange es das Bild nicht gibt.
 * Schmückend (`alt=""`): Was es zeigt, steht daneben als Text.
 */
export function GemaltesBild({
  pfad,
  klasse,
  ersatz = null,
}: {
  pfad: string;
  klasse?: string;
  ersatz?: ReactNode;
}): React.JSX.Element | null {
  const da = useBildDa(pfad);
  if (!da) return ersatz === null ? null : <>{ersatz}</>;
  return <img className={klasse} src={pfad} alt="" draggable={false} data-golf-bild={pfad} />;
}
