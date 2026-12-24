/** Der Kaugummiautomat: drei Teile, eins davon darf mit. Zu geht er mit Tun oder von selbst, sobald man weggeht. */
import type { ReactNode } from 'react';

import type { TeilArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { AUTOMATWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import { beimDruck } from '../../oberflaeche/spiel/druck';
import { TeilBild } from './Bilder';
import type { MenschLage } from './lage';
import { teilName } from './texte';

export function Automat({ automat, onKauf }: { automat: NonNullable<MenschLage['automat']>; onKauf: (teil: TeilArt) => void }): ReactNode {
  const { angebot, arbeitet, fehlt } = automat, geht = !arbeitet && fehlt === 0;
  return (
    <section className="skj-feld skj-automat" role="group" aria-label={t('schuhkarton.jagd.automat')}>
      <h2>{t('schuhkarton.jagd.automat')}</h2>
      <div>
        {angebot.map((teil, i) => (
          <button key={`${i} ${teil}`} type="button" disabled={!geht} {...beimDruck(() => { if (geht) onKauf(teil); })}>
            <TeilBild art={teil} /><b>{teilName(teil)}</b><kbd>{i + 1}</kbd>
          </button>
        ))}
      </div>
      <p className="skj-preis" role="status">
        <TeilBild art="knopf" />
        {arbeitet ? t('schuhkarton.jagd.automat.arbeitet') : fehlt > 0 ? tn('schuhkarton.jagd.automat.fehlt', fehlt) : tf('schuhkarton.jagd.automat.preis', { n: AUTOMATWERTE.preis })}
      </p>
    </section>
  );
}
