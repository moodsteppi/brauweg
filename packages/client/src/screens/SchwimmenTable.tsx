import { useEffect, useState } from 'react';

import { CardBack, CardFront } from '../CardFace';
import { Ladekreis } from '../Ladekreis';
import type { Deck } from '../decks';
import { t, zahl } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { szeneBild } from '../szenen';
import type { BaseGameView, ViewMessage } from '../protocol';
import { partieEnde, PartyEnd, TurnClock, Wartebereich, slotFor } from '../tisch';
import { useTable } from '../useTable';
import { KtEigenesBild, KtFigur, KtPlatz, KtRaum, KtTisch } from '../kartentisch/Kartentisch';
import { haltungVon, useSitzHaltungen, type SitzSignal } from '../kartentisch/haltung';
import { figurenAmTisch } from '../kartentisch/pinguine';
import type { Karte, SchwimmenSicht, SchwimmenZug } from '../minispiele/schwimmen/sicht';
import '../minispiele/maumau/maumau.css';
import '../minispiele/schwimmen/schwimmen-tisch.css';
import { SchwimmenRegelwerk } from '../minispiele/schwimmen/Regelwerk';
import { RegelBlattTisch, RegelKnopf } from '../tisch-regeln/TischRegeln';

/**
 * Schwimmen am Tisch mit mehreren Geräten (seit dem 05.12.2026, Tom:
 * „schwimmen geht aktuell nicht Multiplayer“). Bis dahin gab es Schwimmen nur
 * auf einem Gerät (minispiele/schwimmen/Schwimmen.tsx).
 *
 * Er spielt in der Skatstube wie Mau-Mau, und er bildet keine Regel nach:
 * Getauscht wird, was man antippt (erst eigene Karte, dann Mitte, oder
 * umgekehrt); was erlaubt ist, entscheidet das Modul. Die Punkte der eigenen
 * Hand kommen fertig aus der Sicht.
 */
