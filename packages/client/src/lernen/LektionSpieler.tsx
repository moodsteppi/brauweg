import { useEffect, useRef, useState } from 'react';

import { ApiError, api } from '../api';
import { Lerntisch } from './Lerntisch';
import { CardFront } from '../CardFace';
import type { Deck } from '../decks';
import { kartenBild } from '../figuren3d/grafik-neu';
import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { spiele } from '../klang';
import { Pinguin } from '../pinguin';
import type { Card } from '../protocol';
import { imUmfang } from '../umfang';
import { merkeGefeiert } from './gefeiert';
import { Flamme } from './Flamme';
import { LERN_NAMEN, type Lektion, type LernSchritt, type LernStichKarte, type Spieltag } from './sicht';
import { lernUebung, lernUebungText, type LernSpiel } from './spiele';

/**
 * Eine Lektion des Lernpfads, Schritt fuer Schritt (Emile, 17.10.2026).
 *
 * Gebaut nach dem Duolingo-Muster: oben ein Fortschrittsbalken, in der Mitte
 * genau eine Aufgabe, unten ein Streifen, der nach dem Tipp gruen („Richtig")
 * oder rot („Nicht ganz") aufgeht. Bei einem Fehler bleibt man auf dem
 * Schritt und versucht es nochmal — der Hinweis sagt, wohin man schauen soll,
 * nicht was richtig ist.
 *
 * Was richtig ist, steht in der Lektion selbst (`richtig`), ausgerechnet vom
 * Modul (game-doppelkopf/src/lernen.ts, game-tafelrunde/src/lernen.ts). Hier
 * wird nur verglichen.
 */

/**
 * `fehlt`: Bei „alle antippen" war nichts Falsches dabei, aber eine erlaubte
 * Karte fehlte noch — dann heisst es „Fast!" statt des Hinweises.
 */
type Antwort = { stimmt: boolean; fehlt?: boolean };

/**
 * Der Tutorial-Knopf der Startseite (Robin, 06.12.2026): Lektionen direkt
 * hintereinander, ohne Lernpfad-Übersicht und ohne Serie/Flamme/Belohnung —
 * „einfach direkt spielen". Gemalt wie die Startseite: das Bild des Spiels
 * weichgezeichnet dahinter, Tafel und Holz statt flacher Farbflächen.
 */
export interface TutorialRahmen {
  /** Nummer dieser Lektion, ab 1. */
  nr: number;
  von: number;
  /** Bild des Spiels für den Hintergrund. */
  bild: string;
  /** Zur nächsten Lektion; null nach der letzten. */
  onNaechste: (() => void) | null;
}

