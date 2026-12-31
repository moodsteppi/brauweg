import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { FORMEN } from '@brauweg/building-kern';
import { einladungLesen, einladungsLink, type Aktion, type Privat, type RaumSicht, type ServerNachricht, type Spiel, type Taste } from '@brauweg/broremote-kern';
import { api } from '../api';
import { apiBase } from '../laufzeit';
import { qrMatrix } from '../minispiele/partykiste/qr';
import { Controller, MOTIVE } from './Controller';
import { Verbindung, hatLan, lanGastgeber, nativ, nativLauschen, type Kanal, type Status, type Zugang, type SitzungsEreignisse, type Verbindungswerte } from './transport';
import './broremote.css';
import { BauWertung } from './building/BauWertung';
import { bauOffeneNachmelden } from './building/chronik';
import { BauVorrat } from './building/BauVorrat';
import { itemText, modusText } from './building/texte';
import { absageText, hinweisText, motivText } from './texte';
import type { EingabeEmpfang } from './building/BauArena';
import './building/building.css';
import { messung } from './messen';
import { Messanzeige } from './Messanzeige';
import { BroIcon } from './BroIcon';
import { Verbindungsanzeige } from './Verbindungsanzeige';
import { BroDialog, type BroRueckfrage } from './BroDialog';
import { useBroWache } from './useBroWache';
import './werkstatt.css';
import './building/vorrat.css';
import { ZielController } from './brotanks/ZielController';
import { TanksGarage, TanksWertung } from './brotanks/TanksGarage';
import { TanksSolo } from './brotanks/TanksSolo';
import { TanksEinstellungen, BOT_STUFEN, TanksAusstattung } from './brotanks/TanksWerkstatt';
import { BroEinstieg } from './BroEinstieg';
import { BRO_SPIELE, spielAusAdresse, spielName, useBuildingFrei, useKartFrei, useKegelnFrei } from './spiele';
import { KegelController } from './kegeln/KegelController';
import { KartController } from './kart/KartController';
import { PadBeitritt } from './kart/PadBeitritt';
import { BROREMOTE_STRECKEN, kartVorladenAnstossen } from '../minispiele/kart/streckewunsch';
import { controllerFrei } from '../eingabe/belegung';
import './ordnung.css';
import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { zahl } from '../i18n/format';

const BauArena = lazy(() => import('./building/BauArena'));
const TanksArena = lazy(() => import('./brotanks/TanksArena'));
const KegelArena = lazy(() => import('./kegeln/KegelArena'));
const KartArena = lazy(() => import('./kart/KartArena'));
// Allein fährt man das normale Kartrennen (gegen Bots oder online) — ein eigenes Solo am Fernseher wäre dasselbe noch einmal.
const Kartrennen = lazy(() => import('../screens/Kartrennen').then(m => ({ default: m.Kartrennen })));
const KegelnLokal = lazy(() => import('../minispiele/kegeln/Lokal').then((m) => ({ default: m.KegelnLokal })));

/** Stelle der Strecke in `BROREMOTE_STRECKEN`, so wie der Raum sie in den Seed legt. */
type KartKarte = 0 | 1 | 2 | 3 | 4 | 5;
/** Auswahl in der Lobby mit dem Namensteil aus `spielart.kart.<…>.name`. */
const STRECKENWAHL: readonly (readonly [KartKarte | null, string])[] = [[null, 'zufall'], [0, 'burghof'], [1, 'wolkeninsel'], [2, 'piratenbucht'], [3, 'bergwerk'], [4, 'sofie'], [5, 'weihnachtsmarkt']];
const SPEICHER = 'brauweg.broremote.sitzung.v1';
type TestStand = { x: number; y: number; winkel: number; gefallen: number; tasten: Taste[]; wahl?: number; zahl?: number; bestaetigt?: boolean };
const leer = (): TestStand => ({ x: 0, y: 0, winkel: 0, gefallen: 0, tasten: [] });

