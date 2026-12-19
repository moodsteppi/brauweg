/**
 * BroLegends: die Startwahl (Tom, 19.12.2026) — vor dem Kampf wählt jeder seinen Auto-Angriff aus allen sechs.
 *
 * Sechs Karten, je Element eine: Bild, Name, eine Zeile, und Schaden, Takt und Reichweite als Zahlen. Solange die
 * Wahl läuft, steht die Welt (`startUhr` in kern/welt.ts). Online läuft dabei eine Frist: Wer sie verstreichen
 * lässt, bekommt einen Auto-Angriff zugelost. Allein gibt es keine Frist.
 *
 * Das Bild kommt über `Siegel`: das gemalte aus `bilder/faehigkeiten/auto-<element>.webp`, sobald es da ist, sonst
 * die Zeichnung aus `Zeichen.tsx`. Keine Emojis (docs/BROLEGENDS.md).
 */

import { useEffect, useState } from 'react';

import { AUTOANGRIFFE, taktWort, weiteWort } from './kern/autoangriff';
import { ELEMENTE, ELEMENT_REIHE, type Element, elementZeichen } from './kern/elemente';
import { klang } from './klang';
import { Siegel } from './Siegel';
import stil from './startwahl.module.css';

export interface StartwahlProps {
  /** Der schon gewählte Auto-Angriff (vom Kern oder vom Gastgeber bestätigt), `null` = noch keiner. */
  gewaehlt: Element | null;
  /** Sekunden bis zum Losen, `null` = ohne Frist (allein). */
  rest: number | null;
  /** Auf wie viele andere noch gewartet wird — für die Zeile nach der eigenen Wahl. */
  offen: number;
  breit?: boolean;
  onWaehle: (element: Element) => void;
}

export function Startwahl({ gewaehlt, rest, offen, breit, onWaehle }: StartwahlProps): React.JSX.Element {
  /** Als Gast: schon getippt, der Gastgeber hat es noch nicht bestätigt. */
  const [getippt, setGetippt] = useState<Element | null>(null);
  const fest = gewaehlt ?? getippt;

  const waehle = (e: Element): void => {
    if (fest) return;
    klang.tipp();
    setGetippt(e);
    onWaehle(e);
  };

  // Am Rechner: 1 bis 6 wählen.
  useEffect(() => {
    if (!breit || fest) return undefined;
    const taste = (ev: KeyboardEvent): void => {
      const e = ELEMENT_REIHE[Number(ev.key) - 1];
      if (e && !ev.repeat) waehle(e);
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [breit, fest]);

  return (
    <div className={stil.grund} role="dialog" aria-label="Auto-Angriff wählen" data-breit={breit ? '' : undefined}>
      <div className={stil.tafel}>
        <header className={stil.kopf}>
          <div>
            <h2>Wähle deinen Auto-Angriff</h2>
            <p>Er hat ein Element und zählt für dessen Bonus mit. Du startest auf Stufe 0 — die erste Fähigkeit gibt es auf Stufe 1.</p>
          </div>
          {rest !== null && !fest && (
            <span className={stil.frist} data-knapp={rest <= 5 ? '' : undefined} aria-label={`Noch ${Math.ceil(rest)} Sekunden`}>
              {Math.ceil(rest)}
            </span>
          )}
        </header>
        <div className={stil.karten}>
          {ELEMENT_REIHE.map((e, i) => {
            const a = AUTOANGRIFFE[e];
            const el = ELEMENTE[e];
            return (
              <button
                key={e}
                type="button"
                className={stil.karte}
                style={{ '--farbe': el.farbe } as React.CSSProperties}
                data-gewaehlt={fest === e ? '' : undefined}
                data-matt={fest && fest !== e ? '' : undefined}
                disabled={!!fest}
                onClick={() => waehle(e)}
                aria-label={`${a.name} wählen, Element ${el.name}: ${a.kurz} Schaden ${a.schaden}, Takt ${taktWort(a)}, Reichweite ${weiteWort(a)}`}
                title={breit ? a.text : undefined}
              >
                <span className={stil.band}>
                  <Siegel gruppe="elemente" name={e} zeichen={elementZeichen(e)} farbe={el.farbe} groesse={20} form="rund" />
                  <b>{el.name}</b>
                  {breit && <kbd>{i + 1}</kbd>}
                </span>
                <span className={stil.bild}>
                  <Siegel gruppe="faehigkeiten" name={a.id} farbe={el.farbe} groesse={breit ? 84 : 56} lebendig={fest === e || !fest} />
                </span>
                <span className={stil.titel}>{a.name}</span>
                <span className={stil.text}>{a.kurz}</span>
                <span className={stil.zahlen}>
                  <span>
                    <small>Schaden</small>
                    <b>{a.schaden}</b>
                  </span>
                  <span>
                    <small>Takt</small>
                    <b>{taktWort(a)}</b>
                  </span>
                  <span>
                    <small>{a.nah ? 'Nähe' : 'Weite'}</small>
                    <b>{a.nah ? `${String(a.reichweite).replace('.', ',')} m` : weiteWort(a)}</b>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <footer className={stil.fuss}>
          {fest ? (
            <span>
              <b>{AUTOANGRIFFE[fest].name}</b> gewählt.{offen > 0 ? ` Warte auf ${offen === 1 ? 'den Gegner' : 'die anderen'} …` : ' Gleich geht es los.'}
            </span>
          ) : (
            <span>{breit ? '1 bis 6 oder klicken.' : 'Tippe eine Karte an.'}{rest !== null ? ' Wer nicht wählt, bekommt einen zugelost.' : ''}</span>
          )}
        </footer>
      </div>
    </div>
  );
}
