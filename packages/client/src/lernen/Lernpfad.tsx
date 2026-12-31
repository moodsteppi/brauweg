import { useCallback, useEffect, useState } from 'react';

import { ApiError, api } from '../api';
import type { Deck } from '../decks';
import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { spiele } from '../klang';
import { Pinguin } from '../pinguin';
import { Flamme } from './Flamme';
import { LektionSpieler } from './LektionSpieler';
import type { LernpfadAnsicht } from './sicht';
import { hatLernpfad, LERN_SPIELE, lernName, lernTitel, lernUebung, lernUebungText, type LernSpiel } from './spiele';
import { imUmfang } from '../umfang';
import './lernen.css';

/**
 * „Doppelkopf lernen" — der Pfad (Emile, 17.10.2026; seit dem 23.10. auch im Web).
 *
 * Oben die Serie wie bei Duolingo: Flamme, Tageszahl, sieben Punkte bis zum
 * Outfit. Darunter die sieben Lektionen als Pfad. Gesperrt ist eine Lektion,
 * bis die vorige geschafft ist — „frei" heisst hier: so viele am Tag, wie man
 * mag, nicht in beliebiger Reihenfolge. Wer durch ist, haelt die Serie mit
 * einer Uebungsrunde.
 *
 * Wann die Serie waechst, entscheidet der Server (lernpfad.ts); hier steht nur,
 * was er sagt.
 *
 * Seit dem 03.12.2026 je Spiel (`spiel`, lernen/spiele.ts): eigene Lektionen,
 * dieselbe Serie und dasselbe Outfit.
 */
