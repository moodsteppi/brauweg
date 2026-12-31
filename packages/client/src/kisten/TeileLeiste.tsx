import { useState } from 'react';

import { ApiError, api, type SammelStueck } from '../api';
import { t, zahl } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { jokerBild, sammelName, teilBild } from './kisten';

import './teile-leiste.css';

/**
 * Teile-Stand eines Skins oder Emotes im Spind, mit Joker und Auffüllen
 * (Kisten-Rework: „Spind mit Teile-Balken und Joker").
 *
 * Zahlen und Preis kommen aus der Kisten-Übersicht des Servers (`hat`,
 * `benoetigt`, `auffuellenPreis`); wie viele Joker es braucht, ist nur
 * „so viele, wie fehlen, höchstens so viele, wie da sind". Beides ist eine
 * Aktion mit Folgen (Joker weg, Edelsteine weg) und wird deshalb einmal
 * nachgefragt — ein verrutschter Daumen soll keinen legendären Joker kosten.
 */
export function TeileLeiste({
  stueck,
  joker,
  edelsteine,
  gems,
  onGeaendert,
}: {
  stueck: SammelStueck;
  /** Joker derselben Seltenheit im Vorrat. */
  joker: number;
  /** Gibt es hier Edelsteine (nicht in der App)? Sonst kein Auffüllen. */
  edelsteine: boolean;
  gems: number;
  onGeaendert: (meldung?: string) => void;
}): React.JSX.Element | null {
  const [frage, setFrage] = useState<'joker' | 'auffuellen' | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  if (stueck.besitzt) return null;

  const fehlt = Math.max(0, stueck.benoetigt - stueck.hat);
  const jokerNutzbar = Math.min(joker, fehlt);
  const name = sammelName(stueck.id);
  const anteil = Math.min(100, Math.round((stueck.hat / Math.max(1, stueck.benoetigt)) * 100));

  const ausfuehren = (aktion: () => Promise<{ fertig?: boolean }>): void => {
    setLaeuft(true);
    setFehler(null);
    void aktion()
      .then((r) => {
        setFrage(null);
        onGeaendert(r.fertig ? tf('kisten.teile.fertig', { name }) : undefined);
      })
      .catch((err: unknown) => setFehler(err instanceof ApiError ? t(err.messageKey) : t('kisten.fehler')))
      .finally(() => setLaeuft(false));
  };

  return (
    <div className="tl" data-stufe={stueck.stufe}>
      <span className="tl-stand" aria-label={tf('kisten.teile.aria', { name, hat: stueck.hat, benoetigt: stueck.benoetigt })}>
        <img src={teilBild(stueck.stufe, stueck.art)} alt="" />
        <span className="tl-balken" aria-hidden="true">
          <i style={{ width: `${anteil}%` }} />
          <b>{tf('kisten.teile.stand', { hat: stueck.hat, benoetigt: stueck.benoetigt })}</b>
        </span>
      </span>
      <span className="tl-knoepfe">
        {jokerNutzbar > 0 && (
          <button type="button" className="tl-knopf" disabled={laeuft} onClick={() => setFrage('joker')}>
            <img src={jokerBild(stueck.stufe)} alt="" />
            {tn('kisten.teile.joker', jokerNutzbar)}
          </button>
        )}
        {edelsteine && stueck.auffuellenPreis > 0 && (
          <button type="button" className="tl-knopf is-blau" disabled={laeuft} onClick={() => setFrage('auffuellen')}>
            {t('kisten.teile.auffuellen')}
            <img src="/hub/symbol-edelstein.webp" alt="" />
            {zahl(stueck.auffuellenPreis)}
          </button>
        )}
      </span>
      {fehler && !frage && (
        <p className="tl-fehler" role="alert">
          {fehler}
        </p>
      )}
      <p className="tl-hinweis">{t('kisten.teile.hinweis')}</p>

      {frage && (
        <div className="sp-frage-grund" onClick={() => !laeuft && setFrage(null)}>
          <div className="sp-frage" role="alertdialog" aria-label={name} onClick={(e) => e.stopPropagation()}>
            <img className="sp-frage-bild" src={frage === 'joker' ? jokerBild(stueck.stufe) : teilBild(stueck.stufe, stueck.art)} alt="" />
            <h2>{name}</h2>
            <p>
              {frage === 'joker'
                ? tn('kisten.teile.joker', jokerNutzbar)
                : tf('kisten.teile.auffuellenFrage', { n: fehlt, name, preis: zahl(stueck.auffuellenPreis) })}
            </p>
            {frage === 'auffuellen' && gems < stueck.auffuellenPreis && <p className="sp-fehler">{t('kisten.abkuerzen.fehlt')}</p>}
            {fehler && <p className="sp-fehler">{fehler}</p>}
            <div className="sp-frage-knoepfe">
              <button type="button" className="sp-holz" disabled={laeuft} onClick={() => setFrage(null)} autoFocus>
                {t('kisten.spaeter')}
              </button>
              <button
                type="button"
                className="sp-gold sp-gold-klein"
                disabled={laeuft || (frage === 'auffuellen' && gems < stueck.auffuellenPreis)}
                onClick={() =>
                  frage === 'joker'
                    ? ausfuehren(() => api.jokerEinsetzen(stueck.id, jokerNutzbar))
                    : ausfuehren(() => api.teileAuffuellen(stueck.id).then(() => ({ fertig: true })))
                }
              >
                {laeuft ? '…' : frage === 'joker' ? t('kisten.boosts.einsetzen') : t('kisten.teile.auffuellen')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Schmaler Teile-Balken für eine Kachel im Raster. */
export function KachelTeile({ stueck }: { stueck: SammelStueck }): React.JSX.Element | null {
  if (stueck.besitzt || stueck.hat === 0) return null;
  const anteil = Math.min(100, Math.round((stueck.hat / Math.max(1, stueck.benoetigt)) * 100));
  return (
    <span className="tl-kachel" aria-hidden="true">
      <i style={{ width: `${anteil}%` }} />
      <b>
        {stueck.hat}/{stueck.benoetigt}
      </b>
    </span>
  );
}
