/** Der Warteraum: alle Plätze als Figuren nebeneinander. Wer das Alien sein soll, tippt man einfach an. */
import { useEffect, useState, type ReactNode } from 'react';

import type { AlienWahl, AnServer, Lobby, Plaetze } from '@brauweg/schuhkarton-kern/jagd/protokoll';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import type { Stand } from '../../netz';
import { grundText } from '../../text';
import { AlienBild, MenschBild } from './Figuren';
import { Freunde } from './Freunde';
import { plaetzeVon, type Platz } from './rollen';
import { teileRaum, type Geteilt } from './teilen';

const PLAETZE: readonly Plaetze[] = [2, 3, 4];

function PlatzBild({ p }: { p: Platz }): ReactNode {
  return p.rolle === 'alien' ? <AlienBild laune={p.da ? 'froh' : 'schlaeft'} className="sk-atmet" /> : <MenschBild id={p.mensch} offen={p.rolle === 'offen'} />;
}

export function Warteraum({ lobby, hinweis, getrennt, senden, onVerlassen, onAnleitung }: {
  lobby: Lobby; hinweis: Stand['hinweis']; getrennt: boolean; senden: (n: AnServer) => void; onVerlassen: () => void; onAnleitung: () => void;
}): ReactNode {
  const chef = lobby.gastgeber === lobby.ich;
  const [geteilt, setGeteilt] = useState<Geteilt | null>(null);
  const [freunde, setFreunde] = useState(false);
  const [weggelesen, setWeggelesen] = useState(0);
  useEffect(() => {
    if (!geteilt) return;
    const u = setTimeout(() => setGeteilt(null), 2500);
    return () => clearTimeout(u);
  }, [geteilt]);
  // Eine Absage gilt dem letzten Tippen; nach ein paar Sekunden ist sie nur noch im Weg.
  const nr = hinweis?.nr ?? 0;
  useEffect(() => {
    const u = setTimeout(() => setWeggelesen(nr), 4000);
    return () => clearTimeout(u);
  }, [nr]);

  const waehle = (wer: AlienWahl): void => senden({ t: 'alien', wer });
  const gastgeber = lobby.leute.find((p) => p.id === lobby.gastgeber)?.name ?? '';
  const zufall = lobby.alien === 'zufall';
  return (
    <div className="sk-warteraum">
      <header className="sk-raumkopf">
        <button type="button" className="sk-still" onClick={onVerlassen}>{t('schuhkarton.verlassen')}</button>
        <p className="sk-raumcode"><small>{t('schuhkarton.code')}</small><strong>{lobby.code}</strong></p>
        <button type="button" onClick={() => void teileRaum(lobby).then(setGeteilt)}>{geteilt === 'kopiert' ? t('schuhkarton.kopiert') : t('schuhkarton.teilen')}</button>
        <button type="button" onClick={() => setFreunde(true)}>{t('schuhkarton.freunde')}</button>
        <button type="button" className="sk-still sk-raumhilfe" onClick={onAnleitung}>{t('schuhkarton.anleitung')}</button>
      </header>

      <div className="sk-buehne" role="radiogroup" aria-label={t('schuhkarton.wahl')} data-zahl={lobby.plaetze}>
        {plaetzeVon(lobby).map((p, i) => {
          const name = p.name ?? tf('schuhkarton.bot', { n: p.bot ?? 1 });
          const lage = p.id === null ? t('schuhkarton.freierPlatz') : p.da ? t('schuhkarton.bereit') : t('schuhkarton.weg');
          const inhalt = (
            <>
              <PlatzBild p={p} />
              <b>{name}{p.id === lobby.ich && <small> ({t('schuhkarton.du')})</small>}</b>
              <span className="sk-platz-lage" id={`sk-lage-${i}`} data-bereit={(p.id !== null && p.da) || undefined}>{lage}</span>
            </>
          );
          return p.wahl === null
            ? <div key={i} className="sk-platz" data-bot>{inhalt}</div>
            : (
              <button key={i} type="button" className="sk-platz" role="radio" aria-label={name} aria-describedby={`sk-lage-${i}`} aria-checked={p.rolle === 'alien'}
                data-bot={p.bot !== null || undefined} data-weg={!p.da || undefined} disabled={!chef} onClick={() => waehle(p.wahl!)}>{inhalt}</button>
            );
        })}
      </div>

      <p className="sk-buehne-satz" role="status">
        {getrennt ? t('schuhkarton.wiederkommen')
          : hinweis && nr !== weggelesen ? <span key={nr} role="alert">{grundText(hinweis.grund)}</span>
            : geteilt === 'nein' ? t('schuhkarton.teilenGehtNicht')
              : !chef ? tf('schuhkarton.wahlGast', { name: gastgeber })
                : zufall ? t('schuhkarton.losHinweis') : t('schuhkarton.wahlHinweis')}
      </p>

      <footer className="sk-raumfuss">
        <div className="sk-schalter" role="radiogroup" aria-label={t('schuhkarton.plaetze')}>
          <span aria-hidden="true">{t('schuhkarton.plaetze')}</span>
          {PLAETZE.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={lobby.plaetze === n} disabled={!chef || n < lobby.leute.length} onClick={() => senden({ t: 'plaetze', plaetze: n })}>{n}</button>
          ))}
        </div>
        <button type="button" className="sk-los" role="radio" aria-checked={zufall} disabled={!chef} onClick={() => waehle('zufall')}>{t('schuhkarton.auslosen')}</button>
        {chef && <button type="button" className="sk-haupt sk-riesig" disabled={getrennt} onClick={() => senden({ t: 'start' })}>{t('schuhkarton.los')}</button>}
      </footer>
      {freunde && <Freunde lobby={lobby} onZu={() => setFreunde(false)} />}
    </div>
  );
}
