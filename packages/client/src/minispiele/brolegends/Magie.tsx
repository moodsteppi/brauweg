/**
 * BroLegends: Fähigkeitenkarte und Händler (Tom, 08.12.2026: „ein cleaner, magischer Shop … Fantasy … nicht so
 * plain Graphic User Interfaces, sondern thematisch zum Spiel, so wie es in BroweGGames sonst auch ist").
 *
 * - **Fähigkeitenkarte:** die vier festen Fähigkeiten des Champions (Tom, 12.12.2026: „eine fixe Q, E, … R"),
 *   jede mit Text, Reichweite, Abklingzeit und dem Knopf zum Lernen oder Ausbauen. Die Fahne am Siegel zeigt den
 *   Rang; wo ein Punkt hinkann, weht sie golden.
 * - **Händler:** Gegenstände zum Zusammenbauen (Tom, 12.12.2026: „wie bei League of Legends Items, die man bauen
 *   kann"). Oben die Grundteile, darunter die fertigen Gegenstände, daneben die Tasche mit sechs Plätzen.
 *   Antippen zeigt, was ein Gegenstand bringt, woraus er gebaut wird und wozu ein Grundteil werden kann; Teile,
 *   die schon in der Tasche liegen, zieht der Händler vom Preis ab. Die Rahmen sind die goldenen aus dem Spind
 *   (`/start/spind/kachel-*.webp`).
 *
 * Keine Emojis (docs/BROLEGENDS.md): Alle Bildchen kommen aus `Zeichen.tsx`.
 */

import { useState } from 'react';

import { champion } from './kern/champions';
import { PLATZ_TASTE, PLATZ_ULT, RANG_MAX, beschreibe, faehigkeit, rangAb, reichweiteWort } from './kern/faehigkeiten';
import { GEGENSTAENDE, type Gegenstand, POSTEN, POSTEN_WOZU, TASCHE, VERKAUF_ANTEIL, WERT_INFO, WERT_REIHE, gegenstandNr, gegenstandWerte, kaufPlan, taschenWerte, wertText, wirdZu } from './kern/laden';
import type { Held } from './kern/welt';
import { klang } from './klang';
import { Zeichen } from './Zeichen';
import { Zustandsmarke } from './Zustandsmarke';
import stil from './magie.module.css';

const ROEMISCH = ['', 'I', 'II', 'III', 'IV'] as const;

function Kopf({ titel, unter, rechts, onZu }: { titel: string; unter: React.ReactNode; rechts?: React.ReactNode; onZu: () => void }): React.JSX.Element {
  return (
    <header className={stil.kopf}>
      <div>
        <h2>{titel}</h2>
        <p>{unter}</p>
      </div>
      {rechts}
      <button type="button" className={stil.zu} onClick={onZu} aria-label={`${titel} schließen`}>
        ✕
      </button>
    </header>
  );
}

// ---------------------------------------------------------------------------
// Fähigkeitenkarte
// ---------------------------------------------------------------------------

const ZIELWORT = { richtung: 'Richtung', einheit: 'Gegner wählen', punkt: 'Ort wählen', sofort: 'sofort' } as const;
const PLAETZE = [0, 1, 2, 3] as const;

/**
 * Die Fähigkeiten des Champions. Am Rechner als Tafel in der Mitte mit zwei Spalten, am Handy als Blatt von unten
 * mit einer — der Inhalt ist derselbe.
 */
