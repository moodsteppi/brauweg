/**
 * Wellenlaenge — die Ansicht (seit dem 06.12.2026, Robins Entscheidung).
 *
 * Eigene Datei neben `Runden.tsx`, weil die Tischansicht parallel neu
 * gestaltet wird; die Weiche dort haengt nur ein. Dieselben Grundsaetze:
 * Buehne oben, Eingabe darunter, KEINE nachgebildete Regel. Wer den Hinweis
 * gibt, steht in der Sicht (`geber`), das Ziel auch — und zwar nur beim Geber
 * und in der Aufloesung. Punkte und Schluecke kommen fertig als
 * `rundenPunkte`/`rundenSchlucke`; hier wird nur der Abstand angezeigt.
 */

import { useState } from 'react';

import { Buehne, Wahl, Wartet, namenFuer, type RundenProps } from './Runden';
import type { WellenlaengeSicht } from './sicht';
import { tz } from './text';
import './neue-spiele.css';

/** Die Skala mit Polen, Ziel und Zeigern — eine Leiste, kein Bild. */
function Skala({
  daten,
  ziel,
  marken,
}: {
  daten: WellenlaengeSicht;
  ziel: number | null;
  marken: { wert: number; ich?: boolean; titel: string }[];
}): React.JSX.Element {
  return (
    <div className="pk-welle" data-pk-welle="">
      <div className="pk-welle-pole">
        <span>{daten.links}</span>
        <span>{daten.rechts}</span>
      </div>
      <div className="pk-welle-leiste">
        {ziel !== null ? (
          <span className="pk-welle-ziel" style={{ left: `${ziel}%` }} title={tz('welle.ziel')} data-pk-ziel={ziel} />
        ) : null}
        {marken.map((m, i) => (
          <span key={i} className="pk-welle-marke" data-ich={m.ich ? '' : undefined} style={{ left: `${m.wert}%` }} title={m.titel} />
        ))}
      </div>
    </div>
  );
}

export function WellenlaengeRunde({ sicht, sitze, sende }: RundenProps): React.JSX.Element {
  const daten = sicht.daten as WellenlaengeSicht;
  const auf = sicht.phase === 'ergebnis';
  const binGeber = daten.geber === sicht.sitz;
  const [wert, setWert] = useState(50);
  const geberName = binGeber ? tz('welle.duGibst') : tz('welle.gibt', { name: namenFuer(sitze, daten.geber) });

  if (auf) {
    const ziel = daten.ziel ?? 0;
    const zeiger = daten.zeiger ?? [];
    const reihen = zeiger
      .map((z, sitz) => ({ sitz, z }))
      .filter(({ sitz }) => sitz !== daten.geber && !sicht.ausgestiegen.includes(sitz))
      .sort((a, b) => (a.z === null ? Infinity : Math.abs(a.z - ziel)) - (b.z === null ? Infinity : Math.abs(b.z - ziel)));
    return (
      <>
        <Buehne
          oben={tz('welle.zielLag', { n: ziel })}
          gross={
            <Skala
              daten={daten}
              ziel={ziel}
              marken={reihen.flatMap(({ sitz, z }) => (z === null ? [] : [{ wert: z, ich: sitz === sicht.sitz, titel: namenFuer(sitze, sitz) }]))}
            />
          }
          ton="gut"
        />
        <ul className="pk-liste">
          <li>
            <span>{namenFuer(sitze, daten.geber)}</span>
            <span className="muted">{tz('welle.geber')}</span>
          </li>
          {reihen.map(({ sitz, z }, i) => (
            <li key={sitz} data-gut={i === 0 && z !== null ? '' : undefined}>
              <span>{namenFuer(sitze, sitz)}</span>
              <span className="muted">{z === null ? tz('welle.keinZeiger') : tz('welle.abstand', { n: Math.abs(z - ziel) })}</span>
            </li>
          ))}
        </ul>
      </>
    );
  }

  if (daten.schritt === 'hinweis') {
    return (
      <>
        <Buehne
          oben={geberName}
          gross={<Skala daten={daten} ziel={daten.ziel} marken={[]} />}
          unten={<span>{binGeber ? tz('welle.sagBeispiel') : tz('welle.hoerZu')}</span>}
          ton={binGeber ? 'geheim' : undefined}
        />
        {binGeber ? (
          <Wahl>
            <button type="button" className="pk-knopf is-haupt" onClick={() => sende({ art: 'hinweisGesagt' })}>
              {tz('welle.hinweisGesagt')}
            </button>
          </Wahl>
        ) : null}
      </>
    );
  }

  /* Raten: Der Geber und wer schon gezeigt hat, warten. */
  const abgegeben = daten.meinZeiger !== null;
  const darf = !binGeber && !abgegeben && sicht.sitz >= 0 && !sicht.ausgestiegen.includes(sicht.sitz);
  return (
    <>
      <Buehne
        oben={geberName}
        gross={
          <Skala
            daten={daten}
            ziel={daten.ziel}
            marken={darf ? [{ wert, ich: true, titel: '' }] : daten.meinZeiger !== null ? [{ wert: daten.meinZeiger, ich: true, titel: '' }] : []}
          />
        }
        ton={binGeber ? 'geheim' : undefined}
      />
      {darf ? (
        <form
          className="pk-wahl"
          onSubmit={(e) => {
            e.preventDefault();
            sende({ art: 'zeiger', wert });
          }}
        >
          <input
            className="pk-welle-regler"
            type="range"
            min={0}
            max={100}
            step={1}
            value={wert}
            onChange={(e) => setWert(Number(e.target.value))}
            aria-label={tz('welle.regler', { links: daten.links, rechts: daten.rechts })}
          />
          <button type="submit" className="pk-knopf is-haupt">
            {tz('welle.zeigerSetzen')}
          </button>
        </form>
      ) : (
        <>
          {abgegeben ? <p className="pk-busfrage">{tz('welle.deinZeiger')}</p> : null}
          <Wartet sicht={sicht} />
        </>
      )}
    </>
  );
}
