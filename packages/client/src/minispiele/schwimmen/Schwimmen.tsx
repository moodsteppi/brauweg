import type { SchwimmStart } from './startwahl';
import { useEffect, useState } from 'react';
import { TischPinguin } from '../../kartentisch/TischPinguin';
import { CardBack, CardFront } from '../../CardFace';
import { deckById, type Deck } from '../../decks';
import { cardName, t, zahl } from '../../i18n';
import { tf, tn } from '../../i18n/einsetzen';
import type { Card } from '../../protocol';
import { beginnen, botZug, geberWaehlt, naechsteRunde, punkte, spielen, type AssRegel, type Eintrag, type Spiel, type Zug } from './spiel';
import './schwimmen.css';

const standardBlatt = deckById('pinguin');
// Seit 07.12.2026 nur die Tripo-Bros; die alten Figuren gibt es als Skin nicht mehr.
const figuren = ['basis', 'lebkuchen', 'astronaut', 'rennfahrer', 'kuh', 'weihnacht'] as const;
const status = (leben: number) => leben < 0 ? t('schwimmen.lokal.raus') : leben === 0 ? t('schwimmen.lokal.schwimmt') : tn('schwimmen.lokal.leben', leben);
export const verlaufstext = (e: Eintrag) => tf(`schwimmen.log.${e.art}`, e);
function Sitzwahl({ titel, wert, min, max, setzen }: {
  titel: string; wert: number; min: number; max: number; setzen: (n: number) => void;
}) {
  return <div className="sw-sitzwahl" role="group" aria-label={titel}>
    <span>{titel}</span><div>
      <button aria-label={tf('schwimmen.lokal.wahl.runter', { was: titel })} disabled={wert <= min} onClick={() => setzen(wert - 1)}>−</button>
      <output aria-live="polite">{wert}</output>
      <button aria-label={tf('schwimmen.lokal.wahl.hoch', { was: titel })} disabled={wert >= max} onClick={() => setzen(wert + 1)}>+</button>
    </div>
  </div>;
}

function Karten({ blatt, hand, wahl, waehle, titel }: { blatt: Deck; hand: Card[]; wahl?: number | null; waehle?: (i: number) => void; titel: string }) {
  return <div className="sw-karten" role="group" aria-label={titel}>{hand.map((k, i) =>
    <button key={k.id} aria-label={cardName(k)} aria-pressed={wahl === i} disabled={!waehle} onClick={() => waehle?.(i)}>
      <CardFront card={k} deck={blatt}/>
    </button>)}</div>;
}

