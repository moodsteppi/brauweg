/**
 * Alles, was während der Fangjagd über dem Bild liegt, und das ist mit Absicht wenig: ein Schild mit der Zeit, die Knöpfe unter dem
 * rechten Daumen und für Menschen eine kleine Karte mit Wegpunkt. Alles andere erscheint nur, solange es gilt. Hochkant wie quer.
 *
 * Laufen, Umsehen und die Hand des Alien gehören der Eingabe. Sie hängt an der Fläche darunter: Alles hier lässt Finger
 * durch, was kein Knopf ist.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Aktion, MenschId, Pannenart } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';
import { beimDruck } from '../../oberflaeche/druck';
import { fuehle, vibrationAn } from '../../oberflaeche/fuehlbar';
import { Symbol } from '../../oberflaeche/rahmen/Symbole';
import { useGeraet } from '../eingabe/geraet';
import type { Folgeziel } from '../zuschauerkamera';
import { beiMausweg, brauchtZeiger, useKlickrat } from '../eingabe/mausblick';
import { Auswege } from './Auswege';
import { Pannenbild, Versteckbild, Waffenbild, Werkzeugbild } from './Bilder';
import type { Hinweis, Ton } from './hinweis';
import { Farbrand } from './Farbrand';
import { Freihalter } from './Freihalter';
import { Horchpfeile } from './Horchpfeile';
import { Horchwarnung } from './HorchwarnungAnzeige';
import { Minikarte } from './Minikarte';
import { Wegpunkt } from './Wegpunkt';
import { Zuschauerreihe, Zuschauknoepfe } from './Zuschauen';
import './jagd.css';
import './rahmen.css';
import { AlienKnoepfe, MenschKnoepfe } from './Knoepfe';
import { AndereReihe, Menue, Stand, Taschen } from './Kopf';
import { Laermbogen } from './Laermbogen';
import { farbstil } from './farbstil';
import { useLage, type Lage, type Spielquelle } from './lage';
import { verbindePadtasten } from './padtasten';
import { verbindeTasten, type Tasten } from './tasten';
import { hinweisSatz } from './texte';
import { brauchtTakt, brauchtTempo, hatKnopf, kannLoslassen, wirktGehalten, ziehtSofort } from './tun';
import type { Uebungsziel } from './uebungslauf';
import { Verlaengerungsrand } from './Verlaengerungsrand';
import { Zeichen } from './Zeichen';

export interface AnzeigeProps {
  quelle: Spielquelle;
  verbunden: boolean;
  /** Die Karte zum Knacken liegt da, wo sonst die Knöpfe sind. */
  knackt?: boolean;
  tu: (a: Aktion) => void;
  springen: (an: boolean) => void;
  /** An der Hecke ein Stück höher ziehen, in der Hand zappeln, geschleudert sich hochdrücken. */
  onZiehen: () => void;
  /** Alles Weitere gibt es nur beim Alien. Greift dort zu, wo die Hand gerade ist, oder stellt ab, was sie hält. */
  onGreifen: () => void;
  onSchlag: () => void;
  onHorchen: () => void;
  onReparieren: (spiel: Pannenart) => void;
  /** Das ganze Haus oder die Hand von nah. */
  onUebersicht: (an: boolean) => void;
  /** Beim Zuschauen: zwischen dem ganzen Haus und dem Fliegen wechseln, und jemandem folgen, dem nächsten oder diesem. */
  onZuschauen: (was: 'haus' | 'naechster' | { folge: Folgeziel }) => void;
  /** Genug gesehen: Der Film ist aus. */
  onFilmweg?: () => void;
  onVerlassen: () => void;
  uebung?: UebungAnzeige;
}
/** Was die Übung statt Uhr und Hinweis zeigt. `satz`: null, wenn sie vorbei ist. */
export interface UebungAnzeige { schritt: string; satz: string | null; ton: Ton; ziel: Uebungsziel | null; onUeberspringen: () => void }

