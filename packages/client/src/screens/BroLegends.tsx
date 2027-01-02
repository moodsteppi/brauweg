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
 * verwahrt Start und Ausgang. Champions gibt es seit dem 14.12.2026 nicht
 * mehr: Die Fähigkeiten wählt jeder im Spiel (Draft, `kern/elemente.ts`).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { api, ApiError } from '../api';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { figurVonSkin } from '../spind/skin';
import { SuchWarten } from '../spielarten/SpielartKarten';
import { useSchnellsuche } from '../spielarten/useSchnellsuche';
import { TischVerbindet } from '../tisch/TischVerbindet';
import type { KartfunkMessage } from '../protocol';
import { AbbruchEnde, partieEnde } from '../tisch';
import { useTable } from '../useTable';
import { Allein } from '../minispiele/brolegends/Allein';
import { Endbild, Kunst, Ladebild, Logo } from '../minispiele/brolegends/Bildschirme';
import { Zeichen } from '../minispiele/brolegends/Zeichen';
import bs from '../minispiele/brolegends/bildschirme.module.css';
import { Elementvorschau } from '../minispiele/brolegends/Auswahl';
import { RegelwerkKnopf } from '../minispiele/brolegends/Regelwerk';
import { Gast, Gastgeber } from '../minispiele/brolegends/funk';
import { type Botkopf, botSchritt, neuerBot } from '../minispiele/brolegends/kern/bot';
import { type Welt, erzeugeWelt, kaufe, kaufePosten, lerne, nutze, stellePosten, schritt, teamKills, verkaufe, waehle, waehleAuto, wirke } from '../minispiele/brolegends/kern/welt';
import { klang, klangWecken } from '../minispiele/brolegends/klang';
import type { BroLegendsSicht } from '../minispiele/brolegends/sicht';
import { Spielbild, type Steuerung } from '../minispiele/brolegends/Spielbild';
import { TEAMFARBE } from '../minispiele/brolegends/zielhilfe';
import stil from '../minispiele/brolegends/brolegends.module.css';

/** Kills eines Teams aus der Meldung je Sitz. */
const summe = (kills: readonly number[], team: number): number => kills.reduce((s, k, sitz) => s + (sitz % 2 === team ? k : 0), 0);

