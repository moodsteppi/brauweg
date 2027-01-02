/**
 * Was unter dem rechten Daumen liegt: ein großer Knopf, der sich nach der Lage richtet. Beim Menschen gibt es nur ihn: Ist etwas in Reichweite, tut
 * er genau das, sonst springt er. Beim Alien greift er oder stellt ab, dazu kommen kleinere: daneben der Faustschlag, darüber das Horchen und klein die Übersicht. Laufen und die Hand führen brauchen keinen.
 * Steht das Alien vor etwas Kaputtem, repariert der große Knopf. Mit der Waffe vor ihrem Ausgang macht er ihn zu, vor einem falschen sagt er das; abgelegt wird sie so lange mit dem kleinen daneben.
 */
import { useEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react';

import type { Pannenart } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BLATT, KLETTERN, NETZ, SEIL, TRAGEN } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { beimDruck } from '../../oberflaeche/druck';
import { fuehle } from '../../oberflaeche/fuehlbar';
import type { Zug } from '../vorhersage';
import { Abstellbild, Faustbild, Handbild, Hausbild, Horchbild, Losbild, Pannenbild, Springbild, Tanzbild, TatBild, Waffenbild, Werkzeugbild, Wurfbild, Einwurfbild } from './Bilder';
import { farbstil } from './farbstil';
import type { AlienLage, MenschLage } from './lage';
import { rufe } from './Patzer';
import { tatName } from './texte';
import { hatKnopf, kannLoslassen } from './tun';
import { Zeichen } from './Zeichen';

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

/**
 * Von wann bis wann ein Druck sitzt, seit dem letzten Zug an der Hecke und je Takt in der Hand, und so viel größer als am Ende beginnt der Ring. Beim
 * Ziehen endet er am Rand des Knopfs, beim Zappeln außen um die Stücke herum, die dort schon liegen (`--zug` in jagd.css). In der Hand und am Seil sind es Teile des
 * Takts, denn jeder ist anders lang (`Zug.lang`): Der grüne Streifen bleibt, wo er ist, und der Ring kommt mal schneller, mal langsamer auf ihn zu.
 */
export const TAKTE = { ziehen: { ...KLETTERN.zug.takt, weit: 1.62 }, zappeln: { von: 1 - TRAGEN.fenster, bis: 1, weit: 1.5 }, seiltakt: { von: 1 - SEIL.fenster, bis: 1, weit: 1.5 }, federn: { von: BLATT.fenster.von / BLATT.fenster.bis, bis: 1, weit: 1.5 }, winden: { von: 1 - (2 * NETZ.fenster.gut) / NETZ.takt, bis: 1, weit: 1.5 } } as const;
export const zugweite = (seit: number, { bis, weit }: { bis: number; weit: number } = TAKTE.ziehen): number => 1 + (weit - 1) * (1 - seit / bis);

/**
 * Klettern, Leiter und Zappeln: Ein Ring zieht sich um den Knopf zusammen. Liegt er im grünen Streifen, sitzt der nächste Druck, und der Knopf wird grün.
 * Ging es daneben, steht darüber „Zu früh!“ oder „Zu spät!“. Gezeichnet wird mit jedem Bild an React vorbei, denn der Streifen gilt nur einen Augenblick.
 */
