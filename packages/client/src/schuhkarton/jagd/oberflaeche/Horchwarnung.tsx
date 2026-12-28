/**
 * „Stehen bleiben!“ Die Warnung liegt groß im oberen Drittel, und der ganze Rand des Bildes leuchtet mit: erst gelb, solange die kleinen Wellen
 * laufen, dann rot, und grün, sobald man wirklich still ist. Der Ring läuft ab, bis die große Welle über einen hinweg ist.
 */
import { useEffect, useRef, type ReactNode } from 'react';

import { t } from '../../../i18n';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { Haltbild, Horchbild, Versteckbild } from './Bilder';
import type { Horchlage } from './horchwarnung';
import type { Spielquelle } from './lage';

export function Horchwarnung({ quelle, lage: { art, laut, um, welle } }: { quelle: Spielquelle; lage: Horchlage }): ReactNode {
  const befehl = art === 'jetzt' || art === 'finger', kreis = useRef<SVGCircleElement>(null), ende = useRef(um);
  ende.current = um;
  useEffect(() => { if (befehl) fuehle('warnung'); }, [befehl]);
  // Der Ring hängt an der Welle und nicht an einer eigenen Uhr: Wer ihr entgegenläuft, hat weniger Zeit.
  useEffect(() => {
    let bild = 0, dauer = 0;
    const male = (): void => {
      bild = requestAnimationFrame(male);
      const s = quelle.sicht();
      if (!s || !kreis.current) return;
      const rest = Math.max(0, ende.current - s.zeit);
      dauer = Math.max(dauer, rest);
      kreis.current.style.strokeDashoffset = (1 - (dauer > 0 ? rest / dauer : 0)).toFixed(3);
    };
    male();
    return () => cancelAnimationFrame(bild);
  }, [quelle, welle]);
  const satz = t(`schuhkarton.jagd.horcht.${art}`), dazu = befehl ? t(laut ? 'schuhkarton.jagd.horcht.laut' : art === 'finger' ? 'schuhkarton.jagd.horcht.still.finger' : 'schuhkarton.jagd.horcht.still') : null;
  return (
    <div className="skj-horcht" data-art={art} data-laut={laut || undefined}>
      <p role="alert">
        <span className="skj-horcht-bild">
          {art !== 'gut' && art !== 'sicher' && <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" /><circle ref={kreis} cx="50" cy="50" r="44" pathLength="1" /></svg>}
          {befehl ? <Haltbild /> : art === 'gut' || art === 'sicher' ? <Versteckbild /> : <Horchbild />}
        </span>
        <span><b>{satz}</b>{dazu && <small>{dazu}</small>}</span>
      </p>
    </div>
  );
}
