/** Die Karte zum Nachsehen vor dem Spiel: Haus und Garten mit allem, was dort immer am selben Ort ist, daneben, was die Zeichen heißen. */
import { useEffect, type ReactNode } from 'react';

import { t } from '../../../i18n';
import { Symbol } from '../../oberflaeche/rahmen/Symbole';
import './jagd.css';
import { Hausplan, ZEICHEN, type Zeichen } from './Minikarte';
import './rahmen.css';

const LEGENDE: readonly Zeichen[] = ['karton', 'kasten', 'streich', 'ausgang', 'tunnel', 'rohr', 'tor'];

export function Kartenschau({ onZu }: { onZu: () => void }): ReactNode {
  useEffect(() => {
    const taste = (e: KeyboardEvent): void => { if (e.key === 'Escape') onZu(); };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [onZu]);
  return (
    <div className="skj-schirm skj-kartenschau" role="dialog" aria-modal="true" aria-label={t('schuhkarton.karte')}>
      <h2>{t('schuhkarton.karte.titel')}</h2>
      <Hausplan />
      <ul>{LEGENDE.map((z) => <li key={z}><svg viewBox="-5 -5 10 10" aria-hidden="true">{ZEICHEN[z]}</svg>{t(`schuhkarton.karte.${z}`)}</li>)}</ul>
      <footer><button type="button" className="sk-haupt" data-pad-haupt onClick={onZu}><Symbol art="haken" />{t('schuhkarton.fertig')}</button></footer>
    </div>
  );
}
