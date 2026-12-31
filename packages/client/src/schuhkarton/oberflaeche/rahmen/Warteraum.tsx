/** Der Warteraum: alle Plätze als Figuren nebeneinander. Wer ein Alien sein soll, tippt man einfach an. */
import { useEffect, useState, type ReactNode } from 'react';

import type { AlienWahl, AnServer, Lobby } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { aliensFuer } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import type { Stand } from '../../netz';
import { grundText } from '../../text';
import { AlienBild, MenschBild } from './Figuren';
import { Figurenwahl } from './Figurenwahl';
import { Freunde } from './Freunde';
import { Platzregler } from './Platzregler';
import { plaetzeVon, type Platz } from './rollen';
import { Symbol } from './Symbole';
import { teileRaum, type Geteilt } from './teilen';

function PlatzBild({ p, alien }: { p: Platz; alien: number }): ReactNode {
  return p.rolle === 'alien' ? <AlienBild nr={alien} laune={p.da ? 'froh' : 'schlaeft'} className="sk-atmet" /> : <MenschBild id={p.skin} offen={p.rolle === 'offen'} />;
}

export function Warteraum({ lobby, hinweis, getrennt, senden, onVerlassen }: {
  lobby: Lobby; hinweis: Stand['hinweis']; getrennt: boolean; senden: (n: AnServer) => void; onVerlassen: () => void;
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

  const waehle = (wer: readonly AlienWahl[]): void => senden({ t: 'aliens', wer });
  const gastgeber = lobby.leute.find((p) => p.id === lobby.gastgeber)?.name ?? '';
  const zufall = lobby.aliens.length === 0, zwei = aliensFuer(lobby.plaetze) > 1;
  return (
    <div className="sk-ganz"><div className="sk-warteraum">
      <header className="sk-raumkopf">
        <button type="button" className="sk-still" data-pad-zurueck="waehlen" onClick={onVerlassen}><Symbol art="verlassen" /><span className="sk-wort">{t('schuhkarton.verlassen')}</span></button>
        <p className="sk-raumcode"><small>{t('schuhkarton.code')}</small><strong>{lobby.code}</strong></p>
        <button type="button" onClick={() => void teileRaum(lobby).then(setGeteilt)}><Symbol art={geteilt === 'kopiert' ? 'haken' : 'teilen'} /><span className="sk-wort">{geteilt === 'kopiert' ? t('schuhkarton.kopiert') : t('schuhkarton.teilen')}</span></button>
        <button type="button" onClick={() => setFreunde(true)}><Symbol art="freunde" /><span className="sk-wort">{t('schuhkarton.freunde')}</span></button>
      </header>

      <div className="sk-buehne" role={zwei ? 'group' : 'radiogroup'} aria-label={t(zwei ? 'schuhkarton.wahlZwei' : 'schuhkarton.wahl')} data-zahl={lobby.plaetze}>
        {plaetzeVon(lobby).map((p, i, alle) => {
          const name = p.name ?? tf('schuhkarton.bot', { n: p.bot ?? 1 });
          const lage = p.id === null ? t('schuhkarton.freierPlatz') : p.da ? t('schuhkarton.bereit') : t('schuhkarton.weg');
          const inhalt = (
            <>
              <PlatzBild p={p} alien={alle.slice(0, i).filter((a) => a.rolle === 'alien').length} />
              <b><span>{name}</span>{p.id === lobby.ich && <small> ({t('schuhkarton.du')})</small>}</b>
              <span className="sk-platz-lage" id={`sk-lage-${i}`} data-bereit={(p.id !== null && p.da) || undefined}>{lage}</span>
            </>
          );
          return p.wahl === null
            ? <div key={i} className="sk-platz" data-bot>{inhalt}</div>
            : (
              <button key={i} type="button" className="sk-platz" role={zwei ? 'checkbox' : 'radio'} aria-label={name} aria-describedby={`sk-lage-${i}`} aria-checked={p.rolle === 'alien'}
                data-bot={p.bot !== null || undefined} data-weg={!p.da || undefined} disabled={!chef} onClick={() => waehle(p.wahl!)}>{inhalt}</button>
            );
        })}
      </div>

      <Figurenwahl lobby={lobby} senden={senden} />

      <p className="sk-buehne-satz" role="status">
        {getrennt ? t('schuhkarton.wiederkommen')
          : hinweis && nr !== weggelesen ? <span key={nr} role="alert">{grundText(hinweis.grund)}</span>
            : geteilt === 'nein' ? t('schuhkarton.teilenGehtNicht')
              : !chef ? tf(zwei ? 'schuhkarton.wahlGastZwei' : 'schuhkarton.wahlGast', { name: gastgeber })
                : zwei ? t(zufall ? 'schuhkarton.losHinweisZwei' : lobby.aliens.length === 1 ? 'schuhkarton.wahlHinweisNochEins' : 'schuhkarton.wahlHinweisZwei')
                  : zufall ? t('schuhkarton.losHinweis') : t('schuhkarton.wahlHinweis')}
      </p>

      <footer className="sk-raumfuss">
        <div className="sk-plaetze">
          <span aria-hidden="true">{t('schuhkarton.plaetze')}</span>
          <Platzregler plaetze={lobby.plaetze} mindestens={lobby.leute.length} gesperrt={!chef} onWahl={(n) => senden({ t: 'plaetze', plaetze: n })} />
        </div>
        <button type="button" className="sk-los" role="radio" aria-checked={zufall} disabled={!chef} onClick={() => waehle([])}><Symbol art="wuerfel" />{t(zwei ? 'schuhkarton.auslosenZwei' : 'schuhkarton.auslosen')}</button>
        {chef && <button type="button" className="sk-haupt sk-riesig" data-pad-haupt disabled={getrennt} onClick={() => senden({ t: 'start' })}><Symbol art="los" />{t('schuhkarton.los')}</button>}
      </footer>
      {freunde && <Freunde lobby={lobby} onZu={() => setFreunde(false)} />}
    </div></div>
  );
}
