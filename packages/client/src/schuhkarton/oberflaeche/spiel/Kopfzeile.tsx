/** Oben im Bild: links Uhr und Tag (zugleich das Menü) und der Ton, rechts Wünsche oder Herzen. Mehr steht dort nie. */
import { useSyncExternalStore, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { abonniere, holeEinstellungen, setzeEinstellungen } from '../../../klang';
import type { Kopf } from '../../netz';
import { phasenName, wunschName } from '../../text';
import { Haken, Herzbild, Menuebild, Tonbild, WunschBild } from './Bilder';
import { beimDruck } from './druck';
import { fuehle, kannVibrieren, setzeVibration } from './fuehlbar';
import { wunschKurz } from './texte';

/** Ab hier wird die Uhr dringend (Sekunden). */
const KNAPP = 10;

export function Uhr({ kopf, offen, onMenue }: { kopf: Kopf; offen: boolean; onMenue: () => void }): ReactNode {
  const zeit = `${Math.floor(kopf.rest / 60)}:${String(kopf.rest % 60).padStart(2, '0')}`, phase = phasenName(kopf.phase, kopf.tag);
  return (
    <button type="button" className="sks-uhr" aria-label={`${phase}, ${zeit}. ${t('schuhkarton.spiel.menue')}`} aria-expanded={offen}
      data-knapp={(kopf.phase !== 'ende' && kopf.rest <= KNAPP) || undefined} {...beimDruck(onMenue)}>
      <Menuebild />
      <span role="timer"><small>{phase}</small> <b>{zeit}</b></span>
    </button>
  );
}

/** Dieselbe Einstellung wie im Rest von brauweg: Was hier verstellt wird, gilt auch dort und bleibt gespeichert. */
const useTon = (): ReturnType<typeof holeEinstellungen> => useSyncExternalStore(abonniere, holeEinstellungen, holeEinstellungen);

export function Tonknopf({ offen, onTon }: { offen: boolean; onTon: () => void }): ReactNode {
  const { musik, sounds } = useTon();
  const stumm = musik === 0 && sounds === 0;
  return (
    <button type="button" className="sks-ton" aria-label={t(stumm ? 'schuhkarton.spiel.ton.stumm' : 'schuhkarton.spiel.ton')} aria-expanded={offen} {...beimDruck(onTon)}>
      <Tonbild stumm={stumm} />
    </button>
  );
}

/** Pfeiltasten verstellen den Regler und schieben dabei nicht auch noch die eigene Figur. */
const REGLERTASTE = /^(?:Arrow|Page|Home|End)/;
const nurRegler = (e: KeyboardEvent): void => { if (REGLERTASTE.test(e.key)) e.stopPropagation(); };
/** Nach Maus oder Finger gehören die Pfeiltasten wieder dem Spiel. */
const gibFrei = (e: PointerEvent<HTMLInputElement>): void => e.currentTarget.blur();

export function Tonregler(): ReactNode {
  const werte = useTon();
  return (
    <div className="sks-menue sks-tonregler" role="dialog" aria-label={t('schuhkarton.spiel.ton')}>
      {(['musik', 'sounds'] as const).map((art) => (
        <label key={art}>
          <span>{t(`schuhkarton.spiel.ton.${art}`)} <b>{werte[art]}</b></span>
          <input type="range" min={0} max={100} step={5} value={werte[art]} aria-label={t(`schuhkarton.spiel.ton.${art}`)}
            onChange={(e) => setzeEinstellungen({ [art]: Number(e.target.value) })} onKeyDown={nurRegler} onPointerUp={gibFrei} />
        </label>
      ))}
    </div>
  );
}

export function Ziel({ kopf }: { kopf: Kopf }): ReactNode {
  if (kopf.rolle === 'alien') {
    return <p className="sks-ziel sks-herzen" role="img" aria-label={tf('schuhkarton.spiel.herzen', { n: kopf.herzen, von: kopf.brauchtHerzen })}><Herzbild /><b>{kopf.herzen}</b><small>/ {kopf.brauchtHerzen}</small></p>;
  }
  if (kopf.gewaehlt.length === 0) return null;
  return (
    <ul className="sks-ziel" aria-label={t('schuhkarton.spiel.wuensche')}>
      {kopf.gewaehlt.map((w, i) => (
        <li key={w} data-erfuellt={kopf.erfuellt[i] || undefined}
          aria-label={tf(kopf.erfuellt[i] ? 'schuhkarton.spiel.erfuellt' : 'schuhkarton.spiel.offen', { wunsch: wunschName(w) })}>
          <span>{wunschKurz(w)}</span><WunschBild wunsch={w} />{kopf.erfuellt[i] && <Haken />}
        </li>
      ))}
    </ul>
  );
}

export function Menue({ vibration, onVibration, onZu, onVerlassen }: { vibration: boolean; onVibration: (an: boolean) => void; onZu: () => void; onVerlassen: () => void }): ReactNode {
  return (
    <div className="sks-menue" role="dialog" aria-label={t('schuhkarton.spiel.menue')}>
      <p>{t('schuhkarton.spiel.laeuftWeiter')} {t('schuhkarton.spiel.botUebernimmt')}</p>
      <button type="button" className="sk-haupt" autoFocus onClick={onZu}>{t('schuhkarton.spiel.weiter')}</button>
      {kannVibrieren() && (
        <button type="button" role="switch" aria-checked={vibration} onClick={() => { setzeVibration(!vibration); onVibration(!vibration); fuehle('halten'); }}>
          {t('schuhkarton.spiel.vibration')}: {t(vibration ? 'schuhkarton.spiel.an' : 'schuhkarton.spiel.aus')}
        </button>
      )}
      <button type="button" onClick={onVerlassen}>{t('schuhkarton.spiel.verlassen')}</button>
    </div>
  );
}
