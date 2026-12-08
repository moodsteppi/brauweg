import { useEffect, useReducer, useRef, useState } from 'react';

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
 */
export function TastenbelegungAbschnitt(): React.JSX.Element {
  const [offen, setOffen] = useState<string | null>(null);
  return (
    <section className="hb-blk">
      <h2 className="hb-ab">Tastenbelegung</h2>
      <div className="hb-karte hb-einst-karte tb-spiele">
        {SPIELE_MIT_TASTEN.map((s) => (
          <button key={s.spiel} type="button" className="hb-kn" onClick={() => setOffen(s.spiel)}>
            {s.name}
          </button>
        ))}
      </div>
      <p className="hb-klein hb-ohne-rand">
        {controllerFrei() ? 'Für Maus & Tastatur und Controller (Xbox, PlayStation per Bluetooth oder USB).' : 'Für Maus & Tastatur.'}
      </p>
      {offen && <TastenBlatt spiel={offen} onClose={() => setOffen(null)} />}
    </section>
  );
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

  if (!def) return <HbBlatt titel="Tastenbelegung" onClose={onClose}><p className="hb-klein">Dieses Spiel hat keine Tasten.</p></HbBlatt>;

  return (
    <HbBlatt titel={def.name} label={`Tastenbelegung ${def.name}`} onClose={warte ? () => setWarte(null) : onClose}>
      <div className={`tb-tabelle${mitPad ? '' : ' is-ohne-pad'}`} data-pad-spiel={warte?.art === 'pad' || undefined} role="table" aria-label={`Tastenbelegung ${def.name}`}>
        <div className="tb-zeile tb-kopf" role="row">
          <span role="columnheader">Aktion</span>
          <span role="columnheader">Maus &amp; Tastatur</span>
          {mitPad && <span role="columnheader">Controller</span>}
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
                  aria-label={`${a.name}: Tastatur ${b.tasten.map(tastenName).join(' oder ')}`}
                  onClick={() => setWarte(wartetT ? null : { aktion: a.id, art: 'tasten' })}
                >
                  {wartetT ? 'Taste drücken …' : b.tasten.map(tastenName).join(' / ')}
                </button>
              </span>
              {mitPad && (
                <span role="cell">
                  <button
                    type="button"
                    className={`hb-kn tb-taste${wartetP ? ' is-gold' : ''}`}
                    aria-label={`${a.name}: Controller ${b.pad.map((t) => padName(t, familie)).join(' oder ')}`}
                    onClick={() => setWarte(wartetP ? null : { aktion: a.id, art: 'pad' })}
                  >
                    {wartetP ? 'Knopf drücken …' : b.pad.map((t) => padName(t, familie)).join(' / ')}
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
            ? 'Drück den neuen Knopf auf dem Controller. Nochmal antippen bricht ab.'
            : 'Drück die neue Taste. Esc bricht ab.'
          : 'Antippen und die neue Taste drücken. Sie ersetzt die bisherige.'}
      </p>
      <button
        type="button"
        className="hb-kn tb-zurueck"
        onClick={() => {
          setWarte(null);
          zuruecksetzen(spiel);
        }}
      >
        Auf Standard zurücksetzen
      </button>
    </HbBlatt>
  );
}
