/**
 * Die Karte zum Nachsehen vor dem Spiel: das Haus mit allem, was dort immer am selben Ort ist, und was die Zeichen heißen. Wer auf eines tippt,
 * sieht nur noch diese Sorte und liest, wozu sie gut ist; noch einmal, und alles ist wieder da.
 */
import { useEffect, useState, type ReactNode } from 'react';

import { t } from '../../../i18n';
import { Symbol } from '../../oberflaeche/rahmen/Symbole';
import './jagd.css';
import { Hausplan, ZEICHEN, type Zeichen } from './Minikarte';
import './rahmen.css';

const SORTEN: readonly Zeichen[] = ['karton', 'kasten', 'ausgang', 'streich', 'tunnel', 'rohr', 'tor'];

export function Kartenschau({ onZu }: { onZu: () => void }): ReactNode {
  const [nur, setNur] = useState<Zeichen | null>(null);
  useEffect(() => {
    const taste = (e: KeyboardEvent): void => { if (e.key === 'Escape') onZu(); };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [onZu]);
  return (
    <div className="skj-schirm skj-kartenschau" role="dialog" aria-modal="true" aria-label={t('schuhkarton.karte')}>
      <div className="skj-hausplan"><Hausplan nur={nur} /></div>
      <p aria-live="polite">{t(nur ? `schuhkarton.karte.${nur}` : 'schuhkarton.karte.tipp')}</p>
      <div className="skj-sorten">
        {SORTEN.map((z) => <button key={z} type="button" aria-pressed={nur === z} onClick={() => setNur(nur === z ? null : z)}><svg viewBox="-5 -5 10 10" aria-hidden="true">{ZEICHEN[z]}</svg>{t(`schuhkarton.karte.sorte.${z}`)}</button>)}
      </div>
      <footer><button type="button" className="sk-haupt" data-pad-haupt onClick={onZu}><Symbol art="haken" />{t('schuhkarton.fertig')}</button></footer>
    </div>
  );
}