export default function Schwimmen({ name, schliessen, direkt, blatt = standardBlatt }: { blatt?: Deck; direkt?: SchwimmStart; name: string; schliessen: () => void }) {
  const [anzahl, setAnzahl] = useState(direkt?.plaetze ?? 4);
  const [menschen, setMenschen] = useState(direkt?.menschen ?? 1);
  const [namen, setNamen] = useState<string[]>([name]);
  const [geberwahl, setGeberwahl] = useState(direkt?.geberwahl ?? false);
  const [asse, setAsse] = useState<AssRegel>(direkt?.asse ?? 'feuer');
  const neuePartie = () => beginnen(Array.from({ length: anzahl }, (_, i) => ({
    name: i < menschen ? namen[i]?.trim() || tf('tisch.online.spieler', { n: i + 1 }) : `Bot ${i - menschen + 1}`, bot: i >= menschen,
  })), { asse, geberwahl });
  const [spiel, setSpiel] = useState<Spiel | null>(() => direkt ? neuePartie() : null);
  const [offen, setOffen] = useState(false);
  const [ausstieg, setAusstieg] = useState(false);
  const [wahl, setWahl] = useState<{ seite: 'hand' | 'mitte'; index: number } | null>(null);
  const spieler = spiel?.sitze[spiel.dran];
  const zugphase = spiel?.phase === 'zug' || spiel?.phase === 'geberwahl';
  const uebergabe = menschen > 1 && zugphase && !spieler?.bot && !offen;
  useEffect(() => {
    if (!spiel || !spieler?.bot || !zugphase || ausstieg) return;
    const timer = setTimeout(() => {
      const neu = spiel.phase === 'geberwahl'
        ? geberWaehlt(spiel, punkte(spiel.mitte, asse) > punkte(spieler.hand, asse))
        : spielen(spiel, botZug(spiel));
      setSpiel(neu);
    }, 2300);
    return () => clearTimeout(timer);
  }, [spiel, spieler, zugphase, ausstieg, asse]);

  function wechsel(neu: Spiel) { setWahl(null); setOffen(false); setSpiel(neu); }
  function handeln(zug: Zug) {
    if (spiel && spiel.phase === 'zug' && !spieler?.bot && !uebergabe) wechsel(spielen(spiel, zug));
  }
  function tippen(seite: 'hand' | 'mitte', index: number) {
    if (wahl && wahl.seite !== seite) {
      handeln({ art: 'tausch', eigen: seite === 'hand' ? index : wahl.index, mitte: seite === 'mitte' ? index : wahl.index });
    } else setWahl(wahl?.index === index && wahl.seite === seite ? null : { seite, index });
  }
  const starten = () => wechsel(neuePartie());
  const meinPlatz = menschen === 1 ? 0 : spiel?.dran ?? 0;
  const meineHand = spiel?.sitze[meinPlatz]?.hand ?? [];
  const darf = !!spiel && !spieler?.bot && !uebergabe && spiel.phase === 'zug';
  const amTisch = spiel?.phase === 'zug' && !uebergabe;
  const plaetze = spiel && (<ul className="sw-crew" data-viele={spiel.sitze.length > 5} aria-label={t('schwimmen.lokal.crew')}>{spiel.sitze.map((p, i) => amTisch && i === meinPlatz && !spiel.sitze[meinPlatz]?.bot ? null :
          <li key={i} data-aktiv={zugphase && i === spiel.dran} data-aus={p.leben < 0}>
            <TischPinguin figur={figuren[i % figuren.length]!} haltung="stand"/><span><b>{p.name}</b><small>{status(p.leben)}{spiel.klopfer === i && ` · ${t('schwimmen.lokal.geklopft')}`}</small></span>
          </li>)}</ul>);
  return <main className={spiel ? "sw-tisch sw-an-bord" : "sw-tisch"} role="dialog" aria-modal="true" aria-label={t('game.schwimmen')}>
    <div className="sw-innen">
      <header><button aria-label={t('tisch.online.zurSpielauswahl')} onClick={() => spiel && spiel.phase !== 'ende' ? setAusstieg(true) : schliessen()}>‹</button>
        <h1>{t('game.schwimmen')}</h1>{spiel && <b>{tf('schwimmen.runde', { n: spiel.runde })}</b>}</header>
      {ausstieg ? <section className="sw-tafel"><h2>{t('schwimmen.lokal.ausstieg')}</h2><p>{t('schwimmen.lokal.ausstieg.text')}</p>
        <button onClick={() => setAusstieg(false)}>{t('schwimmen.lokal.ausstieg.nein')}</button> <button onClick={schliessen}>{t('schwimmen.lokal.ausstieg.ja')}</button></section>
      : !spiel ? <section className="sw-tafel sw-aufbau"><div className="sw-auftakt"><img src="/kartentisch/schwimmen/abend-am-see.webp" alt={t('schwimmen.lokal.bild')} /></div>
        <p className="sw-kurzregel">{t('schwimmen.lokal.kurzregel')}</p>
        <fieldset className="sw-optionen"><legend>{t('schwimmen.lokal.besatzung')}</legend>
        <div className="sw-paar">
          <Sitzwahl titel={t('schwimmen.lokal.plaetze')} wert={anzahl} min={2} max={9} setzen={n => { setAnzahl(n); setMenschen(Math.min(menschen, n)); }}/>
          <Sitzwahl titel={t('schwimmen.lokal.menschen')} wert={menschen} min={1} max={anzahl} setzen={setMenschen}/>
        </div>
        <small>{tn('schwimmen.lokal.bots', anzahl - menschen)}</small>
        {menschen > 1 && Array.from({ length: menschen }, (_, i) => <label key={i}>{tf('schwimmen.lokal.platz', { n: i + 1 })}<input maxLength={22} placeholder={tf('tisch.online.spieler', { n: i + 1 })} value={namen[i] ?? ''} onChange={e => { const neu = [...namen]; neu[i] = e.target.value; setNamen(neu); }}/></label>)}
        </fieldset>
        <fieldset className="sw-optionen"><legend>{t('schwimmen.lokal.regeln')}</legend>
          <div className="sw-asswahl" role="group" aria-label={t('schwimmen.lokal.asse.wertung')}>
            <strong>{t('schwimmen.lokal.asse.frage')}</strong>
            <div>{(['feuer', 'verlust', 'drilling'] as const).map(id =>
              <button key={id} aria-pressed={asse === id} onClick={() => setAsse(id)}>{t(`schwimmen.lokal.asse.${id}`)}</button>)}</div>
            <small>{t(`schwimmen.lokal.asse.${asse}.text`)}</small>
          </div>
          <button type="button" className="sw-geberwahl" role="switch" aria-checked={geberwahl} aria-label={t('schwimmen.lokal.geberwahl')} onClick={() => setGeberwahl(!geberwahl)}>
            <span>{t('schwimmen.lokal.geberwahl')}<small>{t('schwimmen.lokal.geberwahl.text')}</small></span>
            <i aria-hidden="true"/>
          </button>
        </fieldset>
        <details><summary>{t('schwimmen.regel.ablauf')}</summary><p>{t('schwimmen.lokal.anleitung.1')}</p><p>{t('schwimmen.lokal.anleitung.2')}</p></details>
        <button className="sw-gold" onClick={starten}>{t('schwimmen.lokal.starten')}</button></section>
      : <>
        {!amTisch && plaetze}
        {!zugphase ? <section className="sw-tafel"><h2>{spiel.phase === 'ende' ? tf('schwimmen.lokal.gewinnt', { name: spiel.sitze.find(p => p.leben >= 0)!.name }) : t('schwimmen.lokal.wertung')}</h2>
          <p role="status">{verlaufstext(spiel.log.at(-1)!)}</p>
          <ol className="sw-wertung">{spiel.sitze.map((p, i) => p.hand.length > 0 && <li key={i}><div><b>{p.name}</b><small>{tf('schwimmen.punkte', { n: zahl(punkte(p.hand, asse)) })} · {status(p.leben)}{spiel.verluste[i]! > 0 && ` (−${spiel.verluste[i]})`}</small></div><Karten blatt={blatt} hand={p.hand} titel={p.name}/></li>)}</ol>
          <button className="sw-gold" onClick={() => spiel.phase === 'ende' ? setSpiel(null) : wechsel(naechsteRunde(spiel))}>{t(spiel.phase === 'ende' ? 'schwimmen.lokal.neuePartie' : 'schwimmen.lokal.naechsteRunde')}</button>
        </section> : uebergabe ? <section className="sw-tafel sw-wechsel"><h2>{tf('schwimmen.lokal.dran', { name: spieler!.name })}</h2><p>{t('schwimmen.lokal.weitergeben')}</p><button className="sw-gold" onClick={() => setOffen(true)}>{tf('schwimmen.lokal.ichBin', { name: spieler!.name })}</button></section>
        : spiel.phase === 'geberwahl' ? <section className="sw-tafel"><h2>{tf('schwimmen.lokal.gibt', { name: spieler!.name })}</h2>
          {spieler!.bot ? <p>{t('schwimmen.lokal.geberWaehlt')}</p> : <>{[spieler!.hand, spiel.mitte].map((gruppe, i) =>
            <div className="sw-geber" key={i}><Karten blatt={blatt} hand={gruppe} titel={tf('schwimmen.lokal.stapel', { n: i + 1 })}/><button onClick={() => wechsel(geberWaehlt(spiel, i === 1))}>{tf('schwimmen.lokal.stapel.behalten', { n: i + 1 })}</button></div>)}</>}</section>
        : <section className="sw-feld">
          {plaetze}
          <div className="sw-ansage" role="status"><b>{tf('schwimmen.lokal.dran', { name: spieler!.name })}</b><span>{verlaufstext(spiel.log.at(-1)!)}</span></div>
          <div className="sw-mitte"><span className="sw-stock" aria-label={tn('schwimmen.lokal.nachziehen', spiel.stapel.length)}><CardBack deck={blatt}/><b>{spiel.stapel.length}</b></span>
            <Karten blatt={blatt} hand={spiel.mitte} wahl={wahl?.seite === 'mitte' ? wahl.index : null} waehle={darf ? i => tippen('mitte', i) : undefined} titel={t('schwimmen.mitte')}/></div>
          {(menschen === 1 || !spieler!.bot) && meineHand.length > 0 && <div className="sw-eigen"><h2>{spiel.sitze[meinPlatz]!.name} · {status(spiel.sitze[meinPlatz]!.leben)}{spiel.klopfer === meinPlatz && ` · ${t('schwimmen.lokal.geklopft')}`} <small>{tf('schwimmen.punkte', { n: zahl(punkte(meineHand, asse)) })}</small></h2>
            <Karten blatt={blatt} hand={meineHand} wahl={wahl?.seite === 'hand' ? wahl.index : null} waehle={darf ? i => tippen('hand', i) : undefined} titel={t('schwimmen.deineKarten')}/></div>}
          {darf && <><p className="sw-hinweis">{t(wahl?.seite === 'mitte' ? 'schwimmen.lokal.tausch.eigene' : wahl?.seite === 'hand' ? 'schwimmen.lokal.tausch.mitte' : 'schwimmen.lokal.tausch.start')}</p>
            <div className="sw-zuege"><button onClick={() => handeln({ art: 'alle' })}>{t('schwimmen.knopf.alle')}</button><button onClick={() => handeln({ art: 'passen' })}>{t('schwimmen.knopf.schieben')}</button><button className="sw-gold" disabled={spiel.klopfer !== null} onClick={() => handeln({ art: 'klopfen' })}>{t('schwimmen.lokal.klopfen')}</button></div></>}
        </section>}
        <details className="sw-log"><summary>{t('schwimmen.lokal.verlauf')}</summary><ol>{spiel.log.map((e, i) => <li key={i}>{verlaufstext(e)}</li>)}</ol></details>
      </>}
    </div>
  </main>;
}
