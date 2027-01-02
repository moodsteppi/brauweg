import { useEffect, useState } from 'react';

import { CardBack, CardFront } from '../CardFace';
import { Ladekreis } from '../Ladekreis';
import type { Deck } from '../decks';
import { szeneBild } from '../szenen';
import type { BaseGameView, ViewMessage } from '../protocol';
import { HandCard, partieEnde, PartyEnd, TurnClock, Wartebereich, slotFor } from '../tisch';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { useTable } from '../useTable';
import { KtEigenesBild, KtFigur, KtPlatz, KtRaum, KtTisch } from '../kartentisch/Kartentisch';
import { haltungVon, useSitzHaltungen, type SitzSignal } from '../kartentisch/haltung';
import { figurenAmTisch } from '../kartentisch/pinguine';
import type { Farbe, MauMauSicht, MauMauZug } from '../minispiele/maumau/sicht';
import { MauRegelwerk } from '../minispiele/maumau/Regelwerk';
import '../minispiele/maumau/maumau.css';

const SYMBOL: Record<Farbe, string> = { C: '♣', S: '♠', H: '♥', D: '♦' };
const FARBEN: readonly Farbe[] = ['C', 'S', 'H', 'D'];

/**
 * Der Mau-Mau-Tisch (seit dem 05.12.2026, Tom: „Mau vorbereiten“).
 *
 * Er spielt in der Skatstube — eigene Bilder gibt es für Mau-Mau noch nicht,
 * und dasselbe 32er-Blatt liegt dort ohnehin. Mitspieler sitzen als Pinguin
 * mit ihrem Kartenfächer am Tisch, in der Mitte liegen Nachziehstapel und
 * Ablage, unten die eigene Hand.
 *
 * Der Tisch bildet keine Regel nach: Spielbar ist, was `legal` nennt; Ziehen
 * und Passen bietet die Sicht an. Nur den Wunsch nach einem Buben fragt der
 * Tisch selbst ab — das Modul nimmt ihn als Teil derselben Aktion entgegen.
 */
