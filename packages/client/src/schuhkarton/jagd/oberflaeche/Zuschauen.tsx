/**
 * Was beim freien Zuschauen über dem Bild liegt: oben ein Gesicht für jeden, dem man folgen kann, rechts unten zwei Knöpfe. Mehr braucht es nicht,
 * denn wer den Stick bewegt oder am Bild zieht, fliegt schon (zuschauerkamera.ts).
 */
import type { ReactNode } from 'react';

import type { MenschId, SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { SKINFARBE } from '../../farben';
import { beimDruck } from '../../oberflaeche/druck';
import { ALIENZIELE, type Folgeziel, type Zuschauart } from '../zuschauerkamera';
import { Aliengesicht, Fliegbild, Folgebild, Gesicht, Hausbild } from './Bilder';
import { Zeichen } from './Zeichen';
import './zuschauen.css';

export interface ZuschauLage {
  art: Zuschauart;
  /** Er sieht noch, wie er im Einmachglas landet. So lange gehört die Kamera dem Film (sabotagefilm.ts), und zu drücken gibt es nichts. */
  filmt: boolean;
  /** Wem die Kamera gerade folgt. */
  ziel: Folgeziel | null;
  /** Wer noch im Haus oder im Schuhkarton ist. */
  da: { id: MenschId; skin: SkinId }[];
  /** Wie viele Aliens jagen. */
  aliens: number;
}

/** `name`: wie die Mitspieler heißen. */
export function Zuschauerreihe({ lage: { ziel, da, aliens }, name, onFolge }: { lage: ZuschauLage; name: (id: MenschId) => string; onFolge: (z: Folgeziel) => void }): ReactNode {
  const knopf = (z: Folgeziel, wer: string, bild: ReactNode, farbe?: string): ReactNode => (
    <button key={z} type="button" aria-pressed={ziel === z} aria-label={tf('schuhkarton.jagd.zuschauen.folge', { wer })} style={farbe ? { borderColor: farbe } : undefined} {...beimDruck(() => onFolge(z))}>{bild}</button>
  );
  return (
    <div className="skj-schauen">
      {ALIENZIELE.slice(0, aliens).map((z, nr) => knopf(z, aliens > 1 ? tf('schuhkarton.jagd.zuschauen.alienNr', { nr: nr + 1 }) : t('schuhkarton.jagd.zuschauen.alien'), <Aliengesicht nr={nr} />))}
      {da.map(({ id, skin }) => knopf(id, name(id), <Gesicht id={skin} />, SKINFARBE[skin]))}
    </div>
  );
}

/** Der erste Knopf führt immer dorthin, wo man gerade nicht ist. */
export function Zuschauknoepfe({ lage: { art }, onHaus, onFolgen }: { lage: ZuschauLage; onHaus: () => void; onFolgen: () => void }): ReactNode {
  const oben = art === 'haus';
  return (
    <div className="skj-knoepfe skj-schauknoepfe">
      <button type="button" {...beimDruck(onHaus)}>{oben ? <Fliegbild /> : <Hausbild />}<b>{t(oben ? 'schuhkarton.jagd.zuschauen.fliegen' : 'schuhkarton.jagd.zuschauen.haus')}</b><Zeichen griff="haus" /></button>
      <button type="button" {...beimDruck(onFolgen)}><Folgebild /><b>{t('schuhkarton.jagd.zuschauen.folgen')}</b><Zeichen griff="folgen" /></button>
    </div>
  );
}
