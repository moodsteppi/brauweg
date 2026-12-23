/** Drei bewegte Bilder je Rolle, jederzeit überspringbar, danach der Lernraum. */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import type { Rolle } from '@brauweg/schuhkarton-kern/typen';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { BILDER } from './Bilder';
import { Lernraum } from './Lernraum';

const TEXTE = {
  mensch: [
    ['schuhkarton.mensch.1', 'schuhkarton.mensch.1.satz'], ['schuhkarton.mensch.2', 'schuhkarton.mensch.2.satz'], ['schuhkarton.mensch.3', 'schuhkarton.mensch.3.satz'],
  ],
  alien: [
    ['schuhkarton.alien.1', 'schuhkarton.alien.1.satz'], ['schuhkarton.alien.2', 'schuhkarton.alien.2.satz'], ['schuhkarton.alien.3', 'schuhkarton.alien.3.satz'],
  ],
} as const;

const ABLAGE = 'schuhkarton-anleitung';
export function anleitungGesehen(): boolean {
  // Ohne Ablage käme sie bei jedem Besuch wieder; dann lieber gar nicht von selbst.
  try { return localStorage.getItem(ABLAGE) !== null; } catch { return true; }
}
export function merkeAnleitung(): void { try { localStorage.setItem(ABLAGE, '1'); } catch { /* siehe oben */ } }

export function Anleitung({ rolle: erste, danachSpiel, onFertig }: {
  rolle: Rolle;
  /** Der letzte Knopf führt ins Spiel statt zurück. */
  danachSpiel: boolean;
  onFertig: () => void;
}): ReactNode {
  const [rolle, setRolle] = useState(erste);
  const [n, setN] = useState(0);
  const [lernt, setLernt] = useState(false);
  const weiter = useRef<HTMLButtonElement>(null);
  useEffect(() => { weiter.current?.focus({ preventScroll: true }); }, [n]);
  useEffect(() => {
    if (lernt) return;
    const taste = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onFertig();
      else if (e.key === 'ArrowRight') setN((i) => Math.min(2, i + 1));
      else if (e.key === 'ArrowLeft') setN((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [lernt, onFertig]);
  if (lernt) return <Lernraum danachSpiel={danachSpiel} onFertig={onFertig} />;

  const Bild = BILDER[rolle][n]!, [titel, satz] = TEXTE[rolle][n]!, letztes = n === 2;
  return (
    <div className="sk-anleitung" role="dialog" aria-modal="true" aria-label={t('schuhkarton.anleitung')}>
      <header>
        <div className="sk-schalter" role="radiogroup" aria-label={t('schuhkarton.anleitung')}>
          <button type="button" role="radio" aria-checked={rolle === 'mensch'} onClick={() => { setRolle('mensch'); setN(0); }}>{t('schuhkarton.rolle.mensch')}</button>
          <button type="button" role="radio" aria-checked={rolle === 'alien'} onClick={() => { setRolle('alien'); setN(0); }}>{t('schuhkarton.rolle.alien')}</button>
        </div>
        <button type="button" className="sk-still" onClick={onFertig}>{t('schuhkarton.ueberspringen')}</button>
      </header>
      <div className="sk-anleitung-bild" key={`${rolle}${n}`}><Bild /></div>
      <div className="sk-anleitung-text">
        <div aria-live="polite"><h2>{t(titel)}</h2><p>{t(satz)}</p></div>
        <div className="sk-punkte" role="img" aria-label={tf('schuhkarton.bildVon', { n: n + 1, von: 3 })}>{[0, 1, 2].map((i) => <i key={i} data-an={i === n || undefined} />)}</div>
        <div className="sk-paar">
          {letztes
            ? <button type="button" onClick={onFertig}>{danachSpiel ? t('schuhkarton.losSpielen') : t('schuhkarton.fertig')}</button>
            : n > 0 && <button type="button" onClick={() => setN(n - 1)}>{t('schuhkarton.zurueck')}</button>}
          <button ref={weiter} type="button" className="sk-haupt" onClick={() => { if (letztes) setLernt(true); else setN(n + 1); }}>{letztes ? t('schuhkarton.ausprobieren') : t('schuhkarton.weiter')}</button>
        </div>
      </div>
    </div>
  );
}