export function MauMauTable({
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
    useTable<MauMauSicht>(tableId, 'maumau');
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

  // Bube angetippt: Erst die Farbe wählen, dann geht die Aktion raus.
  const [bube, setBube] = useState<number | null>(null);
  const [regelwerk, setRegelwerk] = useState(false);
  // „Mau“ gesagt (nur mit `mauPflicht`): gilt für die nächste gelegte Karte.
  const [mauGesagt, setMauGesagt] = useState(false);
  // Meldungen („Bot 3 zieht 2“) stehen kurz und verschwinden wieder (Tom, 06.12.2026).
  // Schlüssel: der Zug selbst, nicht die Sicht.
  const ereignisSchluessel = v?.letzterZug ? `${v.runde}:${JSON.stringify(v.letzterZug)}:${v.oben?.id}:${v.anzahl.join(',')}` : null;
  const [ereignisZeigen, setEreignisZeigen] = useState(false);
  useEffect(() => {
    if (!ereignisSchluessel) return;
    setEreignisZeigen(true);
    const uhr = window.setTimeout(() => setEreignisZeigen(false), 1800);
    return () => window.clearTimeout(uhr);
  }, [ereignisSchluessel]);
  const [abrechnungWeg, setAbrechnungWeg] = useState(false);
  useEffect(() => {
    if (!v?.pause) setAbrechnungWeg(false);
  }, [v?.pause]);
  // Ein offener Wunschdialog gilt nur, solange ich am Zug bin.
  const ichAmZug = !!v && v.ich !== null && v.amZug === v.ich;
  useEffect(() => {
    if (!ichAmZug) {
      setBube(null);
      setMauGesagt(false);
    }
  }, [ichAmZug]);
  // Nach der Acht zu zweit oder dem Ass bleibt man am Zug; ohne das hier gälte die Ansage auch
  // für die nächste Karte. An der Handgröße und nicht am Tippen: Beim Buben liegt die Karte erst
  // nach der Farbwahl, bis dahin gilt die Ansage.
  const handgroesse = v?.hand.length;
  useEffect(() => setMauGesagt(false), [handgroesse]);

  // Pinguine: vor den frühen Returns (Hook-Regel).
  const sitzzahl = v?.sitze ?? table?.seats.length ?? 2;
  const sitze = Array.from({ length: sitzzahl }, (_, s) => s);
  const signale = new Map<number, SitzSignal>();
  for (const seat of sitze) {
    signale.set(seat, {
      ansagen: 0,
      stiche: 0,
      zuruf: emotes[seat] ?? null,
      sieger: !!v?.ergebnis && v.ergebnis.gewinner === seat,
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
        <Ladekreis text={error ?? t('maumau.verbinde')} />
      </div>
    );
  }

  // Wie `letzteRunde` im Modul: Mit erreichter Punktegrenze ist die Partie zu Ende gespielt.
  const grenze = v.regeln.bisPunkte > 0 && Math.max(...v.punkte) >= v.regeln.bisPunkte;
  const gespielt = v.verlauf.length;
  const ende = partieEnde(view, v.fertig, table, { gespielt, geplant: grenze ? gespielt : v.runden });
  // Endet die Partie mit einer Abrechnung, bleibt die stehen, bis man sie wegtippt.
  const schlussblatt = ende.abgebrochen && v.pause && !!v.ergebnis && !abrechnungWeg;
  if (ende.vorbei && !schlussblatt) {
    const endsicht: ViewMessage<BaseGameView> = {
      ...view,
      view: {
        roundIndex: v.runde - 1,
        totalRounds: v.runden,
        scores: Object.fromEntries(v.punkte.map((p, s) => [s, p])),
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
        abbruch={ende.abgebrochen ? { grund: ende.grund, runden: v.verlauf.length } : undefined}
      />
    );
  }

  if (!v.oben) {
    return (
      <div className="doko">
        <img className="doko-bg" src={szeneBild(szene)} alt="" draggable={false} />
        <Ladekreis text={t('maumau.neueRunde')} />
      </div>
    );
  }

  const ich = v.ich ?? 0;
  const gegner = sitze.filter((s) => s !== ich);
  const legal = new Set(v.legal);
  const sende = (zug: MauMauZug): void => send(zug as never);
  const ichDran = ichAmZug && !v.zuschauer && !v.pause;

  const lege = (id: number): void => {
    const karte = v.hand.find((k) => k.id === id);
    if (!karte || !legal.has(id)) return;
    const mau = v.mauFaellig && mauGesagt ? ({ mau: true } as const) : {};
    if (karte.rank === 'J' && v.regeln.bubeWuenschen) setBube(id);
    else sende({ type: 'karte', karte: id, ...mau });
  };

  let status: string;
  if (ichDran) {
    status = v.ziehen > 0
      ? tf(v.regeln.siebenStapeln === false ? 'maumau.zug.siebenZiehen' : 'maumau.zug.sieben', { n: v.ziehen })
      : v.aussetzen
        ? t('maumau.zug.acht')
        : v.kannPassen
          ? t('maumau.zug.gezogen')
          : t('maumau.zug.du');
  } else {
    status = v.amZug !== null ? tf('maumau.zug.warte', { name: nameOf(v.amZug) }) : '';
  }

  // Was zuletzt geschah, in einer Zeile über der Ablage.
  const lz = v.letzterZug;
  let ereignis: string | null = null;
  // `v.ich`, nicht `ich`: Wer zuschaut, hat keinen eigenen Sitz, auch nicht den, von dem aus er blickt.
  if (lz && lz.sitz !== v.ich) {
    if (lz.art === 'ziehen') ereignis = tf('maumau.zieht', { name: nameOf(lz.sitz), n: lz.anzahl });
    else if (lz.art === 'passen') ereignis = tf('maumau.passt', { name: nameOf(lz.sitz) });
  }
  if (lz?.art === 'aussetzen') ereignis = tf('maumau.setztAus', { name: nameOf(lz.sitz) });
  // Ohne Kontern setzt die nächste gleich aus — die Sicht zeigt dann schon die übernächste am Zug.
  if (lz?.art === 'karte' && v.oben.rank === '8' && v.regeln.achtAussetzen && !v.regeln.achtKontern && v.sitze > 2) {
    ereignis = tf('maumau.setztAus', { name: nameOf((lz.sitz + v.richtung + v.sitze) % v.sitze) });
  }
  if (lz?.art === 'karte' && lz.strafkarte) {
    ereignis = lz.sitz === v.ich ? t('maumau.vergessenDu') : tf('maumau.vergessen', { name: nameOf(lz.sitz) });
  }

  if (!ereignisZeigen) ereignis = null;

  return (
    <div className="doko kt kt--skat mau">
      <KtRaum spiel="skat" />

      <header className="doko-top">
        <button className="doko-icon" onClick={onLeave} aria-label={t('maumau.zurueck')}>
          ‹
        </button>
        <div className="doko-top-mid">
          <strong>{tf('maumau.runde', { nr: v.runde, von: v.runden })}</strong>
          <span className="muted" role="status">
            {status}
          </span>
        </div>
        <button className="mau-regelknopf" onClick={() => setRegelwerk(true)}>
          {t('maumau.regelwerk')}
        </button>
      </header>

      <div className={`doko-felt seats-${v.sitze}`}>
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
              zustand={{
                aktiv: v.amZug === seat,
                partei: null,
                weg: v.verlassen.includes(seat),
                sieger: !!v.ergebnis && v.ergebnis.gewinner === seat,
              }}
            />
          );
        })}
        {gegner.map((seat) => {
          const accountId = table?.seats.find((s) => s.seat === seat)?.accountId ?? null;
          const anzahl = v.anzahl[seat] ?? 0;
          return (
            <KtPlatz
              key={seat}
              slot={slotFor(seat, ich, v.sitze)}
              aktiv={v.amZug === seat}
              weg={v.verlassen.includes(seat)}
              name={spielerName(nameOf(seat), accountId)}
              punkte={v.punkte[seat] ?? 0}
              band={<span className="mau-anzahl">{tf('maumau.karten', { n: anzahl })}</span>}
              uhr={v.amZug === seat ? <TurnClock deadline={view.turnDeadline ?? null} /> : null}
              sagt={anzahl === 1 && !v.pause ? t('maumau.mau') : (emotes[seat] ?? null)}
              count={anzahl}
              deck={deck}
            />
          );
        })}

        <div className="mau-mitte" aria-live="polite">
          <div className="mau-stapel-reihe">
            {v.kannZiehen ? (
              <button
                className="pc mau-karte mau-nachziehen is-spielbar"
                onClick={() => sende({ type: 'ziehen' })}
                aria-label={v.ziehen > 0 ? tf('maumau.ziehenN', { n: v.ziehen }) : t('maumau.ziehen')}
              >
                <CardBack deck={deck} />
              </button>
            ) : (
              <div className="pc mau-karte mau-nachziehen" aria-label={tf('maumau.stapel', { n: v.stapel })}>
                <CardBack deck={deck} />
              </div>
            )}
            <div className="pc mau-karte mau-ablage" key={v.oben.id}>
              <CardFront card={v.oben} deck={deck} />
            </div>
          </div>
          {/* Unter den Karten statt darüber: oben lag die Meldung auf den Namensschildern (06.12.2026). */}
          {ereignis && <span className="mau-ereignis">{ereignis}</span>}
          <div className="mau-marken">
            {v.wunsch && (
              <span className={`mau-marke mau-wunsch mau-farbe--${v.wunsch}`}>
                {tf('maumau.wunsch', { farbe: `${SYMBOL[v.wunsch]} ${t(`maumau.farbe.${v.wunsch}`)}` })}
              </span>
            )}
            {v.ziehen > 0 && <span className="mau-marke mau-sieben">+{v.ziehen}</span>}
          </div>
        </div>
      </div>

      {error && <p className="doko-error doko-error--tisch">{t(error)}</p>}

      <div className="doko-me">
        <span className="doko-me-avatar">
          <KtEigenesBild figur={figuren.get(ich) ?? 'basis'} aktiv={ichDran} />
        </span>
        <div className="doko-me-info">
          <strong>{v.zuschauer ? nameOf(ich) : t('maumau.du')}</strong>
          <span className="muted">{tf('maumau.strafpunkte', { punkte: v.punkte[ich] ?? 0 })}</span>
        </div>
        {!v.zuschauer && v.hand.length === 1 && !v.pause && !v.regeln.mauPflicht && <b className="mau-mau">{t('maumau.mau')}</b>}
        {ichDran && v.mauFaellig && (
          <button
            className={`mau-mau-knopf${mauGesagt ? ' is-gesagt' : ''}`}
            aria-pressed={mauGesagt}
            onClick={() => setMauGesagt((x) => !x)}
          >
            {v.hand.length === 1
              ? t(mauGesagt ? 'maumau.maumauGesagt' : 'maumau.maumauSagen')
              : t(mauGesagt ? 'maumau.mauGesagt' : 'maumau.mauSagen')}
          </button>
        )}
        {ichDran && <TurnClock deadline={view.turnDeadline ?? null} />}
      </div>

      {ichDran && (v.kannZiehen || v.kannPassen || v.kannAussetzen) && (
        <div className="mau-leiste">
          {v.kannZiehen && (
            <button className="primary" onClick={() => sende({ type: 'ziehen' })}>
              {v.ziehen > 0 ? tf('maumau.ziehenN', { n: v.ziehen }) : t('maumau.ziehen')}
            </button>
          )}
          {v.kannPassen && <button onClick={() => sende({ type: 'passen' })}>{t('maumau.passen')}</button>}
          {v.kannAussetzen && (
            <button className="primary" onClick={() => sende({ type: 'aussetzen' })}>
              {t('maumau.aussetzen')}
            </button>
          )}
        </div>
      )}

      {!v.zuschauer && (
        <div className="doko-hand" style={{ '--luecken': Math.max(1, v.hand.length - 1) } as React.CSSProperties}>
          {v.hand.map((karte, index) => (
            <HandCard
              key={karte.id}
              card={karte}
              deck={deck}
              index={index}
              total={v.hand.length}
              playable={ichDran && legal.has(karte.id)}
              trump={v.gezogen?.id === karte.id}
              legt={false}
              onPlay={lege}
            />
          ))}
        </div>
      )}

      {bube !== null && (
        <div className="mau-wunschblatt" role="dialog" aria-modal="true" aria-label={t('maumau.wunschWaehlen')}>
          <div className="mau-wunschblatt-innen">
            <h2>{t('maumau.wunschWaehlen')}</h2>
            <div className="mau-wunsch-knoepfe">
              {FARBEN.map((farbe) => (
                <button
                  key={farbe}
                  className={`mau-wunsch-knopf mau-farbe--${farbe}`}
                  onClick={() => {
                    sende({ type: 'karte', karte: bube, wunsch: farbe, ...(v.mauFaellig && mauGesagt ? { mau: true as const } : {}) });
                    setBube(null);
                  }}
                >
                  <b>{SYMBOL[farbe]}</b>
                  {t(`maumau.farbe.${farbe}`)}
                </button>
              ))}
            </div>
            <button onClick={() => setBube(null)}>{t('maumau.abbrechen')}</button>
          </div>
        </div>
      )}

      {regelwerk && (
        <div className="mau-wunschblatt" role="dialog" aria-modal="true" aria-label={t('maumau.regelwerk.titel')}>
          <div className="mau-wunschblatt-innen mau-regelblatt">
            <h2>{t('maumau.regelwerk.titel')}</h2>
            <MauRegelwerk regeln={v.regeln} />
            <button className="primary" onClick={() => setRegelwerk(false)}>
              {t('maumau.regelwerk.zu')}
            </button>
          </div>
        </div>
      )}

      {v.pause && v.ergebnis && !abrechnungWeg && (
        <Abrechnung
          v={v}
          ich={ich}
          deck={deck}
          nameOf={nameOf}
          deadline={schlussblatt ? null : (view.interludeDeadline ?? null)}
          kannWeiter={schlussblatt || (!v.zuschauer && v.weiterOffen.includes(ich))}
          onWeiter={() => {
            // Nach dem Ende weist der Server „weiter“ ab, das Blatt geht nur hier zu.
            if (!schlussblatt) sende({ type: 'weiter' });
            setAbrechnungWeg(true);
          }}
        />
      )}
    </div>
  );
}

