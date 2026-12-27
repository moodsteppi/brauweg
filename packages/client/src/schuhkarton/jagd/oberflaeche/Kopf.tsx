/** Oben im Bild. Links ein Schild mit Zeit, Leben und Schlüsseln, zugleich das Menü. Rechts der Weg zum nächsten Ziel und wer gerade im Glas sitzt oder draußen ist. */
import { useSyncExternalStore, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

import type { MenschId } from '@brauweg/schuhkarton-kern/jagd/typen';
import { GLASWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { abonniere, holeEinstellungen, setzeEinstellungen } from '../../../klang';
import { beimDruck } from '../../oberflaeche/druck';
import { fuehle, kannVibrieren, setzeVibration } from '../../oberflaeche/fuehlbar';
import { Ausgangbild, Gesicht, Glasbild, Lebenbild, Menuebild, Pfeilbild, Rausbild, Schluesselbild } from './Bilder';
import type { Andere, Lage, Ziel } from './lage';
import { andererSatz, lebenSatz, uhrzeit, zielSatz } from './texte';

export function Stand({ lage, offen, onMenue }: { lage: Lage; offen: boolean; onMenue: () => void }): ReactNode {
  const zeit = uhrzeit(lage.rest), endspurt = lage.phase === 'endspurt', leben = lage.mensch?.leben ?? null, { da, noetig } = lage.schluessel;
  const satz = [tf('schuhkarton.jagd.uhr', { zeit }), endspurt && t('schuhkarton.jagd.endspurt'), leben !== null && lebenSatz(leben), tf('schuhkarton.jagd.schluessel', { da: Math.min(da, noetig), noetig })].filter(Boolean).join(', ');
  return (
    <button type="button" className="skj-stand" data-endspurt={endspurt || undefined} aria-expanded={offen} aria-label={`${satz}. ${t('schuhkarton.spiel.menue')}`} {...beimDruck(onMenue)}>
      <Menuebild /><b role="timer">{zeit}</b>
      <span className="skj-schluessel" data-alle={da >= noetig || undefined}><Schluesselbild />{Math.min(da, noetig)}/{noetig}</span>
      {leben !== null && <span className="skj-leben" data-leben={leben}>{Array.from({ length: GLASWERTE.leben }, (_, i) => <Lebenbild key={i} da={i < leben} />)}</span>}
    </button>
  );
}

/** Zuoberst der Pfeil zum nächsten Ziel, darunter ein Schildchen je Mensch, um den es gerade geht. */
export function AndereReihe({ andere, ziel, name }: { andere: readonly Andere[]; ziel: Ziel | null; name: (id: MenschId) => string }): ReactNode {
  return (
    <div className="skj-andere" data-reihen={andere.length + (ziel ? 1 : 0)}>
      {ziel && <p className="skj-ziel" role="img" aria-label={zielSatz(ziel)}>{ziel.art === 'schluessel' ? <Schluesselbild /> : <Ausgangbild />}<Pfeilbild grad={ziel.grad} /></p>}
      {andere.map((a) => (
        <p key={a.id} data-lage={a.lage} role="img" aria-label={andererSatz(a, name(a.id))}>
          <Gesicht id={a.id} />{a.lage === 'glas' ? <Glasbild /> : <Rausbild />}{a.grad !== null && <Pfeilbild grad={a.grad} />}
        </p>
      ))}
    </div>
  );
}

/** Pfeiltasten verstellen den Regler und schieben dabei nicht auch noch die eigene Figur. */
const nurRegler = (e: KeyboardEvent): void => { if (/^(?:Arrow|Page|Home|End)/.test(e.key)) e.stopPropagation(); };
const gibFrei = (e: PointerEvent<HTMLInputElement>): void => e.currentTarget.blur();

export function Menue({ vibration, onVibration, onZu, onVerlassen }: { vibration: boolean; onVibration: (an: boolean) => void; onZu: () => void; onVerlassen: () => void }): ReactNode {
  // Dieselbe Einstellung wie im Rest von brauweg: Was hier verstellt wird, gilt auch dort und bleibt gespeichert.
  const ton = useSyncExternalStore(abonniere, holeEinstellungen, holeEinstellungen);
  return (
    <div className="skj-menue" role="dialog" aria-label={t('schuhkarton.spiel.menue')}>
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