export function Magierkarte({ held, onLerne, onZu, breit }: { held: Held; onLerne: (platz: number) => void; onZu: () => void; breit?: boolean }): React.JSX.Element {
  const c = champion(held.champion);
  return (
    <div className={`${stil.blatt} ${stil.kit} ${breit ? stil.breit : ''}`} role="dialog" aria-label={`Fähigkeiten: ${c.name}`}>
      <Kopf
        titel={c.name}
        unter={held.punkte > 0 ? <b>{held.punkte === 1 ? '1 Punkt zu setzen' : `${held.punkte} Punkte zu setzen`}</b> : c.rolle}
        rechts={breit ? <span className={stil.tastenhilfe}>P schließt · Shift + Q/E/F/R baut aus</span> : undefined}
        onZu={onZu}
      />
      <p className={stil.vorspann}>
        <span className={stil.siegel} style={{ '--farbe': c.farbe } as React.CSSProperties}>
          <Zeichen name={c.id} farbe={c.farbe} />
        </span>
        <span>
          {c.text} Jede Stufe bringt einen Punkt; neun Punkte reichen nicht für alles — du entscheidest, was du ausbaust.
        </span>
      </p>
      <div className={stil.faehigkeiten}>
        {PLAETZE.map((platz) => {
          const f = faehigkeit(held, platz);
          if (!f) return null;
          const rang = held.rang[platz]!;
          const ab = rangAb(platz, rang);
          const voll = rang >= RANG_MAX;
          const zuFrueh = !voll && held.stufe < ab;
          const geht = !voll && !zuFrueh && held.punkte > 0;
          // Gezeigt werden die Zahlen des Rangs, den der nächste Punkt bringt — sonst die des jetzigen.
          const zeig = Math.min(RANG_MAX, rang + (geht ? 1 : 0)) || 1;
          return (
            <article key={f.id} className={stil.zeile} data-mein={rang > 0 ? '' : undefined} data-frei={geht ? '' : undefined} data-zu={rang === 0 && zuFrueh ? '' : undefined} style={{ '--farbe': f.farbe } as React.CSSProperties}>
              <span className={stil.siegel}>
                <Zeichen name={f.id} farbe={f.farbe} />
                {(rang > 0 || geht) && <i className={stil.fahne}>{rang > 0 ? ROEMISCH[rang] : '+'}</i>}
              </span>
              <div>
                <h4>
                  {breit && <kbd>{PLATZ_TASTE[platz]}</kbd>}
                  {f.name}
                  <small>{platz === PLATZ_ULT ? 'Ult · ' : ''}{rang > 0 ? `Rang ${ROEMISCH[rang]} von ${ROEMISCH[RANG_MAX]}` : zuFrueh ? `ab Stufe ${ab}` : 'noch nicht gelernt'}</small>
                </h4>
                <p>{beschreibe(f, zeig)}</p>
                <p className={stil.werte}>
                  <span>
                    <Zeichen name="weite" /> {reichweiteWort(f)}
                  </span>
                  <span>{String(f.abkling[zeig - 1]).replace('.', ',')} s</span>
                  <span>{ZIELWORT[f.zielart]}</span>
                  {f.setzt.map((z) => (
                    <Zustandsmarke key={z} z={z} />
                  ))}
                </p>
              </div>
              <button
                type="button"
                className={stil.tat}
                disabled={!geht}
                onClick={() => {
                  klang.tipp();
                  onLerne(platz);
                }}
              >
                {geht ? (rang === 0 ? 'Lernen' : `Rang ${ROEMISCH[rang + 1]}`) : voll ? 'Ausgebaut' : zuFrueh ? `Ab Stufe ${ab}` : 'Kein Punkt'}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Händler
// ---------------------------------------------------------------------------

interface HaendlerProps {
  held: Held;
  offen: boolean;
  onKaufe: (gegenstand: number) => void;
  onVerkaufe: (platz: number) => void;
  onPosten: () => void;
  onZu: () => void;
  breit?: boolean;
}

/** In der Auswahl steht der Wachposten unter dieser Nummer — er ist kein Gegenstand und hat seine eigene Tasche. */
const WACHPOSTEN = -1;

/** Was gerade angesehen wird: ein Gegenstand aus dem Regal (`platz` −1) oder einer aus der Tasche (sein Platz). */
interface Wahl {
  nr: number;
  platz: number;
}

const rahmen = (g: Gegenstand | null): string => `/start/spind/kachel-${!g ? 'selten' : g.aus.length > 0 ? 'episch' : 'gewoehnlich'}.webp`;

export function Haendler({ held, offen, onKaufe, onVerkaufe, onPosten, onZu, breit }: HaendlerProps): React.JSX.Element {
  const c = champion(held.champion);
  const tipps = c.bau.map(gegenstandNr);
  // Vorgewählt: das Nächste aus der Empfehlung für diesen Champion, das noch nicht in der Tasche liegt.
  const [wahl, setWahl] = useState<Wahl>(() => ({ nr: tipps.find((nr) => !held.tasche.includes(nr)) ?? 0, platz: -1 }));
  const muenzen = Math.floor(held.muenzen);
  const zeige = (nr: number, platz = -1): void => {
    klang.tipp();
    setWahl({ nr, platz });
  };

  // Liegt auf dem gewählten Taschenplatz inzwischen etwas anderes (verkauft, verbaut), gilt die Wahl fürs Regal.
  const ausTasche = wahl.platz >= 0 && held.tasche[wahl.platz] === wahl.nr;
  const g = wahl.nr === WACHPOSTEN ? null : (GEGENSTAENDE[wahl.nr] ?? GEGENSTAENDE[0]!);
  const plan = g ? kaufPlan(held.tasche, wahl.nr) : null;
  const habe = (nr: number): number => held.tasche.filter((x) => x === nr).length;
  const summe = taschenWerte(held.tasche);

  const fach = (nr: number): React.JSX.Element => {
    const ding = GEGENSTAENDE[nr]!;
    const p = kaufPlan(held.tasche, nr);
    const reicht = offen && !!p && p.platz && muenzen >= p.preis;
    const anzahl = habe(nr);
    return (
      <button
        key={ding.id}
        type="button"
        className={stil.fach}
        data-an={!ausTasche && wahl.nr === nr ? '' : undefined}
        data-kaufbar={reicht ? '' : undefined}
        data-tipp={tipps.includes(nr) ? '' : undefined}
        style={{ backgroundImage: `url(${rahmen(ding)})` }}
        aria-label={`${ding.name}, ${p ? p.preis : ding.preis} Münzen${anzahl > 0 ? ', in der Tasche' : ''}`}
        onClick={() => zeige(nr)}
        onDoubleClick={() => {
          if (reicht) onKaufe(nr);
        }}
      >
        <Zeichen name={ding.id} farbe="#fff4cf" />
        <span className={stil.preis}>{p ? p.preis : ding.preis}</span>
        {anzahl > 0 && <i className={stil.hab}>{anzahl}</i>}
        <small className={stil.fachname}>{ding.name}</small>
      </button>
    );
  };

  /** Ein kleines Bild in der Einzelansicht: ein Bauteil oder das, wozu ein Grundteil werden kann. */
  const klein = (nr: number, da: boolean, key: string): React.JSX.Element => {
    const ding = GEGENSTAENDE[nr]!;
    return (
      <button key={key} type="button" className={stil.klein} data-da={da ? '' : undefined} onClick={() => zeige(nr)} aria-label={`${ding.name}${da ? ', in der Tasche' : ''}`}>
        <Zeichen name={ding.id} farbe="#fff4cf" />
        <small>{ding.name}</small>
      </button>
    );
  };

  const postenVoll = held.posten >= POSTEN.tasche;
  const kannKaufen = g ? offen && !!plan && plan.platz && muenzen >= plan.preis : offen && !postenVoll && muenzen >= POSTEN.preis;
  const erloes = g ? Math.floor(g.preis * VERKAUF_ANTEIL) : 0;
  const teile = g ? g.aus.map(gegenstandNr) : [];
  // Welche Bauteile die Tasche schon hergibt: jedes höchstens einmal, in der Reihenfolge von `aus`.
  const teilDa = ((): boolean[] => {
    const frei = [...held.tasche];
    return teile.map((nr) => {
      const i = frei.indexOf(nr);
      if (i < 0) return false;
      frei[i] = -1;
      return true;
    });
  })();
  const ausbau = g && g.aus.length === 0 ? wirdZu(wahl.nr) : [];

  return (
    <div className={`${stil.blatt} ${breit ? stil.breit : ''}`} role="dialog" aria-label="Händler">
      <Kopf
        titel="Händler"
        unter={offen ? (breit ? 'Der Stand ist offen. Münzen gibt es für Vasallen, Monster, Türme und Kills.' : 'Der Stand ist offen.') : <b className={stil.geschlossen}>{breit ? 'Kaufen geht nur am eigenen Stützpunkt — oder solange du liegst.' : 'Nur am eigenen Stützpunkt — oder solange du liegst.'}</b>}
        rechts={
          <>
            {breit && <span className={stil.tastenhilfe}>B schließt · Doppelklick kauft</span>}
            <span className={stil.beutel} aria-label={`${muenzen} Münzen`}>
              <Zeichen name="muenze" /> {muenzen}
            </span>
          </>
        }
        onZu={onZu}
      />
      <div className={stil.laden}>
        <div className={stil.auslage}>
          <h3 className={stil.gruppe}>
            Grundteile <small>günstig — und Bausteine für die großen</small>
          </h3>
          <div className={stil.regal}>{GEGENSTAENDE.map((ding, nr) => (ding.aus.length === 0 ? fach(nr) : null))}</div>
          <h3 className={stil.gruppe}>
            Fertige Gegenstände <small>aus zwei Grundteilen · die Ecke markiert Tipps für {c.name}</small>
          </h3>
          <div className={stil.regal}>
            {GEGENSTAENDE.map((ding, nr) => (ding.aus.length > 0 ? fach(nr) : null))}
            <button
              type="button"
              className={stil.fach}
              data-an={wahl.nr === WACHPOSTEN ? '' : undefined}
              data-kaufbar={offen && !postenVoll && muenzen >= POSTEN.preis ? '' : undefined}
              style={{ backgroundImage: `url(${rahmen(null)})` }}
              aria-label={`Wachposten, ${POSTEN.preis} Münzen, ${held.posten} in der Tasche`}
              onClick={() => zeige(WACHPOSTEN)}
              onDoubleClick={() => {
                if (offen && !postenVoll && muenzen >= POSTEN.preis) onPosten();
              }}
            >
              <Zeichen name="auge" farbe="#fff4cf" />
              <span className={stil.preis}>{POSTEN.preis}</span>
              {held.posten > 0 && <i className={stil.hab}>{held.posten}</i>}
              <small className={stil.fachname}>Wachposten</small>
            </button>
          </div>
        </div>

        <aside className={stil.seite}>
          <div className={stil.taschenblock}>
            <h3 className={stil.gruppe}>
              Deine Tasche <small>{held.tasche.filter((x) => x >= 0).length} von {TASCHE} · antippen zum Verkaufen</small>
            </h3>
            <div className={stil.tasche}>
              {held.tasche.map((nr, platz) => {
                const ding = GEGENSTAENDE[nr];
                return (
                  <button
                    key={platz}
                    type="button"
                    className={stil.taschenplatz}
                    data-leer={ding ? undefined : ''}
                    data-an={ausTasche && wahl.platz === platz ? '' : undefined}
                    disabled={!ding}
                    style={ding ? { backgroundImage: `url(${rahmen(ding)})` } : undefined}
                    aria-label={ding ? `Tasche, Platz ${platz + 1}: ${ding.name}` : `Tasche, Platz ${platz + 1}: leer`}
                    onClick={() => zeige(nr, platz)}
                  >
                    {ding && <Zeichen name={ding.id} farbe="#fff4cf" />}
                  </button>
                );
              })}
            </div>
            {WERT_REIHE.some((k) => summe[k] > 0) && (
              <p className={`${stil.werte} ${stil.summe}`}>
                {WERT_REIHE.filter((k) => summe[k] > 0).map((k) => (
                  <span key={k} title={WERT_INFO[k].text}>
                    {wertText(k, summe[k])}
                  </span>
                ))}
              </p>
            )}
          </div>

          <section className={stil.detail}>
            <span className={stil.siegel}>
              <Zeichen name={g ? g.id : 'auge'} farbe="#ffe9a8" />
            </span>
            <div>
              <h3>
                {g ? g.name : 'Wachposten'}
                <small>
                  {g
                    ? `${g.aus.length > 0 ? 'Fertiger Gegenstand' : 'Grundteil'}${ausTasche ? ' · in deiner Tasche' : tipps.includes(wahl.nr) ? ` · Tipp für ${c.name}` : ''}`
                    : `${held.posten} von ${POSTEN.tasche} in der Tasche`}
                </small>
              </h3>
              {g && (
                <p className={stil.werte}>
                  {gegenstandWerte(g).map((t) => (
                    <span key={t} data-neu="">
                      {t}
                    </span>
                  ))}
                </p>
              )}
              <p>{g ? g.wozu : POSTEN_WOZU}</p>
            </div>
            {teile.length > 0 && (
              <div className={stil.bau}>
                <b>Gebaut aus</b>
                {teile.map((nr, i) => klein(nr, teilDa[i]!, `${nr}-${i}`))}
                <small>{teilDa.some(Boolean) ? 'Teile aus deiner Tasche werden verbaut und abgezogen.' : `Voller Preis ${g!.preis} — wer die Teile schon hat, zahlt nur den Rest.`}</small>
              </div>
            )}
            {ausbau.length > 0 && (
              <div className={stil.bau}>
                <b>Wird zu</b>
                {ausbau.map((ziel) => klein(gegenstandNr(ziel.id), false, ziel.id))}
              </div>
            )}
            {ausTasche ? (
              <button
                type="button"
                className={`${stil.tat} ${stil.verkauf}`}
                disabled={!offen}
                onClick={() => {
                  klang.tipp();
                  onVerkaufe(wahl.platz);
                }}
              >
                Verkaufen · <Zeichen name="muenze" /> +{erloes}
              </button>
            ) : (
              <button
                type="button"
                className={stil.tat}
                disabled={!kannKaufen}
                onClick={() => {
                  klang.tipp();
                  if (g) onKaufe(wahl.nr);
                  else onPosten();
                }}
              >
                {g ? (
                  plan && !plan.platz ? (
                    'Tasche voll'
                  ) : (
                    <>
                      Kaufen · <Zeichen name="muenze" /> {plan ? plan.preis : g.preis}
                    </>
                  )
                ) : postenVoll ? (
                  'Tasche voll'
                ) : (
                  <>
                    Kaufen · <Zeichen name="muenze" /> {POSTEN.preis}
                  </>
                )}
              </button>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
