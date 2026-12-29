/**
 * Was unter dem rechten Daumen liegt: ein großer Knopf, der sich nach der Lage richtet, und kleinere daneben. Beim Menschen Tun und
 * Springen, beim Alien Greifen oder Abstellen, daneben der Faustschlag, darüber das Horchen und klein die Übersicht. Laufen und die Hand führen brauchen keinen.
 * Steht das Alien vor etwas Kaputtem, repariert der große Knopf.
 */
import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';

import type { SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KLETTERN, TRAGEN } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { beimDruck } from '../../oberflaeche/druck';
import { fuehle } from '../../oberflaeche/fuehlbar';
import type { Zug } from '../vorhersage';
import { Abstellbild, Faustbild, Handbild, Hausbild, Horchbild, Pannenbild, Springbild, TatBild, Werkzeugbild } from './Bilder';
import { farbstil } from './farbstil';
import type { AlienLage, MenschLage } from './lage';
import { tatName } from './texte';
import { hatKnopf } from './tun';

const Ring = ({ stand }: { stand: number }): ReactNode => (
  <svg className="skj-ring" viewBox="0 0 100 100" aria-hidden="true">
    <circle className="skj-ring-bahn" cx="50" cy="50" r="46" />
    <circle className="skj-ring-stand" cx="50" cy="50" r="46" pathLength="1" style={{ strokeDashoffset: 1 - stand }} />
  </svg>
);

/** Wie weit sich jemand schon losgezappelt hat: ein Stück im Knopf für jedes Mal, das saß. Beim Menschen und beim Alien dasselbe Bild. */
const Stuecke = ({ stand }: { stand: number }): ReactNode => (
  <svg className="skj-stuecke" viewBox="0 0 100 100" aria-hidden="true">
    {Array.from({ length: TRAGEN.treffer }, (_, i) => (
      <circle key={i} cx="50" cy="50" r="45" pathLength={TRAGEN.treffer} strokeDasharray={`0.84 ${TRAGEN.treffer}`} strokeDashoffset={-i - 0.08} data-voll={i < Math.round(stand * TRAGEN.treffer) || undefined} />
    ))}
  </svg>
);

/** So viel größer als der Knopf beginnt der Ring; am Ende des Takts liegt er auf seinem Rand. */
const ZUGRING = 1.62;
export interface Takt { von: number; bis: number }
/** Von wann bis wann ein Druck sitzt, seit dem letzten Zug an der Hecke und je Takt in der Hand. */
export const TAKTE: { ziehen: Takt; zappeln: Takt } = { ziehen: KLETTERN.zug.takt, zappeln: { von: TRAGEN.takt - TRAGEN.fenster, bis: TRAGEN.takt } };
export const zugweite = (seit: number, bis: number = KLETTERN.zug.takt.bis): number => 1 + (ZUGRING - 1) * (1 - seit / bis);

/**
 * Klettern und Zappeln: Ein Ring zieht sich um den Knopf zusammen. Liegt er im grünen Streifen, sitzt der nächste Druck, und der Knopf wird grün.
 * Gezeichnet wird mit jedem Bild an React vorbei, denn der Streifen gilt nur einen Augenblick.
 */
function Zugring({ zug, art }: { zug: () => Zug | null; art: keyof typeof TAKTE }): ReactNode {
  const ring = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ring.current!, knopf = el.parentElement!;
    let bild = 0, folge = 0, schon: Zug['schon'] = null;
    const male = (): void => {
      bild = requestAnimationFrame(male);
      const z = zug(), weite = z && !z.schon ? zugweite(z.seit, TAKTE[art].bis) : 0;
      el.style.transform = `scale(${weite.toFixed(3)})`;
      el.style.opacity = weite >= 1 ? '1' : '0';
      knopf.toggleAttribute('data-sitzt', z?.sitzt === true);
      knopf.toggleAttribute('data-daneben', z?.schon === 'daneben');
      // Es saß: Der Knopf federt einmal, in der Hand wirft es ihn hin und her. Daneben zittert er nur.
      if (z && z.folge > folge) {
        if (art === 'ziehen') knopf.animate?.([{ scale: 1.22 }, { scale: 1 }], { duration: 220, easing: 'ease-out' });
        else knopf.animate?.([0, 17, -14, 9, -5, 0].map((w, i) => ({ rotate: `${w}deg`, scale: 1 + 0.045 * (5 - i) })), { duration: 480, easing: 'ease-out' });
      } else if (z?.schon === 'daneben' && schon !== 'daneben') knopf.animate?.([0, -5, 5, -3, 0].map((x) => ({ translate: `${x}px 0` })), { duration: 220 });
      folge = z?.folge ?? 0; schon = z?.schon;
    };
    male();
    return () => cancelAnimationFrame(bild);
  }, [zug, art]);
  return <><i className="skj-zugstreifen" style={{ transform: `scale(${zugweite(TAKTE[art].von, TAKTE[art].bis).toFixed(3)})` }} /><i ref={ring} className="skj-zugring" /></>;
}

