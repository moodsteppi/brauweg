import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { FORMEN, MODI } from '@brauweg/building-kern';
import { einladungLesen, einladungsLink, type Aktion, type Privat, type RaumSicht, type ServerNachricht, type Spiel, type Taste } from '@brauweg/broremote-kern';
import { api } from '../api';
import { apiBase } from '../laufzeit';
import { qrMatrix } from '../minispiele/partykiste/qr';
import { Controller } from './Controller';
import { Verbindung, hatLan, lanGastgeber, nativ, nativLauschen, type Kanal, type Status, type Zugang, type SitzungsEreignisse, type Verbindungswerte } from './transport';
import './broremote.css';
import { BauWertung } from './building/BauWertung';
import { BauVorrat } from './building/BauVorrat';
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
import { BRO_SPIELE, spielAusAdresse, useBuildingFrei, useKartFrei, useKegelnFrei } from './spiele';
import { KegelController } from './kegeln/KegelController';
import { KartController } from './kart/KartController';
import { PadBeitritt } from './kart/PadBeitritt';
import { BROREMOTE_STRECKEN, kartVorladenAnstossen } from '../minispiele/kart/streckewunsch';
import { controllerFrei } from '../eingabe/belegung';
import './ordnung.css';
import { t } from '../i18n';

const BauArena = lazy(() => import('./building/BauArena'));
const TanksArena = lazy(() => import('./brotanks/TanksArena'));
const KegelArena = lazy(() => import('./kegeln/KegelArena'));
const KartArena = lazy(() => import('./kart/KartArena'));
// Allein fährt man das normale Kartrennen (gegen Bots oder online) — ein eigenes Solo am Fernseher wäre dasselbe noch einmal.
const Kartrennen = lazy(() => import('../screens/Kartrennen').then(m => ({ default: m.Kartrennen })));
const KegelnLokal = lazy(() => import('../minispiele/kegeln/Lokal').then((m) => ({ default: m.KegelnLokal })));
/** Name und Kicker je Spiel. Bro Building Battle bleibt der Ausgangswert, damit alte Lobbys ohne `spiel` unverändert laufen. */
const SPIELE: Record<Spiel, { name: string; kicker: string }> = {
  building: { name: 'Bro Building Battle', kicker: 'BRO BUILDING BATTLE' },
  brotanks: { name: 'BroTanks', kicker: 'BROTANKS' },
  kegeln: { name: 'Pinguin-Kegeln', kicker: 'PINGUIN-KEGELN' },
  kart: { name: 'Pinguin-Kartrennen', kicker: 'PINGUIN-KARTRENNEN' },
};

