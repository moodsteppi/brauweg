/**
 * Ein Blatt von unten und die Rückfrage darauf — für Regeln und „Partie
 * verlassen?" mitten im Spiel.
 *
 * Eigenes Bauteil statt `HbBlatt`: Das hängt sich an die Wurzel `.hb` bzw.
 * `.spe` des Hubs, und die gibt es über der Bühne nicht (dieselbe Überlegung
 * wie bei Tafelrunde neu, `Blatt.tsx` dort). Das Verhalten ist dasselbe,
 * damit es sich gleich anfühlt: Hintergrund antippen, Escape oder der Knopf
 * oben rechts schließen.
 *
 * Das Blatt hängt am `body`, nicht an seiner Stelle im Baum: Im Einstieg
 * liegt es sonst in der rollenden Seite des Spieleinstiegs, und ein
 * umgeformter Vorfahr machte aus `position: fixed` einen Kasten in der Seite
 * (dieselbe Falle wie bei der Übersicht in EinstiegEcke.tsx). Über der Bühne
 * liegt es damit auch sicher NEBEN der Zielfläche — ein Tipp auf
 * „Abbrechen" holt nicht nebenbei aus.
 */

import { type ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';

import { t } from '../../../i18n';
import stil from './neu.module.css';

export function Blatt({
  titel,
  children,
  fuss,
  onSchliessen,
}: {
  titel: string;
  children: ReactNode;
  /** Knöpfe, unten festgeheftet in Daumenreichweite. */
  fuss?: ReactNode;
  onSchliessen: () => void;
}): React.JSX.Element {
  useEffect(() => {
    const taste = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onSchliessen();
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [onSchliessen]);

  const blatt = (
    <div className={stil.blattGrund} onClick={onSchliessen}>
      <section
        className={stil.blatt}
        role="dialog"
        aria-modal="true"
        aria-label={titel}
        onClick={(e) => e.stopPropagation()}
      >
        <i className={stil.blattGriff} aria-hidden="true" />
        <button type="button" className={stil.blattZu} onClick={onSchliessen} aria-label={t('golf.neu.schliessen')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <h2 className={stil.blattTitel}>{titel}</h2>
        <div className={stil.blattInhalt}>{children}</div>
        {fuss && <div className={stil.blattFuss}>{fuss}</div>}
      </section>
    </div>
  );
  return typeof document === 'undefined' ? blatt : createPortal(blatt, document.body);
}

/**
 * Rückfrage vor etwas, das sich nicht zurücknehmen lässt. Auf dem Knopf
 * steht, was passiert — ein Verb, nicht „OK" (dieselbe Regel wie
 * `useRueckfrage` im Hub).
 */
export function Rueckfrage({
  titel,
  text,
  ja,
  nein,
  onJa,
  onNein,
}: {
  titel: string;
  text?: string;
  ja: string;
  nein: string;
  onJa: () => void;
  onNein: () => void;
}): React.JSX.Element {
  return (
    <Blatt
      titel={titel}
      onSchliessen={onNein}
      fuss={
        <>
          <button type="button" className={stil.gefahrknopf} data-golf-verlassen-ja="" onClick={onJa}>
            {ja}
          </button>
          <button type="button" className={stil.zweitknopf} onClick={onNein}>
            {nein}
          </button>
        </>
      }
    >
      {text && <p className={stil.blattText}>{text}</p>}
    </Blatt>
  );
}
