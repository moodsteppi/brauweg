import { TischVerbindet } from '../tisch/TischVerbindet';
/**
 * Pinguin-Kegeln: Einstieg und Online-Tisch (docs/KEGELN.md).
 *
 * Drei Wege: an einem Gerät (allein, gegen Bots, Handy weiterreichen),
 * online reihum über Quick-Play oder einen Freundestisch, und BroRemote mit
 * dem Fernseher als Bahn (Verweis auf /broremote?spiel=kegeln).
 *
 * Online wirft man selbst sofort sichtbar und schickt nur die Eingabe; der
 * Server rechnet denselben Wurf nach (Rapier ist bitgleich) und liefert das
 * Ergebnis im Protokoll zurück. Würfe der anderen und der Bots spielt die
 * Bühne aus diesem Protokoll nach, einer nach dem anderen.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { WurfEingabe } from '@brauweg/game-kegeln/bahn';
import type { Sicht, WurfEintrag } from '@brauweg/game-kegeln/partie';
import { anzahl, bogen, type Bogen } from '@brauweg/game-kegeln/wertung';
import { api, ApiError } from '../api';
import { SuchWarten } from '../spielarten/SpielartKarten';
import { useSchnellsuche } from '../spielarten/useSchnellsuche';
import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { useTable } from '../useTable';
import { useRueckfrage } from './HbBlatt';
import './hub-neu.css';
import type { BuehnenWurf } from '../minispiele/kegeln/Buehne';
import { faelltWeg, faelltWegAmEnde, holtAuf } from '../minispiele/kegeln/aufholen';
import { FARBEN } from '../minispiele/kegeln/farben';
import { Endstand } from '../minispiele/kegeln/Endstand';
import { mitFett } from '../minispiele/kegeln/fett';
import '../minispiele/kegeln/kegeln.css';

const KegelnLokal = lazy(() => import('../minispiele/kegeln/Lokal').then((m) => ({ default: m.KegelnLokal })));
const Spielansicht = lazy(() => import('../minispiele/kegeln/Spielansicht').then((m) => ({ default: m.Spielansicht })));

function Laden() { return <main className="kg"><div className="kg-laden" role="status"><span className="kg-laden-kegel" aria-hidden="true" />{t('kegeln.laden')}</div></main>; }

export function Kegeln({ startTisch = null, onBack, kontoId, name }: { startTisch?: string | null; onBack: () => void; kontoId?: string; name?: string }): React.JSX.Element {
  const [tischId, setTischId] = useState(startTisch);
  const [lokal, setLokal] = useState(false);
  useEffect(() => { if (startTisch) setTischId(startTisch); }, [startTisch]);
  // Jeder Wechsel zählt hoch: Eine verspätete „Nochmal“-Antwort nach Zurück wird verworfen (codex-Befund).
  const wechsel = useRef(0);
  const nochmalLaeuft = useRef(false);
  const geheZu = (id: string | null) => { wechsel.current++; setTischId(id); };
  // „Nochmal“ nach einer Runde allein: Der Endstand bleibt stehen, bis der nächste Ein-Personen-Tisch da ist.
  const nochmal = async (durchgaenge: 5 | 10): Promise<boolean> => {
    if (nochmalLaeuft.current) return false;
    nochmalLaeuft.current = true;
    const vorher = wechsel.current;
    try {
      const t = await api.createTable({ gameId: 'kegeln', seats: 1, rounds: 1, config: { durchgaenge }, visibility: 'on_request' });
      if (wechsel.current !== vorher) { void api.leaveTable(t.id).catch(() => {}); return false; }
      geheZu(t.id);
      return true;
    } catch { return false; } finally { nochmalLaeuft.current = false; }
  };
  if (tischId) return <NetzPartie key={tischId} tableId={tischId} kontoId={kontoId} onBack={() => { wechsel.current++; onBack(); }} onNochmal={nochmal} />;
  if (lokal) return <Suspense fallback={<Laden />}><KegelnLokal name={name} onBack={() => setLokal(false)} /></Suspense>;
  return <Menue onBack={onBack} onTisch={geheZu} onLokal={() => setLokal(true)} />;
}

function Menue({ onBack, onTisch, onLokal }: { onBack: () => void; onTisch: (id: string) => void; onLokal: () => void }) {
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [sitze, setSitze] = useState(2);
  const [lang, setLang] = useState<5 | 10>(5);
  const [code, setCode] = useState('');
  const [best, setBest] = useState<{ kurz?: number; klassisch?: number }>({});
  const sperre = useRef(false);
  const lebt = useRef(true);
  useEffect(() => { lebt.current = true; return () => { lebt.current = false; }; }, []);
  const suche = useSchnellsuche('kegeln', onTisch);
  const gesperrt = busy || suche.startet;
  // Bestleistung am Konto (Tabelle bestleistung, gemeldet vom Modul am Ende eines Tischs).
  useEffect(() => {
    void api.eigeneBestleistungen('kegeln').then((l) => setBest({
      kurz: l.find((e) => e.inhaltId === 'kurz')?.wert, klassisch: l.find((e) => e.inhaltId === 'klassisch')?.wert,
    })).catch(() => {});
  }, []);
  const aktion = async (f: () => Promise<string>) => {
    if (sperre.current) return; sperre.current = true; setBusy(true); setFehler(null);
    try {
      const id = await f();
      // Inzwischen weg (an einem Gerät, Zurück): den Tisch nicht stehen lassen.
      if (!lebt.current) { void api.leaveTable(id).catch(() => {}); return; }
      onTisch(id);
    } catch (e) { setFehler(e instanceof ApiError ? t(e.messageKey) : t('tisch.online.fehlerOeffnen')); }
    finally { sperre.current = false; if (lebt.current) setBusy(false); }
  };
  const tisch = (n: number) => void aktion(async () => (await api.createTable({ gameId: 'kegeln', seats: n, rounds: 1, config: { durchgaenge: lang }, visibility: n === 1 ? 'on_request' : 'public' })).id);
  if (suche.suchstand) return <SuchWarten gameId="kegeln" stand={suche.suchstand} unter={t('game.kegeln')} onAbbrechen={suche.brichAb} />;
  const bestText = best.kurz === undefined && best.klassisch === undefined ? null
    : [best.kurz !== undefined ? tf('kegeln.best.kurz', { n: best.kurz }) : null, best.klassisch !== undefined ? tf('kegeln.best.klassisch', { n: best.klassisch }) : null].filter(Boolean).join(' · ');
  return (
    <main className="kg kg-menue">
      <header className="kg-menue-kopf">
        <button className="kg-zurueck" onClick={onBack} aria-label={t('tisch.zurueck')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg></button>
        <div><small>{t('kegeln.unter')}</small><h1>{t('game.kegeln')}</h1></div>
      </header>
      <div className="kg-held">
        <img src="/hub/banner-kegeln.webp" alt={t('kegeln.bild')} />
        <span>{t('kegeln.eckdaten')}</span>
        {bestText && <strong className="kg-best" aria-label={tf('kegeln.best.vorlesen', { best: bestText })}><i aria-hidden="true">🏆</i>{bestText}</strong>}
      </div>
      {fehler && <p className="kg-fehler" role="alert">{fehler}</p>}
      {suche.fehler && <p className="kg-fehler" role="alert">{t(suche.fehler)}</p>}
      <div className="kg-wahl kg-laenge" role="group" aria-label={t('kegeln.laenge')}>
        <button aria-pressed={lang === 5} onClick={() => setLang(5)}><b>{t('kegeln.kurz')}</b><small>{t('kegeln.kurz.text')}</small></button>
        <button aria-pressed={lang === 10} onClick={() => setLang(10)}><b>{t('kegeln.klassisch')}</b><small>{t('kegeln.klassisch.text')}</small></button>
      </div>
      <button className="kg-gold" data-einstieg="quickplay" disabled={gesperrt} onClick={() => void suche.starte(lang === 5 ? { durchgaenge: 5, variante: 'kurz' } : { durchgaenge: 10, variante: 'klassisch' })}>{t('einstieg.quickplay')}</button>
      <div className="kg-zeile kg-zwei">
        <button className="kg-zweit" data-einstieg="allein" disabled={gesperrt} onClick={() => tisch(1)}><b>{t('kegeln.allein')}</b><small>{t('kegeln.allein.text')}</small></button>
        <button className="kg-zweit" data-einstieg="lokal" disabled={gesperrt} onClick={onLokal}><b>{t('kegeln.lokal')}</b><small>{t('kegeln.lokal.text')}</small></button>
      </div>
      <section className="kg-karte">
        <h2>{t('kegeln.freunde')}</h2>
        <div className="kg-wahl kg-spielerzahl" role="group" aria-label={t('tisch.online.spielerzahl')} style={{ gridTemplateColumns: 'repeat(7, 1fr)' }}>
          {[2, 3, 4, 5, 6, 7, 8].map((n) => <button key={n} aria-pressed={sitze === n} onClick={() => setSitze(n)}><b>{n}</b></button>)}
        </div>
        <button className="kg-gold" disabled={gesperrt} onClick={() => tisch(sitze)}>{tf('tisch.online.tischFuer', { n: sitze })}</button>
        <small>{t('kegeln.freunde.text')}</small>
        <form className="kg-code" onSubmit={(e) => { e.preventDefault(); void aktion(async () => { const c = code.trim().toUpperCase(); const v = await api.tischPerCode(c); if (v.gameId !== 'kegeln') throw new Error('Anderes Spiel'); const res = await api.beitretenPerCode(c); if (res.angefragt) throw new Error('Tisch wartet auf Zusage'); return res.tableId; }); }}>
          <input aria-label={t('tisch.online.tischcode')} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder={t('tisch.online.tischcode')} maxLength={10} autoCapitalize="characters" />
          <button className="kg-zweit" disabled={gesperrt || code.trim().length < 4}>{t('tisch.online.beitreten')}</button>
        </form>
      </section>
      <a className="kg-karte kg-karte-bro" href="/broremote?spiel=kegeln" style={{ color: 'inherit', textDecoration: 'none' }}>
        <h2>{t('kegeln.broremote')}</h2>
        <small>{t('kegeln.broremote.text')}</small>
      </a>
      <Anleitung />
    </main>
  );
}

/** Die Spielanleitung: kurz, mit kleinen Bildern statt Fließtext. */
export function Anleitung({ offen = false }: { offen?: boolean }) {
  return (
    <details className="kg-karte kg-anleitung" open={offen}>
      <summary><b>{t('kegeln.anleitung')}</b></summary>
      <ol>
        <li><i aria-hidden="true">👆</i><span>{mitFett(t('kegeln.anleitung.wischen'))}</span></li>
        <li><i aria-hidden="true">🌀</i><span>{mitFett(t('kegeln.anleitung.drall'))}</span></li>
        <li><i aria-hidden="true">🎯</i><span>{mitFett(t('kegeln.anleitung.tasche'))}</span></li>
        <li><i aria-hidden="true">✖️</i><span>{mitFett(t('kegeln.anleitung.strike'))}</span></li>
        <li><i aria-hidden="true">⏩</i><span>{mitFett(t('kegeln.anleitung.vorspulen'))}</span></li>
      </ol>
    </details>
  );
}

