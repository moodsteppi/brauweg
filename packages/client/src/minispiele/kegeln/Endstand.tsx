/**
 * Der Endbildschirm einer Partie, gleich für allein, Online-Tisch und Fernseher:
 * Siegertreppchen, die übrigen Plätze, der Zettel und die Knöpfe. Konfetti gibt es,
 * wenn jemand allein vorn liegt bzw. eine neue Bestleistung steht.
 */
import type { Bogen } from '@brauweg/game-kegeln/wertung';
import { useEffect, useRef } from 'react';
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { Zettel } from './Zettel';

export interface EndPlatz { sitz: number; name: string; farbe: string; punkte: number; platz: number; verlassen?: boolean }

const KONFETTI = Array.from({ length: 24 }, (_, i) => ({
  links: (i * 37) % 100, verzug: (i % 8) * 0.18, dauer: 2.2 + (i % 5) * 0.35,
  farbe: ['#ffe27a', '#ff4fb3', '#41f3e6', '#2fd08a', '#ffffff'][i % 5],
}));

export function Endstand({ titel, untertitel, plaetze, boegen, durchgaenge, namen, farben, hinweis, feiern, kinder }: {
  titel: string; untertitel?: string; plaetze: readonly EndPlatz[]; boegen: readonly Bogen[]; durchgaenge: number;
  namen: readonly string[]; farben: readonly string[]; hinweis?: string | null; feiern?: boolean; kinder: React.ReactNode;
}): React.JSX.Element {
  const sortiert = [...plaetze].sort((a, b) => a.platz - b.platz || a.sitz - b.sitz);
  const treppe = sortiert.slice(0, 3);
  // Reihenfolge auf dem Treppchen: Zweiter links, Erster Mitte, Dritter rechts.
  const stufen = treppe.length <= 1 ? treppe : treppe.length === 2 ? [treppe[1]!, treppe[0]!] : [treppe[1]!, treppe[0]!, treppe[2]!];
  // Fokus auf die Überschrift, damit Tastatur und Screenreader beim Ergebnis landen (codex-Befund).
  const kopf = useRef<HTMLHeadingElement>(null);
  useEffect(() => { kopf.current?.focus(); }, []);
  const rest = sortiert.slice(3);
  return (
    <div className="kg-ergebnis kg-endstand" role="dialog" aria-modal="true" aria-label={t('kegeln.ende.ergebnis')}>
      {feiern && <div className="kg-konfetti" aria-hidden="true">{KONFETTI.map((k, i) => <i key={i} style={{ left: `${k.links}%`, animationDelay: `${k.verzug}s`, animationDuration: `${k.dauer}s`, background: k.farbe }} />)}</div>}
      <small>{t('kegeln.ende.kopf')}</small>
      <h2 ref={kopf} tabIndex={-1}>{titel}</h2>
      {untertitel && <p className="kg-end-unter">{untertitel}</p>}
      {hinweis && <p className="kg-rekord">{hinweis}</p>}
      {stufen.length > 0 && <div className={`kg-treppe ist-${stufen.length}`}>
        {stufen.map((p) => (
          <div key={p.sitz} className={`kg-stufe platz-${p.platz}`}>
            <span className="kg-stufe-name"><i style={{ background: p.farbe }} />{p.verlassen ? tf('kegeln.ende.gegangen', { name: p.name }) : p.name}</span>
            <strong>{p.punkte}</strong>
            <div className="kg-stufe-sockel"><b>{p.platz}</b></div>
          </div>
        ))}
      </div>}
      {rest.length > 0 && <ol className="kg-end-rest">{rest.map((p) => <li key={p.sitz}><b>{p.platz}.</b><i style={{ background: p.farbe }} />{p.verlassen ? tf('kegeln.ende.gegangen', { name: p.name }) : p.name}<strong>{p.punkte}</strong></li>)}</ol>}
      <div className="kg-zettel-scroll"><Zettel namen={namen} farben={farben} boegen={boegen} durchgaenge={durchgaenge} amZug={null} kompakt /></div>
      <div className="kg-zeile">{kinder}</div>
    </div>
  );
}