export function SchwimmenTable({
  tableId,
  deck,
  szene,
  onShowProfile,
  onLeave,
}: {
  tableId: string;
  deck: Deck;
  szene: string;
  onShowProfile: (accountId: string) => void;
  onLeave: () => void;
}): React.JSX.Element {
  const { view, party, table, error, connected, send, emotes, addBot, removeBot, setBotLevel } =
    useTable<SchwimmenSicht>(tableId, 'schwimmen');
  const v = view?.view ?? null;

  const nameOf = (seat: number): string =>
    table?.seats.find((s) => s.seat === seat)?.displayName ?? tf('tisch.botNummer', { nummer: seat + 1 });
  const spielerName = (text: string, accountId: string | null | undefined): React.JSX.Element =>
    accountId ? (
      <button className="spielername" onClick={() => onShowProfile(accountId)}>
        {text}
      </button>
    ) : (
      <span>{text}</span>
    );

  const [wahl, setWahl] = useState<{ seite: 'hand' | 'mitte'; index: number } | null>(null);
  // Nummer der weggetippten Runde, nicht nur „weg“: Nach einer 31 beim Geben
  // folgt auf eine Abrechnung sofort die nächste, ohne Zug dazwischen.
  const [abrechnungWeg, setAbrechnungWeg] = useState<number | null>(null);
  const [regelnOffen, setRegelnOffen] = useState(false);
  const inWertung = v?.phase === 'wertung' || v?.phase === 'ende';
  useEffect(() => {
    if (!inWertung) setAbrechnungWeg(null);
  }, [inWertung]);
  const ichDran = !!v?.dran;
  useEffect(() => {
    if (!ichDran) setWahl(null);
  }, [ichDran]);
  // Was jemand getan hat, steht kurz da und verschwindet wieder (Tom, 06.12.2026:
  // Die Meldung blieb stehen, als schon der Nächste dran war). Schlüssel ist der
  // Zug, nicht die Sicht (CLAUDE.md: Effekte an einen Schlüssel hängen).
  const ereignisSchluessel = v?.letzterZug ? `${v.runde}:${v.zuege}:${v.letzterZug.sitz}:${v.letzterZug.art}` : null;
  const [ereignisZeigen, setEreignisZeigen] = useState(false);
  useEffect(() => {
    if (!ereignisSchluessel) return;
    setEreignisZeigen(true);
    const uhr = window.setTimeout(() => setEreignisZeigen(false), 1800);
    return () => window.clearTimeout(uhr);
  }, [ereignisSchluessel]);

  const sitzzahl = v?.sitze ?? table?.seats.length ?? 2;
  const sitze = Array.from({ length: sitzzahl }, (_, s) => s);
  const signale = new Map<number, SitzSignal>();
  for (const seat of sitze) {
    signale.set(seat, {
      ansagen: v?.klopfer === seat ? 1 : 0,
      stiche: 0,
      zuruf: emotes[seat] ?? null,
      sieger: !!v?.wertung && (v.wertung.verluste[seat] ?? 0) === 0 && (v.leben[seat] ?? -1) >= 0,
    });
  }
  const haltungen = useSitzHaltungen(signale);
  const figuren = figurenAmTisch(
    sitze.map((seat) => {
      const x = table?.seats.find((y) => y.seat === seat);
      return { seat, isBot: !x?.accountId, skin: x?.skin };
    }),
  );

  if (!view && table && table.status === 'waiting') {
    return (
      <Wartebereich
        tableId={tableId}
        table={table}
        error={error}
        spielerName={spielerName}
        addBot={addBot}
        removeBot={removeBot}
        setBotLevel={setBotLevel}
        onLeave={onLeave}
      />
    );
  }

  if (!view || !v || !connected) {
    return (
      <div className="doko">
        <img className="doko-bg" src={szeneBild(szene)} alt="" draggable={false} />
        <Ladekreis text={error ?? t('schwimmen.verbinde')} />
      </div>
    );
  }

  const ende = partieEnde(view, v.fertig, table);
  if (ende.vorbei) {
    const endsicht: ViewMessage<BaseGameView> = {
      ...view,
      view: {
        roundIndex: v.runde - 1,
        totalRounds: v.runde,
        scores: Object.fromEntries(v.leben.map((l, s) => [s, Math.max(0, l)])),
        finished: true,
        spectator: v.zuschauer,
      },
    };
    return (
      <PartyEnd
        view={endsicht}
        party={party}
        nameOf={nameOf}
        spielerName={spielerName}
        onLeave={onLeave}
        kt={{ spiel: 'skat', figuren }}
        // `runde` zählt die laufende mit, gespielt ist sie erst mit der Wertung.
        abbruch={ende.abgebrochen ? { grund: ende.grund, runden: inWertung ? v.runde : Math.max(0, v.runde - 1) } : undefined}
      />
    );
  }

  const ich = v.ich ?? 0;
  const gegner = sitze.filter((s) => s !== ich);
  const sende = (zug: SchwimmenZug): void => send(zug as never);
  const darfTauschen = ichDran && v.phase === 'zug';

  const tippe = (seite: 'hand' | 'mitte', index: number): void => {
    if (!darfTauschen) return;
    if (wahl && wahl.seite !== seite) {
      sende({ type: 'tausch', eigen: seite === 'hand' ? index : wahl.index, mitte: seite === 'mitte' ? index : wahl.index });
      setWahl(null);
    } else setWahl(wahl?.seite === seite && wahl.index === index ? null : { seite, index });
  };

  const leben = (l: number): string => (l < 0 ? t('schwimmen.raus') : l === 0 ? t('schwimmen.schwimmt') : `${l} ♥`);
  let status: string;
  if (v.phase === 'geberwahl') {
    status = ichDran
      ? t('schwimmen.status.geberwahl')
      : tf('schwimmen.status.geberwahlAndere', { name: nameOf(v.amZug ?? v.geber) });
  } else if (ichDran) status = wahl ? t('schwimmen.status.antippen') : t('schwimmen.status.dran');
  else status = v.amZug !== null ? tf('schwimmen.status.andere', { name: nameOf(v.amZug) }) : '';

  const lz = v.letzterZug;
  const ereignis =
    // `v.ich`, nicht `ich`: Wer zuschaut, hat keinen eigenen Sitz. Die drei
    // neuen Karten sieht auch, wer als Letzter geschoben hat.
    lz && (lz.sitz !== v.ich || lz.art === 'frisch') && ereignisZeigen
      ? {
          tausch: tf('schwimmen.ereignis.tausch', { name: nameOf(lz.sitz) }),
          alle: tf('schwimmen.ereignis.alle', { name: nameOf(lz.sitz) }),
          passen: tf('schwimmen.ereignis.passen', { name: nameOf(lz.sitz) }),
          klopfen: tf('schwimmen.ereignis.klopfen', { name: nameOf(lz.sitz) }),
          geberwahl: tf('schwimmen.ereignis.geberwahl', { name: nameOf(lz.sitz) }),
          frisch: t('schwimmen.ereignis.frisch'),
        }[lz.art]
      : null;

  return (
    <div className="doko kt kt--skat mau sw-online">
      <KtRaum spiel="skat" />

      <header className="doko-top">
        <button className="doko-icon" onClick={onLeave} aria-label={t('tisch.zurueck')}>
          ‹
        </button>
        <div className="doko-top-mid">
          <strong>{tf('schwimmen.kopf', { n: v.runde })}</strong>
          <span className="muted" role="status">
            {status}
          </span>
        </div>
        <RegelKnopf onClick={() => setRegelnOffen(true)} />
      </header>
      {regelnOffen && (
        <RegelBlattTisch titel={t('schwimmen.regeln')} onClose={() => setRegelnOffen(false)}>
          <SchwimmenRegelwerk regeln={v.regeln} />
        </RegelBlattTisch>
      )}

      <div className={`doko-felt seats-${Math.min(v.sitze, 6)}${v.sitze > 6 ? ` sw-viele sw-viele-${v.sitze}` : ''}`}>
        <KtTisch spiel="skat" szene={szene} />
        {gegner.map((seat) => {
          const h = haltungVon(haltungen, seat);
          return (
            <KtFigur
              key={`fig-${seat}`}
              slot={slotFor(seat, ich, v.sitze)}
              figur={figuren.get(seat) ?? 'basis'}
              haltung={h.haltung}
              anlass={h.anlass}
              zustand={{ aktiv: v.amZug === seat, partei: v.klopfer === seat ? 'allein' : null, weg: (v.leben[seat] ?? 0) < 0, sieger: false }}
            />
          );
        })}
        {gegner.map((seat) => {
          const accountId = table?.seats.find((s) => s.seat === seat)?.accountId ?? null;
          const raus = (v.leben[seat] ?? 0) < 0;
          return (
            <KtPlatz
              key={seat}
              slot={slotFor(seat, ich, v.sitze)}
              aktiv={v.amZug === seat}
              weg={raus || v.verlassen.includes(seat)}
              name={spielerName(nameOf(seat), accountId)}
              punkte={Math.max(0, v.leben[seat] ?? 0)}
              band={<span className="mau-anzahl">{leben(v.leben[seat] ?? 0)}{v.klopfer === seat ? ` · ${t('schwimmen.hatZugemacht')}` : ''}</span>}
              uhr={v.amZug === seat ? <TurnClock deadline={view.turnDeadline ?? null} /> : null}
              sagt={emotes[seat] ?? null}
              count={raus ? 0 : 3}
              deck={deck}
            />
          );
        })}

        <div className="mau-mitte sw-mitte" aria-live="polite">
          <div className="mau-stapel-reihe" role="group" aria-label={t('schwimmen.mitte')}>
            {Array.from({ length: v.mitteVerdeckt }, (_, i) => (
              <div key={`verdeckt-${i}`} className="pc mau-karte" aria-label={t('partykiste.ui.verdeckteKarte')}>
                <CardBack deck={deck} />
              </div>
            ))}
            {v.mitte.map((k, i) => (
              <KartenKnopf
                key={k.id}
                karte={k}
                deck={deck}
                gewaehlt={wahl?.seite === 'mitte' && wahl.index === i}
                aktiv={darfTauschen}
                onTipp={() => tippe('mitte', i)}
              />
            ))}
          </div>
          {/* Unter den Karten statt darüber: oben lag die Meldung auf den Namensschildern (06.12.2026). */}
          {ereignis && <span className="mau-ereignis">{ereignis}</span>}
        </div>
      </div>

      {error && <p className="doko-error doko-error--tisch">{error}</p>}

      <div className="doko-me">
        <span className="doko-me-avatar">
          <KtEigenesBild figur={figuren.get(ich) ?? 'basis'} aktiv={ichDran} />
        </span>
        <div className="doko-me-info">
          <strong>{v.zuschauer ? nameOf(ich) : t('tisch.online.du')}</strong>
          <span className="muted">
            {leben(v.leben[ich] ?? 0)}
            {v.hand.length > 0 ? ` · ${tf('schwimmen.punkte', { n: zahl(v.handPunkte) })}` : ''}
            {v.klopfer === ich ? ` · ${t('schwimmen.zugemacht')}` : ''}
          </span>
        </div>
        {ichDran && <TurnClock deadline={view.turnDeadline ?? null} />}
      </div>

      {ichDran && v.phase === 'geberwahl' && (
        <div className="mau-leiste">
          <button className="primary" onClick={() => sende({ type: 'geberwahl', zweite: false })}>{t('schwimmen.knopf.behalten')}</button>
          <button onClick={() => sende({ type: 'geberwahl', zweite: true })}>{t('schwimmen.knopf.blind')}</button>
        </div>
      )}
      {darfTauschen && (
        <div className="mau-leiste">
          <button onClick={() => sende({ type: 'alle' })}>{t('schwimmen.knopf.alle')}</button>
          <button onClick={() => sende({ type: 'passen' })}>{t('schwimmen.knopf.schieben')}</button>
          {v.kannKlopfen && (
            <button className="primary" onClick={() => sende({ type: 'klopfen' })}>
              {t('schwimmen.knopf.zumachen')}
            </button>
          )}
        </div>
      )}

      {/* Drei große Karten nebeneinander, immer gleich breit (Tom, 06.12.2026:
          „So ist eigentlich perfekt“ — die Hand aus seinem zweiten Screenshot).
          Kaputt sah es nur aus, wenn eine Karte ohne Bild schmaler wurde; die
          Breite hängt deshalb am Knopf, nicht am Inhalt. */}
      {!v.zuschauer && (
        <div className="sw-hand" role="group" aria-label={t('schwimmen.deineKarten')}>
          {v.hand.map((k, i) => (
            <KartenKnopf
              key={k.id}
              karte={k}
              deck={deck}
              gross
              gewaehlt={wahl?.seite === 'hand' && wahl.index === i}
              aktiv={darfTauschen}
              onTipp={() => tippe('hand', i)}
            />
          ))}
        </div>
      )}

      {inWertung && v.wertung && abrechnungWeg !== v.wertung.runde && (
        <div className="mau-abrechnung" role="dialog" aria-modal="true">
          <div className="mau-abrechnung-blatt">
            <h2>{tf('schwimmen.runde', { n: v.wertung.runde })}</h2>
            <p className="mau-abrechnung-sieger">
              {v.wertung.grund === 'einunddreissig' ? '31!' : v.wertung.grund === 'asse' ? t('schwimmen.ende.asse') : t('schwimmen.ende.aufgedeckt')}
              {v.wertung.stechen && ` · ${t('schwimmen.ende.stechen')}`}
            </p>
            <table className="mau-abrechnung-tabelle">
              <tbody>
                {sitze.map((s) => (
                  <tr key={s} className={(v.wertung!.verluste[s] ?? 0) > 0 ? 'is-verlust' : undefined}>
                    <th>{s === ich && !v.zuschauer ? t('tisch.online.du') : nameOf(s)}</th>
                    <td className="mau-reste">
                      {(v.wertung!.haende[s] ?? []).map((k) => (
                        <span key={k.id} className="pc mau-rest">
                          <CardFront card={k} deck={deck} />
                        </span>
                      ))}
                    </td>
                    <td>{v.wertung!.haende[s]?.length ? zahl(v.wertung!.punkte[s] ?? 0) : ''}</td>
                    <td>{(v.wertung!.verluste[s] ?? 0) > 0 ? `−${v.wertung!.verluste[s]} ♥` : ''}</td>
                    <td>
                      <b>{leben(v.leben[s] ?? 0)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!v.zuschauer && v.weiterOffen.includes(ich) ? (
              <button
                className="primary mau-weiter"
                onClick={() => {
                  sende({ type: 'weiter', runde: v.wertung!.runde });
                  setAbrechnungWeg(v.wertung!.runde);
                }}
              >
                {t('schwimmen.knopf.weiter')} <TurnClock deadline={view.interludeDeadline ?? null} />
              </button>
            ) : (
              <p className="muted">{t('schwimmen.warte')}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function KartenKnopf({
  karte,
  deck,
  gewaehlt,
  aktiv,
  gross = false,
  onTipp,
}: {
  karte: Karte | null;
  deck: Deck;
  gewaehlt: boolean;
  aktiv: boolean;
  gross?: boolean;
  onTipp: () => void;
}): React.JSX.Element {
  return (
    <button
      className={`pc mau-karte sw-karte${gross ? ' sw-karte-gross' : ''}${gewaehlt ? ' is-gewaehlt' : ''}`}
      aria-pressed={gewaehlt}
      disabled={!aktiv}
      onClick={onTipp}
    >
      {karte ? <CardFront card={karte} deck={deck} /> : <CardBack deck={deck} />}
    </button>
  );
}
