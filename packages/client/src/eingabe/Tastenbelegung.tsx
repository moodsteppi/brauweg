import { useEffect, useReducer, useRef, useState } from 'react';

import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { inApp } from '../laufzeit';
import { HbBlatt } from '../screens/HbBlatt';
import {
  SPIELE_MIT_TASTEN,
  beiAenderung,
  belegen,
  belegung,
  controllerFrei,
  padName,
  spielTasten,
  tastenName,
  zuruecksetzen,
} from './belegung';
import { ersteEingabe, usePadFamilie, usePadSchleife } from './pads';
import './tasten.css';

/**
 * Einstellungen → Tastenbelegung (Robin, 07.12.2026): erst die Spiele mit
 * Tasten, dann je Spiel jede Aktion mit Maus & Tastatur und Controller.
 * Antippen, neue Taste drücken, fertig — Esc bricht ab.
 *
 * Nicht in der App: Das einzige Spiel mit eigenen Tasten ist Kart, und das
 * gibt es dort noch nicht. Kommt es dazu, gehört der Abschnitt zurück.
 */
export function TastenbelegungAbschnitt(): React.JSX.Element | null {
  const [offen, setOffen] = useState<string | null>(null);
  if (inApp) return null;
  return (
    <section className="hb-blk">
      <h2 className="hb-ab">{t('tasten.titel')}</h2>
      <div className="hb-karte hb-einst-karte tb-spiele">
        {SPIELE_MIT_TASTEN.map((s) => (
          <button key={s.spiel} type="button" className="hb-kn" onClick={() => setOffen(s.spiel)}>
            {s.name}
          </button>
        ))}
      </div>
      <p className="hb-klein hb-ohne-rand">
        {t(controllerFrei() ? 'tasten.fuer.beides' : 'tasten.fuer.tastatur')}
      </p>
      {offen && <TastenBlatt spiel={offen} onClose={() => setOffen(null)} />}
    </section>
  );
}

/** „A oder B“ für den Vorleser. */
function oderListe(namen: readonly string[]): string {
  return namen.length ? namen.reduce((a, b) => tf('tasten.oder', { a, b })) : '';
}

type Warte = { aktion: string; art: 'tasten' | 'pad' };

export function TastenBlatt({ spiel, onClose }: { spiel: string; onClose: () => void }): React.JSX.Element {
  const def = spielTasten(spiel);
  const [, neuZeichnen] = useReducer((n: number) => n + 1, 0);
  useEffect(() => beiAenderung(neuZeichnen), []);
  const [warte, setWarte] = useState<Warte | null>(null);
  const mitPad = controllerFrei();
  // Steckt ein Controller, heißen die Knöpfe wie auf ihm (PlayStation ✕/○, Switch B/A …), sonst wie bei Xbox.
  const familie = usePadFamilie() ?? 'xbox';
  const bel = belegung(spiel);

  // Tastatur: die nächste Taste gilt. Im Einfangen, damit Esc nicht zugleich das Blatt schließt.
  useEffect(() => {
    if (warte?.art !== 'tasten') return;
    const taste = (e: KeyboardEvent): void => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key !== 'Escape') belegen(spiel, warte.aktion, 'tasten', e.key.toLowerCase());
      setWarte(null);
    };
    window.addEventListener('keydown', taste, true);
    return () => window.removeEventListener('keydown', taste, true);
  }, [warte, spiel]);

  // Controller: erst loslassen, dann zählt die nächste Eingabe — sonst belegte ein noch gehaltener Knopf sofort.
  const losgelassen = useRef(false);
  useEffect(() => {
    losgelassen.current = false;
  }, [warte]);
  usePadSchleife(warte?.art === 'pad', (pads) => {
    if (!warte) return;
    const eingaben = pads.map(ersteEingabe).filter((e) => e !== null);
    if (!losgelassen.current) {
      losgelassen.current = eingaben.length === 0;
      return;
    }
    const erste = eingaben[0];
    if (erste) {
      belegen(spiel, warte.aktion, 'pad', erste);
      setWarte(null);
    }
  });

  if (!def) return <HbBlatt titel={t('tasten.titel')} onClose={onClose}><p className="hb-klein">{t('tasten.keine')}</p></HbBlatt>;

  return (
    <HbBlatt titel={def.name} label={tf('tasten.aria', { spiel: def.name })} onClose={warte ? () => setWarte(null) : onClose}>
      <div className={`tb-tabelle${mitPad ? '' : ' is-ohne-pad'}`} data-pad-spiel={warte?.art === 'pad' || undefined} role="table" aria-label={tf('tasten.aria', { spiel: def.name })}>
        <div className="tb-zeile tb-kopf" role="row">
          <span role="columnheader">{t('tasten.spalte.aktion')}</span>
          <span role="columnheader">{t('tasten.spalte.tastatur')}</span>
          {mitPad && <span role="columnheader">{t('tasten.spalte.controller')}</span>}
        </div>
        {def.aktionen.map((a) => {
          const b = bel[a.id]!;
          const wartetT = warte?.aktion === a.id && warte.art === 'tasten';
          const wartetP = warte?.aktion === a.id && warte.art === 'pad';
          return (
            <div className="tb-zeile" role="row" key={a.id}>
              <span role="cell">{a.name}</span>
              <span role="cell">
                <button
                  type="button"
                  className={`hb-kn tb-taste${wartetT ? ' is-gold' : ''}`}
                  aria-label={tf('tasten.aria.tastatur', { aktion: a.name, belegung: oderListe(b.tasten.map(tastenName)) })}
                  onClick={() => setWarte(wartetT ? null : { aktion: a.id, art: 'tasten' })}
                >
                  {wartetT ? t('tasten.warte.taste') : b.tasten.map(tastenName).join(' / ')}
                </button>
              </span>
              {mitPad && (
                <span role="cell">
                  <button
                    type="button"
                    className={`hb-kn tb-taste${wartetP ? ' is-gold' : ''}`}
                    aria-label={tf('tasten.aria.controller', { aktion: a.name, belegung: oderListe(b.pad.map((p) => padName(p, familie))) })}
                    onClick={() => setWarte(wartetP ? null : { aktion: a.id, art: 'pad' })}
                  >
                    {wartetP ? t('tasten.warte.knopf') : b.pad.map((p) => padName(p, familie)).join(' / ')}
                  </button>
                </span>
              )}
            </div>
          );
        })}
      </div>
      <p className="hb-klein">
        {warte
          ? warte.art === 'pad'
            ? t('tasten.hilfe.pad')
            : t('tasten.hilfe.tasten')
          : t('tasten.hilfe.start')}
      </p>
      <button
        type="button"
        className="hb-kn tb-zurueck"
        onClick={() => {
          setWarte(null);
          zuruecksetzen(spiel);
        }}
      >
        {t('tasten.zuruecksetzen')}
      </button>
    </HbBlatt>
  );
}