function Huelle({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <div className={stil.huelle}>{children}</div>;
}

export function BroLegends({ startTisch = null, onBack, kontoId, name, figur }: { startTisch?: string | null; onBack: () => void; kontoId?: string; name?: string; figur?: string }): React.JSX.Element {
  const [tischId, setTischId] = useState(startTisch);
  const [allein, setAllein] = useState<null | 2 | 4>(null);
  useEffect(() => {
    if (startTisch) setTischId(startTisch);
  }, [startTisch]);
  if (tischId) return <NetzDuell key={tischId} tableId={tischId} kontoId={kontoId} onBack={onBack} />;
  if (allein) return <Allein {...(name ? { name } : {})} {...(figur ? { figur } : {})} zuViert={allein === 4} onZurueck={() => setAllein(null)} />;
  return <Menue onBack={onBack} onTisch={setTischId} onAllein={setAllein} />;
}

function Menue({ onBack, onTisch, onAllein }: { onBack: () => void; onTisch: (id: string) => void; onAllein: (sitze: 2 | 4) => void }): React.JSX.Element {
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
      setFehler(e instanceof ApiError ? t(e.messageKey) : t('tisch.online.fehlerOeffnen'));
    } finally {
      sperre.current = false;
      if (lebt.current) setBusy(false);
    }
  };
  if (suche.suchstand) return <SuchWarten gameId="brolegends" stand={suche.suchstand} unter={t('game.brolegends')} onAbbrechen={suche.brichAb} />;
  const allein = (sitze: 2 | 4): void => {
    klangWecken();
    onAllein(sitze);
  };
  // Startbild (Tom, 14.12.2026: „den Startscreen … ein bisschen netter"): großes Bild, goldener Schriftzug,
  // ein Hauptknopf für das schnelle Spiel, darunter die anderen Wege als Karten.
  return (
    <div className={bs.start}>
      <Kunst name="titel" />
      <div className={bs.startinhalt}>
        <Logo unter={t('brolegends.unter')} />
        <div className={bs.modi}>
          {(fehler || suche.fehler) && (
            <p className={bs.startfehler} role="alert">
              {fehler ?? t(suche.fehler!)}
            </p>
          )}
          <button type="button" className={bs.hauptmodus} data-einstieg="allein" disabled={gesperrt} onClick={() => allein(2)}>
            <Zeichen name="schwerter" />
            <b>{t('brolegends.allein')}</b>
            <small>{t('brolegends.allein.text')}</small>
          </button>
          <div className={bs.modusraster}>
            <button type="button" className={bs.modus} data-einstieg="quickplay" disabled={gesperrt} onClick={() => void suche.starte(undefined)}>
              <Zeichen name="auge" />
              <b>{t('brolegends.suchen')}</b>
              <small>{t('brolegends.suchen.text')}</small>
            </button>
            <button type="button" className={bs.modus} data-einstieg="allein-vier" disabled={gesperrt} onClick={() => allein(4)}>
              <Zeichen name="kraft" />
              <b>{t('brolegends.vier')}</b>
              <small>{t('brolegends.vier.text')}</small>
            </button>
            {/* Kein config: Der Regelsatz kommt aus dem Modul (CLAUDE.md, „Was das Modul weiß, schreibt der Client nicht ab"). */}
            <button type="button" className={bs.modus} disabled={gesperrt} onClick={() => void aktion(async () => (await api.createTable({ gameId: 'brolegends', seats: 2, rounds: 1, visibility: 'public' })).id)}>
              <Zeichen name="pokal" />
              <b>{t('brolegends.freund')}</b>
              <small>{t('brolegends.freund.text')}</small>
            </button>
            <button type="button" className={bs.modus} disabled={gesperrt} onClick={() => void aktion(async () => (await api.createTable({ gameId: 'brolegends', seats: 4, rounds: 1, visibility: 'public' })).id)}>
              <Zeichen name="herz" />
              <b>{t('brolegends.freunde')}</b>
              <small>{t('brolegends.freunde.text')}</small>
            </button>
          </div>
          {/* Tom, 19.12.2026: ein Regelwerk, bevor man in die Suche geht — alle Elemente, Fähigkeiten, Auto-Angriffe, der Händler. */}
          <RegelwerkKnopf />
        </div>
        <div className={bs.startunten}>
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
            <input aria-label={t('tisch.online.tischcode')} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder={t('tisch.online.tischcode')} maxLength={10} autoCapitalize="characters" />
            <button type="submit" disabled={gesperrt || code.trim().length < 4}>
              {t('tisch.online.beitreten')}
            </button>
          </form>
        </div>
      </div>
      <button type="button" className={bs.startzurueck} onClick={onBack} aria-label={t('tisch.zurueck')}>
        <Zeichen name="zurueck" /> {t('tisch.zurueck')}
      </button>
    </div>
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
  const ausstiegeRef = useRef<readonly number[]>([]);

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
    const sitze = Array.from({ length: sicht.sitze }, (_, i) => i);
    const menschen = sitze.filter((s) => !sicht.botSitze.includes(s));
    const vom = menschen[0] ?? 0;
    const binGastgeber = ich === vom;
    const gaeste = menschen.filter((s) => s !== ich);
    const namenlos = seats.filter((s) => s.isBot && !s.displayName).map((s) => s.seat);
    const angabe = (i: number): { name: string; figur: string; bot: boolean; fern: boolean } => {
      const s = seats.find((x) => x.seat === i);
      const bot = sicht.botSitze.includes(i);
      return {
        name: s?.displayName ?? (bot ? tf('tisch.botNummer', { nummer: namenlos.indexOf(i) + 1 }) : tf('tisch.online.spieler', { n: i + 1 })),
        // Ein Bot ohne Skin bekäme sonst immer den Standard-Bro: Er nimmt den Rennfahrer, damit man die beiden unterscheidet.
        figur: s?.skin ? figurVonSkin(s.skin) : bot ? 'rennfahrer' : 'basis',
        bot,
        // Beim Gastgeber bewegt das Gerät des anderen Menschen dessen Pinguin.
        fern: binGastgeber && i !== ich && !bot,
      };
    };
    const w = erzeugeWelt(sicht.saat, sitze.map(angabe), sicht.killZiel);
    const anschluss = { funke: (zeit: number, d: readonly number[], e: readonly (readonly number[])[]) => netzRef.current.sendeFunk(zeit, d, e) };
    welt.current = w;
    rolle.current = {
      welt: w,
      vom,
      gastgeber: binGastgeber && gaeste.length > 0 ? new Gastgeber(gaeste, anschluss) : null,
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
          // Wer im 2 gegen 2 geht, dessen Pinguin spielt ab da ein Bot weiter (game-brolegends, `ausstieg`).
          for (const sitz of ausstiegeRef.current) {
            const h = w.helden[sitz];
            if (!h || h.bot) continue;
            h.bot = true;
            h.fern = false;
            r.gastgeber?.entferne(sitz);
            r.bots.push({ sitz, kopf: neuerBot(w) });
          }
          for (const b of r.bots) botSchritt(w, w.helden[b.sitz]!, b.kopf, dt);
          schritt(w, dt);
          r.gastgeber?.nachSchritt(w, dt);
        }
        // Das Ende meldet jedes Gerät, das es sieht; der Server nimmt die erste Meldung (game-brolegends).
        const aus = w.ausgang as Welt['ausgang'];
        if (aus && !gemeldet.current) {
          gemeldet.current = true;
          netzRef.current.send({ art: 'ende', sieger: aus.sieger, kills: w.helden.map((h) => h.kills), grund: aus.grund });
          setStand((x) => x + 1);
        }
      },
      wirke: (platz, ziel) => {
        const r = rolle.current;
        if (!r || ich === null) return;
        if (r.gast) r.gast.wirke(r.welt, platz, ziel);
        else wirke(r.welt, r.welt.helden[ich]!, platz, ziel);
      },
      lerne: (platz) => {
        const r = rolle.current;
        if (!r || ich === null) return;
        if (r.gast) r.gast.lerne(platz);
        else lerne(r.welt, r.welt.helden[ich]!, platz);
      },
      waehle: (platz, id) => {
        const r = rolle.current;
        if (!r || ich === null) return;
        if (r.gast) r.gast.waehle(platz, id);
        else waehle(r.welt, r.welt.helden[ich]!, platz, id);
      },
      // Startwahl: der Auto-Angriff — beim Gast als Befehl an den Gastgeber, wie jede andere Eingabe.
      waehleAuto: (element) => {
        const r = rolle.current;
        if (!r || ich === null) return;
        if (r.gast) r.gast.waehleAuto(element);
        else waehleAuto(r.welt, r.welt.helden[ich]!, element);
      },
      kaufe: (nr) => {
        const r = rolle.current;
        if (!r || ich === null) return;
        if (r.gast) r.gast.kaufe(nr);
        else kaufe(r.welt, r.welt.helden[ich]!, nr);
      },
      verkaufe: (platz) => {
        const r = rolle.current;
        if (!r || ich === null) return;
        if (r.gast) r.gast.verkaufe(platz);
        else verkaufe(r.welt, r.welt.helden[ich]!, platz);
      },
      kaufePosten: () => {
        const r = rolle.current;
        if (!r || ich === null) return;
        if (r.gast) r.gast.kaufePosten();
        else kaufePosten(r.welt, r.welt.helden[ich]!);
      },
      stellePosten: (x, z) => {
        const r = rolle.current;
        if (!r || ich === null) return;
        if (r.gast) r.gast.stellePosten(x, z);
        else stellePosten(r.welt, r.welt.helden[ich]!, x, z);
      },
      nutze: (nr) => {
        const r = rolle.current;
        if (!r || ich === null) return;
        if (r.gast) r.gast.nutze(nr);
        else nutze(r.welt, r.welt.helden[ich]!, nr);
      },
    }),
    [ich],
  );

  const ausgang = sicht?.ausgang ?? null;
  ausstiegeRef.current = sicht?.ausstiege ?? [];
  useEffect(() => {
    if (!ausgang || geklungen.current || ich === null) return;
    geklungen.current = true;
    if (ausgang.sieger === ich % 2) klang.sieg();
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
          <p className={stil.oben}>{t('brolegends.deinDuell')}</p>
          <h1>{netz.table.seats.length > 2 ? t('brolegends.warteRunde') : t('brolegends.warteGegner')}</h1>
          {netz.table.seats.length > 2 && <p className={stil.klein}>{t('brolegends.teams')}</p>}
          {code && (
            <p className={stil.klein}>
              {t('tisch.online.tischcode')}: <b style={{ fontSize: 24, letterSpacing: '.12em', color: '#ffe27a' }}>{code}</b>
            </p>
          )}
          <ul className={stil.warte}>
            {netz.table.seats.map((s) => (
              <li key={s.seat}>
                <span style={{ width: 14, height: 14, borderRadius: '50%', background: TEAMFARBE[(s.seat % 2) as 0 | 1] }} />
                <b>{s.displayName ?? (s.isBot ? t('tisch.bot') : t('tisch.online.freierPlatz'))}</b>
                {leiter && !s.accountId ? (
                  <button type="button" className={stil.zurueck} style={{ margin: 0, minHeight: 30, width: 'auto', padding: '0 10px' }} onClick={() => (s.isBot ? netz.removeBot(s.seat) : netz.addBot(s.seat))}>
                    {s.isBot ? t('tisch.online.entfernen') : t('tisch.online.botRein')}
                  </button>
                ) : (
                  <em>{s.accountId || s.isBot ? t('tisch.online.da') : '…'}</em>
                )}
              </li>
            ))}
          </ul>
          {leiter && netz.table.seats.some((s) => s.isBot) && (
            <button type="button" className={stil.los} disabled={!netz.connected} onClick={() => netz.startNow()}>
              {netz.table.seats.length > 2 ? t('brolegends.startBots') : t('brolegends.startBot')}
            </button>
          )}
          {netz.error && (
            <p className={stil.fehler} role="alert">
              {netz.error}
            </p>
          )}
          <button type="button" className={stil.zurueck} onClick={verlassen}>
            {t('tisch.online.verlassen')}
          </button>
        </div>
      </Huelle>
    );
  }

  // Die Plattform hat abgebrochen, das Modul kennt keinen Ausgang: Das Duell liefe sonst ohne Ende weiter.
  const ende = partieEnde(netz.view, ausgang !== null, netz.table);
  if (ende.abgebrochen && netz.view) {
    return (
      <AbbruchEnde
        view={netz.view}
        party={netz.party}
        table={netz.table}
        grund={ende.grund}
        onLeave={verlassen}
      />
    );
  }

  const r = rolle.current;
  if (!r || ich === null) return <TischVerbindet fehler={netz.error ?? (ich === null ? t('tisch.online.nichtDabei') : null)} erneut={netz.reconnect} zurueck={verlassen} />;

  const w = r.welt;
  const binBereit = bereit || sicht.bereit.includes(ich);
  const team = ich % 2;
  const zuViert = w.helden.length > 2;
  const gegnerName = zuViert ? '' : w.helden[1 - ich]!.name;
  const laeuft = sicht.gestartet && !ausgang;
  const grundText = (g: string): string => (g === 'nexus' ? t('brolegends.grund.nexus') : g === 'kills' ? tf('brolegends.grund.kills', { n: sicht.killZiel }) : g === 'aufgabe' ? (zuViert ? t('brolegends.grund.teamWeg') : t('brolegends.grund.gegnerWeg')) : t('brolegends.grund.zeit'));

  return (
    <Spielbild welt={welt} ich={ich} laeuft={laeuft} steuer={steuer} onGeladen={() => setGeladen(true)}>
      {laeuft && (
        <button type="button" className={stil.raus} onClick={() => (gehen ? verlassen() : (setGehen(true), setTimeout(() => setGehen(false), 3000)))}>
          {gehen ? t('brolegends.wirklich') : '✕'}
        </button>
      )}
      {laeuft && r.gast && r.gast.spiegel.da && r.gast.stille > 4 && <p className={stil.fehler} style={{ position: 'absolute', top: '30%', left: 0, right: 0, textAlign: 'center' }}>{t('brolegends.verbindung')}</p>}

      {!sicht.gestartet && !ausgang && (
        <div className={stil.blatt} data-im-spiel="">
          <p className={stil.oben}>{tf('brolegends.kopf', { n: sicht.killZiel })}</p>
          <h1>{binBereit ? t('brolegends.gleichLos') : zuViert ? t('brolegends.vier') : tf('brolegends.gegen', { name: gegnerName })}</h1>
          <ul className={stil.warte}>
            {w.helden.map((h) => {
              const da = h.bot || sicht.bereit.includes(h.sitz) || (h.sitz === ich && binBereit);
              return (
                <li key={h.sitz} data-bereit={da ? '' : undefined}>
                  <span style={{ width: 14, height: 14, borderRadius: '50%', background: TEAMFARBE[h.team as 0 | 1] }} />
                  <b>{h.name}</b>
                  <em>{da ? t('brolegends.istBereit') : t('brolegends.laedtKlein')}</em>
                </li>
              );
            })}
          </ul>
          {!binBereit && (
            <>
              <p className={stil.unter}>{t('brolegends.waehle')}</p>
              <Elementvorschau />
              <RegelwerkKnopf klein />
            </>
          )}
          {binBereit ? (
            <p className={stil.klein}>{zuViert ? t('brolegends.warteAndere') : tf('brolegends.warteAuf', { name: gegnerName })}</p>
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
              {geladen ? t('brolegends.bereit') : t('brolegends.laedt')}
            </button>
          )}
          <button type="button" className={stil.zurueck} onClick={verlassen}>
            {t('tisch.online.verlassen')}
          </button>
        </div>
      )}

      {ausgang && (
        <Endbild
          welt={w}
          ich={ich}
          sieg={ausgang.sieger === null ? null : ausgang.sieger === team}
          grund={grundText(ausgang.grund)}
          // Bei Aufgabe und Frist meldet der Server keine Kills: Dann gilt, was dieses Gerät gesehen hat.
          kills={ausgang.grund === 'aufgabe' || ausgang.grund === 'frist' ? [teamKills(w, team), teamKills(w, 1 - team)] : [summe(ausgang.kills, team), summe(ausgang.kills, 1 - team)]}
          onZurueck={verlassen}
          zurueckText={t('tisch.online.verlassen')}
        />
      )}
      {!ausgang && <Ladebild geladen={geladen} zeile={zuViert ? t('brolegends.vier') : tf('brolegends.gegen', { name: gegnerName })} />}
    </Spielbild>
  );
}

export default BroLegends;
