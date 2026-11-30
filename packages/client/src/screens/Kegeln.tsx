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
import { useTable } from '../useTable';
import { useRueckfrage } from './HbBlatt';
import type { BuehnenWurf } from '../minispiele/kegeln/Buehne';
import { FARBEN } from '../minispiele/kegeln/farben';
import { Zettel } from '../minispiele/kegeln/Zettel';
import '../minispiele/kegeln/kegeln.css';

const KegelnLokal = lazy(() => import('../minispiele/kegeln/Lokal').then((m) => ({ default: m.KegelnLokal })));
const Spielansicht = lazy(() => import('../minispiele/kegeln/Spielansicht').then((m) => ({ default: m.Spielansicht })));

function Laden() { return <main className="kg"><div className="kg-laden" role="status"><span className="kg-laden-kegel" aria-hidden="true" />Die Bahn wird geölt …</div></main>; }

export function Kegeln({ startTisch = null, onBack, kontoId, name }: { startTisch?: string | null; onBack: () => void; kontoId?: string; name?: string }): React.JSX.Element {
  const [tischId, setTischId] = useState(startTisch);
  const [lokal, setLokal] = useState(false);
  useEffect(() => { if (startTisch) setTischId(startTisch); }, [startTisch]);
  if (tischId) return <NetzPartie tableId={tischId} kontoId={kontoId} onBack={() => setTischId(null)} />;
  if (lokal) return <Suspense fallback={<Laden />}><KegelnLokal name={name ?? 'Du'} onBack={() => setLokal(false)} /></Suspense>;
  return <Menue onBack={onBack} onTisch={setTischId} onLokal={() => setLokal(true)} />;
}

