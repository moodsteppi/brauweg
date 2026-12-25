import { useEffect, useRef, useState } from 'react';
import type { Aktion, Karte, Sicht } from '@brauweg/game-brobluff';
import { t } from '../../i18n';
import { tf, tn } from '../../i18n/einsetzen';
import { mitFett } from '../../screens/ClanTeile';
import type { Figur } from '../../startseite/lobby';
import './brobluff.css';
import { Taverne } from './Taverne';

/** Schritte der Anleitung, Texte unter `brobluff.regel.1` bis `.5`. */
const SCHRITTE = 5;
export function Motivbild({ motiv }: { motiv: Karte['motiv'] }) {
  return <svg viewBox="0 0 64 64" aria-hidden="true" className={`bf-symbol bf-${motiv}`} fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
    {motiv === 'krone' ? <path d="M12 45 7 19l15 10L32 9l10 20 15-10-5 26ZM13 51h38v5H13z"/> : motiv === 'anker' ? <><circle cx="32" cy="12" r="6" fill="none" strokeWidth="5"/><path d="M32 19v35M20 28h24M9 37c0 22 46 22 46 0M7 44l2-7 7 4M48 41l7-4 2 7" fill="none" strokeWidth="5"/></> : motiv === 'diamant' ? <><path d="M6 22 19 9h26l13 13-26 35Z"/><path d="m6 22 52 0M19 9l13 48L45 9" stroke="#faf0ff" fill="none"/></> : <><path d="m32 5 7 18 20 9-20 8-7 19-7-19L5 32l20-9Z"/><circle cx="32" cy="32" r="7" fill="#f9f2d8" stroke="none"/></>}
  </svg>;
}
function KarteBild({ karte }: { karte: Karte }) {
  return <><span className="bf-ecke"><Motivbild motiv={karte.motiv}/></span><Motivbild motiv={karte.motiv}/><small>{t(`sammlung.brobluff.${karte.motiv}`)}</small></>;
}
export function Brett({ sicht: s, legal, name, onZug, verbunden = true, fehler, onNeu, neu = false, figurVon }: {
  sicht: Sicht; legal: readonly Aktion[]; name: (s: number) => string;
  onZug: (a: Aktion) => void; verbunden?: boolean; fehler?: string | null; onNeu?: () => void;
  /** Neuer Kartentisch (`kartentischNeu`): die Pfahlbau-Taverne. */
  neu?: boolean;
  /** Neuer Kartentisch: Skin-Pinguin je Sitz. */
  figurVon?: (sitz: number) => Figur;
}) {
  const [auswahl, setAuswahl] = useState<number[]>([]);
  const [gesendet, setGesendet] = useState(false);
  const [hilfe, setHilfe] = useState(false);
  const [schritt, setSchritt] = useState(0);
  useEffect(() => { setAuswahl([]); setGesendet(false); }, [s.zug, s.meinSitz, fehler, verbunden]);
  const legen = legal.find((a) => a.type === 'legen' && a.karten.length === auswahl.length && a.karten.every((id) => auswahl.includes(id)));
  const darfLegen = legal.some((a) => a.type === 'legen');
  const senden = (a: Aktion) => { if (gesendet || !verbunden) return; setGesendet(true); onZug(a); };
  const letzte = s.letzterZug;
  const auf = s.aufdeckung;
  const zeigen = s.phase !== 'legen' && auf;
  const aktiv = s.amZug === s.meinSitz && s.meinSitz !== null;
  const sitze = Array.from({ length: s.sitze }, (_, i) => (i + (s.meinSitz ?? 0)) % s.sitze);
  const motiv = t(`sammlung.brobluff.${s.motiv}`);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    // Ohne `showModal` (jsdom im Test, WebKit vor iOS 15.4) einfach offen setzen,
    // statt mit einem TypeError die ganze Anleitung zu verlieren.
    const dialog = dialogRef.current;
    if (hilfe && dialog) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
  }, [hilfe]);
  const dialog = hilfe && (
    <dialog ref={dialogRef} className="bf-dialog" aria-label={t('brobluff.regel.aria')}
      onCancel={() => setHilfe(false)} onClose={() => setHilfe(false)}>
      <div>
        <button className="bf-schliessen" aria-label={t('brobluff.regel.schliessen')} onClick={() => setHilfe(false)}>✕</button>
        <img src="/brobluff/icon.webp" alt={t('brobluff.regel.bild')} />
        <small>{schritt + 1} / {SCHRITTE}</small>
        <h2>{t(`brobluff.regel.${schritt + 1}.titel`)}</h2>
        <p>{t(`brobluff.regel.${schritt + 1}.text`)}</p>
        <div className="bf-aktionen">
          {schritt > 0 && <button onClick={() => setSchritt(s => s - 1)}>{t('tisch.zurueck')}</button>}
          <button className="bf-haupt" onClick={() => schritt === SCHRITTE - 1 ? setHilfe(false) : setSchritt(s => s + 1)}>
            {t(schritt === SCHRITTE - 1 ? 'brobluff.regel.verstanden' : 'brobluff.regel.weiter')}
          </button>
        </div>
      </div>
    </dialog>
  );
  // Neuer Kartentisch: dieselben Regeln auf der Pfahlbau-Taverne (Taverne.tsx).
  if (neu && figurVon) {
    return <>
      <Taverne sicht={s} legal={legal} name={name} onZug={onZug} verbunden={verbunden} fehler={fehler} onNeu={onNeu} figurVon={figurVon} onHilfe={() => { setSchritt(0); setHilfe(true); }}/>
      {dialog}
    </>;
  }
  return <div className="bf-brett">
    <div className="bf-rundenzeile"><span>{tf('brobluff.austeilung', { n: s.runde })}</span><button onClick={() => {setSchritt(0);setHilfe(true);}}>{t('brobluff.sogehts')}</button></div>
    <section className="bf-arena" aria-label={t('brobluff.brett.aria')}>
      <div className="bf-plaetze">{sitze.map((sitz) => <div key={sitz} className={`bf-platz ${sitz === s.amZug ? 'bf-amzug' : ''} ${s.fehler[sitz]! >= 3 ? 'bf-raus' : ''}`}>
        <div className="bf-figur"><span className="bf-wasser"/><img key={`${sitz}-${s.fehler[sitz]}`} className={auf?.bestraft === sitz && zeigen ? 'bf-wackelt' : ''} src="/brobluff/pinguin.webp" alt={t(s.fehler[sitz]! >= 3 ? 'brobluff.brett.pinguin.wasser' : 'brobluff.brett.pinguin.stuhl')}/></div>
        <strong>{name(sitz)}</strong><span className="bf-halter" aria-label={tn('brobluff.halterungen', 3 - s.fehler[sitz]!)}>{[0,1,2].map(i => <i key={i} className={i < 3-s.fehler[sitz]! ? '' : 'bf-gebrochen'}/>)}</span>
        <small>{s.fehler[sitz]! >= 3 ? t('brobluff.brett.imWasser') : tn('zauberer.karten', s.handAnzahl[sitz]!)}</small>
      </div>)}</div>
      {!zeigen && <div className="bf-tischmitte"><span>{t('brobluff.zaehlt')}</span><div className="bf-trumpf"><Motivbild motiv={s.motiv}/><strong>{motiv}</strong></div>
      {letzte && s.phase === 'legen' ? <><div className="bf-stapel" aria-label={tn('brobluff.verdeckt', letzte.anzahl)}>{Array.from({length:letzte.anzahl},(_,i)=><span key={i} style={{transform:`rotate(${(i-(letzte.anzahl-1)/2)*9}deg)`}}>✦</span>)}</div><p>{mitFett(letzte.sitz === s.meinSitz ? t('brobluff.behauptet.du') : tf('brobluff.behauptet.andere', { name: name(letzte.sitz) }), 'b')}<br/>{letzte.anzahl} × {motiv}</p></> : <p>{t(s.phase === 'legen' ? 'brobluff.ersteBehauptung' : 'brobluff.brett.liegen')}</p>}
      </div>}
    {zeigen && <section className="bf-aufdeckung" key={auf.nummer} aria-live="polite"><span className="bf-kicker">{t(auf.gelogen ? 'brobluff.erwischt' : 'brobluff.wahrheit').toUpperCase()}</span><h2>{auf.bestraft === s.meinSitz ? t('brobluff.brett.verlust.du') : tf('brobluff.brett.verlust.andere', { name: name(auf.bestraft) })}</h2><div className="bf-aufkarten">{auf.karten.map(k => <div className="bf-karte" key={k.id}><KarteBild karte={k}/></div>)}</div><p>{s.fehler[auf.bestraft]! >= 3 ? t('brobluff.brett.platsch') : tn('brobluff.brett.bleiben', 3 - s.fehler[auf.bestraft]!)}</p></section>}
    </section>
    {s.phase === 'ende' ? <section className="bf-gewonnen" role="status"><span>♛</span><h2>{s.sieger === s.meinSitz ? t('brobluff.sieg.du') : tf('brobluff.sieg.andere', { name: name(s.sieger!) })}</h2><p>{t('brobluff.sieg.text')}</p>{onNeu && <button className="bf-haupt" onClick={onNeu}>{t('brobluff.neuePartie')}</button>}</section> : <section className="bf-handbereich">
      <p className="bf-zughinweis" aria-live="polite">{!verbunden ? t('tisch.verbindung.stellt') : s.phase === 'aufdecken' ? t('brobluff.folgt') : aktiv ? t(darfLegen ? letzte ? 'brobluff.brett.dran.glauben' : 'brobluff.brett.dran.beginnen' : 'brobluff.brett.dran.letzter') : s.amZug !== null ? tf('brobluff.brett.dran.andere', { name: name(s.amZug) }) : ''}</p>
      {s.phase === 'legen' && <><div className="bf-hand" aria-label={t('brobluff.hand')}>{s.hand.map(k => <button key={k.id} aria-label={tf('brobluff.handkarte', { motiv: t(`sammlung.brobluff.${k.motiv}`), n: k.id + 1 })} aria-pressed={auswahl.includes(k.id)} disabled={!darfLegen || !verbunden || gesendet || (auswahl.length===3 && !auswahl.includes(k.id))} className={`bf-karte ${auswahl.includes(k.id) ? 'bf-gewaehlt' : ''}`} onClick={() => setAuswahl(a=>a.includes(k.id)?a.filter(id=>id!==k.id):[...a,k.id])}><KarteBild karte={k}/></button>)}</div>{s.meinSitz === null ? <p>{t('brobluff.zuschauer')}</p> : s.hand.length===0 && <p>{t(s.fehler[s.meinSitz]!>=3 ? 'brobluff.raus.hinweis' : 'brobluff.leer.hinweis')}</p>}</>}
      <div className="bf-aktionen">{legal.some(a=>a.type==='bluff') && <button className="bf-bluff" disabled={gesendet||!verbunden} onClick={()=>senden({type:'bluff'})}>{t('brobluff.bluff')}</button>}{darfLegen && <button className="bf-haupt" disabled={!legen||gesendet||!verbunden} onClick={()=>legen&&senden(legen)}>{auswahl.length ? tn('brobluff.brett.legen', auswahl.length) : t('brobluff.auswaehlen')}</button>}</div>
    </section>}
    {fehler && <p className="bf-fehler" role="alert">{fehler}</p>}
    {dialog}
  </div>;
}