export function BroRemote(): React.JSX.Element {
  const [netz, setNetz] = useState<Verbindungswerte>({ ping: null, schwankung: 0, versuch: 0 });
  const [frage, setFrage] = useState<BroRueckfrage | null>(null);
  const [spiel, setSpiel] = useState(!!window.location.hash || !!spielAusAdresse());
  const [gewaehlt, setGewaehlt] = useState<Spiel>(spielAusAdresse() ?? 'building');
  const [eintrag, setEintrag] = useState(window.location.hash ? `${apiBase || window.location.origin}/broremote${window.location.hash}` : '');
  const [nurBeitritt, setNurBeitritt] = useState(!!window.location.hash);
  const [bauScan, setBauScan] = useState(false);
  const [gescannt, setGescannt] = useState('');
  const [name, setName] = useState('');
  const [fehler, setFehler] = useState('');
  const [hinweis, setHinweis] = useState('');
  const [status, setStatus] = useState<Status>('beendet');
  const [sicht, setSicht] = useState<RaumSicht | null>(null);
  const [rolle, setRolle] = useState<'gastgeber' | 'spieler' | null>(null);
  const [spieler, setSpieler] = useState('');
  const [einladung, setEinladung] = useState('');
  const [privat, setPrivat] = useState<Privat | null>(null);
  const [art, setArt] = useState<'relay' | 'lan'>('relay');
  const [adresse, setAdresse] = useState('');
  const [adressen, setAdressen] = useState<string[]>([]);
  const [zeit, setZeit] = useState(Date.now());
  const [tanksSolo, setTanksSolo] = useState(false);
  const [kegelSolo, setKegelSolo] = useState(false);
  const [kartSolo, setKartSolo] = useState(false);
  /** Controller am Fernseher, die per A beim Kartrennen mitfahren (Gamepad-Index). */
  const [pads, setPads] = useState<number[]>([]);
  const [kegelLaenge, setKegelLaenge] = useState<5 | 10>(5);
  const kegelnFrei = useKegelnFrei();
  const kartFrei = useKartFrei();
  /** Kart: null = Zufall, 0 = Burghof-Ring, 1 = Wolkeninsel, 2 = Piratenbucht, 3 = Bergwerk (der Raum legt sie in den Seed). */
  const [kartStrecke, setKartStrecke] = useState<KartKarte | null>(null);
  /**
   * „Zufall“ würfelt der Fernseher selbst, schon in der Lobby, statt es dem Raum beim Start zu überlassen: So steht die
   * Strecke fest, solange die Handys noch beitreten, und der Fernseher lädt sie vor (Robin, 08.12.2026: „praktisch schon
   * fertig geladen auf die Map joinen“). Für jedes Rennen neu gewürfelt.
   */
  const [kartZufall, setKartZufall] = useState<KartKarte>(() => Math.floor(Math.random() * BROREMOTE_STRECKEN.length) as KartKarte);
  // Auch der direkte Link ?spiel=kegeln führt außerhalb der Freigabe zum Bauspiel (codex-Befund).
  const buildingFrei = useBuildingFrei();
  useEffect(() => { if (!kegelnFrei && gewaehlt === 'kegeln') setGewaehlt(buildingFrei ? 'building' : 'brotanks'); }, [kegelnFrei, buildingFrei, gewaehlt]);
  useEffect(() => { if (!kartFrei && gewaehlt === 'kart') setGewaehlt(buildingFrei ? 'building' : 'brotanks'); }, [kartFrei, buildingFrei, gewaehlt]);
  // Bro Building Battle erst ab seinem Türchen (20); bis dahin BroTanks.
  useEffect(() => { if (!buildingFrei && gewaehlt === 'building') setGewaehlt('brotanks'); }, [buildingFrei, gewaehlt]);
  const spielEingaben = useRef<EingabeEmpfang | null>(null);
  // Nur eine frisch eröffnete Lobby übernimmt die Karte der Startseite. Bei einer Wiederverbindung
  // („Zur letzten Lobby zurück“ nach einem Neuladen) steht hier null: Dann gilt, was der Raum sagt —
  // sonst stellte der Ausgangswert 'building' eine BroTanks-Lobby stillschweigend zurück.
  const spielwahlNachziehen = useRef<Spiel | null>(null);
  const [test, setTest] = useState<Record<string, TestStand>>({});
  const [gespeichert, setGespeichert] = useState<Zugang | null>(() => {
    try { const d = JSON.parse(sessionStorage.getItem(SPEICHER) ?? 'null'); return d?.schluessel && d?.raum ? d as Zugang : null; } catch { return null; }
  });
  const kanal = useRef<Kanal | null>(null), sichtRef = useRef<RaumSicht | null>(null), folge = useRef(0), lauf = useRef(0);
  const seite = useRef<HTMLElement>(null);
  useEffect(() => { seite.current?.scrollTo({ top: 0 }); }, [sicht?.phase, spiel]);
  const aktiv = status !== 'beendet';
  useBroWache(aktiv);
  const senden = (n: Record<string, unknown>): void => {
    if (!kanal.current?.senden(n)) setFehler(t('broremote.fehler.keineVerbindung'));
  };
  const vergessen = (): void => { try { sessionStorage.removeItem(SPEICHER); } catch { /* Privater Modus. */ } setGespeichert(null); };
  const schliessen = (): void => {
    kanal.current?.senden({ art: 'verlassen' }); messung?.trennen(); lauf.current++; kanal.current?.schliessen(); kanal.current = null;
    setStatus('beendet'); setSicht(null); sichtRef.current = null; setPrivat(null); setRolle(null); setFehler(''); vergessen();
  };
  useEffect(() => {
    // Einladungsgeheimnisse gehören weder in Verlauf noch in spätere geteilte Adressen.
    const einladungUebernehmen = (): void => {
      if (!window.location.hash) return;
      const link = `${apiBase || window.location.origin}/broremote${window.location.hash}`;
      history.replaceState(null, '', '/broremote');
      // Ein früher angetippter Bau-Scan darf eine Einladung nicht als Bro Building Battle überschreiben: Das Spiel nennt erst der Raum.
      setBauScan(false);
      if (kanal.current) {
        setFrage({ text: t('broremote.frage.wechseln'), bestaetigen: t('broremote.frage.wechseln.ja'), ausfuehren: () => { schliessen(); setSpiel(true); setNurBeitritt(true); setEintrag(link); } }); return;
      }
      setSpiel(true); setNurBeitritt(true); setEintrag(link);
    };
    einladungUebernehmen();
    window.addEventListener('hashchange', einladungUebernehmen);
    const takt = setInterval(() => setZeit(Date.now()), 1000);
    if (hatLan()) void api.me().then(m => setName(alt => alt || m.displayName)).catch(() => {});
    const aus = nativLauschen(e => { if (e.art === 'scan' && e.text) { setSpiel(true); setNurBeitritt(true); setEintrag(e.text); setGescannt(e.text); setFehler(''); } });
    return () => { lauf.current++; clearInterval(takt); aus(); window.removeEventListener('hashchange', einladungUebernehmen); kanal.current?.schliessen(); messung?.trennen(); };
  }, []);

  const starten = (z: Zugang, lokalHost = false): void => {
    messung?.trennen(); kanal.current?.schliessen(); setNetz({ ping: null, schwankung: 0, versuch: 0 }); const generation = ++lauf.current;
    setFehler(''); setHinweis(''); setSicht(null); sichtRef.current = null; setPrivat(null); setTest({}); setSpiel(true); spielwahlNachziehen.current = null;
    setRolle(z.rolle); setArt(z.transport); setAdresse(z.adresse); setAdressen([]); folge.current = 0;
    let ersterRaum = true;
    // Wer gar nicht erst hineinkam, behält den Schlüssel zu seinem alten Platz („Zur letzten Lobby zurück“).
    let drin = Boolean(z.schluessel);
    const e: SitzungsEreignisse = {
      qualitaet(w) { if (lauf.current === generation) setNetz(w); },
      status(s) { if (lauf.current === generation) { setStatus(s); if (s === 'verbunden') { setFehler(''); folge.current = 0; } else if (s === 'beendet') messung?.trennen(); } },
      fehler(t) { if (lauf.current === generation) setFehler(t); },
      merken(d) { if (lauf.current !== generation) return; try { sessionStorage.setItem(SPEICHER, JSON.stringify(d)); } catch { /* Sitzung funktioniert auch ohne Speicher. */ } setGespeichert(d); },
      nachricht(n: ServerNachricht) {
        if (lauf.current !== generation) return;
        if (n.art === 'willkommen') { drin = true; setRolle(n.rolle); setSpieler(n.spieler ?? ''); if (n.einladung) setEinladung(n.einladung); }
        if (n.art === 'raum') {
          // Ein neu geladenes Gastgeberfenster besitzt die alte Physikwelt nicht.
          // Eine Netzunterbrechung im selben Fenster lässt sie dagegen bestehen.
          if (ersterRaum && z.rolle === 'gastgeber' && z.schluessel && n.sicht.phase === 'spiel') {
            ersterRaum = false; kanal.current?.senden({ art: 'lobby' });
            setHinweis(t('broremote.hinweis.neuGeoeffnet')); return;
          }
          ersterRaum = false;
          if (sichtRef.current?.abschnitt !== n.sicht.abschnitt) { setPrivat(null); setTest({}); }
          sichtRef.current = n.sicht; setSicht(n.sicht);
        }
        if (n.art === 'einladung') setEinladung(n.einladung);
        if (n.art === 'privat' && n.abschnitt === sichtRef.current?.abschnitt) setPrivat(n.daten);
        if (n.art === 'pong' && !n.kennung) messung?.pong(n.zeit);
        if (n.art === 'fehler') setFehler(absageText(n));
        if (n.art === 'beendet') { messung?.trennen(); setFehler(absageText(n)); setStatus('beendet'); if (drin) vergessen(); }
        if (n.art === 'eingabe' && sichtRef.current?.phase === 'spiel') {
          messung?.ankunft(n.spieler, n.folge, n.aktion.art);
          if (n.abschnitt === sichtRef.current.abschnitt) spielEingaben.current?.(n.spieler, n.aktion);
          return;
        }
        if (n.art === 'eingabe') setTest(alt => {
          const p = { ...(alt[n.spieler] ?? leer()) }, a = n.aktion;
          if (a.art === 'reset') { p.x = 0; p.y = 0; p.tasten = []; }
          if (a.art === 'steuerung') {
            p.x = a.x; p.y = a.y;
            if (a.tasten.includes('drehen') && !p.tasten.includes('drehen')) p.winkel += 90;
            if (a.tasten.includes('fallen') && !p.tasten.includes('fallen')) p.gefallen++;
            if (a.tasten.includes('bestaetigen') && !p.tasten.includes('bestaetigen')) p.bestaetigt = true;
            p.tasten = a.tasten;
          }
          if (a.art === 'wahl') { p.wahl = a.wert; p.bestaetigt = false; }
          if (a.art === 'zahl') p.zahl = a.wert;
          return { ...alt, [n.spieler]: p };
        });
      },
    };
    if (lokalHost) { vergessen(); kanal.current = lanGastgeber(e, a => { setAdresse(a[0]); setAdressen(a); }, gewaehlt === 'building'); }
    else kanal.current = new Verbindung(z, e);
    messung?.verbinden(n => lauf.current === generation && (kanal.current?.senden(n) ?? false));
  };
  const gastgeber = (): void => {
    const basis = apiBase || window.location.origin;
    const transport = gewaehlt === 'building' ? 'lan' : art;
    starten({ transport, adresse: `${basis.replace(/^http/, 'ws')}/ws/broremote`, rolle: 'gastgeber' }, transport === 'lan');
    spielwahlNachziehen.current = gewaehlt;
  };
  const beitreten = (text = eintrag, bau = false): void => {
    const e = einladungLesen(text);
    if (!e) { setFehler(t('broremote.fehler.linkUngueltig')); return; }
    if (e.transport === 'lan' && !hatLan()) { setFehler(t('broremote.fehler.nurApp')); return; }
    if (bau && (e.transport !== 'lan' || !hatLan() || new URLSearchParams(new URL(text).hash.slice(1)).get('spiel') !== 'building')) { setFehler(t('broremote.fehler.bauCode')); return; }
    if (!bau && !name.trim()) { setFehler(t('broremote.fehler.nameFehlt')); return; }
    starten({ transport: e.transport, adresse: e.adresse, rolle: 'spieler', raum: e.raum, einladung: e.schluessel, name: name.trim().slice(0, 24) || t('broremote.name.ersatz') });
  };
  useEffect(() => {
    if (!gescannt) return;
    setGescannt('');
    if (bauScan) beitreten(gescannt, true);
  }, [gescannt, bauScan]);
  const eingabeSenden = (aktion: Aktion): void => {
    const s = sichtRef.current;
    if (s && status === 'verbunden' && s.gastgeberDa) {
      // Mit Messschalter trägt die Folge die Druckzeit (siehe messen.ts); sonst zählt sie wie immer.
      folge.current = messung ? messung.folge(folge.current) : folge.current + 1;
      kanal.current?.senden({ art: 'eingabe', abschnitt: s.abschnitt, folge: folge.current, aktion });
    }
  };
  const link = sicht && rolle === 'gastgeber' && adresse && einladung ? einladungsLink({ transport: art, adresse, raum: sicht.raum, schluessel: einladung, bis: sicht.einladungBis }) + (sicht.spiel === 'building' && art === 'lan' ? '&spiel=building' : '') + (messung ? '&m=1' : '') : '';
  const verbunden = status === 'verbunden';
  const meiner = sicht?.spieler.find(s => s.id === spieler);
  const bereit = !!sicht?.spieler.length && sicht.spieler.every(s => s.bereit && s.verbunden);
  // Kartrennen geht auch nur mit Controllern am Fernseher, ohne ein einziges Handy.
  const mitPads = (sicht?.partie?.spiel ?? sicht?.spiel) === 'kart' && controllerFrei() && pads.length > 0;
  const startBereit = bereit || (mitPads && !!sicht && sicht.spieler.every(s => s.bereit && s.verbunden));
  const abgelaufen = !!sicht && zeit >= sicht.einladungBis;
  // Was in der Lobby gewählt ist bzw. gerade läuft. Fehlt `spiel` (älterer Server), ist es das Bauspiel.
  const raumSpiel: Spiel = sicht?.partie?.spiel ?? sicht?.spiel ?? 'building';
  const tanks = raumSpiel === 'brotanks';
  const kegeln = raumSpiel === 'kegeln';
  const kart = raumSpiel === 'kart';
  const kartKarte = kartStrecke ?? kartZufall;
  const kartLobby = rolle === 'gastgeber' && kart && sicht?.phase === 'lobby';
  useEffect(() => {
    // Außerhalb der Lobby neu würfeln, nicht beim Betreten: Sonst begänne das Vorladen mit dem alten Wurf und bräche gleich wieder ab.
    if (!kartLobby) setKartZufall(Math.floor(Math.random() * BROREMOTE_STRECKEN.length) as KartKarte);
  }, [kartLobby]);
  // Nur der Fernseher zeichnet das Rennen; die Handys sind Lenkräder und brauchen keine Strecke.
  useEffect(() => {
    if (kartLobby) kartVorladenAnstossen(BROREMOTE_STRECKEN[kartKarte]);
  }, [kartLobby, kartKarte]);
  const zuWenige = tanks && ((sicht?.spieler.length ?? 0) < 2 || (sicht?.tanks?.modus==='team' && (sicht.spieler.length!==4 || sicht.spieler.filter(s=>s.team===0).length!==2)));
  useEffect(() => {
    // Die Karte auf der Startseite wählt das Spiel, eine neue Lobby entsteht aber mit dem Ausgangswert des
    // Servers: einmal nachziehen, und nur nach „Lobby eröffnen“. Danach ändert nur der Umschalter in der Lobby das Spiel.
    const wunsch = spielwahlNachziehen.current;
    if (rolle !== 'gastgeber' || !sicht) return;
    // Wiederverbunden: Die Startseitenkarte folgt dem Raum, damit sie nach „Lobby verlassen“ nicht das falsche Spiel zeigt.
    if (!wunsch) { if (sicht.spiel) setGewaehlt(sicht.spiel); return; }
    if (sicht.phase !== 'lobby' || !verbunden) return;
    spielwahlNachziehen.current = null;
    if ((sicht.spiel ?? 'building') !== wunsch) kanal.current?.senden({ art: 'spielwahl', spiel: wunsch });
  }, [rolle, sicht, verbunden]);

  const bauMenue = !sicht && spiel && gewaehlt === 'building' && (!nurBeitritt || bauScan);
  useEffect(() => { if (bauMenue) void bauOffeneNachmelden(); }, [bauMenue]);
  const bauRaum = sicht?.spiel === 'building' && art === 'lan';
  if (kartSolo) return <Suspense fallback={<p>{t('broremote.laden.strecke')}</p>}><Kartrennen onBack={() => setKartSolo(false)} /></Suspense>;
  if (kegelSolo) return <Suspense fallback={<p>{t('kegeln.tv.laden')}</p>}><KegelnLokal onBack={() => setKegelSolo(false)} /></Suspense>;
  if (tanksSolo) return <main className="br-seite br-ordnung br-spielt"><div className="br-inhalt"><TanksSolo zurueck={() => setTanksSolo(false)}/></div></main>;

  return <main className={`br-seite br-ordnung${bauMenue || bauRaum ? ' br-baupaar' : ''}${sicht?.phase === 'spiel' ? ' br-spielt' : ''}${sicht?.phase === 'spiel' && rolle === 'gastgeber' ? ' br-gastgeber-spiel' : ''}${sicht?.phase === 'spiel' && rolle === 'spieler' ? ' br-controlleransicht' : ''}`} ref={seite}>
    <div className="br-inhalt">
      <header className="br-kopf"><a href="/" className="br-zurueck" aria-label={t('broremote.zurApp')} onClick={e => { if (aktiv) { e.preventDefault(); setFrage({ text: t('broremote.frage.verlassen'), bestaetigen: t('broremote.verlassen'), ausfuehren: () => { schliessen(); window.location.assign('/'); } }); } }}><BroIcon name="links" /></a>
        <a href="/broremote" onClick={e => { e.preventDefault(); if (!aktiv) setSpiel(false); }} className="br-marke">Bro<span>Remote</span></a>

      </header>
      {(aktiv || sicht) && <div className="br-verbindungszeile">{rolle === 'spieler' && sicht?.phase === 'spiel' && <button className="br-minizurueck" aria-label={t('broremote.lobbyVerlassen')} onClick={() => setFrage({ text: t('broremote.frage.lobbyVerlassen'), bestaetigen: t('broremote.verlassen'), ausfuehren: schliessen })}><BroIcon name="links" /></button>}<span><BroIcon name={rolle === 'gastgeber' ? 'bildschirm' : 'handy'} />{rolle === 'gastgeber' ? t('broremote.gastgeber') : t('broremote.deinController')}{sicht && <small>LOBBY {sicht.raum}</small>}</span><Verbindungsanzeige status={status} werte={netz} art={art} lokalHost={art === 'lan' && rolle === 'gastgeber'} /></div>}
      {fehler && <div className="br-meldung" role="alert">{fehler}</div>}
      {hinweis && <p className="br-meldung" role="status">{hinweis}</p>}

      {!aktiv && !sicht && !spiel && <>
        <h1>BroRemote</h1><p className="br-leise">{t('broremote.untertitel')}</p>
        <div className="br-spielauswahl">{BRO_SPIELE.filter(g => (g.id !== 'kegeln' || kegelnFrei) && (g.id !== 'kart' || kartFrei) && (g.id !== 'building' || buildingFrei)).map(g => <button key={g.id} className={`br-spielknopf br-spielknopf-${g.id}`} onClick={() => { setGewaehlt(g.id); setBauScan(false); setNurBeitritt(false); setSpiel(true); }}><img src={g.bild} alt=""/><strong>{g.name}</strong><small>{g.spieler}</small></button>)}</div>
      </>}

      {!aktiv && bauMenue && <section className="br-baukarte">
        <img className="br-bauillustration" src={BRO_SPIELE[0].bild} alt="" />
        <h1>Bro Building Battle</h1>
        {hatLan() ? <>
          <p>{t('broremote.bau.paar')}</p>
          <button className="br-knopf" onClick={gastgeber}><BroIcon name="bildschirm" /> {t('broremote.bau.feld')}</button>
          <button className="br-knopf br-sekundaer" onClick={() => { setBauScan(true); nativ({ art: 'scannen' }); }}><BroIcon name="qr" /> {t('broremote.bau.controller')}</button>
          {bauScan && <details><summary>{t('broremote.link.einfuegen')}</summary><label className="br-feld">{t('broremote.link')}<input value={eintrag} onChange={e => setEintrag(e.target.value)} /></label><button className="br-knopf" onClick={() => beitreten(eintrag, true)}>{t('broremote.verbinden')}</button></details>}
        </> : <p>{t('broremote.bau.nurApp')}</p>}
      </section>}
      {!aktiv && !sicht && spiel && !bauMenue && <>
        <div className="br-spieltitel"><h1>{nurBeitritt ? t('broremote.beitreten') : spielName(gewaehlt)}</h1><p>{nurBeitritt ? t('broremote.beitreten.text') : t('broremote.wieSpielen')}</p></div>
        {!nurBeitritt ? <BroEinstieg spiel={gewaehlt} eroeffnen={gastgeber} beitreten={() => setNurBeitritt(true)} solo={() => gewaehlt === 'brotanks' ? setTanksSolo(true) : gewaehlt === 'kart' ? setKartSolo(true) : setKegelSolo(true)} netzwerk={<>
          <div className="br-modus"><button type="button" aria-pressed={art === 'relay'} onClick={() => setArt('relay')}>Online</button><button type="button" aria-pressed={art === 'lan'} disabled={!hatLan()} onClick={() => setArt('lan')}>{t('broremote.netzwerk.wlan')}</button></div>
          <p className="br-leise">{art === 'lan' ? t('broremote.netzwerk.lan') : t('broremote.netzwerk.online')}</p>
        </>} /> : <form className="br-panel br-beitrittsformular" onSubmit={e => { e.preventDefault(); beitreten(); }}>
          {hatLan() && <button type="button" className="br-knopf br-sekundaer" onClick={() => nativ({ art: 'scannen' })}><BroIcon name="qr" /> {t('broremote.qr.scannen')}</button>}
          <label className="br-feld">{t('broremote.name')}<input autoComplete="nickname" maxLength={24} value={name} placeholder={t('broremote.name.platzhalter')} onChange={e => setName(e.target.value)} /></label>
          <label className="br-feld">{t('broremote.link')}<input type="text" autoCapitalize="off" autoCorrect="off" spellCheck={false} value={eintrag} placeholder={t('broremote.link.einfuegen')} onChange={e => setEintrag(e.target.value)} /></label>
          <button type="submit" className="br-knopf" disabled={!eintrag || !name.trim()}>{t('broremote.verbinden')}</button>
          <button type="button" className="br-link" onClick={() => setNurBeitritt(false)}>{t('broremote.zurAuswahl')}</button>
        </form>}
      </>}
      {!aktiv && !sicht && gespeichert && <button type="button" className="br-knopf br-sekundaer br-fortsetzen" onClick={() => starten(gespeichert)}>{t('broremote.letzteLobby')}</button>}

      {aktiv && !sicht && <section className="br-panel br-zentriert"><div className="br-signal" /><h1>{t('broremote.aufbau')}</h1><p>{art === 'lan' ? t('broremote.aufbau.lan') : t('broremote.aufbau.online')}</p><button type="button" className="br-link" onClick={schliessen}>{t('broremote.abbrechen')}</button></section>}

      {sicht && <>
        <div className="br-spieltitel br-raumtitel"><div><h1>{spielName(raumSpiel)}</h1>{sicht.phase === 'lobby' && <p>Lobby {sicht.raum}</p>}</div></div>
        {(!verbunden || !sicht.gastgeberDa) && <div className="br-wiederverbinden" role="status"><BroIcon name="signal" /><div><strong>{status === 'beendet' ? t('broremote.wieder.beendet') : t('broremote.wieder.titel')}</strong><p>{status === 'beendet' ? t('broremote.wieder.beendetText') : t('broremote.wieder.text')}</p>{status === 'beendet' && gespeichert && <button className="br-knopf br-sekundaer" onClick={() => starten(gespeichert)}>{t('broremote.wieder.knopf')}</button>}</div></div>}
        <div className={rolle === 'gastgeber' && sicht.phase === 'lobby' ? `br-lobby${tanks?' bt-lobby':''}` : ''}>
          {bauRaum && sicht.phase === 'lobby' && <section className="br-panel br-baukoppeln">
            {rolle === 'gastgeber' && !sicht.spieler.length ? <>
              <h2>{t('broremote.bau.controller')}</h2>
              <p>{t('broremote.bau.koppeln')}</p>
              {abgelaufen ? <button className="br-knopf" onClick={() => senden({ art: 'einladen' })}>{t('broremote.qr.erneuern')}</button> : link && <Qr text={link} />}
              <details><summary>{tf('broremote.bau.spielmodus', { name: modusText(sicht.baumodus ?? 'rennen', 'name') })}</summary><div className="br-modus">{(['rennen', 'standfest'] as const).map(modus => <button key={modus} aria-pressed={modus === sicht.baumodus} onClick={() => senden({ art: 'baumodus', modus })}>{modusText(modus, 'name')}</button>)}</div></details>
              <details><summary>{t('broremote.link.anzeigen')}</summary><input aria-label={t('broremote.link')} readOnly value={link} onFocus={e => e.target.select()} /></details>
            </> : rolle === 'gastgeber' ? <button className="br-knopf" disabled={!bereit || !verbunden} onClick={() => senden({ art: 'spielen' })}>{t('broremote.bau.naechsteRunde')}</button> : <p>{t('broremote.bau.gekoppelt')}</p>}
          </section>}
          {!bauRaum && rolle === 'gastgeber' && sicht.phase === 'lobby' && <section className="br-panel br-einladung"><h2>{t('broremote.einladen')}</h2>
            {!sicht.gesperrt && !abgelaufen && verbunden ? <Qr text={link} /> : <div className="br-qr-pause">{abgelaufen ? t('broremote.einladung.abgelaufen') : t('broremote.einladung.gesperrt')}</div>}
            <p className="br-leise">{art === 'lan' ? tf('broremote.einladung.app', { spiel: spielName(raumSpiel) }) : t('broremote.einladung.kamera')}</p>
            {!abgelaufen && <p className="br-leise">{tn('broremote.einladung.gueltig', Math.min(10, Math.max(0, Math.ceil((sicht.einladungBis - zeit) / 60_000))))}</p>}
            {adressen.length > 1 && <label className="br-feld">{t('broremote.netzadresse')}<select value={adresse} onChange={e => setAdresse(e.target.value)}>{adressen.map(a => <option value={a} key={a}>{a.replace('ws://', '').replace('/broremote', '')}</option>)}</select></label>}
            <div className="br-aktionen"><button type="button" className="br-link" disabled={!verbunden || abgelaufen || sicht.gesperrt} onClick={() => {
              if (!navigator.clipboard) { setHinweis(t('broremote.kopieren.selbst')); return; }
              void navigator.clipboard.writeText(link).then(() => setHinweis(t('broremote.kopieren.fertig'))).catch(() => setHinweis(t('broremote.kopieren.selbst')));
            }}><BroIcon name="kopieren" /> {t('broremote.kopieren')}</button><button type="button" className="br-link" disabled={!verbunden} onClick={() => senden({ art: 'einladen' })}><BroIcon name="drehen" /> {t('broremote.qr.neu')}</button></div>
            <details><summary>{t('broremote.link.anzeigen')}</summary><input aria-label={t('broremote.link.kopierfeld')} readOnly value={link} onFocus={e => e.target.select()} /></details>
          </section>}
          {!bauRaum && sicht.phase === 'lobby' && <section className="br-panel br-crew"><div className="br-zeile"><h2>{rolle === 'gastgeber' ? t('broremote.spieler') : t('broremote.eureLobby')}</h2><span>{sicht.spieler.length}/4</span></div>
            <div className="br-plaetze">{Array.from({ length: 4 }, (_, i) => { const s = sicht.spieler[i]; return <div className={`br-platz${s ? ' belegt' : ''}`} key={s?.id ?? i} style={s ? { borderColor: `${s.farbe}66` } : undefined}>
              <div className="br-avatar" style={s ? { background: `${s.farbe}26` } : undefined}>{s ? <img src={tanks ? '/broremote/ausbau/panzer.webp' : '/hub/pinguin/pinguin-basis.webp'} alt="" /> : <span>+</span>}</div>
              <div><strong>{s ? s.id === spieler ? tf('broremote.platz.du', { name: s.name }) : s.name : tf('broremote.platz.frei', { n: i + 1 })}</strong><small>{s?.bot ? `Bot · ${t(`broremote.stufe.${s.bot}`)}` : s ? !s.verbunden ? t('broremote.platz.unterbrochen') : sicht.phase === 'test' ? t('broremote.platz.verbunden') : s.bereit ? t('broremote.platz.bereit') : t('broremote.platz.nichtBereit') : t('broremote.platz.wartet')}</small></div>
              {!s && tanks && rolle==='gastgeber' && <button type="button" className="br-link" disabled={!verbunden} onClick={()=>senden({art:'bot',stufe:'mittel'})}>{t('broremote.bot.dazu')}</button>}
              {s && tanks && <div className="bt-sitzoptionen">{s.bot && rolle==='gastgeber' && <label>{t('broremote.bot.staerke')}<select aria-label={tf('broremote.bot.schwierigkeit', { name: s.name })} disabled={!verbunden} value={s.bot} onChange={e=>senden({art:'bot',spieler:s.id,stufe:e.target.value})}>{BOT_STUFEN.map(b=><option key={b} value={b}>{t(`broremote.stufe.${b}`)}</option>)}</select></label>}{sicht.tanks?.modus==='team' && (rolle==='gastgeber' ? <label>Team<select aria-label={`${s.name}: Team`} disabled={!verbunden} value={s.team??0} onChange={e=>senden({art:'tanksteam',spieler:s.id,team:Number(e.target.value)})}><option value={0}>{t('broremote.team.tuerkis')}</option><option value={1}>{t('broremote.team.gold')}</option></select></label> : <span>Team {s.team===0?t('broremote.team.tuerkis'):t('broremote.team.gold')}</span>)}</div>}
              {s && rolle === 'gastgeber' && <button type="button" className="br-entfernen" aria-label={tf('broremote.platz.entfernen', { name: s.name })} disabled={!verbunden} onClick={() => { setFrage({ text: tf('broremote.platz.entfernenFrage', { name: s.name }), bestaetigen: t('broremote.platz.entfernenJa'), ausfuehren: () => senden({ art: 'entfernen', spieler: s.id }) }); }}>×</button>}
            </div>; })}</div>
            {/* Controller am Fernseher: sichtbar unter den Plätzen, nicht in den eingeklappten Einstellungen. */}
            {rolle === 'gastgeber' && kart && controllerFrei() && <PadBeitritt pads={pads} setzen={setPads} frei={4 - sicht.spieler.length - pads.length} />}
            {rolle === 'gastgeber' && sicht.phase === 'lobby' && <>
              <details className="br-optionen"><summary>{t('broremote.runde')}</summary><div className="bb-moduswahl"><span className="br-kicker">{t('broremote.runde.spiel')}</span><div className="br-modus">{(['brotanks', ...(kegelnFrei ? ['kegeln'] as const : []), ...(kartFrei ? ['kart'] as const : [])] as const).map(g => <button key={g} disabled={!verbunden} aria-pressed={raumSpiel === g} onClick={() => { setGewaehlt(g); senden({ art: 'spielwahl', spiel: g }); }}>{spielName(g)}</button>)}</div></div>
              {tanks && <TanksEinstellungen wert={sicht.tanks??{modus:'einzel',serie:1}} aendern={v=>senden({art:'tanksoptionen',...v,karte:v.karte??-1})} gesperrt={!verbunden}/>}
              {kegeln && <div className="bb-moduswahl"><span className="br-kicker">{t('broremote.runde.lang')}</span><div className="br-modus">{([5, 10] as const).map(d => <button key={d} aria-pressed={kegelLaenge === d} onClick={() => setKegelLaenge(d)}>{d === 5 ? t('broremote.runde.kurz') : t('broremote.runde.klassisch')}</button>)}</div><p className="br-leise">{t('broremote.runde.kegeln')}</p></div>}
              {kart && <div className="bb-moduswahl"><span className="br-kicker">{t('broremote.runde.strecke')}</span><div className="br-modus">{STRECKENWAHL.map(([k, n]) => <button key={n} aria-pressed={kartStrecke === k} onClick={() => setKartStrecke(k)}>{t(`spielart.kart.${n}.name`)}</button>)}</div><p className="br-leise">{t('broremote.runde.kart')}</p></div>}
              {!tanks && !kegeln && !kart && <div className="bb-moduswahl"><span className="br-kicker">{t('broremote.runde.modus')}</span><div className="br-modus">{(['rennen', 'standfest'] as const).map(m => <button key={m} disabled={!verbunden} aria-pressed={(sicht.baumodus ?? 'rennen') === m} onClick={() => senden({ art: 'baumodus', modus: m })}>{modusText(m, 'name')}</button>)}</div><p className="br-leise">{modusText(sicht.baumodus ?? 'rennen', 'regel')}</p></div>}
              <label className="br-sperre"><input type="checkbox" checked={sicht.gesperrt} disabled={!verbunden} onChange={e => senden({ art: 'sperren', gesperrt: e.target.checked })} />{t('broremote.runde.sperren')}</label>
              <button className="br-link" disabled={!bereit || !verbunden} onClick={() => senden({ art: 'starten' })}>{t('broremote.runde.pruefen')}</button></details>
              <button type="button" className="br-knopf" data-pad-haupt disabled={!startBereit || !verbunden || zuWenige} onClick={() => { setHinweis(''); senden({ art: 'spielen', ...(kart ? { karte: kartKarte } : {}), ...(mitPads ? { lokal: pads.length } : {}) }); }}>{kart ? t('broremote.start.kart') : t('broremote.start.battle')}</button>
              <p className="br-leise">{zuWenige ? sicht.tanks?.modus==='team' ? t('broremote.bereit.team') : t('broremote.bereit.zuWenige') : bereit || startBereit ? t('broremote.bereit.los') : tanks ? t('broremote.bereit.tanks') : t('broremote.bereit.warten')}</p>
            </>}
            {rolle==='spieler' && tanks && sicht.phase==='lobby' && <details className="bt-garagenfach"><summary>{t('broremote.garage')}</summary><TanksGarage waehlen={design=>senden({art:'panzerdesign',design})}/></details>}
            {rolle === 'spieler' && sicht.phase === 'lobby' && <>{kart ? <><p><strong>{t('game.kart')}</strong></p><p className="br-leise">{t('broremote.handy.kart')}</p></> : kegeln ? <><p><strong>{t('game.kegeln')}</strong></p><p className="br-leise">{t('broremote.handy.kegeln')}</p></> : tanks ? <><p><strong>BroTanks</strong></p><p className="br-leise">{sicht.tanks?.modus==='team' ? tf('broremote.handy.team', { farbe: meiner?.team===0?t('broremote.team.tuerkis'):t('broremote.team.gold') }) : t('broremote.handy.einzel')} · {sicht.tanks?.serie===3?t('broremote.handy.serie'):t('broremote.handy.einzelpartie')}</p></> : <><p><strong>{modusText(sicht.baumodus ?? 'rennen', 'name')}</strong></p><p className="br-leise">{modusText(sicht.baumodus ?? 'rennen', 'regel')}</p></>}<button type="button" className="br-knopf" disabled={!verbunden || !sicht.gastgeberDa} onClick={() => senden({ art: 'bereit', bereit: !meiner?.bereit })}>{meiner?.bereit ? t('broremote.platz.bereit') : t('broremote.handy.bereit')}</button><p className="br-leise">{t('broremote.handy.wartet')}</p></>}
          </section>}
        </div>
        {tanks && sicht.phase==='lobby' && <details className="br-optionen"><summary>{t('broremote.ausstattung')}</summary><TanksAusstattung/></details>}
        {sicht.phase === 'spiel' && sicht.partie && rolle === 'gastgeber' && tanks && <Suspense fallback={<p>{t('broremote.laden.insel')}</p>}><TanksArena key={sicht.partie.id} id={sicht.partie.id} seed={sicht.partie.seed} optionen={sicht.partie.tanks} spieler={sicht.spieler} verbunden={verbunden} eingaben={spielEingaben} privat={(id, daten) => { if (sichtRef.current?.phase === 'spiel') kanal.current?.senden({ art: 'privat', spieler: id, abschnitt: sichtRef.current.abschnitt, daten }); }} zurLobby={() => senden({ art: 'lobby' })} /></Suspense>}
        {sicht.phase === 'spiel' && sicht.partie && rolle === 'gastgeber' && kegeln && <Suspense fallback={<p>{t('kegeln.tv.laden')}</p>}><KegelArena key={sicht.partie.id} id={sicht.partie.id} seed={sicht.partie.seed} durchgaenge={kegelLaenge} spieler={sicht.spieler} verbunden={verbunden} eingaben={spielEingaben} privat={(id, daten) => { if (sichtRef.current?.phase === 'spiel') kanal.current?.senden({ art: 'privat', spieler: id, abschnitt: sichtRef.current.abschnitt, daten }); }} zurLobby={() => senden({ art: 'lobby' })} /></Suspense>}
        {sicht.phase === 'spiel' && sicht.partie && rolle === 'gastgeber' && kart && <Suspense fallback={<p>{t('broremote.laden.strecke')}</p>}><KartArena key={sicht.partie.id} id={sicht.partie.id} seed={sicht.partie.seed} spieler={sicht.spieler} pads={controllerFrei() ? pads : []} verbunden={verbunden} eingaben={spielEingaben} privat={(id, daten) => { if (sichtRef.current?.phase === 'spiel') kanal.current?.senden({ art: 'privat', abschnitt: sichtRef.current.abschnitt, spieler: id, daten }); }} zurLobby={() => senden({ art: 'lobby' })} /></Suspense>}
        {sicht.phase === 'spiel' && sicht.partie && rolle === 'gastgeber' && !tanks && !kegeln && !kart && <Suspense fallback={<p>{t('broremote.laden.bau')}</p>}><BauArena key={sicht.partie.id} id={sicht.partie.id} seed={sicht.partie.seed} modus={sicht.partie.modus} spieler={sicht.spieler} verbunden={verbunden} eingaben={spielEingaben} privat={(id, daten) => { if (sichtRef.current?.phase === 'spiel') kanal.current?.senden({ art: 'privat', spieler: id, abschnitt: sichtRef.current.abschnitt, daten }); }} zurLobby={() => senden({ art: 'lobby' })} /></Suspense>}
        {sicht.phase === 'spiel' && rolle === 'spieler' && tanks && <section className="br-panel br-eigener-controller">
          <div className="br-zeile br-controllername"><img src="/broremote/controller-pinguin.webp" alt="" /><h2>{meiner?.name}</h2><span style={{ color: meiner?.farbe }}>BroTanks</span></div>
          {sicht.partie && <TanksWertung key={`${sicht.partie.id}-${privat?.arti?.serie?.runde??1}`} partie={`${sicht.partie.id}-${privat?.arti?.serie?.runde??1}`} arti={privat?.arti??null} modus={sicht.partie.tanks?.modus??'einzel'} spielerzahl={sicht.spieler.length} bots={sicht.spieler.filter(s=>s.bot).length} stufe={sicht.spieler.find(s=>s.bot)?.bot??'mittel'}/>}
          {verbunden && sicht.gastgeberDa && privat?.arti ? <ZielController key={`ziel-${sicht.abschnitt}`} arti={privat.arti} senden={eingabeSenden} /> : <p className="bb-controllerpause" role="status">{!verbunden || !sicht.gastgeberDa ? t('broremote.handy.wieder') : t('broremote.handy.gleich')}</p>}
        </section>}
        {sicht.phase === 'spiel' && rolle === 'spieler' && kegeln && <section className="br-panel br-eigener-controller">
          <div className="br-zeile br-controllername"><img src="/broremote/controller-pinguin.webp" alt="" /><h2>{meiner?.name}</h2><span style={{ color: meiner?.farbe }}>{t('game.kegeln')}</span></div>
          {verbunden && sicht.gastgeberDa && privat?.kegel ? <KegelController key={`kegel-${sicht.abschnitt}`} kegel={privat.kegel} senden={eingabeSenden} /> : <p className="bb-controllerpause" role="status">{!verbunden || !sicht.gastgeberDa ? t('broremote.handy.wieder') : t('broremote.handy.gleich')}</p>}
        </section>}
        {sicht.phase === 'spiel' && rolle === 'spieler' && kart && <section className="br-panel br-eigener-controller br-kartfeld">
          <div className="br-zeile br-controllername"><img src="/broremote/controller-pinguin.webp" alt="" /><h2>{meiner?.name}</h2><span style={{ color: meiner?.farbe }}>{t('game.kart')}</span></div>
          {verbunden && sicht.gastgeberDa && privat?.kart ? <KartController key={`kart-${sicht.abschnitt}`} kart={privat.kart} senden={eingabeSenden} /> : <p className="bb-controllerpause" role="status">{!verbunden || !sicht.gastgeberDa ? t('broremote.handy.wieder') : t('broremote.handy.gleich')}</p>}
        </section>}
        {sicht.phase === 'spiel' && rolle === 'spieler' && !tanks && !kegeln && !kart && <section className="br-panel br-eigener-controller">
          <div className="br-zeile br-controllername"><img src="/broremote/controller-pinguin.webp" alt="" /><h2>{meiner?.name}</h2><span style={{ color: meiner?.farbe }}>{modusText(sicht.partie?.modus ?? 'rennen', 'name')}</span></div>
          {privat?.bau && <div className="bb-controllerstand"><div><small>{privat.bau.phase === 'ende' ? t('broremote.bau.ergebnis') : tf('broremote.bau.platzGross', { n: privat.bau.platz })}</small><h3>{privat.bau.phase === 'ende' ? privat.bau.gewonnen ? t('broremote.bau.gewonnen') : t('broremote.bau.gutGebaut') : tf('broremote.bau.meter', { n: zahl(privat.bau.hoehe, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}</h3><p>{privat.leben !== undefined ? `${'♥'.repeat(Math.min(3, privat.leben))}${'♡'.repeat(Math.max(0, 3 - privat.leben))} · ` : ''}{sicht.partie?.modus === 'standfest' ? tf('broremote.bau.teile', { n: privat.bau.verbraucht }) : tf('broremote.bau.verbaut', { n: privat.bau.gebaut ?? 0 })}</p></div><BauVorrat form={FORMEN[privat.bau.form] ?? 'quadrat'} item={privat.bau.item} itemIn={privat.bau.itemIn} ende={privat.bau.phase === 'ende' || privat.bau.fertig} /></div>}
          {(privat?.bau?.schwereWartet || privat?.bau?.eisWartet || privat?.bau?.steinWartet) && <p className="br-zauberwarnung" role="status"><BroIcon name={privat.bau.eisWartet ? 'eis' : privat.bau.steinWartet ? 'stein' : 'gewicht'} /> {tf('broremote.bau.naechstesTeil', { was: [privat.bau.schwereWartet && t('broremote.bau.gewicht'), privat.bau.eisWartet && itemText('eis', 'name'), privat.bau.steinWartet && itemText('stein', 'name')].filter(Boolean).join(' · ') })}</p>}
          {privat?.bau?.zielCountdown && privat.bau.phase !== 'ende' ? <div className="bb-controllerziel" role="status">{t('broremote.bau.halten')} <strong>{privat.bau.zielCountdown}</strong><small>{t('broremote.bau.halten.text')}</small></div> : null}
          {sicht.partie && <BauWertung key={sicht.partie.id} partie={sicht.partie.id} modus={sicht.partie.modus} name={meiner?.name ?? t('broremote.bau.du')} ergebnis={privat?.bau?.phase === 'ende' ? { modus: sicht.partie.modus, hoehe: privat.bau.hoehe, gebaut: privat.bau.gebaut ?? 0, verloren: privat.bau.verloren ?? 0, leben: privat.leben ?? 3, platz: privat.bau.platz, gewonnen: privat.bau.gewonnen, aufgegeben: privat.bau.aufgegeben ?? false, dauer: privat.bau.dauer ?? 0, spielerzahl: privat.bau.spielerzahl ?? Math.max(1, sicht.spieler.length) } : null} />}
          {privat?.bau && <div className="br-rundeninfo"><span><BroIcon name="pokal" /> {tf('broremote.bau.platz', { n: privat.bau.platz })}</span><span>{tf('broremote.bau.restzeit', { zeit: `${Math.floor(privat.bau.restzeit / 60)}:${String(Math.max(0, Math.ceil(privat.bau.restzeit) % 60)).padStart(2, '0')}` })}</span></div>}
          {verbunden && sicht.gastgeberDa && privat?.bau?.phase === 'spiel' && !privat.bau.fertig ? <Controller key={`bau-${sicht.abschnitt}`} layout="bauen" bau={privat.bau} gegner={sicht.spieler.filter(s => s.id !== spieler)} senden={eingabeSenden} /> : <p className="bb-controllerpause" role="status">{!verbunden || !sicht.gastgeberDa ? t('broremote.handy.wieder') : privat?.bau?.phase === 'countdown' ? tf('broremote.bau.bereit', { n: privat.bau.countdown }) : privat?.bau?.phase === 'ende' ? t('broremote.bau.revanche') : privat?.bau?.phase === 'pause' ? t('broremote.bau.pause') : privat?.bau?.fertig ? t('broremote.bau.zuschauen') : t('broremote.handy.gleich')}</p>}
        </section>}
        {sicht.phase === 'test' && rolle === 'gastgeber' && <section className="br-panel">
          <div className="br-zeile"><h2>{t('broremote.test')}</h2><span className="br-plakette">{t('broremote.test.plakette')}</span></div>
          <div className="br-modus"><button type="button" disabled={!verbunden} aria-pressed={sicht.layout === 'bauen'} onClick={() => senden({ art: 'layout', layout: 'bauen' })}>{t('broremote.test.bautasten')}</button><button type="button" disabled={!verbunden} aria-pressed={sicht.layout === 'auswahl'} onClick={() => senden({ art: 'layout', layout: 'auswahl' })}>{t('broremote.test.auswahl')}</button></div>
          <div className="br-testfelder">{sicht.spieler.map(s => { const p = test[s.id] ?? leer(); return <div className="br-testfeld" key={s.id} style={{ borderColor: s.farbe }}><strong>{s.name}</strong>
            {sicht.layout === 'bauen' ? <><div className="br-testflaeche"><div className="br-teststein" style={{ background: s.farbe, transform: `translate(${p.x * 45}px, ${p.y * 25}px) rotate(${p.winkel}deg)` }}>✦</div></div><span>{tf('broremote.test.gedreht', { gedreht: p.winkel / 90, gefallen: p.gefallen })}</span></> : <p>{tf('broremote.test.wahl', { wert: p.wahl === undefined ? t('broremote.test.offen') : t(`broremote.motiv.${MOTIVE[p.wahl]}`) })}<br />{tf('broremote.test.zahl', { wert: p.zahl ?? t('broremote.test.offen') })}<br />{p.bestaetigt ? t('broremote.test.bestaetigt') : t('broremote.test.wartet')}</p>}
            <button type="button" className="br-link" disabled={!verbunden} onClick={() => senden({ art: 'privat', abschnitt: sicht.abschnitt, spieler: s.id, daten: { leben: 3, punkte: 42, hinweis: 'hallo', inventar: ['stern'], amZug: true } })}>{t('broremote.test.privat')}</button>
          </div>; })}</div>
          <button type="button" className="br-knopf br-sekundaer" disabled={!verbunden} onClick={() => senden({ art: 'lobby' })}>{t('broremote.test.zurLobby')}</button>
        </section>}
        {sicht.phase === 'test' && rolle === 'spieler' && <section className="br-panel br-eigener-controller"><div className="br-zeile"><h2>{t('broremote.deinController')}</h2><span style={{ color: meiner?.farbe }}>{meiner?.name}</span></div>
          {privat && <div className="br-privat"><small>{t('broremote.test.nurDu')}</small><p>{hinweisText(privat.hinweis, meiner?.name ?? '')}</p><span>♥ {privat.leben ?? 0} · {tf('broremote.test.punkte', { n: privat.punkte ?? 0 })}{privat.amZug ? ` · ${t('broremote.test.dran')}` : ''}</span>{privat.inventar?.length ? <p>{privat.inventar.map(motivText).join(' · ')}</p> : null}</div>}
          {verbunden && sicht.gastgeberDa ? <Controller key={`${sicht.abschnitt}-${sicht.layout}`} layout={sicht.layout} senden={eingabeSenden} /> : <p>{t('broremote.test.warte')}</p>}
        </section>}
        <button type="button" className="br-link br-verlassen" onClick={() => { if (!aktiv) schliessen(); else setFrage({ text: rolle === 'gastgeber' ? t('broremote.frage.alleBeenden') : t('broremote.frage.lobbyVerlassen'), bestaetigen: t('broremote.verlassen'), ausfuehren: schliessen }); }}>{rolle === 'gastgeber' ? t('broremote.lobbyBeenden') : t('broremote.lobbyVerlassen')}</button>
      </>}
      {frage && <BroDialog frage={frage} schliessen={() => setFrage(null)} />}
      {messung && <Messanzeige messung={messung} rolle={rolle} />}
    </div>
  </main>;
}

function Qr({ text }: { text: string }): React.JSX.Element | null {
  const matrix = useMemo(() => { try { return qrMatrix(text); } catch { return null; } }, [text]);
  if (!matrix) return <p>{t('broremote.qr.ersatz')}</p>;
  const n = matrix.length;
  return <svg className="br-qr" viewBox={`0 0 ${n + 8} ${n + 8}`} role="img" aria-label={t('broremote.qr.bild')} shapeRendering="crispEdges"><rect width={n + 8} height={n + 8} fill="white" /><path fill="#101d38" d={matrix.flatMap((zeile, y) => zeile.flatMap((an, x) => an ? [`M${x + 4} ${y + 4}h1v1h-1z`] : [])).join('')} /></svg>;
}
