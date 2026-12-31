/** Der Eingang: sofort spielen, Raum anlegen, Raum beitreten, dazu Anleitung und Karte zum Nachsehen. Den Namen bringt man mit, aus dem Konto. */
import { useState, type FormEvent, type ReactNode } from 'react';

import { CODE_LAENGE, CODE_MUSTER, CODE_ZEICHEN } from '@brauweg/schuhkarton-kern/jagd/protokoll';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { apiBase } from '../../../laufzeit';
import { Titelbild } from './Bilder';
import type { Rollenwahl } from './rollen';
import { Symbol } from './Symbole';

/** Kleinschreibung und Leerzeichen verzeihen; was in keinem Code vorkommt, fällt weg. */
export const saubererCode = (roh: string): string =>
  [...roh.toUpperCase()].filter((c) => CODE_ZEICHEN.includes(c)).join('').slice(0, CODE_LAENGE);

const ROLLEN = [['mensch', 'schuhkarton.rolle.mensch', 'mensch'], ['alien', 'schuhkarton.rolle.alien', 'alien'], ['zufall', 'schuhkarton.rolle.zufall', 'wuerfel']] as const;
const ABLAGE = 'schuhkarton-rolle';
function gemerkteRolle(): Rollenwahl {
  try { const r = localStorage.getItem(ABLAGE); if (r === 'alien' || r === 'zufall') return r; } catch { /* dann die Vorgabe */ }
  return 'mensch';
}

export interface EingangProps {
  /** Code aus dem Link, sonst leer. */
  code: string;
  setCode: (c: string) => void;
  beschaeftigt: boolean;
  meldung: string | null;
  /** Gibt es einen gemerkten Platz, zu dem man zurückkann? */
  onZurueckZumPlatz: (() => void) | null;
  onSofort: (r: Rollenwahl) => void;
  onAnlegen: () => void;
  onBeitreten: () => void;
  onAnleitung: (r: Rollenwahl) => void;
  onKarte: () => void;
}

export function Eingang(p: EingangProps): ReactNode {
  const [rolle, setRolle] = useState(gemerkteRolle);
  const [tippt, setTippt] = useState(false);
  const [ausLink] = useState(() => CODE_MUSTER.test(p.code));
  const waehle = (r: Rollenwahl): void => {
    setRolle(r);
    try { localStorage.setItem(ABLAGE, r); } catch { /* Nur Bequemlichkeit. */ }
  };
  const gueltig = CODE_MUSTER.test(p.code);
  const absenden = (e: FormEvent): void => { e.preventDefault(); if (gueltig) p.onBeitreten(); };
  const mitLink = ausLink && gueltig && !tippt;
  return (
    <div className="sk-ganz">
      <main className="sk-eingang">
        <div className="sk-eingang-bild"><Titelbild insel /></div>
        <a href={`${apiBase}/`} className="sk-zurueck" aria-label={t('schuhkarton.startseite')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </a>
        <div className="sk-eingang-kopf">
          <h1>{t('schuhkarton.titel')}</h1>
          {/* Beides steht am selben Platz: Käme die Zeile dazu, rückten die Knöpfe unter dem Finger weg. */}
          <div className="sk-eingang-text" data-verbindet={p.beschaeftigt || undefined}>
            <p className="sk-vorrede">{t('schuhkarton.vorrede')}</p>
            {p.beschaeftigt && <p className="sk-eingang-lage" role="status">{t('schuhkarton.verbinde')}</p>}
          </div>
          {p.meldung && <p className="sk-hinweis" role="alert">{p.meldung}</p>}
        </div>
        <div className="sk-eingang-wahl">
          {p.onZurueckZumPlatz && <button type="button" className="sk-haupt" onClick={p.onZurueckZumPlatz}><Symbol art="nochmal" />{t('schuhkarton.nochmalVersuchen')}</button>}
          {mitLink ? (
            <button type="button" className="sk-haupt sk-riesig" data-pad-haupt disabled={p.beschaeftigt} onClick={p.onBeitreten}><Symbol art="hinein" />{tf('schuhkarton.raumCodeBeitreten', { code: p.code })}</button>
          ) : !tippt && (
            <>
              <div className="sk-schalter" role="radiogroup" aria-label={t('schuhkarton.ichSpiele')}>
                {ROLLEN.map(([r, text, bild]) => (
                  <button key={r} type="button" role="radio" aria-checked={rolle === r} onClick={() => waehle(r)}><Symbol art={bild} />{t(text)}</button>
                ))}
              </div>
              <button type="button" className="sk-haupt sk-riesig" data-pad-haupt disabled={p.beschaeftigt} onClick={() => p.onSofort(rolle)}><Symbol art="los" />{t('schuhkarton.sofort')}</button>
            </>
          )}
          {tippt ? (
            <form className="sk-eingang-code" onSubmit={absenden}>
              <input value={p.code} placeholder={t('schuhkarton.code')} aria-label={t('schuhkarton.code')} autoFocus inputMode="text" autoCapitalize="characters"
                autoComplete="off" spellCheck={false} className="sk-code-feld" onChange={(e) => p.setCode(saubererCode(e.target.value))} />
              <button type="submit" className="sk-haupt" disabled={p.beschaeftigt || !gueltig}><Symbol art="hinein" />{t('schuhkarton.mitspielen')}</button>
              <button type="button" data-pad-zurueck onClick={() => setTippt(false)}><Symbol art="zurueck" />{t('schuhkarton.zurueck')}</button>
            </form>
          ) : (
            <div className="sk-paar">
              <button type="button" disabled={p.beschaeftigt} onClick={p.onAnlegen}><Symbol art="neu" />{t('schuhkarton.raumAnlegen')}</button>
              <button type="button" disabled={p.beschaeftigt} onClick={() => setTippt(true)}><Symbol art="hinein" />{t('schuhkarton.raumBeitreten')}</button>
            </div>
          )}
          {!tippt && (
            <div className="sk-paar">
              <button type="button" onClick={() => p.onAnleitung(rolle)}><Symbol art="anleitung" />{t('schuhkarton.anleitung')}</button>
              <button type="button" onClick={p.onKarte}><Symbol art="karte" />{t('schuhkarton.karte')}</button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
