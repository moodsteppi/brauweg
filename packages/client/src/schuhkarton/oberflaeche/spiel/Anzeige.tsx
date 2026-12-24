/**
 * Alles, was während der Runde über dem Bild liegt: Uhr, Ton, Wünsche oder Herzen und höchstens zwei Tatknöpfe. Regal,
 * Wunschwahl, Zeichen, Tonregler und Menü kommen nur auf Verlangen dazu. Was ein Finger auslöst, steht hier sofort da und
 * nicht erst nach der Antwort des Servers; widerspricht der, gilt nach einer Sekunde wieder sein Stand.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';

import type { Aktion, GeschenkArt, WunschArt } from '@brauweg/schuhkarton-kern/typen';
import { WUNSCH } from '@brauweg/schuhkarton-kern/werte';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import type { Lage } from '../../netz';
import type { Kopf } from './kopf';
import { AlienKnoepfe, Blind, Eingriffsknoepfe, Geraeusche, Regal } from './AlienTeil';
import { vorauswahl, type Anzeigelage } from './anzeigelage';
import { Auge, GESTEN, type Geste } from './Bilder';
import { fuehle, vibrationAn } from './fuehlbar';
import { Menue, Tonknopf, Tonregler, Uhr, Ziel } from './Kopfzeile';
import { Tatknopf, Wunschwahl, Zeichenwahl, type Druckstand } from './MenschTeil';
import { dingName } from './texte';

/** Was Tasten auslösen; die Anzeige trägt ein, was gerade offen ist. */
export interface Tasten { zeichen: () => void; ziffer: (n: number) => boolean; geschenk: () => void; pruefen: () => void }

export interface AnzeigeProps {
  kopf: Kopf;
  verbindung: Lage;
  lage: Anzeigelage | null;
  druck: Druckstand;
  tasten: Tasten;
  tu: (a: Aktion) => void;
  onRunter: () => void;
  onHoch: () => void;
  onVerlassen: () => void;
  geraeusche: Ref<HTMLDivElement>;
}

/** So lange gilt der eigene Fingerdruck gegen den Stand des Servers. */
const VORGRIFF_MS = 1000;
const ZEICHENWAHL_MS = 5000;
const HINWEIS_MS = 2200;

/** Ein Wert, der sofort gilt und nach VORGRIFF_MS von selbst wieder dem Server weicht. */
function useVorgriff<T>(leer: T): [T, (v: T) => void] {
  const [wert, setWert] = useState<T>(leer), uhr = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), nichts = useRef(leer);
  useEffect(() => () => clearTimeout(uhr.current), []);
  const setze = useCallback((v: T) => {
    clearTimeout(uhr.current);
    setWert(() => v);
    uhr.current = setTimeout(() => setWert(() => nichts.current), VORGRIFF_MS);
  }, []);
  return [wert, setze];
}

/** Eine Warnung zur Zeit. Was einen selbst packt, geht vor. Die Kamera des Menschen schaut nach +z: Großes x liegt links. */
function warnzeile(l: Anzeigelage | null): 'schuhkarton.spiel.warnung.ich' | 'schuhkarton.spiel.warnung.versteck' | 'schuhkarton.spiel.warnung.wand' | 'schuhkarton.spiel.warnung.kipptLinks' | 'schuhkarton.spiel.warnung.kipptRechts' | null {
  if (!l) return null;
  if (l.griff === 'ich' || l.griff === 'versteck') return `schuhkarton.spiel.warnung.${l.griff}`;
  if (l.kippt !== null && !l.frei) return l.kippt === 1 ? 'schuhkarton.spiel.warnung.kipptLinks' : 'schuhkarton.spiel.warnung.kipptRechts';
  return l.griff && 'schuhkarton.spiel.warnung.wand';
}