function Zugring({ zug, art }: { zug: () => Zug | null; art: keyof typeof TAKTE }): ReactNode {
  const ring = useRef<HTMLElement>(null), ruf = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ring.current!, knopf = el.parentElement!, wort = ruf.current!;
    let bild = 0, folge = 0, patzer: number | null = null;
    const male = (): void => {
      bild = requestAnimationFrame(male);
      const z = zug(), weite = z && !z.schon ? zugweite(z.seit / (z.lang ?? 1), TAKTE[art]) : 0;
      el.style.transform = `scale(${weite.toFixed(3)})`;
      el.style.opacity = weite >= 1 ? '1' : '0';
      knopf.toggleAttribute('data-sitzt', z?.sitzt === true);
      knopf.toggleAttribute('data-daneben', z?.schon === 'daneben');
      // Es saß: Der Knopf federt einmal, in der Hand wirft es ihn hin und her. Daneben zittert er nur.
      if (z && z.folge > folge) {
        if (art !== 'zappeln') knopf.animate?.([{ scale: 1.22 }, { scale: 1 }], { duration: 220, easing: 'ease-out' });
        else knopf.animate?.([0, 17, -14, 9, -5, 0].map((w, i) => ({ rotate: `${w}deg`, scale: 1 + 0.045 * (5 - i) })), { duration: 480, easing: 'ease-out' });
      } else if (z && patzer !== null && z.patzer > patzer) {
        // Daneben: Der Knopf zuckt, und darüber steht, woran es lag.
        knopf.animate?.([0, -7, 7, -4, 0].map((x) => ({ translate: `${x}px 0` })), { duration: 260 });
        rufe(wort, z.spaet ? 'spaet' : 'frueh');
      }
      folge = z?.folge ?? 0; patzer = z ? z.patzer : null;
    };
    male();
    return () => cancelAnimationFrame(bild);
  }, [zug, art]);
  const streifen = zugweite(TAKTE[art].von, TAKTE[art]);
  return <><i className="skj-zugstreifen" style={{ transform: `scale(${streifen.toFixed(3)})`, '--loch': `${(100 / streifen).toFixed(1)}%` } as CSSProperties} /><i ref={ring} className="skj-zugring" /><em ref={ruf} className="skj-patzer" aria-hidden="true" /></>;
}

/**
 * Aufstehen: Jeder Druck füllt den Ring ein Stück weiter, und der Knopf zuckt, je weiter, desto wilder. Voll heißt: Schneller geht es nicht, gleich steht
 * er. Auch das je Bild an React vorbei: Es zeigt, was das Gerät schon weiß, nicht erst, was der Server geantwortet hat.
 */
function Drueckring({ gerappelt }: { gerappelt: () => number | null }): ReactNode {
  const ring = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = ring.current!, knopf = el.parentElement!, stand = el.querySelector<SVGCircleElement>('.skj-ring-stand')!;
    let bild = 0, war: number | null = null, seite = 1;
    const male = (): void => {
      bild = requestAnimationFrame(male);
      const ist = gerappelt() ?? war ?? 0;
      if (ist === war) return;
      stand.style.strokeDashoffset = (1 - ist).toFixed(3);
      knopf.toggleAttribute('data-voll', ist > 0.999);
      // Der erste Blick ist kein Druck: Vielleicht war die Leitung weg, und er liegt schon eine Weile.
      if (war !== null && ist > war) { seite = -seite; knopf.animate?.([{ scale: 0.86, rotate: `${seite * (3 + 6 * ist)}deg` }, { scale: 1.1, rotate: `${seite * -2}deg` }, { scale: 1, rotate: '0deg' }], { duration: 190, easing: 'ease-out' }); }
      war = ist;
    };
    male();
    return () => cancelAnimationFrame(bild);
  }, [gerappelt]);
  return (
    <svg ref={ring} className="skj-ring skj-drueckring" viewBox="0 0 100 100" aria-hidden="true">
      <circle className="skj-ring-bahn" cx="50" cy="50" r="46" />
      <circle className="skj-ring-stand" cx="50" cy="50" r="46" pathLength="1" />
    </svg>
  );
}

/**
 * Der eine Knopf des Menschen. Er bleibt derselbe, auch wenn sich ändert, was er tut: Läge der Finger beim Wechsel auf einem anderen, hörte der
 * Sprung nie auf. Wie lange er unten ist, zählt; deshalb bleibt der Finger gefangen, auch wenn der Daumen rutscht.
 */
