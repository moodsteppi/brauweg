/** Die ganze Anleitung auf einen Blick: drei kurze Bildfolgen je Rolle, daneben Titel und ein Satz. Wer mag, übt danach eine Minute. */
import { useEffect, useState, type ReactNode } from 'react';

import type { Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';
import './jagd.css';
import './rahmen.css';
import { LERNBILDER } from './Lernbilder';
import { Steuerungswahl } from './Steuerungswahl';
import { Uebung } from './Uebung';

const ROLLEN = ['mensch', 'alien'] as const;

const ABLAGE = 'schuhkarton-anleitung';
/** Von selbst kommt die Anleitung nur beim ersten Mal. */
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
  const [rolle, setRolle] = useState(erste), [uebt, setUebt] = useState(false);
  useEffect(() => {
    if (uebt) return;
    const taste = (e: KeyboardEvent): void => { if (e.key === 'Escape') onFertig(); };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [uebt, onFertig]);
  if (uebt) return <Uebung rolle={rolle} danachSpiel={danachSpiel} onFertig={onFertig} />;
  return (
    <div className="skj-schirm skj-anleitung" role="dialog" aria-modal="true" aria-label={t('schuhkarton.anleitung')}>
      <header>
        <h2>{t(`schuhkarton.jagd.anleitung.${rolle}`)}</h2>
        <div className="skj-wahl" role="radiogroup" aria-label={t('schuhkarton.anleitung')}>
          {ROLLEN.map((r) => <button key={r} type="button" role="radio" aria-checked={rolle === r} onClick={() => setRolle(r)}>{t(`schuhkarton.rolle.${r}`)}</button>)}
        </div>
      </header>
      <ol key={rolle}>
        {LERNBILDER[rolle].map((bild, i) => <li key={i}>{bild}<div><h3>{t(`schuhkarton.jagd.anleitung.${rolle}.${i + 1}.titel`)}</h3><p>{t(`schuhkarton.jagd.anleitung.${rolle}.${i + 1}`)}</p></div></li>)}
      </ol>
      <footer>
        <Steuerungswahl rolle={rolle} />
        <button type="button" onClick={onFertig}>{danachSpiel ? t('schuhkarton.losSpielen') : t('schuhkarton.fertig')}</button>
        <button type="button" className="sk-haupt" onClick={() => setUebt(true)}>{t('schuhkarton.jagd.anleitung.ueben')}</button>
      </footer>
    </div>
  );
}
