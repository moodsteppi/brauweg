/** Oben im Bild: ein Schild mit Zeit, Leben, Schlüsseln, zugleich das Menü, und wer gerade im Schuhkarton sitzt, draußen oder im Glas ist. */
import { useSyncExternalStore, type PointerEvent, type ReactNode } from 'react';

import type { MenschId, Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KARTONWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { abonniere, holeEinstellungen, setzeEinstellungen } from '../../../klang';
import { beimDruck } from '../../oberflaeche/druck';
import { fuehle, kannVibrieren, setzeVibration } from '../../oberflaeche/fuehlbar';
import { setzeTempo, TEMPO, useTempo } from '../eingabe/empfindlichkeit';
import { useGeraet } from '../eingabe/geraet';
import { Symbol } from '../../oberflaeche/rahmen/Symbole';
import { Gesicht, Glasbild, Hakenbild, Kartonbild, Lebenbild, Menuebild, Rausbild, Schluesselbild, Werkzeugbild } from './Bilder';
import { farbstil } from './farbstil';
import type { Andere, Bedarf, Lage } from './lage';
import { nurHier, Steuerungswahl } from './Steuerungswahl';
import { andererSatz, lebenSatz, uhrzeit, werkzeugName } from './texte';

/** `schritt`: In der Übung läuft keine Uhr, und Leben kostet sie auch keine. Dort steht, die wievielte Aufgabe es ist. Wer nur noch zuschaut, braucht auch keine mehr. */
export function Stand({ lage, schritt, offen, onMenue }: { lage: Lage; schritt?: string; offen: boolean; onMenue: () => void }): ReactNode {
  const mehr = !schritt && lage.phase === 'verlaengerung', zeit = `${mehr ? '+' : ''}${uhrzeit(lage.rest)}`, endspurt = lage.phase === 'endspurt', leben = schritt || lage.zuschauen ? null : lage.mensch?.leben ?? null, { da, noetig } = lage.schluessel;
  const satz = [schritt ? `${t('schuhkarton.jagd.uebung')} ${schritt}` : tf('schuhkarton.jagd.uhr', { zeit }), endspurt && t('schuhkarton.jagd.endspurt'), mehr && t('schuhkarton.jagd.verlaengerung'), leben !== null && lebenSatz(leben), !schritt && tf('schuhkarton.jagd.schluessel', { da: Math.min(da, noetig), noetig })].filter(Boolean).join(', ');
  return (
    <button type="button" className="skj-stand" data-endspurt={endspurt || undefined} data-verlaengerung={mehr || undefined} aria-expanded={offen} aria-label={`${satz}. ${t('schuhkarton.spiel.menue')}`} {...beimDruck(onMenue)}>
      <Menuebild />{schritt ? <b>{schritt}</b> : <b role="timer">{zeit}</b>}
      {!schritt && <span className="skj-schluessel" data-alle={da >= noetig || undefined}><Schluesselbild />{Math.min(da, noetig)}/{noetig}</span>}
      {leben !== null && <span className="skj-leben" data-leben={leben}>{Array.from({ length: KARTONWERTE.leben }, (_, i) => <Lebenbild key={i} da={i < leben} />)}</span>}
    </button>
  );
}

/** Welche Werkzeuge man braucht, jedes in der Farbe seines Ausgangs: blass, was noch niemand gesehen hat, ausgefüllt, was man hat, und mit Haken, was schon steckt. */
export function Taschen({ werkzeuge }: { werkzeuge: readonly Bedarf[] }): ReactNode {
  if (!werkzeuge.length) return null;
  const da = werkzeuge.filter((w) => w.stand === 'da' || w.stand === 'drin').map((w) => werkzeugName(w.art)), fehlt = werkzeuge.filter((w) => w.stand !== 'da' && w.stand !== 'drin').map((w) => werkzeugName(w.art));
  const satz = [da.length > 0 && tf('schuhkarton.jagd.taschen.da', { was: da.join(', ') }), fehlt.length > 0 && tf('schuhkarton.jagd.taschen.fehlt', { was: fehlt.join(', ') })].filter(Boolean).join('. ');
  return <p className="skj-taschen" role="img" aria-label={satz}>{werkzeuge.map((w) => <i key={w.art} data-stand={w.stand} style={farbstil(w.farbe)}><Werkzeugbild art={w.art} />{w.stand === 'drin' && <Hakenbild />}</i>)}</p>;
}

/** Ein Schildchen je Mensch, um den es gerade geht. */
export function AndereReihe({ andere, name }: { andere: readonly Andere[]; name: (id: MenschId) => string }): ReactNode {
  return (
    <div className="skj-andere" data-reihen={andere.length}>
      {andere.map((a) => (
        <p key={a.id} data-lage={a.lage} role="img" aria-label={andererSatz(a, name(a.id))}>
          <Gesicht id={a.skin} />{a.lage === 'karton' ? <Kartonbild /> : a.lage === 'raus' ? <Glasbild /> : <Rausbild />}
        </p>
      ))}
    </div>
  );
}

const gibFrei = (e: PointerEvent<HTMLInputElement>): void => e.currentTarget.blur();

export function Menue({ rolle, uebt = false, vibration, onVibration, onZu, onVerlassen }: { rolle: Rolle; uebt?: boolean; vibration: boolean; onVibration: (an: boolean) => void; onZu: () => void; onVerlassen: () => void }): ReactNode {
  // Dieselbe Einstellung wie im Rest von brauweg: Was hier verstellt wird, gilt auch dort und bleibt gespeichert.
  const ton = useSyncExternalStore(abonniere, holeEinstellungen, holeEinstellungen), geraet = useGeraet(), tempo = useTempo();
  return (
    <div className="skj-menue" role="dialog" aria-label={t('schuhkarton.spiel.menue')}>
      {!uebt && <p>{t('schuhkarton.spiel.laeuftWeiter')} {t('schuhkarton.spiel.botUebernimmt')}</p>}
      {(['musik', 'sounds'] as const).map((art) => (
        <label key={art}>
          <span>{t(`schuhkarton.spiel.ton.${art}`)}</span>
          <input type="range" min={0} max={100} step={5} value={ton[art]} onChange={(e) => setzeEinstellungen({ [art]: Number(e.target.value) })} onKeyDown={nurHier} onPointerUp={gibFrei} />
        </label>
      ))}
      {/* Am Finger klebt das Bild; ein Tempo gibt es nur für Maus und Controller, und nur, wer sich umsehen kann, braucht es. */}
      {rolle === 'mensch' && geraet !== 'finger' && (
        <label>
          <span>{t('schuhkarton.jagd.kameratempo')}</span>
          <input type="range" min={TEMPO.von} max={TEMPO.bis} step={1} value={tempo} onChange={(e) => setzeTempo(Number(e.target.value))} onKeyDown={nurHier} onPointerUp={gibFrei} />
        </label>
      )}
      <Steuerungswahl rolle={rolle} />
      <div className="skj-menue-fuss">
        {kannVibrieren() && (
          <button type="button" role="switch" aria-checked={vibration} onClick={() => { setzeVibration(!vibration); onVibration(!vibration); fuehle('halten'); }}>
            <Symbol art="vibration" />{t('schuhkarton.spiel.vibration')}: {t(vibration ? 'schuhkarton.spiel.an' : 'schuhkarton.spiel.aus')}
          </button>
        )}
        <button type="button" onClick={onVerlassen}><Symbol art="verlassen" />{t('schuhkarton.spiel.verlassen')}</button>
        <button type="button" className="sk-haupt" autoFocus data-pad-haupt onClick={onZu}><Symbol art="los" />{t('schuhkarton.spiel.weiter')}</button>
      </div>
    </div>
  );
}
