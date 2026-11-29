/**
 * Brosiedler-Oberfläche: das Blatt, in dem jede Tafel steht.
 *
 * Hochkant fährt es von unten herein und lässt oben die Karte frei, damit
 * man sieht, wovon die Tafel spricht. Quer und am PC steht es rechts als
 * Seitenleiste (siehe `.blatt` im Stil): Dort ist die Höhe knapp und die
 * Breite übrig. Ein Tipp neben das Blatt schließt es — nur hochkant, denn
 * quer liegt daneben die Karte, und wer auf sie tippt, will dort etwas tun.
 */

import { useEffect, useId } from 'react';

import { t } from '../../../i18n';
import stil from './oberflaeche.module.css';

interface BlattProps {
  titel: string;
  /** Kleine Zeile unter dem Titel (Insel, Stufe …). */
  unterzeile?: React.ReactNode;
  /** Bild oder Symbol links vom Titel. */
  bild?: React.ReactNode;
  onSchliessen: () => void;
  children: React.ReactNode;
  /** Fuß mit Knöpfen, steht immer sichtbar unter dem rollenden Inhalt. */
  fuss?: React.ReactNode;
  /** Halbe Höhe hochkant (Gebäude-Tafel): Die Karte darüber bleibt sichtbar. */
  niedrig?: boolean;
}

export function Blatt({ titel, unterzeile, bild, onSchliessen, children, fuss, niedrig }: BlattProps): React.JSX.Element {
  const titelId = useId();
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSchliessen();
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [onSchliessen]);
  return (
    <div className={stil.blattGrund} onPointerDown={(e) => e.target === e.currentTarget && onSchliessen()}>
      <section className={stil.blatt} data-niedrig={niedrig || undefined} role="dialog" aria-labelledby={titelId}>
        <header className={stil.blattKopf}>
          {bild && <span className={stil.blattBild}>{bild}</span>}
          <div className={stil.blattTitel}>
            <h2 id={titelId}>{titel}</h2>
            {unterzeile && <p>{unterzeile}</p>}
          </div>
          <button type="button" className={stil.schliessen} onClick={onSchliessen} aria-label={t('brosiedler.tafel.schliessen')}>
            ✕
          </button>
        </header>
        <div className={stil.blattInhalt}>{children}</div>
        {fuss && <footer className={stil.blattFuss}>{fuss}</footer>}
      </section>
    </div>
  );
}

/** Eine Überschrift mit Linie, die einen Abschnitt im Blatt trennt. */
export function Abschnitt({ titel, children, zusatz }: { titel: string; children: React.ReactNode; zusatz?: React.ReactNode }): React.JSX.Element {
  return (
    <div className={stil.abschnitt}>
      <h3>
        <span>{titel}</span>
        {zusatz && <small>{zusatz}</small>}
      </h3>
      {children}
    </div>
  );
}

/** Ein Balken 0–1 in Messing, z. B. Zufriedenheit oder Fortschritt. */
export function Balken({ wert, art = 'messing', beschriftung }: { wert: number; art?: 'messing' | 'gruen' | 'rot'; beschriftung?: string }): React.JSX.Element {
  const w = Math.max(0, Math.min(1, Number.isFinite(wert) ? wert : 0));
  return (
    <div className={stil.balken} data-art={art} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(w * 100)} aria-label={beschriftung}>
      <span style={{ width: `${w * 100}%` }} />
    </div>
  );
}
