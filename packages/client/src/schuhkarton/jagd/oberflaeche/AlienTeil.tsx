/** Was nur das Alien sieht: Klopfen und Schütteln mit Pausenring und seine Tasche. Greifen macht die Hand selbst. */
import type { ReactNode } from 'react';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { beimDruck } from '../../oberflaeche/spiel/druck';
import { Klopfbild, Schuettelbild } from './Bilder';
import { Ring } from './Halteknopf';
import type { AlienLage, Pausenring } from './lage';
import { Taschenreihe } from './MenschTeil';

function Pausenknopf({ name, bild, pause, gesperrt, taste, onDruck }: { name: string; bild: ReactNode; pause: Pausenring; gesperrt: boolean; taste: string; onDruck: () => void }): ReactNode {
  const bereit = pause.rest === 0 && !gesperrt;
  return (
    <button type="button" className="skj-schlag" data-bereit={bereit || undefined} aria-disabled={!bereit || undefined}
      aria-label={`${name}, ${pause.rest > 0 ? tf('schuhkarton.jagd.pause', { n: pause.rest }) : t('schuhkarton.jagd.bereit')}`} {...beimDruck(onDruck)}>
      <Ring stand={pause.stand} />
      {bild}<b>{name}</b>{pause.rest > 0 && <small>{tf('schuhkarton.jagd.pause', { n: pause.rest })}</small>}<kbd>{taste}</kbd>
    </button>
  );
}

export function AlienTeil({ alien, onKlopfen, onSchuetteln }: { alien: AlienLage; onKlopfen: () => void; onSchuetteln: () => void }): ReactNode {
  return (
    <>
      {alien.tasche.length > 0 && <div className="skj-habe"><Taschenreihe tasche={alien.tasche} plaetze={0} /></div>}
      <div className="skj-knoepfe">
        <Pausenknopf name={t('schuhkarton.jagd.klopfen')} bild={<Klopfbild />} pause={alien.klopfen} gesperrt={false} taste="1" onDruck={onKlopfen} />
        <Pausenknopf name={t('schuhkarton.jagd.schuetteln')} bild={<Schuettelbild />} pause={alien.schuetteln} gesperrt={alien.gerufen} taste="2" onDruck={onSchuetteln} />
      </div>
    </>
  );
}
