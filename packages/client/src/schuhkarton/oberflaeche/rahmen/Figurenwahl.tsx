/** Welche Figur man selbst ist, solange man Mensch ist. Jeder sucht seine aus; was ein anderer hat, ist gesperrt, Bots nehmen den Rest. */
import type { ReactNode } from 'react';

import type { AnServer, Lobby } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { merkeSkin } from '../../skin';
import { MenschG } from './Figuren';
import './figurenwahl.css';

export function Figurenwahl({ lobby, senden }: { lobby: Lobby; senden: (n: AnServer) => void }): ReactNode {
  return (
    <section className="sk-figurenwahl">
      <h2 id="sk-figurenwahl">{t('schuhkarton.figur')}</h2>
      <div role="radiogroup" aria-labelledby="sk-figurenwahl">
        {SKINS.map((s) => {
          const wer = lobby.leute.find((p) => p.skin === s), meine = wer?.id === lobby.ich, figur = t(`schuhkarton.figur.${s}`), weg = wer !== undefined && !meine;
          return (
            // Gemerkt wird schon das Tippen: Käme jemand zuvor, bliebe es trotzdem der Wunsch fürs nächste Mal.
            <button key={s} type="button" role="radio" aria-checked={meine} disabled={weg} title={figur}
              aria-label={weg ? tf('schuhkarton.figurVergeben', { figur, name: wer.name }) : figur} onClick={() => { merkeSkin(s); if (!meine) senden({ t: 'skin', skin: s }); }}>
              <svg className="sk-figur" viewBox="-46 -158 92 100" aria-hidden="true"><MenschG id={s} /></svg>
              {weg && <small aria-hidden="true">{wer.name}</small>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
