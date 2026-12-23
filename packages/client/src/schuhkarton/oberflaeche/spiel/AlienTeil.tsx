/** Die Knöpfe des Alien: Geschenk und Prüfen, dazu das Regal und was es sieht, wenn es nichts sieht. */
import type { CSSProperties, ReactNode, Ref } from 'react';

import type { GeschenkArt, WunschArt } from '@brauweg/schuhkarton-kern/typen';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { wunschName } from '../../text';
import type { Anzeigelage, Wunschregal } from './anzeigelage';
import { Auge, DingBild, Lupenbild, Paketbild, WunschBild, Zurueckbild } from './Bilder';
import { beimDruck } from './druck';
import { dingName, nutzenVon, wunschKurz } from './texte';

export function Regal({ faecher, fach, onFach, onDing }: { faecher: readonly Wunschregal[]; fach: number; onFach: (i: number) => void; onDing: (w: WunschArt, d: GeschenkArt) => void }): ReactNode {
  const offen = faecher[fach] ?? faecher[0];
  if (!offen) return <p className="sks-zeile" role="status">{t('schuhkarton.spiel.regalLeer')}</p>;
  return (
    <section className="sks-regal" aria-label={wunschName(offen.wunsch)}>
      <div className="sks-faecher" role={faecher.length > 1 ? 'tablist' : undefined}>
        <span>{t('schuhkarton.spiel.regalFuer')}</span>
        {faecher.length > 1
          ? faecher.map((f, i) => <button key={f.wunsch} type="button" role="tab" aria-selected={f === offen} {...beimDruck(() => onFach(i))}><WunschBild wunsch={f.wunsch} /><span>{wunschKurz(f.wunsch)}</span></button>)
          : <b><WunschBild wunsch={offen.wunsch} /><span>{wunschKurz(offen.wunsch)}</span></b>}
      </div>
      <div className="sks-karten">
        {offen.dinge.map((d, i) => (
          <button key={d} type="button" className="sks-karte" {...beimDruck(() => onDing(offen.wunsch, d))}>
            <DingBild ding={d} /><b>{dingName(d)}</b><span>{nutzenVon(d)}</span><kbd>{i + 1}</kbd>
          </button>
        ))}
      </div>
    </section>
  );
}

export function AlienKnoepfe({ regalOffen, rest, ziel, onRegal, onPruefen }: { regalOffen: boolean; rest: number; ziel: Anzeigelage['ziel']; onRegal: () => void; onPruefen: () => void }): ReactNode {
  return (
    <>
      {!regalOffen && (
        <button type="button" className="sks-gross" disabled={rest <= 0} data-bereit={ziel !== null || undefined} {...beimDruck(onPruefen)}>
          <Lupenbild />
          <span className="sks-name">{ziel && rest > 0 ? tf('schuhkarton.spiel.pruefenWas', { ding: dingName(ziel.art) }) : t('schuhkarton.spiel.pruefen')}</span>
          <small>{tf('schuhkarton.spiel.pruefenRest', { n: rest })}</small>
          <kbd>2</kbd>
        </button>
      )}
      <button type="button" className="sks-gross sks-geschenk" aria-pressed={regalOffen} {...beimDruck(onRegal)}>
        {regalOffen ? <Zurueckbild /> : <Paketbild />}
        <span className="sks-name">{t(regalOffen ? 'schuhkarton.spiel.regalZu' : 'schuhkarton.spiel.regal')}</span>
        <kbd>{regalOffen ? 'Esc' : 1}</kbd>
      </button>
    </>
  );
}

/** Das Alien sieht gerade nichts: ein ruhiges Auge statt eines toten Bildes, und wie lange es noch dauert. */
export function Blind({ schlaeft, rest }: { schlaeft: boolean; rest: number }): ReactNode {
  return (
    <div className="sks-blind" role="status">
      <div>
        <Auge art={schlaeft ? 'schlaeft' : 'weg'} />
        {!schlaeft && <svg className="sks-ring" viewBox="0 0 100 100" aria-hidden="true"><circle className="sks-ring-stand" cx="50" cy="50" r="46" pathLength="1" style={{ strokeDashoffset: 1 - rest }} /></svg>}
      </div>
      <p>{t(schlaeft ? 'schuhkarton.spiel.schlaf' : 'schuhkarton.spiel.wegschauen')}</p>
    </div>
  );
}

/** Geräusche der Menschen: nur Zimmer und grobe Stärke, mehr bekommt dieses Gerät gar nicht. Den Ort setzt Spielflaeche. */
export function Geraeusche({ geraeusche, halter }: { geraeusche: Anzeigelage['geraeusche']; halter: Ref<HTMLDivElement> }): ReactNode {
  const jeZimmer = ([1, 2, 3] as const).map((z) => geraeusche.filter((g) => g.zimmer === z).at(-1));
  return (
    <div className="sks-geraeusche" ref={halter}>
      {jeZimmer.map((g, i) => (
        <div key={i} data-zimmer={i + 1}>
          {g && <div key={g.um} className="sks-hall" role="img" aria-label={tf('schuhkarton.spiel.geraeusch', { n: g.zimmer })}>{Array.from({ length: g.stufe }, (_, n) => <i key={n} style={{ '--n': n } as CSSProperties} />)}</div>}
        </div>
      ))}
    </div>
  );
}
