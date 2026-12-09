/**
 * Pinguin-Kartrennen: Einstieg und Online-Rennen (docs/KART-PLAN.md, Schnitt 6).
 *
 * Drei Wege: Quick-Play (Vierertisch, Bots füllen auf), allein gegen Bots
 * (ohne Server, dieselbe Probe wie `/probe/kart`) und ein Freundestisch für
 * 2–8 mit Tischcode.
 *
 * Online fährt jedes Gerät sein eigenes Kart und funkt seinen Stand
 * dreißigmal je Sekunde über das Gateway (`minispiele/kart/funk.ts`); die
 * Bots fährt das Gerät mit dem kleinsten menschlichen Sitz. Das Modul
 * `game-kart` verwahrt nur Start, Zielzeiten und den Endstand. Gestartet wird,
 * sobald alle „Bereit" getippt haben — das Tippen ist zugleich die Geste, die
 * iOS für den Ton und das Querformat verlangt.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';

import { api, ApiError } from '../api';
import { t } from '../i18n';
import { figurVonSkin } from '../spind/skin';
import { SuchWarten } from '../spielarten/SpielartKarten';
import { useSchnellsuche } from '../spielarten/useSchnellsuche';
import { TischVerbindet } from '../tisch/TischVerbindet';
import type { KartechoMessage, KartfunkMessage } from '../protocol';
import { useTable } from '../useTable';
import { Funk } from '../minispiele/kart/funk';
import { Netzanzeige, netzAnzeigeAn } from '../minispiele/kart/Netzanzeige';
import { klangWecken } from '../minispiele/kart/klang';
import { onlineRennen, plaetze, type Rennen, teileSetzen } from '../minispiele/kart/rennen';
import { wahlLaden, wahlPruefen } from '../minispiele/kart/baukasten';
import { Cupwertung } from '../minispiele/kart/Cupwertung';
import { spielartBild } from '../spielarten/bilder';
import { spielartName } from '../spielarten/SpielartKarten';
import { Ergebnisliste, type Ergebniszeile, type Lenkart, lenkartLaden, Lenkwahl, querFesthalten, Rennbild, Tipps, zeilenAusRennen } from '../minispiele/kart/Rennbild';
import { KART_FARBEN, type KartSicht } from '../minispiele/kart/sicht';
import { baueStrecke } from '../minispiele/kart/strecke';
import { BURGHOF_RING, STRECKEN } from '../minispiele/kart/strecken';
import { streckeAus } from '../minispiele/kart/streckewunsch';
import { kartVorladen } from '../minispiele/kart/vorladen';
import stil from '../minispiele/kart/kart.module.css';

const ProbeKart = lazy(() => import('../minispiele/kart/ProbeKart').then((m) => ({ default: m.ProbeKart })));
const Zeitfahren = lazy(() => import('../minispiele/kart/Zeitfahren').then((m) => ({ default: m.Zeitfahren })));

const BANNER = '/hub/banner-kart.webp';

/** Der Hintergrund für Menü und Warteraum: das Banner, abgedunkelt, damit das Blatt davor lesbar bleibt. */
function Huelle({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className={stil.seite} style={{ background: `linear-gradient(rgba(10, 24, 40, 0.35), rgba(10, 24, 40, 0.55)), url(${BANNER}) center / cover, #4f9fe3` }}>
      {children}
    </div>
  );
}

function Laden(): React.JSX.Element {
  return (
    <Huelle>
      <div className={stil.blatt}>
        <p className={stil.oben}>Pinguin-Kartrennen</p>
        <h1>Die Strecke wird gestreut …</h1>
      </div>
    </Huelle>
  );
}

