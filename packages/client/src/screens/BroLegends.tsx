/**
 * BroLegends: Einstieg und Online-Duell (Tom, 08.12.2026; docs/BROLEGENDS.md).
 *
 * Drei Wege: allein gegen den Bot (ohne Server), Gegner suchen (Quick-Play,
 * ein Bot springt ein, wenn niemand kommt) und ein Tisch für einen Freund
 * mit Tischcode.
 *
 * Online rechnet der Gastgeber die Welt — der kleinste menschliche Sitz —
 * und funkt sie fünfzehnmal je Sekunde (`minispiele/brolegends/funk.ts`);
 * der Gast bewegt nur seinen eigenen Pinguin. Das Modul `game-brolegends`
 * verwahrt Start und Ausgang.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { api, ApiError } from '../api';
import { t } from '../i18n';
import { figurVonSkin } from '../spind/skin';
import { SuchWarten } from '../spielarten/SpielartKarten';
import { useSchnellsuche } from '../spielarten/useSchnellsuche';
import { TischVerbindet } from '../tisch/TischVerbindet';
import type { KartfunkMessage } from '../protocol';
import { useTable } from '../useTable';
import { Allein, Endblatt, Regeln } from '../minispiele/brolegends/Allein';
import { Gast, Gastgeber } from '../minispiele/brolegends/funk';
import { type Botkopf, botSchritt, neuerBot } from '../minispiele/brolegends/kern/bot';
import { type Welt, erzeugeWelt, kaufe, lerne, schritt, wirke } from '../minispiele/brolegends/kern/welt';
import { klang, klangWecken } from '../minispiele/brolegends/klang';
import type { BroLegendsSicht } from '../minispiele/brolegends/sicht';
import { Spielbild, type Steuerung } from '../minispiele/brolegends/Spielbild';
import { TEAMFARBE } from '../minispiele/brolegends/zielhilfe';
import stil from '../minispiele/brolegends/brolegends.module.css';

function Huelle({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <div className={stil.huelle}>{children}</div>;
}

export function BroLegends({ startTisch = null, onBack, kontoId, name, figur }: { startTisch?: string | null; onBack: () => void; kontoId?: string; name?: string; figur?: string }): React.JSX.Element {
  const [tischId, setTischId] = useState(startTisch);
  const [allein, setAllein] = useState(false);
  useEffect(() => {
    if (startTisch) setTischId(startTisch);
  }, [startTisch]);
  if (tischId) return <NetzDuell key={tischId} tableId={tischId} kontoId={kontoId} onBack={onBack} />;
  if (allein) return <Allein {...(name ? { name } : {})} {...(figur ? { figur } : {})} onZurueck={() => setAllein(false)} />;
  return <Menue onBack={onBack} onTisch={setTischId} onAllein={() => setAllein(true)} />;
}

function Menue({ onBack, onTisch, onAllein }: { onBack: () => void; onTisch: (id: string) => void; onAllein: () => void }): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const sperre = useRef(false);
  const lebt = useRef(true);
  useEffect(() => {
    lebt.current = true;
    return () => {
      lebt.current = false;
    };
  }, []);
  const suche = useSchnellsuche('brolegends', onTisch);
  const gesperrt = busy || suche.startet;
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
  if (suche.suchstand) return <SuchWarten gameId="brolegends" stand={suche.suchstand} unter="BroLegends" onAbbrechen={suche.brichAb} />;
  return (
    <Huelle>
      <div className={stil.blatt}>
        <p className={stil.oben}>Pinguin gegen Pinguin · 2 Lanes · 5–8 Minuten</p>
        <h1>BroLegends</h1>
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
        <button
          type="button"
          className={stil.los}
          data-einstieg="allein"
          disabled={gesperrt}
          onClick={() => {
            klangWecken();
            onAllein();
          }}
        >
          Gegen den Bot
        </button>
        <button type="button" className={stil.zweit} data-einstieg="quickplay" disabled={gesperrt} onClick={() => void suche.starte(undefined)}>
          Gegner suchen
          <small>1 gegen 1 online — kommt niemand, springt ein Bot ein</small>
        </button>
        {/* Kein config: Der Regelsatz kommt aus dem Modul (CLAUDE.md, „Was das Modul weiß, schreibt der Client nicht ab"). */}
        <button type="button" className={stil.zweit} disabled={gesperrt} onClick={() => void aktion(async () => (await api.createTable({ gameId: 'brolegends', seats: 2, rounds: 1, visibility: 'public' })).id)}>
          Freund herausfordern
          <small>Du bekommst einen Tischcode zum Weitergeben</small>
        </button>
        <form
          className={stil.code}
          onSubmit={(e) => {
            e.preventDefault();
            void aktion(async () => {
              const c = code.trim().toUpperCase();
              const v = await api.tischPerCode(c);
              if (v.gameId !== 'brolegends') throw new Error('Anderes Spiel');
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
        <Regeln />
        <button type="button" className={stil.zurueck} onClick={onBack}>
          Zurück
        </button>
      </div>
    </Huelle>
  );
}

// ---------------------------------------------------------------------------
// Online-Duell
// ---------------------------------------------------------------------------

/** Was dieses Gerät im Duell ist: Gastgeber (rechnet die Welt) oder Gast (spiegelt sie). */
interface Rolle {
  welt: Welt;
  gastgeber: Gastgeber | null;
  gast: Gast | null;
  bots: { sitz: number; kopf: Botkopf }[];
  /** Sitz des Gastgebers — der Gast nimmt nur dessen Funk an. */
  vom: number;
}

function NetzDuell({ tableId, onBack, kontoId }: { tableId: string; onBack: () => void; kontoId?: string }): React.JSX.Element {
  const welt = useRef<Welt>(null as unknown as Welt);
  const rolle = useRef<Rolle | null>(null);
  // Funk kommt fünfzehnmal je Sekunde: an React vorbei direkt in die Welt, nie über setState.
  const beiFunk = useCallback((n: KartfunkMessage) => {
    const r = rolle.current;
    if (!r) return;
    if (r.gastgeber) r.gastgeber.empfange(r.welt, n.seat, n.d, n.e);
    else if (r.gast && n.seat === r.vom) r.gast.empfange(r.welt, n.d, n.e);
  }, []);
  const netz = useTable<BroLegendsSicht>(tableId, 'brolegends', undefined, undefined, undefined, undefined, beiFunk);
  const netzRef = useRef(netz);
  netzRef.current = netz;
  const [code, setCode] = useState<string | null>(null);
  const [bereit, setBereit] = useState(false);
  const [geladen, setGeladen] = useState(false);
  const [gehen, setGehen] = useState(false);
  const [, setStand] = useState(0);
  const gemeldet = useRef(false);
  const geklungen = useRef(false);

  useEffect(() => {
    void api
      .tischMitCode(tableId)
      .then((x) => setCode(x.table.joinCode))
      .catch(() => undefined);
  }, [tableId]);

  const sicht = netz.view?.view ?? null;
  const ich = netz.view?.seat ?? null;
  const seats = netz.table?.seats ?? [];

  // Die Welt einmal aufbauen, sobald Sicht, eigener Sitz und Sitzliste da sind.
  if (!rolle.current && sicht && ich !== null && seats.length > 0) {
    const menschen = [0, 1].filter((s) => !sicht.botSitze.includes(s));
    const vom = menschen[0] ?? 0;
    const binGastgeber = ich === vom;
    const anderer = 1 - ich;
    const namenlos = seats.filter((s) => s.isBot && !s.displayName).map((s) => s.seat);
    const angabe = (i: number): { name: string; figur: string; bot: boolean; fern: boolean } => {
      const s = seats.find((x) => x.seat === i);
      const bot = sicht.botSitze.includes(i);
      return {
        name: s?.displayName ?? (bot ? `Bot ${namenlos.indexOf(i) + 1}` : `Spieler ${i + 1}`),
        // Ein Bot ohne Skin bekäme sonst immer den Standard-Bro: Er nimmt den Rennfahrer, damit man die beiden unterscheidet.
        figur: s?.skin ? figurVonSkin(s.skin) : bot ? 'rennfahrer' : 'basis',
        bot,
        // Beim Gastgeber bewegt das Gerät des anderen Menschen dessen Pinguin.
        fern: binGastgeber && i !== ich && !bot,
      };
    };
    const w = erzeugeWelt(sicht.saat, [angabe(0), angabe(1)], sicht.killZiel);
    const anschluss = { funke: (zeit: number, d: readonly number[], e: readonly (readonly number[])[]) => netzRef.current.sendeFunk(zeit, d, e) };
    welt.current = w;
    rolle.current = {
      welt: w,
      vom,
      gastgeber: binGastgeber && !sicht.botSitze.includes(anderer) ? new Gastgeber(anderer, anschluss) : null,
      gast: binGastgeber ? null : new Gast(ich, anschluss),
      bots: binGastgeber ? sicht.botSitze.map((sitz) => ({ sitz, kopf: neuerBot(w) })) : [],
    };
    if (import.meta.env.DEV) (window as unknown as { broLegends?: () => Welt }).broLegends = () => welt.current;
  }

  const steuer = useMemo<Steuerung>(
    () => ({
      takt: (dt) => {
        const r = rolle.current;
        if (!r) return;
        const w = r.welt;
        if (r.gast) r.gast.takt(w, dt);
        else {
          r.gastgeber?.vorSchritt(w, dt);
          for (const b of r.bots) botSchritt(w, w.helden[b.sitz]!, b.kopf, dt);
          schritt(w, dt);
          r.gastgeber?.nachSchritt(w, dt);
        }
        // Das Ende meldet jedes Gerät, das es sieht; der Server nimmt die erste Meldung (game-brolegends).
        const aus = w.ausgang as Welt['ausgang'];
        if (aus && !gemeldet.current) {
          gemeldet.current = true;
          netzRef.current.send({ art: 'ende', sieger: aus.sieger, kills: [w.helden[0].kills, w.helden[1].kills], grund: aus.grund });
          setStand((x) => x + 1);
        }
      },
      wirke: (platz, ziel) => {
        const r = rolle.current;
        if (!r || ich === null) return;
        if (r.gast) r.gast.wirke(r.welt, platz, ziel);
        else wirke(r.welt, r.welt.helden[ich]!, platz, ziel);
      },
      lerne: (platz, option) => {
        const r = rolle.current;
        if (!r || ich === null) return;
        if (r.gast) r.gast.lerne(platz, option);
        else lerne(r.welt, r.welt.helden[ich]!, platz, option);
      },
      kaufe: (ware) => {
        const r = rolle.current;
        if (!r || ich === null) return;
        if (r.gast) r.gast.kaufe(ware);
        else kaufe(r.welt, r.welt.helden[ich]!, ware);
      },
    }),
    [ich],
  );

  const ausgang = sicht?.ausgang ?? null;
  useEffect(() => {
    if (!ausgang || geklungen.current || ich === null) return;
    geklungen.current = true;
    if (ausgang.sieger === ich) klang.sieg();
    else if (ausgang.sieger !== null) klang.niederlage();
  }, [ausgang, ich]);

  const verlassen = (): void => {
    void api.leaveTable(tableId).catch(() => undefined);
    onBack();
  };

  // Warteraum: Der Gegner fehlt noch.
  if (!sicht) {
    if (netz.table?.status !== 'waiting') return <TischVerbindet fehler={netz.error} erneut={netz.reconnect} zurueck={verlassen} />;
    const leiter = netz.table.seats[0]?.accountId === kontoId;
    return (
      <Huelle>
        <div className={stil.blatt}>
          <p className={stil.oben}>Dein Duell</p>
          <h1>Warte auf den Gegner</h1>
          {code && (
            <p className={stil.klein}>
              Tischcode: <b style={{ fontSize: 24, letterSpacing: '.12em', color: '#ffe27a' }}>{code}</b>
            </p>
          )}
          <ul className={stil.warte}>
            {netz.table.seats.map((s) => (
              <li key={s.seat}>
                <span style={{ width: 14, height: 14, borderRadius: '50%', background: TEAMFARBE[s.seat as 0 | 1] }} />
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
          {leiter && netz.table.seats.some((s) => s.isBot) && (
            <button type="button" className={stil.los} disabled={!netz.connected} onClick={() => netz.startNow()}>
              Gegen den Bot starten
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

  const r = rolle.current;
  if (!r || ich === null) return <TischVerbindet fehler={netz.error ?? (ich === null ? 'Du sitzt an diesem Tisch nicht mit.' : null)} erneut={netz.reconnect} zurueck={verlassen} />;

  const w = r.welt;
  const binBereit = bereit || sicht.bereit.includes(ich);
  const gegner = w.helden[1 - ich]!;
  const laeuft = sicht.gestartet && !ausgang;
  const grundText = (g: string): string => (g === 'nexus' ? 'Nexus zerstört' : g === 'kills' ? `${sicht.killZiel} Kills erreicht` : g === 'aufgabe' ? 'Der Gegner hat das Duell verlassen' : 'Zeit abgelaufen');

  return (
    <Spielbild welt={welt} ich={ich} laeuft={laeuft} steuer={steuer} onGeladen={() => setGeladen(true)}>
      {laeuft && (
        <button type="button" className={stil.raus} onClick={() => (gehen ? verlassen() : (setGehen(true), setTimeout(() => setGehen(false), 3000)))}>
          {gehen ? 'Wirklich aufgeben?' : '✕'}
        </button>
      )}
      {laeuft && r.gast && r.gast.spiegel.da && r.gast.stille > 4 && <p className={stil.fehler} style={{ position: 'absolute', top: '30%', left: 0, right: 0, textAlign: 'center' }}>Verbindung zum Gegner …</p>}

      {!sicht.gestartet && !ausgang && (
        <div className={stil.blatt} data-im-spiel="">
          <p className={stil.oben}>Online-Duell · bis {sicht.killZiel} Kills</p>
          <h1>{binBereit ? 'Gleich geht’s los' : `Gegen ${gegner.name}`}</h1>
          <ul className={stil.warte}>
            {w.helden.map((h) => {
              const da = h.bot || sicht.bereit.includes(h.sitz) || (h.sitz === ich && binBereit);
              return (
                <li key={h.sitz} data-bereit={da ? '' : undefined}>
                  <span style={{ width: 14, height: 14, borderRadius: '50%', background: TEAMFARBE[h.sitz as 0 | 1] }} />
                  <b>{h.name}</b>
                  <em>{da ? 'bereit' : 'wartet …'}</em>
                </li>
              );
            })}
          </ul>
          {!binBereit && <Regeln />}
          {binBereit ? (
            <p className={stil.klein}>Warte auf {gegner.name} …</p>
          ) : (
            // Erst wenn die Bühne zeichnet: Wer vorher „bereit“ ist, startet ein Duell, das er noch nicht sieht.
            <button
              type="button"
              className={stil.los}
              disabled={!netz.connected || !geladen}
              onClick={() => {
                // Die Geste, die iOS für den Ton verlangt.
                klangWecken();
                setBereit(true);
                netz.send({ art: 'bereit' });
              }}
            >
              {geladen ? 'Bereit!' : 'Lädt …'}
            </button>
          )}
          <button type="button" className={stil.zurueck} onClick={verlassen}>
            Tisch verlassen
          </button>
        </div>
      )}

      {ausgang && <Endblatt sieg={ausgang.sieger === null ? null : ausgang.sieger === ich} grund={grundText(ausgang.grund)} kills={[ausgang.grund === 'aufgabe' || ausgang.grund === 'frist' ? w.helden[ich]!.kills : (ausgang.kills[ich] ?? 0), ausgang.grund === 'aufgabe' || ausgang.grund === 'frist' ? gegner.kills : (ausgang.kills[1 - ich] ?? 0)]} onZurueck={verlassen} />}
    </Spielbild>
  );
}

export default BroLegends;