/** Stelle der Strecke in `BROREMOTE_STRECKEN`, so wie der Raum sie in den Seed legt. */
type KartKarte = 0 | 1 | 2 | 3 | 4 | 5;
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
    if (!kanal.current?.senden(n)) setFehler('Noch keine Verbindung. Bitte warte kurz.');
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
        setFrage({ text: 'Für diese Einladung die aktuelle Lobby verlassen?', bestaetigen: 'Lobby wechseln', ausfuehren: () => { schliessen(); setSpiel(true); setNurBeitritt(true); setEintrag(link); } }); return;
      }
      setSpiel(true); setNurBeitritt(true); setEintrag(link);
    };
    einladungUebernehmen();
    window.addEventListener('hashchange', einladungUebernehmen);
    const t = setInterval(() => setZeit(Date.now()), 1000);
    if (hatLan()) void api.me().then(m => setName(alt => alt || m.displayName)).catch(() => {});
    const aus = nativLauschen(e => { if (e.art === 'scan' && e.text) { setSpiel(true); setNurBeitritt(true); setEintrag(e.text); setGescannt(e.text); setFehler(''); } });
    return () => { lauf.current++; clearInterval(t); aus(); window.removeEventListener('hashchange', einladungUebernehmen); kanal.current?.schliessen(); messung?.trennen(); };
  }, []);

  const starten = (z: Zugang, lokalHost = false): void => {
    messung?.trennen(); kanal.current?.schliessen(); setNetz({ ping: null, schwankung: 0, versuch: 0 }); const generation = ++lauf.current;
    setFehler(''); setHinweis(''); setSicht(null); sichtRef.current = null; setPrivat(null); setTest({}); setSpiel(true); spielwahlNachziehen.current = null;
    setRolle(z.rolle); setArt(z.transport); setAdresse(z.adresse); setAdressen([]); folge.current = 0;
    let ersterRaum = true;
    const e: SitzungsEreignisse = {
      qualitaet(w) { if (lauf.current === generation) setNetz(w); },
      status(s) { if (lauf.current === generation) { setStatus(s); if (s === 'verbunden') { setFehler(''); folge.current = 0; } else if (s === 'beendet') messung?.trennen(); } },
      fehler(t) { if (lauf.current === generation) setFehler(t); },
      merken(d) { if (lauf.current !== generation) return; try { sessionStorage.setItem(SPEICHER, JSON.stringify(d)); } catch { /* Sitzung funktioniert auch ohne Speicher. */ } setGespeichert(d); },
      nachricht(n: ServerNachricht) {
        if (lauf.current !== generation) return;
        if (n.art === 'willkommen') { setRolle(n.rolle); setSpieler(n.spieler ?? ''); if (n.einladung) setEinladung(n.einladung); }
        if (n.art === 'raum') {
          // Ein neu geladenes Gastgeberfenster besitzt die alte Physikwelt nicht.
          // Eine Netzunterbrechung im selben Fenster lässt sie dagegen bestehen.
          if (ersterRaum && z.rolle === 'gastgeber' && z.schluessel && n.sicht.phase === 'spiel') {
            ersterRaum = false; kanal.current?.senden({ art: 'lobby' });
            setHinweis('Die Gastgeberseite wurde neu geöffnet. Bitte startet gemeinsam eine neue Runde.'); return;
          }
          ersterRaum = false;
          if (sichtRef.current?.abschnitt !== n.sicht.abschnitt) { setPrivat(null); setTest({}); }
          sichtRef.current = n.sicht; setSicht(n.sicht);
        }
        if (n.art === 'einladung') setEinladung(n.einladung);
        if (n.art === 'privat' && n.abschnitt === sichtRef.current?.abschnitt) setPrivat(n.daten);
        if (n.art === 'pong' && !n.kennung) messung?.pong(n.zeit);
        if (n.art === 'fehler') setFehler(n.text);
        if (n.art === 'beendet') { messung?.trennen(); setFehler(n.text); setStatus('beendet'); vergessen(); }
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
    if (!e) { setFehler('Dieser Einladungslink ist ungültig oder abgelaufen. Bitte scanne den aktuellen QR-Code.'); return; }
    if (e.transport === 'lan' && !hatLan()) { setFehler('Eine lokale Lobby erreichst du über den QR-Scanner in der iOS-App.'); return; }
    if (bau && (e.transport !== 'lan' || !hatLan() || new URLSearchParams(new URL(text).hash.slice(1)).get('spiel') !== 'building')) { setFehler('Scanne den QR-Code aus Bro Building Battle.'); return; }
    if (!bau && !name.trim()) { setFehler('Trage zuerst deinen Spielernamen ein.'); return; }
    starten({ transport: e.transport, adresse: e.adresse, rolle: 'spieler', raum: e.raum, einladung: e.schluessel, name: name.trim().slice(0, 24) || 'Baumeister' });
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
  const bauRaum = sicht?.spiel === 'building' && art === 'lan';
  if (kartSolo) return <Suspense fallback={<p>Die Rennstrecke wird geladen.</p>}><Kartrennen onBack={() => setKartSolo(false)} /></Suspense>;
  if (kegelSolo) return <Suspense fallback={<p>{t('kegeln.tv.laden')}</p>}><KegelnLokal onBack={() => setKegelSolo(false)} /></Suspense>;
  if (tanksSolo) return <main className="br-seite br-ordnung br-spielt"><div className="br-inhalt"><TanksSolo zurueck={() => setTanksSolo(false)}/></div></main>;

  return <main className={`br-seite br-ordnung${bauMenue || bauRaum ? ' br-baupaar' : ''}${sicht?.phase === 'spiel' ? ' br-spielt' : ''}${sicht?.phase === 'spiel' && rolle === 'gastgeber' ? ' br-gastgeber-spiel' : ''}${sicht?.phase === 'spiel' && rolle === 'spieler' ? ' br-controlleransicht' : ''}`} ref={seite}>
    <div className="br-inhalt">
      <header className="br-kopf"><a href="/" className="br-zurueck" aria-label="Zurück zur App" onClick={e => { if (aktiv) { e.preventDefault(); setFrage({ text: 'BroRemote verlassen?', bestaetigen: 'Verlassen', ausfuehren: () => { schliessen(); window.location.assign('/'); } }); } }}><BroIcon name="links" /></a>
        <a href="/broremote" onClick={e => { e.preventDefault(); if (!aktiv) setSpiel(false); }} className="br-marke">Bro<span>Remote</span></a>

      </header>
      {(aktiv || sicht) && <div className="br-verbindungszeile">{rolle === 'spieler' && sicht?.phase === 'spiel' && <button className="br-minizurueck" aria-label="Lobby verlassen" onClick={() => setFrage({ text: 'Lobby verlassen?', bestaetigen: 'Verlassen', ausfuehren: schliessen })}><BroIcon name="links" /></button>}<span><BroIcon name={rolle === 'gastgeber' ? 'bildschirm' : 'handy'} />{rolle === 'gastgeber' ? 'Gastgeber' : 'Dein Controller'}{sicht && <small>LOBBY {sicht.raum}</small>}</span><Verbindungsanzeige status={status} werte={netz} art={art} lokalHost={art === 'lan' && rolle === 'gastgeber'} /></div>}
      {fehler && <div className="br-meldung" role="alert">{fehler}</div>}
      {hinweis && <p className="br-meldung" role="status">{hinweis}</p>}

      {!aktiv && !sicht && !spiel && <>
        <h1>BroRemote</h1><p className="br-leise">Ein Bildschirm fürs Spiel. Eure Handys als Controller.</p>
        <div className="br-spielauswahl">{BRO_SPIELE.filter(g => (g.id !== 'kegeln' || kegelnFrei) && (g.id !== 'kart' || kartFrei) && (g.id !== 'building' || buildingFrei)).map(g => <button key={g.id} className={`br-spielknopf br-spielknopf-${g.id}`} onClick={() => { setGewaehlt(g.id); setBauScan(false); setNurBeitritt(false); setSpiel(true); }}><img src={g.bild} alt=""/><strong>{g.name}</strong><small>{g.spieler}</small></button>)}</div>
      </>}

      {!aktiv && bauMenue && <section className="br-baukarte">
        <img className="br-bauillustration" src={BRO_SPIELE[0].bild} alt="" />
        <h1>Bro Building Battle</h1>
        {hatLan() ? <>
          <p>Ein Handy zeigt den Turm, das zweite steuert. Verbindet beide mit demselben WLAN oder Hotspot.</p>
          <button className="br-knopf" onClick={gastgeber}><BroIcon name="bildschirm" /> Spielfeld öffnen</button>
          <button className="br-knopf br-sekundaer" onClick={() => { setBauScan(true); nativ({ art: 'scannen' }); }}><BroIcon name="qr" /> Controller verbinden</button>
          {bauScan && <details><summary>Einladungslink einfügen</summary><label className="br-feld">Einladungslink<input value={eintrag} onChange={e => setEintrag(e.target.value)} /></label><button className="br-knopf" onClick={() => beitreten(eintrag, true)}>Verbinden</button></details>}
        </> : <p>Öffne Bro Building Battle in der Brauweg-App auf beiden Handys.</p>}
      </section>}
      {!aktiv && !sicht && spiel && !bauMenue && <>
        <div className="br-spieltitel"><h1>{nurBeitritt ? 'Lobby beitreten' : SPIELE[gewaehlt].name}</h1><p>{nurBeitritt ? 'Scanne den QR-Code oder öffne den Einladungslink.' : 'Wie möchtest du spielen?'}</p></div>
        {!nurBeitritt ? <BroEinstieg spiel={gewaehlt} eroeffnen={gastgeber} beitreten={() => setNurBeitritt(true)} solo={() => gewaehlt === 'brotanks' ? setTanksSolo(true) : gewaehlt === 'kart' ? setKartSolo(true) : setKegelSolo(true)} netzwerk={<>
          <div className="br-modus"><button type="button" aria-pressed={art === 'relay'} onClick={() => setArt('relay')}>Online</button><button type="button" aria-pressed={art === 'lan'} disabled={!hatLan()} onClick={() => setArt('lan')}>WLAN / Hotspot</button></div>
          <p className="br-leise">{art === 'lan' ? 'Alle Geräte im selben WLAN oder Hotspot. Scanne den QR-Code in der iOS-App.' : 'Browser oder App als Gastgeber. Alle Geräte brauchen Internet.'}</p>
        </>} /> : <form className="br-panel br-beitrittsformular" onSubmit={e => { e.preventDefault(); beitreten(); }}>
          {hatLan() && <button type="button" className="br-knopf br-sekundaer" onClick={() => nativ({ art: 'scannen' })}><BroIcon name="qr" /> QR-Code scannen</button>}
          <label className="br-feld">Dein Spielername<input autoComplete="nickname" maxLength={24} value={name} placeholder="Dein Name" onChange={e => setName(e.target.value)} /></label>
          <label className="br-feld">Einladungslink<input type="text" autoCapitalize="off" autoCorrect="off" spellCheck={false} value={eintrag} placeholder="Einladungslink einfügen" onChange={e => setEintrag(e.target.value)} /></label>
          <button type="submit" className="br-knopf" disabled={!eintrag || !name.trim()}>Verbinden</button>
          <button type="button" className="br-link" onClick={() => setNurBeitritt(false)}>Zurück zur Auswahl</button>
        </form>}
      </>}
      {!aktiv && !sicht && gespeichert && <button type="button" className="br-knopf br-sekundaer br-fortsetzen" onClick={() => starten(gespeichert)}>Zur letzten Lobby zurück</button>}

      {aktiv && !sicht && <section className="br-panel br-zentriert"><div className="br-signal" /><h1>Verbindung wird aufgebaut</h1><p>{art === 'lan' ? 'Erlaube den Zugriff auf dein lokales Netzwerk, wenn iOS danach fragt.' : 'Deine Lobby wird vorbereitet.'}</p><button type="button" className="br-link" onClick={schliessen}>Abbrechen</button></section>}

      {sicht && <>
        <div className="br-spieltitel br-raumtitel"><div><h1>{SPIELE[raumSpiel].name}</h1>{sicht.phase === 'lobby' && <p>Lobby {sicht.raum}</p>}</div></div>
        {(!verbunden || !sicht.gastgeberDa) && <div className="br-wiederverbinden" role="status"><BroIcon name="signal" /><div><strong>{status === 'beendet' ? 'Die Verbindung wurde beendet.' : 'Wir verbinden euch wieder.'}</strong><p>{status === 'beendet' ? 'Öffne die Lobby erneut oder starte mit einer neuen Einladung.' : 'Dein Platz bleibt erhalten. Die Steuerung pausiert, bis alle wieder verbunden sind.'}</p>{status === 'beendet' && gespeichert && <button className="br-knopf br-sekundaer" onClick={() => starten(gespeichert)}>Erneut verbinden</button>}</div></div>}
        <div className={rolle === 'gastgeber' && sicht.phase === 'lobby' ? `br-lobby${tanks?' bt-lobby':''}` : ''}>
          {bauRaum && sicht.phase === 'lobby' && <section className="br-panel br-baukoppeln">
            {rolle === 'gastgeber' && !sicht.spieler.length ? <>
              <h2>Controller verbinden</h2>
              <p>Öffne Building Battle auf dem zweiten Handy und tippe auf „Controller verbinden“. Nach dem Scan startet die Runde.</p>
              {abgelaufen ? <button className="br-knopf" onClick={() => senden({ art: 'einladen' })}>QR-Code erneuern</button> : link && <Qr text={link} />}
              <details><summary>Spielmodus · {MODI[sicht.baumodus ?? 'rennen'].name}</summary><div className="br-modus">{(['rennen', 'standfest'] as const).map(modus => <button key={modus} aria-pressed={modus === sicht.baumodus} onClick={() => senden({ art: 'baumodus', modus })}>{MODI[modus].name}</button>)}</div></details>
              <details><summary>Einladungslink anzeigen</summary><input aria-label="Einladungslink" readOnly value={link} onFocus={e => e.target.select()} /></details>
            </> : rolle === 'gastgeber' ? <button className="br-knopf" disabled={!bereit || !verbunden} onClick={() => senden({ art: 'spielen' })}>Nächste Runde starten</button> : <p>Controller verbunden. Dein Spielfeld ist auf dem anderen Handy.</p>}
          </section>}
          {!bauRaum && rolle === 'gastgeber' && sicht.phase === 'lobby' && <section className="br-panel br-einladung"><h2>Freunde einladen</h2>
            {!sicht.gesperrt && !abgelaufen && verbunden ? <Qr text={link} /> : <div className="br-qr-pause">{abgelaufen ? 'Einladung abgelaufen' : 'Neue Beitritte gesperrt'}</div>}
            <p className="br-leise">{art === 'lan' ? `In der iOS-App: BroRemote → ${SPIELE[raumSpiel].name} → QR-Code scannen. Alle Geräte müssen im selben Netzwerk sein.` : 'Mit der Handykamera oder dem QR-Scanner in der iOS-App scannen.'}</p>
            {!abgelaufen && <p className="br-leise">Gültig für {Math.min(10, Math.max(0, Math.ceil((sicht.einladungBis - zeit) / 60_000)))} Minuten</p>}
            {adressen.length > 1 && <label className="br-feld">Netzwerkadresse<select value={adresse} onChange={e => setAdresse(e.target.value)}>{adressen.map(a => <option value={a} key={a}>{a.replace('ws://', '').replace('/broremote', '')}</option>)}</select></label>}
            <div className="br-aktionen"><button type="button" className="br-link" disabled={!verbunden || abgelaufen || sicht.gesperrt} onClick={() => {
              if (!navigator.clipboard) { setHinweis('Markiere und kopiere den Link darunter.'); return; }
              void navigator.clipboard.writeText(link).then(() => setHinweis('Einladungslink kopiert.')).catch(() => setHinweis('Markiere und kopiere den Link darunter.'));
            }}><BroIcon name="kopieren" /> Link kopieren</button><button type="button" className="br-link" disabled={!verbunden} onClick={() => senden({ art: 'einladen' })}><BroIcon name="drehen" /> Neuer QR-Code</button></div>
            <details><summary>Einladungslink anzeigen</summary><input aria-label="Einladungslink zum Kopieren" readOnly value={link} onFocus={e => e.target.select()} /></details>
          </section>}
          {!bauRaum && sicht.phase === 'lobby' && <section className="br-panel br-crew"><div className="br-zeile"><h2>{rolle === 'gastgeber' ? 'Spieler' : 'Eure Lobby'}</h2><span>{sicht.spieler.length}/4</span></div>
            <div className="br-plaetze">{Array.from({ length: 4 }, (_, i) => { const s = sicht.spieler[i]; return <div className={`br-platz${s ? ' belegt' : ''}`} key={s?.id ?? i} style={s ? { borderColor: `${s.farbe}66` } : undefined}>
              <div className="br-avatar" style={s ? { background: `${s.farbe}26` } : undefined}>{s ? <img src={tanks ? '/broremote/ausbau/panzer.webp' : '/hub/pinguin/pinguin-basis.webp'} alt="" /> : <span>+</span>}</div>
              <div><strong>{s ? `${s.name}${s.id === spieler ? ' (du)' : ''}` : `Platz ${i + 1}`}</strong><small>{s?.bot ? `Bot · ${BOT_STUFEN.find(b=>b.id===s.bot)?.name}` : s ? !s.verbunden ? 'Verbindung unterbrochen' : sicht.phase === 'test' ? 'Controller verbunden' : s.bereit ? 'Bereit ✓' : 'Noch nicht bereit' : 'Wartet auf einen Controller'}</small></div>
              {!s && tanks && rolle==='gastgeber' && <button type="button" className="br-link" disabled={!verbunden} onClick={()=>senden({art:'bot',stufe:'mittel'})}>Bot hinzufügen</button>}
              {s && tanks && <div className="bt-sitzoptionen">{s.bot && rolle==='gastgeber' && <label>Stärke<select aria-label={`${s.name}: Schwierigkeit`} disabled={!verbunden} value={s.bot} onChange={e=>senden({art:'bot',spieler:s.id,stufe:e.target.value})}>{BOT_STUFEN.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}{sicht.tanks?.modus==='team' && (rolle==='gastgeber' ? <label>Team<select aria-label={`${s.name}: Team`} disabled={!verbunden} value={s.team??0} onChange={e=>senden({art:'tanksteam',spieler:s.id,team:Number(e.target.value)})}><option value={0}>Türkis</option><option value={1}>Gold</option></select></label> : <span>Team {s.team===0?'Türkis':'Gold'}</span>)}</div>}
              {s && rolle === 'gastgeber' && <button type="button" className="br-entfernen" aria-label={`${s.name} entfernen`} disabled={!verbunden} onClick={() => { setFrage({ text: `${s.name} aus der Lobby entfernen?`, bestaetigen: 'Entfernen', ausfuehren: () => senden({ art: 'entfernen', spieler: s.id }) }); }}>×</button>}
            </div>; })}</div>
            {/* Controller am Fernseher: sichtbar unter den Plätzen, nicht in den eingeklappten Einstellungen. */}
            {rolle === 'gastgeber' && kart && controllerFrei() && <PadBeitritt pads={pads} setzen={setPads} frei={4 - sicht.spieler.length - pads.length} />}
            {rolle === 'gastgeber' && sicht.phase === 'lobby' && <>
              <details className="br-optionen"><summary>Rundeneinstellungen</summary><div className="bb-moduswahl"><span className="br-kicker">SPIEL</span><div className="br-modus">{(['brotanks', ...(kegelnFrei ? ['kegeln'] as const : []), ...(kartFrei ? ['kart'] as const : [])] as const).map(g => <button key={g} disabled={!verbunden} aria-pressed={raumSpiel === g} onClick={() => { setGewaehlt(g); senden({ art: 'spielwahl', spiel: g }); }}>{SPIELE[g].name}</button>)}</div></div>
              {tanks && <TanksEinstellungen wert={sicht.tanks??{modus:'einzel',serie:1}} aendern={v=>senden({art:'tanksoptionen',...v,karte:v.karte??-1})} gesperrt={!verbunden}/>}
              {kegeln && <div className="bb-moduswahl"><span className="br-kicker">WIE LANG?</span><div className="br-modus">{([5, 10] as const).map(d => <button key={d} aria-pressed={kegelLaenge === d} onClick={() => setKegelLaenge(d)}>{d === 5 ? 'Kurz · 5 Durchgänge' : 'Klassisch · 10'}</button>)}</div><p className="br-leise">Der Fernseher zeigt die Bahn, alle werfen reihum mit dem Handy.</p></div>}
              {kart && <div className="bb-moduswahl"><span className="br-kicker">STRECKE</span><div className="br-modus">{([[null, 'Zufall'], [0, 'Burghof-Ring'], [1, 'Wolkeninsel'], [2, 'Piratenbucht'], [3, 'Bergwerk'], [4, 'Sofies Bauernhof'], [5, 'Weihnachtsmarkt']] as const).map(([k, n]) => <button key={n} aria-pressed={kartStrecke === k} onClick={() => setKartStrecke(k)}>{n}</button>)}</div><p className="br-leise">Der Fernseher zeigt das Rennen geteilt, jedes Handy lenkt sein Kart. Freie Plätze fahren Bots.</p></div>}
              {!tanks && !kegeln && !kart && <div className="bb-moduswahl"><span className="br-kicker">EUER SPIELMODUS</span><div className="br-modus">{(['rennen', 'standfest'] as const).map(m => <button key={m} disabled={!verbunden} aria-pressed={(sicht.baumodus ?? 'rennen') === m} onClick={() => senden({ art: 'baumodus', modus: m })}>{MODI[m].name}</button>)}</div><p className="br-leise">{MODI[sicht.baumodus ?? 'rennen'].regel}</p></div>}
              <label className="br-sperre"><input type="checkbox" checked={sicht.gesperrt} disabled={!verbunden} onChange={e => senden({ art: 'sperren', gesperrt: e.target.checked })} />Lobby für neue Spieler sperren</label>
              <button className="br-link" disabled={!bereit || !verbunden} onClick={() => senden({ art: 'starten' })}>Nur Verbindung prüfen</button></details>
              <button type="button" className="br-knopf" data-pad-haupt disabled={!startBereit || !verbunden || zuWenige} onClick={() => { setHinweis(''); senden({ art: 'spielen', ...(kart ? { karte: kartKarte } : {}), ...(mitPads ? { lokal: pads.length } : {}) }); }}>{kart ? 'Rennen starten' : 'Battle starten'}</button>
              <p className="br-leise">{zuWenige ? sicht.tanks?.modus==='team' ? 'Für 2 gegen 2 braucht jedes Team genau zwei Bros. Freie Plätze können Bots übernehmen.' : 'Für BroTanks braucht ihr mindestens zwei Spieler oder Bots.' : bereit || startBereit ? 'Eure Crew ist bereit. Nach dem Countdown geht es los!' : tanks ? 'Mindestens zwei Plätze besetzen. Sobald alle bereit sind, startet der Gastgeber.' : 'Sobald mindestens ein Handy verbunden ist und alle bereit sind, kann es losgehen.'}</p>
            </>}
            {rolle==='spieler' && tanks && sicht.phase==='lobby' && <details className="bt-garagenfach"><summary>Garage öffnen · Lackierung & Fortschritt</summary><TanksGarage waehlen={design=>senden({art:'panzerdesign',design})}/></details>}
            {rolle === 'spieler' && sicht.phase === 'lobby' && <>{kart ? <><p><strong>Pinguin-Kartrennen</strong></p><p className="br-leise">Dein Handy ist das Lenkrad, der große Bildschirm zeigt das Rennen.</p></> : kegeln ? <><p><strong>Pinguin-Kegeln</strong></p><p className="br-leise">Ihr werft reihum mit dem Handy, der große Bildschirm zeigt die Bahn.</p></> : tanks ? <><p><strong>BroTanks</strong></p><p className="br-leise">{sicht.tanks?.modus==='team' ? `Teamkampf · Team ${meiner?.team===0?'Türkis':'Gold'}` : 'Jeder gegen jeden'} · {sicht.tanks?.serie===3?'Best-of-3':'Einzelpartie'}</p></> : <><p><strong>{MODI[sicht.baumodus ?? 'rennen'].name}</strong></p><p className="br-leise">{MODI[sicht.baumodus ?? 'rennen'].regel}</p></>}<button type="button" className="br-knopf" disabled={!verbunden || !sicht.gastgeberDa} onClick={() => senden({ art: 'bereit', bereit: !meiner?.bereit })}>{meiner?.bereit ? 'Bereit ✓' : 'Ich bin bereit'}</button><p className="br-leise">Der Gastgeber startet, wenn alle bereit sind.</p></>}
          </section>}
        </div>
        {tanks && sicht.phase==='lobby' && <details className="br-optionen"><summary>Waffen und Items ansehen</summary><TanksAusstattung/></details>}
        {sicht.phase === 'spiel' && sicht.partie && rolle === 'gastgeber' && tanks && <Suspense fallback={<p>Die Insel wird geladen.</p>}><TanksArena key={sicht.partie.id} id={sicht.partie.id} seed={sicht.partie.seed} optionen={sicht.partie.tanks} spieler={sicht.spieler} verbunden={verbunden} eingaben={spielEingaben} privat={(id, daten) => { if (sichtRef.current?.phase === 'spiel') kanal.current?.senden({ art: 'privat', spieler: id, abschnitt: sichtRef.current.abschnitt, daten }); }} zurLobby={() => senden({ art: 'lobby' })} /></Suspense>}
        {sicht.phase === 'spiel' && sicht.partie && rolle === 'gastgeber' && kegeln && <Suspense fallback={<p>{t('kegeln.tv.laden')}</p>}><KegelArena key={sicht.partie.id} id={sicht.partie.id} seed={sicht.partie.seed} durchgaenge={kegelLaenge} spieler={sicht.spieler} verbunden={verbunden} eingaben={spielEingaben} privat={(id, daten) => { if (sichtRef.current?.phase === 'spiel') kanal.current?.senden({ art: 'privat', spieler: id, abschnitt: sichtRef.current.abschnitt, daten }); }} zurLobby={() => senden({ art: 'lobby' })} /></Suspense>}
        {sicht.phase === 'spiel' && sicht.partie && rolle === 'gastgeber' && kart && <Suspense fallback={<p>Die Rennstrecke wird geladen.</p>}><KartArena key={sicht.partie.id} id={sicht.partie.id} seed={sicht.partie.seed} spieler={sicht.spieler} pads={controllerFrei() ? pads : []} verbunden={verbunden} eingaben={spielEingaben} privat={(id, daten) => { if (sichtRef.current?.phase === 'spiel') kanal.current?.senden({ art: 'privat', abschnitt: sichtRef.current.abschnitt, spieler: id, daten }); }} zurLobby={() => senden({ art: 'lobby' })} /></Suspense>}
        {sicht.phase === 'spiel' && sicht.partie && rolle === 'gastgeber' && !tanks && !kegeln && !kart && <Suspense fallback={<p>Die Bauwelt wird geladen.</p>}><BauArena key={sicht.partie.id} id={sicht.partie.id} seed={sicht.partie.seed} modus={sicht.partie.modus} spieler={sicht.spieler} verbunden={verbunden} eingaben={spielEingaben} privat={(id, daten) => { if (sichtRef.current?.phase === 'spiel') kanal.current?.senden({ art: 'privat', spieler: id, abschnitt: sichtRef.current.abschnitt, daten }); }} zurLobby={() => senden({ art: 'lobby' })} /></Suspense>}
        {sicht.phase === 'spiel' && rolle === 'spieler' && tanks && <section className="br-panel br-eigener-controller">
          <div className="br-zeile br-controllername"><img src="/broremote/controller-pinguin.webp" alt="" /><h2>{meiner?.name}</h2><span style={{ color: meiner?.farbe }}>BroTanks</span></div>
          {sicht.partie && <TanksWertung key={`${sicht.partie.id}-${privat?.arti?.serie?.runde??1}`} partie={`${sicht.partie.id}-${privat?.arti?.serie?.runde??1}`} arti={privat?.arti??null} modus={sicht.partie.tanks?.modus??'einzel'} spielerzahl={sicht.spieler.length} bots={sicht.spieler.filter(s=>s.bot).length} stufe={sicht.spieler.find(s=>s.bot)?.bot??'mittel'}/>}
          {verbunden && sicht.gastgeberDa && privat?.arti ? <ZielController key={`ziel-${sicht.abschnitt}`} arti={privat.arti} senden={eingabeSenden} /> : <p className="bb-controllerpause" role="status">{!verbunden || !sicht.gastgeberDa ? 'Verbindung wird wiederhergestellt …' : 'Gleich geht es los.'}</p>}
        </section>}
        {sicht.phase === 'spiel' && rolle === 'spieler' && kegeln && <section className="br-panel br-eigener-controller">
          <div className="br-zeile br-controllername"><img src="/broremote/controller-pinguin.webp" alt="" /><h2>{meiner?.name}</h2><span style={{ color: meiner?.farbe }}>Pinguin-Kegeln</span></div>
          {verbunden && sicht.gastgeberDa && privat?.kegel ? <KegelController key={`kegel-${sicht.abschnitt}`} kegel={privat.kegel} senden={eingabeSenden} /> : <p className="bb-controllerpause" role="status">{!verbunden || !sicht.gastgeberDa ? 'Verbindung wird wiederhergestellt …' : 'Gleich geht es los.'}</p>}
        </section>}
        {sicht.phase === 'spiel' && rolle === 'spieler' && kart && <section className="br-panel br-eigener-controller">
          <div className="br-zeile br-controllername"><img src="/broremote/controller-pinguin.webp" alt="" /><h2>{meiner?.name}</h2><span style={{ color: meiner?.farbe }}>Pinguin-Kartrennen</span></div>
          {verbunden && sicht.gastgeberDa && privat?.kart ? <KartController key={`kart-${sicht.abschnitt}`} kart={privat.kart} senden={eingabeSenden} /> : <p className="bb-controllerpause" role="status">{!verbunden || !sicht.gastgeberDa ? 'Verbindung wird wiederhergestellt …' : 'Gleich geht es los.'}</p>}
        </section>}
        {sicht.phase === 'spiel' && rolle === 'spieler' && !tanks && !kegeln && !kart && <section className="br-panel br-eigener-controller">
          <div className="br-zeile br-controllername"><img src="/broremote/controller-pinguin.webp" alt="" /><h2>{meiner?.name}</h2><span style={{ color: meiner?.farbe }}>{MODI[sicht.partie?.modus ?? 'rennen'].name}</span></div>
          {privat?.bau && <div className="bb-controllerstand"><div><small>{privat.bau.phase === 'ende' ? 'ERGEBNIS' : `PLATZ ${privat.bau.platz}`}</small><h3>{privat.bau.phase === 'ende' ? privat.bau.gewonnen ? 'Gewonnen!' : 'Gut gebaut.' : `${privat.bau.hoehe.toFixed(1).replace('.', ',')} Meter`}</h3><p>{privat.leben !== undefined ? `${'♥'.repeat(Math.min(3, privat.leben))}${'♡'.repeat(Math.max(0, 3 - privat.leben))} · ` : ''}{sicht.partie?.modus === 'standfest' ? `${privat.bau.verbraucht} / 30 Teile` : `${privat.bau.gebaut ?? 0} verbaut · ∞ Nachschub`}</p></div><BauVorrat form={FORMEN[privat.bau.form] ?? 'quadrat'} item={privat.bau.item} itemIn={privat.bau.itemIn} ende={privat.bau.phase === 'ende' || privat.bau.fertig} /></div>}
          {(privat?.bau?.schwereWartet || privat?.bau?.eisWartet || privat?.bau?.steinWartet) && <p className="br-zauberwarnung" role="status"><BroIcon name={privat.bau.eisWartet ? 'eis' : privat.bau.steinWartet ? 'stein' : 'gewicht'} /> Nächstes Teil: {[privat.bau.schwereWartet && 'dreifaches Gewicht', privat.bau.eisWartet && 'Eisglätte', privat.bau.steinWartet && 'Steinsiegel'].filter(Boolean).join(' · ')}</p>}
          {privat?.bau?.zielCountdown && privat.bau.phase !== 'ende' ? <div className="bb-controllerziel" role="status">Turm halten <strong>{privat.bau.zielCountdown}</strong><small>Bis zum Sieg gibt es keine neuen Teile.</small></div> : null}
          {sicht.partie && <BauWertung key={sicht.partie.id} partie={sicht.partie.id} modus={sicht.partie.modus} name={meiner?.name ?? 'Du'} ergebnis={privat?.bau?.phase === 'ende' ? { modus: sicht.partie.modus, hoehe: privat.bau.hoehe, gebaut: privat.bau.gebaut ?? 0, verloren: privat.bau.verloren ?? 0, leben: privat.leben ?? 3, platz: privat.bau.platz, gewonnen: privat.bau.gewonnen, aufgegeben: privat.bau.aufgegeben ?? false, dauer: privat.bau.dauer ?? 0, spielerzahl: privat.bau.spielerzahl ?? Math.max(1, sicht.spieler.length) } : null} />}
          {privat?.bau && <div className="br-rundeninfo"><span><BroIcon name="pokal" /> Platz {privat.bau.platz}</span><span>Restzeit {Math.floor(privat.bau.restzeit / 60)}:{String(Math.max(0, Math.ceil(privat.bau.restzeit) % 60)).padStart(2, '0')}</span></div>}
          {verbunden && sicht.gastgeberDa && privat?.bau?.phase === 'spiel' && !privat.bau.fertig ? <Controller key={`bau-${sicht.abschnitt}`} layout="bauen" bau={privat.bau} gegner={sicht.spieler.filter(s => s.id !== spieler)} senden={eingabeSenden} /> : <p className="bb-controllerpause" role="status">{!verbunden || !sicht.gastgeberDa ? 'Verbindung wird wiederhergestellt …' : privat?.bau?.phase === 'countdown' ? `Bereit? ${privat.bau.countdown}` : privat?.bau?.phase === 'ende' ? 'Der Gastgeber kann eine Revanche vorbereiten.' : privat?.bau?.phase === 'pause' ? 'Das Spiel pausiert.' : privat?.bau?.fertig ? 'Schau den anderen beim Bauen zu.' : 'Gleich geht es los.'}</p>}
        </section>}
        {sicht.phase === 'test' && rolle === 'gastgeber' && <section className="br-panel">
          <div className="br-zeile"><h2>Verbindungstest</h2><span className="br-plakette">KEINE SPIELWERTUNG</span></div>
          <div className="br-modus"><button type="button" disabled={!verbunden} aria-pressed={sicht.layout === 'bauen'} onClick={() => senden({ art: 'layout', layout: 'bauen' })}>Bautasten</button><button type="button" disabled={!verbunden} aria-pressed={sicht.layout === 'auswahl'} onClick={() => senden({ art: 'layout', layout: 'auswahl' })}>Auswahl & Zahlen</button></div>
          <div className="br-testfelder">{sicht.spieler.map(s => { const p = test[s.id] ?? leer(); return <div className="br-testfeld" key={s.id} style={{ borderColor: s.farbe }}><strong>{s.name}</strong>
            {sicht.layout === 'bauen' ? <><div className="br-testflaeche"><div className="br-teststein" style={{ background: s.farbe, transform: `translate(${p.x * 45}px, ${p.y * 25}px) rotate(${p.winkel}deg)` }}>✦</div></div><span>Drehen: {p.winkel / 90} · Fallen: {p.gefallen}</span></> : <p>Auswahl: {p.wahl === undefined ? 'offen' : ['Stern', 'Blitz', 'Mond', 'Herz'][p.wahl]}<br />Zahl: {p.zahl ?? 'offen'}<br />{p.bestaetigt ? 'Bestätigt ✓' : 'Wartet auf Bestätigung'}</p>}
            <button type="button" className="br-link" disabled={!verbunden} onClick={() => senden({ art: 'privat', abschnitt: sicht.abschnitt, spieler: s.id, daten: { leben: 3, punkte: 42, hinweis: `Hallo ${s.name}! Diese Nachricht sieht nur dein Controller.`, inventar: ['Stern'], amZug: true } })}>Private Nachricht testen</button>
          </div>; })}</div>
          <button type="button" className="br-knopf br-sekundaer" disabled={!verbunden} onClick={() => senden({ art: 'lobby' })}>Zurück in die Lobby</button>
        </section>}
        {sicht.phase === 'test' && rolle === 'spieler' && <section className="br-panel br-eigener-controller"><div className="br-zeile"><h2>Dein Controller</h2><span style={{ color: meiner?.farbe }}>{meiner?.name}</span></div>
          {privat && <div className="br-privat"><small>NUR FÜR DICH</small><p>{privat.hinweis}</p><span>♥ {privat.leben ?? 0} · Punkte {privat.punkte ?? 0}{privat.amZug ? ' · Du bist dran' : ''}</span>{privat.inventar?.length ? <p>{privat.inventar.join(' · ')}</p> : null}</div>}
          {verbunden && sicht.gastgeberDa ? <Controller key={`${sicht.abschnitt}-${sicht.layout}`} layout={sicht.layout} senden={eingabeSenden} /> : <p>Warte auf die Verbindung zum Gastgeber.</p>}
        </section>}
        <button type="button" className="br-link br-verlassen" onClick={() => { if (!aktiv) schliessen(); else setFrage({ text: rolle === 'gastgeber' ? 'Lobby für alle beenden?' : 'Lobby verlassen?', bestaetigen: 'Verlassen', ausfuehren: schliessen }); }}>{rolle === 'gastgeber' ? 'Lobby beenden' : 'Lobby verlassen'}</button>
      </>}
      {frage && <BroDialog frage={frage} schliessen={() => setFrage(null)} />}
      {messung && <Messanzeige messung={messung} rolle={rolle} />}
    </div>
  </main>;
}

function Qr({ text }: { text: string }): React.JSX.Element | null {
  const matrix = useMemo(() => { try { return qrMatrix(text); } catch { return null; } }, [text]);
  if (!matrix) return <p>Bitte verwende den Einladungslink.</p>;
  const n = matrix.length;
  return <svg className="br-qr" viewBox={`0 0 ${n + 8} ${n + 8}`} role="img" aria-label="QR-Code zum Beitreten" shapeRendering="crispEdges"><rect width={n + 8} height={n + 8} fill="white" /><path fill="#101d38" d={matrix.flatMap((zeile, y) => zeile.flatMap((an, x) => an ? [`M${x + 4} ${y + 4}h1v1h-1z`] : [])).join('')} /></svg>;
}
