import { useEffect, useRef, useState } from 'react';

import { CardBack, CardFront } from '../CardFace';
import { Ladekreis } from '../Ladekreis';
import type { Deck } from '../decks';
import { szeneBild } from '../szenen';
import type { BaseGameView, ViewMessage } from '../protocol';
import { partieEnde, PartyEnd, TurnClock, Wartebereich } from '../tisch';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { useTable } from '../useTable';
import { KtEigenesBild, KtFigur, KtRaum, KtTisch } from '../kartentisch/Kartentisch';
import { haltungVon, useSitzHaltungen, type SitzSignal } from '../kartentisch/haltung';
import { figurenAmTisch } from '../kartentisch/pinguine';
import type {
  BauernskatSicht,
  BauernskatZug,
  GelegtSicht,
  Karte,
  Spielart,
  StapelSicht,
} from '../minispiele/bauernskat/sicht';
import '../minispiele/bauernskat/bauernskat.css';
import { BauernskatRegelwerk } from '../minispiele/bauernskat/Regelwerk';
import { RegelBlattTisch, RegelKnopf } from '../tisch-regeln/TischRegeln';

/**
 * Der Bauernskat-Tisch (seit dem 04.12.2026, Türchen 23).
 *
 * Es gibt keine Hand: Vor jeder Person liegen acht Stapel, eine verdeckte
 * Karte und darauf eine offene. Der Gegner sitzt als Pinguin hinter der
 * fernen Tischkante, seine Auslage liegt offen davor — man muss sie lesen
 * können, denn was er offen hat, muss er bedienen (Quiz „Die Auslage lesen“).
 *
 * Der Tisch bildet keine Regel nach: Spielbar ist, was `legal` nennt,
 * angesagt wird, was `ansagen` anbietet. Verdeckte Karten schickt der Server
 * gar nicht, hier wird nur ein Rücken gemalt, wo `verdeckt` steht.
 */
