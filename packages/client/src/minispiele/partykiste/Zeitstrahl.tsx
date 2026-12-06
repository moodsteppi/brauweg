/**
 * Zeitstrahl — die Ansicht (seit dem 06.12.2026, Robins Entscheidung).
 *
 * Vier Ereignisse ohne Jahr; man tippt sie in der Reihenfolge an, die man
 * fuer richtig haelt (1. bis 4.), kann den letzten Tipp zuruecknehmen und
 * gibt ab. Die Jahre kommen erst mit dem Ergebnis aus der Sicht — vorher hat
 * dieser Bildschirm sie schlicht nicht. Treffer je Spieler zaehlt das Modul
 * (`treffer`), nicht diese Datei.
 *
 * Eigene Datei neben `Runden.tsx`, aus demselben Grund wie Wellenlaenge.tsx.
 */

import { useState } from 'react';

import { Buehne, Wahl, Wartet, namenFuer, type RundenProps } from './Runden';
import type { ZeitstrahlSicht } from './sicht';
import { tz } from './text';
import './neue-spiele.css';

export function ZeitstrahlRunde({ sicht, sitze, sende }: RundenProps): React.JSX.Element {
  const daten = sicht.daten as ZeitstrahlSicht;
  const auf = daten.richtig !== null;
  const [folge, setFolge] = useState<string[]>([]);
  const abgegeben = daten.meineFolge !== null;
  const darf = !auf && !abgegeben && sicht.sitz >= 0 && !sicht.ausgestiegen.includes(sicht.sitz);

  if (auf) {
    const richtig = daten.richtig ?? [];
    const treffer = daten.treffer ?? [];
    return (
      <>
        <Buehne
          oben={tz('zeitstrahl.richtig')}
          gross={
            <ol className="pk-zeitstrahl">
              {richtig.map((e) => (
                <li key={e.id} className="pk-zeitstrahl-ereignis">
                  <strong className="pk-zeitstrahl-jahr">{e.jahr}</strong> <span>{e.text}</span>
                </li>
              ))}
            </ol>
          }
          ton="gut"
        />
        <ul className="pk-liste">
          {treffer.map((t, sitz) =>
            sicht.ausgestiegen.includes(sitz) ? null : (
              <li key={sitz} data-gut={t === richtig.length ? '' : undefined}>
                <span>{namenFuer(sitze, sitz)}</span>
                <span className="muted">{t < 0 ? tz('zeitstrahl.nichts') : tz('zeitstrahl.treffer', { n: t, von: richtig.length })}</span>
              </li>
            ),
          )}
        </ul>
      </>
    );
  }

  /* Was angezeigt wird: die eigene abgegebene Folge, sonst die angetippte. */
  const gesetzt = daten.meineFolge ?? folge;
  return (
    <>
      <Buehne gross={<span className="pk-frage">{tz('zeitstrahl.antippen')}</span>} />
      <Wahl weit>
        {daten.ereignisse.map((e) => {
          const stelle = gesetzt.indexOf(e.id);
          return (
            <button
              key={e.id}
              type="button"
              className="pk-knopf is-antwort pk-zeitstrahl-knopf"
              data-gewaehlt={stelle >= 0 ? '' : undefined}
              disabled={!darf || stelle >= 0}
              onClick={() => setFolge((alt) => (alt.includes(e.id) ? alt : [...alt, e.id]))}
            >
              {stelle >= 0 ? <strong className="pk-zeitstrahl-stelle">{stelle + 1}.</strong> : null} {e.text}
            </button>
          );
        })}
      </Wahl>
      {darf ? (
        <Wahl>
          <button type="button" className="pk-knopf" disabled={folge.length === 0} onClick={() => setFolge((alt) => alt.slice(0, -1))}>
            {tz('zeitstrahl.zuruecknehmen')}
          </button>
          <button
            type="button"
            className="pk-knopf is-haupt"
            disabled={folge.length !== daten.ereignisse.length}
            onClick={() => sende({ art: 'zeitfolge', folge })}
          >
            {tz('zeitstrahl.abgeben')}
          </button>
        </Wahl>
      ) : (
        <>
          {abgegeben ? <p className="pk-busfrage">{tz('zeitstrahl.abgegeben')}</p> : null}
          <Wartet sicht={sicht} />
        </>
      )}
    </>
  );
}
