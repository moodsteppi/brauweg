/**
 * Freunde einladen. Auch hier rollt nichts: Sind es mehr, als auf den Schirm passen, blättert man. Die Liste kommt aus der Plattform (`/gruppe`, derselbe Abruf wie auf der Startseite).
 * Eine Einladung mit Mitteilung kennt der Server nur für Tische und Gruppen, nicht für diesen Raum; deshalb
 * geht der Link hier über das Gerät hinaus.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Lobby } from '@brauweg/schuhkarton-kern/jagd/protokoll';

import { ApiError, gruppeApi, type GruppenFreund } from '../../../api';
import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { qrMatrix, qrPfad } from '../../../minispiele/partykiste/qr';
import { Symbol } from './Symbole';
import { raumLink, teileRaum } from './teilen';

const TAKT_MS = 10_000;
/** So hoch ist eine Zeile, so hoch die Leiste zum Blättern samt Abstand (Punkte; dieselben Maße stehen in rahmen.css). */
const ZEILE = 50, BLATTLEISTE = 50;

/** Wie viele auf ein Blatt passen. Wo sich nichts messen lässt, alle. */
export function jeBlatt(anzahl: number, frei: number): number {
  if (frei <= 0 || anzahl * ZEILE <= frei) return Math.max(1, anzahl);
  return Math.max(1, Math.floor((frei - BLATTLEISTE) / ZEILE));
}

export function Freunde({ lobby, onZu }: { lobby: Lobby; onZu: () => void }): ReactNode {
  const [freunde, setFreunde] = useState<GruppenFreund[] | null>(null);
  const [fehler, setFehler] = useState<'gast' | 'fehler' | null>(null);
  const [antwort, setAntwort] = useState<string | null>(null);
  const [blatt, setBlatt] = useState(0), [frei, setFrei] = useState(0);
  const zu = useRef<HTMLButtonElement>(null), blende = useRef<HTMLDivElement>(null), fenster = useRef<HTMLDivElement>(null), feld = useRef<HTMLDivElement>(null), meldung = useRef<HTMLParagraphElement>(null);
  const link = raumLink(lobby);
  const qr = useMemo(() => { const m = qrMatrix(link); return { pfad: qrPfad(m), n: m.length }; }, [link]);

  useEffect(() => {
    let da = true;
    const frage = (): void => {
      if (document.hidden) return;
      void gruppeApi.abruf().then(
        (a) => { if (da) { setFehler(null); setFreunde([...a.freunde].sort((x, y) => Number(y.online) - Number(x.online) || x.name.localeCompare(y.name))); } },
        (e: unknown) => { if (da) setFehler(e instanceof ApiError && e.status === 401 ? 'gast' : 'fehler'); },
      );
    };
    frage();
    const takt = setInterval(frage, TAKT_MS);
    return () => { da = false; clearInterval(takt); };
  }, []);
  useEffect(() => {
    zu.current?.focus();
    const taste = (e: KeyboardEvent): void => { if (e.key === 'Escape') onZu(); };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [onZu]);

  const lade = async (f: GruppenFreund): Promise<void> => {
    const wie = await teileRaum(lobby);
    setAntwort(wie === 'kopiert' ? tf('schuhkarton.freunde.schicken', { name: f.name }) : wie === 'nein' ? t('schuhkarton.teilenGehtNicht') : null);
  };
  const imRaum = new Set(lobby.leute.map((p) => p.name));
  const liste = freunde?.filter((f) => !imRaum.has(f.name)) ?? [];
  // Wie hoch die Liste werden darf: der ganze Schirm ohne das, was im Fenster sonst noch steht. An der Liste selbst abgelesen, liefe die Rechnung im Kreis.
  useLayoutEffect(() => {
    const miss = (): void => {
      const [b, f, l] = [blende.current, fenster.current, feld.current];
      if (!b || !f || !l) return;
      const stil = getComputedStyle(b), innen = b.clientHeight - (parseFloat(stil.paddingTop) || 0) - (parseFloat(stil.paddingBottom) || 0);
      setFrei(Math.max(0, Math.floor(innen - (f.offsetHeight - l.offsetHeight) - (meldung.current ? meldung.current.offsetHeight + 8 : 0))));
    };
    miss();
    if (!blende.current || typeof ResizeObserver === 'undefined') return;
    const w = new ResizeObserver(miss);
    w.observe(blende.current);
    return () => w.disconnect();
  }, [antwort, liste.length]);
  const je = jeBlatt(liste.length, frei), blaetter = Math.max(1, Math.ceil(liste.length / je)), hier = Math.min(blatt, blaetter - 1);
  return (
    <div className="sk-blende" ref={blende} onClick={(e) => { if (e.target === e.currentTarget) onZu(); }}>
      <div className="sk-freunde" ref={fenster} role="dialog" aria-modal="true" aria-label={t('schuhkarton.freunde')}>
        <header>
          <h2>{t('schuhkarton.freunde')}</h2>
          <button ref={zu} type="button" className="sk-still" data-pad-zurueck onClick={onZu}><Symbol art="zu" />{t('schuhkarton.schliessen')}</button>
        </header>
        <div className="sk-freunde-liste" ref={feld}>
          {fehler && !freunde ? <p>{fehler === 'gast' ? t('schuhkarton.freunde.gast') : t('schuhkarton.freunde.fehler')}</p>
            : !freunde ? <p role="status">{t('schuhkarton.freunde.laedt')}</p>
              : liste.length === 0 ? <p>{t('schuhkarton.freunde.keine')}</p>
                : (
                  <ul>
                    {liste.slice(hier * je, (hier + 1) * je).map((f) => (
                      <li key={f.id} data-online={f.online || undefined}>
                        <span><b>{f.name}</b><small>{f.online ? t('schuhkarton.freunde.online') : t('schuhkarton.freunde.offline')}</small></span>
                        <button type="button" aria-label={tf('schuhkarton.freunde.einladenWen', { name: f.name })} onClick={() => void lade(f)}><Symbol art="teilen" />{t('schuhkarton.freunde.einladen')}</button>
                      </li>
                    ))}
                  </ul>
                )}
          {blaetter > 1 && (
            <div className="sk-freunde-blatt" role="group" aria-label={t('schuhkarton.freunde')}>
              <button type="button" disabled={hier === 0} onClick={() => setBlatt(hier - 1)}><Symbol art="zurueck" /><span className="sk-wort">{t('schuhkarton.zurueck')}</span></button>
              <span role="status">{tf('schuhkarton.freunde.blatt', { n: hier + 1, alle: blaetter })}</span>
              <button type="button" disabled={hier === blaetter - 1} onClick={() => setBlatt(hier + 1)}><span className="sk-wort">{t('schuhkarton.weiter')}</span><Symbol art="zurueck" /></button>
            </div>
          )}
          {liste.length === 0 && <button type="button" className="sk-haupt" onClick={() => void teileRaum(lobby).then((w) => setAntwort(w === 'kopiert' ? t('schuhkarton.kopiert') : w === 'nein' ? t('schuhkarton.teilenGehtNicht') : null))}>{t('schuhkarton.teilen')}</button>}
          {antwort && <p ref={meldung} className="sk-hinweis" role="status">{antwort}</p>}
        </div>
        <figure className="sk-qr">
          <svg viewBox={`-2 -2 ${qr.n + 4} ${qr.n + 4}`} role="img" aria-label={link}><path d={qr.pfad} /></svg>
          <figcaption>{t('schuhkarton.freunde.scannen')}</figcaption>
        </figure>
      </div>
    </div>
  );
}