function Menue({ onBack, onTisch, onLokal }: { onBack: () => void; onTisch: (id: string) => void; onLokal: () => void }) {
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [sitze, setSitze] = useState(2);
  const [lang, setLang] = useState<5 | 10>(10);
  const [code, setCode] = useState('');
  const sperre = useRef(false);
  const suche = useSchnellsuche('kegeln', onTisch);
  const aktion = async (f: () => Promise<string>) => {
    if (sperre.current) return; sperre.current = true; setBusy(true); setFehler(null);
    try { onTisch(await f()); } catch (e) { setFehler(e instanceof ApiError ? t(e.messageKey) : 'Der Tisch ließ sich nicht öffnen. Bitte versuche es erneut.'); }
    finally { sperre.current = false; setBusy(false); }
  };
  if (suche.suchstand) return <SuchWarten gameId="kegeln" stand={suche.suchstand} unter="Pinguin-Kegeln" onAbbrechen={suche.brichAb} />;
  return (
    <main className="kg kg-menue">
      <header className="kg-menue-kopf">
        <button className="kg-zurueck" onClick={onBack} aria-label="Zurück"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg></button>
        <div><small>STRIKE MIT PINGUINEN</small><h1>Pinguin-Kegeln</h1></div>
      </header>
      <div className="kg-held"><img src="/hub/banner-kegeln.webp" alt="Ein Pinguin mit Schiebermütze wirft eine Kugel auf zehn nervöse Pinguin-Kegel" /><span>10 KEGEL · STRIKE · SPARE · 1–8 SPIELER</span></div>
      {fehler && <p className="kg-fehler" role="alert">{fehler}</p>}
      {suche.fehler && <p className="kg-fehler" role="alert">{t(suche.fehler)}</p>}
      <button className="kg-gold" data-einstieg="quickplay" disabled={busy || suche.startet} onClick={() => void suche.starte(undefined)}>{t('einstieg.quickplay')}</button>
      <button className="kg-zweit" data-einstieg="lokal" onClick={onLokal}>An einem Gerät · allein oder weiterreichen</button>
      <section className="kg-karte">
        <h2>Mit Freunden online</h2>
        <div className="kg-wahl" role="group" aria-label="Länge">
          <button aria-pressed={lang === 5} onClick={() => setLang(5)}><b>Kurz</b><small>5 Durchgänge</small></button>
          <button aria-pressed={lang === 10} onClick={() => setLang(10)}><b>Klassisch</b><small>10 Durchgänge</small></button>
        </div>
        <div className="kg-wahl" role="group" aria-label="Spielerzahl" style={{ gridTemplateColumns: 'repeat(7, 1fr)' }}>
          {[2, 3, 4, 5, 6, 7, 8].map((n) => <button key={n} aria-pressed={sitze === n} onClick={() => setSitze(n)}><b>{n}</b></button>)}
        </div>
        <button className="kg-gold" disabled={busy} onClick={() => void aktion(async () => (await api.createTable({ gameId: 'kegeln', seats: sitze, rounds: 1, config: { durchgaenge: lang }, visibility: 'public' })).id)}>Tisch für {sitze} öffnen</button>
        <small>Ihr werft reihum. Freie Plätze kannst du am Tisch mit Bots füllen.</small>
        <form className="kg-code" onSubmit={(e) => { e.preventDefault(); void aktion(async () => { const c = code.trim().toUpperCase(); const v = await api.tischPerCode(c); if (v.gameId !== 'kegeln') throw new Error('Anderes Spiel'); const res = await api.beitretenPerCode(c); if (res.angefragt) throw new Error('Tisch wartet auf Zusage'); return res.tableId; }); }}>
          <input aria-label="Tischcode" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Tischcode" maxLength={10} autoCapitalize="characters" />
          <button className="kg-zweit" disabled={busy || code.trim().length < 4}>Beitreten</button>
        </form>
      </section>
      <a className="kg-karte" href="/broremote?spiel=kegeln" style={{ color: 'inherit', textDecoration: 'none' }}>
        <h2>BroRemote: Fernseher als Bahn</h2>
        <small>Die Halle läuft auf dem großen Bildschirm, alle werfen mit dem Handy.</small>
      </a>
      <details className="kg-karte">
        <summary><b>So spielst du</b></summary>
        <p>Zieh auf der unteren Hälfte nach unten und lass los: Je weiter du ziehst, desto schneller die Kugel. Ziehst du nach links, rollt sie nach rechts. Die Punkte auf der Bahn zeigen, wohin sie läuft.</p>
        <p>Mit dem Drall-Regler biegt die Kugel auf dem trockenen hinteren Teil der Bahn ab. Am meisten fällt, wenn du knapp neben den vordersten Kegel in die „Tasche“ triffst.</p>
        <p>Gewertet wird wie beim Bowling: Strike (alle zehn mit dem ersten Wurf) zählt die nächsten zwei Würfe dazu, Spare (alle mit dem zweiten) den nächsten. Im letzten Durchgang gibt es dafür Zusatzwürfe.</p>
      </details>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Online-Tisch
// ---------------------------------------------------------------------------

function NetzPartie({ tableId, onBack, kontoId }: { tableId: string; onBack: () => void; kontoId?: string }) {
  // Das Protokoll kommt nur als Zuwachs (viewCursor) und wird je Nachricht
  // zusammengesetzt, nicht beim Zeichnen: Kommen zwei Nachrichten zwischen zwei
  // Renderläufen, sähe das Zeichnen nur die letzte, und ein Wurf fehlte.
  const protokoll = useRef<WurfEintrag[]>([]);
  const [, setStand] = useState(0);
  const neuVerbinden = useRef<(() => void) | null>(null);
  const beiSicht = useCallback((n: { view: Sicht }) => {
    const v = n.view, l = protokoll.current;
    if (v.abIndex > l.length) {
      // Loch im Protokoll: Neu verbinden holt die volle Sicht (join liefert immer ab 0).
      // Ohne das bliebe das Nachspielen auf dem fehlenden Eintrag stehen (codex-Befund).
      setTimeout(() => neuVerbinden.current?.(), 0);
      return;
    }
    for (let i = 0; i < v.protokoll.length; i++) l[v.abIndex + i] = v.protokoll[i]!;
    setStand((x) => x + 1);
  }, []);
  const netz = useTable<Sicht>(tableId, 'kegeln', undefined, beiSicht);
  neuVerbinden.current = netz.reconnect;
  const [code, setCode] = useState<string | null>(null);
  const [fragen, rueckfrage] = useRueckfrage();
  const [fehler, setFehler] = useState<string | null>(null);
  /** Index des nächsten Protokolleintrags, der noch nicht gezeigt wurde. */
  const [gespielt, setGespielt] = useState(-1);
  const [wurf, setWurf] = useState<BuehnenWurf | null>(null);
  /**
   * Der eigene Wurf, solange der Server ihn nicht bestätigt hat. Er wird sofort
   * gezeigt, rückt den Zeiger aber erst vor, wenn sein Protokolleintrag da ist:
   * Kommt stattdessen ein anderer Wurf (Bot-Vertretung nach der Zugzeit), wird
   * der nachgespielt; kommt nichts (abgelehnt, Nachricht verloren), darf man
   * nach kurzer Zeit erneut werfen.
   */
  const eigen = useRef<{ id: number; nr: number; eingabe: WurfEingabe; fertig: boolean } | null>(null);
  const zaehler = useRef(0);

  useEffect(() => { void api.tischMitCode(tableId).then((x) => setCode(x.table.joinCode)).catch(() => {}); }, [tableId]);

  const sicht = netz.view?.view ?? null;
  // Beim ersten Bild nichts nachspielen, was schon vorbei ist.
  useEffect(() => { if (sicht && gespielt < 0) setGespielt(sicht.wurfNr); }, [sicht, gespielt]);

  // Nächsten Wurf aus dem Protokoll abspielen (fremde, Bots, oder den bestätigten eigenen auflösen)
  useEffect(() => {
    if (!sicht || gespielt < 0 || wurf) return;
    const e = protokoll.current[gespielt];
    const ei = eigen.current;
    if (ei && !ei.fertig) return;
    if (!e) return;
    if (ei && ei.nr === gespielt) {
      eigen.current = null;
      if (gleicheEingabe(e.eingabe, ei.eingabe)) { setGespielt(gespielt + 1); return; }
    }
    setWurf({ id: ++zaehler.current, eingabe: e.eingabe, vorher: e.vorher, erzwungen: e.gefallen, ballFarbe: FARBEN[e.sitz % FARBEN.length]!, ersterWurf: e.frisch ?? e.vorher === 0x3ff });
  });

  // Eigener Wurf: Bestätigung übernehmen, sobald sie da ist (nur wenn es wirklich dieser Wurf war).
  useEffect(() => {
    const ei = eigen.current;
    if (!ei || !wurf || wurf.id !== ei.id || wurf.erzwungen != null) return;
    const best = protokoll.current[ei.nr];
    if (best && gleicheEingabe(best.eingabe, ei.eingabe)) setWurf({ ...wurf, erzwungen: best.gefallen });
  });

  // Abgelehnt oder verloren: Steht der Server nach 4 s noch vor diesem Wurf, darf man neu werfen.
  const wartet = eigen.current?.fertig ? eigen.current : null;
  useEffect(() => {
    if (!wartet) return;
    const t = setTimeout(() => {
      if (eigen.current === wartet && !protokoll.current[wartet.nr]) { eigen.current = null; setStand((x) => x + 1); }
    }, 4000);
    return () => clearTimeout(t);
  }, [wartet]);

  const werfen = useCallback((e: WurfEingabe) => {
    if (!sicht || sicht.amZug !== sicht.meinSitz || wurf || eigen.current) return;
    const id = ++zaehler.current;
    eigen.current = { id, nr: sicht.wurfNr, eingabe: e, fertig: false };
    netz.send({ art: 'wurf', eingabe: e, nr: sicht.wurfNr + 1 });
    setWurf({ id, eingabe: e, vorher: sicht.stehend, erzwungen: null, ballFarbe: FARBEN[(sicht.meinSitz ?? 0) % FARBEN.length]!, ersterWurf: sicht.frisch ?? sicht.stehend === 0x3ff });
  }, [sicht, wurf, netz]);

  const ende = useCallback((id: number) => {
    setWurf((w) => (w && w.id === id ? null : w));
    const ei = eigen.current;
    if (ei && ei.id === id) { ei.fertig = true; setStand((x) => x + 1); return; }
    setGespielt((g) => g + 1);
  }, []);

  const gehe = () => { void api.leaveTable(tableId).then(onBack).catch(() => setFehler('Der Tisch ließ sich nicht verlassen. Bitte prüfe die Verbindung.')); };
  const verlassen = () => {
    if (netz.view?.finished || netz.table?.status === 'waiting') { gehe(); return; }
    fragen({ titel: 'Den Tisch verlassen?', text: 'Dein Platz wird als verlassen gewertet. Die anderen kegeln ohne dich weiter.', ja: 'Tisch verlassen' }, gehe);
  };

  if (!sicht) {
    return (
      <main className="kg kg-menue">
        <header className="kg-menue-kopf"><button className="kg-zurueck" onClick={verlassen} aria-label="Zurück"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg></button><div><small>DEIN KEGELTISCH</small><h1>Pinguin-Kegeln</h1></div></header>
        {netz.table?.status === 'waiting' ? (
          <section className="kg-karte">
            <h2>Die Runde sammelt sich</h2>
            {code && <p>Tischcode: <b style={{ fontSize: 24, letterSpacing: '.12em', color: '#ffe27a' }}>{code}</b></p>}
            {netz.table.seats.map((s) => (
              <div key={s.seat} className="kg-warteplatz"><span className={s.accountId || s.isBot ? 'ist-da' : ''} /><b>{s.displayName ?? (s.isBot ? 'Kegel-Bot' : 'Freier Platz')}</b>
                {netz.table?.seats[0]?.accountId === kontoId && !s.accountId && <button onClick={() => (s.isBot ? netz.removeBot(s.seat) : netz.addBot(s.seat))}>{s.isBot ? 'Entfernen' : 'Mit Bot füllen'}</button>}
              </div>
            ))}
            {netz.table.seats[0]?.accountId === kontoId && <button className="kg-gold" disabled={!netz.connected} onClick={() => netz.startNow()}>Mit den Anwesenden starten</button>}
          </section>
        ) : <p role="status">{netz.error ?? 'Der Kegeltisch wird verbunden …'}</p>}
        {(fehler || netz.error) && <p className="kg-fehler" role="alert">{fehler ?? netz.error}</p>}
        <button className="kg-zweit" onClick={netz.reconnect}>Neu verbinden</button>
        {rueckfrage}
      </main>
    );
  }

  const namen = netz.table?.seats.map((s) => s.displayName ?? (s.isBot ? 'Kegel-Bot' : `Spieler ${s.seat + 1}`)) ?? Array.from({ length: sicht.sitze }, (_, i) => `Spieler ${i + 1}`);
  // Solange noch Würfe nachzuspielen sind, zeigt die Bahn den Stand davor.
  const offen = gespielt >= 0 && gespielt < sicht.wurfNr;
  const naechster = protokoll.current[gespielt];
  const stehend = offen && naechster ? naechster.vorher : sicht.stehend;
  const dran = offen && naechster ? naechster.sitz : sicht.amZug;
  const ichDarf = !offen && !wurf && !eigen.current && netz.connected && sicht.amZug !== null && sicht.amZug === sicht.meinSitz;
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
  return (
    <Suspense fallback={<Laden />}>
      <Spielansicht
        lage={{ namen, farben: FARBEN, boegen, durchgaenge: sicht.regeln.durchgaenge, amZug: dran, stehend, fertig: sicht.fertig && !offen, ichDarf,
          hinweis: !netz.connected ? 'Verbindung wird wiederhergestellt …' : null }}
        wurf={wurf}
        onWerfen={werfen}
        onWurfEnde={ende}
        onBack={verlassen}
        schluss={
          <>
            {sicht.fertig && !offen && !wurf && (
              <div className="kg-ergebnis" role="dialog" aria-label="Ergebnis">
                <small>SPIEL VORBEI</small>
                <h2>{sieger.length !== 1 ? 'Unentschieden!' : sieger[0]!.sitz === sicht.meinSitz ? 'Du gewinnst!' : `${namen[sieger[0]!.sitz]} gewinnt!`}</h2>
                <ol>{rang.map((r) => <li key={r.sitz}><b>{r.platz}.</b><i style={{ background: FARBEN[r.sitz % FARBEN.length] }} />{namen[r.sitz]}{r.verlassen ? ' (gegangen)' : ''}<strong>{r.punkte}</strong></li>)}</ol>
                <div className="kg-zettel-scroll"><Zettel namen={namen} farben={FARBEN} boegen={sicht.boegen} durchgaenge={sicht.regeln.durchgaenge} amZug={null} kompakt /></div>
                <button className="kg-gold" onClick={gehe}>Zurück</button>
              </div>
            )}
            {rueckfrage}
          </>
        }
      />
    </Suspense>
  );
}

function gleicheEingabe(a: WurfEingabe, b: WurfEingabe): boolean {
  return a.x === b.x && a.richtung === b.richtung && a.kraft === b.kraft && a.drall === b.drall;
}
