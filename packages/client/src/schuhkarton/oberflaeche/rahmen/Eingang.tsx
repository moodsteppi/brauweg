/** Der Eingang: sofort spielen, Raum anlegen, Raum beitreten. Mehr entscheidet man hier nicht. */
import { useState, type FormEvent, type ReactNode } from 'react';

import { CODE_LAENGE, CODE_MUSTER, CODE_ZEICHEN, NAME_LAENGE } from '@brauweg/schuhkarton-kern/jagd/protokoll';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { apiBase } from '../../../laufzeit';
import { Titelbild } from './Bilder';
import type { Rollenwahl } from './rollen';

/** Kleinschreibung und Leerzeichen verzeihen; was in keinem Code vorkommt, fällt weg. */
export const saubererCode = (roh: string): string =>
  [...roh.toUpperCase()].filter((c) => CODE_ZEICHEN.includes(c)).join('').slice(0, CODE_LAENGE);

const ROLLEN = [['mensch', 'schuhkarton.rolle.mensch'], ['alien', 'schuhkarton.rolle.alien'], ['zufall', 'schuhkarton.rolle.zufall']] as const;
const ABLAGE = 'schuhkarton-rolle';
function gemerkteRolle(): Rollenwahl {
  try { const r = localStorage.getItem(ABLAGE); if (r === 'alien' || r === 'zufall') return r; } catch { /* dann die Vorgabe */ }
  return 'mensch';
}

export interface EingangProps {
  name: string | null;
  setName: (n: string) => void;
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
    <div className="sk-eingang">
      <div className="sk-eingang-bild"><Titelbild insel /></div>
      <a href={`${apiBase}/`} className="sk-zurueck" aria-label={t('schuhkarton.startseite')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      </a>
      <button type="button" className="sk-still sk-eingang-hilfe" onClick={() => p.onAnleitung(rolle)}>{t('schuhkarton.anleitung')}</button>
      <main className="sk-eingang-wahl">
        <h1>{t('schuhkarton.titel')}</h1>
        <p className="sk-vorrede">{t('schuhkarton.vorrede')}</p>
        {p.meldung && <p className="sk-hinweis" role="alert">{p.meldung}</p>}
        {p.onZurueckZumPlatz && <button type="button" className="sk-haupt" onClick={p.onZurueckZumPlatz}>{t('schuhkarton.nochmalVersuchen')}</button>}
        {mitLink ? (
          <button type="button" className="sk-haupt sk-riesig" disabled={p.beschaeftigt} onClick={p.onBeitreten}>{tf('schuhkarton.raumCodeBeitreten', { code: p.code })}</button>
        ) : !tippt && (
          <>
            <div className="sk-schalter" role="radiogroup" aria-label={t('schuhkarton.ichSpiele')}>
              {ROLLEN.map(([r, text]) => (
                <button key={r} type="button" role="radio" aria-checked={rolle === r} onClick={() => waehle(r)}>{t(text)}</button>
              ))}
            </div>
            <button type="button" className="sk-haupt sk-riesig" disabled={p.beschaeftigt} onClick={() => p.onSofort(rolle)}>{t('schuhkarton.sofort')}</button>
          </>
        )}
        {tippt ? (
          <form className="sk-eingang-code" onSubmit={absenden}>
            <input value={p.code} placeholder={t('schuhkarton.code')} aria-label={t('schuhkarton.code')} autoFocus inputMode="text" autoCapitalize="characters"
              autoComplete="off" spellCheck={false} className="sk-code-feld" onChange={(e) => p.setCode(saubererCode(e.target.value))} />
            <button type="submit" className="sk-haupt" disabled={p.beschaeftigt || !gueltig}>{t('schuhkarton.mitspielen')}</button>
            <button type="button" onClick={() => setTippt(false)}>{t('schuhkarton.zurueck')}</button>
          </form>
        ) : (
          <div className="sk-paar">
            <button type="button" disabled={p.beschaeftigt} onClick={p.onAnlegen}>{t('schuhkarton.raumAnlegen')}</button>
            <button type="button" disabled={p.beschaeftigt} onClick={() => setTippt(true)}>{t('schuhkarton.raumBeitreten')}</button>
          </div>
        )}
        <label className="sk-name">{t('schuhkarton.name')}
          <input value={p.name ?? ''} maxLength={NAME_LAENGE} autoComplete="nickname" onChange={(e) => p.setName(e.target.value)} />
        </label>
        {p.beschaeftigt && <p className="sk-eingang-lage" role="status">{t('schuhkarton.verbinde')}</p>}
      </main>
    </div>
  );
}
