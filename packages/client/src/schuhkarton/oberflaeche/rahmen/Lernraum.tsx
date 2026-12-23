/** Der Lernraum im echten Spielbild mit der echten Steuerung. Was darin geschieht, rechnet lernlauf.ts. */
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';

import { TAKT, WUENSCHE } from '@brauweg/schuhkarton-kern/werte';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { alienEingabe } from '../../eingabe/alien';
import { menschEingabe, type MenschEingabe } from '../../eingabe/mensch';
import { stickZuWelt } from '../../kamera';
import { Spielablauf } from '../../spielablauf';
import { Szene, type Guete } from '../../szene';
import { Lernlauf, LERNZEIT, UEBUNGEN, type Lernstand } from './lernlauf';
import { dingName } from './texte';

/** Höhe der Hand über dem Boden: leer und mit Geschenk. */
const HANDHOEHE = { leer: 1.9, voll: 2.4 } as const;

function guete(): Guete {
  const gewuenscht = new URLSearchParams(location.search).get('guete');
  if (gewuenscht === 'hoch' || gewuenscht === 'niedrig') return gewuenscht;
  try { if (sessionStorage.getItem('schuhkarton-guete') === 'niedrig') return 'niedrig'; } catch { /* wird eben neu gemessen */ }
  return globalThis.matchMedia?.('(pointer: coarse)').matches ? 'niedrig' : 'hoch';
}

/** Titel und Erklärung zum nächsten Handgriff. */
export function anweisung(s: Lernstand, finger: boolean, versteckt: boolean): [string, string | null] {
  if (s.lob) return [s.uebung === 'ziehen' ? t('schuhkarton.lern.lob.ziehen') : s.uebung === 'verstecken' ? t('schuhkarton.lern.lob.verstecken') : t('schuhkarton.lern.lob.schenken'), null];
  switch (s.uebung) {
    case 'ziehen': return s.bereit || s.zieht
      ? [t('schuhkarton.lern.ziehen.los'), t('schuhkarton.lern.ziehen.los.satz')]
      : [t('schuhkarton.lern.ziehen.hin'), finger ? t('schuhkarton.lern.ziehen.hin.finger') : t('schuhkarton.lern.ziehen.hin.tasten')];
    case 'verstecken': return versteckt ? [t('schuhkarton.lern.verstecken.sucht'), null] : s.bereit
      ? [t('schuhkarton.lern.verstecken.los'), t('schuhkarton.lern.verstecken.los.satz')]
      : [t('schuhkarton.lern.verstecken.hin'), t('schuhkarton.lern.verstecken.hin.satz')];
    case 'schenken': return s.haeltGeschenk
      ? [t('schuhkarton.lern.schenken.ablegen'), finger ? t('schuhkarton.lern.schenken.ablegen.finger') : t('schuhkarton.lern.schenken.ablegen.maus')]
      : s.regalOffen ? [t('schuhkarton.lern.schenken.wahl'), t('schuhkarton.lern.schenken.wahl.satz')]
        : [t('schuhkarton.lern.schenken.regal'), t('schuhkarton.lern.schenken.regal.satz')];
    case 'fertig': return [s.geschafft === UEBUNGEN.length ? t('schuhkarton.lern.alles') : t('schuhkarton.lern.zeitUm'), null];
  }
}