export function MenschKnoepfe({ mensch: { tat, frei, tanz = null }, zug, gerappelt, onDruck, onLoslassen, onTanzen }: { mensch: Pick<MenschLage, 'tat' | 'frei'> & Partial<Pick<MenschLage, 'tanz'>>; zug: () => Zug | null; gerappelt: () => number | null; onDruck: (an: boolean) => void; /** Von der Hakenkanone weg oder vom Seil herunter: der kleine Knopf daneben. */ onLoslassen?: (() => void) | undefined; /** Nur der Churro hat ihn. */ onTanzen?: (() => void) | undefined }): ReactNode {
  const hoch = (): void => onDruck(false), hat = hatKnopf(tat.art), pause = tat.pause && { ...tat.pause, wort: tf(`schuhkarton.jagd.pause.${tat.pause.lage}`, { n: tat.pause.rest }) };
  // Verschwindet der Knopf unter dem Daumen, erfährt er auf dem iPhone nichts mehr vom Loslassen, und der Sprung bliebe gedrückt.
  useEffect(() => { if (!hat && !frei) onDruck(false); }, [hat, frei]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="skj-knoepfe">
      {onLoslassen && kannLoslassen(tat.art) && <button type="button" className="skj-klein skj-los" {...beimDruck(onLoslassen)}><Losbild /><b>{t('schuhkarton.jagd.loslassen')}</b><Zeichen griff="nebenbei" /></button>}
      {onTanzen && tanz && !kannLoslassen(tat.art) && <button type="button" className="skj-klein skj-los skj-tanz" aria-pressed={tanz === 'laeuft'} aria-disabled={tanz === 'wartet'} {...beimDruck(onTanzen)}><Tanzbild /><b>{t('schuhkarton.jagd.tanzen')}</b><Zeichen griff="nebenbei" /></button>}
      {(hat || frei) && (
        <button type="button" className={hat ? 'skj-gross skj-tun' : 'skj-gross skj-springen'} data-tat={hat ? tat.art : undefined} data-pause={pause?.lage} aria-label={hat ? undefined : pause ? `${pause.wort}, ${t('schuhkarton.jagd.springen')}` : t('schuhkarton.jagd.springen')} style={farbstil(tat.farbe)}
          onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
            if (e.button > 0) return;
            e.preventDefault();
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
            onDruck(true);
          }}
          onPointerUp={hoch} onPointerCancel={hoch} onLostPointerCapture={hoch}
          onClick={(e) => { if (e.detail === 0) { onDruck(true); hoch(); } }}>
          {hat && tat.stand !== null && (tat.art === 'zappeln' ? <Stuecke stand={tat.stand} /> : <Ring stand={tat.stand} />)}
          {tat.art === 'aufstehen' && <Drueckring gerappelt={gerappelt} />}
          {(tat.art === 'ziehen' || tat.art === 'zappeln' || tat.art === 'seiltakt' || tat.art === 'federn' || tat.art === 'winden') && <Zugring key={tat.art} zug={zug} art={tat.art} />}
          {/* Vor einer Sabotage, die gerade nicht geht: was hier wäre und wann. Springen kann man weiter, das sagt das kleine Zeichen in der Ecke. */}
          {pause && <>{pause.stand !== null && <Ring stand={pause.stand} />}<TatBild art={pause.art} /><b>{pause.wort}</b><i className="skj-schuld"><Springbild /></i></>}
          {pause ? null : !hat ? <Springbild /> : tat.werkzeug ? <Werkzeugbild art={tat.werkzeug} /> : <TatBild art={tat.art} />}{hat && <b>{tatName(tat.art)}</b>}<Zeichen griff="gross" />
        </button>
      )}
    </div>
  );
}

/** Ein Knopf mit Pause. Er bleibt drückbar, auch wenn gerade nichts geht: Ein gesperrter ließe den Finger auf das Haus dahinter durch. */
function Pausenknopf({ art, stand, aus, schuld, bild, onDruck }: {
  art: 'schlag' | 'werfen' | 'hinein' | 'ablegen' | 'horchen'; stand: number | null; aus: boolean; /** Diese Panne ist schuld, dass gar nichts geht. */ schuld: Pannenart | null; bild: ReactNode; onDruck: () => void;
}): ReactNode {
  return (
    <button type="button" className={`skj-pause skj-${art}`} aria-disabled={aus || schuld !== null || stand !== null} {...beimDruck(onDruck)}>
      {stand !== null && !schuld && <Ring stand={stand} />}
      {bild}<b>{t(`schuhkarton.jagd.${art}`)}</b>{schuld && <i className="skj-schuld"><Pannenbild spiel={schuld} /></i>}<Zeichen griff={art === 'horchen' ? 'horchen' : 'schlag'} />
    </button>
  );
}