function Hinweiszeile({ hinweis }: { hinweis: Hinweis }): ReactNode {
  return (
    <p key={hinweis.text} className="skj-hinweis" data-ton={hinweis.ton} role={hinweis.ton === 'ruhig' ? 'status' : 'alert'}>
      {hinweis.spiel && <Pannenbild spiel={hinweis.spiel} />}{hinweis.waffe && <i className="skj-farbfeld" style={farbstil(hinweis.farbe)}><Waffenbild /></i>}{hinweis.werkzeug && <i className="skj-farbfeld" style={farbstil(hinweis.farbe)}><Werkzeugbild art={hinweis.werkzeug} /></i>}<span>{hinweisSatz(hinweis)}</span>
    </p>
  );
}

export function Anzeige({ quelle, verbunden, knackt = false, tu, springen, onZiehen, onGreifen, onSchlag, onHorchen, onReparieren, onUebersicht, onZuschauen, onFilmweg, onVerlassen, uebung }: AnzeigeProps): ReactNode {
  const lage = useLage(quelle);
  const [menue, setMenue] = useState(false), [karteGross, setKarteGross] = useState(false), [vibration, setVibration] = useState(vibrationAn);
  const mensch = lage?.mensch ?? null, alien = lage?.alien ?? null, ende = lage?.phase === 'ende', dabei = mensch !== null && mensch.drin && !ende;

  /** Loslassen und im Steigrohr umkehren sind für die Regeln ein Sprung: kurz gedrückt und wieder hoch. */
  const kurzSpringen = (): void => { fuehle('druck'); springen(true); springen(false); };
  const tun = (): void => {
    if (!mensch || !dabei) return;
    // Sitzt der Druck, spürt man es auch.
    if (brauchtTakt(mensch.tat.art)) { fuehle(quelle.zug()?.sitzt ? 'sitzt' : 'druck'); onZiehen(); return; }
    if (ziehtSofort(mensch.tat.art)) { fuehle('halten'); onZiehen(); return; }
    if (brauchtTempo(mensch.tat.art)) { fuehle((quelle.gerappelt() ?? 1) < 1 ? 'halten' : 'druck'); onZiehen(); return; }
    if (mensch.tat.art === 'umkehren' || mensch.tat.art === 'segeln' || wirktGehalten(mensch.tat.art)) { kurzSpringen(); return; }
    if (mensch.tat.art === 'unterwegs' || mensch.tat.art === 'klebt') return;
    // Auch „nichts“ geht mit der Taste an den Server: Vielleicht steht man dort schon vor etwas, das dieses Gerät noch nicht sieht.
    if (hatKnopf(mensch.tat.art)) fuehle('halten');
    tu({ art: 'tun' });
  };
  const springt = useRef(false);
  /** Der eine Knopf und die Leertaste: Was in Reichweite ist, geht vor, sonst springt er. */
  const druck = (an: boolean): void => {
    if (!an) { if (springt.current) { springt.current = false; springen(false); } return; }
    if (!mensch || !dabei) return;
    const haelt = wirktGehalten(mensch.tat.art);
    // Wer den Knopf beim Zugreifen gleich unten lässt, will mit dem Fisch hinauf: Der Druck gilt dort als lang und lässt ihn nicht wieder los.
    if (mensch.tat.art === 'festhalten') tun();
    else {
      if (hatKnopf(mensch.tat.art) && !haelt) { tun(); return; }
      if (!mensch.frei && !haelt) return;
      fuehle('druck');
    }
    springt.current = true;
    springen(true);
  };
  const loslassen = (): void => { if (mensch && dabei && kannLoslassen(mensch.tat.art)) kurzSpringen(); };
  /** Dabei schaut er in die Kamera, also zu dem, der ihn spielt. */
  const tanzen = (): void => { if (mensch && dabei && (mensch.tanz === 'geht' || mensch.tanz === 'laeuft')) { fuehle('druck'); tu({ art: 'tanzen', winkel: quelle.blick().gier + Math.PI }); } };
  const jagt = alien !== null && !alien.weg && !ende;
  const uebersicht = (): void => { if (jagt) { fuehle('druck'); onUebersicht(!alien.uebersicht); } };
  const greifen = (): void => { if (!jagt || alien.waffe?.vor === 'falsch') return; fuehle('halten'); if (alien.davor) onReparieren(alien.davor); else if (alien.waffe?.vor) tu({ art: 'zumachen' }); else onGreifen(); };
  /** Mit jemandem in der Hand heißt derselbe Knopf „Werfen“, mit der Waffe vor einem Ausgang „Ablegen“: Der große macht dort zu. */
  const schlag = (): void => { if (jagt && alien.waffe?.vor) { fuehle('halten'); onGreifen(); } else if (jagt && (alien.wirft || (!alien.voll && !alien.faustlos && alien.faust === null))) { fuehle('halten'); onSchlag(); } };
  const horchen = (): void => { if (jagt && !alien.taub && alien.horchen === null) { fuehle('halten'); onHorchen(); } };
  const karte = (): void => { fuehle('druck'); setKarteGross((an) => !an); };
  const schaut = lage?.zuschauen ?? null, fliegt = schaut && !schaut.filmt ? schaut : null, schaue = (was: Parameters<typeof onZuschauen>[0]): void => { if (fliegt) { fuehle('druck'); onZuschauen(was); } };

  const filmweg = lage?.ueberspringbar && onFilmweg ? () => { fuehle('druck'); onFilmweg(); } : undefined, ueberspringt = filmweg ?? (uebung?.satz && !alien?.weg && !menue ? uebung.onUeberspringen : undefined);
  // Uhr, Schlüssel und Taschen schauten sonst unter dem schwarzen Balken hervor; im Menü gelten sie wieder.
  const imFilm = filmweg !== undefined && !menue;
  const tasten = useRef<Tasten | null>(null), rolle = useRef<Lage['rolle'] | null>(null);
  rolle.current = lage?.rolle ?? null;
  tasten.current = {
    tun: schaut ? () => schaue('naechster') : alien ? greifen : tun,
    springen: alien ? (an) => { if (an) schlag(); } : druck,
    horchen: !mensch ? horchen : kannLoslassen(mensch.tat.art) ? loslassen : tanzen, karte: schaut ? () => schaue('haus') : alien ? uebersicht : () => { if (dabei) karte(); },
    zurueck: () => { if (!ende) setMenue((an) => !an); },
    ueberspringen: ueberspringt,
    schautZu: schaut !== null,
    ziffer: (n) => { if (!alien || n !== 1) return false; uebersicht(); return true; },
  };
  useEffect(() => verbindeTasten(() => tasten.current!), []);
  useEffect(() => verbindePadtasten(() => rolle.current, () => tasten.current!), []);

  // Die gefangene Maus dreht den Blick. Braucht etwas anderes den Zeiger, gibt das Spiel sie so lange her.
  const geraet = useGeraet(), klickrat = useKlickrat(), zeigt = menue || knackt || (!dabei && !schaut) || uebung?.satz === null;
  useEffect(() => { brauchtZeiger(zeigt); return () => brauchtZeiger(false); }, [zeigt]);
  useEffect(() => beiMausweg(() => setMenue(true)), []);

  // Beim Knacken verdeckte sie, was im Haus kommt, und gelesen hat man sie da schon.
  // Und der Knopf unter dem Finger ist weg, bevor der ihn loslässt.
  useEffect(() => { if (knackt || !dabei) { setKarteGross(false); druck(false); } }, [knackt, dabei]); // eslint-disable-line react-hooks/exhaustive-deps

  // Was gerade dringend wird, spürt man auch, wenn man woanders hinsieht.
  const horcht = dabei ? mensch.horcht : null, hinweis = lage?.hinweis && (!horcht || lage.hinweis.ton === 'warnung') ? lage.hinweis : null, dringend = hinweis && hinweis.ton !== 'ruhig' ? hinweis.text : null;
  useEffect(() => { if (dringend) fuehle('warnung'); }, [dringend]);

  const s = quelle.sicht(), namen = useMemo(() => new Map(s?.sitze.map((x) => [x.mensch, x.name])), [s?.sitze.map((x) => x.name).join('\n')]);
  const name = useCallback((id: MenschId): string => namen.get(id) ?? '', [namen]);

  const wegpunkt = useRef<{ x: number; y: number } | null>(null), gesichter = useRef<readonly { x: number; y: number }[]>([]);
  if (!lage) return null;
  return (
    <div className="skj-anzeige" data-rolle={lage.rolle} data-weg={alien?.weg || undefined} data-menue={menue || undefined}>
      {!ende && <Freihalter quelle={quelle} />}
      {lage.phase === 'verlaengerung' && <Verlaengerungsrand quelle={quelle} />}
      {jagt && <Farbrand quelle={quelle} />}
      {jagt && <Laermbogen quelle={quelle} />}
      {jagt && <Horchpfeile quelle={quelle} stehen={gesichter} />}
      {dabei && mensch.ziel && !knackt && <Wegpunkt quelle={quelle} ziel={mensch.ziel} platz={wegpunkt} />}
      {jagt && alien.ziel && <Wegpunkt quelle={quelle} ziel={alien.ziel} platz={wegpunkt} />}
      {!knackt && !ende && <Auswege quelle={quelle} rolle={lage.rolle} auswege={lage.auswege} pannen={jagt ? alien.pannen : undefined} karton={jagt && alien.karton} davor={alien?.davor} wegpunkt={wegpunkt} gesichter={gesichter} />}
      {horcht && <Horchwarnung quelle={quelle} lage={horcht} />}
      {filmweg && <button type="button" className="skj-filmweg" {...beimDruck(filmweg)}><Symbol art="weiter" />{t('schuhkarton.ueberspringen')}<Zeichen griff="weiter" /></button>}
      <div className="skj-ebene">
        {!alien?.weg && !imFilm && <Stand lage={lage} schritt={uebung?.schritt} offen={menue} onMenue={() => { fuehle('druck'); setMenue((an) => !an); }} />}
        {!alien?.weg && !imFilm && <div className="skj-zeile">{dabei && <Taschen werkzeuge={lage.werkzeuge} />}
          {fliegt && <Zuschauerreihe lage={fliegt} name={name} onFolge={(folge) => schaue({ folge })} />}
          {!uebung ? <AndereReihe andere={lage.andere} name={name} /> : uebung.satz && !menue && <button type="button" className="skj-raus" onClick={uebung.onUeberspringen}><Symbol art="weiter" />{t('schuhkarton.ueberspringen')}<Zeichen griff="weiter" /></button>}
        </div>}
        {dabei && <Minikarte quelle={quelle} ziel={mensch.ziel} gross={karteGross} onGross={karte} />}
        {!verbunden ? <p className="skj-hinweis" data-ton="ruhig" role="status"><span>{t('schuhkarton.spiel.verbindungWeg')}</span></p> : uebung ? uebung.satz && !knackt && !alien?.weg && <p key={uebung.satz} className="skj-hinweis" data-ton={uebung.ton} role="status"><span>{uebung.satz}</span></p>
          : hinweis && <Hinweiszeile hinweis={hinweis} />}
        {dabei && (mensch.versteckt || mensch.gedeckt) && <p className="skj-versteckt" data-halb={!mensch.versteckt || undefined} role="status"><Versteckbild />{t(mensch.versteckt ? 'schuhkarton.jagd.versteckt' : 'schuhkarton.jagd.gedeckt')}</p>}
        {klickrat && !zeigt && !schaut?.filmt && geraet === 'tasten' && <p className="skj-klickrat"><Symbol art="maus" />{t('schuhkarton.jagd.klickenUmsehen')}</p>}
        {dabei && !knackt && <MenschKnoepfe mensch={mensch} zug={quelle.zug} gerappelt={quelle.gerappelt} onDruck={druck} onLoslassen={loslassen} onTanzen={tanzen} />}
        {fliegt && <Zuschauknoepfe lage={fliegt} onHaus={() => schaue('haus')} onFolgen={() => schaue('naechster')} />}
        {jagt && <AlienKnoepfe alien={alien} onGreifen={greifen} onSchlag={schlag} onHorchen={horchen} onUebersicht={uebersicht} />}
        {menue && <Menue rolle={lage.rolle} uebt={!!uebung} vibration={vibration} onVibration={setVibration} onZu={() => setMenue(false)} onVerlassen={onVerlassen} />}
      </div>
    </div>
  );
}
