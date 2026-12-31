/**
 * Die ganze Anleitung auf einen Blick: drei kurze Bildfolgen je Rolle, daneben Titel und ein Satz. Vom Eingang aus zum Nachlesen, wer mag,
 * übt danach. Beim Betreten eines Raums ist sie zugleich der Ladeschirm (`laden`), bis man sie abstellt.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

import type { Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';
import './jagd.css';
import './rahmen.css';
import { Symbol } from '../../oberflaeche/rahmen/Symbole';
import { LERNBILDER } from './Lernbilder';
import { Steuerungswahl } from './Steuerungswahl';
import { Uebung } from './Uebung';

const ROLLEN = ['mensch', 'alien'] as const;

const ABLAGE = 'schuhkarton-anleitung';
/** Beim Laden kommt sie jedes Mal, bis jemand „Nicht mehr anzeigen“ tippt. Eine „1“ von früher hieß nur: schon einmal gesehen. */
export function anleitungAus(): boolean {
  // Ohne Ablage ließe sie sich nie abstellen; dann lieber gar nicht von selbst.
  try { return localStorage.getItem(ABLAGE) === 'aus'; } catch { return true; }
}
function stelleAnleitungAb(): void { try { localStorage.setItem(ABLAGE, 'aus'); } catch { /* siehe oben */ } }

export interface Ladestand {
  /** 0 bis 1; bei 1 kann es losgehen. */
  anteil: number;
  /** Die Rolle steht schon fest, die andere muss gerade niemand lesen. */
  fest: boolean;
  /** Danach beginnt gleich die Runde, sonst geht es in den Raum. */
  sofort: boolean;
}
/** So lange wartet der Ladeschirm höchstens auf die Modelle (Millisekunden). Was dann fehlt, wird beim Start gebaut. */
const LAEDT_HOECHSTENS = 8000;

export function Anleitung({ rolle: erste, laden = null, onFertig }: {
  rolle: Rolle;
  laden?: Ladestand | null;
  onFertig: () => void;
}): ReactNode {
  const [zuLange, setZuLange] = useState(false), laedt = laden !== null;
  useEffect(() => {
    if (!laedt) return;
    const uhr = setTimeout(() => setZuLange(true), LAEDT_HOECHSTENS);
    return () => clearTimeout(uhr);
  }, [laedt]);
  const [rolle, setRolle] = useState(erste), [uebt, setUebt] = useState(false);
  useEffect(() => {
    if (uebt) return;
    const taste = (e: KeyboardEvent): void => { if (e.key === 'Escape' && !laedt) onFertig(); };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [laedt, uebt, onFertig]);
  if (uebt) return <Uebung rolle={rolle} onFertig={onFertig} />;
  const fertig = laden === null || laden.anteil >= 1 || zuLange;
  return (
    <div className="skj-schirm skj-anleitung" role="dialog" aria-modal="true" aria-label={t('schuhkarton.anleitung')}>
      <header>
        <h2>{t(`schuhkarton.jagd.anleitung.${rolle}`)}</h2>
        {!laden?.fest && (
          <div className="skj-wahl" role="radiogroup" aria-label={t('schuhkarton.anleitung')}>
            {ROLLEN.map((r) => <button key={r} type="button" role="radio" aria-checked={rolle === r} onClick={() => setRolle(r)}><Symbol art={r} />{t(`schuhkarton.rolle.${r}`)}</button>)}
          </div>
        )}
      </header>
      <ol key={rolle}>
        {LERNBILDER[rolle].map((bild, i) => <li key={i}>{bild}<div><h3>{t(`schuhkarton.jagd.anleitung.${rolle}.${i + 1}.titel`)}</h3><p>{t(`schuhkarton.jagd.anleitung.${rolle}.${i + 1}`)}</p></div></li>)}
      </ol>
      <footer>
        <Steuerungswahl rolle={rolle} />
        {laden === null ? (
          <>
            <button type="button" onClick={() => setUebt(true)}><Symbol art="ziel" />{t('schuhkarton.jagd.anleitung.ueben')}</button>
            <button type="button" className="sk-haupt" data-pad-haupt onClick={onFertig}><Symbol art="haken" />{t('schuhkarton.fertig')}</button>
          </>
        ) : (
          <>
            <button type="button" className="skj-nicht-mehr" onClick={() => { stelleAnleitungAb(); onFertig(); }}><Symbol art="nichtMehr" />{t('schuhkarton.jagd.anleitung.nichtMehr')}</button>
            <button type="button" className="sk-haupt skj-laedt" data-pad-haupt disabled={!fertig} style={{ '--geladen': fertig ? 1 : laden.anteil } as CSSProperties} onClick={onFertig}>
              {fertig ? <><Symbol art={laden.sofort ? 'los' : 'weiter'} />{t(laden.sofort ? 'schuhkarton.losSpielen' : 'schuhkarton.inDenRaum')}</> : t('schuhkarton.laedt')}
            </button>
          </>
        )}
      </footer>
    </div>
  );
}