export function AlienKnoepfe({ alien: { uebersicht, voll, zappelt = null, wirft = false, hinein = false, waffe = null, davor, faust, faustlos, horchen, taub }, onGreifen, onSchlag, onHorchen, onUebersicht }: {
  alien: Partial<Pick<AlienLage, 'zappelt' | 'wirft' | 'hinein' | 'waffe'>> & Pick<AlienLage, 'uebersicht' | 'voll' | 'davor' | 'faust' | 'faustlos' | 'horchen' | 'taub'>; /** Was der große Knopf gerade sagt: greifen, abstellen, reparieren oder zumachen. */ onGreifen: () => void; /** Zuschlagen, oder wegwerfen, wen sie trägt. */ onSchlag: () => void; onHorchen: () => void;
  /** Fehlt in der Übung: Dort ist ohnehin alles zu sehen. */
  onUebersicht?: () => void;
}): ReactNode {
  // Wer sich ein Stück losreißt, reißt auch am Knopf: Dorthin hat man den Daumen schon ausgestreckt.
  const gross = useRef<HTMLButtonElement>(null), vorher = useRef(0);
  useEffect(() => {
    if (zappelt !== null && zappelt > vorher.current) { fuehle('warnung'); gross.current?.animate?.([0, -13, 11, -7, 4, 0].map((w) => ({ rotate: `${w}deg` })), { duration: 480, easing: 'ease-out' }); }
    vorher.current = zappelt ?? 0;
  }, [zappelt]);
  const vor = waffe?.vor ?? null, falsch = vor === 'falsch';
  // Vor dem falschen Ausgang geschieht nichts, und das soll man spüren.
  const tu = (): void => { if (falsch) { fuehle('warnung'); gross.current?.animate?.([0, -9, 9, -6, 6, 0].map((x) => ({ translate: `${x}px` })), { duration: 360, easing: 'ease-out' }); } else onGreifen(); };
  return (
    <div className="skj-knoepfe skj-hand">
      {onUebersicht && (
        <button type="button" className="skj-klein skj-uebersicht" aria-pressed={uebersicht} aria-label={t('schuhkarton.jagd.uebersicht')} {...beimDruck(onUebersicht)}>
          {uebersicht ? <Handbild /> : <Hausbild />}<Zeichen griff="uebersicht" />
        </button>
      )}
      <Pausenknopf art="horchen" stand={horchen} aus={false} schuld={taub} bild={<Horchbild />} onDruck={onHorchen} />
      {/* Hat sie jemanden oder den Flitzer, ist es derselbe Knopf: Schlagen kann sie dann ohnehin nicht. */}
      {wirft
        ? <Pausenknopf art={hinein ? 'hinein' : 'werfen'} stand={null} aus={false} schuld={null} bild={hinein ? <Einwurfbild /> : <Wurfbild />} onDruck={onSchlag} />
        : vor ? <Pausenknopf art="ablegen" stand={null} aus={false} schuld={null} bild={<Abstellbild />} onDruck={onSchlag} />
        : <Pausenknopf art="schlag" stand={faust} aus={voll} schuld={faustlos} bild={<Faustbild />} onDruck={onSchlag} />}
      <button ref={gross} type="button" className="skj-gross skj-greifen" data-voll={voll || undefined} data-davor={davor ?? undefined} data-vor={vor ?? undefined} aria-disabled={falsch || undefined} style={vor && !falsch ? farbstil(waffe?.farbe) : undefined} {...beimDruck(tu)}>
        {zappelt !== null && <Stuecke stand={zappelt} />}
        {vor ? <Waffenbild kreuz={falsch} /> : voll ? <Abstellbild /> : davor ? <Pannenbild spiel={davor} /> : <Handbild />}<b>{t(vor ? `schuhkarton.jagd.${falsch ? 'falsch' : 'zumachen'}` : voll ? 'schuhkarton.jagd.abstellen' : davor ? 'schuhkarton.jagd.reparieren' : 'schuhkarton.jagd.greifen')}</b><Zeichen griff="greifen" />
      </button>
    </div>
  );
}
