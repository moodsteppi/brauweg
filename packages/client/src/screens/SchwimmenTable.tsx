import { useEffect, useState } from 'react';

import { CardBack, CardFront } from '../CardFace';
import { Ladekreis } from '../Ladekreis';
import type { Deck } from '../decks';
import { szeneBild } from '../szenen';
import type { BaseGameView, ViewMessage } from '../protocol';
import { PartyEnd, TurnClock, Wartebereich, slotFor } from '../tisch';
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
    table?.seats.find((s) => s.seat === seat)?.displayName ?? `Bot ${seat + 1}`;
  const spielerName = (text: string, accountId: string | null | undefined): React.JSX.Element =>
    accountId ? (
      <button className="spielername" onClick={() => onShowProfile(accountId)}>
        {text}
      </button>
    ) : (
      <span>{text}</span>
    );

  const [wahl, setWahl] = useState<{ seite: 'hand' | 'mitte'; index: number } | null>(null);
  const [abrechnungWeg, setAbrechnungWeg] = useState(false);
  const [regelnOffen, setRegelnOffen] = useState(false);
  const inWertung = v?.phase === 'wertung' || v?.phase === 'ende';
  useEffect(() => {
    if (!inWertung) setAbrechnungWeg(false);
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
        <Ladekreis text={error ?? 'Verbinde mit dem Boot …'} />
      </div>
    );
  }

  if (v.fertig) {
    const ende: ViewMessage<BaseGameView> = {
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
      <PartyEnd view={ende} party={party} nameOf={nameOf} spielerName={spielerName} onLeave={onLeave} kt={{ spiel: 'skat', figuren }} />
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

  const leben = (l: number): string => (l < 0 ? 'raus' : l === 0 ? 'schwimmt' : `${l} ♥`);
  let status: string;
  if (v.phase === 'geberwahl') {
    status = ichDran
      ? 'Du gibst: Behalte deine drei Karten oder nimm blind die drei verdeckten.'
      : `${nameOf(v.amZug ?? v.geber)} entscheidet sich für eine Hand …`;
  } else if (ichDran) status = wahl ? 'Jetzt die Karte zum Tauschen antippen.' : 'Du bist dran: tausche, schiebe oder mach zu.';
  else status = v.amZug !== null ? `${nameOf(v.amZug)} ist dran …` : '';

  const lz = v.letzterZug;
  const ereignis =
    lz && lz.sitz !== ich && ereignisZeigen
      ? {
          tausch: `${nameOf(lz.sitz)} tauscht eine Karte`,
          alle: `${nameOf(lz.sitz)} tauscht alle drei`,
          passen: `${nameOf(lz.sitz)} schiebt`,
          klopfen: `${nameOf(lz.sitz)} macht zu!`,
          geberwahl: `${nameOf(lz.sitz)} hat sich für eine Hand entschieden`,
          frisch: 'Alle haben geschoben: drei neue Karten',
        }[lz.art]
      : null;

  return (
    <div className="doko kt kt--skat mau sw-online">
      <KtRaum spiel="skat" />

      <header className="doko-top">
        <button className="doko-icon" onClick={onLeave} aria-label="Zurück">
          ‹
        </button>
        <div className="doko-top-mid">
          <strong>Schwimmen · Runde {v.runde}</strong>
          <span className="muted" role="status">
            {status}
          </span>
        </div>
        <RegelKnopf onClick={() => setRegelnOffen(true)} />
      </header>
      {regelnOffen && (
        <RegelBlattTisch titel="Schwimmen – Regeln" onClose={() => setRegelnOffen(false)}>
          <SchwimmenRegelwerk regeln={v.regeln} />
        </RegelBlattTisch>
      )}

      <div className={`doko-felt seats-${Math.min(v.sitze, 6)}`}>
        <KtTisch spiel="skat" szene={szene} />
        {gegner.map((seat) => {
          const h = haltungVon(haltungen, seat);
          return (
            <KtFigur
              key={`fig-${seat}`}
              slot={slotFor(seat, ich, Math.min(v.sitze, 6))}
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
              slot={slotFor(seat, ich, Math.min(v.sitze, 6))}
              aktiv={v.amZug === seat}
              weg={raus || v.verlassen.includes(seat)}
              name={spielerName(nameOf(seat), accountId)}
              punkte={Math.max(0, v.leben[seat] ?? 0)}
              band={<span className="mau-anzahl">{leben(v.leben[seat] ?? 0)}{v.klopfer === seat ? ' · hat zugemacht' : ''}</span>}
              uhr={v.amZug === seat ? <TurnClock deadline={view.turnDeadline ?? null} /> : null}
              sagt={emotes[seat] ?? null}
              count={raus ? 0 : 3}
              deck={deck}
            />
          );
        })}

        <div className="mau-mitte sw-mitte" aria-live="polite">
          <div className="mau-stapel-reihe" role="group" aria-label="Mitte">
            {Array.from({ length: v.mitteVerdeckt }, (_, i) => (
              <div key={`verdeckt-${i}`} className="pc mau-karte" aria-label="verdeckte Karte">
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

      {error && <p className="doko-error">{error}</p>}

      <div className="doko-me">
        <span className="doko-me-avatar">
          <KtEigenesBild figur={figuren.get(ich) ?? 'basis'} aktiv={ichDran} />
        </span>
        <div className="doko-me-info">
          <strong>{v.zuschauer ? nameOf(ich) : 'Du'}</strong>
          <span className="muted">
            {leben(v.leben[ich] ?? 0)} · {v.handPunkte} Punkte{v.klopfer === ich ? ' · zugemacht' : ''}
          </span>
        </div>
        {ichDran && <TurnClock deadline={view.turnDeadline ?? null} />}
      </div>

      {ichDran && v.phase === 'geberwahl' && (
        <div className="mau-leiste">
          <button className="primary" onClick={() => sende({ type: 'geberwahl', zweite: false })}>Diese Karten behalten</button>
          <button onClick={() => sende({ type: 'geberwahl', zweite: true })}>Blind die verdeckten nehmen</button>
        </div>
      )}
      {darfTauschen && (
        <div className="mau-leiste">
          <button onClick={() => sende({ type: 'alle' })}>Alle tauschen</button>
          <button onClick={() => sende({ type: 'passen' })}>Schieben</button>
          {v.kannKlopfen && (
            <button className="primary" onClick={() => sende({ type: 'klopfen' })}>
              Zumachen
            </button>
          )}
        </div>
      )}

      {/* Drei große Karten nebeneinander, immer gleich breit (Tom, 06.12.2026:
          „So ist eigentlich perfekt“ — die Hand aus seinem zweiten Screenshot).
          Kaputt sah es nur aus, wenn eine Karte ohne Bild schmaler wurde; die
          Breite hängt deshalb am Knopf, nicht am Inhalt. */}
      {!v.zuschauer && (
        <div className="sw-hand" role="group" aria-label="Deine Karten">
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

      {inWertung && v.wertung && !abrechnungWeg && (
        <div className="mau-abrechnung" role="dialog" aria-modal="true">
          <div className="mau-abrechnung-blatt">
            <h2>Runde {v.wertung.runde}</h2>
            <p className="mau-abrechnung-sieger">
              {v.wertung.grund === 'einunddreissig' ? '31!' : v.wertung.grund === 'asse' ? 'Drei Asse!' : 'Aufgedeckt'}
              {v.wertung.stechen && ' · Stechen'}
            </p>
            <table className="mau-abrechnung-tabelle">
              <tbody>
                {sitze.map((s) => (
                  <tr key={s} className={(v.wertung!.verluste[s] ?? 0) > 0 ? 'is-verlust' : undefined}>
                    <th>{s === ich && !v.zuschauer ? 'Du' : nameOf(s)}</th>
                    <td className="mau-reste">
                      {(v.wertung!.haende[s] ?? []).map((k) => (
                        <span key={k.id} className="pc mau-rest">
                          <CardFront card={k} deck={deck} />
                        </span>
                      ))}
                    </td>
                    <td>{v.wertung!.punkte[s]}</td>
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
                  sende({ type: 'weiter' });
                  setAbrechnungWeg(true);
                }}
              >
                Weiter <TurnClock deadline={view.interludeDeadline ?? null} />
              </button>
            ) : (
              <p className="muted">Warte auf die anderen …</p>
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
