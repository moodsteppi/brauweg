/** Oben im Bild. Links Uhr (zugleich das Menü) und Leben, rechts, was die Runde angeht: Nachschub, Gläser, wer draußen ist. */
import { useSyncExternalStore, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

import type { MenschId } from '@brauweg/schuhkarton-kern/jagd/typen';
import { GLASWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { abonniere, holeEinstellungen, setzeEinstellungen } from '../../../klang';
import { beimDruck } from '../../oberflaeche/druck';
import { fuehle, kannVibrieren, setzeVibration } from '../../oberflaeche/fuehlbar';
import { Gesicht, Glasbild, Lebenbild, Menuebild, Paeckchenbild, Pfeilbild, Rausbild, Zugbild } from './Bilder';
import type { Lage } from './lage';
import { glasSatz, lebenSatz, nachschubSatz, nachschubZeit, richtungSatz, uhrzeit } from './texte';

export function Uhr({ lage, offen, onMenue }: { lage: Lage; offen: boolean; onMenue: () => void }): ReactNode {
  const zeit = uhrzeit(lage.rest), endspurt = lage.phase === 'endspurt';
  return (
    <button type="button" className="skj-uhr" data-endspurt={endspurt || undefined} aria-expanded={offen}
      aria-label={`${tf('schuhkarton.jagd.uhr', { zeit })}${endspurt ? `, ${t('schuhkarton.jagd.endspurt')}` : ''}. ${t('schuhkarton.spiel.menue')}`} {...beimDruck(onMenue)}>
      <Menuebild /><b role="timer">{zeit}</b>
    </button>
  );
}

export const Leben = ({ n }: { n: number }): ReactNode => (
  <p className="skj-pille skj-leben" role="img" aria-label={lebenSatz(n)}>{Array.from({ length: GLASWERTE.leben }, (_, i) => <Lebenbild key={i} da={i < n} />)}</p>
);

export function Uebersicht({ lage, name }: { lage: Lage; name: (id: MenschId) => string }): ReactNode {
  const { nachschub, glaeser, rolle } = lage;
  // Entkommen im selben Takt zwei, wo einer reicht, stünde hier „2/1“. Wie viele es wirklich waren, sagt das Ergebnis.
  const draussen = Math.min(lage.entkommen, lage.brauchen);
  return (
    <div className="skj-rechts">
      {nachschub && (
        <p className="skj-pille" role="img" aria-label={nachschubSatz(nachschub)} data-jetzt={nachschub.in === 0 || undefined}>
          {nachschub.weg === 'zug' ? <Zugbild /> : <Paeckchenbild />}<b>{nachschubZeit(nachschub)}</b><Pfeilbild {...nachschub.weiser} />
        </p>
      )}
      {rolle === 'mensch' && glaeser.map((g) => (
        <p key={g.nr} className="skj-pille skj-glas" role="img" aria-label={g.weiser ? `${glasSatz(g.insassen, name)}, ${richtungSatz(g.weiser)}` : glasSatz(g.insassen, name)}>
          <Glasbild />{g.insassen.map((id) => <Gesicht key={id} id={id} />)}{g.weiser && <Pfeilbild {...g.weiser} />}
        </p>
      ))}
      {rolle === 'alien' && <Glaeserzahl lage={lage} />}
      {!lage.alien?.weg && (
        <p className="skj-pille" role="img" aria-label={tf('schuhkarton.jagd.draussen', { n: draussen, von: lage.brauchen })}>
          <Rausbild /><b>{draussen}/{lage.brauchen}</b>
        </p>
      )}
    </div>
  );
}
const Glaeserzahl = ({ lage }: { lage: Lage }): ReactNode => (
  <p className="skj-pille" role="img" aria-label={tf('schuhkarton.jagd.imGlas.zahl', { n: lage.imGlas, von: lage.menschen })}><Glasbild /><b>{lage.imGlas}/{lage.menschen}</b></p>
);

/** Pfeiltasten verstellen den Regler und schieben dabei nicht auch noch die eigene Figur. */
const nurRegler = (e: KeyboardEvent): void => { if (/^(?:Arrow|Page|Home|End)/.test(e.key)) e.stopPropagation(); };
const gibFrei = (e: PointerEvent<HTMLInputElement>): void => e.currentTarget.blur();

export function Menue({ vibration, onVibration, onZu, onVerlassen }: { vibration: boolean; onVibration: (an: boolean) => void; onZu: () => void; onVerlassen: () => void }): ReactNode {
  // Dieselbe Einstellung wie im Rest von brauweg: Was hier verstellt wird, gilt auch dort und bleibt gespeichert.
  const ton = useSyncExternalStore(abonniere, holeEinstellungen, holeEinstellungen);
  return (
    <div className="skj-feld skj-menue" role="dialog" aria-label={t('schuhkarton.spiel.menue')}>
      <p>{t('schuhkarton.spiel.laeuftWeiter')} {t('schuhkarton.spiel.botUebernimmt')}</p>
      {(['musik', 'sounds'] as const).map((art) => (
        <label key={art}>
          <span>{t(`schuhkarton.spiel.ton.${art}`)}</span>
          <input type="range" min={0} max={100} step={5} value={ton[art]} onChange={(e) => setzeEinstellungen({ [art]: Number(e.target.value) })} onKeyDown={nurRegler} onPointerUp={gibFrei} />
        </label>
      ))}
      <div>
        {kannVibrieren() && (
          <button type="button" role="switch" aria-checked={vibration} onClick={() => { setzeVibration(!vibration); onVibration(!vibration); fuehle('halten'); }}>
            {t('schuhkarton.spiel.vibration')}: {t(vibration ? 'schuhkarton.spiel.an' : 'schuhkarton.spiel.aus')}
          </button>
        )}
        <button type="button" onClick={onVerlassen}>{t('schuhkarton.spiel.verlassen')}</button>
        <button type="button" className="sk-haupt" autoFocus onClick={onZu}>{t('schuhkarton.spiel.weiter')}</button>
      </div>
    </div>
  );
}