export function Kartrennen({ startTisch = null, onBack, kontoId }: { startTisch?: string | null; onBack: () => void; kontoId?: string }): React.JSX.Element {
  const [tischId, setTischId] = useState(startTisch);
  const [allein, setAllein] = useState(false);
  const [zeitfahren, setZeitfahren] = useState(false);
  useEffect(() => {
    if (startTisch) setTischId(startTisch);
  }, [startTisch]);
  if (tischId) return <NetzRennen key={tischId} tableId={tischId} kontoId={kontoId} onBack={onBack} />;
  if (allein)
    return (
      <Suspense fallback={<Laden />}>
        <ProbeKart onZurueck={() => setAllein(false)} />
      </Suspense>
    );
  if (zeitfahren)
    return (
      <Suspense fallback={<Laden />}>
        <Zeitfahren onZurueck={() => setZeitfahren(false)} />
      </Suspense>
    );
  return <Menue onBack={onBack} onTisch={setTischId} onAllein={() => setAllein(true)} onZeitfahren={() => setZeitfahren(true)} />;
}

function Menue({ onBack, onTisch, onAllein, onZeitfahren }: { onBack: () => void; onTisch: (id: string) => void; onAllein: () => void; onZeitfahren: () => void }): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [sitze, setSitze] = useState(4);
  const [code, setCode] = useState('');
  const sperre = useRef(false);
  const lebt = useRef(true);
  useEffect(() => {
    lebt.current = true;
    return () => {
      lebt.current = false;
    };
  }, []);
  const suche = useSchnellsuche('kart', onTisch);
  const gesperrt = busy || suche.startet;
  // Solange gesucht wird, die Strecke des Suchfensters vorladen (vorladen.ts) — am Wert, nicht am Stand, der jede Sekunde neu kommt.
  const sucht = suche.suchstand !== null;
  const suchStrecke = streckeAus(suche.suchstand?.config);
  useEffect(() => {
    if (sucht) kartVorladen(suchStrecke);
  }, [sucht, suchStrecke]);
  const aktion = async (f: () => Promise<string>): Promise<void> => {
    if (sperre.current) return;
    sperre.current = true;
    setBusy(true);
    setFehler(null);
    try {
      const id = await f();
      // Inzwischen weg (Zurück): den Tisch nicht stehen lassen.
      if (!lebt.current) {
        void api.leaveTable(id).catch(() => undefined);
        return;
      }
      onTisch(id);
    } catch (e) {
      setFehler(e instanceof ApiError ? t(e.messageKey) : 'Der Tisch ließ sich nicht öffnen. Bitte versuche es erneut.');
    } finally {
      sperre.current = false;
      if (lebt.current) setBusy(false);
    }
  };
  // Kein config: Der Regelsatz kommt aus dem Modul (CLAUDE.md, „Was das Modul weiß, schreibt der Client nicht ab").
  const tisch = (n: number): void => void aktion(async () => (await api.createTable({ gameId: 'kart', seats: n, rounds: 1, visibility: 'public' })).id);
  if (suche.suchstand) return <SuchWarten gameId="kart" stand={suche.suchstand} unter="Pinguin-Kartrennen" onAbbrechen={suche.brichAb} />;
  return (
    <Huelle>
      <div className={stil.blatt}>
        <p className={stil.oben}>Burghof-Ring oder Wolkeninsel · 3 Runden · 1–8 Fahrer</p>
        <h1>Pinguin-Kartrennen</h1>
        {fehler && (
          <p className={stil.fehler} role="alert">
            {fehler}
          </p>
        )}
        {suche.fehler && (
          <p className={stil.fehler} role="alert">
            {t(suche.fehler)}
          </p>
        )}
        <button type="button" className={stil.los} data-einstieg="quickplay" disabled={gesperrt} onClick={() => void suche.starte(undefined)}>
          {t('einstieg.quickplay')}
        </button>
        <div className={stil.menue}>
          <button type="button" data-einstieg="allein" disabled={gesperrt} onClick={onAllein}>
            Allein gegen Bots
            <small>Kalle, Fiete und Ida warten schon</small>
          </button>
          <button type="button" data-einstieg="zeitfahren" disabled={gesperrt} onClick={onZeitfahren}>
            Zeitfahren
            <small>Allein gegen die Uhr — deine Bestzeit fährt als Geist mit</small>
          </button>
          <button type="button" disabled={gesperrt} onClick={() => tisch(sitze)}>
            Tisch für {sitze} öffnen
            <small>Freunde kommen mit dem Tischcode dazu, freie Plätze füllen Bots</small>
          </button>
        </div>
        <div className={stil.wahl} role="group" aria-label="Fahrerzahl" style={{ gridTemplateColumns: 'repeat(7, 1fr)' }}>
          {[2, 3, 4, 5, 6, 7, 8].map((n) => (
            <button key={n} type="button" data-an={sitze === n ? '' : undefined} aria-pressed={sitze === n} onClick={() => setSitze(n)}>
              {n}
            </button>
          ))}
        </div>
        <form
          className={stil.code}
          style={{ marginTop: 10 }}
          onSubmit={(e) => {
            e.preventDefault();
            void aktion(async () => {
              const c = code.trim().toUpperCase();
              const v = await api.tischPerCode(c);
              if (v.gameId !== 'kart') throw new Error('Anderes Spiel');
              const res = await api.beitretenPerCode(c);
              if (res.angefragt) throw new Error('Tisch wartet auf Zusage');
              return res.tableId;
            });
          }}
        >
          <input aria-label="Tischcode" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Tischcode" maxLength={10} autoCapitalize="characters" />
          <button type="submit" disabled={gesperrt || code.trim().length < 4}>
            Beitreten
          </button>
        </form>
        <button type="button" className={stil.zurueck} onClick={onBack}>
          Zurück
        </button>
      </div>
    </Huelle>
  );
}

