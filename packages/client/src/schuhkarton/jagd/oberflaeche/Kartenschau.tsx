/**
 * Die Karte zum Nachsehen vor dem Spiel: das Haus mit allem, was dort immer am selben Ort ist. Wer auf der Karte ein Zeichen antippt, liest, was das ist und wozu es
 * gut ist. Darunter steht, was die Zeichen heißen: Dort angetippt, bleibt nur diese eine Sorte stehen; noch einmal, und alles ist wieder da.
 */
import { useEffect, useState, type ReactNode } from 'react';

import { t } from '../../../i18n';
import { Symbol } from '../../oberflaeche/rahmen/Symbole';
import './jagd.css';
import { dingtext, dingtitel, kartending, type Zeichen } from './kartendinge';
import { Hausplan, ZEICHEN } from './Minikarte';
import './rahmen.css';

const SORTEN: readonly Zeichen[] = ['karton', 'kasten', 'ausgang', 'streich', 'dach', 'tunnel', 'rohr', 'tor'];

export function Kartenschau({ onZu }: { onZu: () => void }): ReactNode {
  const [nur, setNur] = useState<Zeichen | null>(null), [gewaehlt, setGewaehlt] = useState<string | null>(null), ding = kartending(gewaehlt);
  useEffect(() => {
    const taste = (e: KeyboardEvent): void => { if (e.key === 'Escape') onZu(); };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [onZu]);
  const [titel, text] = ding ? [dingtitel(ding), dingtext(ding)] : nur ? [t(`schuhkarton.karte.sorte.${nur}`), t(`schuhkarton.karte.${nur}`)] : [null, t('schuhkarton.karte.tipp')];
  return (
    <div className="skj-schirm skj-kartenschau" role="dialog" aria-modal="true" aria-label={t('schuhkarton.karte')}>
      <div className="skj-hausplan"><Hausplan nur={nur} gewaehlt={gewaehlt} onWahl={setGewaehlt} /></div>
      <div className="skj-kartentext" aria-live="polite">{titel !== null && <h2>{titel}</h2>}<p>{text}</p></div>
      <div className="skj-sorten">
        {SORTEN.map((z) => <button key={z} type="button" aria-pressed={nur === z} onClick={() => { setNur(nur === z ? null : z); setGewaehlt(null); }}><svg viewBox="-5 -5 10 10" aria-hidden="true">{ZEICHEN[z]}</svg>{t(`schuhkarton.karte.sorte.${z}`)}</button>)}
      </div>
      <footer><button type="button" className="sk-haupt" data-pad-haupt onClick={onZu}><Symbol art="haken" />{t('schuhkarton.fertig')}</button></footer>
    </div>
  );
}
