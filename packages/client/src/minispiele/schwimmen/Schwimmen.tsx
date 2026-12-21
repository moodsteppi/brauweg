import type { SchwimmStart } from './startwahl';
import { useEffect, useState } from 'react';
import { TischPinguin } from '../../kartentisch/TischPinguin';
import { CardBack, CardFront } from '../../CardFace';
import { deckById, type Deck } from '../../decks';
import { cardName } from '../../i18n';
import type { Card } from '../../protocol';
import { beginnen, botZug, geberWaehlt, naechsteRunde, punkte, spielen, type AssRegel, type Spiel, type Zug } from './spiel';
import './schwimmen.css';

const standardBlatt = deckById('pinguin');
// Seit 07.12.2026 nur die Tripo-Bros; die alten Figuren gibt es als Skin nicht mehr.
const figuren = ['basis', 'lebkuchen', 'astronaut', 'rennfahrer', 'kuh', 'weihnacht'] as const;
const status = (leben: number) => leben < 0 ? 'Ausgeschieden' : leben === 0 ? 'Schwimmt' : `${leben} Leben`;
function Sitzwahl({ titel, wert, min, max, setzen }: {
  titel: string; wert: number; min: number; max: number; setzen: (n: number) => void;
}) {
  return <div className="sw-sitzwahl" role="group" aria-label={titel}>
    <span>{titel}</span><div>
      <button aria-label={titel + ' verringern'} disabled={wert <= min} onClick={() => setzen(wert - 1)}>−</button>
      <output aria-live="polite">{wert}</output>
      <button aria-label={titel + ' erhöhen'} disabled={wert >= max} onClick={() => setzen(wert + 1)}>+</button>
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
    name: i < menschen ? namen[i]?.trim() || `Spieler ${i + 1}` : `Bot ${i - menschen + 1}`, bot: i >= menschen,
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
  const plaetze = spiel && (<ul className="sw-crew" data-viele={spiel.sitze.length > 5} aria-label="Spieler und Leben">{spiel.sitze.map((p, i) => amTisch && i === meinPlatz && !spiel.sitze[meinPlatz]?.bot ? null :
          <li key={i} data-aktiv={zugphase && i === spiel.dran} data-aus={p.leben < 0}>
            <TischPinguin figur={figuren[i % figuren.length]!} haltung="stand"/><span><b>{p.name}</b><small>{status(p.leben)}{spiel.klopfer === i && ' · Geklopft'}</small></span>
          </li>)}</ul>);
  return <main className={spiel ? "sw-tisch sw-an-bord" : "sw-tisch"} role="dialog" aria-modal="true" aria-label="Schwimmen">
    <div className="sw-innen">
      <header><button aria-label="Zurück zu den Spielen" onClick={() => spiel && spiel.phase !== 'ende' ? setAusstieg(true) : schliessen()}>‹</button>
        <h1>Schwimmen</h1>{spiel && <b>Runde {spiel.runde}</b>}</header>
      {ausstieg ? <section className="sw-tafel"><h2>Partie verlassen?</h2><p>Damit endet diese lokale Partie für alle am Tisch.</p>
        <button onClick={() => setAusstieg(false)}>Weiterspielen</button> <button onClick={schliessen}>Verlassen</button></section>
      : !spiel ? <section className="sw-tafel sw-aufbau"><div className="sw-auftakt"><img src="/kartentisch/schwimmen/abend-am-see.webp" alt="Ein Pinguin mit drei Spielkarten im Ruderboot am See." /></div>
        <p className="sw-kurzregel">Drei Karten, drei Leben. Wer kommt am nächsten an 31 Punkte in einer Farbe?</p>
        <fieldset className="sw-optionen"><legend>Besatzung</legend>
        <div className="sw-paar">
          <Sitzwahl titel="Plätze am Tisch" wert={anzahl} min={2} max={9} setzen={n => { setAnzahl(n); setMenschen(Math.min(menschen, n)); }}/>
          <Sitzwahl titel="Davon Menschen" wert={menschen} min={1} max={anzahl} setzen={setMenschen}/>
        </div>
        <small>{anzahl - menschen} {anzahl - menschen === 1 ? 'Bot spielt' : 'Bots spielen'} mit</small>
        {menschen > 1 && Array.from({ length: menschen }, (_, i) => <label key={i}>Platz {i + 1}<input maxLength={22} placeholder={`Spieler ${i + 1}`} value={namen[i] ?? ''} onChange={e => { const neu = [...namen]; neu[i] = e.target.value; setNamen(neu); }}/></label>)}
        </fieldset>
        <fieldset className="sw-optionen"><legend>Spielregeln</legend>
          <div className="sw-asswahl" role="group" aria-label="Wertung für drei Asse">
            <strong>Drei Asse zählen als</strong>
            <div>{([['feuer', 'Feuer'], ['verlust', 'Verlust'], ['drilling', 'Drilling']] as const).map(([id, text]) =>
              <button key={id} aria-pressed={asse === id} onClick={() => setAsse(id)}>{text}</button>)}</div>
            <small>{asse === 'feuer' ? 'Alle anderen verlieren ein Leben.' : asse === 'verlust' ? 'Wer die drei Asse hält, verliert ein Leben.' : 'Der Drilling zählt 30½ Punkte.'}</small>
          </div>
          <button type="button" className="sw-geberwahl" role="switch" aria-checked={geberwahl} aria-label="Geber wählt die Starthand" onClick={() => setGeberwahl(!geberwahl)}>
            <span>Geber wählt die Starthand<small>Eine von zwei Händen behalten</small></span>
            <i aria-hidden="true"/>
          </button>
        </fieldset>
        <details><summary>So geht’s</summary><p>Tausche eine Karte oder die ganze Hand. Nach dem Klopfen haben die anderen je einen letzten Zug. Der niedrigste Wert verliert ein Leben, der allein letzte Klopfer zwei. Auf null Leben schwimmst du. Beim nächsten Verlust scheidest du aus.</p><p>Ein Drilling zählt 30½. Mit 31 endet die Runde sofort. Schieben alle, wird die Mitte erneuert.</p></details>
        <button className="sw-gold" onClick={starten}>Partie starten</button></section>
      : <>
        {!amTisch && plaetze}
        {!zugphase ? <section className="sw-tafel"><h2>{spiel.phase === 'ende' ? `${spiel.sitze.find(p => p.leben >= 0)!.name} gewinnt!` : 'Rundenwertung'}</h2>
          <p role="status">{spiel.log.at(-1)}</p>
          <ol className="sw-wertung">{spiel.sitze.map((p, i) => p.hand.length > 0 && <li key={i}><div><b>{p.name}</b><small>{punkte(p.hand, asse).toLocaleString('de-DE')} Punkte · {status(p.leben)}{spiel.verluste[i]! > 0 && ` (−${spiel.verluste[i]})`}</small></div><Karten blatt={blatt} hand={p.hand} titel={p.name}/></li>)}</ol>
          <button className="sw-gold" onClick={() => spiel.phase === 'ende' ? setSpiel(null) : wechsel(naechsteRunde(spiel))}>{spiel.phase === 'ende' ? 'Neue Partie' : 'Nächste Runde'}</button>
        </section> : uebergabe ? <section className="sw-tafel sw-wechsel"><h2>{spieler!.name} ist dran</h2><p>Gib das Gerät weiter, bevor die Karten aufgedeckt werden.</p><button className="sw-gold" onClick={() => setOffen(true)}>Ich bin {spieler!.name}</button></section>
        : spiel.phase === 'geberwahl' ? <section className="sw-tafel"><h2>{spieler!.name} gibt</h2>
          {spieler!.bot ? <p>Der Geber wählt seine Hand.</p> : <>{[spieler!.hand, spiel.mitte].map((gruppe, i) =>
            <div className="sw-geber" key={i}><Karten blatt={blatt} hand={gruppe} titel={`Stapel ${i + 1}`}/><button onClick={() => wechsel(geberWaehlt(spiel, i === 1))}>Stapel {i + 1} behalten</button></div>)}</>}</section>
        : <section className="sw-feld">
          {plaetze}
          <div className="sw-ansage" role="status"><b>{spieler!.name} ist dran</b><span>{spiel.log.at(-1)}</span></div>
          <div className="sw-mitte"><span className="sw-stock" aria-label={`Nachziehstapel mit ${spiel.stapel.length} Karten`}><CardBack deck={blatt}/><b>{spiel.stapel.length}</b></span>
            <Karten blatt={blatt} hand={spiel.mitte} wahl={wahl?.seite === 'mitte' ? wahl.index : null} waehle={darf ? i => tippen('mitte', i) : undefined} titel="Tischmitte"/></div>
          {(menschen === 1 || !spieler!.bot) && meineHand.length > 0 && <div className="sw-eigen"><h2>{spiel.sitze[meinPlatz]!.name} · {status(spiel.sitze[meinPlatz]!.leben)}{spiel.klopfer === meinPlatz && ' · Geklopft'} <small>{punkte(meineHand, asse).toLocaleString('de-DE')} Punkte</small></h2>
            <Karten blatt={blatt} hand={meineHand} wahl={wahl?.seite === 'hand' ? wahl.index : null} waehle={darf ? i => tippen('hand', i) : undefined} titel="Eigene Hand"/></div>}
          {darf && <><p className="sw-hinweis">{wahl?.seite === 'mitte' ? 'Jetzt eine eigene Karte zum Tausch antippen.' : wahl?.seite === 'hand' ? 'Jetzt eine Karte in der Mitte antippen.' : 'Tippe zum Tauschen eine eigene Karte und eine aus der Mitte an.'}</p>
            <div className="sw-zuege"><button onClick={() => handeln({ art: 'alle' })}>Alle tauschen</button><button onClick={() => handeln({ art: 'passen' })}>Schieben</button><button className="sw-gold" disabled={spiel.klopfer !== null} onClick={() => handeln({ art: 'klopfen' })}>Klopfen</button></div></>}
        </section>}
        <details className="sw-log"><summary>Rundenverlauf</summary><ol>{spiel.log.map((text, i) => <li key={i}>{text}</li>)}</ol></details>
      </>}
    </div>
  </main>;
}