export function Lernraum({ danachSpiel, onFertig }: { danachSpiel: boolean; onFertig: () => void }): ReactNode {
  const flaeche = useRef<HTMLDivElement>(null), halter = useRef<HTMLDivElement>(null), mensch = useRef<MenschEingabe | null>(null);
  const lauf = useMemo(() => new Lernlauf(), []);
  const ablauf = useMemo(() => new Spielablauf((a) => lauf.handeln(a)), [lauf]);
  const [stand, setStand] = useState(lauf.stand);
  const [ohneBild, setOhneBild] = useState(false);
  const [finger] = useState(() => globalThis.matchMedia?.('(pointer: coarse)').matches ?? false);
  const [szene, setSzene] = useState<Szene | null>(null);
  const alien = stand.uebung === 'schenken' || (stand.uebung === 'fertig' && lauf.s.ich.rolle === 'alien');

  useEffect(() => {
    let neu: Szene;
    try { neu = new Szene({ halter: halter.current!, guete: guete(), bild: (jetzt) => ablauf.bild(jetzt) }); }
    catch (fehler) {
      console.error('Schuhkarton: Lernraum', fehler);
      setOhneBild(true);
      return;
    }
    setSzene(neu);
    // Zum Messen in der Konsole und in den Bildproben, wie `window.probe` in proben/runde.tsx.
    if (import.meta.env.DEV) Object.assign(window, { lernraum: { szene: neu, lauf } });
    let rolle = lauf.s.ich.rolle, faellig = performance.now();
    const sende = (): void => {
      if (lauf.s.ich.rolle !== rolle) { rolle = lauf.s.ich.rolle; ablauf.neu(); }
      ablauf.empfange(structuredClone(lauf.s), performance.now() / 1000);
      const s = lauf.stand;
      setStand((alt) => (JSON.stringify(alt) === JSON.stringify(s) ? alt : s));
    };
    sende();
    const uhr = setInterval(() => {
      const jetzt = performance.now();
      if (jetzt - faellig > 1000) faellig = jetzt;
      while (faellig <= jetzt) { faellig += 1000 / TAKT; lauf.schritt(); sende(); }
    }, 10);
    return () => { clearInterval(uhr); neu.entsorgen(); };
  }, [ablauf, lauf]);

  useEffect(() => {
    if (!szene) return;
    if (!alien) {
      const e = menschEingabe(flaeche.current!, (a) => lauf.handeln(a), () => false);
      mensch.current = e;
      ablauf.richtung = () => { const r = e.richtung(); return stickZuWelt(r.rechts, r.vor, szene.gier); };
      return () => { ablauf.richtung = () => ({ x: 0, z: 0 }); mensch.current = null; e.entsorgen(); };
    }
    const e = alienEingabe(flaeche.current!, {
      boden: (x, y) => szene.bodenpunkt(x, y, 0.8),
      fuehre: (p) => ablauf.hand.fuehre({ ...p, y: lauf.stand.haeltGeschenk ? HANDHOEHE.voll : HANDHOEHE.leer }, false),
      loslassen: () => { ablauf.hand.loslassen(); lauf.ablegen(); },
      drehen: (um) => ablauf.drehen(um),
      geschenk: () => lauf.handeln({ art: 'regal', auf: !lauf.stand.regalOffen }),
      pruefen: () => undefined,
    });
    return () => e.entsorgen();
  }, [ablauf, alien, lauf, szene]);

  useEffect(() => {
    const taste = (e: KeyboardEvent): void => { if (e.key === 'Escape') onFertig(); };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [onFertig]);

  const fertig = ohneBild || stand.uebung === 'fertig';
  const [titel, satz] = ohneBild ? [t('schuhkarton.lern.ohneBild'), null] : anweisung(stand, finger, stand.versteckt);
  const druck = (f: () => void) => (e: PointerEvent<HTMLButtonElement>): void => {
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
    f();
  };
  return (
    <div className="sk-lernraum" role="dialog" aria-modal="true" aria-label={t('schuhkarton.lernraum')} data-rolle={alien ? 'alien' : 'mensch'}>
      <div className="sk-flaeche" ref={flaeche}><div className="sk-szene" ref={halter} /></div>
      <div className="sk-lern-kopf" data-lob={stand.lob || undefined}>
        <div aria-live="polite"><b>{titel}</b>{satz && <span>{satz}</span>}</div>
        <div className="sk-punkte" aria-hidden="true">{UEBUNGEN.map((u, i) => <i key={u} data-an={i < stand.geschafft || undefined} />)}</div>
      </div>
      {!fertig && (
        <button type="button" className="sk-lern-weg" onClick={onFertig}>
          {t('schuhkarton.ueberspringen')}
          <span className="sk-lern-uhr" role="timer" aria-label={tf('schuhkarton.lern.rest', { n: stand.rest })}><i style={{ transform: `scaleX(${stand.rest / LERNZEIT})` }} /></span>
        </button>
      )}
      {!fertig && !alien && (
        <div className="sk-knoepfe">
          <button type="button" className="sk-gross" data-ruft={(stand.bereit && !stand.lob) || undefined}
            onPointerDown={druck(() => mensch.current?.druecken())} onPointerUp={() => mensch.current?.loslassen()} onPointerCancel={() => mensch.current?.loslassen()}>
            {t('schuhkarton.benutzen')}<kbd>E</kbd>
          </button>
        </div>
      )}
      {!fertig && alien && !stand.lob && !stand.haeltGeschenk && (
        <div className="sk-knoepfe">
          {stand.regalOffen
            ? WUENSCHE.weich.dinge.map((ding) => <button key={ding} type="button" className="sk-klein" onClick={() => lauf.handeln({ art: 'schenken', wunsch: 'weich', ding })}>{dingName(ding)}</button>)
            : <button type="button" className="sk-klein sk-haupt" data-ruft onClick={() => lauf.handeln({ art: 'regal', auf: true })}>{t('schuhkarton.geschenk')}<kbd>1</kbd></button>}
        </div>
      )}
      {fertig && <button type="button" className="sk-haupt sk-riesig sk-lern-los" autoFocus onClick={onFertig}>{danachSpiel ? t('schuhkarton.losSpielen') : t('schuhkarton.fertig')}</button>}
    </div>
  );
}