export function BauernskatTable({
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
    useTable<BauernskatSicht>(tableId, 'bauernskat');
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

  /*
   * Der letzte Stich bleibt kurz liegen. Der Server räumt ihn sofort ab, und
   * gegen einen Bot sähe man sonst die eigene Karte nie neben seiner. Der
   * Schlüssel ist die Zahl der Stiche, nicht die Sicht (CLAUDE.md: Effekte an
   * einen Schlüssel hängen, nicht an ein Objekt).
   */
  const stichZahl = v ? (v.stiche[0] ?? 0) + (v.stiche[1] ?? 0) : 0;
  const [zeigeLetzten, setZeigeLetzten] = useState(false);
  const ersterBlick = useRef(true);
  useEffect(() => {
    if (ersterBlick.current) {
      ersterBlick.current = false;
      return;
    }
    if (stichZahl === 0) return;
    setZeigeLetzten(true);
    const uhr = window.setTimeout(() => setZeigeLetzten(false), 1400);
    return () => window.clearTimeout(uhr);
  }, [stichZahl]);

  const [abrechnungWeg, setAbrechnungWeg] = useState(false);
  const [regelnOffen, setRegelnOffen] = useState(false);
  useEffect(() => {
    if (!v?.pause) setAbrechnungWeg(false);
  }, [v?.pause]);

  // Pinguine: vor den frühen Returns (Hook-Regel).
  const sitze = [0, 1];
  const signale = new Map<number, SitzSignal>();
  for (const seat of sitze) {
    signale.set(seat, {
      ansagen: v && v.phase !== 'ansage' && v.vorhand === seat && v.spielart ? 1 : 0,
      stiche: v?.stiche[seat] ?? 0,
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
        <Ladekreis text={error ?? t('bauernskat.verbinde')} />
      </div>
    );
  }

  const ende = partieEnde(view, v.fertig, table, { gespielt: v.verlauf.length, geplant: v.runden });
  // Endet die Partie mit einer Abrechnung, bleibt die stehen, bis man sie wegtippt.
  const schlussblatt = ende.abgebrochen && v.pause && !!v.ergebnis && !abrechnungWeg;
  if (ende.vorbei && !schlussblatt) {
    // PartyEnd liest nur die gemeinsamen Felder; die Sicht heisst hier deutsch.
    const endsicht: ViewMessage<BaseGameView> = {
      ...view,
      view: {
        roundIndex: v.runde - 1,
        totalRounds: v.runden,
        scores: { 0: v.punkte[0] ?? 0, 1: v.punkte[1] ?? 0 },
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
        kt={{ spiel: 'bauernskat', figuren }}
        abbruch={ende.abgebrochen ? { grund: ende.grund, runden: v.verlauf.length } : undefined}
      />
    );
  }

  if (!v.phase) {
    return (
      <div className="doko">
        <img className="doko-bg" src={szeneBild(szene)} alt="" draggable={false} />
        <Ladekreis text={t('bauernskat.neueRunde')} />
      </div>
    );
  }

  const ich = v.ich ?? 0;
  const gegner = 1 - ich;
  const legal = new Set(v.legal);
  const sende = (zug: BauernskatZug): void => send(zug as never);
  const ichDran = v.amZug === ich && !v.zuschauer;

  let status: string;
  if (v.phase === 'ansage') {
    status = v.ansagen.length > 0 ? t('bauernskat.ansage.du') : tf('bauernskat.ansage.warte', { name: nameOf(v.vorhand) });
  } else if (ichDran) {
    status = v.stich.length === 1 ? t('bauernskat.zug.bedienen') : t('bauernskat.zug.du');
  } else {
    status = v.amZug !== null ? tf('bauernskat.zug.warte', { name: nameOf(v.amZug) }) : '';
  }

  const stichAnzeige: readonly GelegtSicht[] =
    v.stich.length > 0 ? v.stich : zeigeLetzten && v.letzterStich ? v.letzterStich.karten : [];
  const zeigtLetzten = v.stich.length === 0 && stichAnzeige.length > 0;
  const h = haltungVon(haltungen, gegner);

  return (
    <div className="doko kt kt--bauernskat bs">
      <KtRaum spiel="bauernskat" />

      <header className="doko-top">
        <button className="doko-icon" onClick={onLeave} aria-label={t('bauernskat.zurueck')}>
          ‹
        </button>
        <div className="doko-top-mid">
          <strong>{tf('bauernskat.runde', { nr: v.runde, von: v.runden })}</strong>
          <span className="muted" role="status">
            {status}
          </span>
        </div>
        {v.spielart ? (
          <span className={`bs-trumpf bs-trumpf--${v.spielart}`} title={t(`bauernskat.trumpf.${v.spielart}`)}>
            {SYMBOL[v.spielart]}
            <span className="bs-trumpf-text">{t(`bauernskat.trumpf.${v.spielart}`)}</span>
          </span>
        ) : null}
        <RegelKnopf label={t('bauernskat.regelwerk')} onClick={() => setRegelnOffen(true)} />
      </header>
      {regelnOffen && (
        <RegelBlattTisch
          titel={t('bauernskat.regelwerk.titel')}
          schliessen={t('bauernskat.regelwerk.zu')}
          onClose={() => setRegelnOffen(false)}
        >
          <BauernskatRegelwerk runden={v.runden} schneiderSchwarz={v.schneiderSchwarz} />
        </RegelBlattTisch>
      )}

      <div className="doko-felt seats-2">
        <KtTisch spiel="bauernskat" szene={szene} />
        <KtFigur
          slot="top"
          figur={figuren.get(gegner) ?? 'basis'}
          haltung={h.haltung}
          anlass={h.anlass}
          zustand={{
            aktiv: v.amZug === gegner,
            partei: v.vorhand === gegner ? 'allein' : null,
            weg: v.verlassen.includes(gegner),
            sieger: !!v.ergebnis && v.ergebnis.gewinner === gegner,
          }}
        />

        <div className="bs-brett">
          <Schild
            name={spielerName(nameOf(gegner), table?.seats.find((s) => s.seat === gegner)?.accountId)}
            punkte={v.punkte[gegner] ?? 0}
            augen={v.augen[gegner] ?? 0}
            vorhand={v.vorhand === gegner}
            aktiv={v.amZug === gegner}
            zuruf={emotes[gegner] ?? null}
          />
          <Auslage stapel={v.stapel[gegner] ?? []} deck={deck} legal={null} onSpiel={() => undefined} />

          <div className={`bs-mitte${zeigtLetzten ? ' is-letzter' : ''}`} aria-live="polite">
            {stichAnzeige.map((g) => (
              <div key={g.karte.id} className={`bs-stichkarte ${g.sitz === ich ? 'is-mein' : 'is-sein'}`}>
                <div className="pc bs-karte">
                  <CardFront card={g.karte} deck={deck} />
                </div>
              </div>
            ))}
            {zeigtLetzten && <span className="bs-mitte-schild">{t('bauernskat.letzterStich')}</span>}
          </div>

          <Auslage
            stapel={v.stapel[ich] ?? []}
            deck={deck}
            legal={ichDran ? legal : null}
            onSpiel={(id) => sende({ type: 'karte', karte: id })}
          />
          <Schild
            name={<span>{v.zuschauer ? nameOf(ich) : t('bauernskat.du')}</span>}
            punkte={v.punkte[ich] ?? 0}
            augen={v.augen[ich] ?? 0}
            vorhand={v.vorhand === ich}
            aktiv={ichDran}
            uhr={ichDran ? <TurnClock deadline={view.turnDeadline ?? null} /> : null}
            bild={!v.zuschauer ? <KtEigenesBild figur={figuren.get(ich) ?? 'basis'} aktiv={ichDran} klein /> : null}
          />
        </div>
      </div>

      {v.ansagen.length > 0 && (
        <div className="bs-ansage" role="group" aria-label={t('bauernskat.ansage.du')}>
          {v.ansagen.map((spiel) => (
            <button
              key={spiel}
              className={`bs-ansage-knopf bs-trumpf--${spiel}`}
              onClick={() => sende({ type: 'ansage', spiel })}
            >
              <b>{SYMBOL[spiel]}</b>
              {t(`bauernskat.spiel.${spiel}`)}
            </button>
          ))}
        </div>
      )}

      {v.pause && v.ergebnis && !abrechnungWeg && (
        <Abrechnung
          v={v}
          ich={ich}
          nameOf={nameOf}
          deadline={schlussblatt ? null : (view.interludeDeadline ?? null)}
          // Zuschauer haben `ich` nur als Blickrichtung (Sitz 0) — ohne die
          // Prüfung bekamen sie Sitz 0s Weiter-Knopf.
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

const SYMBOL: Record<Spielart, string> = { C: '♣', S: '♠', H: '♥', D: '♦', grand: 'B' };

function Schild({
  name,
  punkte,
  augen,
  vorhand,
  aktiv,
  uhr,
  bild,
  zuruf,
}: {
  name: React.ReactNode;
  punkte: number;
  augen: number;
  vorhand: boolean;
  aktiv: boolean;
  uhr?: React.ReactNode;
  bild?: React.ReactNode;
  zuruf?: string | null;
}): React.JSX.Element {
  return (
    <div className={`bs-schild${aktiv ? ' is-aktiv' : ''}`}>
      {bild}
      <span className="bs-schild-name">{name}</span>
      {vorhand && <span className="bs-marke">{t('bauernskat.vorhand')}</span>}
      <span className="bs-schild-zahl">{tf('bauernskat.augen', { augen })}</span>
      <b className="bs-schild-punkte">{tf('bauernskat.punkte', { punkte })}</b>
      {uhr}
      {zuruf && <span className="doko-blase bs-zuruf">{zuruf}</span>}
    </div>
  );
}

/** Acht Stapel. `legal` ist nur gesetzt, wenn diese Auslage gerade spielen darf. */
function Auslage({
  stapel,
  deck,
  legal,
  onSpiel,
}: {
  stapel: readonly StapelSicht[];
  deck: Deck;
  legal: ReadonlySet<number> | null;
  onSpiel: (id: number) => void;
}): React.JSX.Element {
  return (
    <div className="bs-auslage">
      {stapel.map((s, i) => {
        const offen: Karte | null = s.oben ?? s.unten;
        const spielbar = !!offen && !!legal && legal.has(offen.id);
        const gesperrt = !!offen && !!legal && !legal.has(offen.id);
        return (
          <div key={i} className={`bs-stapel${spielbar ? ' is-spielbar' : ''}${gesperrt ? ' is-gesperrt' : ''}`}>
            {(s.verdeckt || s.ungeteilt) && (
              <div className={`pc bs-karte bs-unten${s.oben ? '' : ' is-frei'}`} aria-label={t('bauernskat.verdeckt')}>
                <CardBack deck={deck} />
              </div>
            )}
            {!s.verdeckt && s.unten && !s.oben && (
              <KartenKnopf karte={s.unten} deck={deck} spielbar={spielbar} unten onSpiel={onSpiel} />
            )}
            {s.oben && <KartenKnopf karte={s.oben} deck={deck} spielbar={spielbar} onSpiel={onSpiel} />}
          </div>
        );
      })}
    </div>
  );
}

function KartenKnopf({
  karte,
  deck,
  spielbar,
  unten = false,
  onSpiel,
}: {
  karte: Karte;
  deck: Deck;
  spielbar: boolean;
  unten?: boolean;
  onSpiel: (id: number) => void;
}): React.JSX.Element {
  const klasse = `pc bs-karte ${unten ? 'bs-unten is-offen' : 'bs-oben'}`;
  if (!spielbar) {
    return (
      <div className={klasse}>
        <CardFront card={karte} deck={deck} />
      </div>
    );
  }
  return (
    <button className={`${klasse} is-spielbar`} onClick={() => onSpiel(karte.id)}>
      <CardFront card={karte} deck={deck} />
    </button>
  );
}

function Abrechnung({
  v,
  ich,
  nameOf,
  deadline,
  kannWeiter,
  onWeiter,
}: {
  v: BauernskatSicht;
  ich: number;
  nameOf: (seat: number) => string;
  deadline: number | null;
  kannWeiter: boolean;
  onWeiter: () => void;
}): React.JSX.Element {
  const e = v.ergebnis!;
  const stufe = e.wert / e.grundwert;
  const gleich = e.augen[0] === 60 && e.augen[1] === 60;
  const reihe = v.zuschauer ? [0, 1] : [ich, 1 - ich];
  return (
    <div className="bs-abrechnung" role="dialog" aria-modal="true">
      <div className="bs-abrechnung-blatt">
        <h2>{tf('bauernskat.abrechnung.titel', { nr: e.runde, spiel: t(`bauernskat.spiel.${e.spielart}`) })}</h2>
        <p className="bs-abrechnung-sieger">
          {e.gewinner === ich && !v.zuschauer
            ? t('bauernskat.abrechnung.gewinnstDu')
            : tf('bauernskat.abrechnung.gewinnt', { name: nameOf(e.gewinner) })}
        </p>
        {gleich && <p className="muted">{t('bauernskat.abrechnung.gleich')}</p>}
        <table className="bs-abrechnung-tabelle">
          <thead>
            <tr>
              <th />
              {reihe.map((s) => (
                <th key={s}>{s === ich && !v.zuschauer ? t('bauernskat.du') : nameOf(s)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>{t('bauernskat.abrechnung.augen')}</th>
              {reihe.map((s) => (
                <td key={s}>{e.augen[s]}</td>
              ))}
            </tr>
            <tr>
              <th>{t('bauernskat.abrechnung.stiche')}</th>
              {reihe.map((s) => (
                <td key={s}>{e.stiche[s]}</td>
              ))}
            </tr>
            <tr>
              <th>{t('bauernskat.abrechnung.stand')}</th>
              {reihe.map((s) => (
                <td key={s}>
                  <b>{v.punkte[s]}</b>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
        <p className="bs-abrechnung-wert">
          {t('bauernskat.abrechnung.wert')}: <b>{e.wert}</b>{' '}
          <span className="muted">
            ({tf('bauernskat.abrechnung.rechnung', { grund: e.grundwert, stufe })}
            {e.schneider ? ` · ${t('bauernskat.abrechnung.schneider')}` : ''}
            {e.schwarz ? ` · ${t('bauernskat.abrechnung.schwarz')}` : ''})
          </span>
        </p>
        {kannWeiter ? (
          <button className="primary bs-weiter" onClick={onWeiter}>
            {t('bauernskat.abrechnung.weiter')} <TurnClock deadline={deadline} />
          </button>
        ) : (
          <p className="muted">{t('bauernskat.abrechnung.wartet')}</p>
        )}
      </div>
    </div>
  );
}