export function Anzeige({ kopf, verbindung, lage, druck, tasten, tu, onRunter, onHoch, onVerlassen, geraeusche }: AnzeigeProps): ReactNode {
  const [klappe, setKlappe] = useState<'menue' | 'ton' | null>(null), [zeichen, setZeichen] = useState(false), [vibration, setVibration] = useState(vibrationAn);
  const [fach, setFach] = useState(0), [hinweis, setHinweis] = useState(false);
  const [regalVor, setRegalVor] = useVorgriff<boolean | null>(null);
  const [stimmenVor, setStimmenVor] = useVorgriff<WunschArt[] | null>(null);

  // Menü und Tonregler liegen am selben Platz; offen ist höchstens eines.
  const klappeUm = (k: 'menue' | 'ton'): void => { setZeichen(false); setKlappe((x) => (x === k ? null : k)); };

  const mensch = kopf.rolle === 'mensch', ende = kopf.phase === 'ende';
  const regalOffen = !mensch && !kopf.blind && (regalVor ?? kopf.regalOffen);
  const faecher = lage?.auswahl.length ? lage.auswahl : vorauswahl(kopf.gewaehlt, kopf.erfuellt);
  const wahl = lage?.wahl ?? null, meine = stimmenVor ?? wahl?.meine ?? [];
  // Tagsüber verschenkt und prüft das Alien. In der Nacht und auf dem Tisch gibt es dafür nichts zu tun.
  const alienKnoepfe = !mensch && kopf.phase === 'tag' && !kopf.blind && !lage?.geschenk;

  // Das offene Regal belegt den unteren Rand; seine Ziffern gelten dann den Geschenken.
  const eingriffe = !mensch && !ende && !kopf.blind && !regalOffen ? lage?.eingriffe ?? null : null;

  const stelleRegal = (auf: boolean): void => { fuehle('druck'); setRegalVor(auf); if (auf) setFach(0); tu({ art: 'regal', auf }); };
  const stimme = (w: WunschArt): void => {
    const an = meine.includes(w);
    if (!an && meine.length >= WUNSCH.waehlen) { fuehle('gesperrt'); return; }
    fuehle('druck');
    setStimmenVor(an ? meine.filter((x) => x !== w) : [...meine, w]);
    tu({ art: 'wunsch', wunsch: w });
  };
  const gib = (g: Geste): void => { fuehle('druck'); setZeichen(false); tu({ art: 'zeichen', zeichen: g }); };
  const schenke = (wunsch: WunschArt, ding: GeschenkArt): void => {
    fuehle('halten');
    setRegalVor(false);
    tu({ art: 'schenken', wunsch, ding });
  };
  const pruefe = (): void => {
    if (kopf.pruefungenRest <= 0) { fuehle('gesperrt'); return; }
    if (!lage?.ziel) { fuehle('gesperrt'); setHinweis(true); return; }
    fuehle('halten');
    tu({ art: 'pruefen', moebel: lage.ziel.id });
  };

  const kippe = (): void => { if (eingriffe?.kippen) { fuehle('halten'); tu({ art: 'kippen', richtung: eingriffe.kippen }); } };
  const schuettle = (): void => { if (eingriffe && eingriffe.schuetteln !== null) { fuehle('halten'); tu({ art: 'schuetteln', moebel: eingriffe.schuetteln }); } };
  const wand = (): void => { if (eingriffe?.wand) { fuehle('halten'); tu({ art: 'wand', ...eingriffe.wand }); } };

  // Nach jedem Zeichnen neu eingetragen: So sehen die Tasten immer den Stand, den auch das Auge sieht.
  useEffect(() => {
    tasten.zeichen = () => { if (!ende) setZeichen((z) => !z); };
    tasten.geschenk = () => { if (alienKnoepfe) stelleRegal(!regalOffen); };
    tasten.pruefen = () => { if (alienKnoepfe && !regalOffen) pruefe(); };
    tasten.ziffer = (n) => {
      if (regalOffen) {
        const f = faecher[fach] ?? faecher[0], ding = f?.dinge[n - 1];
        if (f && ding) schenke(f.wunsch, ding);
        return true;
      }
      if (!mensch) {
        const eingriff = [kippe, schuettle, wand][n - 3];
        eingriff?.();
        return eingriff !== undefined;
      }
      const geste = zeichen ? GESTEN[n - 1] : undefined;
      if (geste) { gib(geste); return true; }
      const wunsch = wahl?.angebot[n - 1];
      if (wunsch) { stimme(wunsch); return true; }
      return false;
    };
  });
  useEffect(() => {
    const taste = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.repeat) return;
      e.preventDefault();
      if (zeichen) setZeichen(false);
      else if (regalOffen) stelleRegal(false);
      else setKlappe((x) => (x ? null : 'menue'));
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  });
  useEffect(() => { if (!zeichen) return; const u = setTimeout(() => setZeichen(false), ZEICHENWAHL_MS); return () => clearTimeout(u); }, [zeichen]);
  useEffect(() => { if (!hinweis) return; const u = setTimeout(() => setHinweis(false), HINWEIS_MS); return () => clearTimeout(u); }, [hinweis]);
  useEffect(() => { if (lage?.ziel) setHinweis(false); }, [lage?.ziel]);

  // Was einem selbst widerfährt, spürt man auch, wenn man gerade woanders hinsieht.
  const erfuellt = kopf.erfuellt.filter(Boolean).length, vorher = useRef({ fest: kopf.fest, blick: lage?.blick, erfuellt, warnung: false });
  const warnung = mensch && !ende ? warnzeile(lage) : null;
  useEffect(() => {
    const v = vorher.current;
    if (kopf.fest && !v.fest) fuehle('gehoben');
    else if (lage?.blick === 'wach' && v.blick === 'schlaeft') fuehle('wach');
    else if (warnung !== null && !v.warnung) fuehle('warnung');
    else if (erfuellt > v.erfuellt) fuehle('erfuellt');
    vorher.current = { fest: kopf.fest, blick: lage?.blick, erfuellt, warnung: warnung !== null };
  }, [kopf.fest, lage?.blick, erfuellt, warnung]);

  const blick = mensch && !ende && lage && lage.blick !== 'schaut' ? lage.blick : null;
  return (
    <div className="sks-anzeige" data-phase={kopf.phase} data-rolle={kopf.rolle}>
      {blick && (
        <div className="sks-rand" data-blick={blick}>
          <Auge art={blick} /><Auge art={blick} />
          <span className="sks-vorleser" role="status">{t(`schuhkarton.spiel.blick.${blick}`)}</span>
        </div>
      )}
      {!mensch && !ende && kopf.blind && <Blind schlaeft={kopf.phase === 'nacht'} rest={lage?.wegRest ?? 0} />}
      {!mensch && <Geraeusche geraeusche={kopf.blind && lage ? lage.geraeusche : []} halter={geraeusche} />}

      <div className="sks-oben">
        <Uhr kopf={kopf} offen={klappe === 'menue'} onMenue={() => klappeUm('menue')} />
        <Tonknopf offen={klappe === 'ton'} onTon={() => klappeUm('ton')} />
      </div>
      <Ziel kopf={kopf} />

      {mensch && wahl && !ende && <Wunschwahl wahl={wahl} meine={meine} onWahl={stimme} />}
      {alienKnoepfe && regalOffen && <Regal faecher={faecher} fach={fach} onFach={(i) => { fuehle('druck'); setFach(i); }} onDing={schenke} />}
      {!mensch && lage?.geschenk && !kopf.blind && <p className="sks-zeile" role="status">{tf('schuhkarton.spiel.ablegen', { ding: dingName(lage.geschenk) })}</p>}
      {hinweis && !regalOffen && <p className="sks-zeile" role="status">{t('schuhkarton.spiel.pruefenWohin')}</p>}
      {warnung && verbindung === 'offen' && <p className="sks-zeile sks-dringend sks-warnung" role="alert">{t(warnung)}</p>}
      {verbindung !== 'offen' && <p className="sks-zeile sks-dringend" role="status">{t('schuhkarton.spiel.verbindungWeg')}</p>}

      {!ende && (
        <div className="sks-knoepfe">
          {mensch && lage && !lage.frei && <><Zeichenwahl offen={zeichen} gezeigt={lage.zeichen} onUmschalten={() => { fuehle('druck'); setZeichen((z) => !z); }} onWahl={gib} /><Tatknopf knopf={lage.knopf} druck={druck} onRunter={onRunter} onHoch={onHoch} /></>}
          {alienKnoepfe && <AlienKnoepfe regalOffen={regalOffen} rest={kopf.pruefungenRest} ziel={lage?.ziel ?? null} onRegal={() => stelleRegal(!regalOffen)} onPruefen={pruefe} />}
        </div>
      )}
      {eingriffe && <Eingriffsknoepfe eingriffe={eingriffe} onKippen={kippe} onSchuetteln={schuettle} onWand={wand} />}
      {klappe === 'ton' && <Tonregler />}
      {klappe === 'menue' && <Menue vibration={vibration} onVibration={setVibration} onZu={() => setKlappe(null)} onVerlassen={onVerlassen} />}
    </div>
  );
}
