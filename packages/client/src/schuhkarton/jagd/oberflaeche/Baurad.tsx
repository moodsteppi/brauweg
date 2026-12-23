/**
 * Das Baurad: sieben Karten in zwei Spalten, rechts unten unter dem Daumen. Links davon läuft das Spiel sichtbar weiter.
 * Die achte Zelle ist „Zu“ und sitzt in der Ecke, in der der Daumen ohnehin ruht.
 */
import { useRef, type ReactNode } from 'react';

import type { BauwerkArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { beimDruck } from '../../oberflaeche/spiel/druck';
import { BauwerkBild, Kreuzbild, TeilBild } from './Bilder';
import { baureihenfolge, type Bauplan } from './lage';
import { bauwerkName, teilName, wirkungKurz } from './texte';

export function Baurad({ plaene, voll, onWahl, onZu }: { plaene: readonly Bauplan[]; voll: boolean; onWahl: (art: BauwerkArt) => void; onZu: () => void }): ReactNode {
  // Die Reihenfolge gilt vom Öffnen an. Rückten die Karten nach, während der Daumen kommt, träfe er die falsche.
  const reihe = useRef<BauwerkArt[] | null>(null);
  reihe.current ??= baureihenfolge(plaene);
  return (
    <section className="skj-baurad" role="group" aria-label={t('schuhkarton.jagd.baurad')}>
      {voll && <p className="skj-voll" role="status">{t('schuhkarton.jagd.baurad.voll')}</p>}
      {reihe.current.map((art) => {
        const p = plaene.find((x) => x.art === art);
        if (!p) return null;
        const teile = p.teile.map((x) => tf('schuhkarton.jagd.baurad.teil', { teil: teilName(x.art), da: x.da, soll: x.soll })).join(', ');
        return (
          <button key={art} type="button" className="skj-bauplan" data-baubar={(p.baubar && !voll) || undefined} disabled={voll}
            aria-label={`${bauwerkName(art)}: ${wirkungKurz(art)}. ${teile}`} {...beimDruck(() => { if (!voll) onWahl(art); })}>
            <BauwerkBild art={art} />
            <b>{bauwerkName(art)}</b>
            <span className="skj-wirkung">{wirkungKurz(art)}</span>
            <span className="skj-teile">
              {p.teile.map((x) => <span key={x.art} data-fehlt={x.da < x.soll || undefined}><TeilBild art={x.art} />{x.da}/{x.soll}</span>)}
            </span>
            <kbd>{p.ziffer}</kbd>
          </button>
        );
      })}
      <button type="button" className="skj-zu" {...beimDruck(onZu)}><Kreuzbild /><b>{t('schuhkarton.jagd.baurad.zu')}</b><kbd>B</kbd></button>
    </section>
  );
}