function Abrechnung({
  v,
  ich,
  deck,
  nameOf,
  deadline,
  kannWeiter,
  onWeiter,
}: {
  v: MauMauSicht;
  ich: number;
  deck: Deck;
  nameOf: (seat: number) => string;
  deadline: number | null;
  kannWeiter: boolean;
  onWeiter: () => void;
}): React.JSX.Element {
  const e = v.ergebnis!;
  const reihe = Array.from({ length: v.sitze }, (_, s) => s).sort((a, b) => (v.punkte[a] ?? 0) - (v.punkte[b] ?? 0));
  const name = (s: number): string => (s === ich && !v.zuschauer ? t('maumau.du') : nameOf(s));
  return (
    <div className="mau-abrechnung" role="dialog" aria-modal="true">
      <div className="mau-abrechnung-blatt">
        <h2>{tf('maumau.abrechnung.titel', { nr: e.runde })}</h2>
        <p className="mau-abrechnung-sieger">
          {e.gewinner === ich && !v.zuschauer
            ? t('maumau.abrechnung.gewinnstDu')
            : tf('maumau.abrechnung.gewinnt', { name: nameOf(e.gewinner ?? 0) })}
        </p>
        <table className="mau-abrechnung-tabelle">
          <thead>
            <tr>
              <th />
              <th>{t('maumau.abrechnung.reste')}</th>
              <th>{t('maumau.abrechnung.strafe')}</th>
              <th>{t('maumau.abrechnung.stand')}</th>
            </tr>
          </thead>
          <tbody>
            {reihe.map((s) => (
              <tr key={s} className={s === e.gewinner ? 'is-sieger' : undefined}>
                <th>{name(s)}</th>
                <td className="mau-reste">
                  {(e.reste[s] ?? []).map((karte) => (
                    <span key={karte.id} className="pc mau-rest">
                      <CardFront card={karte} deck={deck} />
                    </span>
                  ))}
                </td>
                <td>{e.strafe[s] ?? 0}</td>
                <td>
                  <b>{v.punkte[s] ?? 0}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted">{t('maumau.abrechnung.hinweis')}</p>
        {kannWeiter ? (
          <button className="primary mau-weiter" onClick={onWeiter}>
            {t('maumau.abrechnung.weiter')} <TurnClock deadline={deadline} />
          </button>
        ) : (
          <p className="muted">{t('maumau.abrechnung.wartet')}</p>
        )}
      </div>
    </div>
  );
}
