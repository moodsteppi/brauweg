import { TischVerbindet } from '../tisch/TischVerbindet';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { Aktion, Kategorie, Sicht } from '@brauweg/game-wuerfelglanz';
import { api, ApiError, type GameDefaults } from '../api';
import { SuchWarten } from '../spielarten/SpielartKarten';
import { useSchnellsuche } from '../spielarten/useSchnellsuche';
import { hatText, t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { spiele } from '../klang';
import { useTable } from '../useTable';
import { useRueckfrage } from './HbBlatt';
import { EinstiegEcke } from './EinstiegEcke';
import './hub-neu.css';
import './spiel-einstieg.css';
import './wuerfelglanz.css';

/**
 * Name und Hinweis eines Wertungsfelds in der Sprache des Spielers. Beides
 * kommt vom Server auf Deutsch mit; nachgeschlagen wird über die Kennung.
 * Kennt der Client ein Feld nicht, gilt der mitgeschickte Text.
 */
export function feldText(feld: { id: string; name: string; hinweis: string }): { name: string; hinweis: string } {
  const key = `wuerfelglanz.feld.${feld.id}`;
  return { name: hatText(key) ? t(key) : feld.name, hinweis: hatText(`${key}.hinweis`) ? t(`${key}.hinweis`) : feld.hinweis };
}

const AUGEN = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const DREHUNG: Record<number, [number, number]> = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
function Wuerfelbild({ wert }: { wert: number }) {
  const [x, y] = DREHUNG[wert || 1]!;
  return (<span className="wg-perspektive"><span className="wg-wuerfelkoerper" style={{ transform: `rotateX(${x}deg) rotateY(${y}deg)` }}>
      {[1, 2, 3, 4, 5, 6].map(seite => <span key={seite} className={`wg-seite s-${seite}`} aria-hidden="true">{Array.from({ length: 9 }, (_, punkt) => <i key={punkt} className={AUGEN[seite]!.includes(punkt) ? 'punkt' : ''} />)}</span>)}
    </span></span>);
}
export function Wuerfel({ wert, gehalten = false, rollt = false, disabled = false, index, onHalten }: {
  wert: number; gehalten?: boolean; rollt?: boolean; disabled?: boolean; index: number; onHalten?: () => void;
}) {
  return <button className={`wg-wuerfel${gehalten ? ' ist-gehalten' : ''}${rollt && !gehalten ? ' rollt' : ''}`} aria-label={wert ? tf('wuerfelglanz.wuerfel', { n: index + 1, wert }) : tf('wuerfelglanz.wuerfelLeer', { n: index + 1 })} aria-pressed={gehalten} disabled={disabled} onClick={onHalten}>
    <Wuerfelbild wert={wert} /><span className="wg-halten">{gehalten ? t('wuerfelglanz.gehalten') : wert ? t('wuerfelglanz.halten') : t('wuerfelglanz.bereit')}</span>
  </button>;
}
/** Vor jedem ersten Wurf bleiben die Würfel vollständig unter dem Becher. */
function Wuerfelbecher() {
  const id = useId();
  return <div className="wg-becher" role="img" aria-label={t('wuerfelglanz.becher')}>
    <svg viewBox="0 0 180 132" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-leder`} x1="0" y1="0" x2="1" y2="0"><stop stopColor="#361b21" /><stop offset=".3" stopColor="#995340" /><stop offset=".55" stopColor="#754035" /><stop offset="1" stopColor="#2d1922" /></linearGradient>
        <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff0ad" /><stop offset=".45" stopColor="#d5a44c" /><stop offset="1" stopColor="#80501f" /></linearGradient>
      </defs>
      <ellipse cx="90" cy="119" rx="70" ry="10" fill="#031b18" opacity=".6" />
      <path d="M53 25 Q90 12 127 25 L148 110 Q90 132 32 110 Z" fill={`url(#${id}-leder)`} stroke="#b38248" strokeWidth="2" />
      <path d="M58 35 L43 104 M122 35 L137 104" fill="none" stroke="#e1b875" strokeWidth="1.5" strokeDasharray="3 4" opacity=".65" />
      <ellipse cx="90" cy="25" rx="37" ry="11" fill={`url(#${id}-gold)`} />
      <ellipse cx="90" cy="23" rx="31" ry="6" fill="#754337" stroke="#e6c17b" />
      <path d="M33 102 Q90 122 147 102 L149 112 Q90 135 31 112 Z" fill={`url(#${id}-gold)`} stroke="#a16e2f" />
      <path d="m90 48 5 17 17 5-17 5-5 17-5-17-17-5 17-5Z" fill={`url(#${id}-gold)`} stroke="#f9d78a" strokeWidth=".7" />
      <path d="M90 53 V87 M75 70 H105" stroke="#fff2b1" opacity=".5" />
    </svg>
    <span>{t('wuerfelglanz.imBecher')}</span>
  </div>;
}
/** Im Menü stehen statt des Sterns Herz und Übersicht (EinstiegEcke.tsx), am Tisch bleibt der Stern. */
function Kopf({ onBack, unter = t('wuerfelglanz.unter'), ecke = false }: { onBack: () => void; unter?: string; ecke?: boolean }) {
  return <header className="wg-kopf"><button className="wg-zurueck" onClick={onBack} aria-label={t('tisch.zurueck')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg></button><div><small>{unter}</small><h1>{t('game.wuerfelglanz')}</h1></div>{ecke ? <span className="wg-ecke"><EinstiegEcke spiel="wuerfelglanz" /></span> : <span className="wg-stern" aria-hidden="true">✦</span>}</header>;
}
export function Wuerfelglanz({ startTisch = null, onBack, kontoId }: { startTisch?: string | null; onBack: () => void; kontoId?: string }) {
  const [eigenerTisch, setTischId] = useState<string | null>(null);
  const tischId = startTisch ?? eigenerTisch;
  if (tischId) return <NetzPartie tableId={tischId} kontoId={kontoId} onBack={onBack} />;
  return <WuerfelglanzMenue onBack={onBack} onTisch={setTischId} />;
}
export function WuerfelglanzMenue({ onBack, onTisch }: { onBack: () => void; onTisch: (id: string) => void }) {
  const [sitze, setSitze] = useState(0), [busy, setBusy] = useState(false);
  const [vorgabe, setVorgabe] = useState<GameDefaults | null>(null);
  const [fehler, setFehler] = useState<string | null>(null), [code, setCode] = useState('');
  const [rekord, setRekord] = useState<number | null>(null);
  const sperre = useRef(false);
  /* Seit dem 28.11.2026 Quick-Play ueber die Schlange statt der Liste offener
     Tische (Robin: Tischlisten verwirren). Freie Plaetze fuellen Bots. */
  const suche = useSchnellsuche('wuerfelglanz', onTisch);
  const holeVorgabe = useCallback(() => { void api.defaults('wuerfelglanz').then(d => { setVorgabe(d); setSitze(d.seatCounts.find(n => n > 1) ?? 0); setFehler(null); }).catch(() => setFehler(t('wuerfelglanz.fehler.erreichbar'))); }, []);
  useEffect(() => { holeVorgabe(); void api.eigeneBestleistungen('wuerfelglanz').then(l => setRekord(l.find(e => e.inhaltId === 'klassisch')?.wert ?? null)).catch(() => {}); }, [holeVorgabe]);
  const aktion = async (f: () => Promise<string>) => {
    if (sperre.current) return; sperre.current = true; setBusy(true); setFehler(null);
    try { onTisch(await f()); } catch (e) { setFehler(e instanceof ApiError ? t(e.messageKey) : t('tisch.online.fehlerOeffnen')); }
    finally { sperre.current = false; setBusy(false); }
  };
  const erstellen = (anzahl: number) => void aktion(async () => {
    const runden = vorgabe?.rounds[anzahl]?.[0];
    if (runden === undefined || !vorgabe?.seatCounts.includes(anzahl)) throw new Error('Spielvorgabe fehlt');
    return (await api.createTable({ gameId: 'wuerfelglanz', seats: anzahl, rounds: runden, visibility: anzahl === 1 ? 'on_request' : 'public' })).id;
  });
  if (suche.suchstand) return <SuchWarten gameId="wuerfelglanz" stand={suche.suchstand} unter={t('game.wuerfelglanz')} onAbbrechen={suche.brichAb} />;
  /*
   * Kompakt seit dem 28.11.2026 abends (Robin: „möglichst wenig Klicks ins
   * Spiel", der Einstieg soll ohne Rollen passen): Quick-Play zuerst und in
   * Gold, „Allein spielen" direkt darunter, die Freundesrunde als eine Karte
   * mit Sitzwahl. Der Code und die Regeln sind zugeklappt — beides braucht
   * man selten, und offen schoben sie das Menü über den Bildschirm hinaus.
   */
  return <main className="spe wg wg-menue"><Kopf onBack={onBack} ecke /><div className="wg-rolle">
    <section className="wg-held wg-held-kompakt"><img src="/hub/banner-wuerfelglanz.webp" alt={t('wuerfelglanz.bild')} /><div><span className="wg-etikett">{t('wuerfelglanz.eckdaten')}</span></div></section>
    {fehler && <p className="wg-fehler" role="alert">{fehler} {!vorgabe && <button onClick={holeVorgabe}>{t('wuerfelglanz.erneut')}</button>}</p>}
    {suche.fehler && <p className="wg-fehler" role="alert">{t(suche.fehler)}</p>}
    <div className="wg-schnell">
      <button className="wg-gold" data-einstieg="quickplay" disabled={busy || suche.startet} onClick={() => void suche.starte(undefined)}>{t('einstieg.quickplay')}</button>
      <button className="wg-zweit" disabled={busy || !vorgabe?.seatCounts.includes(1)} onClick={() => erstellen(1)}>{busy ? t('wuerfelglanz.vorbereitet') : t('wuerfelglanz.allein')}</button>
      <small>{rekord === null ? t('wuerfelglanz.allein.text') : tn('wuerfelglanz.best', rekord)}</small>
    </div>
    <section className="wg-modus wg-freunde"><h2>{t('wuerfelglanz.freunde')}</h2><div className="wg-sitzwahl" role="group" aria-label={t('tisch.online.spielerzahl')}>{(vorgabe?.seatCounts.filter(n => n > 1) ?? []).map(n => <button key={n} aria-pressed={sitze === n} onClick={() => setSitze(n)}>{n}</button>)}</div><button className="wg-gold" disabled={busy || !vorgabe || sitze === 0} onClick={() => erstellen(sitze)}>{tf('wuerfelglanz.tischFuer', { n: sitze })}</button><small>{t('wuerfelglanz.freunde.text')}</small></section>
    <details className="wg-regeln wg-code-klappe"><summary>{t('wuerfelglanz.hastCode')}</summary><form className="wg-code" onSubmit={e => { e.preventDefault(); void aktion(async () => { const v = await api.tischPerCode(code.trim().toUpperCase()); if (v.gameId !== 'wuerfelglanz') throw new Error('Anderes Spiel'); const res = await api.beitretenPerCode(code.trim().toUpperCase()); if (res.angefragt) throw new Error('Tisch wartet auf Zusage'); return res.tableId; }); }}><label htmlFor="wg-code" className="wg-unsichtbar">{t('tisch.online.tischcode')}</label><div><input id="wg-code" value={code} onChange={e => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" autoCorrect="off" placeholder={t('tisch.online.tischcode')} maxLength={10} /><button disabled={busy || code.trim().length < 4}>{t('tisch.online.beitreten')}</button></div></form></details>
    <details className="wg-regeln"><summary>{t('wuerfelglanz.regeln')}</summary><p>{t('wuerfelglanz.regeln.1')}</p><p>{t('wuerfelglanz.regeln.2')}</p><p>{t('wuerfelglanz.regeln.3')}</p><p>{t('wuerfelglanz.regeln.4')}</p></details>
  </div></main>;
}
function NetzPartie({ tableId, onBack, kontoId }: { tableId: string; onBack: () => void; kontoId?: string }) {
  const netz = useTable<Sicht>(tableId, 'wuerfelglanz');
  const [code, setCode] = useState<string | null>(null), [kopiert, setKopiert] = useState(false), [busy, setBusy] = useState(false);
  const [aktionFehler, setAktionFehler] = useState<string | null>(null);
  const teilen = async () => {
    if (!code) return; setAktionFehler(null);
    if (navigator.share) { try { await navigator.share({ title: t('game.wuerfelglanz'), text: tf('wuerfelglanz.einladung', { code }) }); return; } catch (e) { if (e instanceof DOMException && e.name === 'AbortError') return; } }
    try { if (!navigator.clipboard) throw new Error('Zwischenablage fehlt'); await navigator.clipboard.writeText(code); setKopiert(true); }
    catch { setAktionFehler(t('wuerfelglanz.fehler.teilen')); }
  };
  const gehe = () => { void api.leaveTable(tableId).then(onBack).catch(() => setAktionFehler(t('wuerfelglanz.fehler.verlassen'))); };
  const [fragen, rueckfrage] = useRueckfrage();
  useEffect(() => { void api.tischMitCode(tableId).then(t => setCode(t.table.joinCode)).catch(() => {}); }, [tableId]);
  useEffect(() => { setBusy(false); }, [netz.view?.revision, netz.error, netz.connected]);
  const verlassen = () => {
    if (netz.view?.finished || netz.view?.view.fertig || netz.table?.status === 'finished' || netz.table?.status === 'abandoned') { onBack(); return; }
    if (netz.table?.status === 'waiting') { gehe(); return; }
    fragen({ titel: t('wuerfelglanz.verlassen.frage'), text: t('wuerfelglanz.verlassen.text'), ja: t('wuerfelglanz.verlassen.ja') }, gehe);
  };
  const senden = (a: Aktion) => { if (busy || !netz.connected) return; setBusy(true); netz.send(a); };
  if (!netz.view) {
    if (netz.table?.status !== 'waiting') {
      return <><TischVerbindet fehler={aktionFehler ?? netz.error} erneut={netz.reconnect} zurueck={verlassen} />{rueckfrage}</>;
    }
    return <main className="spe wg"><Kopf onBack={verlassen} unter={t('wuerfelglanz.deinTisch')} /><div className="wg-rolle">
    <img className="wg-wartebild" src="/hub/banner-wuerfelglanz.webp" alt={t('wuerfelglanz.warteBild')} />
    <section className="wg-warten"><h2>{t('tisch.online.sammelt')}</h2><p>{t('wuerfelglanz.wartet')}</p>{code && <button className="wg-einladung" onClick={() => void teilen()}><small>{kopiert ? t('wuerfelglanz.code.kopiert') : t('wuerfelglanz.code.teilen')}</small><strong>{code}</strong></button>}
      {netz.table.seats.map(s => <div key={s.seat} className="wg-warteplatz"><span className={s.accountId || s.isBot ? 'ist-da' : ''} /> <strong>{s.displayName ?? (s.isBot ? t('wuerfelglanz.bot') : t('tisch.online.freierPlatz'))}</strong>{netz.table?.seats[0]?.accountId === kontoId && !s.accountId && <button onClick={() => s.isBot ? netz.removeBot(s.seat) : netz.addBot(s.seat)}>{s.isBot ? t('tisch.online.entfernen') : t('tisch.online.mitBot')}</button>}</div>)}
      {netz.table.seats[0]?.accountId === kontoId && <button className="wg-gold" disabled={!netz.connected} onClick={() => netz.startNow()}>{t('tisch.online.starten')}</button>}
    </section>{(netz.error || aktionFehler) && <p role="alert" className="wg-fehler">{aktionFehler ?? netz.error}</p>}<button className="wg-link" onClick={netz.reconnect}>{t('tisch.verbindung.neu')}</button>
  </div>{rueckfrage}</main>;
  }
  return <><WuerfelglanzPartie sicht={netz.view.view} namen={netz.table?.seats.map(s => s.displayName ?? (s.isBot ? t('wuerfelglanz.bot') : tf('tisch.online.spieler', { n: s.seat + 1 }))) ?? []} aktionen={netz.view.legalActions as unknown as Aktion[]} verbunden={netz.connected} busy={busy} fehler={aktionFehler ?? netz.error} onAktion={senden} onBack={verlassen} onNeuVerbinden={netz.reconnect} />{rueckfrage}</>;
}
export function WuerfelglanzPartie({ sicht: s, namen, aktionen, verbunden = true, busy = false, fehler = null, onAktion, onBack, onNeuVerbinden }: {
  sicht: Sicht; namen: string[]; aktionen: Aktion[]; verbunden?: boolean; busy?: boolean; fehler?: string | null;
  onAktion: (a: Aktion) => void; onBack: () => void; onNeuVerbinden?: () => void;
}) {
  const [bogen, setBogen] = useState(s.ich ?? s.amZug), [wahl, setWahl] = useState<Kategorie | null>(null), [rollt, setRollt] = useState(false);
  const [fragen, rueckfrage] = useRueckfrage();
  const tablett = useRef<HTMLElement>(null);
  const [tablettOben, setTablettOben] = useState(false);
  const rolle = useRef<HTMLDivElement>(null);
  const vorher = useRef(`${s.zug}:${s.wurf}`);
  useEffect(() => { setWahl(null); }, [s.zug, s.wurf, bogen]);
  useEffect(() => {
    const key = `${s.zug}:${s.wurf}`; if (vorher.current === key) return; vorher.current = key;
    if (s.wurf === 0) { setRollt(false); return; }
    setRollt(true); spiele('mischen', .4); const timer = setTimeout(() => setRollt(false), 660); return () => clearTimeout(timer);
  }, [s.zug, s.wurf]);
  useEffect(() => { if (s.fertig) spiele('runde-ende'); }, [s.fertig]);
  // Auch bei `fertig`: Der letzte Eintrag zählt `zug` nicht weiter, und das Ergebnis steht ganz oben.
  // Wer unten im Bogen eingetragen hat, sähe sonst weder Ergebnis noch Knopf.
  useEffect(() => { if (rolle.current) rolle.current.scrollTop = 0; }, [s.zug, s.fertig]);
  const name = (i: number) => i === s.ich ? t('tisch.online.du') : namen[i] ?? tf('tisch.online.spieler', { n: i + 1 });
  const dran = !s.fertig && s.ich !== null && s.ich === s.amZug;
  const gesperrt = busy || rollt || !verbunden;
  const darfWurf = aktionen.some(a => a.art === 'wuerfeln');
  const darfEintragen = (k: Kategorie) => aktionen.some(a => a.art === 'eintragen' && a.kategorie === k);
  const wahlFeld = s.kategorien.find(k => k.id === wahl);
  const wahlName = wahlFeld ? feldText(wahlFeld).name : '';
  const bestaetigen = () => {
    if (!wahl || !darfEintragen(wahl) || gesperrt) return;
    const a: Aktion = { art: 'eintragen', kategorie: wahl };
    if (s.moeglich[wahl] === 0) fragen({ titel: t('wuerfelglanz.streichen'), text: tf('wuerfelglanz.streichen.text', { feld: wahlName }), ja: t('wuerfelglanz.streichen.ja') }, () => onAktion(a));
    else { spiele('stich-ein', .55); onAktion(a); }
  };
  const eigenerStand = s.staende[s.ich ?? bogen]!;
  const platz = 1 + s.staende.filter((v, i) => !s.verlassen.includes(i) && v.gesamt > eigenerStand.gesamt).length;
  return <main className="spe wg wg-spiel"><Kopf onBack={onBack} unter={s.sitze === 1 ? t('wuerfelglanz.solo') : tf('wuerfelglanz.kopf', { n: s.sitze, runde: Math.min(13, Math.floor(s.zug / s.sitze) + 1) })} /><div className="wg-rolle" ref={rolle} onScroll={e => {
    const rand = tablett.current?.getBoundingClientRect().bottom;
    setTablettOben(rand !== undefined && rand <= e.currentTarget.getBoundingClientRect().top);
  }}>
    {!verbunden && <p role="status" className="wg-fehler">{t('wuerfelglanz.verbindung')} <button onClick={onNeuVerbinden}>{t('tisch.verbindung.neu')}</button></p>}{fehler && <p role="alert" className="wg-fehler">{fehler}</p>}
    {s.fertig && <section className="wg-ergebnis"><span>✦</span><small>{t('wuerfelglanz.ende')}</small><h2>{s.ich === null ? t('wuerfelglanz.ende.zuschauer') : s.sitze === 1 ? t('wuerfelglanz.ende.solo') : s.verlassen.includes(s.ich) ? t('wuerfelglanz.ende.verlassen') : platz === 1 ? t('wuerfelglanz.ende.sieg') : tf('wuerfelglanz.ende.platz', { n: platz })}</h2><strong>{eigenerStand.gesamt}<small>{tn('wuerfelglanz.punkte', eigenerStand.gesamt)}{eigenerStand.bonus ? ` · ${t('wuerfelglanz.ende.bonus')}` : ''}</small></strong><button className="wg-gold" onClick={onBack}>{t('tisch.zurueck')}</button></section>}
    {!s.fertig && <><div className="wg-zugstatus" role="status"><span className={dran ? 'wg-leuchtet' : ''} />{dran ? t('wuerfelglanz.dran') : tf('wuerfelglanz.andererWuerfelt', { name: name(s.amZug) })}<b>{tf('wuerfelglanz.wurf', { n: s.wurf })}</b></div>
      <section ref={tablett} className="wg-wuerfeltablett" aria-label={t('wuerfelglanz.deineWuerfel')}>{s.wurf === 0 ? <Wuerfelbecher /> : <div className="wg-wuerfelreihe">{s.wuerfel.map((wert, index) => <Wuerfel key={index} wert={wert} index={index} gehalten={s.gehalten[index]} rollt={rollt} disabled={!dran || gesperrt || !aktionen.some(a => a.art === 'halten' && a.index === index)} onHalten={() => { spiele('tipp'); onAktion({ art: 'halten', index }); }} />)}</div>}
        <p>{!dran ? tf('wuerfelglanz.hinweis.anderer', { name: name(s.amZug) }) : s.wurf === 0 ? t('wuerfelglanz.hinweis.erster') : s.wuerfel.every(w => w === s.wuerfel[0]) ? t('wuerfelglanz.hinweis.fuenfer') : s.wurf < 3 ? t('wuerfelglanz.hinweis.halten') : t('wuerfelglanz.hinweis.waehlen')}</p>
        <button className="wg-gold wg-wurfknopf" disabled={!dran || gesperrt || !darfWurf} onClick={() => onAktion({ art: 'wuerfeln' })}>{busy ? t('wuerfelglanz.knopf.bestaetigt') : rollt ? t('wuerfelglanz.knopf.rollt') : !dran ? t('wuerfelglanz.knopf.anderer') : s.wurf === 0 ? t('wuerfelglanz.knopf.wuerfeln') : s.wurf >= 3 ? t('wuerfelglanz.knopf.eintragen') : s.gehalten.every(Boolean) ? t('wuerfelglanz.knopf.alleGehalten') : tf('wuerfelglanz.knopf.nochmal', { n: 3 - s.wurf })}</button>
      </section>
      {tablettOben && s.wurf > 0 && <div className="wg-wurfanker">
        <button className="wg-wurfstreifen" aria-label={tf('wuerfelglanz.streifen', { werte: s.wuerfel.join(', ') })} onClick={() => rolle.current?.scrollTo({ top: 0 })}>
          {s.wuerfel.map((wert, i) => <span key={i} className={s.gehalten[i] ? 'ist-gehalten' : ''}><Wuerfelbild wert={wert} /></span>)}
        </button>
      </div>}</>}
    <div className="wg-boegen" role="tablist" aria-label={t('wuerfelglanz.boegen')}>{s.staende.map((stand, i) => <button role="tab" aria-selected={bogen === i} key={i} onClick={() => setBogen(i)} className={`${bogen === i ? 'ist-gewaehlt' : ''}${s.amZug === i && !s.fertig ? ' ist-am-zug' : ''}`}><span>{name(i)}{s.verlassen.includes(i) ? ` · ${t('wuerfelglanz.hatVerlassen')}` : ''}</span><b>{stand.gesamt}</b></button>)}</div>
    <section className="wg-wertungsbogen"><header><h2>{bogen === s.ich ? t('wuerfelglanz.deinBogen') : tf('wuerfelglanz.bogenVon', { name: name(bogen) })}</h2><small>{tf('wuerfelglanz.felder', { n: s.staende[bogen]!.felder })}</small></header>
      {s.kategorien.map((k, i) => { const feld = feldText(k); return <div key={k.id}>{i === 6 && <div className="wg-bonus"><span>{t('wuerfelglanz.bonus')} <b>{s.staende[bogen]!.oben}/63</b></span><strong>{s.staende[bogen]!.bonus ? '+35 ✓' : t('wuerfelglanz.bonus.offen')}</strong><i style={{ width: `${Math.min(100, s.staende[bogen]!.oben / 63 * 100)}%` }} /></div>}<button className={`wg-wertungszeile${wahl === k.id ? ' ist-vorgemerkt' : ''}${s.boegen[bogen]![k.id] !== undefined ? ' ist-fest' : ''}`} disabled={bogen !== s.ich || !dran || gesperrt || !darfEintragen(k.id)} aria-pressed={wahl === k.id} aria-label={`${feld.name}: ${feld.hinweis}`} onClick={() => setWahl(k.id)}><span><strong>{feld.name}</strong><small>{feld.hinweis}</small></span><b>{s.boegen[bogen]![k.id] ?? (bogen === s.ich && dran && s.wurf > 0 ? `+${s.moeglich[k.id] ?? 0}` : '·')}</b></button></div>; })}
      <footer>{t('wuerfelglanz.gesamt')} <strong>{s.staende[bogen]!.gesamt}<small>{tn('wuerfelglanz.punkte', s.staende[bogen]!.gesamt)}</small></strong></footer>
    </section>

    {s.fertig && <p className="wg-abschluss">{s.sitze === 1 ? t('wuerfelglanz.schluss.solo') : t('wuerfelglanz.schluss.mehrere')}</p>}
  </div>
    {dran && !s.fertig && bogen === s.ich && <div className="wg-eintragen"><span>{wahl ? wahlName : t('wuerfelglanz.eintragen.waehle')}</span><button className="wg-gold" disabled={!wahl || gesperrt || !darfEintragen(wahl)} onClick={bestaetigen}>{wahl ? tn('wuerfelglanz.eintragen.knopf', s.moeglich[wahl] ?? 0) : t('wuerfelglanz.eintragen.feld')}</button></div>}
  {rueckfrage}</main>;
}