// ---------------------------------------------------------------------------
// Online-Tisch
// ---------------------------------------------------------------------------

function NetzPartie({ tableId, onBack, kontoId, onNochmal }: { tableId: string; onBack: () => void; kontoId?: string; onNochmal?: (durchgaenge: 5 | 10) => Promise<boolean> }) {
  // Das Protokoll kommt nur als Zuwachs (viewCursor) und wird je Nachricht
  // zusammengesetzt, nicht beim Zeichnen: Kommen zwei Nachrichten zwischen zwei
  // Renderläufen, sähe das Zeichnen nur die letzte, und ein Wurf fehlte.
  const protokoll = useRef<WurfEintrag[]>([]);
  const [, setStand] = useState(0);
  const auffrischen = useCallback(() => setStand((x) => x + 1), []);
  const neuVerbinden = useRef<(() => void) | null>(null);
  const [luecke, setLuecke] = useState(false);
  const lueckeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Neu verbinden läuft, bis eine volle Sicht (ab 0) kommt: nicht für jede weitere Lückenmeldung erneut. */
  const wiederherstellen = useRef(false);
  useEffect(() => () => { if (lueckeTimer.current) clearTimeout(lueckeTimer.current); }, []);
  const beiSicht = useCallback((n: { view: Sicht }) => {
    const v = n.view, l = protokoll.current;
    if (v.abIndex > l.length) {
      // Loch im Protokoll: einmal neu verbinden; der Beitritt liefert immer die volle Sicht ab 0.
      setLuecke(true);
      if (!wiederherstellen.current) {
        wiederherstellen.current = true;
        lueckeTimer.current = setTimeout(() => { lueckeTimer.current = null; neuVerbinden.current?.(); }, 0);
      }
      return;
    }
    // Eine volle Sicht ersetzt den Puffer (das Protokoll ist nur angehängt, also gleichwertig).
    if (v.abIndex === 0) { l.length = 0; wiederherstellen.current = false; }
    for (let i = 0; i < v.protokoll.length; i++) l[v.abIndex + i] = v.protokoll[i]!;
    if (l.length === v.wurfNr && !wiederherstellen.current) setLuecke(false);
    auffrischen();
  }, [auffrischen]);
  const netz = useTable<Sicht>(tableId, 'kegeln', undefined, beiSicht);
  neuVerbinden.current = netz.reconnect;
  const [code, setCode] = useState<string | null>(null);
  const [fragen, rueckfrage] = useRueckfrage();
  const [fehler, setFehler] = useState<string | null>(null);
  /** Index des nächsten Protokolleintrags, der noch nicht gezeigt wurde. Rückt nur über `ende` vor. */
  const [gespielt, setGespielt] = useState(-1);
  const [wurf, setWurf] = useState<BuehnenWurf | null>(null);
  /** Was die Bühne gerade zeigt: ein Eintrag aus dem Protokoll oder der eigene, noch unbestätigte Wurf. */
  const aktiv = useRef<{ id: number; nr: number; eigen: boolean } | null>(null);
  /**
   * Der eigene Wurf bis zur Bestätigung. Er wird sofort gezeigt und an seiner
   * Anfrage-ID im Protokoll wiedererkannt (nicht an den vier Zahlen: Ein Bot
   * oder zweites Gerät könnte gleich werfen). Kommt ein anderer Eintrag für
   * dieselbe Nummer (Bot-Vertretung), wird der nachgespielt; kommt nichts
   * (abgelehnt, verloren), darf man nach 4 s erneut werfen.
   */
  const eigen = useRef<{ id: number; nr: number; anfrage: string; fertig: boolean } | null>(null);
  const zaehler = useRef(0);

  useEffect(() => { void api.tischMitCode(tableId).then((x) => setCode(x.table.joinCode)).catch(() => {}); }, [tableId]);
  // Bestleistung vor der Runde: Am Ende zeigt der Bildschirm, ob sie fiel (der Server verbucht sie selbst).
  // Als Zustand, nicht als Ref: Kommt die Antwort nach dem letzten Bild, muss der Endstand neu zeichnen (codex-Befund).
  const [bestVorher, setBestVorher] = useState<Record<string, number> | null>(null);
  useEffect(() => { void api.eigeneBestleistungen('kegeln').then((l) => setBestVorher(Object.fromEntries(l.map((e) => [e.inhaltId, e.wert])))).catch(() => {}); }, []);
  // Nur wer die Runde hier laufen sah, bekommt den Hinweis: Bei einem schon fertigen Tisch ist die Bestleistung längst verbucht.
  const sahLaufend = useRef(false);
  const [nochmalStand, setNochmalStand] = useState<'bereit' | 'laeuft' | 'fehler'>('bereit');

  const sicht = netz.view?.view ?? null;
  // Beim ersten Bild nichts nachspielen, was schon vorbei ist.
  useEffect(() => { if (sicht && gespielt < 0) setGespielt(sicht.wurfNr); }, [sicht, gespielt]);

  // Ein Schritt für beides: den eigenen Wurf auflösen und sonst den nächsten Eintrag abspielen.
  // Getrennt liefen zwei Effekte im selben Durchlauf, und der bestätigte eigene Wurf
  // wurde ein zweites Mal abgespielt (codex-Befund, Durchgang 3).
  useEffect(() => {
    if (!sicht || gespielt < 0) return;
    const ei = eigen.current;
    if (ei) {
      if (gespielt > ei.nr) { eigen.current = null; auffrischen(); return; }
      const e = protokoll.current[ei.nr];
      if (!e) return;
      const meiner = e.anfrage === ei.anfrage;
      if (meiner && wurf && aktiv.current?.id === ei.id && wurf.erzwungen == null) { setWurf({ ...wurf, erzwungen: e.gefallen }); return; }
      if (!ei.fertig) return;
      eigen.current = null;
      // Meiner: schon gezeigt, Eintrag verbrauchen (und in diesem Schritt nichts weiter starten).
      if (meiner) { setGespielt((g) => (g === ei.nr ? g + 1 : g)); return; }
      // Fremd (Bot-Vertretung): Der Zeiger bleibt, der Eintrag wird gleich unten abgespielt.
    }
    if (wurf || aktiv.current) return;
    // Das Protokoll ist schon weiter als diese Sicht, wenn eine Nachricht zwischen Zeichnen und
    // Nachlauf eintrifft. Dann auf das nächste Zeichnen warten, sonst stimmt die Zahl unten nicht.
    const offen = sicht.wurfNr - gespielt;
    if (offen <= 0) return;
    // Nach langer Abwesenheit reicht die eigene Zugzeit nicht für alle ausstehenden Würfe (aufholen.ts).
    const frist = sicht.meinSitz !== null && sicht.amZug === sicht.meinSitz ? netz.view?.turnDeadline ?? null : null;
    const andere = sicht.meinSitz === null ? sicht.sitze : sicht.sitze - 1;
    const weg = sicht.fertig ? faelltWegAmEnde(offen, andere) : frist === null ? 0 : faelltWeg(offen, frist - Date.now());
    if (weg > 0) { setGespielt((g) => (g === gespielt ? g + weg : g)); return; }
    const e = protokoll.current[gespielt];
    if (!e) return;
    const id = ++zaehler.current;
    aktiv.current = { id, nr: gespielt, eigen: false };
    if (import.meta.env.DEV) console.debug('kegeln:abspielen', gespielt, e.sitz, e.anfrage ?? (e.bot ? 'bot' : '-'));
    setWurf({ id, eingabe: e.eingabe, vorher: e.vorher, erzwungen: e.gefallen, ballFarbe: FARBEN[e.sitz % FARBEN.length]!, ersterWurf: e.frisch ?? e.vorher === 0x3ff });
  });

  // Abgelehnt oder verloren: Kommt 4 s nach dem Ende kein Eintrag, darf man neu werfen.
  const wartet = eigen.current?.fertig ? eigen.current : null;
  useEffect(() => {
    if (!wartet) return;
    const t = setTimeout(() => {
      if (eigen.current === wartet && !protokoll.current[wartet.nr]) { eigen.current = null; auffrischen(); }
    }, 4000);
    return () => clearTimeout(t);
  }, [wartet, auffrischen]);

  // Geworfen wird nur, wenn Puffer, Zeiger und Sicht genau übereinstimmen (codex-Befund).
  const bereitZuWerfen = !!sicht && !luecke && !wurf && !eigen.current && netz.connected && sicht.amZug !== null && sicht.amZug === sicht.meinSitz
    && gespielt === sicht.wurfNr && protokoll.current.length === sicht.wurfNr;

  const werfen = useCallback((e: WurfEingabe) => {
    // Zusätzlich die Refs: Zwei Aufrufe vor dem nächsten Render dürfen nicht beide senden.
    if (!sicht || !bereitZuWerfen || eigen.current || aktiv.current || protokoll.current.length !== sicht.wurfNr) return;
    const id = ++zaehler.current;
    const anfrage = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    eigen.current = { id, nr: sicht.wurfNr, anfrage, fertig: false };
    if (import.meta.env.DEV) console.debug('kegeln:eigener-wurf', sicht.wurfNr, anfrage);
    aktiv.current = { id, nr: sicht.wurfNr, eigen: true };
    netz.send({ art: 'wurf', eingabe: e, nr: sicht.wurfNr + 1, anfrage });
    setWurf({ id, eingabe: e, vorher: sicht.stehend, erzwungen: null, ballFarbe: FARBEN[(sicht.meinSitz ?? 0) % FARBEN.length]!, ersterWurf: sicht.frisch ?? sicht.stehend === 0x3ff });
  }, [sicht, bereitZuWerfen, netz]);

  // Ein Abschluss zählt nur für den Wurf, der gerade läuft, und genau einmal.
  const ende = useCallback((id: number) => {
    const a = aktiv.current;
    if (!a || a.id !== id) return;
    aktiv.current = null;
    setWurf(null);
    if (a.eigen) {
      if (eigen.current?.id === id) eigen.current.fertig = true;
      auffrischen();
      return;
    }
    setGespielt((g) => (g === a.nr ? g + 1 : g));
  }, [auffrischen]);

  const gehe = () => { void api.leaveTable(tableId).then(onBack).catch(() => setFehler(t('kegeln.fehler.verlassen'))); };
  const verlassen = () => {
    if (netz.view?.finished || netz.table?.status === 'waiting') { gehe(); return; }
    // Mitten in der Partie nach dem Ja sofort zurück, wie am Endstand: Scheitert das Verlassen an der
    // Leitung, übernimmt am Tisch ein Bot — hängen bleiben wäre schlimmer (Robin, 05.12.2026).
    fragen({ titel: t('kegeln.verlassen'), text: t('kegeln.verlassen.text'), ja: t('tisch.online.verlassen'), gefahr: true }, () => { void api.leaveTable(tableId).catch(() => {}); onBack(); });
  };
  // Die Rückfrage ist ein Hub-Blatt und nur unter `.hb`/`.spe` gestaltet. Das Kegeln hat keins von beiden,
  // ohne diese Ebene hing das Blatt ungestaltet unter der Bahn — der Zurück-Knopf tat scheinbar nichts.
  const rueckfrageEbene = rueckfrage && <div className="spe kg-rueckfrage">{rueckfrage}</div>;

  if (!sicht) {
    if (netz.table?.status !== 'waiting') {
      return <><TischVerbindet fehler={fehler ?? netz.error} erneut={netz.reconnect} zurueck={verlassen} />{rueckfrageEbene}</>;
    }
    return (
      <main className="kg kg-menue">
        <header className="kg-menue-kopf"><button className="kg-zurueck" onClick={verlassen} aria-label={t('tisch.zurueck')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg></button><div><small>{t('kegeln.deinTisch')}</small><h1>{t('game.kegeln')}</h1></div></header>
        <section className="kg-karte">
            <h2>{t('tisch.online.sammelt')}</h2>
            {code && <p>{t('tisch.online.tischcode')}: <b style={{ fontSize: 24, letterSpacing: '.12em', color: '#ffe27a' }}>{code}</b></p>}
            {netz.table.seats.map((s) => (
              <div key={s.seat} className="kg-warteplatz"><span className={s.accountId || s.isBot ? 'ist-da' : ''} /><b>{s.displayName ?? (s.isBot ? t('kegeln.bot') : t('tisch.online.freierPlatz'))}</b>
                {netz.table?.seats[0]?.accountId === kontoId && !s.accountId && <button onClick={() => (s.isBot ? netz.removeBot(s.seat) : netz.addBot(s.seat))}>{s.isBot ? t('tisch.online.entfernen') : t('tisch.online.mitBot')}</button>}
              </div>
            ))}
            {netz.table.seats[0]?.accountId === kontoId && <button className="kg-gold" disabled={!netz.connected} onClick={() => netz.startNow()}>{t('tisch.online.starten')}</button>}
          </section>
        {(fehler || netz.error) && <p className="kg-fehler" role="alert">{fehler ?? netz.error}</p>}
        <button className="kg-zweit" onClick={netz.reconnect}>{t('tisch.verbindung.neu')}</button>
        {rueckfrageEbene}
      </main>
    );
  }

  // Bots ohne Namen werden durchgezählt („Bot 1", „Bot 2" — wie in den anderen Spielen, #546):
  // Vier Schilder mit „Kegel-Bot" sagten nicht, wer wer ist.
  const namenlos = netz.table?.seats.filter((s) => s.isBot && !s.displayName).map((s) => s.seat) ?? [];
  const namen = netz.table?.seats.map((s) => s.displayName ?? (s.isBot ? tf('tisch.botNummer', { nummer: namenlos.indexOf(s.seat) + 1 }) : tf('tisch.online.spieler', { n: s.seat + 1 }))) ?? Array.from({ length: sicht.sitze }, (_, i) => tf('tisch.online.spieler', { n: i + 1 }));
  // Solange noch Würfe nachzuspielen sind, zeigt die Bahn den Stand davor.
  const offen = gespielt >= 0 && gespielt < sicht.wurfNr;
  const naechster = protokoll.current[gespielt];
  const stehend = offen && naechster ? naechster.vorher : sicht.stehend;
  const dran = offen && naechster ? naechster.sitz : sicht.amZug;
  const ichDarf = bereitZuWerfen;
  // Die Zugzeit läuft am Server, auch wenn hier noch viele Würfe ausstehen. Der eigene bleibt in normalem Tempo.
  const aufholen = offen && !eigen.current && holtAuf(sicht.wurfNr - gespielt);
  const gleichIch = offen && !sicht.fertig && sicht.meinSitz !== null && sicht.amZug === sicht.meinSitz && !eigen.current
    ? netz.view?.turnDeadline ?? null : null;
  // Während nachgespielt wird, zeigt der Kopf den Stand VOR dem laufenden Wurf (kein Vorgriff auf das Ergebnis).
  let boegen: readonly Bogen[] = sicht.boegen;
  if (offen && protokoll.current.length >= gespielt && protokoll.current.slice(0, gespielt).every(Boolean)) {
    try {
      const bisher = protokoll.current.slice(0, gespielt);
      boegen = Array.from({ length: sicht.sitze }, (_, s) => bogen(bisher.filter((e) => e.sitz === s).map((e) => anzahl(e.gefallen)), sicht.regeln.durchgaenge));
    } catch { boegen = sicht.boegen; }
  }
  // Rangliste aus der Sicht (dieselbe Regel wie am Server: Gleichstand teilt, wer ging steht hinten).
  const rang = (sicht.rangliste ?? []).slice().sort((a, b) => a.platz - b.platz || a.sitz - b.sitz);
  const sieger = rang.filter((r) => r.platz === 1 && !r.verlassen);
  const meinePunkte = sicht.meinSitz !== null ? sicht.boegen[sicht.meinSitz]?.gesamt ?? 0 : 0;
  if (!sicht.fertig) sahLaufend.current = true;
  const altBest = bestVorher?.[sicht.regeln.durchgaenge === 5 ? 'kurz' : 'klassisch'];
  const neueBest = sicht.fertig && sicht.meinSitz !== null && !sicht.verlassen.includes(sicht.meinSitz) && sahLaufend.current && bestVorher !== null && meinePunkte > 0 && (altBest === undefined || meinePunkte > altBest);
  return (
    <Suspense fallback={<Laden />}>
      <Spielansicht
        lage={{ namen, farben: FARBEN, boegen, durchgaenge: sicht.regeln.durchgaenge, amZug: dran, stehend, fertig: sicht.fertig && !offen, ichDarf,
          hinweis: !netz.connected ? t('kegeln.verbindung') : luecke ? t('kegeln.standLaedt') : null,
          bilder: netz.table?.seats.map((s) => s.avatarUrl) ?? [], ich: sicht.meinSitz,
          // Die Frist gilt dem Sitz, den der Server am Zug sieht — während noch nachgespielt wird, nicht zeigen.
          frist: offen || sicht.fertig ? null : netz.view?.turnDeadline ?? null, aufholen, gleichIch }}
        kopfZusatz={!netz.connected || luecke ? <button className="kg-zurueck" onClick={netz.reconnect} aria-label={t('tisch.verbindung.neu')} title={t('tisch.verbindung.neu')}>↻</button> : null}
        wurf={wurf}
        onWerfen={werfen}
        onWurfEnde={ende}
        ergebnisVomServer
        onBack={verlassen}
        schluss={
          <>
            {sicht.fertig && !offen && !wurf && (
              <Endstand
                titel={sicht.sitze === 1 ? tn('kegeln.ende.punkte', sicht.boegen[0]!.gesamt) : sieger.length === 0 ? t('kegeln.ende.vorbei') : sieger.length > 1 ? t('kegeln.ende.unentschieden') : sieger[0]!.sitz === sicht.meinSitz ? t('kegeln.ende.du') : tf('kegeln.ende.andere', { name: namen[sieger[0]!.sitz] ?? '' })}
                untertitel={sicht.sitze === 1 ? (sicht.regeln.durchgaenge === 5 ? t('kegeln.ende.kurz') : t('kegeln.ende.klassisch')) : undefined}
                hinweis={nochmalStand === 'fehler' ? t('kegeln.fehler.neuerTisch') : neueBest ? t('kegeln.ende.neueBest') : null}
                feiern={neueBest || (sieger.length === 1 && sieger[0]!.sitz === sicht.meinSitz)}
                plaetze={rang.map((r) => ({ sitz: r.sitz, name: namen[r.sitz] ?? '', farbe: FARBEN[r.sitz % FARBEN.length]!, punkte: r.punkte, platz: r.platz, verlassen: r.verlassen }))}
                boegen={sicht.boegen} durchgaenge={sicht.regeln.durchgaenge} namen={namen} farben={FARBEN}
                kinder={<>
                  {sicht.sitze === 1 && onNochmal && <button className="kg-gold" disabled={nochmalStand === 'laeuft'} onClick={() => {
                    setNochmalStand('laeuft');
                    void api.leaveTable(tableId).catch(() => {});
                    void onNochmal(sicht.regeln.durchgaenge).then((ok) => setNochmalStand(ok ? 'bereit' : 'fehler'));
                  }}>{nochmalStand === 'laeuft' ? t('kegeln.moment') : t('kegeln.nochmal')}</button>}
                  {/* Am Ende ist der Tisch schon zu, Verlassen kann scheitern: trotzdem zurück (Robin, 30.11.2026). */}
                  <button className={sicht.sitze === 1 ? 'kg-zweit' : 'kg-gold'} onClick={() => { void api.leaveTable(tableId).catch(() => {}); onBack(); }}>{t('tisch.zurueck')}</button>
                </>}
              />
            )}
            {rueckfrageEbene}
          </>
        }
      />
    </Suspense>
  );
}

function gleicheEingabe(a: WurfEingabe, b: WurfEingabe): boolean {
  return a.x === b.x && a.richtung === b.richtung && a.kraft === b.kraft && a.drall === b.drall;
}