export function Lernpfad({
  spiel = 'doppelkopf',
  deck,
  onSpielwechsel,
  onClose,
  onUebung,
  onGeaendert,
}: {
  spiel?: LernSpiel;
  onSpielwechsel?: (spiel: LernSpiel) => void;
  deck: Deck;
  onClose: () => void;
  /** Der Uebungstisch steht — an den Tisch wechseln. */
  onUebung: (tableId: string) => void;
  /** Serie oder Kleiderschrank haben sich geaendert: `me` neu laden. */
  onGeaendert: () => void;
}): React.JSX.Element {
  const [pfad, setPfad] = useState<LernpfadAnsicht | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [offen, setOffen] = useState<string | null>(null);

  const laden = useCallback(() => {
    api
      .lernpfad(spiel)
      .then(setPfad)
      .catch((err: unknown) => setFehler(err instanceof ApiError ? t(err.messageKey) : t('lernen.pfad.fehler')));
  }, [spiel]);

  useEffect(() => {
    spiele('blatt-auf');
    laden();
  }, [laden]);

  const starteUebung = async (): Promise<void> => {
    const { tableId } = await api.lernUebung(spiel);
    onUebung(tableId);
  };

  const serie = pfad?.serie;
  const ziel = pfad?.ziel ?? 7;
  const aktuelle = pfad?.lektionen.find((l) => !l.erledigt) ?? null;
  const allesGeschafft = pfad !== null && aktuelle === null;

  return (
    <div className="hb-voll ln" role="dialog" aria-modal="true" aria-label={lernTitel(spiel)}>
      <header className="hb-voll-kopf">
        <button type="button" className="hb-rund" onClick={onClose} aria-label={t('lernen.schliessen')}>
          <svg viewBox="0 0 24 24" className="hb-ic" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className="hb-voll-titel">
          <h1>{lernTitel(spiel)}</h1>
          <span>{t('lernen.pfad.unter')}</span>
        </div>
        <span className="hb-pill is-gross ln-pill" aria-label={tn('lernen.serie.pille', serie?.serie ?? 0)}>
          <Flamme aus={!serie?.heuteGespielt} groesse={1.5} />
          {serie?.serie ?? 0}
        </span>
      </header>

      <div className="hb-voll-rolle">
        {onSpielwechsel && <nav className="ln-kurswahl" aria-label={t('lernen.pfad.wahl')}>
          {Object.keys(LERN_SPIELE).filter(hatLernpfad).filter(id => id === spiel || imUmfang(id)).map(id => (
            <button type="button" className="hb-kn" key={id} aria-pressed={id === spiel} onClick={() => onSpielwechsel(id)}>
              {lernName(id)}
            </button>
          ))}
        </nav>}
        {fehler && (
          <p className="hb-fehler" role="alert">
            {fehler}
          </p>
        )}
        {!pfad && !fehler && <p className="hb-laden">{t('lernen.pfad.laedt')}</p>}

        {pfad && serie && (
          <section className="ln-serie" aria-label={t('lernen.serie.label')}>
            <div className="ln-serie-kopf">
              <Flamme aus={!serie.heuteGespielt} groesse={3.2} />
              <div>
                <strong className="ln-serie-zahl">
                  {tn('lernen.tage', serie.serie)}
                </strong>
                <span className="ln-serie-text">{serienText(serie)}</span>
              </div>
            </div>
            <ol className="ln-punkte" aria-label={tf('lernen.serie.punkte', { n: Math.min(serie.serie, ziel), ziel })}>
              {Array.from({ length: ziel }, (_, i) => (
                <li key={i} className={i < Math.min(serie.serie, ziel) ? 'is-voll' : undefined}>
                  {i + 1}
                </li>
              ))}
            </ol>
            <span className="ln-schutz">
              <SchildZeichen />
              {serie.schutzFrei ? t('lernen.schutz.frei') : t('lernen.schutz.verbraucht')}
            </span>
          </section>
        )}

        {pfad && (
          <section className={`ln-belohnung${pfad.belohnt ? ' is-frei' : ''}`} aria-label={t('lernen.belohnung.label')}>
            <Pinguin getragen={{ hut: 'hut-doktorhut', oberteil: 'oberteil-meisterrobe' }} groesse={6.5} titel={t('lernen.meister.pinguin')} />
            <div>
              <span className="hb-label">{pfad.belohnt ? t('lernen.belohnung.frei') : tn('lernen.belohnung.nach', ziel)}</span>
              <strong>{t('lernen.meister')}</strong>
              <span className="hb-klein">
                {pfad.belohnt
                  ? t('lernen.belohnung.schrank')
                  : t('lernen.belohnung.nurSerie')}
              </span>
            </div>
          </section>
        )}

        {pfad && (
          <ol className="ln-pfad">
            {pfad.lektionen.map((lektion, i) => {
              const frei = lektion.erledigt || i === 0 || pfad.lektionen[i - 1]!.erledigt;
              const istAktuell = lektion.id === aktuelle?.id;
              return (
                <li key={lektion.id} className={`ln-station is-${['links', 'mitte', 'rechts', 'mitte'][i % 4]}`}>
                  <button
                    type="button"
                    className={`ln-knoten${lektion.erledigt ? ' is-erledigt' : ''}${istAktuell ? ' is-aktuell' : ''}${frei ? '' : ' is-gesperrt'}`}
                    disabled={!frei}
                    onClick={() => setOffen(lektion.id)}
                    aria-label={stationText(i + 1, lektion.titel, lektion.erledigt, frei)}
                  >
                    <span className="ln-knoten-inhalt" aria-hidden="true">
                      {lektion.erledigt ? <HakenZeichen /> : frei ? (lektion.uebung ? <KartenZeichen /> : i + 1) : <SchlossZeichen />}
                    </span>
                    {istAktuell && <span className="ln-start">{t('lernen.pfad.start')}</span>}
                  </button>
                  <span className="ln-station-text">
                    <strong>{lektion.titel}</strong>
                    <span>{lektion.kurz}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        {allesGeschafft && (
          <section className="ln-weiter">
            <strong>{t('lernen.pfad.geschafft')}</strong>
            <span className="hb-klein">
              {lernUebungText(spiel)}
            </span>
            <button
              type="button"
              className="hb-kn is-gold is-haupt is-breit"
              onClick={() => LERN_SPIELE[spiel].uebung === 'quiz' ? setOffen(pfad.lektionen.at(-1)!.id) : void starteUebung().catch((err: unknown) => setFehler(err instanceof ApiError ? t(err.messageKey) : t('lernen.fehler.tisch')))}
            >
              {lernUebung(spiel, 'spielen')}
            </button>
          </section>
        )}
      </div>

      {offen && (
        <LektionSpieler
          // Je Lektion ein frischer Spieler: Ohne `key` behielt er beim Wechsel
          // den Schrittzaehler der vorigen Lektion, und die neue stand sofort
          // „am Ende" — und meldete sich als geschafft, ohne gespielt zu sein.
          key={offen}
          spiel={spiel}
          lektionId={offen}
          deck={deck}
          onClose={() => {
            setOffen(null);
            spiele('blatt-zu');
          }}
          onGeschafft={(tag) => {
            setPfad(tag.pfad);
            onGeaendert();
          }}
          onUebung={starteUebung}
          onAnziehen={onGeaendert}
        />
      )}
    </div>
  );
}

/** Der Stand gehört in denselben Satz — angehängt („…, geschafft") läge die deutsche Stellung über jeder Sprache. */
function stationText(nr: number, titel: string, erledigt: boolean, frei: boolean): string {
  if (erledigt) return tf('lernen.pfad.station.geschafft', { nr, titel });
  if (!frei) return tf('lernen.pfad.station.gesperrt', { nr, titel });
  return tf('lernen.pfad.station', { nr, titel });
}

function serienText(serie: LernpfadAnsicht['serie']): string {
  if (serie.heuteGespielt) return t('lernen.serie.heute');
  if (serie.brauchtSchutz) return t('lernen.serie.verpasst');
  if (serie.serie > 0) return t('lernen.serie.offen');
  return t('lernen.serie.neu');
}

function HakenZeichen(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function SchlossZeichen(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function KartenZeichen(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <rect x="4" y="5" width="10" height="14" rx="2" transform="rotate(-10 9 12)" />
      <rect x="10" y="5" width="10" height="14" rx="2" transform="rotate(10 15 12)" />
    </svg>
  );
}

function SchildZeichen(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="hb-ic" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
    </svg>
  );
}