export function LektionSpieler({
  spiel = 'doppelkopf',
  lektionId,
  deck,
  onClose,
  onGeschafft,
  onUebung,
  onAnziehen,
  tutorial,
}: {
  spiel?: LernSpiel;
  lektionId: string;
  deck: Deck;
  onClose: () => void;
  /** Der Server hat den Spieltag eingetragen. */
  onGeschafft: (tag: Spieltag) => void;
  /** Uebungslektion: die Runde am Tisch starten. */
  onUebung: () => Promise<void>;
  /** Belohnung gleich anziehen; meldet zurueck, damit der Kopf neu laedt. */
  onAnziehen: () => void;
  tutorial?: TutorialRahmen;
}): React.JSX.Element {
  const [lektion, setLektion] = useState<Lektion | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [antwort, setAntwort] = useState<Antwort | null>(null);
  /** Was zuletzt getippt wurde — Kartenkennung oder Antwortnummer. */
  const [gewaehlt, setGewaehlt] = useState<number | null>(null);
  /** „Alle antippen" (`alle` im Schritt): die markierten Karten, noch ungeprueft. */
  const [markiert, setMarkiert] = useState<number[]>([]);
  const [fehlversuche, setFehlversuche] = useState(0);
  const [ergebnis, setErgebnis] = useState<Spieltag | null>(null);
  const [startet, setStartet] = useState(false);
  const gemeldet = useRef(false);

  useEffect(() => {
    let lebt = true;
    api
      .lektion(lektionId, spiel)
      .then((l) => lebt && setLektion(l))
      .catch((err: unknown) => lebt && setFehler(err instanceof ApiError ? t(err.messageKey) : t('lernen.lektion.fehler')));
    return () => {
      lebt = false;
    };
  }, [lektionId, spiel]);

  const anzahl = lektion?.schritte.length ?? 0;
  // Eine Lektion ohne Schritte ist nie „geschafft" — sonst meldete sie sich
  // beim Oeffnen sofort als erledigt.
  const amEnde = lektion !== null && anzahl > 0 && index >= anzahl;

  // Am Ende einmal melden — an der Kennung und dem Ende haengen, nicht an Objekten.
  useEffect(() => {
    if (!amEnde || !lektion || lektion.uebung || gemeldet.current) return;
    gemeldet.current = true;
    api
      .lektionFertig(lektion.id, spiel)
      .then((tag) => {
        setErgebnis(tag);
        onGeschafft(tag);
        // Hier wird schon gefeiert — der Start soll es nicht noch einmal tun (Feier.tsx).
        // Das Tutorial zeigt keine Belohnung, also feiert dann der Start.
        if (tag.belohnung && !tutorial) merkeGefeiert();
        spiele(tag.belohnung && !tutorial ? 'truhe' : 'sieg');
      })
      .catch((err: unknown) => {
        gemeldet.current = false;
        setFehler(err instanceof ApiError ? t(err.messageKey) : t('lernen.lektion.meldefehler'));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amEnde, lektion?.id]);

  const schritt = lektion && !amEnde ? lektion.schritte[index]! : null;
  // Die Übung ist ein Tisch dieses Spiels: Ohne das Spiel im Umfang gibt es
  // sie nicht (der Server lehnt sie dann ab, umfang.ts im Server).
  const mitTisch = imUmfang(spiel);

  const pruefe = (stimmt: boolean, wert: number): void => {
    if (antwort?.stimmt) return;
    setGewaehlt(wert);
    setAntwort({ stimmt });
    if (!stimmt) setFehlversuche((n) => n + 1);
    spiele(stimmt ? 'stich-ein' : 'fehler');
  };

  /**
   * Alle markierten Karten auf einmal pruefen. Richtig ist es nur, wenn GENAU
   * die erlaubten markiert sind — die Menge kommt aus der Lektion, hier wird
   * nur verglichen.
   */
  const pruefeAlle = (richtig: readonly number[]): void => {
    if (antwort?.stimmt || markiert.length === 0) return;
    const soll = new Set(richtig);
    const falsche = markiert.some((id) => !soll.has(id));
    const stimmt = !falsche && markiert.length === soll.size;
    setAntwort({ stimmt, fehlt: !stimmt && !falsche });
    if (!stimmt) setFehlversuche((n) => n + 1);
    spiele(stimmt ? 'stich-ein' : 'fehler');
  };

  const umschalten = (id: number): void => {
    if (antwort) return;
    setMarkiert((alt) => (alt.includes(id) ? alt.filter((x) => x !== id) : [...alt, id]));
  };

  const weiter = (): void => {
    setAntwort(null);
    setGewaehlt(null);
    setMarkiert([]);
    setIndex((i) => i + 1);
  };

  /** Die Markierung bleibt stehen: Man soll sie verbessern, nicht neu anfangen. */
  const nochmal = (): void => {
    setAntwort(null);
    setGewaehlt(null);
  };

  const mehrfach = schritt?.art === 'waehlen' && schritt.alle === true;

  const fortschritt = anzahl === 0 ? 0 : Math.min(1, (index + (antwort?.stimmt ? 1 : 0)) / anzahl);

  return (
    <div
      className={`hb-voll ln-lektion${tutorial ? ' ln-tut' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={lektion?.titel ?? t('lernen.lektion')}
      style={tutorial ? ({ '--ln-bild': `url('${tutorial.bild}')` } as React.CSSProperties) : undefined}
    >
      <header className="ln-lektion-kopf">
        <button type="button" className="hb-rund" onClick={onClose} aria-label={t('lernen.lektion.schliessen')}>
          <svg viewBox="0 0 24 24" className="hb-ic" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div
          className="ln-balken"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={anzahl}
          aria-valuenow={Math.min(index, anzahl)}
          aria-label={t('lernen.lektion.fortschritt')}
        >
          <span style={{ width: `${Math.round(fortschritt * 100)}%` }} />
        </div>
        {tutorial && (
          <span className="ln-tut-nr" aria-label={tf('lernen.lektion.nr', { nr: tutorial.nr, von: tutorial.von })}>
            {tutorial.nr}/{tutorial.von}
          </span>
        )}
      </header>

      <div className="ln-lektion-rolle">
        {fehler && (
          <p className="hb-fehler" role="alert">
            {fehler}
          </p>
        )}
        {!lektion && !fehler && <p className="hb-laden">{t('lernen.lektion.laedt')}</p>}
        {schritt && (
          <SchrittAnsicht
            key={index}
            schritt={schritt}
            deck={deck}
            gewaehlt={gewaehlt}
            markiert={markiert}
            antwort={antwort}
            gesperrt={antwort?.stimmt === true}
            onKarte={(karte) => {
              if (schritt.art !== 'waehlen') return;
              if (schritt.alle) umschalten(karte.id);
              else pruefe(schritt.richtig.includes(karte.id), karte.id);
            }}
            onAntwort={(nr) => schritt.art === 'frage' && pruefe(nr === schritt.richtig, nr)}
          />
        )}
        {amEnde && lektion?.uebung && (
          <div className="ln-ende">
            <img className="ln-ende-bild" src={`/hub/banner-${spiel}.webp`} alt="" />
            {mitTisch ? (
              <>
                <h2>{t('lernen.lektion.bereit')}</h2>
                <p>{lernUebungText(spiel)}</p>
              </>
            ) : (
              <>
                <h2>{t('lernen.lektion.ende')}</h2>
                <p>{lernUebung(spiel, 'keinTisch')}</p>
              </>
            )}
          </div>
        )}
        {amEnde && !lektion?.uebung && ergebnis && !tutorial && <Ergebnis tag={ergebnis} fehlversuche={fehlversuche} />}
        {amEnde && !lektion?.uebung && ergebnis && tutorial && (
          <div className="ln-ende">
            <img className="ln-ende-bild" src={tutorial.bild} alt="" />
            <h2>{tutorial.onNaechste ? t('lernen.lektion.geschafft') : t('lernen.tutorial.geschafft')}</h2>
            <p>{tutorial.onNaechste ? lektion?.titel : tn('lernen.tutorial.durch', tutorial.von)}</p>
            <p className="ln-fehlerzahl">
              {fehlversuchText(fehlversuche)}
            </p>
          </div>
        )}
        {amEnde && !lektion?.uebung && !ergebnis && !fehler && <p className="hb-laden">{t('lernen.lektion.wirdEingetragen')}</p>}
      </div>

      <footer className={`ln-fuss${antwort ? (antwort.stimmt ? ' is-richtig' : ' is-falsch') : ''}`}>
        {schritt && antwort && schritt.art !== 'erklaerung' && (
          <div className="ln-rueckmeldung" role="status">
            <strong>{antwort.stimmt ? t('lernen.lektion.richtig') : t('lernen.lektion.falsch')}</strong>
            <span>
              {antwort.stimmt
                ? schritt.merke
                : antwort.fehlt
                  ? t('lernen.lektion.fast')
                  : schritt.hinweis}
            </span>
          </div>
        )}
        {schritt?.art === 'erklaerung' && (
          <button type="button" className="hb-kn is-gold is-haupt is-breit" onClick={weiter}>
            {t('lernen.weiter')}
          </button>
        )}
        {mehrfach && !antwort && schritt?.art === 'waehlen' && (
          <button
            type="button"
            className="hb-kn is-gold is-haupt is-breit"
            disabled={markiert.length === 0}
            onClick={() => pruefeAlle(schritt.richtig)}
          >
            {markiert.length === 0 ? t('lernen.lektion.antippen') : t('lernen.lektion.pruefen')}
          </button>
        )}
        {schritt && schritt.art !== 'erklaerung' && antwort?.stimmt && (
          <button type="button" className="hb-kn is-haupt is-breit ln-kn-gruen" onClick={weiter}>
            {t('lernen.weiter')}
          </button>
        )}
        {schritt && antwort && !antwort.stimmt && (
          <button type="button" className="hb-kn is-haupt is-breit ln-kn-rot" onClick={nochmal}>
            {t('lernen.lektion.nochmal')}
          </button>
        )}
        {amEnde && lektion?.uebung && mitTisch && (
          <button
            type="button"
            className="hb-kn is-gold is-haupt is-breit"
            disabled={startet}
            onClick={() => {
              setStartet(true);
              void onUebung().catch((err: unknown) => {
                setStartet(false);
                setFehler(err instanceof ApiError ? t(err.messageKey) : t('lernen.fehler.tisch'));
              });
            }}
          >
            {startet ? t('lernen.lektion.tischWirdGedeckt') : lernUebung(spiel, 'starten')}
          </button>
        )}
        {amEnde && lektion?.uebung && !mitTisch && (
          <button type="button" className="hb-kn is-gold is-haupt is-breit" onClick={onClose}>
            {t('lernen.weiter')}
          </button>
        )}
        {amEnde && ergebnis && tutorial && (
          <button type="button" className="hb-kn is-gold is-haupt is-breit" onClick={tutorial.onNaechste ?? onClose}>
            {tutorial.onNaechste ? t('lernen.lektion.naechste') : t('lernen.lektion.fertig')}
          </button>
        )}
        {amEnde && ergebnis && ergebnis.belohnung && !tutorial && (
          <button
            type="button"
            className="hb-kn is-gold is-haupt is-breit"
            onClick={() => {
              void Promise.all(ergebnis.pfad.outfit.map((id) => api.wear(id.startsWith('hut-') ? 'hut' : 'oberteil', id)))
                .then(onAnziehen)
                .catch(() => undefined)
                .finally(onClose);
            }}
          >
            {t('lernen.anziehen')}
          </button>
        )}
        {amEnde && ergebnis && !tutorial && (
          <button
            type="button"
            className={`hb-kn is-haupt is-breit${ergebnis.belohnung ? ' ln-kn-leise' : ' is-gold'}`}
            onClick={onClose}
          >
            {ergebnis.belohnung ? t('lernen.spaeter') : t('lernen.weiter')}
          </button>
        )}
      </footer>
    </div>
  );
}

function SchrittAnsicht({
  schritt,
  deck,
  gewaehlt,
  markiert,
  antwort,
  gesperrt,
  onKarte,
  onAntwort,
}: {
  schritt: LernSchritt;
  deck: Deck;
  gewaehlt: number | null;
  markiert: readonly number[];
  antwort: Antwort | null;
  gesperrt: boolean;
  onKarte: (karte: Card) => void;
  onAntwort: (nr: number) => void;
}): React.JSX.Element {
  return (
    <div className="ln-schritt">
      <span className="hb-label">{schritt.titel}</span>
      <p className="ln-text">{schritt.text}</p>
      {schritt.tisch && <Lerntisch tisch={schritt.tisch} deck={deck}/>}
      {schritt.bild && <img className="ln-bild" src={schritt.bild} alt="" />}
      {schritt.zeichen && <p className="ln-zeichen" aria-hidden="true">{schritt.zeichen}</p>}

      {schritt.art !== 'waehlen' && schritt.karten && schritt.karten.length > 0 && (
        <div className={`ln-reihe${schritt.karten.length > 6 ? ' is-dicht' : ''}`}>
          {schritt.karten.map((karte) => (
            <div className="pc ln-karte" key={karte.id}>
              <CardFront card={karte} deck={deck} />
            </div>
          ))}
        </div>
      )}

      {schritt.art !== 'waehlen' && schritt.einheiten && schritt.einheiten.length > 0 && <Recken ids={schritt.einheiten} />}

      {(schritt.art === 'waehlen' || (schritt.art === 'frage' && schritt.stich && schritt.stich.length > 0)) && (
        <Stich
          gelegt={schritt.art === 'waehlen' ? schritt.stich : schritt.stich ?? []}
          deck={deck}
          mitDir={schritt.art === 'waehlen'}
          meine={
            schritt.art === 'waehlen' && gesperrt && !schritt.alle
              ? schritt.hand.find((k) => k.id === gewaehlt) ?? null
              : null
          }
        />
      )}

      {schritt.art === 'waehlen' && (
        <div className="ln-hand" role="group" aria-label={t('lernen.lektion.deineKarten')}>
          {schritt.hand.map((karte) => {
            const istGewaehlt = gewaehlt === karte.id;
            const stimmt = schritt.richtig.includes(karte.id);
            const istMarkiert = markiert.includes(karte.id);
            // Mehrfach: markiert ist gold; nach dem Pruefen gruen, oder rot,
            // wenn die Karte nicht erlaubt war. Was fehlt, wird nicht verraten.
            const klasse = schritt.alle
              ? istMarkiert
                ? antwort?.stimmt
                  ? ' is-richtig'
                  : antwort && !stimmt
                    ? ' is-falsch'
                    : ' is-markiert'
                : ''
              : `${istGewaehlt ? (stimmt ? ' is-richtig' : ' is-falsch') : ''}${istGewaehlt && stimmt && gesperrt ? ' is-gelegt' : ''}`;
            return (
              <button
                type="button"
                key={karte.id}
                className={`ln-handkarte${klasse}`}
                aria-pressed={schritt.alle ? istMarkiert : undefined}
                disabled={schritt.alle ? antwort !== null : gesperrt && !istGewaehlt}
                onClick={() => {
                  spiele('karte-legen');
                  onKarte(karte);
                }}
              >
                <div className="pc ln-karte">
                  <CardFront card={karte} deck={deck} />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {schritt.art === 'frage' && (
        <div className={`ln-antworten${schritt.antworten.length > 3 ? ' is-raster' : ''}`}>
          {schritt.antworten.map((text, nr) => {
            const istGewaehlt = gewaehlt === nr;
            return (
              <button
                type="button"
                key={text}
                className={`ln-antwort${istGewaehlt ? (nr === schritt.richtig ? ' is-richtig' : ' is-falsch') : ''}`}
                disabled={gesperrt && !istGewaehlt}
                onClick={() => onAntwort(nr)}
              >
                {text}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Recken der Tafelrunde zur Anschauung: das Kartenbild aus dem neuen Satz
 * (grafik-neu.ts). Fehlt eins, bleibt der Platz leer statt eines weissen
 * Kastens (CLAUDE.md: kein `<img>` auf eine Datei, die es nicht gibt).
 */
function Recken({ ids }: { ids: readonly string[] }): React.JSX.Element {
  return (
    <div className="ln-recken" aria-hidden="true">
      {ids.map((id, i) => {
        const bild = kartenBild(id);
        return bild ? <img key={`${id}-${i}`} className="ln-recke" src={bild} alt="" /> : null;
      })}
    </div>
  );
}

/**
 * Der Stich auf grünem Filz, mit Namen darunter. `mitDir`: ein Platz für deine
 * Karte — leer, bis sie richtig gewählt ist, dann liegt sie dort (`meine`).
 */
function Stich({
  gelegt,
  deck,
  mitDir,
  meine,
}: {
  gelegt: readonly LernStichKarte[];
  deck: Deck;
  mitDir: boolean;
  meine: Card | null;
}): React.JSX.Element {
  return (
    <div className="ln-filz">
      {gelegt.map((g) => (
        <figure key={g.karte.id} className="ln-gelegt">
          <div className="pc ln-karte">
            <CardFront card={g.karte} deck={deck} />
          </div>
          <figcaption>{g.sitz === 0 ? t('lernen.lektion.du') : LERN_NAMEN[g.sitz]}</figcaption>
        </figure>
      ))}
      {mitDir && (
        <figure className={`ln-gelegt${meine ? ' is-meine' : ' is-frei'}`}>
          {meine ? (
            <div className="pc ln-karte">
              <CardFront card={meine} deck={deck} />
            </div>
          ) : (
            <div className="ln-platz" aria-hidden="true">
              ?
            </div>
          )}
          <figcaption>{t('lernen.lektion.du')}</figcaption>
        </figure>
      )}
    </div>
  );
}

function fehlversuchText(n: number): string {
  return n === 0 ? t('lernen.lektion.fehlerfrei') : tn('lernen.lektion.fehlversuche', n);
}

function Ergebnis({ tag, fehlversuche }: { tag: Spieltag; fehlversuche: number }): React.JSX.Element {
  const ziel = tag.pfad.ziel;
  return (
    <div className="ln-ende">
      {tag.belohnung ? (
        <>
          <div className="ln-feier-pinguin">
            <Pinguin getragen={{ hut: 'hut-doktorhut', oberteil: 'oberteil-meisterrobe' }} groesse={11} titel={t('lernen.meister.pinguin')} />
          </div>
          <h2>{t('lernen.meister.ausruf')}</h2>
          <p>{t('lernen.ergebnis.meister')}</p>
        </>
      ) : (
        <>
          <div className="ln-feier-flamme">
            <Flamme groesse={7} />
            <strong className="ln-feier-zahl">{tag.serie}</strong>
          </div>
          <h2>{t('lernen.lektion.geschafft')}</h2>
          <p>
            {tag.neuerTag
              ? tag.serie === 1
                ? t('lernen.ergebnis.beginnt')
                : tn('lernen.ergebnis.serie', tag.serie)
              : t('lernen.ergebnis.schonGespielt')}
            {tag.geschuetzt && ` ${t('lernen.ergebnis.geschuetzt')}`}
          </p>
          {tag.serie < ziel && !tag.pfad.belohnt && (
            <p className="hb-klein">
              {tn('lernen.ergebnis.noch', ziel - tag.serie)}
            </p>
          )}
        </>
      )}
      <p className="ln-fehlerzahl">{fehlversuchText(fehlversuche)}</p>
    </div>
  );
}
