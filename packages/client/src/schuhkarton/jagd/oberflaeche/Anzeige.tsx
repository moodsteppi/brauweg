/**
 * Alles, was während der Fangjagd über dem Bild liegt, und das ist mit Absicht wenig: ein Schild mit der Zeit, unter dem rechten
 * Daumen höchstens zwei Knöpfe. Alles andere erscheint nur, solange es gilt, und verschwindet wieder. Hochkant wie quer.
 *
 * Laufen, Umsehen und die Hand des Alien gehören der Eingabe. Sie hängt an der Fläche darunter: Alles hier lässt Finger
 * durch, was kein Knopf ist.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Aktion, MenschId } from '@brauweg/schuhkarton-kern/jagd/typen';
import { WEG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { fuehle, vibrationAn } from '../../oberflaeche/fuehlbar';
import { RufBild, Versteckbild } from './Bilder';
import type { Hinweis } from './hinweis';
import { Horchpfeile } from './Horchpfeile';
import './jagd.css';
import { AlienKnoepfe, MenschKnoepfe } from './Knoepfe';
import { AndereReihe, Menue, Stand } from './Kopf';
import { useLage, type Spielquelle } from './lage';
import { verbindeTasten, type Tasten } from './tasten';
import { hinweisSatz } from './texte';
import { hatKnopf, istTippen } from './tun';

export interface AnzeigeProps {
  quelle: Spielquelle;
  verbunden: boolean;
  /** Die Karte zum Knacken liegt da, wo sonst die Knöpfe sind. */
  knackt?: boolean;
  tu: (a: Aktion) => void;
  springen: (an: boolean) => void;
  /** Nur beim Alien: das ganze Haus oder die Hand von nah. */
  onUebersicht: (an: boolean) => void;
  onVerlassen: () => void;
}

/** So lange darf die Hand noch zu Ende bringen, was sie tut. Läuft vom ersten Blick an von selbst weiter, sonst ruckte es mit jeder Sicht. */
function Rufuhr({ quelle }: { quelle: Spielquelle }): ReactNode {
  const [alter] = useState(() => { const s = quelle.sicht(), seit = s?.alien.pflicht?.eigen?.seit; return s && seit !== undefined ? Math.max(0, s.zeit - seit) : 0; });
  return <i className="skj-rufuhr" aria-hidden="true" style={{ animationDuration: `${WEG.dauer.ruf}s`, animationDelay: `${-alter}s` }} />;
}

function Hinweiszeile({ hinweis, quelle }: { hinweis: Hinweis; quelle: Spielquelle }): ReactNode {
  return (
    <p key={hinweis.text} className="skj-hinweis" data-ton={hinweis.ton} role={hinweis.ton === 'ruhig' ? 'status' : 'alert'}>
      {hinweis.spiel && <RufBild spiel={hinweis.spiel} />}<span>{hinweisSatz(hinweis)}</span>{hinweis.spiel && <Rufuhr quelle={quelle} />}
    </p>
  );
}

export function Anzeige({ quelle, verbunden, knackt = false, tu, springen, onUebersicht, onVerlassen }: AnzeigeProps): ReactNode {
  const lage = useLage(quelle);
  const [menue, setMenue] = useState(false), [vibration, setVibration] = useState(vibrationAn);
  const mensch = lage?.mensch ?? null, alien = lage?.alien ?? null, ende = lage?.phase === 'ende', dabei = mensch !== null && mensch.drin && !ende;

  const tun = (): void => {
    if (!mensch || !dabei) return;
    if (istTippen(mensch.tat.art)) { fuehle('druck'); tu({ art: 'zappeln' }); return; }
    if (mensch.tat.art === 'warten' || mensch.tat.art === 'unterwegs') return;
    // Auch „nichts“ geht mit der Taste an den Server: Vielleicht steht man dort schon vor etwas, das dieses Gerät noch nicht sieht.
    if (hatKnopf(mensch.tat.art)) fuehle('halten');
    tu({ art: 'tun' });
  };
  const huepfen = (an: boolean): void => {
    if (an && mensch && istTippen(mensch.tat.art)) { tun(); return; }
    if (an) { if (!dabei || !mensch.frei) return; fuehle('druck'); }
    springen(an);
  };
  const uebersicht = (): void => { if (alien && !alien.weg) { fuehle('druck'); onUebersicht(!alien.uebersicht); } };

  const tasten = useRef<Tasten | null>(null);
  tasten.current = {
    tun, springen: huepfen,
    zurueck: () => setMenue((an) => !an),
    ziffer: (n) => { if (!alien || n !== 1) return false; uebersicht(); return true; },
  };
  useEffect(() => verbindeTasten(() => tasten.current!), []);

  // Was gerade dringend wird, spürt man auch, wenn man woanders hinsieht.
  const hinweis = lage?.hinweis ?? null, dringend = hinweis && hinweis.ton !== 'ruhig' ? hinweis.text : null;
  useEffect(() => { if (dringend) fuehle('warnung'); }, [dringend]);

  const s = quelle.sicht(), namen = useMemo(() => new Map(s?.sitze.map((x) => [x.mensch, x.name])), [s?.sitze.map((x) => x.name).join('\n')]);
  const name = useCallback((id: MenschId): string => namen.get(id) ?? '', [namen]);

  if (!lage) return null;
  return (
    <div className="skj-anzeige" data-rolle={lage.rolle} data-weg={alien?.weg || undefined} data-menue={menue || undefined}>
      {alien && !alien.weg && !ende && <Horchpfeile quelle={quelle} />}
      <div className="skj-ebene">
        {!alien?.weg && <Stand lage={lage} offen={menue} onMenue={() => { fuehle('druck'); setMenue((an) => !an); }} />}
        {!alien?.weg && <AndereReihe andere={lage.andere} ziel={dabei ? mensch.ziel : null} name={name} />}
        {!verbunden ? <p className="skj-hinweis" data-ton="ruhig" role="status"><span>{t('schuhkarton.spiel.verbindungWeg')}</span></p> : hinweis && <Hinweiszeile hinweis={hinweis} quelle={quelle} />}
        {dabei && mensch.versteckt && <p className="skj-versteckt" role="status"><Versteckbild />{t('schuhkarton.jagd.versteckt')}</p>}
        {dabei && !knackt && <MenschKnoepfe mensch={mensch} onTun={tun} onSpringen={huepfen} />}
        {alien && !alien.weg && !ende && <AlienKnoepfe alien={alien} onUebersicht={uebersicht} />}
        {menue && <Menue vibration={vibration} onVibration={setVibration} onZu={() => setMenue(false)} onVerlassen={onVerlassen} />}
      </div>
    </div>
  );
}