/** Wie lange der Sprungknopf unten ist, zählt; der Finger bleibt deshalb gefangen, auch wenn der Daumen rutscht. */
function Sprungknopf({ onSpringen }: { onSpringen: (an: boolean) => void }): ReactNode {
  const hoch = (): void => onSpringen(false);
  return (
    <button type="button" className="skj-springen" aria-label={t('schuhkarton.jagd.springen')}
      onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
        if (e.button > 0) return;
        e.preventDefault();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
        onSpringen(true);
      }}
      onPointerUp={hoch} onPointerCancel={hoch} onLostPointerCapture={hoch}
      onClick={(e) => { if (e.detail === 0) { onSpringen(true); hoch(); } }}>
      <Springbild /><kbd>␣</kbd>
    </button>
  );
}

export function MenschKnoepfe({ mensch: { tat, frei }, zug, onTun, onSpringen }: { mensch: Pick<MenschLage, 'tat' | 'frei'>; zug: () => Zug | null; onTun: () => void; onSpringen: (an: boolean) => void }): ReactNode {
  return (
    <div className="skj-knoepfe">
      {hatKnopf(tat.art) && (
        <button key={tat.art} type="button" className="skj-gross skj-tun" data-tat={tat.art} style={farbstil(tat.farbe)} {...beimDruck(onTun)}>
          {tat.stand !== null && (tat.art === 'zappeln' ? <Stuecke stand={tat.stand} /> : <Ring stand={tat.stand} />)}
          {(tat.art === 'ziehen' || tat.art === 'zappeln') && <Zugring zug={zug} art={tat.art} />}
          {tat.werkzeug ? <Werkzeugbild art={tat.werkzeug} /> : <TatBild art={tat.art} />}<b>{tatName(tat.art)}</b><kbd>E</kbd>
        </button>
      )}
      {/* In der Ecke, damit er stehen bleibt, wenn der große kommt und geht: Sonst träfe der Daumen den falschen. */}
      {frei && <Sprungknopf onSpringen={onSpringen} />}
    </div>
  );
}

/** Ein Knopf mit Pause. Er bleibt drückbar, auch wenn gerade nichts geht: Ein gesperrter ließe den Finger auf das Haus dahinter durch. */
function Pausenknopf({ art, taste, stand, aus, schuld, bild, onDruck }: {
  art: 'schlag' | 'horchen'; taste: string; stand: number | null; aus: boolean; /** Diese Panne ist schuld, dass gar nichts geht. */ schuld: SpielArt | null; bild: ReactNode; onDruck: () => void;
}): ReactNode {
  return (
    <button type="button" className={`skj-pause skj-${art}`} aria-disabled={aus || schuld !== null || stand !== null} {...beimDruck(onDruck)}>
      {stand !== null && !schuld && <Ring stand={stand} />}
      {bild}<b>{t(`schuhkarton.jagd.${art}`)}</b>{schuld && <i className="skj-schuld"><Pannenbild spiel={schuld} /></i>}<kbd>{taste}</kbd>
    </button>
  );
}

export function AlienKnoepfe({ alien: { uebersicht, voll, zappelt = null, davor, faust, faustlos, horchen, taub }, onGreifen, onSchlag, onHorchen, onUebersicht }: {
  alien: Partial<Pick<AlienLage, 'zappelt'>> & Pick<AlienLage, 'uebersicht' | 'voll' | 'davor' | 'faust' | 'faustlos' | 'horchen' | 'taub'>; /** Was der große Knopf gerade sagt: greifen, abstellen oder reparieren. */ onGreifen: () => void; onSchlag: () => void; onHorchen: () => void;
  /** Fehlt in der Übung: Dort ist ohnehin alles zu sehen. */
  onUebersicht?: () => void;
}): ReactNode {
  // Wer sich ein Stück losreißt, reißt auch am Knopf: Dorthin hat man den Daumen schon ausgestreckt.
  const gross = useRef<HTMLButtonElement>(null), vorher = useRef(0);
  useEffect(() => {
    if (zappelt !== null && zappelt > vorher.current) { fuehle('warnung'); gross.current?.animate?.([0, -13, 11, -7, 4, 0].map((w) => ({ rotate: `${w}deg` })), { duration: 480, easing: 'ease-out' }); }
    vorher.current = zappelt ?? 0;
  }, [zappelt]);
  return (
    <div className="skj-knoepfe skj-hand">
      {onUebersicht && (
        <button type="button" className="skj-klein skj-uebersicht" aria-pressed={uebersicht} aria-label={t('schuhkarton.jagd.uebersicht')} {...beimDruck(onUebersicht)}>
          {uebersicht ? <Handbild /> : <Hausbild />}<kbd>1</kbd>
        </button>
      )}
      <Pausenknopf art="horchen" taste="Q" stand={horchen} aus={false} schuld={taub} bild={<Horchbild />} onDruck={onHorchen} />
      <Pausenknopf art="schlag" taste="␣" stand={faust} aus={voll} schuld={faustlos} bild={<Faustbild />} onDruck={onSchlag} />
      <button ref={gross} type="button" className="skj-gross skj-greifen" data-voll={voll || undefined} data-davor={davor ?? undefined} {...beimDruck(onGreifen)}>
        {zappelt !== null && <Stuecke stand={zappelt} />}
        {voll ? <Abstellbild /> : davor ? <Pannenbild spiel={davor} /> : <Handbild />}<b>{t(voll ? 'schuhkarton.jagd.abstellen' : davor ? 'schuhkarton.jagd.reparieren' : 'schuhkarton.jagd.greifen')}</b><kbd>E</kbd>
      </button>
    </div>
  );
}