// ---------------------------------------------------------------------------
// Online-Rennen
// ---------------------------------------------------------------------------

/** Namen je Sitz: Bots ohne Namen werden durchgezählt („Bot 1", „Bot 2" — wie in den anderen Spielen, #546). */
function namenAus(seats: readonly { seat: number; displayName: string | null; isBot: boolean }[], anzahl: number): string[] {
  const namenlos = seats.filter((s) => s.isBot && !s.displayName).map((s) => s.seat);
  return Array.from({ length: anzahl }, (_, i) => {
    const s = seats.find((x) => x.seat === i);
    return s?.displayName ?? (s?.isBot ? `Bot ${namenlos.indexOf(i) + 1}` : `Fahrer ${i + 1}`);
  });
}

function NetzRennen({ tableId, onBack, kontoId }: { tableId: string; onBack: () => void; kontoId?: string }): React.JSX.Element {
  const rennen = useRef<Rennen | null>(null);
  const funk = useRef<Funk | null>(null);
  // Funk kommt dreißigmal je Sekunde und Gerät: an der Bühne vorbei direkt in den Netzanschluss, nie über setState.
  const beiFunk = useCallback((n: KartfunkMessage) => {
    const r = rennen.current;
    if (r) funk.current?.empfange(r, n.seat, n.zeit, n.d, n.e, n.l);
  }, []);
  const beiEcho = useCallback((n: KartechoMessage) => funk.current?.echo(n.echo), []);
  const netz = useTable<KartSicht>(tableId, 'kart', undefined, undefined, undefined, undefined, beiFunk, beiEcho);
  const netzRef = useRef(netz);
  netzRef.current = netz;
  const [code, setCode] = useState<string | null>(null);
  const [lenkart, setLenkart] = useState<Lenkart>(lenkartLaden);
  // Im Cup fährt derselbe Tisch mehrere Rennen. Was nur für ein Rennen gilt (bereit, Bühne steht, im Ziel),
  // merkt sich darum die Rennnummer, für die es gesetzt wurde — mit dem nächsten Rennen ist es von selbst aus.
  const [bereitNr, setBereitNr] = useState(-1);
  /** Steht die Bühne? Vorher bleibt „Bereit!“ gesperrt. */
  const [geladenNr, setGeladenNr] = useState(-1);
  const [zielNr, setZielNr] = useState(-1);
  /** Ist der Start-Kameraflug dieses Rennens gelandet? Vorher steht kein Startblatt im Bild. */
  const [flugNr, setFlugNr] = useState(-1);
  const [gehen, setGehen] = useState(false);
  const [, setStand] = useState(0);
  const gebautFuer = useRef(-1);
  const blattSeit = useRef(Date.now());

  useEffect(() => {
    void api
      .tischMitCode(tableId)
      .then((x) => setCode(x.table.joinCode))
      .catch(() => undefined);
  }, [tableId]);
  // Nur in der Entwicklung: das Rennen zum Nachsehen im Browser, wie in der Probe.
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { kartRennen?: () => Rennen | null }).kartRennen = () => rennen.current;
  }, []);

  const sicht = netz.view?.view ?? null;
  const ich = netz.view?.seat ?? null;
  const seats = netz.table?.seats ?? [];
  const nr = sicht?.cup?.nr ?? 0;
  const bereit = bereitNr === nr;
  const geladen = geladenNr === nr;
  const imZiel = zielNr === nr;

  // Cup: Das nächste Rennen steht in der Sicht — das alte Rennen samt Funk weg, unten baut sich das neue.
  if (rennen.current && sicht && gebautFuer.current !== nr) {
    rennen.current = null;
    funk.current = null;
    blattSeit.current = Date.now();
  }

  // Das Rennen einmal aufbauen, sobald Sicht, eigener Sitz und Sitzliste da sind.
  if (!rennen.current && sicht && ich !== null && seats.length > 0) {
    const namen = namenAus(seats, sicht.sitze);
    // Die Strecke steht in der Sicht (Spielart oder Zufall des Moduls); unbekannt heißt: dieser Stand ist älter als das Modul.
    const strecke = baueStrecke({ ...(STRECKEN[sicht.strecke] ?? BURGHOF_RING), runden: sicht.runden });
    const r = onlineRennen(
      strecke,
      namen.map((name, i) => ({
        name,
        farbe: KART_FARBEN[i % KART_FARBEN.length]!,
        figur: figurVonSkin(seats.find((s) => s.seat === i)?.skin ?? null),
        bot: sicht.botSitze.includes(i),
      })),
      ich,
    );
    const f = new Funk(ich, {
      funke: (zeit, d, e, extra) => netzRef.current.sendeFunk(zeit, d, e, extra),
      melde: (a) => netzRef.current.send(a),
    });
    r.netz = f;
    rennen.current = r;
    funk.current = f;
    gebautFuer.current = nr;
  }
  // Was der Server weiß, bekommt der Funk bei jeder Sicht neu: wer Mensch ist, wer ging, wessen Ziel schon zählt.
  if (funk.current && sicht) {
    const f = funk.current;
    f.menschen = Array.from({ length: sicht.sitze }, (_, i) => i).filter((i) => !sicht.botSitze.includes(i));
    f.bots = new Set(sicht.botSitze);
    f.weg = new Set(sicht.ausstiege);
    f.bekannt = new Set(Object.keys(sicht.ziele).map(Number));
  }
  // Die Teilewahl der anderen kommt mit ihrem „bereit“ in der Sicht; bis Los wird sie ins wartende Rennen eingesetzt.
  if (rennen.current && sicht?.teile && !sicht.gestartet) {
    for (const [sitz, wahl] of Object.entries(sicht.teile)) teileSetzen(rennen.current, Number(sitz), wahlPruefen(wahl));
  }
  // Nach dem Wiederverbinden zählt, was der Server hat: War ich schon bereit, frage ich nicht noch einmal.
  const binBereit = bereit || (ich !== null && !!sicht?.bereit.includes(ich));

  // Startblatt: Auffüller sehen aus wie echte Fahrer (Robin, 07.12.: dort darf nicht „Bot“ stehen). Jeder
  // meldet sich darum nach seiner eigenen, festen Zeit „bereit“ — gestaffelt wie Menschen, nicht alle sofort.
  // Die Zeit hängt an Tisch und Sitz, damit sie bei jedem neuen Bild (und nach dem Wiederverbinden) gleich bleibt.
  const vorStart = !!sicht && !sicht.gestartet;
  useEffect(() => {
    if (!vorStart) return;
    const t = setInterval(() => setStand((x) => x + 1), 400);
    return () => clearInterval(t);
  }, [vorStart]);
  const botBereitNach = (sitz: number): number => {
    let h = 2166136261;
    for (const c of `${tableId}:${sitz}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return 1200 + ((h >>> 0) % 7000);
  };

  // Die Anzeige (Platz, Ergebnisliste) braucht ab und zu ein frisches Bild, auch ohne neue Sicht.
  useEffect(() => {
    if (!imZiel || sicht?.ausgang) return;
    const t = setInterval(() => setStand((x) => x + 1), 500);
    return () => clearInterval(t);
  }, [imZiel, sicht?.ausgang]);

  // Vorladen (vorladen.ts): Im Warteraum steht die Strecke noch nicht in der Sicht — dann wenigstens Kart, Fahrer
  // und Items. Im Cup die nächste Strecke, sobald man im Ziel ist oder die Zwischenwertung steht: Bis alle „Weiter“
  // getippt haben, ist sie da, und das nächste „Bereit!“ wartet nicht aufs Netz.
  const naechste = sicht?.cup && (imZiel || sicht.zwischen) ? (sicht.cup.strecken[sicht.cup.nr + 1] ?? null) : null;
  const warteraum = !sicht && netz.table?.status === 'waiting';
  useEffect(() => {
    if (warteraum) kartVorladen(null);
    else if (naechste) kartVorladen(naechste);
  }, [warteraum, naechste]);

  const verlassen = (): void => {
    void api.leaveTable(tableId).catch(() => undefined);
    onBack();
  };

  // Warteraum: Der Tisch füllt sich noch.
  if (!sicht) {
    if (netz.table?.status !== 'waiting') return <TischVerbindet fehler={netz.error} erneut={netz.reconnect} zurueck={verlassen} />;
    const leiter = netz.table.seats[0]?.accountId === kontoId;
    return (
      <Huelle>
        <div className={stil.blatt}>
          <p className={stil.oben}>Dein Kart-Tisch</p>
          <h1>Startaufstellung</h1>
          {code && (
            <p className={stil.klein}>
              Tischcode: <b style={{ fontSize: 22, letterSpacing: '.12em', color: '#ffe27a' }}>{code}</b>
            </p>
          )}
          <ul className={stil.warte}>
            {netz.table.seats.map((s) => (
              <li key={s.seat}>
                <span>{s.seat + 1}.</span>
                <b>{s.displayName ?? (s.isBot ? 'Bot' : 'Freier Platz')}</b>
                {leiter && !s.accountId ? (
                  <button type="button" className={stil.zurueck} style={{ margin: 0, minHeight: 30, width: 'auto', padding: '0 10px' }} onClick={() => (s.isBot ? netz.removeBot(s.seat) : netz.addBot(s.seat))}>
                    {s.isBot ? 'Entfernen' : 'Bot rein'}
                  </button>
                ) : (
                  <em>{s.accountId || s.isBot ? 'da' : '…'}</em>
                )}
              </li>
            ))}
          </ul>
          {leiter && (
            <button type="button" className={stil.los} disabled={!netz.connected} onClick={() => netz.startNow()}>
              Mit den Anwesenden starten
            </button>
          )}
          {netz.error && (
            <p className={stil.fehler} role="alert">
              {netz.error}
            </p>
          )}
          <button type="button" className={stil.zurueck} onClick={verlassen}>
            Tisch verlassen
          </button>
        </div>
      </Huelle>
    );
  }

  const r = rennen.current;
  if (!r || ich === null) return <TischVerbindet fehler={netz.error ?? (ich === null ? 'Du sitzt an diesem Tisch nicht mit.' : null)} erneut={netz.reconnect} zurueck={verlassen} />;

  const meldeBereit = (): void => {
    // Die Geste für Ton und Querformat (iOS lässt beides nur aus einem Tippen heraus zu).
    querFesthalten();
    klangWecken();
    setBereitNr(nr);
    const teile = wahlLaden();
    // Das eigene Kart sofort, nicht erst mit der nächsten Sicht.
    teileSetzen(r, ich, teile);
    netz.send({ art: 'bereit', teile });
  };

  const namen = r.fahrer.map((f) => f.name);
  const cup = sicht.cup;
  const cupName = cup ? spielartName('kart', `cup-${cup.name}`) : '';
  const cupBild = cup ? spielartBild('kart', `cup-${cup.name}`) : null;
  const streckenName = (id: string): string => (STRECKEN[id] ?? BURGHOF_RING).name;
  const endstand: Ergebniszeile[] | null = sicht.ausgang && !cup
    ? sicht.ausgang.folge.map((sitz, i) => {
        const f = r.fahrer[sitz]!;
        return { name: namen[sitz] ?? '', figur: f.figur, farbe: f.farbe, platz: i + 1, zeit: sicht.ziele[sitz]?.zeit ?? null, ich: sitz === ich };
      })
    : null;
  const meinPlatz = endstand ? (endstand.find((z) => z.ich)?.platz ?? r.fahrer.length) : (plaetze(r)[r.ich] ?? r.fahrer.length);
  const menschen = Array.from({ length: sicht.sitze }, (_, i) => i).filter((i) => !sicht.botSitze.includes(i) && !sicht.ausstiege.includes(i));

  return (
    <Rennbild rennen={rennen as React.RefObject<Rennen>} lauf={nr} laeuft={sicht.gestartet} zeigen={sicht.gestartet} lenkart={lenkart} online onZiel={() => setZielNr(nr)} onGeladen={() => setGeladenNr(nr)} vorspann={{ ober: cup ? `${cupName} · Rennen ${cup.nr + 1} von ${cup.strecken.length}` : 'Online-Rennen', bild: cupBild }} onVorspannEnde={() => setFlugNr(nr)}>
      {/* Netz-Anzeige (Ping, Funkalter, Zittern): nur auf staging, nie in der Produktion. */}
      {sicht.gestartet && netzAnzeigeAn() && <Netzanzeige funk={funk.current} namen={namen} />}
      {/* Verlassen mitten im Rennen: zweimal tippen, damit ein Daumen am Rand nicht das Rennen beendet. */}
      {sicht.gestartet && !endstand && !sicht.zwischen && !(cup && sicht.ausgang) && (
        <button
          type="button"
          className={stil.zurueck}
          style={{ position: 'absolute', left: '50%', bottom: 'max(10px, env(safe-area-inset-bottom))', transform: 'translateX(-50%)', width: 'auto', padding: '0 14px', minHeight: 32, background: 'rgba(0,0,0,0.35)' }}
          onClick={() => (gehen ? verlassen() : (setGehen(true), setTimeout(() => setGehen(false), 3000)))}
        >
          {gehen ? 'Wirklich verlassen?' : '✕'}
        </button>
      )}

      {!sicht.gestartet && flugNr === nr && (
        <div className={stil.blatt} data-unten="">
          {cup ? (
            <div className={stil.cupkopf}>
              {cupBild && <img src={cupBild} alt="" />}
              <p className={stil.oben}>
                {cupName} · Rennen {cup.nr + 1} von {cup.strecken.length} · {streckenName(sicht.strecke)}
              </p>
            </div>
          ) : (
            <p className={stil.oben}>Online · {streckenName(sicht.strecke)} · {sicht.runden} Runden</p>
          )}
          <h1>{binBereit ? 'Gleich geht’s los' : 'Bereit?'}</h1>
          <ul className={stil.warte}>
            {r.fahrer.map((f, i) => {
              const istBot = sicht.botSitze.includes(i);
              const da = istBot ? Date.now() - blattSeit.current > botBereitNach(i) : sicht.bereit.includes(i);
              return (
                <li key={i} data-ich={i === ich ? '' : undefined} data-bereit={da ? '' : undefined}>
                  <span style={{ width: 14, height: 14, borderRadius: '50%', background: f.farbe, justifySelf: 'center' }} />
                  <b>{f.name}</b>
                  <em>{da ? 'bereit' : 'wartet …'}</em>
                </li>
              );
            })}
          </ul>
          {!binBereit && <Lenkwahl lenkart={lenkart} onWahl={setLenkart} />}
          {!binBereit && <Tipps />}
          {binBereit ? (
            <p className={stil.klein}>
              Warte auf {menschen.filter((i) => !sicht.bereit.includes(i)).length || 'die Ampel'}
              {menschen.filter((i) => !sicht.bereit.includes(i)).length ? ' Fahrer …' : ' …'}
            </p>
          ) : (
            // Erst wenn die Bühne zeichnet: Wer vorher „bereit“ ist, startet das Rennen, das er noch nicht sieht.
            <button type="button" className={stil.los} disabled={!netz.connected || !geladen} onClick={meldeBereit}>
              {geladen ? 'Bereit!' : 'Lädt …'}
            </button>
          )}
          <button type="button" className={stil.zurueck} onClick={verlassen}>
            Tisch verlassen
          </button>
        </div>
      )}

      {cup && (sicht.zwischen || sicht.ausgang) ? (
        <div className={`${stil.blatt} ${stil.cupblatt}`}>
          <div className={stil.cupkopf}>
            {cupBild && <img src={cupBild} alt="" />}
            <p className={stil.oben}>
              {cupName} · {sicht.ausgang ? 'Endwertung' : `Nach Rennen ${cup.nr + 1} von ${cup.strecken.length}`}
            </p>
          </div>
          {sicht.ausgang ? (
            <h1>{sicht.ausgang.folge[0] === ich ? `${cupName} gewonnen!` : `Platz ${sicht.ausgang.folge.indexOf(ich) + 1}`}</h1>
          ) : (
            <h1>Zwischenwertung</h1>
          )}
          <Cupwertung cup={cup} fahrer={r.fahrer} ich={ich} weg={sicht.ausstiege} {...(sicht.ausgang ? { folge: sicht.ausgang.folge } : {})} />
          {sicht.ausgang ? (
            <button type="button" className={stil.los} onClick={verlassen}>
              Zurück
            </button>
          ) : (
            <>
              <p className={stil.klein}>Nächstes Rennen: {streckenName(cup.strecken[cup.nr + 1] ?? '')}</p>
              <button type="button" className={stil.los} disabled={sicht.weiter.includes(ich) || !netz.connected} onClick={() => netz.send({ art: 'weiter' })}>
                {sicht.weiter.includes(ich) ? 'Gleich geht’s weiter …' : 'Weiter'}
              </button>
              <button type="button" className={stil.zurueck} onClick={verlassen}>
                Cup verlassen
              </button>
            </>
          )}
        </div>
      ) : (imZiel || endstand) && (
        <div className={stil.blatt}>
          <p className={stil.oben}>{endstand ? 'Endstand' : 'Ziel! Die anderen fahren noch …'}</p>
          <h1>{meinPlatz === 1 ? 'Gewonnen!' : `Platz ${meinPlatz}`}</h1>
          <Ergebnisliste zeilen={endstand ?? zeilenAusRennen(r)} />
          <button type="button" className={stil.los} onClick={verlassen}>
            Zurück
          </button>
        </div>
      )}
    </Rennbild>
  );
}

export default Kartrennen;
